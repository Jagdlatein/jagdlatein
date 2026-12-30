import { useEffect,useRef,useState } from 'react';
import { importRevierBoundary } from '../lib/revier-core';
import { KAERNTEN_SOURCE,KAERNTEN_FETCHED_AT } from '../lib/revier-kaernten-catalogue';
import { KAERNTEN_GEOMETRY_SHA256 } from '../lib/revier-kaernten-geometry-pins';
import { isKnownKaerntenCatalogue,isKnownKaerntenDetail } from '../lib/revier-kaernten-entry';
import { normalizeRevierBoundarySource,getRevierBoundaryDateNotice } from '../lib/revier-provenance';
import styles from '../styles/MeinRevier.module.css';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const address=()=>typeof window==='undefined'?null:window.location.href;
const alwaysCurrent=()=>true,empty=owner=>({owner,data:null,selected:'',preview:null,busy:false,error:''});
const cancelled=()=>Object.assign(Error('Die Auswahl ist nicht mehr aktuell.'),{code:'K_STALE'});
const timeout=()=>Object.assign(Error('Der Abruf dauert zu lange. Bitte erneut versuchen.'),{code:'K_TIMEOUT'});
function cancel(body){try{body?.cancel?.()?.catch?.(()=>{});}catch{}}

// Same existing import section; K details never carry the complete-map Brand.
export default function RevierKaerntenBoundaryPicker({territory,accountKey,onSelect,disabled=false,isCurrent=alwaysCurrent}){
  const identity=useRef(null),latest=useRef(null),blockedAccount=useRef(null),raw=address();
  if(blockedAccount.current!==null&&blockedAccount.current!==accountKey)blockedAccount.current=null;
  const signature=[territory.id,territory.country,territory.region,accountKey,raw,disabled];
  if(!identity.current||signature.some((value,i)=>!Object.is(value,identity.current.signature[i]))){if(identity.current)identity.current.valid=false;identity.current={signature,valid:true,mounted:false,raw,accountKey,parent:isCurrent,ticket:0,selected:'',preview:null,data:null,controller:null,busy:false};}
  const owner=identity.current;latest.current={owner,parent:isCurrent,onSelect,disabled};const[state,setState]=useState(()=>empty(owner));
  const owned=()=>{if(identity.current!==owner||!owner.valid||!owner.mounted||blockedAccount.current===accountKey)return false;try{if(owner.raw===address()&&UUID.test(accountKey||'')&&owner.parent()===true&&latest.current.parent()===true)return true;}catch{}owner.valid=false;owner.controller?.abort();return false;};
  const active=()=>owned()&&!latest.current.disabled;
  const publish=patch=>{if(owned())setState(previous=>({...previous,...patch,owner}));};
  useEffect(()=>{
    const session={};owner.session=session;owner.mounted=true;
    const logout=()=>{if(!owned()||owner.session!==session)return;blockedAccount.current=accountKey;owner.valid=false;owner.controller?.abort();owner.data=null;owner.preview=null;setState({...empty(owner),error:'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.'});};
    window.addEventListener('jagdlatein-logout',logout);window.addEventListener('jagdlatein-account-deleted',logout);
    return()=>{if(owner.session===session){owner.mounted=false;owner.ticket++;owner.controller?.abort();}window.removeEventListener('jagdlatein-logout',logout);window.removeEventListener('jagdlatein-account-deleted',logout);};
  },[owner]);
  async function request(id=null){
    if(!active()||owner.busy||id!==null&&(id!==owner.selected||!owner.data?.entries.some(e=>e.id===id&&e.kind==='territory'&&e.status==='ready')))return false;
    owner.busy=true;owner.preview=null;const ticket=++owner.ticket,controller=new AbortController();owner.controller=controller;publish({busy:true,error:'',preview:null});
    let reader=null,response=null,timer,expired=false,rejectAbort;const started=performance.now(),session=owner.session;
    const check=()=>{if(!active()||owner.session!==session||owner.ticket!==ticket||controller.signal.aborted)throw cancelled();if(expired||performance.now()-started>=15000)throw timeout();return true;};
    const aborted=new Promise((_,reject)=>{rejectAbort=()=>reject(expired?timeout():cancelled());controller.signal.addEventListener('abort',rejectAbort,{once:true});timer=setTimeout(()=>{expired=true;controller.abort();},15000);});
    try{
      const work=(async()=>{
        const query=new URLSearchParams({country:'AT',region:'K'});if(id!==null)query.set('id',id);const pending=fetch('/api/revier/boundaries?'+query,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        Promise.resolve(pending).then(value=>{try{check();}catch{cancel(value.body);}},()=>{});
        response=await pending;check();
        if([401,403,409].includes(response.status)){cancel(response.body);throw Object.assign(Error('Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.'),{status:response.status});}
        if(!response.ok){cancel(response.body);throw Error('Dieses Originalobjekt ist nicht verfügbar oder nicht als Revier übernehmbar.');}
        const type=response.headers.get('content-type')||'',length=response.headers.get('content-length');
        if(!/^application\/json(?:\s*;|$)/i.test(type)||length!==null&&(!/^(0|[1-9][0-9]{0,7})$/.test(length)||Number(length)>1048576))throw Error('Die begrenzte Kartenantwort ist nicht gültig.');
        if(!response.body||typeof response.body.getReader!=='function')throw Error('Diese Kartenebene benötigt Streaming-Unterstützung. Bitte öffne Jagdlatein in einem aktuellen Webbrowser.');
        reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,chunks=0,emptyChunks=0,text='';
        while(true){check();const part=await reader.read();check();if(part.done)break;if(!(part.value instanceof Uint8Array)||++chunks>4096||part.value.length===0&&++emptyChunks>64)throw Error('Die Kartenantwort enthält zu viele oder ungültige Abschnitte.');bytes+=part.value.byteLength;if(bytes>1048576)throw Error('Die begrenzte Kartenantwort ist zu gross.');text+=decoder.decode(part.value,{stream:true});}
        text+=decoder.decode();check();const result=JSON.parse(text);if(result.accountKey!==accountKey)throw Error('Diese Antwort gehört nicht zum aktuellen Konto.');
        if(id===null){if(!isKnownKaerntenCatalogue(result))throw Error('Die Originalliste konnte nicht vollständig geprüft werden.');return result;}
        if(!isKnownKaerntenDetail(result,id)||owner.selected!==id)throw Error('Diese Originalauswahl ist nicht mehr aktuell.');
        const provenance=normalizeRevierBoundarySource(result.boundarySource,{country:'AT',region:'K'});
        if(!provenance||provenance.featureId!==id||provenance.changed||provenance.fetchedAt!==KAERNTEN_FETCHED_AT||!globalThis.crypto?.subtle?.digest)throw Error('Die Originalgrenze benötigt einen aktuellen sicheren Webbrowser.');
        const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(result.entry.boundary)));check();
        const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==KAERNTEN_GEOMETRY_SHA256[id])throw Error('Die Grenze entspricht nicht dem fest geprüften Originalobjekt.');
        return{...result,boundarySource:provenance,entry:{...result.entry,boundary:importRevierBoundary(JSON.stringify(result.entry.boundary),'geojson')}};
      })();
      const result=await Promise.race([work,aborted]);check();
      if(id===null){owner.data=result;owner.selected='';publish({data:result,selected:'',preview:null});}
      else{owner.preview=result;publish({preview:result});}return true;
    }catch(error){if(owned()&&owner.session===session&&owner.ticket===ticket){if([401,403,409].includes(error.status)){blockedAccount.current=accountKey;owner.data=null;owner.preview=null;setState({...empty(owner),error:error.message});}else publish({error:error.code==='K_STALE'?'':['TypeError','SyntaxError'].includes(error?.name)?'Die Kartenantwort konnte nicht vollständig gelesen werden. Bitte erneut versuchen.':error.message});}return false;}
    finally{clearTimeout(timer);controller.signal.removeEventListener('abort',rejectAbort);controller.abort();if(reader){cancel(reader);try{reader.releaseLock();}catch{}}else cancel(response?.body);if(owner.session===session&&owner.ticket===ticket){owner.busy=false;if(owned())publish({busy:false});}}
  }
  function select(event,data){if(!active()||owner.busy||owner.data!==data)return;const value=event.currentTarget.value;if(value&&!data.entries.some(e=>e.id===value&&e.kind==='territory'&&e.status==='ready'))return;owner.ticket++;owner.controller?.abort();owner.selected=value;owner.preview=null;publish({selected:value,preview:null,error:''});}
  function apply(preview){if(!active()||owner.busy||!preview||owner.preview!==preview||preview.entry.id!==owner.selected)return;owner.preview=null;owner.ticket++;publish({preview:null});latest.current.onSelect?.(preview.entry.boundary,preview.entry.name,preview.boundarySource);}
  const visible=state.owner===owner?state:empty(owner),locked=disabled||visible.busy||blockedAccount.current===accountKey;
  if(!UUID.test(accountKey||''))return null;
  return<section className={styles.card} aria-labelledby="revier-kaernten-picker"><h3 id="revier-kaernten-picker">Amtliches Revier auswählen</h3>
    <p>Kärnten · datierter Originalexport. Nur das gewählte Originalobjekt wird zur Importvorschau geladen. Gehege sind Referenzobjekte ohne Revierübernahme.</p>
    <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={locked} onClick={()=>void request()}>{visible.busy?'Wird geladen …':'Verfügbare Reviere abrufen'}</button>
    {visible.error&&<p role="alert">{visible.error}</p>}
    {visible.data&&<><p>{visible.data.message}</p><p>1815 Originalobjekte · 1732 Jagdobjekte · 83 Gehege als Referenzen · 15 Geometrien nicht darstellbar.</p><label className={styles.field}>Revier aus dem Quelldatensatz<select aria-label="Kärntner Revier wählen" value={visible.selected} disabled={locked} onChange={event=>select(event,visible.data)}><option value="">Revier wählen</option><optgroup label="Jagdobjekte">{visible.data.entries.filter(e=>e.kind==='territory').map(entry=><option key={entry.id} value={entry.id} disabled={entry.status!=='ready'}>{entry.name} · Nr. {entry.districtNumber} · {entry.category} · Objekt {entry.id}{entry.status!=='ready'?' · Geometrie nicht darstellbar':''}</option>)}</optgroup><optgroup label="Gehege · Referenzobjekte ohne Revierübernahme">{visible.data.entries.filter(e=>e.kind==='reference-area').map(entry=><option key={entry.id} value={entry.id} disabled>{entry.name} · Originalname fehlt{entry.status!=='ready'?' · Geometrie nicht darstellbar':''}</option>)}</optgroup></select></label>{visible.selected&&<button type="button" className={styles.button} disabled={locked} onClick={()=>void request(visible.selected)}>Grenze zur Vorschau laden</button>}</>}
    {visible.preview&&<div className={styles.status}><h4>{visible.preview.entry.name}</h4><p>Nr. {visible.preview.entry.districtNumber} · {visible.preview.entry.category} · Originalobjekt {visible.preview.entry.id} · eigene Kopie, keine Bestätigung heutiger Rechtsgrenzen.</p><button type="button" className={styles.button} disabled={locked} onClick={()=>apply(visible.preview)}>Zur Importvorschau übernehmen</button></div>}
    <p>{getRevierBoundaryDateNotice(KAERNTEN_SOURCE.id)}</p><details><summary>Quellen und Grenzen</summary><p>{KAERNTEN_SOURCE.description}</p><a href="https://kagis.ktn.gv.at/" target="_blank" rel="noopener noreferrer">Quelle: Land Kärnten – KAGIS</a> · <a href={KAERNTEN_SOURCE.url} target="_blank" rel="noopener noreferrer">Datensatz und Herkunft</a> · <a href={KAERNTEN_SOURCE.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · <a href={KAERNTEN_SOURCE.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a></details>
  </section>;
}

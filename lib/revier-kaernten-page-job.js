// A K-only bounded job. Legacy map/bridge transports are not changed.
import { KAERNTEN_VERSION } from './revier-kaernten-catalogue';
import { KAERNTEN_PAGE_LIMITS, createKaerntenMapPageVerifier } from './revier-kaernten-map-pages';
export const KAERNTEN_JOB_LIMITS=Object.freeze({workers:2,indexMs:10000,pageMs:15000,jobMs:90000});
const failure=(code,message)=>Object.assign(new Error(message),{code});
function cancelBody(response){try{const result=response?.body?.cancel?.();result?.catch?.(()=>{});}catch{}}

export function startKaerntenPageJob({accountKey,isCurrent,fetchPage=globalThis.fetch,onProgress=()=>{},clock=globalThis}={}){
  const verifier=createKaerntenMapPageVerifier({accountKey,isCurrent}),controllers=new Set(),readers=new Set(),timers=new Set(),rejectors=new Set();
  const now=()=>typeof clock.now==='function'?clock.now():globalThis.performance.now(),startedAt=now();
  let live=true,settled=false,resolveJob,rejectJob;
  const promise=new Promise((resolve,reject)=>{resolveJob=resolve;rejectJob=reject;});
  function current(){if(!live||isCurrent()!==true)throw failure('K_STALE','Die Revierauswahl hat sich geändert.');if(now()-startedAt>=KAERNTEN_JOB_LIMITS.jobMs)throw failure('K_JOB_TIMEOUT','Die vollständige Kartenladung dauert zu lange. Bitte erneut versuchen.');return true;}
  function clearTimer(id){clock.clearTimeout(id);timers.delete(id);}
  function clean(){for(const id of timers)clock.clearTimeout(id);timers.clear();for(const controller of controllers)controller.abort();controllers.clear();for(const reader of readers){try{reader.cancel()?.catch?.(()=>{});}catch{}}readers.clear();}
  function stop(error){if(settled)return;settled=true;live=false;verifier.abort();clean();for(const reject of rejectors)reject(error);rejectors.clear();rejectJob(error);}
  function progress(value){current();onProgress(Object.freeze(value));current();}
  function timer(fn,ms){const id=clock.setTimeout(()=>{timers.delete(id);fn();},ms);timers.add(id);return id;}
  async function boundedRead(ordinal){current();const index=ordinal===null,cap=index?KAERNTEN_PAGE_LIMITS.indexBytes:KAERNTEN_PAGE_LIMITS.bytes;
    const controller=new AbortController();controllers.add(controller);const readStartedAt=now(),readLimit=index?KAERNTEN_JOB_LIMITS.indexMs:KAERNTEN_JOB_LIMITS.pageMs;let reader=null,capturedResponse=null,expired=false,timeoutId;
    const check=()=>{current();if(expired||now()-readStartedAt>=readLimit)throw failure('K_TIMEOUT','Die Kartenladung dauert zu lange. Bitte erneut versuchen.');return true;};
    const work=(async()=>{
      const request=fetchPage('/api/revier/boundaries/kaernten?version='+encodeURIComponent(KAERNTEN_VERSION)+(index?'':'&page='+ordinal),{method:'GET',credentials:'same-origin',cache:'no-store',headers:{'Accept':'application/json','x-jagdlatein-account-generation':accountKey},signal:controller.signal});
      Promise.resolve(request).then(response=>{try{if(!live||expired||isCurrent()!==true)cancelBody(response);}catch{cancelBody(response);}},()=>{});
      const response=await request;capturedResponse=response;check();
      if([401,403,409].includes(response?.status)){cancelBody(response);throw failure('K_ACCOUNT_INVALID','Bitte melde dich erneut an.');}
      if(!response?.ok){cancelBody(response);throw failure('K_HTTP','Die Kartenebene ist derzeit nicht verfügbar.');}
      const type=response.headers?.get?.('content-type')||'',encoding=response.headers?.get?.('content-encoding'),length=response.headers?.get?.('content-length');
      if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)||encoding&&!/^(identity|gzip|br)$/i.test(encoding)||length!==null&&length!==undefined&&(!/^(0|[1-9][0-9]{0,7})$/.test(length)||Number(length)>cap)){
        cancelBody(response);throw failure('K_HEADERS','Die begrenzte Kartenantwort hat ein ungültiges Format.');}
      if(!response.body||typeof response.body.getReader!=='function'){cancelBody(response);throw failure('K_STREAM_REQUIRED','Diese grosse Kartenebene benötigt Streaming-Unterstützung. Bitte öffne Jagdlatein in einem aktuellen Webbrowser.');}
      reader=response.body.getReader();readers.add(reader);const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,chunks=0,empty=0,text='';
      while(true){check();const part=await reader.read();check();if(part.done)break;
        if(!(part.value instanceof Uint8Array)||++chunks>KAERNTEN_PAGE_LIMITS.chunks||(part.value.length===0&&++empty>KAERNTEN_PAGE_LIMITS.emptyChunks))throw failure('K_STREAM','Die Kartenantwort enthält zu viele oder ungültige Abschnitte.');
        bytes+=part.value.byteLength;if(bytes>cap)throw failure('K_BYTES','Die begrenzte Kartenantwort ist zu gross.');text+=decoder.decode(part.value,{stream:true});}
      text+=decoder.decode();check();
      const result=index?await verifier.acceptIndex(text,check):await verifier.acceptPage(text,ordinal,check);check();return result;
    })();
    let rejectRace;const interrupted=new Promise((_,reject)=>{rejectRace=reject;rejectors.add(reject);timeoutId=timer(()=>{expired=true;controller.abort();try{reader?.cancel()?.catch?.(()=>{});}catch{}reject(failure('K_TIMEOUT','Die Kartenladung dauert zu lange. Bitte erneut versuchen.'));},readLimit);});
    try{return await Promise.race([work,interrupted]);}
    finally{expired=true;clearTimer(timeoutId);rejectors.delete(rejectRace);controllers.delete(controller);controller.abort();if(reader){readers.delete(reader);try{reader.cancel()?.catch?.(()=>{});reader.releaseLock?.();}catch{}}else cancelBody(capturedResponse);}
  }
  timer(()=>stop(failure('K_JOB_TIMEOUT','Die vollständige Kartenladung dauert zu lange. Bitte erneut versuchen.')),KAERNTEN_JOB_LIMITS.jobMs);
  (async()=>{try{progress({state:'index',pagesDone:0,pagesTotal:0,entriesDone:0});const index=await boundedRead(null);current();progress({state:'loading',pagesDone:0,pagesTotal:index.pages.length,entriesDone:0});let next=0;
      async function worker(){while(next<index.pages.length){current();const ordinal=next++;const result=await boundedRead(ordinal);current();progress({state:'loading',...result});}}
      await Promise.all([worker(),worker()]);current();const dataset=verifier.finish();current();settled=true;live=false;clean();resolveJob(dataset);
    }catch(error){stop(error);}})();
  return Object.freeze({promise,abort(){stop(failure('K_ABORTED','Die Kartenladung wurde abgebrochen.'));}});
}

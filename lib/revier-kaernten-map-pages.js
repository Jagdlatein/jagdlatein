// External transport gate. Not registered or reachable in the application.
import { KAERNTEN_SOURCE, KAERNTEN_VERSION, KAERNTEN_SNAPSHOT_ID, KAERNTEN_FETCHED_AT,
  KAERNTEN_INDEX_SHA256, KAERNTEN_INDEX_BYTES, KAERNTEN_COMPLETENESS, KAERNTEN_MESSAGE,
  KAERNTEN_ENTRY_MESSAGES, KAERNTEN_CATALOGUE, KAERNTEN_PAGE_PINS, getKaerntenBoundaryEntry } from './revier-kaernten-catalogue';
import { createRevierGeometryBudget, validateRevierGeometry, revierGeometryInfo } from './revier-geometry';

export const KAERNTEN_PAGE_LIMITS = Object.freeze({ bytes:1048576, indexBytes:65536, entries:128,
  positions:32000, totalPositions:783377, pages:64, operations:12000000, chunks:4096, emptyChunks:64 });
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const branded=new WeakMap(), object=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const same=(a,b)=>exact(a,Object.keys(b))&&Object.keys(b).every(key=>a[key]===b[key]);
const error=(code,message)=>Object.assign(new Error(message),{code});
function current(check){if(typeof check!=='function'||check()!==true)throw error('K_STALE','Die Revierauswahl hat sich geändert.');}
function freezeDeep(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freezeDeep);Object.freeze(value);}return value;}
async function digest(text,check){current(check);if(!globalThis.crypto?.subtle?.digest)throw error('K_HASH_UNAVAILABLE','Diese Kartenebene benötigt einen aktuellen sicheren Webbrowser.');
  const hash=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));current(check);
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');}
function descriptor(value,pin){return exact(value,['ordinal','sha256','payloadBytes','responseBytes','positions','entryIds'])&&
  value.ordinal===pin.ordinal&&value.sha256===pin.sha256&&value.payloadBytes===pin.payloadBytes&&value.responseBytes===pin.responseBytes&&value.positions===pin.positions&&
  Array.isArray(value.entryIds)&&value.entryIds.length===pin.entryIds.length&&value.entryIds.every((id,i)=>id===pin.entryIds[i]);}

export function isKaerntenMapSourceId(value){return value===KAERNTEN_SOURCE.id;}
export function recognizeKaerntenMapDataset(value,{country,region,accountKey}={}){
  const proof=value&&branded.get(value);if(!proof||country!=='AT'||region!=='K'||!UUID.test(accountKey||'')||proof.accountKey!==accountKey)return null;
  try{if(proof.isCurrent()===true)return value;branded.delete(value);return null;}catch{branded.delete(value);return null;}
}

// Only bounded, canonical, authenticated response text reaches this function.
// It is deliberately not a general or whole-dataset JSON normalizer.
export async function parseKaerntenPageEnvelope(text,{accountKey,pin,index=false,isCurrent}={}){
  current(isCurrent);if(!UUID.test(accountKey||''))throw error('K_ACCOUNT','Das Konto ist nicht mehr aktuell.');
  const bytes=new TextEncoder().encode(text).length,cap=index?KAERNTEN_PAGE_LIMITS.indexBytes:KAERNTEN_PAGE_LIMITS.bytes;
  if(bytes>cap)throw error('K_BYTES','Die begrenzte Kartenantwort ist zu gross.');
  let body;try{body=JSON.parse(text);}catch{throw error('K_JSON','Die Kartenantwort ist unvollständig.');}
  if(!exact(body,['accountKey','payloadSha256','payload'])||body.accountKey!==accountKey||typeof body.payloadSha256!=='string'||JSON.stringify(body)!==text)
    throw error('K_ENVELOPE','Die Kartenantwort gehört nicht zum aktuellen Konto oder Format.');
  const payloadText=JSON.stringify(body.payload),expectedHash=index?KAERNTEN_INDEX_SHA256:pin?.sha256,expectedBytes=index?KAERNTEN_INDEX_BYTES:pin?.payloadBytes;
  if(!expectedHash||body.payloadSha256!==expectedHash||new TextEncoder().encode(payloadText).length!==expectedBytes||await digest(payloadText,isCurrent)!==expectedHash)
    throw error('K_HASH','Die Kartenantwort entspricht nicht dem freigegebenen Datenstand.');
  current(isCurrent);return body.payload;
}

export function createKaerntenMapPageVerifier({accountKey,isCurrent}={}){
  if(!UUID.test(accountKey||''))throw error('K_ACCOUNT','Das Konto ist nicht mehr aktuell.');current(isCurrent);
  const slots=new Map(),budget=createRevierGeometryBudget(KAERNTEN_PAGE_LIMITS.operations);let index=null,closed=false,totalPositions=0;
  const check=()=>{current(isCurrent);if(closed)throw error('K_CLOSED','Diese Kartenladung ist beendet.');return true;};
  return Object.freeze({
    async acceptIndex(text,assertActive=()=>true){const guard=()=>{check();current(assertActive);return true;};guard();const value=await parseKaerntenPageEnvelope(text,{accountKey,index:true,isCurrent:guard});guard();if(index||!exact(value,['schema','sourceId','snapshotId','version','source','fetchedAt','sourceDateRoles','completeness','message','pages'])||
      value.schema!=='jagdlatein-k-index-v1'||value.sourceId!==KAERNTEN_SOURCE.id||value.snapshotId!==KAERNTEN_SNAPSHOT_ID||value.version!==KAERNTEN_VERSION||
      !same(value.source,KAERNTEN_SOURCE)||value.fetchedAt!==KAERNTEN_FETCHED_AT||!same(value.completeness,KAERNTEN_COMPLETENESS)||value.message!==KAERNTEN_MESSAGE||
      !same(value.sourceDateRoles,{resourceRevision:'2026-02-17',originalStand:'2026',originalRechtsstand:'2021',legalVerifiedAt:null})||
      !Array.isArray(value.pages)||value.pages.length!==KAERNTEN_PAGE_PINS.length||value.pages.some((p,i)=>!descriptor(p,KAERNTEN_PAGE_PINS[i])))throw error('K_INDEX','Der Kartenindex ist nicht gültig.');
      index=freezeDeep(value);return index;},
    async acceptPage(text,ordinal,assertActive=()=>true){const guard=()=>{check();current(assertActive);return true;};guard();const pin=KAERNTEN_PAGE_PINS[ordinal];if(!index||!pin||slots.has(ordinal))throw error('K_PAGE','Eine Kartenseite ist nicht gültig.');
      const value=await parseKaerntenPageEnvelope(text,{accountKey,pin,isCurrent:guard});guard();
      if(slots.has(ordinal)||!exact(value,['schema','sourceId','snapshotId','version','pageIndex','pageCount','entries'])||
        value.schema!=='jagdlatein-k-page-v1'||value.sourceId!==KAERNTEN_SOURCE.id||value.snapshotId!==KAERNTEN_SNAPSHOT_ID||value.version!==KAERNTEN_VERSION||
        value.pageIndex!==ordinal||value.pageCount!==index.pages.length||!Array.isArray(value.entries)||value.entries.length!==pin.entryIds.length||value.entries.length>KAERNTEN_PAGE_LIMITS.entries)
        throw error('K_PAGE','Eine Kartenseite ist nicht vollständig.');
      let pagePositions=0;
      const entries=value.entries.map((entry,i)=>{guard();const known=getKaerntenBoundaryEntry(pin.entryIds[i]);
        if(!known||!exact(entry,['id','name','originalName','category','districtNumber','kind','status','message','boundary','boundarySource'])||
          Object.keys(known).some(key=>entry[key]!==known[key])||entry.message!==KAERNTEN_ENTRY_MESSAGES[known.kind==='reference-area'?'reference':'territory'])
          throw error('K_ENTRY','Ein Kartenobjekt entspricht nicht dem freigegebenen Original.');
        if(known.status==='unsupported'){if(entry.boundary!==null||entry.boundarySource!==null)throw error('K_UNSUPPORTED','Eine gesperrte Originalgeometrie darf nicht ersetzt werden.');return Object.freeze({...entry});}
        const boundary=validateRevierGeometry(entry.boundary,budget),positions=revierGeometryInfo(boundary).positions;pagePositions+=positions;
        if(pagePositions>KAERNTEN_PAGE_LIMITS.positions)throw error('K_POSITIONS','Eine Kartenseite enthält zu viele Punkte.');
        const provenance={sourceId:KAERNTEN_SOURCE.id,featureId:known.id,datasetDate:KAERNTEN_SOURCE.datasetDate,fetchedAt:KAERNTEN_FETCHED_AT,changed:false};
        if(!same(entry.boundarySource,provenance))throw error('K_PROVENANCE','Die Kartenquelle stimmt nicht.');
        return Object.freeze({...entry,boundary,boundarySource:Object.freeze(provenance)});
      });
      if(pagePositions!==pin.positions||totalPositions+pagePositions>KAERNTEN_PAGE_LIMITS.totalPositions)throw error('K_COUNTS','Die Punktzahl der Kartenebene stimmt nicht.');
      guard();slots.set(ordinal,Object.freeze(entries));totalPositions+=pagePositions;
      return Object.freeze({pagesDone:slots.size,pagesTotal:index.pages.length,entriesDone:Array.from(slots.values()).reduce((n,e)=>n+e.length,0)});},
    finish(){check();if(!index||slots.size!==index.pages.length||totalPositions!==KAERNTEN_PAGE_LIMITS.totalPositions)throw error('K_INCOMPLETE','Die Kartenebene ist noch nicht vollständig.');
      const entries=[];for(let ordinal=0;ordinal<index.pages.length;ordinal++){const page=slots.get(ordinal);if(!page)throw error('K_INCOMPLETE','Eine Kartenseite fehlt.');entries.push(...page);}
      if(entries.length!==KAERNTEN_CATALOGUE.length||entries.some((entry,i)=>entry.id!==KAERNTEN_CATALOGUE[i].id)||entries.filter(e=>e.status==='ready').length!==1800||
        entries.filter(e=>e.kind==='reference-area').length!==83)throw error('K_COUNTS','Die vollständige Kartenebene stimmt nicht.');
      const dataset=Object.freeze({available:true,mode:'map',source:KAERNTEN_SOURCE,fetchedAt:KAERNTEN_FETCHED_AT,completeness:KAERNTEN_COMPLETENESS,entries:Object.freeze(entries),message:KAERNTEN_MESSAGE,accountKey});
      check();branded.set(dataset,Object.freeze({accountKey,isCurrent}));closed=true;slots.clear();return dataset;},
    abort(){closed=true;index=null;slots.clear();},
  });
}

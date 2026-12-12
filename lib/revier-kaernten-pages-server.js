// Fixed private corpus only. No provider lookup, dynamic path or whole K import.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { KAERNTEN_VERSION, KAERNTEN_INDEX_SHA256, KAERNTEN_INDEX_BYTES, KAERNTEN_PAGE_PINS } from './revier-kaernten-catalogue';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class KaerntenPageError extends Error { constructor(code,status,message){super(message);this.code=code;this.status=status;} }
const fail=(code,status,message)=>{throw new KaerntenPageError(code,status,message);};
const files=Object.freeze([{name:'index.json',sha256:KAERNTEN_INDEX_SHA256,bytes:KAERNTEN_INDEX_BYTES,cap:65536},
  ...KAERNTEN_PAGE_PINS.map(pin=>Object.freeze({name:`page-${String(pin.ordinal).padStart(2,'0')}.json`,sha256:pin.sha256,bytes:pin.payloadBytes,cap:1048576}))].map(Object.freeze));
export function validateKaerntenPageSelection(params){
  if(!(params instanceof URLSearchParams)||params.getAll('version').length!==1||params.get('version')!==KAERNTEN_VERSION||
    [...params.keys()].some(key=>key!=='version'&&key!=='page')||params.getAll('page').length>1)fail('K_INVALID_SELECTION',400,'Bitte wähle den gültigen Kärntner Datenstand.');
  if(!params.has('page'))return Object.freeze({ordinal:null});
  const raw=params.get('page');if(!/^(0|[1-9][0-9]?)$/.test(raw)||Number(raw)>=KAERNTEN_PAGE_PINS.length)fail('K_INVALID_SELECTION',400,'Diese Kartenseite ist nicht verfügbar.');
  return Object.freeze({ordinal:Number(raw)});
}
export function createPinnedKaerntenPageStore(directory,{openFile=fs.open}={}){
  if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('K_FIXED_DIRECTORY_REQUIRED');
  return Object.freeze({async read(selection,accountKey,assertActive=()=>{}){
    if(!UUID.test(accountKey||''))fail('K_ACCOUNT_INVALID',409,'Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.');
    const ordinal=selection?.ordinal;
    if(ordinal!==null&&(!Number.isSafeInteger(ordinal)||ordinal<0||ordinal>=KAERNTEN_PAGE_PINS.length))fail('K_INVALID_SELECTION',400,'Diese Kartenseite ist nicht verfügbar.');
    const pin=files[ordinal===null?0:ordinal+1],filename=path.join(directory,pin.name);assertActive();let handle;
    try{handle=await openFile(filename,'r');assertActive();const stat=await handle.stat();assertActive();
      if(!stat.isFile()||stat.size!==pin.bytes||stat.size>pin.cap)fail('K_CORPUS_UNAVAILABLE',503,'Der geprüfte Kartenstand ist derzeit nicht verfügbar.');
      // Read a single bounded file plus one byte to detect growth after stat.
      const buffer=Buffer.alloc(pin.bytes+1);let position=0;
      while(position<buffer.length){assertActive();const part=await handle.read(buffer,position,buffer.length-position,position);assertActive();
        if(!part||!Number.isSafeInteger(part.bytesRead)||part.bytesRead<0||part.bytesRead>buffer.length-position)fail('K_CORPUS_UNAVAILABLE',503,'Die Kartendatei ist nicht gültig.');
        if(!part.bytesRead)break;position+=part.bytesRead;}
      if(position!==pin.bytes||createHash('sha256').update(buffer.subarray(0,position)).digest('hex')!==pin.sha256)fail('K_CORPUS_UNAVAILABLE',503,'Der geprüfte Kartenstand wurde verändert.');
      assertActive();const payload=new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,position));
      const body=`{"accountKey":${JSON.stringify(accountKey)},"payloadSha256":"${pin.sha256}","payload":${payload}}`;
      if(Buffer.byteLength(body)>pin.cap)fail('K_BODY_TOO_LARGE',503,'Die begrenzte Kartenantwort ist zu gross.');
      assertActive();return Object.freeze({body,headers:Object.freeze({'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Content-Length':String(Buffer.byteLength(body)),Vary:'Cookie','X-Content-Type-Options':'nosniff'})});
    }finally{if(handle)await handle.close();}
  }});
}

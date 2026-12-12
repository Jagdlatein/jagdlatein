import path from 'node:path';
import { KAERNTEN_SOURCE,KAERNTEN_FETCHED_AT,KAERNTEN_COMPLETENESS,KAERNTEN_MESSAGE,
  KAERNTEN_CATALOGUE,KAERNTEN_PAGE_PINS,KAERNTEN_ENTRY_MESSAGES,getKaerntenBoundaryEntry } from './revier-kaernten-catalogue';
import { createPinnedKaerntenPageStore } from './revier-kaernten-pages-server';
import { validateRevierGeometry } from './revier-geometry';
import { RevierError } from './revier-server';
const store=createPinnedKaerntenPageStore(path.join(process.cwd(),'data/geodata/k-jagdgebiete-20260217-v1'));
const accountReserve='00000000-0000-4000-8000-000000000000';
export async function getKaerntenBoundaryResponse(selection){
  if(selection.country!=='AT'||selection.region!=='K')throw new RevierError('INVALID_REVIER_BOUNDARY',400,'Bitte Kärnten auswählen.');
  if(selection.mode==='map')throw new RevierError('REVIER_BOUNDARY_PAGING_REQUIRED',422,'Diese grosse Kartenebene benötigt den neuen Streaming-Kartenabruf in einem aktuellen Webbrowser. Bitte die Revierkarte neu öffnen.');
  const base={available:true,source:KAERNTEN_SOURCE,fetchedAt:KAERNTEN_FETCHED_AT,completeness:KAERNTEN_COMPLETENESS};
  if(!selection.id)return{...base,entries:KAERNTEN_CATALOGUE.map(entry=>({...entry,message:KAERNTEN_ENTRY_MESSAGES[entry.kind==='reference-area'?'reference':'territory']})),message:KAERNTEN_MESSAGE};
  const known=getKaerntenBoundaryEntry(selection.id);
  if(!known)throw new RevierError('REVIER_BOUNDARY_NOT_FOUND',404,'Dieses Objekt ist im datierten Originalexport nicht enthalten.');
  if(known.kind==='reference-area')throw new RevierError('REVIER_BOUNDARY_REFERENCE',422,'Originaltyp Gehege: Referenzobjekt ohne Übernahme als Jagdrevier. Überlagernde Regeln gesondert prüfen.');
  if(known.status!=='ready')throw new RevierError('REVIER_BOUNDARY_UNSUPPORTED',422,'Diese ganze Originalgeometrie wird nicht unterstützt und nicht teilweise übernommen.');
  const ordinal=KAERNTEN_PAGE_PINS.find(pin=>pin.entryIds.includes(known.id))?.ordinal;
  if(!Number.isSafeInteger(ordinal))throw new RevierError('REVIER_BOUNDARIES_UNAVAILABLE',503,'Der geprüfte Kartenstand ist gerade nicht verfügbar.');
  const response=await store.read({ordinal},accountReserve),page=JSON.parse(response.body).payload,raw=page.entries.find(entry=>entry.id===known.id);
  if(!raw||Object.keys(known).some(key=>raw[key]!==known[key]))throw new RevierError('REVIER_BOUNDARIES_UNAVAILABLE',503,'Der geprüfte Kartenstand stimmt nicht.');
  const entry={...known,message:raw.message,boundary:validateRevierGeometry(raw.boundary)};
  return{...base,entry,boundarySource:Object.freeze({...raw.boundarySource})};
}

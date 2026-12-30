// Exact K-only metadata validation for the existing list/detail picker.
import { KAERNTEN_SOURCE,KAERNTEN_FETCHED_AT,KAERNTEN_COMPLETENESS,KAERNTEN_MESSAGE,
  KAERNTEN_CATALOGUE,KAERNTEN_ENTRY_MESSAGES,getKaerntenBoundaryEntry } from './revier-kaernten-catalogue';
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const same=(value,expected)=>exact(value,Object.keys(expected))&&Object.keys(expected).every(k=>value[k]===expected[k]);
export function matchesKaerntenTerritory(entry) {
  const original = getKaerntenBoundaryEntry(entry?.id);
  return original?.kind === 'territory' && Object.keys(original).every(key => entry[key] === original[key]);
}

export function kaerntenNumberLabel(source) {
  if (source?.sourceId !== KAERNTEN_SOURCE.id) return '';
  const original = getKaerntenBoundaryEntry(source.featureId);
  return original?.kind === 'territory' ? `Nr. ${original.districtNumber} · ${original.category} · Objekt ${original.id}` : '';
}

export function isKnownKaerntenEntry(entry,{detail=false}={}){
  const known=getKaerntenBoundaryEntry(entry?.id);return !!known&&exact(entry,[...Object.keys(known),'message',...(detail?['boundary']:[])])&&
    Object.keys(known).every(key=>entry[key]===known[key])&&entry.message===KAERNTEN_ENTRY_MESSAGES[known.kind==='reference-area'?'reference':'territory'];
}
export function isKaerntenGehege(entry){const known=getKaerntenBoundaryEntry(entry?.id);return known?.kind==='reference-area'&&known.status==='ready'&&entry.kind===known.kind&&entry.name===known.name&&entry.category===known.category&&entry.originalName===null&&entry.boundarySource?.sourceId===KAERNTEN_SOURCE.id;}
export function isKnownKaerntenCatalogue(value,source=KAERNTEN_SOURCE){return exact(value,['available','source','fetchedAt','completeness','entries','message','accountKey'])&&value.available===true&&
  same(source,KAERNTEN_SOURCE)&&same(value.source,KAERNTEN_SOURCE)&&value.fetchedAt===KAERNTEN_FETCHED_AT&&same(value.completeness,KAERNTEN_COMPLETENESS)&&value.message===KAERNTEN_MESSAGE&&
  Array.isArray(value.entries)&&value.entries.length===KAERNTEN_CATALOGUE.length&&value.entries.every((entry,i)=>entry.id===KAERNTEN_CATALOGUE[i].id&&isKnownKaerntenEntry(entry));}
export function isKnownKaerntenDetail(value,id){return exact(value,['available','source','fetchedAt','completeness','entry','boundarySource','accountKey'])&&value.available===true&&
  same(value.source,KAERNTEN_SOURCE)&&value.fetchedAt===KAERNTEN_FETCHED_AT&&same(value.completeness,KAERNTEN_COMPLETENESS)&&value.entry?.id===id&&
  isKnownKaerntenEntry(value.entry,{detail:true})&&value.entry.kind==='territory'&&value.entry.status==='ready';}

// The map's short, always visible mandatory boundary credits. Full provenance,
// dates, licence conditions and changes remain in the existing source details.
import { REGIONAL_MAP_SOURCES } from './revier-regional-sources';
import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';
import { getRevierBoundarySourceById } from './revier-boundary-sources';
import { normalizeRevierBoundarySource, getRevierBoundaryAttribution } from './revier-provenance';

const LUZERN = 'ch-lu-jagdrevx-20241003';
const THURGAU = 'ch-tg-jagdreviere-20260106';
const AARGAU = 'ch-ag-jagdreviere-20190101';
const VORARLBERG = 'at-v-jagdreviere-20260420';
const TRIER = 'de-rp-trier-jagdbezirke-20240716';
const ST_GALLEN = 'ch-sg-jagdreviere-20240819';
const HESSEN_GROSS_GERAU = 'de-he-gross-gerau-jagdbezirke-20260914';
const CHEMNITZ = 'de-sn-chemnitz-jagdbezirke-20260917';
const BERN = 'ch-be-wildraeume-20260101';
const EMPTY = Object.freeze([]);
const required = new Set([LUZERN, THURGAU, AARGAU, VORARLBERG, TRIER, ST_GALLEN,
  HESSEN_GROSS_GERAU, CHEMNITZ, BERN, KAERNTEN_SOURCE.id, ...REGIONAL_MAP_SOURCES.map(source => source.id)]);

export function getRevierMapRequiredCredits(boundarySources, date = new Date()) {
  if (!Array.isArray(boundarySources)) return EMPTY;
  const credits = [], seen = new Set();
  for (const value of boundarySources) {
    try {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const descriptors = Object.getOwnPropertyDescriptors(value);
      // A JSON provenance contains data fields only; never invoke imported
      // accessors while deciding which public organisation to credit.
      if (Reflect.ownKeys(descriptors).some(key => !Object.hasOwn(descriptors[key], 'value'))) continue;
      const provenance = normalizeRevierBoundarySource(value);
      if (!provenance || seen.has(provenance.sourceId) || !required.has(provenance.sourceId)) continue;
      const source = getRevierBoundarySourceById(provenance.sourceId);
      const text = provenance.sourceId === THURGAU ? 'Kanton Thurgau · Jagdreviere' : getRevierBoundaryAttribution(provenance, date);
      if (!source || typeof text !== 'string' || !text) continue;
      credits.push(Object.freeze({ sourceId: source.id, text, url: source.id === KAERNTEN_SOURCE.id ? 'https://kagis.ktn.gv.at/' : source.url, license: source.license, licenseUrl: source.licenseUrl }));
      seen.add(source.id);
    } catch { /* Invalid imported provenance never provides a credit URL. */ }
  }
  return Object.freeze(credits);
}

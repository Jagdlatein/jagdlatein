import records from './revier-zurich-catalogue.json';

// GIS-ZH 84.1, read on 30 December 2026. Preserve the distinction between
// revnr (a feature) and jagdbeznr (a group). Zero is not a sixth district.
export const ZURICH = 'ch-zh-jagdreviere-20261203';
export const ZURICH_DISTRICTS = Object.freeze(['Amt', 'Pfannenstiel', 'Oberland', 'Weinland', 'Unterland']);
export const ZURICH_NOTICE = 'Ohne Jagdbezirk · nur zur Orientierung. Keine Aussage zu Schutzstatus oder Jagdrecht.';
const catalogue = new Map(records.map(([id, name, code]) => [id, Object.freeze({
  id, name, code, district: code === 0 ? '' : ZURICH_DISTRICTS[code - 1],
  kind: code === 0 ? 'reference-area' : 'territory',
})]));
export const ZURICH_COUNT = catalogue.size;
export const ZURICH_OVERVIEW = 'Zürich · 161 Reviere in fünf Jagdbezirken. Ohne Jagdbezirk bleiben elf Flächen zur Orientierung. Keine Bestätigung von Schutzstatus oder Jagdrecht.';
export const ZURICH_REFERENCE_NAMES = Object.freeze(records.filter(row => row[2] === 0).map(row => row[1]));

export function zurichEntry(id, name) {
  const record = catalogue.get(id);
  return record && (name === undefined || name === record.name) ? record : null;
}

// Do not restore an outline rejected by the geometry check via a copied
// feature ID, KML, or a client-supplied status. Recheck on source revision.
export function zurichSelectable(id) {
  return id !== '181' && catalogue.get(id)?.kind === 'territory';
}

export function matchesZurichEntry(entry) {
  const record = typeof entry?.name === 'string' && zurichEntry(entry.id, entry.name);
  return !!record && record.kind === entry.kind &&
    (entry.id !== '181' || entry.status === 'unsupported');
}

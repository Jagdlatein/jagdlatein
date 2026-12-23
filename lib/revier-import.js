// KML intentionally omits private maintenance data. A round trip must not
// manufacture a conflict or erase the current check on the same facility.
function retainInspection(previous, incoming) {
  return previous?.inspection && previous.type === incoming.type ? { ...incoming, inspection: previous.inspection } : incoming;
}
export function summarizeRevierImport(territory, imported) {
  let additions = 0, unchanged = 0, conflicts = 0;
  for (const field of ['facilities', 'observations']) for (const incoming of imported[field]) {
    const previous = territory[field].find(item => item.id === incoming.id);
    if (!previous) additions++;
    else if (JSON.stringify(previous) === JSON.stringify(retainInspection(previous, incoming))) unchanged++;
    else conflicts++;
  }
  return { additions, unchanged, conflicts, replacesBoundary: Boolean(imported.boundary && territory.boundary) };
}
export function mergeRevierImport(territory, imported, replaceExisting = false) {
  const result = { ...territory, ...mergeRevierBoundary(territory, imported) };
  for (const field of ['facilities', 'observations']) {
    const incoming = new Map(imported[field].map(item => [item.id, item]));
    result[field] = territory[field].map(item => replaceExisting && incoming.has(item.id) ? retainInspection(item, incoming.get(item.id)) : item);
    const previous = new Set(territory[field].map(item => item.id));
    result[field].push(...imported[field].filter(item => !previous.has(item.id)));
  }
  return result;
}
import { markRevierBoundaryChanged, normalizeRevierBoundarySource } from './revier-provenance';

// Replacing geometry must not discard attribution inherited from its source.
export function mergeRevierBoundary(territory, imported) {
  if (!imported.boundary) return { boundary: territory.boundary, ...(territory.boundarySource ? { boundarySource: territory.boundarySource } : {}) };
  if (imported.boundarySource) {
    const source = normalizeRevierBoundarySource(imported.boundarySource, territory);
    if (!source) throw new Error('Die Grenzquelle passt nicht zur Revierregion. Bitte die Datei und Region prüfen.');
    return { boundary: imported.boundary, boundarySource: source };
  }
  const source = markRevierBoundaryChanged(territory.boundarySource);
  return { boundary: imported.boundary, ...(source ? { boundarySource: source } : {}) };
}

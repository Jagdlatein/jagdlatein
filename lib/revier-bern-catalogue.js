// Public original Wildraumnummer and exact DE/FR names from Bern WILDRAUM.
// Nachführung01.01.2026; management areas, not leased private Reviere.
// Exporter-specific fid/objectid values are not treated as durable identities.
export const BERN_BOUNDARY_SOURCE_ID = 'ch-be-wildraeume-20260101';
export const BERN_SNAPSHOT_FETCHED_AT = '2026-12-12T07:35:41.543Z';
export const BERN_ORIGINAL_OBJECT_COUNT = 17;
export const BERN_ORIGINAL_POSITIONS = 36370;
export const BERN_ORIGINAL_RINGS = 22;
export const BERN_CATALOGUE = Object.freeze([
  Object.freeze({ id: '1', name: 'Berner Jura West', nameFr: 'Jura bernois Ouest', kind: 'reference-area', positions: 2985, rings: 1 }),
  Object.freeze({ id: '2', name: 'Berner Jura Ost', nameFr: 'Jura bernois Est', kind: 'reference-area', positions: 2972, rings: 3 }),
  Object.freeze({ id: '3', name: 'Seeland', nameFr: 'Seeland', kind: 'reference-area', positions: 3711, rings: 3 }),
  Object.freeze({ id: '4', name: 'Oberaargau', nameFr: 'Haute-Argovie', kind: 'reference-area', positions: 3961, rings: 2 }),
  Object.freeze({ id: '5', name: 'Napf', nameFr: 'Napf', kind: 'reference-area', positions: 2112, rings: 1 }),
  Object.freeze({ id: '6', name: 'Bern Ost', nameFr: 'Berne Est', kind: 'reference-area', positions: 1165, rings: 1 }),
  Object.freeze({ id: '7', name: 'Bern West', nameFr: 'Berne Ouest', kind: 'reference-area', positions: 1156, rings: 1 }),
  Object.freeze({ id: '8', name: 'Schwarzenburg', nameFr: 'Schwarzenburg', kind: 'reference-area', positions: 1771, rings: 1 }),
  Object.freeze({ id: '9', name: 'Belpberg', nameFr: 'Belpberg', kind: 'reference-area', positions: 740, rings: 1 }),
  Object.freeze({ id: '10', name: 'Kiesen', nameFr: 'Kiesen', kind: 'reference-area', positions: 1632, rings: 1 }),
  Object.freeze({ id: '11', name: 'Niederhorn', nameFr: 'Niederhorn', kind: 'reference-area', positions: 1734, rings: 1 }),
  Object.freeze({ id: '13', name: 'Giferspitz', nameFr: 'Giferspitz', kind: 'reference-area', positions: 2633, rings: 1 }),
  Object.freeze({ id: '14', name: 'Niesen', nameFr: 'Niesen', kind: 'reference-area', positions: 2080, rings: 1 }),
  Object.freeze({ id: '15', name: 'Schilthorn', nameFr: 'Schilthorn', kind: 'reference-area', positions: 1627, rings: 1 }),
  Object.freeze({ id: '16', name: 'Schwarzhorn', nameFr: 'Schwarzhorn', kind: 'reference-area', positions: 1311, rings: 1 }),
  Object.freeze({ id: '17', name: 'Ritzlihorn', nameFr: 'Ritzlihorn', kind: 'reference-area', positions: 2020, rings: 1 }),
  Object.freeze({ id: '12', name: 'Stockhorn', nameFr: 'Stockhorn', kind: 'reference-area', positions: 2760, rings: 1 }),
]);
export function getBernBoundaryEntry(id, name) {
  if (typeof id !== 'string') return null;
  return BERN_CATALOGUE.find(entry => entry.id === id && (name === undefined || name === entry.name)) || null;
}
export function getBernBoundaryStatus(id, name) {
  const entry = getBernBoundaryEntry(id, name);
  return entry ? entry.id === '2' ? 'unsupported' : 'ready' : null;
}

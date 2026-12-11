// Public original Chemnitz identities; no personal records or geometry.
// Stadt Chemnitz, Metadatenstand 17.09.2026; dl-de/by-2-0.
// OBJECTID is pinned to this dated publication, not promised durable across republication.
export const CHEMNITZ_BOUNDARY_SOURCE_ID = 'de-sn-chemnitz-jagdbezirke-20260917';
export const CHEMNITZ_CATALOGUE = Object.freeze([
  Object.freeze({"id":"1","name":"JG Euba (JG X)","displayName":"JG Euba ","kind":"territory"}),
  Object.freeze({"id":"2","name":"JG Grüna-Mittelbach (JG XVI)","displayName":"JG Grüna-Mittelbach ","kind":"territory"}),
  Object.freeze({"id":"3","name":"JG Klaffenbach (JGXIII)","displayName":"JG Klaffenbach ","kind":"territory"}),
  Object.freeze({"id":"4","name":"JG Pleißenbach (JG XV)","displayName":"JG Pleißenbach ","kind":"territory"}),
  Object.freeze({"id":"5","name":"JG Rabenstein (JG III)","displayName":"JG Rabenstein ","kind":"territory"}),
  Object.freeze({"id":"6","name":"JG Rottluff (JG XV)","displayName":"JG Rottluff ","kind":"territory"}),
  Object.freeze({"id":"7","name":"JG Süd-Ost (JG VII)","displayName":"JG Süd-Ost ","kind":"territory"}),
  Object.freeze({"id":"8","name":"JG Wittgensdorf (JG XIV)","displayName":"JG Wittgensdorf ","kind":"territory"}),
  Object.freeze({"id":"9","name":"Rabensteiner Wald (JG XVII)","displayName":"Sachsenforst","kind":"territory"}),
  Object.freeze({"id":"10","name":"Zeisigwald Staatswald (JG V)","displayName":"Sachsenforst","kind":"territory"}),
  Object.freeze({"id":"11","name":"Crimmitschauer Wald EJB (JG IV)","displayName":"EJB","kind":"territory"}),
  Object.freeze({"id":"12","name":"Ebersdorfer Wald EJB (JG IV)","displayName":"EJB","kind":"territory"}),
  Object.freeze({"id":"13","name":"Sechsruthen Wald EJB (JG IV)","displayName":"EJB","kind":"territory"}),
  Object.freeze({"id":"14","name":"Zeisigwald EJB (JG IV)","displayName":"EJB","kind":"territory"}),
  Object.freeze({"id":"15","name":"Chemnitz Zentrum","displayName":"Chemnitz Zentrum","kind":"reference-area"}),
  Object.freeze({"id":"16","name":"JG Kleinolbersdorf-Altenhain (JGXII)","displayName":"JG Kleinolbersdorf-Altenhain","kind":"territory"}),
  Object.freeze({"id":"17","name":"JG Adelsberg (JG VI)","displayName":"JG Adelsberg ","kind":"territory"}),
  Object.freeze({"id":"18","name":"JG Chemnitz Nord (JG II)","displayName":"JG Chemnitz Nord ","kind":"territory"}),
  Object.freeze({"id":"19","name":"JG Ebersdorf (JG IIa)","displayName":"JG Ebersdorf ","kind":"territory"}),
  Object.freeze({"id":"20","name":"JG Einsiedel (JG XI)","displayName":"JG Einsiedel ","kind":"territory"}),
]);
export function getChemnitzBoundaryEntry(id, name) {
  if (typeof id !== 'string') return null;
  return CHEMNITZ_CATALOGUE.find(entry => entry.id === id && (name === undefined || name === entry.name)) || null;
}
export function getChemnitzBoundaryKind(id, name) {
  return getChemnitzBoundaryEntry(id, name)?.kind ?? null;
}

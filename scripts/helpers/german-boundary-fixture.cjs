// Pinned public identities with explicitly synthetic drawings for isolated map UI tests.
// The real German parser deliberately requires its full pinned catalogue;
// its transport, original identities and completeness are tested separately.
function germanFixtureCatalog(source, geometry, fetchedAt) {
  if (source.id === 'de-sn-chemnitz-jagdbezirke-20260917') {
    const { createLoader } = require('./project-module.cjs');
    const identities = createLoader()('lib/revier-chemnitz-catalogue.js').CHEMNITZ_CATALOGUE;
    // All 20 exact original identities, each with deliberately valid dummy geometry.
    // 19 territory identities and one separate reference-area; not protected land.
    // Original-source tests retain the actual 16-ready/4-unsupported geometries.
    return { source, fetchedAt, entries: identities.map(({ id, name, kind }) => ({
      id, name, kind, boundary: geometry, status: 'ready',
      message: 'Synthetic SN UI drawing using the exact original public identity' })),
      completeness: { numberMatched: 20, numberReturned: 20, featureCount: 20, complete: true, territories: 19, protectedAreas: 0, referenceAreas: 1, ready: 20, unsupported: 0 } };
  }
  if (source.id === 'de-he-gross-gerau-jagdbezirke-20260914') {
    const { createLoader } = require('./project-module.cjs');
    const identities = createLoader()('lib/revier-hessen-catalogue.js').HESSEN_GG_CATALOGUE;
    // Full pinned public identity set with deliberately valid dummy drawings.
    // These are UI fixtures, not original provider geometry or its 86/1 status.
    // The separate original-source suite preserves all 87 real forms/statuses.
    return { source, fetchedAt, entries: identities.map(({ id, name, category, districtNumber }) => ({
      id, name, category, districtNumber, kind: 'territory', boundary: geometry,
      status: 'ready', message: 'Synthetic HE UI drawing using the exact original public identity' })),
      completeness: { numberMatched: 87, numberReturned: 87, featureCount: 87, complete: true, territories: 87, protectedAreas: 0, ready: 87, unsupported: 0 } };
  }
  if (!['de-ni-ammerland-jagdbezirke-20250619', 'de-rp-trier-jagdbezirke-20240716'].includes(source.id)) return null;
  return { source, fetchedAt, entries: [{ id: '1', name: 'Synthetic ' + source.region, kind: 'territory', boundary: geometry, status: 'ready', message: 'Synthetic complete drawing' }],
    completeness: { numberMatched: 1, numberReturned: 1, featureCount: 1, complete: true, territories: 1, protectedAreas: 0, ready: 1, unsupported: 0 } };
}
function stGallenFixtureCatalog(source, geometry, fetchedAt) {
  if (source.id !== 'ch-sg-jagdreviere-20240819') return null;
  const { createLoader } = require('./project-module.cjs');
  const entry = createLoader()('lib/revier-stgallen-catalogue.js').ST_GALLEN_ORIGINAL_CATALOGUE.find(value => value.id === '1');
  return { source, fetchedAt, entries: [{ id: entry.id, name: entry.name, category: entry.category, kind: entry.kind,
    boundary: geometry, status: 'ready', message: 'Synthetic SG drawing using one original identity' }],
    completeness: { numberMatched: 1, numberReturned: 1, featureCount: 1, complete: true, territories: 1, protectedAreas: 0, ready: 1, unsupported: 0 } };
}
// Bern drawings below are SYNTHETIC UI doubles, never original provider geometry.
// Actual original-source tests independently retain all36370 points and16/1 status.
function bernFixtureCatalog(source, geometry) {
  if (source.id !== 'ch-be-wildraeume-20260101') return null;
  const { createLoader } = require('./project-module.cjs');
  const { BERN_CATALOGUE, BERN_SNAPSHOT_FETCHED_AT } = createLoader()('lib/revier-bern-catalogue.js');
  return { source, fetchedAt: BERN_SNAPSHOT_FETCHED_AT,
    entries: BERN_CATALOGUE.map(({ id, name }) => ({ id, name, kind: 'reference-area',
      boundary: id === '2' ? null : geometry, status: id === '2' ? 'unsupported' : 'ready',
      message: 'Synthetic Bern management-area UI drawing; not original source geometry' })),
    completeness: { numberMatched:17,numberReturned:17,featureCount:17,complete:true,
      territories:0,protectedAreas:0,referenceAreas:17,ready:16,unsupported:1 } };
}
module.exports = { germanFixtureCatalog, stGallenFixtureCatalog, bernFixtureCatalog };

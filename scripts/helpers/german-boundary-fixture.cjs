// One explicitly synthetic drawing per new source for isolated map UI tests.
// The real German parser deliberately requires its full pinned catalogue;
// its transport, original identities and completeness are tested separately.
function germanFixtureCatalog(source, geometry, fetchedAt) {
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
module.exports = { germanFixtureCatalog, stGallenFixtureCatalog };

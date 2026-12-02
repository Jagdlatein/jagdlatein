// One explicitly synthetic drawing per new source for isolated map UI tests.
// The real German parser deliberately requires its full pinned catalogue;
// its transport, original identities and completeness are tested separately.
function germanFixtureCatalog(source, geometry, fetchedAt) {
  if (!['de-ni-ammerland-jagdbezirke-20250619', 'de-rp-trier-jagdbezirke-20240716'].includes(source.id)) return null;
  return { source, fetchedAt, entries: [{ id: '1', name: 'Synthetic ' + source.region, kind: 'territory', boundary: geometry, status: 'ready', message: 'Synthetic complete drawing' }],
    completeness: { numberMatched: 1, numberReturned: 1, featureCount: 1, complete: true, territories: 1, protectedAreas: 0, ready: 1, unsupported: 0 } };
}
module.exports = { germanFixtureCatalog };

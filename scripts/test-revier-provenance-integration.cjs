// Synthetic records and local renderers only; no external services or accounts.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const load = createLoader(), { mergeRevierImport, mergeRevierBoundary } = load('lib/revier-import.js');
const core = load('lib/revier-core.js'), React = local('react');
const polygon = { type: 'Polygon', coordinates: [[[8,47],[9,47],[9,48],[8,48],[8,47]]] };
const provenance = () => ({ sourceId: 'ch-lu-jagdrevx-20241003', featureId: '12', datasetDate: '2024-10-03', fetchedAt: '2026-11-28T12:00:00.000Z', changed: false });
const territory = () => ({ id: 'wald', name: 'Synthetische Fläche', country: 'CH', region: 'LU', boundary: polygon, boundarySource: provenance(), facilities: [], observations: [] });
test('Replacing an official boundary with an unattributed file retains and marks its source', () => {
  const previous = territory(), next = { ...polygon, coordinates: [[[8,47],[8.9,47],[8.9,48],[8,48],[8,47]]] };
  const result = mergeRevierImport(previous, { boundary: next, facilities: [], observations: [] });
  assert.deepEqual(result.boundary, next); assert.deepEqual(result.boundarySource, { ...provenance(), changed: true });
  assert.equal(previous.boundarySource.changed, false);
  assert.deepEqual(core.importRevierKml(core.exportRevierKml(result)).boundarySource, result.boundarySource);
});
test('Point-only imports preserve geometry and source, explicit new source replaces provenance', () => {
  const previous = territory();
  assert.deepEqual(mergeRevierBoundary(previous, { boundary: null }), { boundary: polygon, boundarySource: previous.boundarySource });
  const source = { ...provenance(), featureId: '13' };
  assert.deepEqual(mergeRevierBoundary(previous, { boundary: polygon, boundarySource: source }).boundarySource, source);
  assert.throws(() => mergeRevierBoundary({ ...previous, country: 'DE', region: 'BY' }, { boundary: polygon, boundarySource: source }), /Revierregion/);
  assert.throws(() => mergeRevierBoundary(previous, { boundary: polygon, boundarySource: { ...source, url: 'https://example.invalid' } }), /Revierregion/);
});
test('Personal and shared normalizers preserve source metadata and never invent it for own data', () => {
  const settings = { version: 1, territories: [territory()], activeId: 'wald', channels: { email: false, push: false } };
  assert.deepEqual(core.normalizeRevierSettings(settings).territories[0].boundarySource, provenance());
  const { sharedRevierSettings } = load('lib/revier-team-core.js');
  assert.deepEqual(sharedRevierSettings(settings).territories[0].boundarySource, provenance());
  delete settings.territories[0].boundarySource;
  assert.equal(Object.hasOwn(core.normalizeRevierSettings(settings).territories[0], 'boundarySource'), false);
});
test('Attribution remains visible, source details closed, and changed geometry is disclosed', () => {
  const Notice = load('components/RevierBoundaryNotice.js').default;
  const render = source => local('react-dom/server').renderToStaticMarkup(React.createElement(Notice, { source }));
  const html = render(provenance());
  assert.match(html, /© \d{4}, rawi Kanton Luzern/); assert.match(html, /2024-10-03/);
  assert.match(html, /<details>/); assert.doesNotMatch(html, /<details[^>]+open/);
  assert.match(html, /https:\/\/geoportal.lu.ch\/Nutzungsbedingungen/);
  assert.match(render({ ...provenance(), changed: true }), /Nach Übernahme bearbeitet/);
  assert.equal(render({ ...provenance(), sourceId: 'arbitrary' }), '');
});

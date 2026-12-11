// Real React/StrictMode, deferred same-origin catalogue responses and synthetic
// accounts only. Reuse the existing isolated chooser fixture without registering
// or weakening its independent 29 regression cases.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { local } = require('./helpers/project-module.cjs'), React = local('react');
const previewFrames = [];
const CanvasDouble = props => { previewFrames.push(props); return React.createElement('div', { 'data-choice-map-double': props.territory.region }); };
const fixtureFile = path.join(__dirname, 'test-revier-quick-choice.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8'), boundary = fixtureSource.indexOf('\ntest(');
assert.ok(boundary > 0, 'Existing chooser fixture has a registration boundary');
const fixtureRequire = createRequire(fixtureFile), fixtureDependencies = fixtureRequire('./helpers/project-module.cjs');
const isolatedRequire = id => id === './helpers/project-module.cjs' ? {
  ...fixtureDependencies,
  createLoader: overrides => fixtureDependencies.createLoader({ ...overrides, './RevierMapCanvas': { __esModule: true, default: CanvasDouble } }),
} : fixtureRequire(id);
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', fixtureSource.slice(0, boundary) + '\nmodule.exports = { fixture, catalogue, nativeProps, exactButton, sources };')(isolatedRequire, fixtureModule, fixtureModule.exports, __dirname);
const { fixture, catalogue, nativeProps, exactButton, sources } = fixtureModule.exports;
const row = 'Revier Synthetisches Waldrevier öffnen';
const privateActions = h => h.chosen.length + h.created.length + h.cancelled.length;

test('Opening nested sources keeps its focus and does not reopen the search keyboard', async t => {
  const h = await fixture(t); await h.reply(h.requests.at(-1), catalogue());
  const search = h.container.querySelector('details.searchPanel'), source = search?.querySelector('details.sources');
  assert.ok(search); assert.ok(source);
  await h.act(() => { search.open = true; search.dispatchEvent(new h.dom.window.Event('toggle', { bubbles: false })); });
  const summary = source.querySelector('summary'); summary.focus(); assert.equal(h.dom.window.document.activeElement, summary);
  await h.act(() => { source.open = true; source.dispatchEvent(new h.dom.window.Event('toggle', { bubbles: false })); });
  assert.equal(h.dom.window.document.activeElement, summary);
  assert.equal(privateActions(h), 0);
});

test('A parent that becomes current after mount automatically starts the selected regional catalogue', async t => {
  const h = await fixture(t, { isCurrent: () => false });
  assert.equal(h.requests.length, 0);
  await h.render({ isCurrent: () => true });
  assert.equal(h.requests.length, 1, 'The resumed current chooser starts its missing catalogue request');
  await h.reply(h.requests[0], catalogue());
  assert.equal(exactButton(h.container, row).disabled, false);
  assert.equal(privateActions(h), 0);
});

test('A response retired while its parent is inactive cannot strand the resumed chooser in loading', async t => {
  const h = await fixture(t), old = h.requests.at(-1), before = h.requests.length;
  await h.render({ isCurrent: () => false });
  assert.equal(old.options.signal.aborted, true, 'Inactive parent retires its request');
  await h.reply(old, catalogue());
  await h.render({ isCurrent: () => true });
  assert.equal(h.requests.length, before + 1);
  const fresh = h.requests.at(-1); assert.notEqual(fresh, old);
  await h.reply(fresh, catalogue());
  assert.equal(exactButton(h.container, row).disabled, false);
  assert.doesNotMatch(h.container.textContent, /werden geladen/);
  assert.equal(privateActions(h), 0);
});

test('Changing region during a pending fetch loads only the new catalogue and rejects the old body', async t => {
  const h = await fixture(t), old = h.requests.at(-1), region = h.container.querySelector('select[aria-label="Region wählen"]');
  const lu = sources.getRevierBoundarySource('CH', 'LU'); assert.ok(lu);
  await h.act(() => nativeProps(region).onChange({ target: { value: lu.id } }));
  assert.equal(old.options.signal.aborted, true);
  const fresh = h.requests.at(-1); assert.notEqual(fresh, old);
  assert.equal(new URL(fresh.url, h.dom.window.location.href).searchParams.get('region'), 'LU');
  let reads = 0;
  await h.act(() => old.resolve({ ok: true, status: 200, headers: new Headers({ 'Content-Type': 'application/json' }), body: null, text() { reads++; return Promise.resolve(JSON.stringify(catalogue())); } }));
  assert.equal(reads, 0);
  const current = catalogue({ region: 'LU', rows: [{ id: '21', name: 'Synthetisches Luzerner Revier', kind: 'territory', status: 'ready' }] });
  await h.reply(fresh, current);
  assert.equal(exactButton(h.container, 'Revier Synthetisches Luzerner Revier öffnen').disabled, false);
  assert.doesNotMatch(h.container.textContent, /Synthetisches Waldrevier/);
  assert.equal(privateActions(h), 0);
});

test('A failed current catalogue remains explicitly retryable without changing private settings', async t => {
  const h = await fixture(t); await h.reply(h.requests.at(-1), { message: 'Synthetic unavailable catalogue' }, 503);
  assert.ok(h.container.querySelector('[role="alert"]'));
  const before = h.requests.length; await h.click('Erneut laden');
  assert.equal(h.requests.length, before + 1);
  await h.reply(h.requests.at(-1), catalogue());
  assert.equal(exactButton(h.container, row).disabled, false);
  assert.equal(privateActions(h), 0);
});

for (const transition of ['logout', 'unmount', 'scope']) test(`A captured retry cannot start requests after ${transition}`, async t => {
  const h = await fixture(t); await h.reply(h.requests.at(-1), { message: 'Synthetic unavailable catalogue' }, 503);
  const retry = nativeProps(exactButton(h.container, 'Erneut laden')).onClick;
  if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else if (transition === 'unmount') await h.unmount();
  else await h.render({ scopeKey: {} });
  const before = h.requests.length; await h.act(retry);
  assert.equal(h.requests.length, before);
  assert.equal(privateActions(h), 0);
});

test('The regional map preview shares the current validated catalogue and contains no private pins or weather callbacks', async t => {
  const before = previewFrames.length, h = await fixture(t), requests = h.requests.length; await h.reply(h.requests.at(-1), catalogue());
  assert.ok(previewFrames.length > before, 'The chooser renders its regional map');
  const frame = previewFrames.at(-1), source = sources.getRevierBoundarySource('CH', 'ZH');
  assert.equal(frame.selectionPreview, true); assert.equal(frame.autoOpenConfiguredMap, true);
  assert.equal(frame.territory.id, ':region:' + source.id); assert.equal(frame.territory.country, 'CH'); assert.equal(frame.territory.region, 'ZH');
  assert.equal(frame.territory.boundary, null); assert.deepEqual(frame.territory.facilities, []); assert.deepEqual(frame.territory.observations, []);
  assert.equal(frame.boundaryCatalogue.phase, 'ready'); assert.equal(frame.boundaryCatalogue.data.source.id, source.id);
  assert.equal(frame.boundaryCatalogueOrigin, frame.scopeKey); assert.equal(frame.routePath, h.props.routePath); assert.equal(frame.accountKey, h.props.accountKey);
  for (const name of ['onCreateAt', 'onEditFacility', 'onRemoveFacility', 'onEditObservation', 'onRemoveObservation', 'onSketchBoundary', 'autoLocateGranted']) assert.equal(frame[name], undefined, name);
  assert.ok(requests > 0); assert.equal(h.requests.length, requests, 'Map presentation does not start a second catalogue fetch');
  assert.equal(privateActions(h), 0);
});

test('A copied map selection is rebound to the exact current chooser catalogue and entry before adoption', async t => {
  const before = previewFrames.length, h = await fixture(t); await h.reply(h.requests.at(-1), catalogue());
  assert.ok(previewFrames.length > before); const frame = previewFrames.at(-1), copy = structuredClone(frame.boundaryCatalogue.data), entry = copy.entries.find(item => item.kind === 'territory' && item.status === 'ready');
  await h.act(() => frame.onChooseTerritory({ dataset: copy, entry, country: 'CH', region: 'ZH' }));
  assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].dataset, frame.boundaryCatalogue.data);
  assert.equal(h.chosen[0].entry, frame.boundaryCatalogue.data.entries.find(item => item.id === entry.id));
  assert.equal(h.created.length + h.cancelled.length, 0);
});

test('A long original map name uses the supplied short own name without opening a second name form', async t => {
  const name = 'Synthetischer langer Originalname '.repeat(4).trim();
  const h = await fixture(t); await h.reply(h.requests.at(-1), catalogue({ rows: [{ id: '1', name, kind: 'territory', status: 'ready' }] }));
  const frame = previewFrames.at(-1), copy = structuredClone(frame.boundaryCatalogue.data);
  await h.act(() => frame.onChooseTerritory({ dataset: copy, entry: copy.entries[0], country: 'CH', region: 'ZH', name: 'Kurzer eigener Name' }));
  assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.name, name);
  assert.equal(h.chosen[0].name, 'Kurzer eigener Name'); assert.equal(h.chosen[0].dataset, frame.boundaryCatalogue.data);
  assert.equal(h.container.querySelector('form'), null, 'Map adoption must not ask for the same short name twice');
});

test('An invalid short own map name cannot create a copy or a second name form', async t => {
  const name = 'Synthetischer langer Originalname '.repeat(4).trim();
  const h = await fixture(t); await h.reply(h.requests.at(-1), catalogue({ rows: [{ id: '1', name, kind: 'territory', status: 'ready' }] }));
  const frame = previewFrames.at(-1), copy = structuredClone(frame.boundaryCatalogue.data);
  for (const value of ['', '  ', 'x'.repeat(81), 'Name\nmit Steuerzeichen']) {
    await h.act(() => frame.onChooseTerritory({ dataset: copy, entry: copy.entries[0], country: 'CH', region: 'ZH', name: value }));
    assert.equal(privateActions(h), 0); assert.equal(h.container.querySelector('form'), null);
  }
});

test('A map callback cannot replace an already short original name', async t => {
  const h = await fixture(t); await h.reply(h.requests.at(-1), catalogue());
  const frame = previewFrames.at(-1), copy = structuredClone(frame.boundaryCatalogue.data);
  await h.act(() => frame.onChooseTerritory({ dataset: copy, entry: copy.entries[0], country: 'CH', region: 'ZH', name: 'Forged replacement' }));
  assert.equal(privateActions(h), 0); assert.equal(h.container.querySelector('form'), null);
});

test('A retained map selection cannot adopt the former region after a new region is committed', async t => {
  const before = previewFrames.length, h = await fixture(t); await h.reply(h.requests.at(-1), catalogue());
  assert.ok(previewFrames.length > before); const old = previewFrames.at(-1), copy = structuredClone(old.boundaryCatalogue.data);
  const region = h.container.querySelector('select[aria-label="Region wählen"]');
  await h.act(() => nativeProps(region).onChange({ target: { value: sources.getRevierBoundarySource('CH', 'LU').id } }));
  await h.reply(h.requests.at(-1), catalogue({ region: 'LU' })); const requests = h.requests.length;
  await h.act(() => old.onChooseTerritory({ dataset: copy, entry: copy.entries[0], country: 'CH', region: 'ZH' }));
  assert.equal(privateActions(h), 0); assert.equal(h.requests.length, requests); assert.equal(previewFrames.at(-1).territory.region, 'LU');
});

test('A region without released boundaries shows its coverage gap without fetching or reviving the previous retry', async t => {
  const h = await fixture(t); await h.reply(h.requests.at(-1), { message: 'Synthetic unavailable catalogue' }, 503);
  const retry = nativeProps(exactButton(h.container, 'Erneut laden')).onClick;
  const region = h.container.querySelector('select[aria-label="Region wählen"]'), missing = 'region:CH:BE';
  assert.equal([...region.options].some(option => option.value === missing && !option.disabled), true, 'An unsupported region remains explicitly selectable');
  const requests = h.requests.length;
  await h.act(() => nativeProps(region).onChange({ target: { value: missing } }));
  assert.equal(h.requests.length, requests);
  assert.ok([...h.container.querySelectorAll('[role="status"]')].some(node => /Bern/.test(node.textContent) && /noch keine amtlichen Reviergrenzen/.test(node.textContent)));
  const frame = previewFrames.at(-1); assert.equal(frame.territory.country, 'CH'); assert.equal(frame.territory.region, 'BE');
  assert.equal(frame.boundaryCatalogue.phase, 'unavailable'); assert.equal(frame.boundaryCatalogue.data, null); assert.deepEqual(frame.boundaryCatalogue.datasets, []);
  await h.act(retry); assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
  assert.equal([...h.container.querySelectorAll('button')].some(node => node.textContent === 'Erneut laden'), false);
});

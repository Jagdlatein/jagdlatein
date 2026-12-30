// Local public catalogue identities, synthetic geometry and isolated UI doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { ST_GALLEN_ORIGINAL_CATALOGUE } = load('lib/revier-stgallen-catalogue.js');
const { HESSEN_GG_CATALOGUE } = load('lib/revier-hessen-catalogue.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const source = getRevierBoundarySource('CH', 'SG');
const sg = territorySearchRows({ source, entries: ST_GALLEN_ORIGINAL_CATALOGUE }, []);
const values = (rows, query) => matchRevierTerritories(rows, query).map(row => row.entry);

test('SG numbers and names with spaces, hyphens or transliterated umlauts resolve to original territories', () => {
  assert.equal(sg.length, 144);
  assert.strictEqual(values(sg, '  ')[0], sg[0].entry);
  for (const [query, id] of [['56', '56'], ['56 VALENS', '56'], ['Vasoen', '57'], ['Mueselbach', '126'], ['Nord Sennwald', '32'], ['Sennwald Nord', '32']]) {
    assert.strictEqual(values(sg, query)[0], ST_GALLEN_ORIGINAL_CATALOGUE.find(item => item.id === id), query);
  }
  assert.deepEqual(values(sg, 'Kantonales Wildasyl Gamsberg-Nord'), []);
  assert.deepEqual(values(sg, '---'), []);
  assert.deepEqual(values(sg, 'Valens Bütschwil'), []);
});

test('Reordered district numbers and full technical identifiers preserve all Hessen objects', () => {
  const entries = HESSEN_GG_CATALOGUE.map(item => ({ ...item, kind: 'territory' }));
  const rows = territorySearchRows({ source: getRevierBoundarySource('DE', 'HE'), entries }, []);
  for (const term of ['33 buettelborn', 'BÜTTELBORN I (33)', '33', 'kgg kub jb 0001']) {
    assert.strictEqual(values(rows, term)[0], entries[0], term);
  }
  assert.deepEqual(values(rows, ''), entries);
});

test('Kärnten district numbers remain distinct from technical IDs and preserve all parts of a shared district', () => {
  const { KAERNTEN_CATALOGUE, KAERNTEN_SOURCE } = load('lib/revier-kaernten-catalogue.js');
  const rows = territorySearchRows({ entries: KAERNTEN_CATALOGUE, source: KAERNTEN_SOURCE }, []);
  assert.equal(rows.length, 1732);
  assert.equal(values(rows, 'Nr. 203001')[0].name, 'AG Nb Raut');
  assert.equal(values(rows, 'Raut 203001')[0].id, '1');
  const shared = matchRevierTerritories(rows, '205158');
  assert.deepEqual(shared.map(row => row.entry.id), ['344', '345', '346']);
  assert.ok(shared.every(row => row.duplicate));
  const conflict = [{ id: '1', name: 'Hang', districtNumber: '99' }, { id: '2', name: 'Wald', districtNumber: '1' }];
  const sorted = territorySearchRows({ source, entries: conflict.map(entry => ({ ...entry, kind: 'territory' })) }, []);
  assert.equal(values(sorted, '1')[0].id, '2');
});

test('Exact identifier and whole number precede longer numeric matches without excluding partial results', () => {
  const entries = ['123', '21', '312', '12'].map(id => ({ id, name: id === '21' ? 'Tal (12)' : 'Wald', kind: 'territory' }));
  const rows = territorySearchRows({ source, entries }, []);
  assert.deepEqual(values(rows, '12').map(entry => entry.id), ['12', '21', '123', '312']);
  assert.deepEqual(values(rows, ''), entries);
});

test('A renamed copy of a different territory cannot outrank Valens by name or number', () => {
  for (const query of ['Valens', '56', 'Nr. 56', 'Revier 56']) {
    const copy = { country: 'CH', region: 'SG', name: query === 'Valens' ? query : '56', boundarySource: { sourceId: source.id, featureId: '73' } };
    const rows = territorySearchRows({ source, entries: ST_GALLEN_ORIGINAL_CATALOGUE }, [copy]);
    assert.equal(values(rows, query)[0].id, '56', query);
    assert.ok(values(rows, query).some(entry => entry.id === '73'));
  }
});

test('Aliases belong only to a unique saved copy from the same catalogue, country and region', () => {
  const dataset = { source, entries: ST_GALLEN_ORIGINAL_CATALOGUE };
  const copy = { country: 'CH', region: 'SG', name: 'Gämsen Hang', boundarySource: { sourceId: source.id, featureId: '56' } };
  for (const copies of [[], [{ ...copy, region: 'ZH' }], [{ ...copy, country: 'DE' }], [{ ...copy, boundarySource: { sourceId: 'other', featureId: '56' } }], [copy, copy]]) {
    assert.deepEqual(values(territorySearchRows(dataset, copies), 'Gaemsen'), []);
  }
  const rows = territorySearchRows(dataset, [copy]);
  assert.deepEqual(values(rows, 'hang gaemsen 56').map(row => row.name), ['Valens']);
  assert.deepEqual(values(sg, 'Gaemsen'), []);
});

// Reuse the same isolated ReactDOM/StrictMode setup as the quick-choice suite.
const filename = path.join(__dirname, 'test-revier-quick-choice.cjs');
const setup = fs.readFileSync(filename, 'utf8').split('\ntest(')[0];
const { fixture, catalogue, nativeProps, own } = new Function('require', '__dirname',
  setup + '\nreturn {fixture,catalogue,nativeProps,own};')(createRequire(filename), __dirname);
const field = h => h.container.querySelector('input[aria-label="Revier suchen"]');
const type = (h, value) => h.act(() => nativeProps(field(h)).onChange({ target: { value } }));
const clear = h => h.container.querySelector('button[aria-label="Suche leeren"]');
const results = h => [...h.container.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li')];

test('Nur mit Grenze keeps the query, rejects retired options and restores unsupported rows without a fetch', async t => {
  const h = await fixture(t);
  await h.reply(h.requests.at(-1), catalogue());
  const panel = field(h).closest('details');
  await h.act(() => { panel.open = true; nativeProps(panel).onToggle({ currentTarget: panel, target: panel }); });
  const input = panel.querySelector('input[type=checkbox]');
  assert.equal(input.closest('label').textContent.trim(), 'Nur mit Grenze');
  assert.equal(input.checked, false);
  const count = h.requests.length;
  const toggle = nativeProps(input).onChange;
  const oldQuery = nativeProps(field(h)).onChange;
  const held = nativeProps(results(h)[0].querySelector('button')).onClick;
  panel.scrollTop = 100;
  await h.act(() => { toggle({ currentTarget: { checked: true } }); held(); oldQuery({ target: { value: 'Tal' } }); });
  assert.equal(field(h).value, '');
  assert.equal(panel.scrollTop, 0);
  assert.equal(input.checked, true);
  assert.equal(results(h).length, 2);
  assert.equal(h.chosen.length, 0);
  await type(h, 'Nicht unterstuetztes');
  assert.equal(results(h).length, 0);
  assert.match(panel.querySelector('[role=status]').textContent, /Filter ausschalten/);
  await h.act(() => toggle({ currentTarget: { checked: false } }));
  assert.equal(input.checked, true);
  await h.act(() => input.click());
  assert.equal(results(h).length, 1);
  assert.equal(results(h)[0].querySelector('button').disabled, true);
  assert.equal(field(h).value, 'Nicht unterstuetztes');
  assert.equal(h.requests.length, count);
  assert.equal(h.created.length, 0);
});

test('No empty search trap before region choice or with unavailable boundaries, own setup stays direct', async t => {
  const h = await fixture(t, { territory: null, territories: [] });
  assert.equal(field(h), null);
  const select = h.container.querySelector('select[aria-label="Region wählen"]');
  await h.act(() => nativeProps(select).onChange({ target: { value: 'region:CH:UR' } }));
  assert.equal(field(h), null);
  assert.match(h.container.textContent, /Uri sind noch keine amtlichen/);
  await h.click('Eigenes Revier einrichten');
  assert.equal(h.created.length, 1);
  assert.equal(h.requests.length + h.chosen.length, 0);
});

test('At ten saved territories the unsupported region cannot open a disabled setup form', async t => {
  const h = await fixture(t, { territory: null, territories: [] });
  const action = nativeProps(h.container.querySelector('.createFirst')).onClick;
  await h.render({ territories: Array.from({ length: 10 }, (_, id) => own({ id: 'own-' + id })) });
  assert.equal(h.container.querySelector('.createFirst').disabled, true);
  await h.act(action);
  assert.equal(h.created.length, 0);
});

test('Closing and reopening a search retires old clear and select callbacks even for unchanged text', async t => {
  const h = await fixture(t);
  await h.reply();
  const panel = field(h).closest('details');
  const toggle = open => h.act(() => { panel.open = open; nativeProps(panel).onToggle({ currentTarget: panel, target: panel }); });
  await toggle(true);
  await type(h, 'Tal');
  const select = nativeProps(results(h)[0].querySelector('button')).onClick;
  const reset = nativeProps(clear(h)).onClick;
  const previousInput = nativeProps(field(h)).onChange;
  await toggle(false);
  await h.act(select);
  await toggle(true);
  await h.act(() => { reset(); select(); previousInput({ target: { value: 'Wald' } }); });
  assert.equal(field(h).value, 'Tal');
  assert.equal(h.chosen.length, 0);
});

test('Clear restores all rows and focus locally, stale clear and old result cannot select or alter the active query', async t => {
  const data = catalogue(), existing = own({ name: 'Talhütte', boundarySource: data.entries[0].boundarySource });
  const h = await fixture(t, { territories: [existing] });
  await h.reply(h.requests.at(-1), data);
  const count = h.requests.length;
  const panel = field(h).closest('details');
  await h.act(() => { panel.open = true; nativeProps(panel).onToggle({ currentTarget: panel, target: panel }); });
  await type(h, 'talhuette 1');
  assert.equal(results(h).length, 1);
  assert.match(results(h)[0].textContent, /Nr\. 1 · Jagdbezirk Amt/);
  assert.equal(panel.querySelector('[role="status"]').textContent, '1 von 3 Revieren');
  const held = nativeProps(clear(h)).onClick;
  await type(h, '2');
  await h.act(held);
  assert.equal(field(h).value, '2');
  const selectOld = nativeProps(results(h)[0].querySelector('button')).onClick;
  panel.scrollTop = 400;
  await h.act(() => { nativeProps(clear(h)).onClick(); selectOld(); });
  assert.equal(h.chosen.length, 0);
  assert.equal(field(h).value, '');
  assert.equal(clear(h), null);
  assert.equal(results(h).length, 3);
  assert.equal(results(h)[2].querySelector('button').disabled, true);
  assert.equal(h.dom.window.document.activeElement, field(h));
  assert.equal(panel.scrollTop, 0);
  await type(h, 'talhuette');
  await h.click('Revier Synthetisches Waldrevier öffnen');
  assert.equal(h.chosen.length, 1);
  assert.deepEqual(h.chosen[0].entry.boundarySource, data.entries[0].boundarySource);
  assert.equal(h.requests.length, count);
  assert.equal(h.created.length, 0);
});

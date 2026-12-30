// Actual reviewed pages and component lifetimes. No user data, location or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = createLoader();
const { KAERNTEN_SOURCE: source, KAERNTEN_CATALOGUE: catalog, KAERNTEN_FETCHED_AT: fetchedAt,
  KAERNTEN_PAGE_PINS: pages } = load('lib/revier-kaernten-catalogue.js');
const { KAERNTEN_GEOMETRY_SHA256: geometry } = load('lib/revier-kaernten-geometry-pins.js');
const { kaerntenNumberLabel } = load('lib/revier-kaernten-entry.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { normalizeRevierBoundarySource, normalizeRevierDocumentSource } = load('lib/revier-provenance.js');
const { normalizeRevierSettings, EMPTY_REVIER_SETTINGS, importRevierKml, exportRevierKml } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');
const hash = value => createHash('sha256').update(value).digest('hex');
const ref = featureId => ({ sourceId: source.id, featureId, datasetDate: source.datasetDate, fetchedAt, changed: false });
const territory = { id: 'test', country: 'AT', region: 'K', name: 'Testwald', boundary: null, facilities: [], observations: [] };
const marker = entry => 'Nr. ' + entry.districtNumber + ' · ' + entry.category + ' · Objekt ' + entry.id;
const ready = catalog.filter(e => e.kind === 'territory' && e.status === 'ready');

test('Copied result identifiers reach the same single object and reject conflicting nameplates or metadata', () => {
  const rows = territorySearchRows({ source, entries: catalog }, []);
  for (const {entry} of rows) {
    const label = kaerntenNumberLabel(ref(entry.id));
    assert.equal(label, marker(entry));
    for (const query of [label, entry.name + ' · ' + label]) {
      assert.deepEqual(matchRevierTerritories(rows, query).map(row => row.entry.id), [entry.id], query);
    }
  }
  for (const query of ['Raut · Nr. 205158 · Eigenjagd · Objekt 344', 'Nr. 205158 · Gemeindejagd · Objekt 344', 'Nr. 205158 · Eigenjagd · Objekt 347',
    'Nr. 205159 · Eigenjagd · Objekt 344', 'Nr. 205158 · Eigenjagd · Objekt 0344']) {
    assert.deepEqual(matchRevierTerritories(rows, query), []);
  }
  for (const patch of [{ id: '1733' }, { status: 'unsupported' }, { category: 'Sonderjagd' },
    { name: 'Raut' }, { districtNumber: '205158' }, { originalName: null }]) {
    assert.deepEqual(territorySearchRows({source, entries: [{...catalog[0], ...patch}]}, []), []);
  }
  assert.equal(kaerntenNumberLabel({...ref('345'), sourceId: 'other'}), '');
});

test('All 1717 eligible IDs remain usable, references retain map credit but cannot identify a private territory', () => {
  const boundary = { type: 'Polygon', coordinates: [[[14,46.6],[14.01,46.6],[14.01,46.61],[14,46.6]]] };
  const settings = item => ({ ...EMPTY_REVIER_SETTINGS, activeId: item.id, territories: [item] });
  let blocked = 0;
  for (const entry of catalog) {
    const sourceInfo = ref(entry.id);
    assert.deepEqual(normalizeRevierBoundarySource(sourceInfo), sourceInfo);
    const allowed = entry.kind === 'territory' && entry.status === 'ready';
    for (const changed of [true, false]) {
      const candidate = { ...sourceInfo, changed };
      assert.deepEqual(normalizeRevierBoundarySource(candidate, territory), allowed ? candidate : null);
      assert.deepEqual(normalizeRevierDocumentSource(candidate), allowed ? candidate : null);
    }
    if (!allowed) {
      blocked++;
      const item = { ...territory, boundary, boundarySource: sourceInfo };
      assert.equal(normalizeRevierSettings(settings(item)), null);
      assert.throws(() => exportRevierKml(item), /Herkunftsangabe/);
      assert.throws(() => mergeRevierBoundary(territory, item), /Grenzquelle/);
    }
  }
  assert.equal(blocked, 98);
  const item = { ...territory, boundary, boundarySource: { ...ref('345'), changed: true } };
  assert.deepEqual(normalizeRevierSettings(settings(item)).territories[0].boundarySource, item.boundarySource);
  assert.deepEqual(importRevierKml(exportRevierKml(item)).boundarySource, item.boundarySource);
  assert.deepEqual(mergeRevierBoundary(territory, item).boundarySource, item.boundarySource);
});

function response(job, accountKey) {
  const url = new URL(job.url, 'https://example.invalid');
  assert.equal(url.origin + url.pathname, 'https://example.invalid/api/revier/boundaries/kaernten');
  assert.equal(job.options.headers['x-jagdlatein-account-generation'], accountKey);
  const page = url.searchParams.get('page');
  const file = page === null ? 'index.json' : 'page-' + String(Number(page)).padStart(2, '0') + '.json';
  const raw = fs.readFileSync(path.join(__dirname, '../data/geodata/k-jagdgebiete-20260217-v1', file));
  const body = '{"accountKey":"' + accountKey + '","payloadSha256":"' + hash(raw) + '","payload":' + raw + '}';
  return new Response(body, { headers: { 'content-type': 'application/json' } });
}

test('Real K map previews every available category, shared number, individual outline and never substitutes a copy', async t => {
  const selected = [];
  const alias = { ...territory, id: 'copy', name: '203160', boundarySource: ref('1') };
  const h = await fixture(t, { componentName: 'components/RevierTerritoryChoice.js',
    initial: { territory, territories: [alias], onChoose: value => { selected.push(value); return true; } } });
  await h.finish();
  const layer = () => h.sdk.layers.at(-1);
  const end = performance.now() + 60000;
  let cursor = 0;
  while (layer()?.features.size !== 1800) {
    assert.ok(performance.now() < end, 'Full local Kärnten dataset timed out');
    await h.act(() => {
      while (cursor < h.requests.length) {
        const job = h.requests[cursor++];
        job.resolve(response(job, h.props.accountKey));
      }
    });
  }
  const input = h.container.querySelector('input[aria-label="Revier suchen"]');
  const panel = input.closest('details');
  const find = selector => panel.querySelector(selector);
  const buttons = () => [...panel.querySelectorAll('[data-revier-kaernten-types] button')];
  const rows = () => [...panel.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li')];
  const view = () => find('[data-revier-search-map]');
  async function type(value) {
    if (!panel.open) await h.act(() => panel.querySelector('summary').click());
    assert.ok(panel.open);
    if (input.value !== value) await h.act(() => propsOf(input).onChange({ target: { value } }));
  }
  function highlighted(expected) {
    assert.equal(panel.open, false);
    const items = [...layer().features.values()].filter(f => layer().style(f).strokeColor === '#ffd45d');
    assert.equal(items.length, expected.length);
    const hashes = items.map(f => {
      assert.deepEqual(f.data.properties, { role: 'official' });
      return hash(JSON.stringify(f.data.geometry));
    });
    assert.deepEqual(hashes.sort(), expected.map(e => geometry[e.id]).sort());
    assert.equal(h.requests.length, pages.length + 1);
    assert.equal(h.sdk.geocodes.length + selected.length + h.location.length, 0);
  }
  await type('');
  assert.equal(rows().length, 1732);
  assert.equal(find('[data-revier-municipalities]'), null);
  assert.deepEqual(buttons().map(b => b.getAttribute('aria-label')), [
    'Eigenjagd · 1236 Umrisse auf Karte zeigen', 'Gemeindejagd · 439 Umrisse auf Karte zeigen',
    'Sonderjagd · 42 Umrisse auf Karte zeigen'
  ]);
  for (const selector of ['li > button:first-child','[data-revier-preview-one]']) {
    const labels = [...panel.querySelectorAll(selector)].map(b => b.getAttribute('aria-label'));
    assert.equal(labels.length, selector.startsWith('li') ? 1732 : 1717);
    assert.equal(new Set(labels).size, labels.length);
  }
  for (const [index,category] of ['Eigenjagd','Gemeindejagd','Sonderjagd'].entries()) {
    await type('');
    await h.act(() => buttons()[index].click());
    assert.equal(input.value, category);
    highlighted(ready.filter(entry => entry.category === category));
    await h.click('Region anzeigen');
    highlighted([]);
  }
  await type('');
  const staleType = propsOf(buttons()[0]).onClick;
  await type('206 137');
  await h.act(staleType);
  assert.ok(panel.open);
  assert.equal(rows().length, 2);
  assert.equal(buttons().length, 0);
  await h.act(() => input.dispatchEvent(new h.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  highlighted(ready.filter(e => ['700','701'].includes(e.id)));
  await type('Nr. 205158');
  assert.equal(rows().length, 3);
  for (const [i, row] of rows().entries()) {
    const expected = 'Nr. 205158 · Eigenjagd · Objekt ' + (344 + i);
    assert.equal(row.querySelector('[data-revier-kaernten-number]').textContent, expected);
    for (const button of row.querySelectorAll('button')) assert.ok(button.getAttribute('aria-label').includes(expected));
  }
  const oldChoice = propsOf(rows()[0].querySelector('button')).onClick;
  const oldPreview = propsOf(rows()[1].querySelector('[data-revier-preview-one]')).onClick;
  await type('203160');
  await h.act(() => { oldChoice(); oldPreview(); });
  assert.ok(panel.open);
  assert.equal(view(), null);
  assert.equal(rows().length, 1);
  assert.match(rows()[0].textContent, /Geometrie nicht verfügbar/);
  assert.equal(rows()[0].querySelector('button').disabled, true);
  assert.equal(find('[data-revier-preview-one]'), null);
  await type('Kennung 345');
  await h.act(() => find('[data-revier-preview-one]').click());
  highlighted(ready.filter(e => e.id === '345'));
  await type('205158');
  await h.act(() => view().click());
  highlighted(ready.filter(e => e.districtNumber === '205158'));
  await type('Objekt 346');
  await h.act(() => rows()[0].querySelector('button').click());
  assert.equal(selected.length, 1);
  const { dataset, entry } = selected[0];
  assert.strictEqual(entry, dataset.entries.find(e => e.id === '346'));
  assert.equal(entry.districtNumber, '205158');
  assert.equal(h.requests.length, pages.length + 1);
});

test('Separate import list and detail distinguish the three objects with Nr. 205158 without applying an old preview', async t => {
  const chosen = [];
  const h = await fixture(t, { componentName:'components/RevierBoundaryPicker.js',
    initial: {territory, onSelect: (...args) => chosen.push(args)} });
  const { getKaerntenBoundaryResponse } = h.loader('lib/revier-kaernten-server.js');
  async function reply(id) {
    const job = h.requests.at(-1);
    assert.equal(job.url, '/api/revier/boundaries?country=AT&region=K' + (id ? '&id=' + id : ''));
    const data = await getKaerntenBoundaryResponse({country:'AT', region:'K', ...(id && {id})});
    await h.act(() => job.resolve(Response.json({...data, accountKey:h.props.accountKey})));
  }
  await h.click('Verfügbare Reviere abrufen');
  await reply();
  const select = h.container.querySelector('[aria-label="Kärntner Revier wählen"]');
  const all = [...select.options].filter(o => o.value);
  assert.equal(all.length, 1815);
  assert.equal(all.filter(o => o.disabled).length, 98);
  const options = all.filter(o => o.textContent.includes('Nr. 205158'));
  assert.deepEqual(options.map(o => o.value), ['344','345','346']);
  const change = id => h.act(() => propsOf(select).onChange({currentTarget:{value:id}}));
  for (const o of options) {
    const item = ready.find(e => e.id === o.value);
    assert.equal(o.textContent, item.name + ' · ' + marker(item));
  }
  const preview = async id => {
    await change(id);
    await h.click('Grenze zur Vorschau laden');
    await reply(id);
    for (let i = 0; i < 200 && !h.container.querySelector('h4'); i++) await h.act();
    const title = h.container.querySelector('h4');
    assert.ok(title?.parentElement.textContent.includes('Nr. 205158 · Eigenjagd · Originalobjekt ' + id));
    return propsOf(h.button('Zur Importvorschau übernehmen')).onClick;
  };
  const prior = await preview('344');
  const latest = await preview('346');
  await h.act(prior);
  assert.equal(chosen.length, 0);
  await h.act(() => { latest(); latest(); });
  assert.equal(chosen.length, 1);
  assert.equal(hash(JSON.stringify(chosen[0][0])), geometry['346']);
  assert.deepEqual(chosen[0][2], ref('346'));
});

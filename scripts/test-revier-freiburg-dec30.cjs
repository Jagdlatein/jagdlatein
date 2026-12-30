// Only isolated account, map and transport doubles. No GPS, customer data or provider access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { fixture } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const { openLegend } = require('./helpers/revier-legend.cjs');
const React = local('react');
const load = createLoader();
const { FREIBURG, regionalSource, regionalIndex, regionalTerritoryId, isDrawableRegionalReference } = load('lib/revier-regional-sources.js');
const { normalizeRevierBoundarySource } = load('lib/revier-provenance.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { territorySearchRows } = load('lib/revier-territory-search.js');
const profile = { country: 'CH', region: 'FR' };
const source = regionalSource(FREIBURG), index = regionalIndex(FREIBURG);
const pages = index.pages.map((_, i) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', FREIBURG, i + '.json')));
const rows = pages.flatMap(part => JSON.parse(part));
const key = '11111111-1111-4111-8111-111111111111', generation = 'x-jagdlatein-account-generation';
const sector = n => rows.find(e => e.id === n);
const outline = id => 'official:' + FREIBURG + ':' + id;
const unavailable = ['0907', '1108', '1603'];

test('FR retains all official sector numbers, three undrawn outlines and both date roles', () => {
  assert.equal(FREIBURG, 'ch-fr-wildsektoren-20261214');
  assert.equal(source.referenceOnly, true);
  assert.equal(source.dateLabel, 'Metadatenstand');
  assert.equal(source.datasetDate, '2026-12-14');
  assert.equal(index.fetchedAt, '2026-12-30T08:32:17.000Z');
  assert.equal(load('lib/revier-sources.js').getRevierCoverage('CH','FR').boundary.label, 'Freiburg · Wildsektoren zur Orientierung');
  assert.equal(source.attribution, '© Staat Freiburg');
  assert.equal(createHash('sha256').update(Buffer.concat(pages)).digest('hex'), '32546f31bec6384e5f5a61e9046f23d9183d4229637bae21e69c89d18ab08adf');
  assert.equal(pages.length, 3);
  assert.equal(new Set(index.ids).size, 103);
  assert.deepEqual(index.ids, rows.map(e => e.id));
  assert.deepEqual(index.blocked, index.ids);
  assert.deepEqual(rows.filter(e => !e.geometry).map(e => e.id).sort(), unavailable);
  assert.equal(rows.reduce((n, e) => n + (e.geometry?.coordinates.flat(Infinity).length || 0) / 2, 0), 79765);
  assert.deepEqual(['0805','0906','1301'].map(id => sector(id).geometry.coordinates[0].length), [1136,1045,977]);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), ['id','name','kind','geometry']);
    assert.match(row.id, /^\d{4}$/);
    assert.equal(row.name, 'Wildsektor ' + row.id);
    assert.equal(row.kind, 'reference-area');
    assert.equal(regionalTerritoryId(FREIBURG, row.id), false);
    assert.equal(isDrawableRegionalReference(FREIBURG, row.id), !unavailable.includes(row.id));
    assert.equal(normalizeRevierBoundarySource({ sourceId: FREIBURG, featureId: row.id, datasetDate: source.datasetDate, fetchedAt: index.fetchedAt, changed: false }, profile), null);
  }
  assert.deepEqual(territorySearchRows({ source, entries: rows }, []), []);
});

test('FR cannot be accepted as own, protected or leased land and missing shapes cannot be substituted', () => {
  const geometry = sector('0101').geometry;
  for (const id of ['0101', '101', ...unavailable, '0101:1', '0000']) {
    for (const role of ['official', 'own', 'active', 'protected', 'reference']) {
      if (role === 'reference' && id === '0101') continue;
      assert.throws(() => createRevierGoogleFeatures([{ role, key: outline(id), geometry }]));
    }
  }
});

test('FR offers the canton’s own link and explains the limitations without an import action', async t => {
  const h = await fixture(t, { componentName: 'components/RevierBoundaryPicker.js',
    initial: { territory: { ...profile, id: 'local', name: 'Test', boundary: null }, onSelect: () => assert.fail('import') } });
  const guide = h.container.querySelector('section[aria-label="Gebietsgrenze und amtliche Karten"]');
  assert.equal(guide.querySelector('select').value, 'FR');
  assert.match(guide.textContent, /Freiburg · Patentjagd/);
  assert.match(guide.textContent, /100 von 103 Wildsektoren.*0907, 1108 und 1603.*0805, 0906 und 1301.*Kurven.*Katalogeintrag/);
  assert.match(guide.textContent, /keine privaten Pachtreviere/);
  assert.equal(guide.querySelectorAll('button').length, 0);
  assert.equal(guide.querySelector('details').open, false);
  assert.equal(guide.querySelector('details a').textContent, '© Staat Freiburg');
  assert.equal(guide.querySelector('details a').href, source.url);
  assert.equal(h.requests.length, 0);
});

const selector = h => h.container.querySelector('select[aria-label="Region wählen"]');
const paths = h => [...h.container.querySelectorAll('svg path[role="button"]')];
const panel = h => h.container.querySelector('aside[aria-label="Ausgewählter Wildsektor"]');
const layer = h => h.sdk.layers.at(-1);
async function select(h, id) {
  await h.act(() => {
    const menu = selector(h);
    menu.value = id;
    menu.dispatchEvent(new h.window.Event('change', { bubbles: true }));
  });
  assert.equal(selector(h).value, id);
}
async function until(h, done) {
  const deadline = performance.now() + 20000;
  while (!done() && performance.now() < deadline && !h.container.querySelector('[role="alert"]')) {
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 12)); });
  }
  assert.ok(done(), h.container.textContent.slice(-540));
}
async function open(t, google, main = false) {
  const h = await fixture(t, main ? { main: true } : {
    componentName: 'components/RevierTerritoryChoice.js',
    ...(!google && { configuration: { enabled: 'false' } }),
    initial: { territory: null, territories: [], onChoose: () => assert.fail('No sector adoption') },
  });
  const original = globalThis.fetch, jobs = [];
  globalThis.fetch = (url, options) => {
    const address = new URL(url, h.window.location.href);
    if (address.origin !== h.window.location.origin || address.pathname !== '/api/revier/boundaries/regional') return original(url, options);
    assert.equal(address.searchParams.get('source'), FREIBURG);
    assert.equal(options.credentials, 'same-origin');
    assert.equal(new Headers(options.headers).get(generation), key);
    return new Promise(resolve => jobs.push({ resolve, page: address.searchParams.get('page'), signal: options.signal }));
  };
  if (main) {
    const area = { id: 'synthetic', ...profile, name: 'Meine Skizze', boundary: null, facilities: [], observations: [] };
    const request = h.requests.find(req => req.url === '/api/account/revier' && !req.options.signal.aborted);
    await h.act(() => request.resolve(Response.json({ accountKey: key, revision: 3,
      settings: { version: 1, territories: [area], activeId: area.id, channels: { email: false, push: false } },
      deliveryReady: false, delivery: { message: 'Synthetic delivery disabled' },
    })));
  } else {
    await select(h, FREIBURG);
    assert.equal(selector(h).selectedOptions[0].textContent, 'Freiburg · Wildsektoren');
    assert.match(h.container.textContent, /Metadatenstand: 2026-12-14/);
  }
  const deliver = async (page, owner = key) => {
    await until(h, () => jobs.some(j => j.page === String(page)));
    const pending = jobs.filter(j => j.page === String(page));
    for (const job of pending) {
      await h.act(() => job.resolve(new Response(pages[page], { headers: { [generation]: owner, 'content-type': 'application/json' } })));
    }
  };
  return { ...h, jobs, deliver };
}

for (const [mode, google, main] of [['SVG', false, false], ['Google', true, false], ['own map', true, true]]) {
  test(mode + ' FR displays the complete reference layer only after all parts and opens a neutral sector detail', async t => {
    const h = await open(t, google, main);
    for (const page of [0,1,2]) {
      assert.equal(paths(h).length, 0);
      assert.ok(!layer(h)?.features.size);
      await h.deliver(page);
    }
    if (google) await h.finish();
    else if (h.container.querySelector('[aria-label="Nur Grenzen anzeigen"]')) await h.click('Nur Grenzen anzeigen');
    await until(h, () => (google ? layer(h)?.features.size : paths(h).length) === 100);
    assert.equal(h.container.querySelectorAll('[aria-label="Revier suchen"],[aria-label="Verfügbare Reviere"]').length, 0);
    assert.match(h.container.querySelector('footer [data-revier-layer-counts]').textContent, /100 von 103 Wildsektoren/);
    assert.match(h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]').textContent, /© Staat Freiburg/);
    if (google) {
      const features = [...layer(h).features.values()];
      for (const feature of features) assert.deepEqual(feature.data.properties, { role: 'reference' });
      const feature = features.find(f => JSON.stringify(f.data.geometry) === JSON.stringify(sector('0805').geometry));
      assert.ok(feature);
      const click = layer(h).listeners.find(item => item.name === 'click' && !item.removed);
      await h.act(() => click.handler({ feature, stop() {} }));
    } else {
      const shapes = paths(h);
      assert.deepEqual(shapes.map(p => p.querySelector('title').textContent).sort(), rows.filter(r => r.geometry).map(r => r.name).sort());
      assert.ok(shapes.every(p => p.classList.contains('referenceBoundary') && p.getAttribute('d').length > 10));
      const item = shapes.find(p => p.querySelector('title').textContent === 'Wildsektor 0805');
      await h.act(() => item.dispatchEvent(new h.window.MouseEvent('click', { bubbles: true })));
    }
    assert.match(panel(h).textContent, /Wildsektor 0805.*kein Pachtrevier.*Keine Revierübernahme.*© Staat Freiburg/);
    assert.doesNotMatch(panel(h).textContent, /Dieses Revier öffnen|Zur Importvorschau übernehmen/);
    await h.click('Wildsektor schliessen');
    assert.equal(panel(h), null);
    const picker = await openLegend(h);
    const legend = h.container.querySelector('[data-revier-boundary-legend]');
    assert.match(legend.textContent, /Nur zur Orientierung · Blaugrau: Wildsektoren · keine Pachtreviere/);
    assert.doesNotMatch(legend.textContent, /Türkis:|Rot:|Goldgelb:/);
    if (main) assert.match(legend.textContent, /Gelb: ausgewähltes Revier · Weiss: weitere eigene/);
    else assert.doesNotMatch(legend.textContent, /Gelb:|Weiss:/);
    if (!google) {
      const options = [...picker.options].filter(option => option.value);
      assert.equal(options.length, 100);
      assert.ok(options.every(option => /^Wildsektor \d{4}$/.test(option.textContent)));
      assert.ok(unavailable.every(id => !options.some(option => option.value === outline(id))));
      await h.act(() => {
        picker.value = outline('0103');
        picker.dispatchEvent(new h.window.Event('change', { bubbles: true }));
      });
      assert.match(panel(h).textContent, /Wildsektor 0103.*Keine Revierübernahme/);
    }
    assert.equal(h.location.length, 0);
    assert.ok(h.requests.every(req => main && ['/api/account/revier','/api/revier/updates?country=CH&region=FR'].includes(req.url) && !req.options.body));
  });
}

test('Leaving FR during part two permanently retires its delivery and attribution', async t => {
  const h = await open(t, false);
  await h.deliver(0);
  await until(h, () => h.jobs.length === 2);
  await select(h, 'region:CH:BL');
  assert.ok(h.jobs[1].signal.aborted);
  await h.deliver(1);
  assert.equal(h.jobs.length, 2);
  assert.equal(paths(h).length, 0);
  assert.doesNotMatch(h.container.textContent, /Wildsektor 0805|© Staat Freiburg/);
});

test('A foreign generation on the last page cannot publish even the first sector', async t => {
  const h = await open(t, false);
  await h.deliver(0);
  await h.deliver(1);
  await h.deliver(2, '22222222-2222-4222-8222-222222222222');
  await until(h, () => h.container.querySelector('[role="alert"]'));
  assert.equal(paths(h).length, 0);
  assert.doesNotMatch(h.container.textContent, /Wildsektor 0805/);
});

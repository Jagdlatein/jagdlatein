// Historical MG archive, chooser, map hook, SVG and Google adapter. Only in-memory
// account/transport/SDK doubles, with no live provider, GPS or account access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { fixture } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const React = local('react');
const load = createLoader();
const { MOENCHENGLADBACH_ARCHIVE: MG, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const source = regionalSource(MG);
const account = '11111111-1111-4111-8111-111111111111';
const generation = 'x-jagdlatein-account-generation';

const selected = h => h.container.querySelector('select[aria-label="Region wählen"]');
const paths = h => [...h.container.querySelectorAll('svg path[role="button"]')];
const info = h => h.container.querySelector('aside[aria-label="Historischer Jagdbezirk"]');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function archive() {
  assert.equal(MG, 'de-nw-moenchengladbach-jagdbezirke-200403');
  const bytes = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', MG, '0.json'));
  assert.equal(digest(bytes), '98b68b135688b25d6573f6cc2e89109469bee25e2ea73fc31f88d2f75f1718b5');
  return bytes;
}


test('MG keeps exactly the historical districts, a dated legend and an unaltered inner ring', () => {
  const bytes = archive(), rows = JSON.parse(bytes), meta = regionalIndex(MG);
  assert.equal(source.country, 'DE');
  assert.equal(source.region, 'NW');
  assert.equal(source.referenceOnly, true);
  assert.equal(source.partial, true);
  assert.equal(source.datasetDate, '2004-03');
  assert.match(source.notice, /Archiv März 2004/);
  assert.equal(source.licenseUrl, 'https://www.govdata.de/dl-de/zero-2-0');
  assert.equal(meta.fetchedAt, '2026-12-30T11:43:29.822Z');
  assert.deepEqual(meta.pages, [{ bytes: 265671, sha256: digest(bytes), count: 30, positions: 6857, ready: 30 }]);
  assert.deepEqual(meta.ids, Array.from({ length: 31 }, (_, i) => String(i + 16)).filter(id => id !== '33'));
  assert.deepEqual(meta.blocked, meta.ids);
  assert.deepEqual(rows.map(row => row.id), meta.ids);
  assert.equal(rows.find(row => row.id === '22').name, 'Jadgbezirk Mönchengladbach VII');
  const { normalizeRevierBoundarySource } = load('lib/revier-provenance.js');
  let positions = 0;
  for (const row of rows) {
    assert.equal(row.kind, 'reference-area');
    assert.match(row.name, /^(Jagdbezirk|Jadgbezirk) (Mönchengladbach|Rheydt|Wickrath) /);
    assert.equal(regionalTerritoryId(MG, row.id), false);
    const proof = { sourceId: MG, featureId: row.id, datasetDate: source.datasetDate, fetchedAt: meta.fetchedAt, changed: false };
    assert.ok(normalizeRevierBoundarySource(proof));
    assert.equal(normalizeRevierBoundarySource(proof, { country: 'DE', region: 'NW' }), null);
    assert.equal(row.geometry.type, 'Polygon');
    const rings = row.geometry.coordinates;
    if (row.id === '34') assert.deepEqual(rings.map(ring => ring.length), [161, 8]);
    else assert.equal(rings.length, 1);
    rings.forEach((ring, index) => {
      assert.deepEqual(ring[0], ring.at(-1));
      const area = ring.slice(1).reduce((sum, [x,y], i) => sum + ring[i][0]*y - x*ring[i][1], 0);
      assert.ok(index ? area < 0 : area > 0);
      positions += ring.length;
    });
  }
  assert.equal(positions, 6857);
  assert.deepEqual(load('lib/revier-territory-search.js').territorySearchRows({ source, entries: rows }, []), []);
});

async function choose(h, id) {
  await h.act(() => {
    const input = selected(h);
    input.value = id;
    input.dispatchEvent(new h.window.Event('change', { bubbles: true }));
  });
  assert.equal(selected(h).value, id);
}

async function preview(t, google = false) {
  const chosen = [], jobs = [];
  const h = await fixture(t, {
    componentName: 'components/RevierTerritoryChoice.js',
    ...(!google && { configuration: { enabled: 'false' } }),
    initial: { territory: null, territories: [], onCreate() { assert.fail('No setup through an archive'); }, onChoose(value) { chosen.push(value); return true; } },
  });
  assert.equal(h.requests.length, 0);
  const options = [...selected(h).options].filter(option => option.value === MG);
  assert.equal(options.length, 1);
  assert.match(options[0].textContent, /Mönchengladbach · Archiv 2004 · Nordrhein-Westfalen/);
  // The shared fixture restores fetch and checks for unexpected requests.
  const fallback = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    const address = new URL(url, h.window.location.href);
    if (address.origin !== h.window.location.origin || address.pathname !== '/api/revier/boundaries/regional') return fallback(url, options);
    return new Promise(resolve => jobs.push({ address, options, resolve }));
  };
  await choose(h, MG);
  assert.equal(jobs.length, 1);
  const job = jobs[0];
  assert.deepEqual([...job.address.searchParams], [['source', MG], ['page', '0']]);
  assert.equal(job.options.credentials, 'same-origin');
  assert.equal(job.options.cache, 'no-store');
  assert.equal(job.options.body, undefined);
  assert.equal(new Headers(job.options.headers).get(generation), account);
  assert.equal(paths(h).length, 0);
  assert.match(h.container.textContent, /Archiv März 2004/);
  assert.doesNotMatch(h.container.textContent, /Noch keine Reviergrenze|30 historische Jagdbezirke|Banngebiete|Bann- und Schongebiete|Schutzflächen|Türkis:|Rot:/);
  const deliver = (key = account) => h.act(() => job.resolve(new Response(archive(), {
    headers: { [generation]: key, 'content-type': 'application/json' },
  })));
  return { ...h, chosen, jobs, job, deliver };
}

async function until(h, done) {
  const deadline = performance.now() + 10000;
  while (!done() && !h.container.querySelector('[role="alert"]') && performance.now() < deadline) {
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  }
  assert.ok(done(), h.container.textContent.slice(-750));
}


for (const google of [false, true]) test((google ? 'Google' : 'SVG') + ' inspects each of 30 historical MG districts without creating a territory', async t => {
  const h = await preview(t, google);
  await h.deliver();
  if (google) await h.finish();
  else if (h.container.querySelector('[aria-label="Nur Grenzen anzeigen"]')) await h.click('Nur Grenzen anzeigen');
  const layer = () => h.sdk.layers.at(-1);
  await until(h, () => (google ? layer()?.features.size : paths(h).length) === 30);
  assert.doesNotMatch(h.container.textContent, /Eigenes Revier einrichten/);
  assert.equal(h.container.querySelectorAll('[aria-label="Revier suchen"]').length, 0);
  assert.equal(h.container.querySelectorAll('[aria-label="Verfügbare Reviere"]').length, 0);
  assert.match(h.container.querySelector('footer [data-revier-layer-counts]').textContent, /30 historische Jagdbezirke · März 2004/);
  assert.match(h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]').textContent, /Stadt Mönchengladbach/);
  const rows = JSON.parse(archive());
  for (const row of rows) {
    if (google) {
      const feature = [...layer().features.values()].find(item => JSON.stringify(item.data.geometry) === JSON.stringify(row.geometry));
      assert.ok(feature, row.name);
      assert.deepEqual(feature.data.properties, { role: 'reference' });
      const click = layer().listeners.find(item => item.name === 'click' && !item.removed);
      await h.act(() => click.handler({ feature, stop() {} }));
    } else {
      const path = paths(h).find(item => item.querySelector('title')?.textContent === row.name);
      assert.ok(path?.classList.contains('referenceBoundary'), row.name);
      assert.match(path.getAttribute('aria-label'), /Jagdbezirk · Archiv März 2004/);
      assert.ok(path.getAttribute('d').length > 10);
      await h.act(() => path.dispatchEvent(new h.window.MouseEvent('click', { bubbles: true })));
    }
    const panel = info(h);
    assert.ok(panel?.textContent.includes(row.name), row.name);
    assert.match(panel.textContent, /Historischer Jagdbezirk.*Archiv März 2004.*Revierübernahme/);
    assert.doesNotMatch(panel.textContent, /Dieses Revier öffnen|Zur Importvorschau übernehmen/);
    assert.equal(h.chosen.length, 0);
    await h.click('Archivansicht schliessen');
  }
  const picker = await require('./helpers/revier-legend.cjs').openLegend(h);
  assert.equal([...picker.options].filter(option => option.value).length, 30);
  const legend = h.container.querySelector('[data-revier-boundary-legend]');
  assert.match(legend.textContent, /^Nur zur Orientierung · Blaugrau: historische Jagdbezirke · März 2004/);
  assert.doesNotMatch(legend.textContent, /Gelb:|Goldgelb:|Weiss:|Türkis:|Rot:/);
  assert.doesNotMatch(h.container.textContent, /Noch keine Reviergrenze|Banngebiet|Schutzflächen/);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.requests.length, 0);
  assert.equal(h.location.length, 0);
});

test('A retired MG response cannot populate the next region or create an own boundary', async t => {
  const h = await preview(t);
  await choose(h, 'region:CH:BL');
  assert.ok(h.job.options.signal.aborted);
  await h.deliver();
  assert.equal(paths(h).length, 0);
  assert.equal(h.chosen.length, 0);
  assert.doesNotMatch(h.container.textContent, /Rheydt|Stadt Mönchengladbach/);
});

test('A valid MG page tagged for another account remains hidden', async t => {
  const h = await preview(t);
  await h.deliver('22222222-2222-4222-8222-222222222222');
  await until(h, () => h.container.querySelector('[role="alert"]'));
  assert.match(h.container.textContent, /Archiv März 2004/);
  assert.doesNotMatch(h.container.textContent, /Noch keine Reviergrenze|30 historische Jagdbezirke|Banngebiete|Bann- und Schongebiete|Schutzflächen|Türkis:|Rot:/);
  assert.equal(paths(h).length, 0);
  assert.equal(h.chosen.length, 0);
  assert.equal(h.container.querySelectorAll('[aria-label="Verfügbare Reviere"]').length, 0);
});

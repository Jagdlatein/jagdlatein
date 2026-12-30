// Real Zug archive, chooser, map hook, SVG and Google adapter. Only in-memory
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
const { ZUG, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const source = regionalSource(ZUG);
const account = '11111111-1111-4111-8111-111111111111';
const generation = 'x-jagdlatein-account-generation';
const expected = ['Ennetsee (1)', 'Reusstal (2)', 'Baar (3)', 'Seewald (4)', 'Hürital (5)', 'Raten (6)'];
const selected = h => h.container.querySelector('select[aria-label="Region wählen"]');
const paths = h => [...h.container.querySelectorAll('svg path[role="button"]')];
const info = h => h.container.querySelector('aside[aria-label="Ausgewählte Reviergrenze"]');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function archive() {
  assert.equal(ZUG, 'ch-zg-jagdbezirke-20080312');
  const bytes = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', ZUG, '0.json'));
  assert.equal(digest(bytes), 'fe80123d06b9fd922e50e5b2460911b42428f85486c1eeec1f799856504bb3c1');
  return bytes;
}

test('ZG archive keeps all six district numbers, names and original coordinate counts, with no adoption', () => {
  const bytes = archive(), entries = JSON.parse(bytes), meta = regionalIndex(ZUG);
  assert.equal(source.country, 'CH');
  assert.equal(source.region, 'ZG');
  assert.equal(source.referenceOnly, true);
  assert.equal(source.datasetDate, '2008-03-12');
  assert.equal(source.dateLabel, 'Erfassung');
  assert.equal(meta.fetchedAt, '2026-12-30T07:19:44.329Z');
  assert.deepEqual(meta.pages, [{ bytes: bytes.length, sha256: digest(bytes), count: 6, positions: 6736, ready: 6 }]);
  assert.deepEqual(meta.ids, ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(meta.blocked, meta.ids);
  assert.deepEqual(entries.map(row => row.id), meta.ids);
  assert.deepEqual(entries.map(row => row.name), expected);
  assert.deepEqual(entries.map(row => row.geometry.coordinates[0].length), [631, 972, 1443, 925, 865, 1900]);
  for (const entry of entries) {
    assert.equal(entry.kind, 'reference-area');
    assert.equal(regionalTerritoryId(ZUG, entry.id), false);
  }
  assert.deepEqual(load('lib/revier-territory-search.js').territorySearchRows({ source, entries }, []), []);
});

test('Swiss guide separates Zug’s six planning districts from the 2020 PDF and private leases', async t => {
  const h = await fixture(t, { componentName: 'components/RevierSwissBoundaryGuide.js' });
  const region = h.container.querySelector('select[aria-label="Kanton für amtliche Karten"]');
  const original = h.window.location.href;
  const choose = code => h.act(() => { region.value = code; region.dispatchEvent(new h.window.Event('change', { bubbles: true })); });
  await choose('ZG');
  assert.equal(h.container.querySelector('h4').textContent, 'Zug · Patentjagd');
  const text = [...h.container.querySelectorAll('div>p')].map(p => p.textContent).join(' ');
  assert.match(text, /sechs Jagdbezirke.*Jagdplanung.*keine privaten Pachtreviere/);
  assert.match(text, /12\. März 2008/);
  assert.match(text, /19\. Mai 2020/);
  assert.match(text, /nicht als eigenes Revier übernehmen/);
  assert.match(text, /weder aktuelle Jagdgrenzen noch eine Jagdberechtigung/);
  const details = h.container.querySelector('details');
  assert.equal(details.open, false);
  assert.ok([...details.querySelectorAll('a')].some(link => link.href === source.termsUrl));
  assert.match(details.textContent, /GIS Kanton Zug/);
  await choose('SG');
  assert.doesNotMatch(h.container.textContent, /GIS Kanton Zug|12\. März 2008/);
  assert.equal(h.window.location.href, original);
  assert.equal(h.requests.length, 0);
});

test('The Swiss boundary importer offers only the guide for Zug and makes no import request', async t => {
  const h = await fixture(t, {
    componentName: 'components/RevierBoundaryPicker.js',
    initial: {
      territory: { id: 'synthetic', country: 'CH', region: 'ZG', name: 'Synthetic', boundary: null },
      onSelect() { assert.fail('A planning district must never be adopted'); },
    },
  });
  const section = h.container.querySelector('section[aria-label="Gebietsgrenze und amtliche Karten"]');
  assert.ok(section);
  assert.equal(section.querySelector('select[aria-label="Kanton für amtliche Karten"]').value, 'ZG');
  assert.match(section.textContent, /Zug · Jagdbezirke/);
  assert.match(section.textContent, /nicht als eigenes Revier übernehmen/);
  assert.equal(section.querySelectorAll('button').length, 0);
  assert.equal(h.requests.length, 0);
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
    initial: { territory: null, territories: [], onChoose(value) { chosen.push(value); return true; } },
  });
  assert.equal(h.requests.length, 0);
  const options = [...selected(h).options].filter(option => option.value === ZUG);
  assert.equal(options.length, 1);
  assert.match(options[0].textContent, /Zug.*Jagdbezirke/);
  // The shared fixture restores fetch and checks for unexpected requests.
  const fallback = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    const address = new URL(url, h.window.location.href);
    if (address.origin !== h.window.location.origin || address.pathname !== '/api/revier/boundaries/regional') return fallback(url, options);
    return new Promise(resolve => jobs.push({ address, options, resolve }));
  };
  await choose(h, ZUG);
  assert.equal(jobs.length, 1);
  const job = jobs[0];
  assert.deepEqual([...job.address.searchParams], [['source', ZUG], ['page', '0']]);
  assert.equal(job.options.credentials, 'same-origin');
  assert.equal(job.options.cache, 'no-store');
  assert.equal(job.options.body, undefined);
  assert.equal(new Headers(job.options.headers).get(generation), account);
  assert.equal(paths(h).length, 0);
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

test('A manual Zug territory with no source or shape opens the six reference areas on the ordinary map', async t => {
  const h = await fixture(t, { main: true });
  const pending = h.requests.find(req => req.url === '/api/account/revier' && !req.options.signal.aborted);
  assert.ok(pending);
  const area = { id: 'synthetic', country: 'CH', region: 'ZG', name: 'Eigenes Testgebiet', boundary: null, facilities: [], observations: [] };
  const fallback = globalThis.fetch, requests = [];
  globalThis.fetch = (url, options) => {
    const address = new URL(url, h.window.location.href);
    if (address.origin !== h.window.location.origin || address.pathname !== '/api/revier/boundaries/regional') return fallback(url, options);
    return new Promise(resolve => requests.push({ address, options, resolve }));
  };
  await h.act(() => pending.resolve(Response.json({
    accountKey: account, revision: 3,
    settings: { version: 1, territories: [area], activeId: area.id, channels: { email: false, push: false } },
    deliveryReady: false, delivery: { message: 'Synthetic delivery disabled' },
  })));
  // StrictMode retires its first request. Only one request may still be active
  // before the successful reader closes its own signal in finally.
  assert.equal(requests.filter(req => !req.options.signal.aborted).length, 1);
  for (const request of requests) {
    assert.deepEqual([...request.address.searchParams], [['source', ZUG], ['page', '0']]);
    assert.equal(request.options.body, undefined);
    await h.act(() => request.resolve(new Response(archive(), { headers: { [generation]: account, 'content-type': 'application/json' } })));
  }
  await h.finish();
  const layer = () => h.sdk.layers.at(-1);
  await until(h, () => layer()?.features.size === 6);
  const feature = [...layer().features.values()][0];
  assert.deepEqual(feature.data.properties, { role: 'reference' });
  const listener = layer().listeners.find(item => item.name === 'click' && !item.removed);
  await h.act(() => listener.handler({ feature, stop() {} }));
  assert.match(info(h).textContent, /Jagdbezirk/);
  assert.doesNotMatch(info(h).textContent, /Dieses Revier öffnen|Zur Importvorschau übernehmen/);
  assert.match(h.container.textContent, /Eigenes Testgebiet/);
  assert.ok(h.requests.every(item => ['/api/account/revier', '/api/revier/updates?country=CH&region=ZG'].includes(item.url) &&
    (!item.options.method || item.options.method === 'GET') && item.options.body === undefined));
});

for (const google of [false, true]) test((google ? 'Google' : 'SVG') + ' inspects each of six neutral Zug districts without creating a territory', async t => {
  const h = await preview(t, google);
  await h.deliver();
  if (google) await h.finish();
  else if (h.container.querySelector('[aria-label="Nur Grenzen anzeigen"]')) await h.click('Nur Grenzen anzeigen');
  const layer = () => h.sdk.layers.at(-1);
  await until(h, () => (google ? layer()?.features.size : paths(h).length) === 6);
  assert.equal(h.container.querySelectorAll('[aria-label="Revier suchen"]').length, 0);
  assert.equal(h.container.querySelectorAll('[aria-label="Verfügbare Reviere"]').length, 0);
  assert.match(h.container.querySelector('footer [data-revier-layer-counts]').textContent, /6 Jagdbezirke/);
  assert.match(h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]').textContent, /GIS Kanton Zug/);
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
      assert.match(path.getAttribute('aria-label'), /Jagdbezirk/);
      assert.ok(path.getAttribute('d').length > 10);
      await h.act(() => path.dispatchEvent(new h.window.MouseEvent('click', { bubbles: true })));
    }
    const panel = info(h);
    assert.ok(panel?.textContent.includes(row.name), row.name);
    assert.match(panel.querySelector(':scope>p').textContent, /Jagdbezirk/);
    assert.doesNotMatch(panel.textContent, /Dieses Revier öffnen|Zur Importvorschau übernehmen/);
    assert.equal(h.chosen.length, 0);
    await h.click('Reviergrenze schliessen');
  }
  const picker = await require('./helpers/revier-legend.cjs').openLegend(h);
  assert.equal([...picker.options].filter(option => option.value).length, 6);
  const legend = h.container.querySelector('[data-revier-boundary-legend]');
  assert.match(legend.textContent, /^Nur zur Orientierung · Blaugrau: Jagdbezirke · keine Pachtreviere/);
  assert.doesNotMatch(legend.textContent, /Gelb:|Goldgelb:|Weiss:|Türkis:|Rot:/);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.requests.length, 0);
  assert.equal(h.location.length, 0);
});

test('A retired Zug response cannot populate the next canton or create an own boundary', async t => {
  const h = await preview(t);
  await choose(h, 'region:CH:BL');
  assert.ok(h.job.options.signal.aborted);
  await h.deliver();
  assert.equal(paths(h).length, 0);
  assert.equal(h.chosen.length, 0);
  assert.doesNotMatch(h.container.textContent, /Hürital|GIS Kanton Zug/);
});

test('A valid Zug page tagged for another account remains hidden', async t => {
  const h = await preview(t);
  await h.deliver('22222222-2222-4222-8222-222222222222');
  await until(h, () => h.container.querySelector('[role="alert"]'));
  assert.equal(paths(h).length, 0);
  assert.equal(h.chosen.length, 0);
  assert.equal(h.container.querySelectorAll('[aria-label="Verfügbare Reviere"]').length, 0);
});

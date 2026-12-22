// Reuse the real Direct fixture without registering or duplicating its tests.
// React, Canvas, Google adapter and source normalization are real; every
// catalogue, account, SDK, geocoder and location input remains isolated.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { openLegend, legendPicker } = require('./helpers/revier-legend.cjs');
const fixtureFile = path.join(__dirname, 'test-revier-google-direct.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8'), fixtureEnd = fixtureSource.indexOf('\nconst placeResult=');
assert.ok(fixtureEnd > 0 && !fixtureSource.slice(0, fixtureEnd).includes('\ntest('), 'The existing fixture must be read before its test definitions');
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', fixtureSource.slice(0, fixtureEnd) + '\nmodule.exports = { fixture, propsOf, territory };\n')(createRequire(fixtureFile), fixtureModule, fixtureModule.exports);
const { fixture: directFixture, propsOf, territory } = fixtureModule.exports;
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const FAR = 'official:de-nw-wesel-jagdbezirke-20261124:1', LU = 'official:ch-lu-jagdrevx-20241003:1';
const rectangle = (x, y, size = .01) => ({ type: 'Polygon', coordinates: [[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]]] });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const camera = h => ({ center: { ...h.sdk.maps.at(-1).center }, zoom: h.sdk.maps.at(-1).zoom });
const selected = h => h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');
const dropdown = h => { const node = legendPicker(h); assert.ok(node); return node; };
const change = (h, handler, value) => h.act(() => handler({ target: { value } }));
const choose = (h, value) => change(h, propsOf(dropdown(h)).onChange, value);
const hasPolygon = (h, x, y, role = 'official') => [...h.sdk.layers.at(-1).features.values()].some(feature => feature.data.properties.role === role && feature.data.geometry.coordinates[0][0][0] === x && feature.data.geometry.coordinates[0][0][1] === y);

async function ready(t, { initial = {}, replaceResponse, ...options } = {}) {
  const original = structuredClone(initial.territory || territory());
  const h = await directFixture(t, { catalogues: true, ...options, initial: { territory: original, showAllAvailableBoundaries: true, ...initial, ...(replaceResponse ? { disabled: true } : {}) } });
  if (replaceResponse) {
    const fetcher = global.fetch;
    global.fetch = async (url, request) => replaceResponse(url, request, await fetcher(url, request));
    await h.render({ disabled: false });
  }
  await h.finish(); for (let i = 0; i < 4; i++) await h.act();
  return h;
}

test('Choosing a distant official boundary fits it, opens its panel and renders its complete geometry in one current map', async t => {
  const h = await ready(t), original = structuredClone(h.props.territory), before = camera(h), calls = h.requests.length;
  assert.equal(hasPolygon(h, 6.6, 51.6), false); await openLegend(h); await choose(h, FAR);
  assert.notDeepEqual(camera(h), before); assert.ok(Math.abs(camera(h).center.lng - 6.605) < 1e-8); assert.ok(Math.abs(camera(h).center.lat - 51.605) < 1e-5);
  assert.equal(hasPolygon(h, 6.6, 51.6), true); assert.match(selected(h).textContent, /Synthetic NW/); assert.equal(!!h.container.querySelector('aside[aria-label="Kartenebenen"], aside[aria-label="Kartenwerkzeuge"]'), false); assert.equal(legendPicker(h), null);
  assert.deepEqual(h.props.territory, original); assert.equal(h.requests.length, calls); assert.equal(h.sdk.maps.length, 1); assert.equal(h.created.length, 0);
});

test('Choosing a nearby already visible boundary narrows the view without changing its polygon or the saved territory', async t => {
  const h = await ready(t, { initial: { territory: territory({ boundary: rectangle(8, 47, .6) }) } }), before = camera(h), original = structuredClone(h.props.territory);
  assert.equal(hasPolygon(h, 8.2, 47.05), true); await openLegend(h); await choose(h, LU);
  assert.ok(camera(h).zoom > before.zoom); assert.equal(hasPolygon(h, 8.2, 47.05), true); assert.match(selected(h).textContent, /Synthetic LU/); assert.deepEqual(h.props.territory, original);
});

test('Choosing another own boundary only frames its geometry and does not open or adopt that territory', async t => {
  let opened = 0; const own = territory(), other = { id: 'far-own', name: 'Other own forest', country: 'CH', region: 'SG', boundary: rectangle(8.7, 47.2) };
  const h = await ready(t, { initial: { territory: own, territories: [own, other], onSelectTerritory: () => { opened++; return true; } } }), before = camera(h);
  assert.equal(hasPolygon(h, 8.7, 47.2, 'own'), false); await openLegend(h); await choose(h, 'own:far-own');
  assert.notDeepEqual(camera(h), before); assert.equal(hasPolygon(h, 8.7, 47.2, 'own'), true); assert.match(selected(h).textContent, /Other own forest/); assert.match(selected(h).textContent, /Dieses Revier öffnen/); assert.equal(opened, 0); assert.equal(h.props.territory.id, own.id);
});

test('A selected ban area is framed as protected geometry and remains unavailable for territory adoption', async t => {
  const load = createLoader();
  const h = await ready(t, { replaceResponse(url, _request, response) {
    if (!url.includes('/api/revier/boundaries?') || new URL(url, 'https://example.invalid').searchParams.get('region') !== 'LU') return response;
    const source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'LU');
    const raw = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { OBJECTID: 100, REV_NR: 1, STATUS: '1', REV_NAME: 'Synthetic federal ban' }, geometry: rectangle(8.2, 47.05) }] };
    const catalog = load('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw, '2026-11-30T00:00:00.000Z', source, { count: 1, objectIdFieldName: 'OBJECTID', objectIds: [100] });
    const body = load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalog, { country: 'CH', region: 'LU' }); assert.ok(body); return Response.json({ ...body, accountKey: ACCOUNT });
  } });
  await openLegend(h); await choose(h, LU); assert.equal(hasPolygon(h, 8.2, 47.05, 'protected'), true); assert.match(selected(h).textContent, /Banngebiet · kein Jagdrevier/); assert.doesNotMatch(selected(h).textContent, /Dieses Revier öffnen/); assert.equal(h.props.territory.region, 'SG');
});

test('An original SO Schongebiet name on synthetic geometry keeps its qualification without becoming a ban claim or territory adoption', async t => {
  const load = createLoader(), geometry = rectangle(7.6, 47.2), key = 'official:ch-so-jagdreviere-20230301:90';
  const h = await ready(t, { replaceResponse(url, _request, response) {
    if (!url.includes('/api/revier/boundaries?') || new URL(url, 'https://example.invalid').searchParams.get('region') !== 'SO') return response;
    const source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'SO'), bbox = [7.6, 47.2, 7.61, 47.21];
    const raw = { type: 'FeatureCollection', bbox, features: [{ type: 'Feature', id: 'ch.so.awjf.jagdreviere.90', bbox, properties: { nummer: 90, aname: 'Schongebiet Stadt Grenchen' }, geometry }] };
    const catalog = load('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw, '2026-11-30T00:00:00.000Z', source, { count: 1 });
    assert.equal(catalog.entries[0].kind, 'special-area'); assert.deepEqual(catalog.entries[0].boundary, geometry);
    const body = load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalog, { country: 'CH', region: 'SO' }); assert.ok(body); return Response.json({ ...body, accountKey: ACCOUNT });
  } });
  const original = structuredClone(h.props.territory), calls = h.requests.length;
  await openLegend(h); await choose(h, key);
  assert.equal(hasPolygon(h, 7.6, 47.2, 'protected'), true); assert.match(selected(h).textContent, /Schongebiet Stadt Grenchen/);
  assert.match(selected(h).textContent, /Schongebiet laut Quelldatensatz · keine Revierübernahme/); assert.match(selected(h).textContent, /örtlichen Regeln sind damit nicht bestätigt/);
  assert.doesNotMatch(selected(h).textContent, /Banngebiet · kein Jagdrevier|Dieses Revier öffnen/);
  assert.deepEqual(h.props.territory, original); assert.equal(h.requests.length, calls); assert.equal(h.created.length, 0);
});

test('An empty, unknown or non-string menu value changes neither camera nor selection', async t => {
  const h = await ready(t); await openLegend(h); const handler = propsOf(dropdown(h)).onChange, before = camera(h);
  for (const value of ['', 'unknown-source', 'own:missing', null, {}, 1]) await change(h, handler, value);
  assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); assert.ok(dropdown(h));
});

test('A closed and reopened legend retires its earlier dropdown action', async t => {
  const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange;
  await h.click('Kartenlegende schliessen'); await openLegend(h); const before = camera(h); await change(h, old, FAR);
  assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); await choose(h, FAR); assert.equal(hasPolygon(h, 6.6, 51.6), true);
});

test('A newer Google camera movement retires the earlier dropdown action', async t => {
  const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange, map = h.sdk.maps[0];
  await h.act(() => { map.center = { lng: 8.03, lat: 47.03 }; map.listeners.find(listener => listener.name === 'idle').handler(); });
  const before = camera(h); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); await choose(h, FAR); assert.equal(hasPolygon(h, 6.6, 51.6), true);
});

test('A measured canvas resize retires a dropdown computed for the old camera dimensions', async t => {
  const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange;
  h.window.HTMLElement.prototype.getBoundingClientRect = function () { return this.classList.contains('canvas') ? { left: 0, top: 0, width: 320, height: 430, right: 320, bottom: 430 } : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; };
  await h.act(() => h.window.dispatchEvent(new h.window.Event('resize'))); const before = camera(h); await change(h, old, FAR);
  assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); await choose(h, FAR); assert.equal(hasPolygon(h, 6.6, 51.6), true);
});

for (const lateRegion of ['TG', 'AG', 'V']) test(`A late ${lateRegion} catalogue retires an earlier dropdown even when its listed object still exists`, async t => {
  const held = deferred();
  const h = await ready(t, { replaceResponse: (url, _request, response) => url.includes('/api/revier/boundaries?') && new URL(url, 'https://example.invalid').searchParams.get('region') === lateRegion ? held.promise.then(() => response) : response });
  await openLegend(h); const old = propsOf(dropdown(h)).onChange; assert.equal(dropdown(h).options.length, 134);
  await h.act(() => held.resolve()); for (let i = 0; i < 3; i++) await h.act(); assert.equal(dropdown(h).options.length, 135);
  const lateSource = createLoader()('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES.find(source => source.region === lateRegion);
  assert.ok([...dropdown(h).options].some(option => option.value === `official:${lateSource.id}:1`));
  const before = camera(h); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); await choose(h, FAR); assert.equal(hasPolygon(h, 6.6, 51.6), true);
});

test('Hiding official boundaries immediately retires the old source choices without a camera change', async t => {
  const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange;
  await h.click('Kartenlegende schliessen'); await h.click('Kartenwerkzeuge');
  const input = [...h.container.querySelectorAll('label')].find(node => node.textContent.includes('Amtliche Grenzobjekte, Wildräume und weitere Gebiete')).querySelector('input');
  const before = camera(h); await h.act(() => { propsOf(input).onChange({ target: { checked: false } }); old({ target: { value: FAR } }); });
  assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); assert.equal(legendPicker(h), null);
  await h.click('Kartenwerkzeuge schliessen'); await openLegend(h); assert.equal(legendPicker(h), null);
  await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(selected(h), null);
});

for (const [name, replacement] of [['account', { accountKey: OTHER }], ['profile', { territory: territory({ country: 'DE', region: 'NW' }) }], ['disabled parent', { disabled: true }], ['external panel', { externalPanelOpen: true }], ['parent refusal', { isCurrent: () => false }]]) {
  test(`A ${name} replacement rejects the old dropdown before passive cleanup`, async t => {
    const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange;
    await h.render(replacement, () => old({ target: { value: FAR } }));
    assert.equal(!!selected(h), false); assert.ok(h.sdk.maps.every(map => Math.abs(map.center.lng - 6.605) > .1));
  });
}

test('A raw URL change, logout and actual unmount each block retained dropdown actions', async t => {
  const h = await ready(t); await openLegend(h); const old = propsOf(dropdown(h)).onChange, before = camera(h);
  h.window.history.replaceState(null, '', '/mein-revier?ansicht=karte#other'); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false);
  h.window.history.replaceState(null, '', '/mein-revier?ansicht=karte'); await h.act(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'))); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(h.container.textContent, '');
  await h.unmount(); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(h.container.textContent, '');
});

test('A newer placement or pending operation cannot be superseded by the old boundary menu', async t => {
  const pending = deferred(), h = await ready(t, { initial: { onCreateAt: () => pending.promise } }); await openLegend(h); const old = propsOf(dropdown(h)).onChange;
  await h.click('Kartenlegende schliessen'); await h.click('Neuen Eintrag auf der Karte anlegen'); const before = camera(h); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false);
  await h.click('Mittelpunkt wählen'); await change(h, old, FAR); assert.deepEqual(camera(h), before); assert.equal(!!selected(h), false); assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled, true); await h.act(() => pending.resolve(true));
});

test('A direct Google boundary click opens details without moving its current camera', async t => {
  const own = territory(), neighbour = { id: 'near-own', name: 'Nearby own forest', country: 'CH', region: 'SG', boundary: rectangle(8.002, 47.002, .002) };
  const h = await ready(t, { initial: { territory: own, territories: [own, neighbour] } }), before = camera(h), layer = h.sdk.layers[0];
  const feature = [...layer.features.values()].find(item => item.data.properties.role === 'own'); assert.ok(feature);
  await h.act(() => layer.listeners.find(listener => listener.name === 'click').handler({ feature, stop() {} })); assert.match(selected(h).textContent, /Nearby own forest/); assert.deepEqual(camera(h), before);
});

for (const keyboard of [false, true]) test(`A direct SVG ${keyboard ? 'keyboard' : 'pointer'} boundary selection retains its camera`, async t => {
  const own = territory(), neighbour = { id: 'near-own', name: 'Nearby own forest', country: 'CH', region: 'SG', boundary: rectangle(8.002, 47.002, .002) };
  const h = await directFixture(t, { configuration: { enabled: 'false', apiKey: '' }, initial: { territory: own, territories: [own, neighbour] } }); await h.click('Nur Grenzen anzeigen');
  const shape = h.container.querySelector('path.boundary').getAttribute('d'), item = h.container.querySelector('path[aria-label="Eigenes Revier: Nearby own forest"]'); assert.ok(item);
  await h.act(() => keyboard ? propsOf(item).onKeyDown({ key: 'Enter', preventDefault() {} }) : propsOf(item).onClick());
  assert.match(selected(h).textContent, /Nearby own forest/); assert.equal(h.container.querySelector('path.boundary').getAttribute('d'), shape); assert.equal(h.sdk.maps.length, 0); assert.equal(h.images().length, 0);
});

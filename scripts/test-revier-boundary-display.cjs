'use strict';
// Actual React effects with an isolated in-memory Google SDK. No external map,
// provider, location, account or persistent browser resource is used.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const api = createLoader()('lib/revier-boundary-display.js');
const style = api.getRevierBoundaryDisplayStyle, tier = api.getRevierBoundaryDisplayTier;
const fixtureFile = path.join(__dirname, 'test-revier-google-integration.cjs'), source = fs.readFileSync(fixtureFile, 'utf8'), end = source.indexOf('\ntest('), fixtureModule = { exports: {} };
assert.ok(end > 0 && !source.slice(0, end).includes('\ntest('));
new Function('require', 'module', 'exports', source.slice(0, end) + '\nmodule.exports = { sdkDouble };')(createRequire(fixtureFile), fixtureModule, fixtureModule.exports);
const sdkDouble = fixtureModule.exports.sdkDouble;
const role = value => ({ getProperty: key => key === 'role' ? value : null });
const geometry = () => ({ type: 'MultiPolygon', coordinates: [[[[8,47],[8.02,47],[8.02,47.02],[8,47.02],[8,47]], [[8.002,47.002],[8.004,47.002],[8.004,47.004],[8.002,47.004],[8.002,47.002]]], [[[8.03,47],[8.04,47],[8.04,47.01],[8.03,47.01],[8.03,47]]]] });

test('Display tiers handle fractional boundaries and invalid camera values conservatively', () => {
  for (const zoom of [3, 6, 9.999999]) assert.equal(tier(zoom), 'overview');
  for (const zoom of [10, 10.5, 11.999999]) assert.equal(tier(zoom), 'regional');
  for (const zoom of [12, 15.7, 18]) assert.equal(tier(zoom), 'detail');
  for (const zoom of [null, undefined, false, '', '12', [], {}, NaN, Infinity, -Infinity, -1, 2.9, 18.01]) assert.equal(tier(zoom), 'overview');
});

test('Official and protected strokes stay visible at every zoom with no overview fill', () => {
  const expected = [
    [6, 'official', .6, .65, 0], [6, 'protected', .8, .75, 0],
    [10, 'official', 1.25, .85, .01], [10, 'protected', 1.5, .9, .04],
    [12, 'official', 2, 1, .025], [12, 'protected', 2.25, 1, .08],
  ];
  for (const [zoom, name, strokeWeight, strokeOpacity, fillOpacity] of expected) {
    const result = style(name, zoom);
    assert.deepEqual(result, { strokeWeight, strokeOpacity, fillOpacity }); assert.ok(Object.isFrozen(result));
    assert.throws(() => { result.strokeWeight = 0; }, TypeError);
  }
  for (const zoom of [3, 9.9, 10, 11.9, 12, 18, NaN]) {
    assert.deepEqual(style('active', zoom), { strokeWeight: 4, strokeOpacity: 1, fillOpacity: .04 });
    assert.deepEqual(style('own', zoom), { strokeWeight: 3, strokeOpacity: 1, fillOpacity: .04 });
  }
  for (const value of [null, undefined, {}, [], ['official'], 'unknown', 'constructor', '__proto__', 'weather', 'facility']) assert.equal(style(value, 12), null);
});

async function fixture(t) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'https://example.invalid/mein-revier?ansicht=karte', pretendToBeVisual: true });
  const descriptors = new Map(), io = [], sdk = sdkDouble(dom.window.document), BaseData = sdk.namespace.Data;
  sdk.namespace.Data = class extends BaseData { constructor(options) { super(options); this.styleCalls = []; } setStyle(fn) { this.styleCalls.push(fn); super.setStyle(fn); } };
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { configurable: true, get() { io.push(name); throw Error('No storage'); } });
  dom.window.fetch = (...args) => { io.push(args); throw Error('No provider request'); };
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: dom.window.fetch })) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  let current = true, disposed = false, closed = false, revision = 0, beforeEffects;
  const Component = createLoader()('components/RevierGoogleMap.js').default;
  const originalGeometry = geometry(), callbacks = [];
  let props = { apiKey: 'AIza' + 'Z'.repeat(35), session: {}, isCurrent: () => typeof current === 'function' ? current() : current, view: { center: [8.01,47.01], zoom: 8 },
    boundaries: ['official', 'protected', 'own', 'active'].map(name => ({ key: name, role: name, geometry: originalGeometry })),
    markers: [{ key: 'synthetic-marker', role: 'facility', position: [8.005,47.005] }], weather: { point: [8.01,47.01], flowBearing: 90 },
    onViewChange: value => callbacks.push(value), disabled: false };
  const root = local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  function Probe({ tick }) { React.useLayoutEffect(() => { beforeEffects?.(); }, [tick]); return null; }
  const tree = () => React.createElement(React.StrictMode, {}, React.createElement(Component, props), React.createElement(Probe, { tick: revision }));
  const act = async fn => React.act(async () => { fn?.(); await new Promise(done => setImmediate(done)); });
  async function render(patch = {}, early) { props = { ...props, ...patch }; beforeEffects = early; revision++; await act(() => root.render(tree())); beforeEffects = null; }
  async function unmount() { if (disposed) return; await act(() => root.unmount()); disposed = true; }
  t.after(async () => { if (closed) return; closed = true; try { await unmount(); assert.equal(io.length, 0); assert.ok(sdk.listeners.every(item => item.removed)); } finally { dom.window.close(); for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } } });
  await render();
  const script = dom.window.document.querySelector('script[data-jagdlatein-google-maps]'); assert.ok(script);
  dom.window.google = { maps: sdk.namespace };
  await act(dom.window[new URL(script.src).searchParams.get('callback')]);
  const map = sdk.maps.at(-1), setZoom = map.setZoom.bind(map);
  // The real SDK emits zoom_changed synchronously for a programmatic camera
  // update as well as while gestures are changing its fractional zoom.
  map.setZoom = value => { setZoom(value); map.handler('zoom_changed')(); };
  return { sdk, dom, io, callbacks, originalGeometry, act, render, unmount,
    get map() { return sdk.maps.at(-1); }, get layer() { return sdk.layers.at(-1); }, get props() { return props; },
    parent(value) { current = value; }, async zoom(value) { await act(() => { map.zoom = value; map.handler('zoom_changed')(); }); } };
}

test('SDK zoom only reapplies styles at tier crossings and never rebuilds complete feature geometry', async t => {
  const h = await fixture(t), layer = h.layer, originalFeatures = [...layer.features.values()], originalJson = structuredClone(layer.imports);
  assert.equal(layer.styleCalls.length, 1); assert.equal(layer.style(role('official')).strokeWeight, .6);
  await h.zoom(9.9); assert.equal(layer.styleCalls.length, 1);
  await h.zoom(10); assert.equal(layer.styleCalls.length, 2); assert.equal(layer.style(role('official')).strokeWeight, 1.25);
  assert.notStrictEqual(layer.styleCalls[0], layer.styleCalls[1], 'Tier changes publish a fresh SDK style identity');
  await h.zoom(11.999); assert.equal(layer.styleCalls.length, 2);
  await h.zoom(12); assert.equal(layer.styleCalls.length, 3); assert.equal(layer.style(role('protected')).fillOpacity, .08);
  await h.zoom(16); assert.equal(layer.styleCalls.length, 3);
  await h.zoom(6); assert.equal(layer.styleCalls.length, 4); assert.equal(layer.style(role('official')).fillOpacity, 0);
  assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1); assert.deepEqual(layer.imports, originalJson);
  for (const [index, value] of [...layer.features.values()].entries()) assert.strictEqual(value, originalFeatures[index]);
  for (const value of originalJson[0].features.filter(item => item.geometry.type !== 'Point')) assert.deepEqual(value.geometry, h.originalGeometry);
});

test('Prop-driven camera changes restyle after synchronous SDK zoom events without GeoJSON redraw', async t => {
  const h = await fixture(t), layer = h.layer, imports = layer.imports.length;
  await h.render({ view: { center: [8.01,47.01], zoom: 10 } }); assert.equal(layer.styleCalls.length, 2);
  assert.equal(layer.style(role('official')).strokeWeight, 1.25); assert.equal(h.map.zoom, 10);
  await h.render({ view: { center: [8.01,47.01], zoom: 12 } }); assert.equal(layer.styleCalls.length, 3);
  await h.render({ view: { center: [8.01,47.01], zoom: 17 } }); assert.equal(layer.styleCalls.length, 3);
  assert.equal(layer.imports.length, imports); assert.equal(h.callbacks.length, 0);
});

test('Marker, weather, own and active styles retain their existing meaning across zoom tiers', async t => {
  const h = await fixture(t), features = Object.fromEntries(['facility', 'weather', 'own', 'active'].map(name => {
    const feature = [...h.layer.features.values()].find(item => item.getProperty('role') === name); assert.ok(feature); return [name, feature];
  })), before = Object.fromEntries(Object.entries(features).map(([name, feature]) => [name, structuredClone(h.layer.style(feature))]));
  await h.zoom(15);
  for (const name of Object.keys(before)) assert.deepEqual(h.layer.style(features[name]), before[name]);
  assert.equal(h.layer.style(role('official')).strokeColor, '#54e7df'); assert.equal(h.layer.style(role('protected')).strokeColor, '#ff7c9b');
  assert.deepEqual(h.layer.style(role('unrecognised')), { visible: false, clickable: false });
});

test('An unapplied new prop camera blocks a retained SDK zoom event before passive effects', async t => {
  const h = await fixture(t), layer = h.layer, zoom = h.map.handler('zoom_changed'), calls = layer.styleCalls.length;
  await h.render({ view: { center: [8.02,47.02], zoom: 12 } }, () => {
    h.map.zoom = 10; zoom(); assert.equal(layer.styleCalls.length, calls);
  });
  assert.equal(layer.styleCalls.length, calls + 1); assert.equal(layer.style(role('official')).strokeWeight, 2);
});

test('Disabled and parent-expired zoom callbacks are inert, including before effect cleanup', async t => {
  const h = await fixture(t), layer = h.layer, zoom = h.map.handler('zoom_changed'), calls = layer.styleCalls.length;
  h.parent(false); await h.zoom(12); assert.equal(layer.styleCalls.length, calls);
  h.parent(() => { throw Error('Synthetic expired parent'); }); await h.zoom(10); assert.equal(layer.styleCalls.length, calls);
  h.parent(true);
  await h.render({ disabled: true }, () => { h.map.zoom = 12; zoom(); assert.equal(layer.styleCalls.length, calls); });
  await h.act(zoom); assert.equal(layer.styleCalls.length, calls);
  await h.render({ disabled: false }); assert.equal(h.map.zoom, 8); assert.equal(layer.styleCalls.length, calls);
});

test('Replacing a map session disposes its zoom listener and rejects its callback before cleanup', async t => {
  const h = await fixture(t), oldMap = h.map, oldLayer = h.layer, oldZoom = oldMap.handler('zoom_changed'), calls = oldLayer.styleCalls.length;
  await h.render({ session: {} }, () => { oldMap.zoom = 12; oldZoom(); assert.equal(oldLayer.styleCalls.length, calls); });
  assert.equal(h.sdk.maps.length, 2); assert.ok(oldMap.listeners.every(item => item.removed)); assert.equal(oldLayer.map, null);
  await h.act(oldZoom); assert.equal(oldLayer.styleCalls.length, calls); assert.equal(h.layer.styleCalls.length, 1);
});

test('Path changes, logout and a real unmount leave no late style writes', async t => {
  const h = await fixture(t), layer = h.layer, zoom = h.map.handler('zoom_changed'), calls = layer.styleCalls.length;
  h.dom.window.history.replaceState({}, '', '/mein-revier?ansicht=andere#neuer-kontext');
  await h.zoom(12); assert.equal(layer.styleCalls.length, calls);
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  await h.act(zoom); assert.equal(layer.styleCalls.length, calls);
  await h.unmount(); await h.act(zoom); assert.equal(layer.styleCalls.length, calls);
  assert.ok(h.sdk.listeners.every(item => item.removed));
});

test('An invalid SDK zoom uses overview styling without accepting a camera or losing features', async t => {
  const h = await fixture(t), layer = h.layer, imports = layer.imports.length;
  await h.zoom(12); await h.zoom(NaN);
  assert.equal(layer.style(role('official')).strokeWeight, .6); assert.equal(layer.style(role('protected')).fillOpacity, 0);
  assert.equal(layer.imports.length, imports); assert.equal(h.callbacks.length, 0);
});

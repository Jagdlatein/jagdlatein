// Real ReactDOM/StrictMode and DOM-dispatched TouchEvents; synthetic SDK only.
// No Google SDK, tile, account, GPS, storage or provider request is performed.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { local } = require('./helpers/project-module.cjs');
const React = local('react');
const fixtureFile = path.join(__dirname, 'test-revier-google-maps.cjs');
const source = fs.readFileSync(fixtureFile, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0 && !source.slice(0, end).includes('\ntest('));
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', source.slice(0, end) + '\nmodule.exports={ isolated, SYNTHETIC_KEY, boundaries, markers };\n')(createRequire(fixtureFile), fixtureModule, fixtureModule.exports);
const { isolated, SYNTHETIC_KEY, boundaries, markers } = fixtureModule.exports;
const next = () => new Promise(resolve => setImmediate(resolve));
const near = (actual, expected, epsilon = 1e-8) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is within ${epsilon} of ${expected}`);
const rect = Object.freeze({ left: 17, top: 31, width: 390, height: 640, right: 407, bottom: 671, x: 17, y: 31 });
const point = (identifier, x, y) => ({ identifier, clientX: x + rect.left, clientY: y + rect.top });
const pair = (left = [145, 320], right = [245, 320]) => [point(10, ...left), point(20, ...right)];
const touchList = values => Object.freeze(Object.assign({ length: values.length, item: index => values[index] || null }, values));
const snapshot = h => ({ center: { ...h.map.center }, zoom: h.map.zoom, heading: h.map.getHeading() });

async function ready(t, { renderer = 'VECTOR', headingKnown = true, acceptHeading, initial = {} } = {}) {
  const h = isolated(t), Component = h.loader('components/RevierGoogleMap.js').default;
  const touches = [], views = [], orientations = [], selectedBoundaries = [], selectedMarkers = [], placed = [];
  const add = h.window.EventTarget.prototype.addEventListener, remove = h.window.EventTarget.prototype.removeEventListener;
  h.window.EventTarget.prototype.addEventListener = function (name, handler, options) {
    if (/^touch(start|move|end|cancel)$/.test(name) && this.hasAttribute?.('data-revier-google-map')) touches.push({ node: this, name, handler, options, removed: false });
    return add.call(this, name, handler, options);
  };
  h.window.EventTarget.prototype.removeEventListener = function (name, handler, options) {
    for (const item of touches) if (item.node === this && item.name === name && item.handler === handler) item.removed = true;
    return remove.call(this, name, handler, options);
  };
  h.window.HTMLElement.prototype.getBoundingClientRect = function () { return this.hasAttribute('data-revier-google-map') ? rect : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; };
  const OriginalMap = h.sdk.namespace.Map;
  h.sdk.namespace.RenderingType = { VECTOR: 'VECTOR', RASTER: 'RASTER' };
  h.sdk.namespace.Map = class TouchMap extends OriginalMap {
    constructor(...args) { super(...args); this.headingChanges = []; this.moves = []; this.headingKnown = headingKnown; this.renderer = renderer; }
    getRenderingType() { return this.renderer; }
    getHeading() { return this.headingKnown ? this.options.heading : undefined; }
    setHeading(value) { const accepted = acceptHeading ? acceptHeading(value) : value; this.options.heading = accepted; this.headingChanges.push(accepted); this.fire('heading_changed'); }
    setCenter(value) { super.setCenter(value); this.fire('center_changed'); }
    setZoom(value) { super.setZoom(value); this.fire('zoom_changed'); }
    moveCamera(value) {
      this.moves.push(structuredClone(value));
      if (value.center) this.setCenter(value.center);
      if (value.zoom !== undefined) this.setZoom(value.zoom);
      if (value.heading !== undefined) this.setHeading(value.heading);
    }
  };
  let values = { apiKey: SYNTHETIC_KEY, session: {}, isCurrent: () => true, view: { center: [8, 47], zoom: 12 }, heading: 0, boundaries: boundaries(), markers: markers(),
    onViewChange: value => views.push(value), onOrientationChange: value => orientations.push(value), onBoundary: value => selectedBoundaries.push(value), onMarker: value => selectedMarkers.push(value), onPlace: value => placed.push(value), ...initial };
  const container = h.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  let disposed = false, before;
  function Wrapper() { React.useLayoutEffect(() => { const action = before; before = null; action?.(); }); return React.createElement(Component, values); }
  async function act(fn) { await React.act(async () => { fn?.(); await next(); }); }
  async function render(patch = {}, beforeCleanup) { values = { ...values, ...patch }; before = beforeCleanup; await act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Wrapper)))); }
  async function unmount() { if (!disposed) { await act(() => root.unmount()); disposed = true; } }
  h.cleanup.push(() => assert.deepEqual(h.errors, [], 'No hidden DOM-handler or React runtime error is acceptable'));
  h.cleanup.push(unmount);
  const host = () => container.querySelector('[data-revier-google-map]');
  function makeEvent(name, list, changed = list) {
    const event = new h.window.Event(name, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperties(event, { touches: { value: list }, targetTouches: { value: list }, changedTouches: { value: changed } });
    return event;
  }
  async function touch(name, list, changed = list, target = host()?.firstChild || host()) {
    const event = makeEvent(name, list, changed); await act(() => target.dispatchEvent(event)); return event;
  }
  await render(); await h.finish();
  views.length = orientations.length = 0; h.sdk.maps.at(-1).headingChanges.length = 0;
  return { ...h, container, touches, views, orientations, selectedBoundaries, selectedMarkers, placed, act, render, unmount, host, makeEvent, touch,
    clearReports() { views.length = orientations.length = 0; }, get props() { return values; }, get map() { return h.sdk.maps.at(-1); }, get layer() { return h.sdk.layers.at(-1); } };
}

test('The stable Google host owns cancellable capture TouchEvents and scopes touch-action to that host', async t => {
  const h = await ready(t), node = h.host();
  for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    const bindings = h.touches.filter(item => item.node === node && item.name === name && !item.removed);
    assert.equal(bindings.length, 1, name); assert.equal(bindings[0].options.capture, true, name); assert.equal(bindings[0].options.passive, false, name);
  }
  assert.equal(node.style.touchAction, 'none');
  assert.equal(h.document.body.style.getPropertyValue('touch-action'), '');
  let bubbled = 0; node.firstChild.addEventListener('touchmove', () => { bubbled++; });
  await h.touch('touchstart', pair());
  const event = await h.touch('touchmove', pair([95, 320], [295, 320]));
  assert.equal(event.defaultPrevented, true); assert.equal(bubbled, 0, 'The owned gesture cannot reach a competing SDK touch listener');
  assert.equal(h.host(), node); assert.equal(h.sdk.maps.length, 1); assert.equal(h.scripts().length, 1);
});

test('A real two-finger pinch doubles scale around its midpoint and publishes only after every contact ends', async t => {
  const h = await ready(t), before = snapshot(h);
  await h.touch('touchstart', pair()); assert.equal(h.map.options.gestureHandling, 'none');
  await h.touch('touchmove', pair([95, 320], [295, 320]));
  near(h.map.zoom, before.zoom + 1); near(h.map.center.lng, before.center.lng); near(h.map.center.lat, before.center.lat);
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.touch('touchend', [point(10, 95, 320)], [point(20, 295, 320)]);
  assert.equal(h.map.options.gestureHandling, 'none'); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.touch('touchend', [], [point(10, 95, 320)]);
  assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.views.length, 1); assert.equal(h.orientations.length, 1);
  near(h.views[0].zoom, 13); near(h.orientations[0].view.zoom, 13); assert.equal(h.orientations[0].supported, true);
});

test('A clockwise quarter-turn uses the vector SDK heading and leaves north-facing geometry unchanged', async t => {
  const h = await ready(t), original = structuredClone([h.props.boundaries, h.props.markers]), imports = h.layer.imports.length;
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 270], [195, 370]));
  near(h.map.getHeading(), 270); near(h.map.zoom, 12); near(h.map.center.lng, 8); near(h.map.center.lat, 47);
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0); await h.touch('touchend', []);
  near(h.orientations.at(-1).heading, 270); assert.equal(h.layer.imports.length, imports);
  assert.deepEqual([h.props.boundaries, h.props.markers], original); assert.equal(h.host().style.transform, '');
});

test('Pinching an off-centre anchor preserves that same geographical point under both fingers', async t => {
  const h = await ready(t);
  await h.touch('touchstart', pair([195, 320], [295, 320]));
  await h.touch('touchmove', pair([145, 320], [345, 320]));
  near(h.map.zoom, 13);
  // The start midpoint is 50 pixels east of centre. At twice the scale its
  // anchor requires moving the centre east by 25 original-zoom pixels.
  near(h.map.center.lng, 8 + 25 / (256 * 2 ** 12) * 360); near(h.map.center.lat, 47);
});

test('Two-finger midpoint translation pans geographically at a ninety-degree actual SDK heading', async t => {
  const h = await ready(t, { initial: { heading: 90 } }), before = snapshot(h);
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([185, 320], [285, 320]));
  near(h.map.zoom, 12); near(h.map.getHeading(), 90); near(h.map.center.lng, before.center.lng);
  // With east up, south is screen-right. Dragging the map right moves its
  // centre north, while the centre longitude remains unchanged.
  assert.ok(h.map.center.lat > before.center.lat);
});

test('A raster fallback still pinches and pans without counterfeit CSS rotation', async t => {
  const h = await ready(t, { renderer: 'RASTER' });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 220], [195, 420]));
  near(h.map.zoom, 13); near(h.map.getHeading(), 0); assert.equal(h.map.headingChanges.length, 0);
  await h.touch('touchend', []); assert.equal(h.orientations.at(-1).supported, false);
  for (const node of [h.host(), ...h.host().querySelectorAll('*')]) assert.equal(node.style.transform, '');
});

test('An unknown actual SDK heading never becomes an invented orientation or a NaN camera', async t => {
  const h = await ready(t, { headingKnown: false }), before = snapshot(h);
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 220], [195, 420])); await h.touch('touchend', []);
  assert.equal(h.map.headingChanges.length, 0); assert.ok(Number.isFinite(h.map.zoom));
  assert.ok(Number.isFinite(h.map.center.lng) && Number.isFinite(h.map.center.lat));
  assert.ok(h.orientations.every(item => item.supported === false && item.known === false));
  assert.equal(h.map.getHeading(), before.heading); assert.equal(h.map.options.gestureHandling, 'greedy');
});

test('Actual accepted vector heading is reported rather than the requested gesture angle', async t => {
  const h = await ready(t, { acceptHeading: value => Math.round(value / 15) * 15 });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 270], [212, 368])); await h.touch('touchend', []);
  assert.equal(h.orientations.at(-1).heading, h.map.getHeading()); assert.equal(h.orientations.at(-1).heading % 15, 0);
});

test('Single-finger touch changes the actual camera and publishes its pan only after the final lift', async t => {
  const h = await ready(t), before = snapshot(h);
  const event = await h.touch('touchstart', [point(10, 150, 320)]); await h.touch('touchmove', [point(10, 210, 320)]);
  assert.equal(event.defaultPrevented, false); near(h.map.center.lng, before.center.lng - 60 / (256 * 2 ** before.zoom) * 360);
  near(h.map.center.lat, before.center.lat); near(h.map.zoom, before.zoom); near(h.map.getHeading(), before.heading);
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.touch('touchend', []); assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.views.length, 1); assert.equal(h.orientations.length, 1);
  near(h.views[0].center[0], h.map.center.lng); near(h.orientations[0].view.center[0], h.map.center.lng);
});

test('Reordering a TouchList preserves identifier pairing instead of reversing the map by 180 degrees', async t => {
  const h = await ready(t);
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320]).reverse());
  near(h.map.zoom, 13); near(h.map.getHeading(), 0); near(h.map.center.lng, 8); near(h.map.center.lat, 47);
});

test('The DOM listener reads native-style indexed TouchList objects without depending on JavaScript arrays', async t => {
  const h = await ready(t);
  await h.touch('touchstart', touchList(pair())); await h.touch('touchmove', touchList(pair([95, 320], [295, 320]).reverse()));
  near(h.map.zoom, 13); near(h.map.getHeading(), 0);
  await h.touch('touchend', touchList([])); assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.views.length, 1);
});

test('A third contact suspends the owned pair and never silently substitutes a new pair', async t => {
  const h = await ready(t);
  await h.touch('touchstart', pair()); const before = snapshot(h);
  await h.touch('touchstart', [...pair(), point(30, 300, 500)]);
  await h.touch('touchmove', [point(10, 95, 320), point(20, 295, 320), point(30, 310, 500)]);
  assert.deepEqual(snapshot(h), before); assert.equal(h.map.options.gestureHandling, 'none');
  await h.touch('touchend', [point(10, 95, 320), point(30, 310, 500)], [point(20, 295, 320)]);
  await h.touch('touchmove', [point(10, 60, 320), point(30, 350, 500)]); assert.deepEqual(snapshot(h), before);
  await h.touch('touchend', []); assert.equal(h.map.options.gestureHandling, 'greedy');
});

test('Losing one finger cannot place or select a feature during the remaining-finger tail', async t => {
  const h = await ready(t, { initial: { placing: true } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320]));
  near(h.map.zoom, 13);
  await h.touch('touchend', [point(10, 95, 320)], [point(20, 295, 320)]);
  await h.act(() => { h.map.fire('click', { latLng: h.sdk.coordinate({ lng: 8, lat: 47 }) }); h.layer.fire('click', { feature: h.layer.getFeatureById('p0'), latLng: h.sdk.coordinate({ lng: 8, lat: 47 }) }); });
  assert.equal(h.placed.length, 0); assert.equal(h.selectedMarkers.length, 0); assert.equal(h.selectedBoundaries.length, 0);
  await h.touch('touchend', []);
  await h.act(() => h.map.fire('click', { latLng: h.sdk.coordinate({ lng: 8, lat: 47 }) })); assert.equal(h.placed.length, 0, 'The compatibility click after release also stays suppressed');
});

test('Feature clicks in the middle of a two-finger gesture never open marker or boundary panels', async t => {
  const h = await ready(t);
  await h.act(() => h.layer.fire('click', { feature: h.layer.getFeatureById('p0') }));
  assert.equal(h.selectedMarkers.length, 1, 'A normal feature is selectable before the gesture'); h.selectedMarkers.length = 0;
  await h.touch('touchstart', pair());
  await h.act(() => { h.layer.fire('click', { feature: h.layer.getFeatureById('p0') }); h.layer.fire('click', { feature: h.layer.getFeatureById('b1') }); });
  assert.deepEqual(h.selectedMarkers, []); assert.deepEqual(h.selectedBoundaries, []);
});

for (const [name, list] of [
  ['coincident contacts', [point(10, 195, 320), point(20, 195, 320)]],
  ['nonfinite coordinate', [point(10, NaN, 320), point(20, 245, 320)]],
  ['string coordinate', [{ identifier: 10, clientX: '162', clientY: 351 }, point(20, 245, 320)]],
  ['duplicate identifiers', [point(10, 145, 320), point(10, 245, 320)]],
  ['sparse TouchList', Object.assign(new Array(2), { 1: point(20, 245, 320) })],
  ['missing TouchList', undefined],
]) test(`Invalid ${name} cannot change or poison the SDK camera`, async t => {
  const h = await ready(t), before = snapshot(h);
  await h.touch('touchstart', list); await h.touch('touchmove', list); await h.touch('touchend', []);
  assert.deepEqual(snapshot(h), before); assert.equal(h.map.options.gestureHandling, 'greedy');
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
});

test('Repeated pinch updates remain relative to the initial baseline and obey zoom limits', async t => {
  const h = await ready(t, { initial: { view: { center: [8, 47], zoom: 17.5 } } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320])); near(h.map.zoom, 18);
  await h.touch('touchmove', pair([145, 320], [245, 320])); near(h.map.zoom, 17.5);
  await h.touch('touchmove', pair([194, 320], [196.5, 320])); assert.ok(h.map.zoom >= 3 && h.map.zoom <= 18);
  await h.touch('touchend', []); assert.ok(h.views.every(value => value.zoom >= 3 && value.zoom <= 18));
});

test('A shrinking pinch reaches the minimum zoom without oscillating or producing an invalid camera', async t => {
  const h = await ready(t, { initial: { view: { center: [8, 47], zoom: 3.5 } } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([170, 320], [220, 320])); near(h.map.zoom, 3);
  await h.touch('touchmove', pair([180, 320], [210, 320])); near(h.map.zoom, 3);
  await h.touch('touchmove', pair()); near(h.map.zoom, 3.5);
});

test('An owned gesture keeps finite world-bounded coordinates even after a large drag', async t => {
  const h = await ready(t, { initial: { view: { center: [179, 84], zoom: 3 } } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([-50000, -50000], [-49900, -50000])); await h.touch('touchend', []);
  assert.ok(h.map.center.lng >= -180 && h.map.center.lng <= 180); assert.ok(Math.abs(h.map.center.lat) <= 85.051128779807);
  assert.ok(h.views.every(value => value.center.every(Number.isFinite)));
});

for (const reason of ['disabled panel', 'camera intent', 'account', 'current guard', 'path', 'logout', 'unmount']) test(`A ${reason} change retires earlier native touch handlers before any further camera or parent action`, async t => {
  let current = true; const h = await ready(t, { initial: { isCurrent: () => current } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([120, 320], [270, 320]));
  const retained = h.touches.filter(item => !item.removed), oldMap = h.map;
  near(h.map.zoom, 12 + Math.log2(1.5));
  for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) assert.equal(retained.filter(item => item.name === name).length, 1, `Retained ${name} is a real installed native listener`);
  if (reason === 'disabled panel') await h.render({ disabled: true });
  if (reason === 'camera intent') await h.render({ cameraIntent: {}, view: { center: [9, 48], zoom: 10 } });
  if (reason === 'account') await h.render({ session: {} });
  if (reason === 'current guard') current = false;
  if (reason === 'path') h.window.history.pushState({}, '', '/mein-revier?ansicht=eintraege#panel');
  if (reason === 'logout') await h.act(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));
  if (reason === 'unmount') await h.unmount();
  const before = { center: { ...oldMap.center }, zoom: oldMap.zoom, heading: oldMap.getHeading() };
  h.clearReports();
  // The primary gesture above was DOM-dispatched. This deliberate retained
  // callback probe covers callbacks already queued before cleanup as well.
  await h.act(() => {
    for (const item of retained) if (item.name === 'touchmove') item.handler(h.makeEvent('touchmove', pair([10, 320], [380, 320])));
    for (const item of retained) if (item.name === 'touchend') item.handler(h.makeEvent('touchend', []));
  });
  assert.deepEqual({ center: { ...oldMap.center }, zoom: oldMap.zoom, heading: oldMap.getHeading() }, before);
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0); assert.equal(h.placed.length, 0);
});

for (const [reason, patch] of [['disabled panel', { disabled: true }], ['camera intent', { cameraIntent: {}, view: { center: [9, 48], zoom: 10 } }], ['same-position camera intent', { cameraIntent: {} }], ['account', { session: {} }]]) test(`A queued native move is inert during the ${reason} render before effect cleanup`, async t => {
  const h = await ready(t); await h.touch('touchstart', pair()); await h.touch('touchmove', pair([120, 320], [270, 320]));
  near(h.map.zoom, 12 + Math.log2(1.5));
  const retained = h.touches.filter(item => !item.removed), old = h.map, oldCamera = snapshot(h); let immediate;
  assert.equal(retained.filter(item => item.name === 'touchmove').length, 1);
  h.clearReports();
  await h.render(patch, () => {
    for (const item of retained) if (item.name === 'touchmove') item.handler(h.makeEvent('touchmove', pair([10, 320], [380, 320])));
    for (const item of retained) if (item.name === 'touchend') item.handler(h.makeEvent('touchend', []));
    immediate = { camera: { center: { ...old.center }, zoom: old.zoom, heading: old.getHeading() }, views: h.views.length, orientations: h.orientations.length };
  });
  assert.deepEqual(immediate, { camera: oldCamera, views: 0, orientations: 0 });
});

test('Cancel restores native interaction without late placement and a new independent pinch still works', async t => {
  const h = await ready(t, { initial: { placing: true } });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320])); await h.touch('touchcancel', []);
  assert.equal(h.map.options.gestureHandling, 'greedy'); const before = snapshot(h); h.clearReports();
  await h.act(() => h.map.fire('click', { latLng: h.sdk.coordinate({ lng: 8, lat: 47 }) })); assert.equal(h.placed.length, 0);
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320])); await h.touch('touchend', []);
  near(h.map.zoom, before.zoom + 1); assert.equal(h.views.length, 1);
});

test('Cancellation with a remaining contact keeps the SDK blocked until the full contact sequence ends', async t => {
  const h = await ready(t); await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320]));
  const before = snapshot(h); h.clearReports();
  await h.touch('touchcancel', [point(10, 95, 320)], [point(20, 295, 320)]);
  assert.equal(h.map.options.gestureHandling, 'none');
  await h.touch('touchmove', [point(10, 180, 320)]); assert.deepEqual(snapshot(h), before);
  await h.touch('touchend', []); assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
});

test('Many gesture frames keep one SDK instance, one Data layer and the original GeoJSON imports', async t => {
  const h = await ready(t), imports = h.layer.imports.length, original = structuredClone([h.props.boundaries, h.props.markers]), host = h.host();
  await h.touch('touchstart', pair());
  for (let step = 1; step <= 24; step++) await h.touch('touchmove', pair([145 - step, 320 - step], [245 + step, 320 + step]));
  await h.touch('touchend', []);
  assert.equal(h.host(), host); assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1); assert.equal(h.scripts().length, 1);
  assert.equal(h.layer.imports.length, imports); assert.deepEqual([h.props.boundaries, h.props.markers], original);
  assert.equal(h.network.length, 0); assert.equal(h.storage.length, 0); assert.equal(h.geolocation.length, 0);
});

test('A concurrent marker catalogue change waits for the last finger before replacing SDK features', async t => {
  const h = await ready(t), imports = h.layer.imports.length, original = h.layer.getFeatureById('p0'), updated = h.props.markers.map(item => ({ ...item, position: [item.position[0] + .001, item.position[1]] }));
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320]));
  await h.render({ markers: updated, boundaries: [...h.props.boundaries] });
  assert.equal(h.layer.imports.length, imports); assert.equal(h.layer.getFeatureById('p0'), original); assert.equal(h.map.options.gestureHandling, 'none');
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.touch('touchend', [point(10, 95, 320)], [point(20, 295, 320)]); assert.equal(h.layer.getFeatureById('p0'), original);
  await h.touch('touchend', []);
  assert.equal(h.layer.imports.length, imports + 1); assert.notEqual(h.layer.getFeatureById('p0'), original);
  near(h.layer.getFeatureById('p0').value.geometry.coordinates[0], updated[0].position[0]);
  assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1); assert.equal(h.views.length, 1);
});

test('An unmeasured host never invents a camera baseline from zero-sized layout', async t => {
  const h = await ready(t), before = snapshot(h);
  h.host().getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 });
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320])); await h.touch('touchend', []);
  assert.deepEqual(snapshot(h), before); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0); assert.equal(h.map.options.gestureHandling, 'greedy');
});

test('The setter fallback rechecks the current session between centre, zoom and heading operations', async t => {
  let current = true; const h = await ready(t, { initial: { isCurrent: () => current } }), oldZoom = h.map.zoom, oldHeading = h.map.getHeading();
  h.map.moveCamera = undefined;
  const setCenter = h.map.setCenter.bind(h.map); h.map.setCenter = value => { setCenter(value); current = false; };
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 220], [195, 420]));
  assert.equal(h.map.zoom, oldZoom); assert.equal(h.map.getHeading(), oldHeading); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
});

test('A two-finger sequence with one provided touch target outside the map cannot move its camera', async t => {
  const h = await ready(t), before = snapshot(h);
  const targets = values => values.map((value, index) => ({ ...value, target: index ? h.document.body : h.host().firstChild }));
  await h.touch('touchstart', targets(pair())); await h.touch('touchmove', targets(pair([95, 320], [295, 320]))); await h.touch('touchend', []);
  assert.deepEqual(snapshot(h), before); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0); assert.equal(h.map.options.gestureHandling, 'greedy');
});

test('Provided native touch targets inside the SDK host are accepted without recreating the SDK', async t => {
  const h = await ready(t), target = h.host().firstChild;
  await h.touch('touchstart', pair().map(value => ({ ...value, target })));
  await h.touch('touchmove', pair([95, 320], [295, 320]).map(value => ({ ...value, target })));
  near(h.map.zoom, 13); await h.touch('touchend', []); assert.equal(h.views.length, 1); assert.equal(h.sdk.maps.length, 1);
});

for (const [dimension, value] of [['left', 27], ['top', 41], ['width', 420], ['height', 670]]) test(`A changed host ${dimension} cancels the old pixel baseline until all contacts end`, async t => {
  const h = await ready(t), before = snapshot(h); await h.touch('touchstart', pair());
  h.host().getBoundingClientRect = () => ({ ...rect, [dimension]: value });
  await h.touch('touchmove', pair([95, 320], [295, 320])); assert.deepEqual(snapshot(h), before);
  assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0); assert.equal(h.map.options.gestureHandling, 'none');
  await h.touch('touchend', []); assert.deepEqual(snapshot(h), before); assert.equal(h.map.options.gestureHandling, 'greedy');
});

test('A cancelled partial gesture restores the authoritative parent camera and delayed SDK idle cannot publish it as a new choice', async t => {
  const h = await ready(t, { initial: { heading: 30 } }), authoritative = snapshot(h);
  const matchesAuthoritative = () => { const value = snapshot(h); near(value.center.lng, authoritative.center.lng); near(value.center.lat, authoritative.center.lat); near(value.zoom, authoritative.zoom); near(value.heading, authoritative.heading); };
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([195, 220], [195, 420]));
  assert.notDeepEqual(snapshot(h), authoritative); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.touch('touchcancel', []); matchesAuthoritative();
  await h.act(() => { h.map.fire('idle'); h.map.fire('heading_changed'); h.map.fire('tilesloaded'); });
  matchesAuthoritative(); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  assert.equal(h.props.heading, 30); assert.deepEqual(h.props.view, { center: [8, 47], zoom: 12 });
});

test('A resize after the last successful move cancels on final lift instead of publishing an obsolete pixel camera', async t => {
  const h = await ready(t), authoritative = snapshot(h);
  await h.touch('touchstart', pair()); await h.touch('touchmove', pair([95, 320], [295, 320])); near(h.map.zoom, 13);
  h.host().getBoundingClientRect = () => ({ ...rect, width: 420, right: rect.left + 420 });
  await h.touch('touchend', []);
  near(h.map.center.lng, authoritative.center.lng); near(h.map.center.lat, authoritative.center.lat); near(h.map.zoom, authoritative.zoom); near(h.map.getHeading(), authoritative.heading);
  assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
  await h.act(() => h.map.fire('idle')); assert.equal(h.views.length, 0); assert.equal(h.orientations.length, 0);
});

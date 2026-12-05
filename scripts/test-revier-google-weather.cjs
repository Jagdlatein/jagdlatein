// Offline only: real ReactDOM/StrictMode, inert JSDOM and a hand-built Maps SDK.
// No Google loader script, tile, forecast, account, storage or geolocation access.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const helpers = createLoader()('lib/revier-google-maps.js');
const display = createLoader()('lib/revier-weather-display.js');
const point = [8.12, 47.12];
const ring = (x = 8, y = 47, size = .01) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
const boundaries = () => [{ key: 'private-territory-id', role: 'active', geometry: { type: 'MultiPolygon', coordinates: [[ring(), ring(8.002, 47.002, .002)], [ring(8.02, 47, .005)]] }, name: 'Private title' }];
const markers = (count = 2) => Array.from({ length: count }, (_, index) => ({ key: `private-entry-${index}`, role: index % 2 ? 'observation' : 'facility', position: [8.005 + index / 10000, 47.005], note: 'Private observation' }));
const weather = bearing => ({ point: [...point], flowBearing: bearing });
const clone = value => structuredClone(value);
const propsOf = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const tick = () => new Promise(resolve => setImmediate(resolve));
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }

function sdkDouble(document) {
  const maps = [], layers = [], listeners = [];
  class Events {
    constructor() { this.events = []; }
    addListener(name, callback) { const listener = { name, callback, removed: false, remove() { this.removed = true; } }; this.events.push(listener); listeners.push(listener); return listener; }
    handler(name) { const found = this.events.filter(item => item.name === name && !item.removed); assert.equal(found.length, 1); return found[0].callback; }
  }
  const location = value => ({ lng: () => value.lng, lat: () => value.lat });
  class MapDouble extends Events {
    constructor(host, options) { super(); this.options = { ...options }; this.center = { ...options.center }; this.zoom = options.zoom; maps.push(this); host.append(document.createElement('span')); }
    getCenter() { return location(this.center); }
    getZoom() { return this.zoom; }
    getHeading() { return this.options.heading; }
    getRenderingType() { return 'RASTER'; }
    setCenter(value) { this.center = { ...value }; }
    setZoom(value) { this.zoom = value; }
    setOptions(value) { Object.assign(this.options, value); }
  }
  class Feature {
    constructor(value) { this.value = clone(value); }
    getId() { return this.value.id; }
    getProperty(name) { return this.value.properties[name]; }
  }
  class DataDouble extends Events {
    constructor({ map }) { super(); this.map = map; this.features = new Map(); this.imports = []; layers.push(this); }
    forEach(callback) { for (const feature of [...this.features.values()]) callback(feature); }
    remove(feature) { this.features.delete(feature.getId()); }
    setMap(value) { this.map = value; }
    setStyle(value) { this.style = value; }
    addGeoJson(value) { this.imports.push(clone(value)); for (const item of value.features) this.features.set(item.id, new Feature(item)); }
    getFeatureById(id) { return this.features.get(id); }
  }
  return { namespace: { Map: MapDouble, Data: DataDouble, SymbolPath: { CIRCLE: 'SYNTHETIC_CIRCLE' } }, maps, layers, listeners, location };
}

async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier?ansicht=karte' });
  const descriptors = new Map(), requests = [], storage = [], locations = [], errors = [], observers = [], sdk = sdkDouble(dom.window.document);
  const forbidden = (...args) => { requests.push(args); throw Error('Network is prohibited'); };
  dom.window.fetch = forbidden;
  dom.window.XMLHttpRequest = class { constructor() { forbidden('XMLHttpRequest'); } };
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { get() { storage.push(name); throw Error('Storage is prohibited'); } });
  Object.defineProperty(dom.window.navigator, 'geolocation', { value: { getCurrentPosition() { locations.push(true); throw Error('Location is prohibited'); }, watchPosition() { locations.push(true); throw Error('Location is prohibited'); } } });
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, fetch: forbidden, IS_REACT_ACT_ENVIRONMENT: true })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  let loadCalls = 0;
  const component = createLoader({ '../lib/revier-google-maps': { ...helpers,
    loadRevierGoogleMaps() { loadCalls++; return Promise.resolve(sdk.namespace); },
    watchRevierGoogleMapsFailure(callback) { const item = { callback, removed: false }; observers.push(item); return () => { item.removed = true; }; },
  } })('components/RevierGoogleMap.js').default;
  const selected = [], placed = [], views = [], container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  let values = { apiKey: 'AIza' + 'S'.repeat(35), session: {}, isCurrent: () => true, view: { center: [8, 47], zoom: 12 }, boundaries: boundaries(), markers: markers(), weather: weather(180),
    onMarker: key => selected.push(['marker', key]), onBoundary: key => selected.push(['boundary', key]), onPlace: value => placed.push(value), onViewChange: value => views.push(value), ...initial };
  let closed = false, before;
  const consoleError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); consoleError(...args); };
  function Wrapper() { React.useLayoutEffect(() => { const run = before; before = null; run?.(); }); return React.createElement(component, values); }
  async function render(next = {}, beforeCleanup) { values = { ...values, ...next }; before = beforeCleanup; await React.act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(Wrapper))); await tick(); }); }
  async function call(callback, ...args) { await React.act(async () => { callback?.(...args); await tick(); }); }
  async function unmount() { if (!closed) { closed = true; await React.act(async () => root.unmount()); } }
  t.after(async () => { try { await unmount(); assert.equal(requests.length + storage.length + locations.length, 0); assert.equal(dom.window.document.querySelectorAll('script[src],img,iframe').length, 0); assert.ok(observers.every(item => item.removed)); assert.equal(errors.filter(value => /unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length, 0); } finally { console.error = consoleError; dom.window.close(); for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } } });
  await render();
  return { dom, sdk, selected, placed, views, container, render, call, unmount, get props() { return values; }, get map() { return sdk.maps.at(-1); }, get layer() { return sdk.layers.at(-1); }, get loadCalls() { return loadCalls; },
    host: () => container.querySelector('[data-revier-google-map]'), coordinate: (lng = 8.12, lat = 47.12) => ({ latLng: sdk.location({ lng, lat }) }) };
}

test('One real forecast point is appended without altering the full 150-marker catalogue or private lookup', () => {
  const bounds = boundaries(), pins = markers(150), overlay = { ...weather(180), name: 'Private weather title', account: 'Private account' }, before = clone([bounds, pins, overlay]);
  freeze(bounds); freeze(pins); freeze(overlay);
  const legacy = helpers.createRevierGoogleFeatures(bounds, pins), result = helpers.createRevierGoogleFeatures(bounds, pins, overlay);
  assert.equal(result.geojson.features.length, 152); assert.equal(result.lookup.size, 151);
  assert.deepEqual(result.geojson.features.slice(0, -1), legacy.geojson.features); assert.deepEqual([...result.lookup], [...legacy.lookup]);
  assert.deepEqual(result.geojson.features.at(-1), { type: 'Feature', id: 'weather', properties: { role: 'weather', flowBearing: 180 }, geometry: { type: 'Point', coordinates: point } });
  assert.equal(result.lookup.has('weather'), false); assert.notEqual(result.geojson.features.at(-1).geometry.coordinates, overlay.point);
  assert.doesNotMatch(JSON.stringify(result.geojson), /private|Private|account|note/); assert.deepEqual([bounds, pins, overlay], before);
  assert.throws(() => helpers.createRevierGoogleFeatures(bounds, markers(151), overlay), /Zu viele/);
});

test('Null or omitted weather adds no substitute point, and null bearing remains explicitly unknown', () => {
  const legacy = helpers.createRevierGoogleFeatures(boundaries(), markers());
  for (const value of [null, undefined]) assert.deepEqual(helpers.createRevierGoogleFeatures(boundaries(), markers(), value), legacy);
  const value = helpers.createRevierGoogleFeatures([], [], weather(null));
  assert.equal(value.geojson.features.length, 1); assert.equal(value.lookup.size, 0); assert.equal(value.geojson.features[0].properties.flowBearing, null);
});

test('Weather geometry and bearing reject malformed, missing, sparse and out-of-range values', () => {
  const badPoints = [null, [], [8.12], [8.12, 47.12, 500], ['8.12', 47.12], [8.12, null], [NaN, 47.12], [8.12, Infinity], [4.99, 47.12], [18.01, 47.12], [8.12, 44.99], [8.12, 56.01], Array(2)];
  for (const value of badPoints) assert.throws(() => helpers.createRevierGoogleFeatures([], [], { point: value, flowBearing: 180 }), /Wetterpunkt/);
  for (const value of [undefined, '0', false, NaN, Infinity, -0.01, 360, 361]) assert.throws(() => helpers.createRevierGoogleFeatures([], [], { point, flowBearing: value }), /Wetterpunkt/);
  for (const value of [0, 90, 180, 270, 359.999]) assert.equal(helpers.createRevierGoogleFeatures([], [], weather(value)).geojson.features[0].properties.flowBearing, value);
});

test('The map requests vector heading interaction while retaining a flat initial north-up camera and a non-clickable neutral model point', async t => {
  const h = await fixture(t);
  assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1);
  assert.equal(h.map.options.heading, 0); assert.equal(h.map.options.tilt, 0); assert.equal(h.map.options.headingInteractionEnabled, true); assert.equal(h.map.options.tiltInteractionEnabled, false); assert.equal(h.map.options.renderingType, 'VECTOR'); assert.equal(h.map.getRenderingType(), 'RASTER', 'This fixture exercises an actual reported north-up raster fallback');
  const feature = h.layer.getFeatureById('weather'), style = h.layer.style(feature);
  assert.equal(style.clickable, false); assert.equal(style.icon.path, h.sdk.namespace.SymbolPath.CIRCLE); assert.equal(style.icon.rotation, 0); assert.equal(style.icon.scale, 6);
  assert.deepEqual(feature.value.geometry.coordinates, point);
  assert.deepEqual(h.layer.getFeatureById('b0').value.geometry, h.props.boundaries[0].geometry, 'All rings, holes and disjoint parts retained');
  await h.call(h.layer.handler('click'), { feature }); assert.equal(h.selected.length + h.placed.length, 0, 'No private selection lookup for forecast overlay');
});

test('FROM-to-flow conversion and native feature bearing stay exact while the SDK model point remains neutral', async t => {
  const h = await fixture(t);
  for (const [from, expectedFlow] of [[0, 180], [90, 270], [180, 0], [270, 90], [360, 180], [225, 45]]) {
    const wind = display.getRevierWindDisplay({ windSpeed: 2, windDirection: from }); assert.equal(wind.flowBearing, expectedFlow);
    await h.render({ weather: weather(wind.flowBearing) });
    const style = h.layer.style(h.layer.getFeatureById('weather'));
    assert.equal(h.layer.getFeatureById('weather').getProperty('flowBearing'), expectedFlow); assert.equal(style.icon.rotation, 0); assert.equal(style.icon.path, h.sdk.namespace.SymbolPath.CIRCLE); assert.equal(style.clickable, false);
  }
  assert.equal(h.sdk.maps.length, 1);
});

test('Weather-only replacement redraws and clears Data without another map or SDK load', async t => {
  const h = await fixture(t), loads = h.loadCalls, map = h.map, layer = h.layer, initialImports = layer.imports.length;
  const replacement = { point: [8.13, 47.13], flowBearing: 270 };
  await h.render({ weather: replacement });
  assert.equal(h.map, map); assert.equal(h.layer, layer); assert.equal(h.sdk.maps.length, 1); assert.equal(h.loadCalls, loads); assert.ok(layer.imports.length > initialImports);
  assert.deepEqual(layer.getFeatureById('weather').value.geometry.coordinates, replacement.point); assert.equal(layer.getFeatureById('weather').getProperty('flowBearing'), 270); assert.equal(layer.style(layer.getFeatureById('weather')).icon.rotation, 0); assert.equal(layer.style(layer.getFeatureById('weather')).icon.path, h.sdk.namespace.SymbolPath.CIRCLE);
  await h.render({ weather: null }); assert.equal(layer.getFeatureById('weather'), undefined); assert.equal(layer.features.size, h.props.boundaries.length + h.props.markers.length);
  await h.render({ weather: weather(null) }); const unknown = layer.style(layer.getFeatureById('weather'));
  assert.equal(unknown.icon.path, h.sdk.namespace.SymbolPath.CIRCLE); assert.equal(unknown.clickable, false); assert.equal(h.sdk.maps.length, 1); assert.equal(h.loadCalls, loads);
});

test('A weather reference change blocks old feature events before passive redraw and after ordinal reuse', async t => {
  const h = await fixture(t), click = h.layer.handler('click'), oldPin = h.layer.getFeatureById('p0');
  await h.render({ weather: weather(270) }, () => click({ feature: oldPin }));
  assert.equal(h.selected.length, 0);
  await h.call(click, { feature: oldPin }); assert.equal(h.selected.length, 0);
  await h.call(click, { feature: h.layer.getFeatureById('p0') }); assert.deepEqual(h.selected, [['marker', h.props.markers[0].key]]);
  assert.equal(h.sdk.maps.length, 1);
});

test('Temporary disabled weather changes remain inert and only the newest overlay is drawn after re-enabling', async t => {
  const h = await fixture(t), layer = h.layer, click = layer.handler('click'), pin = layer.getFeatureById('p0');
  const initialImports = layer.imports.length;
  await h.render({ disabled: true, weather: weather(90) });
  assert.equal(layer.getFeatureById('weather'), undefined, 'The previous arrow disappears as soon as its forecast is replaced during busy state');
  await h.render({ weather: null }); assert.equal(layer.getFeatureById('weather'), undefined, 'Cleared weather cannot leave an expired arrow');
  await h.render({ weather: weather(270) }); assert.equal(layer.getFeatureById('weather'), undefined, 'Another disabled forecast does not restore an old or new interactive overlay');
  assert.equal(layer.imports.length, initialImports, 'No catalogue redraw or new map while disabled');
  assert.equal(h.map.options.gestureHandling, 'none'); await h.call(click, { feature: pin }); assert.equal(h.selected.length, 0);
  await h.render({ disabled: false }); assert.equal(h.map.options.gestureHandling, 'greedy');
  assert.equal(layer.getFeatureById('weather').getProperty('flowBearing'), 270, 'Only the latest forecast resumes');
  assert.equal([...layer.features.values()].filter(feature => feature.getProperty('role') === 'weather').length, 1);
  assert.equal(h.sdk.maps.length, 1);
});

test('Raw URL changes invalidate weather-era callbacks before React cleanup', async t => {
  const h = await fixture(t, { placing: true }), layer = h.layer, click = layer.handler('click'), pin = layer.getFeatureById('p0'), mapClick = h.map.handler('click'), idle = h.map.handler('idle');
  h.dom.window.history.pushState(null, '', '/mein-revier?ansicht=karte&revier=other#different');
  await h.call(propsOf(h.host()).onPointerDownCapture, { pointerId: 1 });
  await h.call(() => { click({ feature: pin, ...h.coordinate() }); mapClick(h.coordinate()); idle(); });
  assert.equal(h.selected.length + h.placed.length + h.views.length, 0);
});

test('Unmount detaches weather, listeners and every retained callback without a network or save', async t => {
  const h = await fixture(t, { placing: true }), layer = h.layer, click = layer.handler('click'), pin = layer.getFeatureById('p0'), overlay = layer.getFeatureById('weather'), mapClick = h.map.handler('click'), idle = h.map.handler('idle');
  await h.unmount(); assert.equal(layer.map, null); assert.equal(layer.features.size, 0); assert.ok(h.sdk.listeners.every(item => item.removed));
  await h.call(() => { click({ feature: pin, ...h.coordinate() }); click({ feature: overlay, ...h.coordinate() }); mapClick(h.coordinate()); idle(); });
  assert.equal(h.selected.length + h.placed.length + h.views.length, 0); assert.equal(h.container.textContent, '');
});

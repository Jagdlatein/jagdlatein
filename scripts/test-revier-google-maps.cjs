// Real ReactDOM/StrictMode, isolated DOMs and a synthetic Maps namespace only.
// JSDOM resource loading stays disabled: no SDK, map tile, account or billable load.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const SYNTHETIC_KEY = 'AIza' + 'T'.repeat(35), OTHER_KEY = 'AIza' + 'U'.repeat(35);
const propsOf = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const tick = () => new Promise(resolve => setImmediate(resolve));
const ring = (x = 8, y = 47, size = .01) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
const polygon = () => ({ type: 'Polygon', coordinates: [ring()] });
const compound = () => ({ type: 'MultiPolygon', coordinates: [[ring(), ring(8.002, 47.002, .002)], [ring(8.02, 47, .005)]] });
const boundaries = () => [{ key: 'private-account/territory/name', role: 'active', geometry: compound(), name: 'Private title', note: 'Private note' }, { key: 'public-catalogue/key', role: 'official', geometry: polygon() }];
const markers = () => [{ key: 'private-facility/id', role: 'facility', position: [8.005, 47.005], name: 'Private hut', note: 'Private note' }, { key: 'private-observation/id', role: 'observation', position: [8.006, 47.006] }];

function syntheticSdk(document) {
  const maps = [], layers = [], listeners = [], calls = { maps, layers, listeners }, state = { failAdd: false };
  class EventSource {
    constructor() { this.listeners = []; }
    addListener(name, handler) { const item = { name, handler, removed: false, remove() { this.removed = true; } }; this.listeners.push(item); listeners.push(item); return item; }
    handler(name) { const items = this.listeners.filter(item => item.name === name && !item.removed); assert.equal(items.length, 1, name); return items[0].handler; }
    fire(name, event) { for (const item of [...this.listeners]) if (item.name === name && !item.removed) item.handler(event); }
  }
  const coordinate = value => ({ lng: () => value.lng, lat: () => value.lat });
  class MapDouble extends EventSource {
    constructor(host, options) { super(); this.host = host; this.options = options; this.center = { ...options.center }; this.zoom = options.zoom; this.centerChanges = []; this.zoomChanges = []; this.optionChanges = []; maps.push(this); const child = document.createElement('span'); child.dataset.syntheticMap = 'true'; child.textContent = 'Synthetic SDK map'; host.append(child); }
    getCenter() { return coordinate(this.center); }
    getZoom() { return this.zoom; }
    getHeading() { return this.options.heading; }
    getRenderingType() { return 'RASTER'; }
    setCenter(value) { this.center = { ...value }; this.centerChanges.push(value); }
    setZoom(value) { this.zoom = value; this.zoomChanges.push(value); }
    setOptions(value) { Object.assign(this.options, value); this.optionChanges.push(value); }
  }
  class FeatureDouble {
    constructor(value) { this.value = structuredClone(value); }
    getId() { return this.value.id; }
    getProperty(name) { return this.value.properties[name]; }
  }
  class DataDouble extends EventSource {
    constructor(options) { super(); this.map = options.map; this.features = new Map(); this.imports = []; this.detachments = 0; layers.push(this); }
    forEach(callback) { for (const feature of [...this.features.values()]) callback(feature); }
    remove(feature) { this.features.delete(feature.getId()); }
    setMap(value) { this.map = value; if (value === null) this.detachments++; }
    setStyle(value) { this.style = value; }
    addGeoJson(value) { if (state.failAdd) throw new Error('Synthetic rejected GeoJSON'); this.imports.push(structuredClone(value)); for (const item of value.features) this.features.set(item.id, new FeatureDouble(item)); }
    getFeatureById(id) { return this.features.get(id); }
  }
  return { namespace: { Map: MapDouble, Data: DataDouble, SymbolPath: { CIRCLE: 'CIRCLE' } }, ...calls, state, coordinate };
}

function isolated(t, { nonce = false } = {}) {
  const dom = new JSDOM(`<!doctype html><head>${nonce ? '<script nonce="synthetic-nonce"></script>' : ''}</head><body><div id="root"></div></body>`, { url: 'https://example.invalid/mein-revier?ansicht=karte', pretendToBeVisual: true });
  const descriptors = new Map(), network = [], storage = [], geolocation = [], errors = [], timers = [], cleanup = [], logoutEvents = [], loader = createLoader();
  const sdk = syntheticSdk(dom.window.document), api = loader('lib/revier-google-maps.js');
  dom.window.setTimeout = (callback, delay) => { const timer = { callback, delay, cleared: false }; timers.push(timer); return timer; };
  dom.window.clearTimeout = timer => { if (timer) timer.cleared = true; };
  dom.window.fetch = (...args) => { network.push(args); throw Error('No network allowed'); };
  const addEvent = dom.window.addEventListener.bind(dom.window), removeEvent = dom.window.removeEventListener.bind(dom.window);
  dom.window.addEventListener = (name, handler, options) => { if (name === 'jagdlatein-logout') logoutEvents.push({ handler, removed: false }); return addEvent(name, handler, options); };
  dom.window.removeEventListener = (name, handler, options) => { if (name === 'jagdlatein-logout') for (const item of logoutEvents) if (item.handler === handler) item.removed = true; return removeEvent(name, handler, options); };
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { configurable: true, get() { storage.push(name); throw Error('No storage allowed'); } });
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, value: { getCurrentPosition() { geolocation.push(true); throw Error('No location allowed'); }, watchPosition() { geolocation.push(true); throw Error('No location allowed'); } } });
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: dom.window.fetch })) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const originalError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args); };
  const scripts = () => [...dom.window.document.querySelectorAll('script[data-jagdlatein-google-maps]')];
  const callback = script => dom.window[new URL(script.src).searchParams.get('callback')];
  async function call(fn, ...args) { await React.act(async () => { fn?.(...args); await tick(); }); }
  async function finish(script = scripts().at(-1)) { assert.ok(script, 'A synthetic script element exists'); dom.window.google = { maps: sdk.namespace }; await call(callback(script)); }
  t.after(async () => { try { for (const action of cleanup.reverse()) await action(); assert.equal(network.length, 0); assert.equal(storage.length, 0); assert.equal(geolocation.length, 0); assert.ok(logoutEvents.every(item => item.removed)); assert.equal(errors.filter(value => /unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length, 0); } finally { console.error = originalError; dom.window.close(); for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } } });
  return { dom, window: dom.window, document: dom.window.document, network, storage, geolocation, errors, timers, cleanup, logoutEvents, sdk, api, loader, scripts, callback, call, finish };
}

async function fixture(t, initial = {}, options = {}) {
  const h = isolated(t, options), Component = h.loader('components/RevierGoogleMap.js').default;
  let values = { apiKey: SYNTHETIC_KEY, session: {}, isCurrent: () => true, view: { center: [8, 47], zoom: 12 }, boundaries: boundaries(), markers: markers(), onViewChange: value => views.push(value), onBoundary: value => selectedBoundaries.push(value), onMarker: value => selectedMarkers.push(value), onPlace: value => placed.push(value), ...initial };
  const views = [], selectedBoundaries = [], selectedMarkers = [], placed = [], container = h.document.getElementById('root');
  const root = local('react-dom/client').createRoot(container); let disposed = false, before;
  function Wrapper() { React.useLayoutEffect(() => { const action = before; before = null; action?.(); }); return React.createElement(Component, values); }
  async function render(next = {}, beforeCleanup) { values = { ...values, ...next }; before = beforeCleanup; await React.act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(Wrapper))); await tick(); }); }
  async function unmount() { if (!disposed) { await React.act(async () => root.unmount()); disposed = true; } }
  h.cleanup.push(unmount); await render();
  const host = () => container.querySelector('[data-revier-google-map]');
  const point = (lng = 8.004, lat = 47.003) => ({ latLng: h.sdk.coordinate({ lng, lat }) });
  const pointer = (name, id) => h.call(propsOf(host())[name], { pointerId: id });
  return { ...h, container, render, unmount, views, selectedBoundaries, selectedMarkers, placed, host, pointer, point, get props() { return values; }, get map() { return h.sdk.maps.at(-1); }, get layer() { return h.sdk.layers.at(-1); } };
}

test('Production configuration requires the exact enabled flag and an explicit syntactically valid browser key', () => {
  const api = createLoader()('lib/revier-google-maps.js');
  for (const value of [null, {}, { enabled: true, apiKey: SYNTHETIC_KEY }, { enabled: 'false', apiKey: SYNTHETIC_KEY }, { enabled: 'true', apiKey: '' }, { enabled: 'true', apiKey: '<script>' }, { enabled: 'true', apiKey: ['AIza'] }]) assert.equal(api.getRevierGoogleMapsConfig(value), null);
  const config = api.getRevierGoogleMapsConfig({ enabled: 'true', apiKey: SYNTHETIC_KEY }); assert.deepEqual(config, { apiKey: SYNTHETIC_KEY }); assert.ok(Object.isFrozen(config));
});

test('Feature conversion retains every disjoint polygon and hole, copies coordinates and strips private metadata', () => {
  const api = createLoader()('lib/revier-google-maps.js'), source = boundaries(), pins = markers(), original = structuredClone([source, pins]);
  const value = api.createRevierGoogleFeatures(source, pins); assert.deepEqual(value.geojson.features[0].geometry, source[0].geometry); assert.equal(value.geojson.features[0].geometry.coordinates.length, 2); assert.equal(value.geojson.features[0].geometry.coordinates[0].length, 2);
  assert.notEqual(value.geojson.features[0].geometry.coordinates, source[0].geometry.coordinates); assert.notEqual(value.geojson.features[2].geometry.coordinates, pins[0].position);
  assert.doesNotMatch(JSON.stringify(value.geojson), /private|Private|note|account|territory|facility\/id/); assert.deepEqual(value.lookup.get('p0'), { kind: 'marker', key: pins[0].key }); assert.deepEqual([source, pins], original);
});

test('Geometry conversion rejects invalid, open, excessive and unsupported data without a partial substitute', () => {
  const api = createLoader()('lib/revier-google-maps.js'), b = geometry => [{ key: 'test', role: 'active', geometry }];
  for (const geometry of [null, { type: 'Point', coordinates: [8, 47] }, { type: 'Polygon', coordinates: [] }, { type: 'Polygon', coordinates: [ring().slice(0, 4)] }, { type: 'Polygon', coordinates: [[[8, 47], [8, 47], [8, NaN], [8, 47]]] }, { type: 'Polygon', coordinates: [[[8, 47], [181, 47], [8, 48], [8, 47]]] }]) assert.throws(() => api.createRevierGoogleFeatures(b(geometry), []));
  assert.throws(() => api.createRevierGoogleFeatures(Array.from({ length: api.REVIER_GOOGLE_BOUNDARY_LIMITS.features + 1 }, () => b(polygon())[0]), []));
  assert.throws(() => api.createRevierGoogleFeatures([], Array.from({ length: 151 }, () => markers()[0])));
  assert.throws(() => api.createRevierGoogleFeatures([], [{ key: 'bad', role: 'facility', position: [8, Infinity] }]));
  assert.throws(() => api.createRevierGoogleFeatures([{ key: 'bad', role: 'invented', geometry: polygon() }], []));
});

test('The three previously released catalogues can share one Google layer without truncating whole polygon rings', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 3) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 1511, positions: 840112 });
  const list = Array.from({ length: 583 }, (_, index) => ({ key: `catalogue:${index}`, role: 'official', geometry: polygon() }));
  assert.equal(api.createRevierGoogleFeatures(list, []).geojson.features.length, 583);
  const denseRing = Array.from({ length: 140000 }, (_, index) => [8 + .01 * Math.cos(index / 140000 * Math.PI * 2), 47 + .01 * Math.sin(index / 140000 * Math.PI * 2)]);
  denseRing.push([...denseRing[0]]);
  const dense = [0, 1].map(index => ({ key: `source:${index}`, role: 'official', geometry: { type: 'Polygon', coordinates: [denseRing] } }));
  const rendered = api.createRevierGoogleFeatures(dense, []).geojson.features;
  assert.equal(rendered.length, 2);
  for (const item of rendered) assert.equal(item.geometry.coordinates[0].length, 140001);
  assert.deepEqual(rendered[1].geometry.coordinates[0].at(-1), denseRing[0]);
  assert.equal(denseRing.length, 140001);
});

test('Four complete catalogues and the reserved own shapes fit the reviewed Google layer capacity', () => {
  // Keep the former four-source capacity and its exact boundary regression.
  const registry = createLoader()('lib/revier-boundary-sources.js');
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 4) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 2011, positions: 1090112 });
  const source = Array.from({ length: 4 * 500 }, (_, index) => ({ key: `source:${Math.floor(index / 500)}:${index % 500}`, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: `own:${index}`, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 2011); assert.equal(result.lookup.size, 2011);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 2000);
  assert.throws(() => api.createRevierGoogleFeatures([...all, source[0]], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 2011);
});

test('The former five released catalogues retain their isolated finite Google layer capacity', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 5) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 2511, positions: 1340112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 5 * 500 }, (_, index) => ({ key: 'source:' + Math.floor(index / 500) + ':' + index % 500, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 2511); assert.equal(result.lookup.size, 2511);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 2500);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 2511);
});

test('The former six catalogues and all reserved own shapes retain their isolated finite Google layer capacity', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  const originalSources = registry.REVIER_BOUNDARY_SOURCES.slice(0, 6);
  assert.equal(originalSources.length, 6);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: originalSources } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 3011, positions: 1590112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 6 * 500 }, (_, index) => ({ key: 'source:' + Math.floor(index / 500) + ':' + index % 500, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 3011); assert.equal(result.lookup.size, 3011);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 3000);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 3011);
});

test('Eight released catalogues retain the exact Vorarlberg allowance plus eleven reserved own shapes', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 8) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 4014, positions: 2151112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 4003 }, (_, index) => ({ key: 'source:bounded:' + index, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 4014); assert.equal(result.lookup.size, 4014);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 4003);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 4014);
});

test('Ten released catalogues retain the exact Vorarlberg allowance plus eleven reserved own shapes', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 10) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 5014, positions: 2651112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 5003 }, (_, index) => ({ key: 'source:bounded:' + index, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 5014); assert.equal(result.lookup.size, 5014);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 5003);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 5014);
});

test('Eleven released catalogues retain the exact Vorarlberg allowance plus eleven reserved own shapes', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 11) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 5514, positions: 2901112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 5503 }, (_, index) => ({ key: 'source:bounded:' + index, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 5514); assert.equal(result.lookup.size, 5514);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 5503);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 5514);
});

test('Twelve released catalogues retain the exact reviewed HE allowance plus eleven reserved own shapes', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 12) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 5601, positions: 2907112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 5590 }, (_, index) => ({ key: 'source:bounded-he:' + index, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 5601); assert.equal(result.lookup.size, 5601);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 5590);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 5601);
});

test('Thirteen released catalogues retain the exact reviewed HE and SN allowance plus eleven reserved own shapes', () => {
  const registry = createLoader()('lib/revier-boundary-sources.js');
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  const api = createLoader({ './revier-boundary-sources': { ...registry, REVIER_BOUNDARY_SOURCES: registry.REVIER_BOUNDARY_SOURCES.slice(0, 13) } })('lib/revier-google-maps.js');
  assert.deepEqual(api.REVIER_GOOGLE_BOUNDARY_LIMITS, { features: 5621, positions: 2917112 });
  assert.ok(Object.isFrozen(api.REVIER_GOOGLE_BOUNDARY_LIMITS));
  const source = Array.from({ length: 5610 }, (_, index) => ({ key: 'source:bounded-he-sn:' + index, role: 'official', geometry: polygon() }));
  const own = Array.from({ length: 10 }, (_, index) => ({ key: 'own:' + index, role: 'own', geometry: polygon() }));
  const active = { key: 'active', role: 'active', geometry: compound() }, all = [...source, ...own, active];
  const result = api.createRevierGoogleFeatures(all, []);
  assert.equal(result.geojson.features.length, 5621); assert.equal(result.lookup.size, 5621);
  assert.deepEqual(result.geojson.features.at(-1).geometry, active.geometry);
  assert.equal(result.geojson.features.filter(feature => feature.properties.role === 'official').length, 5610);
  assert.throws(() => api.createRevierGoogleFeatures([...all, { key: 'overflow', role: 'official', geometry: polygon() }], []), /Zu viele Kartenobjekte/);
  assert.equal(all.length, 5621);
});

test('The loader creates only one official async supported 3.67 script with origin auth policy and no private parameters', async t => {
  const h = isolated(t), first = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document), second = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document); assert.equal(first, second); assert.equal(h.scripts().length, 1);
  const script = h.scripts()[0], url = new URL(script.src); assert.equal(url.origin + url.pathname, 'https://maps.googleapis.com/maps/api/js'); assert.equal(url.searchParams.get('loading'), 'async'); assert.equal(url.searchParams.get('v'), '3.67'); assert.equal(url.searchParams.get('auth_referrer_policy'), 'origin'); assert.equal(script.async, true); assert.equal(script.referrerPolicy, 'strict-origin-when-cross-origin'); assert.deepEqual([...url.searchParams.keys()].sort(), ['auth_referrer_policy', 'callback', 'key', 'language', 'loading', 'v']);
  await h.finish(script); assert.equal(await first, h.sdk.namespace); assert.equal(h.scripts().length, 1); assert.ok(h.timers.every(timer => timer.cleared)); assert.equal(await h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document), h.sdk.namespace);
});

test('The loader propagates an existing CSP nonce to its SDK script', async t => {
  const h = isolated(t, { nonce: true }), result = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document); assert.equal(h.scripts()[0].nonce, 'synthetic-nonce'); await h.finish(); await result;
});

test('The loader never adopts an unknown installed SDK or changes keys under an existing document', async t => {
  const h = isolated(t), first = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document); await assert.rejects(h.api.loadRevierGoogleMaps(OTHER_KEY, h.document), /[Kk]onfiguration/); assert.equal(h.scripts().length, 1); await h.finish(); await first;
  const other = new JSDOM('<!doctype html>', { url: 'https://example.invalid/' }); try { other.window.google = { maps: h.sdk.namespace }; await assert.rejects(h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, other.window.document), /andere Google-Karte/); assert.equal(other.window.document.querySelectorAll('script[src]').length, 0); } finally { other.window.close(); }
});

test('Loader network, invalid namespace and timeout failures remain explicit and remove the failed request', async t => {
  const h = isolated(t);
  for (const mode of ['network', 'namespace', 'timeout']) {
    delete h.window.google; const promise = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document), rejected = assert.rejects(promise); const script = h.scripts()[0];
    if (mode === 'network') script.onerror(); else if (mode === 'namespace') h.callback(script)(); else h.timers.find(timer => !timer.cleared).callback();
    await rejected; assert.equal(h.scripts().length, 0);
  }
  await assert.rejects(h.api.loadRevierGoogleMaps('', h.document)); await assert.rejects(h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, null)); assert.equal(h.scripts().length, 0);
});

test('A documented Google authentication failure before readiness rejects the loader instead of presenting a usable map', async t => {
  const h = isolated(t), promise = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document), rejected = assert.rejects(promise);
  assert.equal(typeof h.window.gm_authFailure, 'function'); await h.call(h.window.gm_authFailure); await rejected; assert.equal(h.scripts().length, 0);
});

test('Disabled mount remains offline and enabling it starts exactly one gated SDK load', async t => {
  const h = await fixture(t, { disabled: true }); assert.equal(h.scripts().length, 0); assert.equal(h.sdk.maps.length, 0); assert.equal(h.container.querySelectorAll('iframe,link[rel="preconnect"]').length, 0);
  await h.render({ disabled: false }); assert.equal(h.scripts().length, 1); await h.finish(); assert.equal(h.sdk.maps.length, 1); assert.equal(h.container.querySelector('[role="alert"]'), null);
});

test('StrictMode load resolves once into the actual current hybrid map with SDK gestures and complete current data', async t => {
  const h = await fixture(t); assert.equal(h.scripts().length, 1); assert.equal(h.sdk.maps.length, 0); await h.finish(); assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1);
  assert.equal(h.map.options.mapTypeId, 'hybrid'); assert.equal(h.map.options.gestureHandling, 'greedy'); assert.equal(h.map.options.minZoom, 3); assert.equal(h.map.options.maxZoom, 18);
  const json = h.layer.imports.at(-1); assert.deepEqual(json.features[0].geometry, h.props.boundaries[0].geometry); assert.equal(json.features.length, 4); assert.doesNotMatch(JSON.stringify(json), /private|Private|account|note/); assert.equal(h.container.querySelector('[role="status"]'), null);
});

test('A pending load constructs only the latest selected Google style, and disabled switches wait', async t => {
  const h = await fixture(t, { mapTypeId: 'satellite', disabled: true });
  assert.equal(h.scripts().length, 0);
  await h.render({ disabled: false });
  await h.render({ mapTypeId: 'terrain' });
  await h.finish();
  assert.equal(h.map.options.mapTypeId, 'terrain');
  assert.match(h.host().getAttribute('aria-label'), /Gelände/);
  await h.render({ mapTypeId: 'roadmap', disabled: true });
  assert.equal(h.map.options.mapTypeId, 'terrain');
  await h.render({ disabled: false });
  assert.equal(h.map.options.mapTypeId, 'roadmap');
  assert.match(h.host().getAttribute('aria-label'), /Strassenkarte/);
  await h.render({ mapTypeId: 'https://example.invalid' });
  assert.equal(h.map.options.mapTypeId, 'hybrid');
  assert.equal(h.sdk.maps.length, 1); assert.equal(h.scripts().length, 1);
});

test('Google style switches preserve the live camera, pins and layer while retiring previous callbacks', async t => {
  const h = await fixture(t); await h.finish();
  const map = h.map, layer = h.layer, pin = layer.getFeatureById('p0');
  map.getRenderingType = () => 'VECTOR';
  map.setHeading = value => { map.options.heading = value; };
  await h.render({ heading: 73 });
  map.center = { lng: 8.03, lat: 47.02 }; map.zoom = 14.5; // native pan and zoom awaiting idle
  for (const mapTypeId of ['satellite', 'terrain', 'roadmap', 'hybrid']) {
    const idle = map.handler('idle'), click = layer.handler('click');
    await h.render({ mapTypeId }, () => { idle(); click({ feature: pin }); });
    await h.call(idle); await h.call(click, { feature: pin });
    assert.equal(h.views.length + h.selectedMarkers.length, 0);
    assert.equal(map.options.mapTypeId, mapTypeId);
    assert.equal(map.getHeading(), 73); assert.equal(map.zoom, 14.5);
    assert.deepEqual(map.center, { lng: 8.03, lat: 47.02 });
    assert.equal(h.layer.getFeatureById('p0'), pin);
  }
  await h.call(map.handler('idle')); await h.call(layer.handler('click'), { feature: pin });
  assert.deepEqual(h.views, [{ center: [8.03, 47.02], zoom: 14.5 }]);
  assert.deepEqual(h.selectedMarkers, [h.props.markers[0].key]);
  assert.equal(h.sdk.maps.length, 1); assert.equal(h.sdk.layers.length, 1); assert.equal(h.scripts().length, 1);
  assert.equal(layer.imports.length, 1);
});

test('The actual Data style gives facilities, sightings and clusters distinct static vector symbols without private metadata or SDK sizing helpers', async t => {
  const pins = [...markers(), { key: 'private-cluster/id', role: 'cluster', position: [8.007, 47.007], name: 'Private cluster title', note: 'Private cluster note' }];
  const h = await fixture(t, { markers: pins }); await h.finish();
  assert.equal(h.sdk.namespace.Point, undefined); assert.equal(h.sdk.namespace.Size, undefined);
  const paths = [], expectedColours = { facility: '#2b6955', observation: '#537b9b', cluster: '#edbf55' };
  for (const [index, pin] of pins.entries()) {
    const feature = h.layer.getFeatureById(`p${index}`), style = h.layer.style(feature);
    assert.deepEqual(feature.value.properties, { role: pin.role }); assert.deepEqual(feature.value.geometry.coordinates, pin.position);
    assert.equal(style.clickable, true); assert.equal(style.zIndex, 8); assert.equal(style.icon.scale, 1); assert.equal(style.icon.fillColor, expectedColours[pin.role]); assert.equal(style.icon.fillOpacity, 1); assert.equal(style.icon.strokeColor, '#ffffff'); assert.equal(style.icon.strokeWeight, 2);
    assert.equal(typeof style.icon.path, 'string'); assert.match(style.icon.path, /^M /); assert.notEqual(style.icon.path, h.sdk.namespace.SymbolPath.CIRCLE); paths.push(style.icon.path);
    assert.deepEqual(Object.keys(style.icon).sort(), ['fillColor', 'fillOpacity', 'path', 'scale', 'strokeColor', 'strokeWeight']);
    await h.call(h.layer.handler('click'), { feature });
  }
  assert.equal(new Set(paths).size, 3, 'All three roles remain distinguishable without depending on colour alone');
  assert.deepEqual(h.selectedMarkers, pins.map(pin => pin.key), 'The existing local click ledger is unchanged');
  assert.doesNotMatch(JSON.stringify(h.layer.imports), /private|Private|account|note|name|label|count|url/i);
  assert.doesNotMatch(JSON.stringify(paths), /private|account|note|https?:|data:|url/i);
  assert.equal(h.layer.style(h.layer.getFeatureById('b0')).strokeColor, '#f9dc75'); assert.equal(h.layer.style(h.layer.getFeatureById('b1')).strokeColor, '#54e7df');
});

test('The actual weather style uses the same neutral model point for known and calm wind independently of the marker symbols', async t => {
  const h = await fixture(t, { weather: { point: [8.008, 47.008], flowBearing: 125 } }); await h.finish();
  assert.equal(h.layer.getFeatureById('weather').getProperty('flowBearing'),125);assert.deepEqual(h.layer.style(h.layer.getFeatureById('weather')), { clickable: false, zIndex: 12, icon: { path: h.sdk.namespace.SymbolPath.CIRCLE, rotation: 0, scale: 6, fillColor: '#f4dc90', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } });
  await h.render({ weather: { point: [8.008, 47.008], flowBearing: null } });
  assert.deepEqual(h.layer.style(h.layer.getFeatureById('weather')), { clickable: false, zIndex: 12, icon: { path: h.sdk.namespace.SymbolPath.CIRCLE, rotation: 0, scale: 6, fillColor: '#f4dc90', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } });
});

test('Current boundary and marker events use the private local ledger while no private fields enter the SDK', async t => {
  const h = await fixture(t); await h.finish(); await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('b1') }); await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0') });
  assert.deepEqual(h.selectedBoundaries, [h.props.boundaries[1].key]); assert.deepEqual(h.selectedMarkers, [h.props.markers[0].key]); assert.equal(h.placed.length, 0); assert.equal(h.network.length, 0);
});

test('Old catalogue features are blocked before passive replacement and after ordinal reuse', async t => {
  const h = await fixture(t); await h.finish(); const handler = h.layer.handler('click'), old = h.layer.getFeatureById('p0');
  await h.render({ markers: [{ key: 'successor', role: 'facility', position: [8.007, 47.007] }] }, () => handler({ feature: old })); assert.equal(h.selectedMarkers.length, 0);
  await h.call(handler, { feature: old }); assert.equal(h.selectedMarkers.length, 0); await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0') }); assert.deepEqual(h.selectedMarkers, ['successor']); assert.equal(h.sdk.maps.length, 1);
});

test('View changes and SDK idle update the current camera without creating another billed map', async t => {
  const h = await fixture(t); await h.finish(); await h.render({ view: { center: [8.03, 47.02], zoom: 14 } }); assert.deepEqual(h.map.center, { lng: 8.03, lat: 47.02 }); assert.equal(h.map.zoom, 14); assert.equal(h.sdk.maps.length, 1);
  await h.call(h.map.handler('idle')); assert.deepEqual(h.views, [{ center: [8.03, 47.02], zoom: 14 }]); assert.equal(h.sdk.maps.length, 1);
});

test('A two-pointer pinch, cancellation and drag never become a placement click; a fresh single pointer may prepare a point', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); const click = h.map.handler('click');
  await h.pointer('onPointerDownCapture', 1); await h.pointer('onPointerDownCapture', 2); await h.pointer('onPointerUpCapture', 1); await h.pointer('onPointerUpCapture', 2); await h.call(click, h.point()); await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0'), ...h.point() }); assert.equal(h.placed.length, 0);
  await h.pointer('onPointerDownCapture', 3); await h.pointer('onPointerCancelCapture', 3); await h.call(click, h.point()); assert.equal(h.placed.length, 0);
  await h.pointer('onPointerDownCapture', 4); await h.call(h.map.handler('dragstart')); await h.call(click, h.point()); assert.equal(h.placed.length, 0); await h.call(h.map.handler('idle')); await h.pointer('onPointerUpCapture', 4);
  await h.pointer('onPointerDownCapture', 5); await h.pointer('onPointerUpCapture', 5); await h.call(click, h.point()); assert.deepEqual(h.placed, [[8.004, 47.003]]);
});

test('Placement requires explicit mode and finite coordinates for both base map and data feature events', async t => {
  const h = await fixture(t); await h.finish(); await h.pointer('onPointerDownCapture', 1); await h.pointer('onPointerUpCapture', 1); await h.call(h.map.handler('click'), h.point()); assert.equal(h.placed.length, 0);
  await h.render({ placing: true }); await h.pointer('onPointerDownCapture', 2); await h.call(h.map.handler('click'), h.point(Infinity)); await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0'), ...h.point(NaN) }); assert.equal(h.placed.length, 0);
  await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0'), ...h.point() }); assert.deepEqual(h.placed, [[8.004, 47.003]]); assert.equal(h.selectedMarkers.length, 0);
});

test('Disabled or invalid parent state blocks current SDK events and native gestures resume without a new Map', async t => {
  let valid = true; const h = await fixture(t, { isCurrent: () => valid, placing: true }); await h.finish(); const click = h.map.handler('click'), idle = h.map.handler('idle');
  await h.render({ disabled: true }); assert.equal(h.map.options.gestureHandling, 'none'); await h.call(click, h.point()); await h.call(idle); assert.equal(h.placed.length + h.views.length, 0);
  await h.render({ disabled: false }); assert.equal(h.map.options.gestureHandling, 'greedy'); valid = false; await h.pointer('onPointerDownCapture', 1); await h.call(click, h.point()); await h.call(idle); assert.equal(h.placed.length + h.views.length, 0); assert.equal(h.sdk.maps.length, 1);
});

test('Session replacement immediately blocks old handlers before cleanup and removes old overlays and listeners', async t => {
  const h = await fixture(t); await h.finish(); const oldMap = h.map, oldLayer = h.layer, idle = oldMap.handler('idle'), click = oldLayer.handler('click'), feature = oldLayer.getFeatureById('p0');
  await h.render({ session: {} }, () => { idle(); click({ feature }); }); assert.equal(h.views.length + h.selectedMarkers.length, 0); assert.equal(oldLayer.map, null); assert.ok(oldMap.listeners.every(item => item.removed));
  await h.call(() => { idle(); click({ feature }); }); assert.equal(h.views.length + h.selectedMarkers.length, 0); assert.equal(h.sdk.maps.length, 2); assert.notEqual(h.map, oldMap);
});

test('Native raw query/hash changes invalidate callbacks before React props catch up', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); const click = h.map.handler('click'), idle = h.map.handler('idle'); h.window.history.pushState(null, '', '/mein-revier?ansicht=karte&revier=other#new');
  await h.pointer('onPointerDownCapture', 1); await h.call(click, h.point()); await h.call(idle); assert.equal(h.placed.length + h.views.length, 0);
});

test('Pending SDK completion cannot create a Map after actual unmount or parent invalidation', async t => {
  let valid = true; const h = await fixture(t, { isCurrent: () => valid }); valid = false; await h.finish(); assert.equal(h.sdk.maps.length, 0); await h.unmount(); assert.equal(h.sdk.maps.length, 0);
});

test('Logout stays closed across old-session rerenders and retained callbacks after actual unmount are inert', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); const oldMap = h.map, oldLayer = h.layer, click = oldMap.handler('click'), dataClick = oldLayer.handler('click'), idle = oldMap.handler('idle'), feature = oldLayer.getFeatureById('p0');
  await h.call(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'))); assert.equal(oldLayer.map, null); assert.match(h.container.textContent, /geschlossen/); await h.render({ session: {} }); assert.equal(h.sdk.maps.length, 1);
  await h.unmount(); await h.call(() => { click(h.point()); dataClick({ feature }); idle(); }); assert.equal(h.placed.length + h.views.length + h.selectedMarkers.length, 0); assert.ok(h.sdk.listeners.every(item => item.removed)); assert.equal(h.container.textContent, '');
});

test('A late rejected catalogue clears the SDK map and blocks all retained listeners', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); const oldMap = h.map, oldLayer = h.layer, idle = oldMap.handler('idle'), click = oldMap.handler('click'); h.sdk.state.failAdd = true;
  await h.render({ boundaries: structuredClone(h.props.boundaries) }); assert.ok(h.container.querySelector('[role="alert"]')); assert.equal(oldLayer.map, null); assert.equal(h.host().childElementCount, 0);
  await h.pointer('onPointerDownCapture', 1); await h.call(click, h.point()); await h.call(idle); assert.equal(h.placed.length + h.views.length, 0); assert.ok(oldMap.listeners.every(item => item.removed));
});

test('A late authentication failure after readiness closes the existing map instead of leaving a misleading ready surface', async t => {
  const h = await fixture(t); await h.finish(); const oldLayer = h.layer; assert.equal(typeof h.window.gm_authFailure, 'function'); await h.call(h.window.gm_authFailure);
  assert.ok(h.container.querySelector('[role="alert"]')); assert.equal(oldLayer.map, null); assert.equal(h.host().childElementCount, 0); assert.ok(h.sdk.listeners.every(item => item.removed));
});

test('Retained pointer cleanup from an earlier session cannot cancel the successor single-pointer placement', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); const oldCancel = propsOf(h.host()).onPointerCancelCapture;
  await h.render({ session: {} }); await h.pointer('onPointerDownCapture', 17); await h.call(oldCancel, { pointerId: 17 }); await h.pointer('onPointerUpCapture', 17); await h.call(h.map.handler('click'), h.point()); assert.deepEqual(h.placed, [[8.004, 47.003]]);
});

test('Resolving the SDK while temporarily disabled defers construction and allows one current Map after re-enabling', async t => {
  const h = await fixture(t); await h.render({ disabled: true }); await h.finish(); assert.equal(h.sdk.maps.length, 0);
  await h.render({ disabled: false }); assert.equal(h.sdk.maps.length, 1); assert.equal(h.scripts().length, 1); assert.equal(h.container.querySelector('[role="alert"]'), null);
});

test('A pending script shared across session replacement only constructs the successor Map', async t => {
  const h = await fixture(t), script = h.scripts()[0]; await h.render({ session: {}, view: { center: [8.02, 47.03], zoom: 14 } }); assert.equal(h.scripts().length, 1);
  await h.finish(script); assert.equal(h.sdk.maps.length, 1); assert.deepEqual(h.map.center, { lng: 8.02, lat: 47.03 }); assert.equal(h.map.zoom, 14);
});

test('Actual unmount before the pending script resolves prevents every Map and Data constructor', async t => {
  const h = await fixture(t), script = h.scripts()[0]; await h.unmount(); await h.finish(script); assert.equal(h.sdk.maps.length, 0); assert.equal(h.sdk.layers.length, 0); assert.equal(h.container.textContent, '');
});

test('Logout before the pending script resolves does not restart private map state', async t => {
  const h = await fixture(t), script = h.scripts()[0]; await h.call(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'))); await h.finish(script);
  assert.equal(h.sdk.maps.length, 0); assert.match(h.container.textContent, /geschlossen/); await h.render({ disabled: false }); assert.equal(h.sdk.maps.length, 0);
});

test('A late auth failure while disabled disposes the map and cannot silently revive from the resolved loader', async t => {
  const h = await fixture(t); await h.finish(); const layer = h.layer; await h.render({ disabled: true }); await h.call(h.window.gm_authFailure);
  assert.equal(layer.map, null); assert.ok(h.container.querySelector('[role="alert"]')); await h.render({ disabled: false, session: {} }); assert.equal(h.sdk.maps.length, 1); assert.ok(h.container.querySelector('[role="alert"]'));
});

test('Auth failures preserve the existing host callback and isolate subscribers, while unsubscribe removes stale listeners', async t => {
  const h = isolated(t); let host = 0, live = 0, obsolete = 0;
  h.window.gm_authFailure = () => { host++; throw Error('Independent synthetic host error'); };
  const result = h.api.loadRevierGoogleMaps(SYNTHETIC_KEY, h.document); await h.finish(); await result;
  const unsubscribe = h.api.watchRevierGoogleMapsFailure(() => obsolete++, h.document);
  h.api.watchRevierGoogleMapsFailure(() => { live++; throw Error('Independent subscriber error'); }, h.document); unsubscribe();
  await h.call(h.window.gm_authFailure); assert.equal(host, 1); assert.equal(live, 1); assert.equal(obsolete, 0);
});

test('An obsolete logout callback cannot close the successor session before or after passive cleanup', async t => {
  const h = await fixture(t); await h.finish(); const obsolete = h.logoutEvents.findLast(item => !item.removed).handler;
  await h.render({ session: {} }, () => obsolete()); assert.equal(h.sdk.maps.length, 2); assert.equal(h.container.querySelector('[role="status"]'), null);
  await h.call(obsolete); await h.call(h.map.handler('idle')); assert.equal(h.views.length, 1); assert.equal(h.container.querySelector('[role="status"]'), null);
});

test('Current Data feature selection stops SDK propagation and cannot also behave as a base-map placement', async t => {
  const h = await fixture(t, { placing: true }); await h.finish(); let stopped = 0; await h.pointer('onPointerDownCapture', 1); await h.pointer('onPointerUpCapture', 1);
  await h.call(h.layer.handler('click'), { feature: h.layer.getFeatureById('p0'), ...h.point(), stop() { stopped++; } }); assert.equal(stopped, 1); assert.equal(h.placed.length, 1); assert.equal(h.selectedMarkers.length, 0);
});

test('Old SDK idle before the camera effect cannot overwrite a newer requested camera', async t => {
  const h = await fixture(t); await h.finish(); const idle = h.map.handler('idle');
  await h.render({ view: { center: [8.045, 47.025], zoom: 15 } }, () => idle());
  assert.equal(h.views.length, 0); assert.deepEqual(h.map.center, { lng: 8.045, lat: 47.025 }); assert.equal(h.map.zoom, 15);
  await h.call(idle); assert.equal(h.views.length, 0, 'The retired camera callback remains inert after the new binding');
  await h.call(h.map.handler('idle')); assert.deepEqual(h.views, [{ center: [8.045, 47.025], zoom: 15 }]); assert.equal(h.sdk.maps.length, 1);
});

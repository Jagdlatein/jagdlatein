// Actual Canvas + Google adapter in ReactDOM/StrictMode. The boundary hook alone
// is replaced by a static synthetic catalogue; no SDK or tile resource is fetched.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222', KEY = 'AIza' + 'T'.repeat(35);
const propsOf = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const ring = (x = 8, y = 47, size = .01) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
const polygon = (x = 8, y = 47) => ({ type: 'Polygon', coordinates: [ring(x, y)] });
const compound = () => ({ type: 'MultiPolygon', coordinates: [[ring(), ring(8.002, 47.002, .002)], [ring(8.02, 47, .005)]] });
function territory() { return { id: 'synthetic-active', name: 'Privater Testwald', country: 'CH', region: 'LU', boundary: compound(), facilities: [{ id: 'hut', type: 'huette', name: 'Private Testhütte', position: [8.005, 47.005], note: 'Privater Kommentar Hütte' }, { id: 'seat', type: 'hochsitz', name: 'Privater Testhochsitz', position: [8.005, 47.005], note: 'Privater Kommentar Sitz' }], observations: [{ id: 'sighting', species: 'Reh', count: 2, position: [8.005, 47.005], note: 'Private Testbeobachtung' }] }; }
function catalogue(accountKey) {
  const load = createLoader(), sources = load('lib/revier-boundary-sources.js'), server = load('lib/revier-boundaries-server.js'), map = load('lib/revier-map-boundaries.js');
  const stamp = '2026-11-30T16:00:00.000Z';
  const build = (country, region, features, confirmation = null) => {
    const source = sources.getRevierBoundarySource(country, region);
    const raw = { type: 'FeatureCollection', features, ...(region === 'LU' ? {} : { numberMatched: features.length, numberReturned: features.length }) };
    const parsed = server.parseOfficialBoundaries(raw, stamp, source, confirmation);
    const value = map.normalizeRevierMapBoundaries({ ...map.createRevierMapBoundaryResponse(parsed, { country, region }), accountKey }, { country, region, accountKey });
    assert.ok(value, 'The synthetic hook double must satisfy the actual source, completeness, geometry and account DTO contract');
    return value;
  };
  const wesel = build('DE', 'NW', [{ type: 'Feature', id: 1, properties: { name_jagdbezirk: 'Synthetisches amtliches Grenzobjekt', nr_jagdbezirk: 'synthetic-district' }, geometry: polygon(8.03) }]);
  const lu = build('CH', 'LU', [
    { type: 'Feature', properties: { OBJECTID: 100, REV_NR: 1, STATUS: '1', REV_NAME: 'Synthetisches Banngebiet' }, geometry: polygon(8.04) },
    { type: 'Feature', properties: { OBJECTID: 101, REV_NR: 2, STATUS: '0', REV_NAME: 'Nicht darstellbares Objekt' }, geometry: { type: 'Point', coordinates: [8.05, 47] } },
  ], { count: 2, objectIdFieldName: 'OBJECTID', objectIds: [100, 101] });
  return { phase: 'ready', error: '', reload: () => false, data: null, datasets: [wesel, lu], failures: [] };
}
function sdkDouble(document) {
  const maps = [], layers = [], listeners = [];
  class Events {
    constructor() { this.listeners = []; }
    addListener(name, handler) { const item = { name, handler, removed: false, remove() { this.removed = true; } }; this.listeners.push(item); listeners.push(item); return item; }
    handler(name) { const found = this.listeners.filter(item => !item.removed && item.name === name); assert.equal(found.length, 1, name); return found[0].handler; }
  }
  const coordinate = ({ lng, lat }) => ({ lng: () => lng, lat: () => lat });
  class MapDouble extends Events {
    constructor(host, options) { super(); this.options = options; this.center = { ...options.center }; this.zoom = options.zoom; this.host = host; maps.push(this); const node = document.createElement('span'); node.dataset.syntheticMap = 'true'; node.textContent = 'Synthetic map'; host.append(node); }
    getCenter() { return coordinate(this.center); } getZoom() { return this.zoom; }
    setCenter(value) { this.center = { ...value }; } setZoom(value) { this.zoom = value; } setOptions(value) { Object.assign(this.options, value); }
  }
  class DataDouble extends Events {
    constructor({ map }) { super(); this.map = map; this.features = new Map(); this.imports = []; layers.push(this); }
    forEach(fn) { for (const feature of [...this.features.values()]) fn(feature); }
    remove(feature) { this.features.delete(feature.getId()); } setMap(value) { this.map = value; } setStyle(value) { this.style = value; }
    addGeoJson(value) { this.imports.push(structuredClone(value)); for (const item of value.features) { const data = structuredClone(item); this.features.set(data.id, { data, getId: () => data.id, getProperty: key => data.properties[key] }); } }
    getFeatureById(id) { return this.features.get(id); }
  }
  return { namespace: { Map: MapDouble, Data: DataDouble, SymbolPath: { CIRCLE: 'CIRCLE' } }, maps, layers, listeners, coordinate };
}
async function fixture(t, { configured = true, initial = {} } = {}) {
  const dom = new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>', { url: 'https://example.invalid/mein-revier?ansicht=karte', pretendToBeVisual: true });
  const descriptors = new Map(), network = [], storage = [], geolocation = [], errors = [], observers = [], timers = [], created = [], selections = [], information = [], boundaryActions = [];
  const preferenceKeys = new Set([ACCOUNT, OTHER].map(id => `jagdlatein:revier-weather-auto:v1:${id}`)), preferenceReads = [];
  const denyStorage = () => { storage.push('Forbidden storage access'); throw Error('Only isolated opted-out weather preference reads are allowed'); };
  const weatherStorage = new Proxy({ getItem(key) { if (!preferenceKeys.has(key)) return denyStorage(); const value = '0'; preferenceReads.push({ key, value }); return value; } },
    { get(target, key) { return key === 'getItem' ? target.getItem : denyStorage(); }, set: denyStorage, deleteProperty: denyStorage, defineProperty: denyStorage, has: denyStorage, ownKeys: denyStorage, getOwnPropertyDescriptor: denyStorage, getPrototypeOf: denyStorage, setPrototypeOf: denyStorage, isExtensible: denyStorage, preventExtensions: denyStorage });
  const sdk = sdkDouble(dom.window.document), googleApi = createLoader()('lib/revier-google-maps.js'); let official = catalogue(ACCOUNT);
  const loader = createLoader({ '../lib/revier-google-maps': { ...googleApi, getRevierGoogleMapsConfig: () => configured ? { apiKey: KEY } : null }, '../hooks/useRevierMapBoundaries': { __esModule: true, default: ({ accountKey }) => { if (official.datasets[0].accountKey !== accountKey) official = catalogue(accountKey); return official; } } });
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () { return this.classList.contains('canvas') ? { left: 0, top: 0, width: 390, height: 640, right: 390, bottom: 640 } : this.tagName === 'FOOTER' ? { left: 0, top: 528, width: 390, height: 112, right: 390, bottom: 640 } : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; };
  dom.window.setTimeout = (callback, delay) => { const item = { callback, delay, cleared: false }; timers.push(item); return item; }; dom.window.clearTimeout = item => { if (item) item.cleared = true; };
  const noNetwork = (...args) => { network.push(args); throw Error('No external or internal requests allowed in integration'); }; dom.window.fetch = noNetwork;
  Object.defineProperty(dom.window, 'localStorage', { configurable: true, get: () => weatherStorage, set: denyStorage });
  Object.defineProperty(dom.window, 'sessionStorage', { configurable: true, get: denyStorage, set: denyStorage });
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, value: { getCurrentPosition() { geolocation.push(true); throw Error('No GPS'); }, watchPosition() { geolocation.push(true); throw Error('No GPS'); } } });
  class ResizeObserverDouble { constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } }
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, SVGElement: dom.window.SVGElement, ResizeObserver: ResizeObserverDouble, IS_REACT_ACT_ENVIRONMENT: true, fetch: noNetwork })) { descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); }
  const oldError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); oldError(...args); };
  const Component = loader('components/RevierMapCanvas.js').default, active = territory(), other = { ...territory(), id: 'synthetic-own-other', name: 'Weiteres privates Testrevier', boundary: polygon(8.06), facilities: [], observations: [] };
  let values = { territory: active, territories: [active, other], accountKey: ACCOUNT, scopeKey: '/mein-revier?ansicht=karte', showAllAvailableBoundaries: true, isCurrent: () => true, onCreateAt: value => { created.push(value); return true; }, onSelectTerritory: value => { selections.push(value); return true; }, onInfo: () => information.push(true), onBoundary: () => boundaryActions.push(true), ...initial };
  const container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container); let disposed = false, probe;
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Component, values); }
  async function render(next = {}, beforeCleanup) { values = { ...values, ...next }; probe = beforeCleanup; await React.act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(Wrapper))); await tick(); }); }
  async function call(fn, ...args) { await React.act(async () => { fn?.(...args); await tick(); }); }
  const button = label => { const items = [...container.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(items.length, 1, label); return items[0]; };
  const click = label => call(propsOf(button(label)).onClick), scripts = () => [...dom.window.document.querySelectorAll('script[data-jagdlatein-google-maps]')], images = () => [...container.querySelectorAll('svg image')], googleHost = () => container.querySelector('[data-revier-google-map]');
  async function finish(script = scripts().at(-1)) { assert.ok(script); dom.window.google = { maps: sdk.namespace }; await call(dom.window[new URL(script.src).searchParams.get('callback')]); }
  async function activate() { await click('Google Maps · Satellit laden'); if (!sdk.maps.length) await finish(); }
  async function unmount() { if (!disposed) { await React.act(async () => root.unmount()); disposed = true; } }
  const point = () => ({ latLng: sdk.coordinate({ lng: 8.004, lat: 47.003 }) });
  const pointer = (name, id) => call(propsOf(googleHost())[name], { pointerId: id, button: 0 });
  t.after(async () => { try { await unmount(); assert.equal(network.length, 0); assert.equal(storage.length, 0); assert.ok(preferenceReads.every(read => preferenceKeys.has(read.key) && read.value === '0')); assert.equal(geolocation.length, 0); assert.ok(observers.every(item => item.disconnected)); assert.ok(sdk.listeners.every(item => item.removed)); assert.equal(errors.filter(value => /unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length, 0); } finally { console.error = oldError; dom.window.close(); for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } } });
  await render(); return { container, window: dom.window, network, storage, preferenceReads, geolocation, observers, sdk, official, created, selections, information, boundaryActions, render, call, button, click, scripts, images, googleHost, finish, activate, unmount, point, pointer, get props() { return values; }, get map() { return sdk.maps.at(-1); }, get layer() { return sdk.layers.at(-1); } };
}

test('Without configured Google rollout the existing aerial providers work and no Google loader or option appears', async t => {
  const h = await fixture(t, { configured: false }); assert.equal(h.scripts().length, 0); assert.match(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]').textContent, /Luftbild Schweiz/); assert.doesNotMatch(h.container.textContent, /Google Maps/);
  await h.click('Kartenhintergrund laden'); assert.ok(h.images().length); assert.ok(h.images().every(node => new URL(node.getAttribute('href')).origin === 'https://wmts.geo.admin.ch')); assert.equal(h.sdk.maps.length, 0);
  await h.click('Kartenebenen'); assert.doesNotMatch(h.container.querySelector('[aria-label="Kartenhintergrund wählen"]').textContent, /Google/); assert.equal(h.scripts().length, 0);
});

test('Configured Google is the offered default but no SDK, image or map starts before the explicit coordinate notice is accepted', async t => {
  const h = await fixture(t), consent = h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'); assert.match(consent.textContent, /Google Maps.*genauen angezeigten Grenz- und Eintragskoordinaten/); assert.match(consent.textContent, /Namen und Kommentare/);
  assert.equal(h.preferenceReads.length, 2); assert.ok(h.preferenceReads.every(read => read.key === `jagdlatein:revier-weather-auto:v1:${ACCOUNT}` && read.value === '0'));
  assert.equal(h.scripts().length, 0); assert.equal(h.images().length, 0); assert.equal(h.sdk.maps.length, 0); assert.ok(h.container.querySelector('path.boundary')); assert.equal(h.container.querySelectorAll('iframe,link[rel="preconnect"]').length, 0);
  await h.click('Google Maps · Satellit laden'); assert.equal(h.scripts().length, 1); assert.equal(h.sdk.maps.length, 0); assert.equal(h.images().length, 0); await h.finish(); assert.equal(h.sdk.maps.length, 1); assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapGoogle, 'true');
});

test('Google mode receives complete local and catalogue geometry, all holes, own entries and an honest coverage legend', async t => {
  const h = await fixture(t); await h.activate(); await h.click('Kartenwerkzeuge'); await h.click('Alle Grenzen anzeigen'); const json = h.layer.imports.at(-1), areas = json.features.filter(item => item.geometry.type !== 'Point'), points = json.features.filter(item => item.geometry.type === 'Point');
  assert.equal(areas.length, 4); assert.deepEqual(areas.find(item => item.properties.role === 'active').geometry, h.props.territory.boundary); assert.deepEqual(areas.find(item => item.properties.role === 'own').geometry, h.props.territories[1].boundary); assert.equal(areas.filter(item => item.properties.role === 'official').length, 1); assert.equal(areas.filter(item => item.properties.role === 'protected').length, 1); assert.equal(points.length, 1); assert.equal(points[0].properties.role, 'cluster');
  assert.doesNotMatch(JSON.stringify(json), /Privat|privat|Kommentar|11111111|synthetic-active|synthetic-own-other/); assert.equal(h.images().length, 0); assert.match(h.container.querySelector('footer').textContent, /Google Maps/); assert.match(h.container.querySelector('footer').textContent, /Teilabdeckung Kreis Wesel/);
});

test('Google cluster and official boundary selections open a single local panel without saving or changing territory', async t => {
  const h = await fixture(t); await h.activate(); const cluster = [...h.layer.features.values()].find(item => item.getProperty('role') === 'cluster'); await h.call(h.layer.handler('click'), { feature: cluster });
  const panel = h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'); assert.equal(panel.querySelectorAll('article').length, 3); assert.match(panel.textContent, /Private Testhütte.*Privater Kommentar Hütte/); assert.equal(h.created.length + h.selections.length, 0); assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'), null);
  await h.click('Karteneinträge schliessen'); const official = [...h.layer.features.values()].find(item => item.getProperty('role') === 'official'); await h.call(h.layer.handler('click'), { feature: official }); assert.match(h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]').textContent, /Synthetisches amtliches Grenzobjekt/); assert.equal(h.created.length + h.selections.length, 0); assert.equal(h.container.querySelectorAll('[aria-label="Ausgewählte Karteneinträge"]').length, 0);
});

const { openLegend } = require('./helpers/revier-legend.cjs');

test('Explicit own-boundary inspection through the map legend changes territory only after its open action', async t => {
  const h = await fixture(t); await h.activate(); await h.click('Kartenwerkzeuge'); await h.click('Alle Grenzen anzeigen');
  const select = await openLegend({ container: h.container, act: h.call }); assert.ok(select); select.value = 'own:synthetic-own-other';
  assert.equal(select.value, 'own:synthetic-own-other'); await h.call(() => select.dispatchEvent(new h.window.Event('change', { bubbles: true }))); assert.equal(h.selections.length, 0);
  await h.click('Dieses Revier öffnen'); assert.deepEqual(h.selections, ['synthetic-own-other']); assert.equal(h.created.length, 0); assert.equal(h.sdk.maps.length, 1);
});

test('A Google own-boundary SDK tap selects exactly once without an inspection popup or second open button', async t => {
  const h = await fixture(t); await h.activate(); await h.click('Kartenwerkzeuge'); await h.click('Alle Grenzen anzeigen');
  const own = [...h.layer.features.values()].find(item => item.getProperty('role') === 'own'); assert.ok(own);
  await h.call(h.layer.handler('click'), { feature: own }); assert.deepEqual(h.selections, ['synthetic-own-other']);
  assert.equal(Boolean(h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]')), false);
  assert.equal([...h.container.querySelectorAll('button')].some(node => node.textContent.trim() === 'Dieses Revier öffnen'), false);
  assert.equal(h.created.length, 0); assert.equal(h.sdk.maps.length, 1);
});

test('Google placement prepares a form only after plus and a single tap, blocks duplicate pending clicks and permits a failed retry', async t => {
  const task = deferred(), prepared = []; let result = task.promise; const h = await fixture(t, { initial: { onCreateAt: value => { prepared.push(value); return result; } } }); await h.activate(); await h.call(h.map.handler('click'), h.point()); assert.equal(prepared.length, 0);
  await h.click('Neuen Eintrag auf der Karte anlegen'); assert.equal(prepared.length, 0); await h.pointer('onPointerDownCapture', 1); await h.pointer('onPointerUpCapture', 1); const handler = h.map.handler('click'); await h.call(() => { handler(h.point()); handler(h.point()); }); assert.equal(prepared.length, 1); assert.match(h.container.textContent, /wird vorbereitet/); assert.equal(h.map.options.gestureHandling, 'none');
  await h.call(() => task.resolve(false)); assert.match(h.container.textContent, /konnte nicht geöffnet werden/); assert.equal(h.map.options.gestureHandling, 'greedy'); result = true; await h.pointer('onPointerDownCapture', 2); await h.pointer('onPointerUpCapture', 2); await h.call(h.map.handler('click'), h.point()); assert.equal(prepared.length, 2); assert.equal(h.container.querySelector('[class*="placingHint"]'), null); assert.equal(h.sdk.maps.length, 1);
});

test('Switching from Google to the street map disposes Google and retained callbacks cannot affect the raster successor', async t => {
  const h = await fixture(t); await h.activate(); const oldMap = h.map, oldLayer = h.layer, idle = oldMap.handler('idle'), click = oldLayer.handler('click'), feature = [...oldLayer.features.values()].find(item => item.getProperty('role') === 'cluster');
  await h.click('Kartenebenen'); await h.click('Strassenkarte laden'); assert.equal(oldLayer.map, null); assert.ok(oldMap.listeners.every(item => item.removed)); assert.equal(h.googleHost(), null); assert.ok(h.images().length); assert.ok(h.images().every(node => new URL(node.getAttribute('href')).origin === 'https://tile.openstreetmap.org'));
  await h.call(() => { click({ feature }); idle(); }); assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), null); assert.equal(h.created.length + h.selections.length, 0); assert.equal(h.sdk.maps.length, 1);
});

test('Explicit provider-off returns to local boundaries without another card and a fresh explicit Google choice uses a new Map lifetime', async t => {
  const h = await fixture(t); await h.activate(); const old = h.layer; await h.click('Kartenebenen'); await h.click('Kartenhintergrund ausschalten'); assert.equal(old.map, null); assert.equal(h.googleHost(), null); assert.equal(h.images().length, 0); assert.ok(h.container.querySelector('path.boundary')); assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'), null); await h.click('Kartenebenen'); assert.ok(h.button('Google Maps · Satellit laden'));
  await h.activate(); assert.equal(h.sdk.maps.length, 2); assert.equal(h.scripts().length, 1); assert.notEqual(h.layer, old); assert.equal(h.images().length, 0);
});

test('Raw native route changes block old Google callbacks before props and reset provider permission when committed', async t => {
  const h = await fixture(t); await h.activate(); const old = h.layer, handler = old.handler('click'), feature = [...old.features.values()].find(item => item.getProperty('role') === 'cluster'), raw = '/mein-revier?ansicht=karte&revier=other#changed'; h.window.history.pushState(null, '', raw);
  await h.call(handler, { feature }); assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), null); await h.render({ routePath: raw, scopeKey: raw }); assert.equal(old.map, null); assert.equal(h.googleHost(), null); assert.equal(h.images().length, 0); assert.ok(h.button('Google Maps · Satellit laden'));
});

test('Account replacement and logout clear the Google map, stale selections and permission instead of reviving the old account', async t => {
  const h = await fixture(t); await h.activate(); const old = h.layer, oldClick = old.handler('click'), feature = [...old.features.values()].find(item => item.getProperty('role') === 'cluster'); await h.render({ accountKey: OTHER }, () => oldClick({ feature })); assert.equal(old.map, null); assert.equal(h.googleHost(), null); assert.ok(h.button('Google Maps · Satellit laden')); assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), null);
  await h.activate(); await h.call(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'))); assert.equal(h.container.textContent, ''); await h.render({ scopeKey: 'another-scope' }); assert.equal(h.container.textContent, ''); assert.equal(h.sdk.maps.length, 2); assert.ok(h.sdk.listeners.every(item => item.removed));
});

test('Unmounting Canvas during the consent-triggered pending script prevents SDK construction and every local callback', async t => {
  const h = await fixture(t); await h.click('Google Maps · Satellit laden'); const script = h.scripts()[0]; await h.unmount(); await h.finish(script); assert.equal(h.sdk.maps.length, 0); assert.equal(h.sdk.layers.length, 0); assert.equal(h.created.length + h.selections.length + h.information.length + h.boundaryActions.length, 0);
});

test('A zoom-button intent survives an older SDK idle arriving before the next Canvas render', async t => {
  const h = await fixture(t); await h.activate(); const original = h.map.zoom, zoom = propsOf(h.button('Karte vergrössern')).onClick, idle = h.map.handler('idle'); assert.ok(original < 18);
  await h.call(() => { zoom(); idle(); }); assert.equal(h.map.zoom, original + 1); assert.equal(h.sdk.maps.length, 1);
  await h.call(h.map.handler('idle')); assert.equal(h.map.zoom, original + 1);
});

test('Authentication failure is still observed while Canvas is temporarily disabled and a raster fallback remains usable', async t => {
  const h = await fixture(t); await h.activate(); const oldLayer = h.layer; await h.render({ disabled: true }); assert.equal(h.map.options.gestureHandling, 'none');
  await h.call(h.window.gm_authFailure); assert.equal(oldLayer.map, null); assert.ok(h.container.querySelector('[role="alert"]'));
  await h.render({ disabled: false }); assert.equal(h.sdk.maps.length, 1); await h.click('Kartenebenen'); await h.click('Strassenkarte laden'); assert.ok(h.images().length); assert.equal(h.googleHost(), null); assert.ok(h.sdk.listeners.every(item => item.removed));
});

// Drive the real picker with local SVG previews and an isolated vector SDK.
const basePicker = h => h.container.querySelector('[data-revier-basemaps]');
const baseChoice = (h, id) => basePicker(h).querySelector(`button[data-map-choice="${id}"]`);
const activeBase = h => [...basePicker(h).querySelectorAll('[data-map-choice][aria-pressed="true"]')].map(node => node.dataset.mapChoice);
const pickBase = (h, id) => h.call(() => baseChoice(h, id).click());
function useVectorRenderer(h) {
  Object.assign(h.sdk.namespace.Map.prototype, {
    getRenderingType() { return 'VECTOR'; },
    getHeading() { return this.options.heading; },
    setHeading(value) { this.options.heading = value; },
  });
}

test('Ebenen offers only local illustrated maps, no tools, source lists, location or network side effects', async t => {
  const h = await fixture(t);
  await h.click('Kartenebenen');
  const panel = basePicker(h), choices = [...panel.querySelectorAll('[data-map-choice]')];
  assert.equal(h.window.document.activeElement, h.button('Kartenebenen schliessen'));
  assert.equal(h.button('Kartenebenen').getAttribute('aria-expanded'), 'true');
  assert.equal(panel.querySelectorAll('a, img, image, input, details, select, iframe, [href], [src]').length, 0);
  assert.equal(panel.querySelectorAll('button').length, choices.length + 1);
  assert.deepEqual(choices.map(node => node.textContent), ['Hybrid', 'Satellit', 'Gelände', 'Strassen', 'Luftbild CH', 'Europa 2021', 'OpenStreetMap', 'Nur Grenzen']);
  assert.deepEqual(activeBase(h), ['none']);
  assert.equal(new Set(choices.map(node => node.querySelector('svg[aria-hidden="true"]').outerHTML)).size, choices.length);
  assert.equal(new Set(choices.map(node => node.getAttribute('aria-label'))).size, choices.length);
  assert.doesNotMatch(panel.outerHTML, /Privater|Testwald|Testrevier|11111111|Kommentar|synthetic|AIza/);
  assert.match(panel.textContent, /IP-Adresse.*Kartenausschnitt.*Koordinaten/);
  assert.equal(h.scripts().length + h.images().length + h.geolocation.length + h.network.length, 0);
  const obsolete = propsOf(baseChoice(h, 'google-terrain')).onClick;
  await h.call(() => panel.dispatchEvent(new h.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(basePicker(h), null);
  assert.equal(h.window.document.activeElement, h.button('Kartenebenen'));
  await h.click('Kartenwerkzeuge');
  await h.call(obsolete);
  assert.equal(h.scripts().length, 0);
  assert.equal(h.container.querySelectorAll('[data-map-choice]').length, 0);
  assert.equal(h.window.document.activeElement, h.button('Kartenwerkzeuge schliessen'));
  await h.click('Kartenwerkzeuge schliessen');
  assert.equal(h.window.document.activeElement, h.button('Kartenwerkzeuge'));
});

test('One tap changes each Google map type and keeps vector bearing, center, zoom, entries and search on one SDK map', async t => {
  const h = await fixture(t);
  useVectorRenderer(h);
  await h.activate();
  const { map, layer } = h;
  assert.equal(map.options.mapTypeId, 'hybrid');
  const center = { lng: 8.008, lat: 47.009 };
  map.setCenter(center);
  map.setZoom(14);
  map.setHeading(115);
  await h.call(map.handler('heading_changed'));
  assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapNorthUp, 'false');
  let previous = 'hybrid';
  for (const type of ['terrain', 'satellite', 'roadmap', 'hybrid']) {
    const staleIdle = map.handler('idle');
    await h.click('Kartenebenen');
    assert.deepEqual(activeBase(h), ['google-' + previous]);
    await pickBase(h, 'google-' + type);
    await h.call(staleIdle);
    assert.equal(basePicker(h), null);
    assert.equal(h.window.document.activeElement, h.button('Kartenebenen'));
    assert.equal(h.button('Kartenebenen').getAttribute('aria-expanded'), 'false');
    assert.equal(h.map, map);
    assert.equal(map.options.mapTypeId, type);
    assert.equal(h.layer, layer);
    assert.equal(layer.map, map);
    assert.ok([...layer.features.values()].some(item => item.getProperty('role') === 'cluster'));
    assert.deepEqual(map.center, center);
    assert.equal(map.zoom, 14);
    assert.equal(map.getHeading(), 115);
    assert.equal(h.button('Ort suchen').disabled, false);
    assert.equal(h.scripts().length, 1);
    assert.equal(h.images().length, 0);
    previous = type;
  }
  await h.click('Kartenwerkzeuge');
  assert.equal(h.container.querySelector('[aria-label="Kartendrehung"]').value, '115');
  await h.click('Kartenwerkzeuge schliessen');
  await h.click('Karte nach Norden ausrichten');
  assert.equal(map.getHeading(), 0);
  assert.equal(h.created.length + h.selections.length, 0);
});

test('A direct terrain choice works as first load, switching to OSM and boundaries cancels previous picker actions', async t => {
  const h = await fixture(t);
  useVectorRenderer(h);
  await h.click('Kartenebenen');
  await pickBase(h, 'google-terrain');
  await h.finish();
  assert.equal(h.map.options.mapTypeId, 'terrain');
  const old = h.layer;
  await h.click('Kartenebenen');
  const stale = propsOf(baseChoice(h, 'google-satellite')).onClick;
  await pickBase(h, 'osm');
  assert.equal(old.map, null);
  assert.ok(h.images().length);
  assert.equal(h.googleHost(), null);
  await h.click('Kartenebenen');
  await h.call(stale);
  assert.deepEqual(activeBase(h), ['osm']);
  await pickBase(h, 'none');
  assert.equal(h.googleHost(), null);
  assert.equal(h.images().length, 0);
  assert.ok(h.container.querySelector('path.boundary'));
  assert.equal(h.window.document.activeElement, h.button('Kartenebenen'));
  assert.equal(h.sdk.maps.length, 1);
  assert.equal(h.scripts().length, 1);
});

test('No Google option or traffic without configuration and the regional aerial preview follows the active region', async t => {
  const h = await fixture(t, { configured: false });
  for (const [country, region, aerial] of [['CH', 'LU', 'ch-swissimage'], ['AT', 'K', 'at-orthofoto'], ['DE', 'NW', 'de-nrw-dop'], ['DE', 'BY', null]]) {
    const current = { ...territory(), id: 'synthetic-' + region, country, region };
    await h.render({ territory: current, territories: [current] });
    await h.click('Kartenebenen');
    assert.deepEqual([...basePicker(h).querySelectorAll('[data-map-choice]')].map(node => node.dataset.mapChoice), [aerial, 'eu-sentinel2021', 'osm', 'none'].filter(Boolean));
    assert.equal(h.scripts().length + h.images().length + h.network.length, 0);
    await h.click('Kartenebenen schliessen');
  }
});

test('Tapping the selected healthy Google preview closes the picker without recreating or rotating the map', async t => {
  const h = await fixture(t);
  useVectorRenderer(h);
  await h.activate();
  const { map, layer } = h;
  map.setHeading(192);
  await h.call(map.handler('heading_changed'));
  assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapNorthUp, 'false');
  await h.click('Kartenebenen');
  assert.deepEqual(activeBase(h), ['google-hybrid']);
  await pickBase(h, 'google-hybrid');
  assert.equal(basePicker(h), null);
  assert.equal(h.sdk.maps.length, 1);
  assert.equal(h.sdk.layers.length, 1);
  assert.equal(layer.map, map);
  assert.equal(map.getHeading(), 192);
  assert.equal(h.window.document.activeElement, h.button('Kartenebenen'));
});

test('A real data-layer tap disambiguates overlapping own and district outlines before a single deliberate action', async t => {
  const own = { ...territory(), id: 'private-overlap', name: 'Eigene Testfläche', boundary: polygon(8.034), facilities: [], observations: [] };
  const chosen = [];
  const h = await fixture(t, { initial: { territories: [own], onChooseTerritory: result => { chosen.push(result); return true; } } });
  await h.activate();
  await h.click('Kartenwerkzeuge'); await h.click('Alle Grenzen anzeigen');
  const tap = async (role, lng) => {
    const feature = [...h.layer.features.values()].find(f => f.getProperty('role') === role);
    assert.ok(feature);
    await h.call(h.layer.handler('click'), { feature, latLng: h.sdk.coordinate({ lng, lat: 47.005 }) });
  };
  const strip = () => h.container.querySelector('[data-revier-boundary-hits]');
  await tap('official', 8.036);
  assert.ok(strip());
  assert.match(strip().textContent, /Eigene Testfläche/);
  assert.match(strip().textContent, /Synthetisches amtliches/);
  assert.equal(chosen.length + h.selections.length, 0);
  assert.equal(h.container.querySelector('[role="dialog"]'), null);
  const retained = propsOf(strip().querySelector(':scope > div:last-child > button')).onClick;
  await h.click('Flächenauswahl schliessen');
  assert.equal(strip(), null);
  await tap('own', 8.036);
  await h.call(retained);
  assert.equal(chosen.length + h.selections.length, 0);
  const list = strip().querySelectorAll(':scope > div:last-child > button');
  assert.equal(list.length, 2);
  const pick = propsOf(list[1]).onClick;
  await h.call(() => { pick(); pick(); });
  assert.deepEqual(h.selections, [own.id]);
  assert.equal(strip(), null);
  await tap('official', 8.031);
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].entry.name, 'Synthetisches amtliches Grenzobjekt');
  assert.equal(strip(), null);
  assert.equal(h.created.length, 0);
});

for (const retry of ['terrain', 'satellite']) test(`A failed switch from a known bearing to terrain recovers when choosing Google ${retry}`, async t => {
  const h = await fixture(t);
  useVectorRenderer(h);
  await h.activate();
  const { map, layer } = h;
  const original = map.setOptions.bind(map);
  map.setOptions = options => {
    if (options.mapTypeId === 'terrain') throw Error('Synthetic map type failure');
    original(options);
  };
  await h.click('Kartenebenen');
  await pickBase(h, 'google-terrain');
  assert.equal(layer.map, null);
  assert.match(h.container.querySelector('[role="alert"]').textContent, /Google Maps/);
  await h.click('Kartenebenen');
  await pickBase(h, 'google-' + retry);
  assert.equal(h.sdk.maps.length, 2);
  assert.equal(h.scripts().length, 1);
  assert.equal(h.map.options.mapTypeId, retry);
  assert.equal(h.layer.map, h.map);
  assert.equal(h.container.querySelector('[role="alert"]'), null);
  assert.equal(h.window.document.activeElement, h.button('Kartenebenen'));
});

// Real ReactDOM/StrictMode with isolated DOM, Maps namespace and Geocoder
// promises only. No SDK/resource load, geocoder/GPS request, account or storage.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const pure = createLoader()('lib/revier-place-search.js');
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const ROUTE = '/mein-revier?ansicht=karte', KEY = 'AIza' + 'S'.repeat(35);
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const point = (lng = 8.3, lat = 47.1) => ({ lng() { return lng; }, lat() { return lat; } });
const result = (extra = {}) => ({ formatted_address: 'Synthetischer Ort, Schweiz', address_components: [{ types: ['country', 'political'], short_name: 'CH' }], geometry: { location: point(), viewport: { west: 8, south: 47, east: 9, north: 48 } }, place_id: 'PRIVATE_PROVIDER_ID', private: 'not copied', ...extra });

test('Queries are bounded NFC text; invalid scalar/array/control/HTML input never becomes a provider request', () => {
  assert.equal(pure.normalizeRevierPlaceQuery('  Zu\u0308rich\u00a0 SG  '), 'Zürich SG');
  assert.equal(pure.normalizeRevierPlaceQuery('St. Gallen / Altstätten'), 'St. Gallen / Altstätten');
  for (const value of [null, undefined, ['Bern'], {}, 123, '', ' ', 'x', 'a'.repeat(121), 'x'.repeat(513), 'Ber\nn', '\nBern', 'Bern\u202e', '<Bern>', '\ud800', '--']) assert.equal(pure.normalizeRevierPlaceQuery(value), null);
  assert.equal(pure.normalizeRevierPlaceQuery('ü'.repeat(120)).length, 120);
});

test('The selected country biases one DACH request, never filters other DACH countries or includes private context', () => {
  for (const country of ['CH', 'DE', 'AT']) {
    const request = pure.createRevierPlaceRequest('  Berlin  ', country);
    assert.deepEqual(request, { address: 'Berlin', region: country.toLowerCase(), bounds: { west: 5, south: 45, east: 18, north: 56 } });
    assert.equal(request.componentRestrictions, undefined);
  }
  for (const country of ['', 'US', ['CH'], 'ch', null]) assert.equal(pure.createRevierPlaceRequest('Bern', country), null);
});

test('Results retain only local id/label/exact XY/valid viewport; a CH-biased search may return Berlin or Vienna', () => {
  const items = pure.normalizeRevierPlaceResults(['CH', 'DE', 'AT'].map(code => result({ formatted_address: code + ' Ort', address_components: [{ types: ['country'], short_name: code }] })));
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], { id: 'place-0', label: 'CH Ort', point: [8.3, 47.1], viewport: { west: 8, south: 47, east: 9, north: 48 } });
  assert.ok(Object.isFrozen(items) && Object.isFrozen(items[0]) && Object.isFrozen(items[0].point) && Object.isFrozen(items[0].viewport));
  assert.doesNotMatch(JSON.stringify(items), /PRIVATE|private|address_components|place_id/);
});

test('Missing, non-DACH, array-valued or multiple country components fail closed', () => {
  const countries = [[], [{ types: ['country'], short_name: 'US' }], [{ types: ['country'], short_name: ['CH'] }], [{ types: ['country'], short_name: 'CH' }, { types: ['country'], short_name: 'DE' }], [{ types: ['country'], short_name: 'CH' }, { types: ['country'], short_name: 'CH' }], [{ types: 'country', short_name: 'CH' }]];
  for (const address_components of countries) assert.deepEqual(pure.normalizeRevierPlaceResults([result({ address_components })]), []);
  assert.throws(() => pure.normalizeRevierPlaceResults({ results: [] }));
  assert.throws(() => pure.normalizeRevierPlaceResults(Array(101).fill(result())));
});

test('Invalid point numbers, thrown getters and provider methods cannot invent a substitute point', () => {
  const invalid = [point(NaN), point(Infinity), point(181), point(8, 86), { lat: '47', lng: 8 }, { get lat() { throw Error('private'); }, lng: 8 }, { lat() { throw Error('private'); }, lng: 8 }, null];
  for (const location of invalid) assert.deepEqual(pure.normalizeRevierPlaceResults([result({ geometry: { location } })]), []);
  const raw = result(); Object.defineProperty(raw, 'formatted_address', { get() { throw Error('private'); } });
  assert.deepEqual(pure.normalizeRevierPlaceResults([raw]), []);
  const country = { types: ['country'], get short_name() { throw Error('private'); } };
  assert.deepEqual(pure.normalizeRevierPlaceResults([result({ address_components: [country] })]), []);
});

test('Valid SDK bounds are copied, while invalid or throwing optional viewports leave only the real point', () => {
  const viewport = { getSouthWest: () => point(8, 47), getNorthEast: () => point(9, 48) };
  assert.deepEqual(pure.normalizeRevierPlaceResults([result({ geometry: { location: point(), viewport } })])[0].viewport, { west: 8, south: 47, east: 9, north: 48 });
  for (const bad of [{ west: 9, south: 47, east: 8, north: 48 }, { west: 0, south: 0, east: 1, north: 1 }, { west: NaN, south: 47, east: 9, north: 48 }, { getSouthWest() { throw Error('private'); }, getNorthEast() { return point(); } }]) {
    const item = pure.normalizeRevierPlaceResults([result({ geometry: { location: point(), viewport: bad } })])[0];
    assert.deepEqual(item.point, [8.3, 47.1]); assert.equal(item.viewport, undefined);
  }
});

test('Provider labels and duplicates are bounded, with at most five independently valid results', () => {
  const raw = result({ formatted_address: 'Zu\u0308rich\u00a0 SG' });
  assert.equal(pure.normalizeRevierPlaceResults([raw, raw]).length, 1);
  assert.equal(pure.normalizeRevierPlaceResults([raw])[0].label, 'Zürich SG');
  for (const formatted_address of ['', 'x'.repeat(241), 'Bern\u202e', '<img>', 'Bern\nSG']) assert.equal(pure.normalizeRevierPlaceResults([result({ formatted_address })]).length, 0);
  assert.equal(pure.normalizeRevierPlaceResults(Array.from({ length: 20 }, (_, index) => result({ formatted_address: 'Ort ' + index }))).length, 5);
});

test('Server rendering is idle and never inspects Maps configuration', () => {
  let config = 0;
  const Hook = createLoader({ '../lib/revier-google-maps': { getRevierGoogleMapsConfig() { config++; throw Error('no config'); } } })('hooks/useRevierPlaceSearch.js').default;
  function Probe() { const value = Hook({ accountKey: ACCOUNT, country: 'CH' }); return React.createElement('output', null, value.status); }
  assert.equal(local('react-dom/server').renderToStaticMarkup(React.createElement(Probe)), '<output>idle</output>'); assert.equal(config, 0);
});

async function fixture(t, options = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + ROUTE });
  const descriptors = new Map(), forbidden = [], loads = [], geocodes = [], constructors = [], imports = [], choices = [], events = [], timers = [], errors = [];
  const sdk = deferred(), library = deferred(); let disposed = false, api, before, now = Date.parse('2026-11-30T15:00:00Z');
  class GeocoderDouble { constructor() { constructors.push(this); } geocode(request) { const job = { request, ...deferred() }; geocodes.push(job); return job.promise; } }
  const maps = { Geocoder: GeocoderDouble, importLibrary(name) { imports.push(name); return library.promise; } };
  if (options.lazy) delete maps.Geocoder;
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { get() { forbidden.push(name); throw Error('No persistence'); } });
  Object.defineProperty(dom.window.navigator, 'geolocation', { get() { forbidden.push('GPS'); throw Error('No GPS'); } });
  const add = dom.window.addEventListener.bind(dom.window), remove = dom.window.removeEventListener.bind(dom.window);
  dom.window.addEventListener = (name, callback, ...rest) => { if (name.startsWith('jagdlatein-')) events.push({ name, callback, removed: false }); return add(name, callback, ...rest); };
  dom.window.removeEventListener = (name, callback, ...rest) => { for (const item of events) if (item.name === name && item.callback === callback) item.removed = true; return remove(name, callback, ...rest); };
  const nativeTimeout = global.setTimeout, nativeClear = global.clearTimeout, nativeNow = Date.now, originalError = console.error;
  const timeout = (callback, delay, ...args) => { if (delay !== 18000) return nativeTimeout(callback, delay, ...args); const job = { callback, delay, cleared: false, synthetic: true }; timers.push(job); return job; };
  const clear = job => { if (job?.synthetic) job.cleared = true; else nativeClear(job); };
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: (...args) => { forbidden.push(args); throw Error('No network'); }, setTimeout: timeout, clearTimeout: clear })) { descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); }
  Date.now = () => now; console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args); };
  const Hook = createLoader({ '../lib/revier-google-maps': { getRevierGoogleMapsConfig() { options.onConfig?.(); return options.configured === false ? null : { apiKey: KEY }; }, loadRevierGoogleMaps(key) { assert.equal(key, KEY); loads.push(key); if (options.loadError) throw options.loadError; return sdk.promise; } } })('hooks/useRevierPlaceSearch.js').default;
  let values = { accountKey: ACCOUNT, scopeKey: 'synthetic', country: 'CH', routePath: ROUTE, disabled: false, isCurrent: () => true, onChoose: value => { choices.push(value); }, ...options.initial };
  const root = local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  function Probe() { api = Hook(values); return React.createElement('output', null, api.status + '|' + api.query + '|' + api.error); }
  function Owner() { React.useLayoutEffect(() => { const action = before; before = null; action?.(); }); return React.createElement(Probe); }
  async function act(action) { await React.act(async () => { action?.(); await new Promise(done => setImmediate(done)); }); }
  async function render(next = {}, early) { values = { ...values, ...next }; before = early; await act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Owner)))); }
  async function unmount() { if (!disposed) { disposed = true; await act(() => root.unmount()); } }
  const h = { dom, sdk, library, maps, GeocoderDouble, loads, constructors, geocodes, imports, choices, events, timers, act, render, unmount, options, setNow(value) { now = value; }, get now() { return now; }, get api() { return api; }, type: value => act(() => api.setQuery(value)), submit: () => act(() => api.search()), resolve: (items = [result()], job = geocodes.at(-1)) => act(() => job.resolve({ results: items })), reject: (error, job = geocodes.at(-1)) => act(() => job.reject(error)) };
  t.after(async () => { try { await unmount(); assert.equal(forbidden.length, 0); assert.ok(timers.every(item => item.cleared)); assert.ok(events.every(item => item.removed)); assert.equal(errors.filter(value => /not wrapped in act|unmounted component|Cannot update a component/i.test(value)).length, 0); assert.equal(dom.window.document.querySelectorAll('script,img,iframe').length, 0); } finally { Date.now = nativeNow; console.error = originalError; dom.window.close(); for (const [name, descriptor] of descriptors) if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } });
  if (options.ready !== false) sdk.resolve(maps);
  await render(); return h;
}

test('Mount, StrictMode, rerenders, typing and cancellation never start the SDK or geocoder', async t => {
  const h = await fixture(t); assert.equal(h.api.status, 'idle'); await h.render(); await h.type('Bern'); assert.equal(h.api.query, 'Bern'); assert.equal(h.loads.length, 0); await h.act(() => h.api.cancel()); assert.equal(h.api.query, ''); assert.equal(h.loads.length, 0); assert.equal(h.geocodes.length, 0);
});

test('One explicit submit sends only normalized input/bias, then an explicit current result choice centres once', async t => {
  const h = await fixture(t); await h.type('  Berlin  '); await h.submit(); assert.equal(h.loads.length, 1); assert.equal(h.geocodes.length, 1); assert.deepEqual(h.geocodes[0].request, pure.createRevierPlaceRequest('Berlin', 'CH')); assert.equal(h.api.status, 'searching'); assert.equal(h.choices.length, 0);
  await h.resolve([result({ formatted_address: 'Berlin, Deutschland', address_components: [{ types: ['country'], short_name: 'DE' }], geometry: { location: point(13.4, 52.5) } })]);
  assert.equal(h.api.status, 'ready'); assert.equal(h.choices.length, 0); const choose = h.api.choose, id = h.api.results[0].id;
  await h.act(() => { assert.equal(choose(id), true); assert.equal(choose(id), false); }); assert.equal(h.choices.length, 1); assert.deepEqual(h.choices[0].point, [13.4, 52.5]); assert.equal(h.api.results.length, 0);
});

test('Invalid query/country and unavailable configuration remain local without loading a provider', async t => {
  const h = await fixture(t); await h.type('<Bern>'); await h.submit(); assert.equal(h.api.status, 'error'); assert.equal(h.loads.length, 0); await h.type('Bern'); await h.render({ country: 'US' }); await h.type('Bern'); await h.submit(); assert.equal(h.loads.length, 0);
  await h.render({ country: 'CH' }); await h.type('Bern'); h.options.configured = false; await h.submit(); assert.match(h.api.error, /noch nicht eingerichtet/); assert.equal(h.loads.length, 0);
});

test('Duplicate pending submissions and retained finished submit handlers cannot start another paid request', async t => {
  const h = await fixture(t); await h.type('Bern'); const search = h.api.search;
  await h.act(() => { assert.equal(search(), true); assert.equal(search(), false); }); await h.submit(); assert.equal(h.geocodes.length, 1);
  await h.resolve(); await h.act(() => assert.equal(search(), false)); assert.equal(h.geocodes.length, 1);
});

test('Editing a pending query supersedes it before the shared SDK resolves and geocodes only the new text', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit(); await h.type('Wien'); await h.submit(); assert.equal(h.loads.length, 2); assert.equal(h.geocodes.length, 0); await h.act(() => h.sdk.resolve(h.maps)); assert.equal(h.constructors.length, 1); assert.equal(h.geocodes[0].request.address, 'Wien'); await h.resolve(); assert.equal(h.api.query, 'Wien');
});

test('An older geocode completion cannot replace successor results or revive an edited result list', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const old = h.geocodes[0]; await h.type('Wien'); await h.submit(); await h.resolve([result({ formatted_address: 'Wien, Österreich', address_components: [{ types: ['country'], short_name: 'AT' }] })]); const choose = h.api.choose;
  await h.resolve([result({ formatted_address: 'Old Bern' })], old); assert.equal(h.api.results[0].label, 'Wien, Österreich'); await h.type('Berlin'); assert.equal(h.api.results.length, 0); await h.act(() => assert.equal(choose('place-0'), false)); assert.equal(h.choices.length, 0);
});

test('Old choose and cancel handlers cannot affect a replacement list even when local ordinals are reused', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.resolve(); const choose = h.api.choose, cancel = h.api.cancel; await h.type('Wien'); await h.submit(); await h.resolve([result({ formatted_address: 'Wien' })]);
  await h.act(() => { assert.equal(choose('place-0'), false); assert.equal(cancel(), false); }); assert.equal(h.api.results[0].label, 'Wien'); await h.act(() => h.api.choose('place-0')); assert.equal(h.choices[0].label, 'Wien');
});

test('Resubmitting the unchanged query creates a new result ticket and rejects the old same-id choice', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.resolve(); const oldChoose = h.api.choose; await h.submit(); await h.resolve();
  await h.act(() => assert.equal(oldChoose('place-0'), false)); assert.equal(h.choices.length, 0); await h.act(() => assert.equal(h.api.choose('place-0'), true)); assert.equal(h.choices.length, 1);
});

test('An obsolete timer and cancel cannot clear a newer in-flight geocode', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const timer = h.timers[0], cancel = h.api.cancel; await h.type('Wien'); await h.submit();
  await h.act(() => { timer.callback(); assert.equal(cancel(), false); }); assert.equal(h.api.status, 'searching'); await h.resolve(); assert.equal(h.api.status, 'ready'); assert.equal(h.api.query, 'Wien');
});

test('Explicit cancellation prevents a pending SDK from constructing a Geocoder and permits a fresh retry', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit(); await h.act(() => h.api.cancel()); await h.act(() => h.sdk.resolve(h.maps)); assert.equal(h.geocodes.length, 0); await h.type('Wien'); await h.submit(); assert.equal(h.geocodes.length, 1); await h.resolve();
});

for (const [name, next] of [['account', { accountKey: OTHER }], ['scope', { scopeKey: 'successor' }], ['country bias', { country: 'DE' }]]) test(`A ${name} replacement blocks retained actions before passive cleanup`, async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const oldJob = h.geocodes[0], search = h.api.search, setQuery = h.api.setQuery;
  await h.render(next, () => { assert.equal(search(), false); assert.equal(setQuery('Old input'), false); oldJob.resolve({ results: [result()] }); }); assert.equal(h.api.results.length, 0); assert.equal(h.api.query, ''); await h.type('Berlin'); await h.submit(); assert.equal(h.geocodes.length, 2); await h.resolve(); assert.equal(h.api.status, 'ready');
});

test('Full raw query/hash drift blocks callbacks and handlers before React routing catches up', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const search = h.api.search, cancel = h.api.cancel; const route = ROUTE + '&context=other#place'; h.dom.window.history.replaceState(null, '', route);
  await h.act(() => { assert.equal(search(), false); assert.equal(cancel(), false); h.geocodes[0].resolve({ results: [result()] }); }); assert.equal(h.choices.length, 0); await h.render({ routePath: route }); assert.equal(h.api.results.length, 0); assert.equal(h.api.query, '');
});

test('Disabled state and parent invalidation hide results and block old provider/choice actions synchronously', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const old = h.geocodes[0], search = h.api.search;
  await h.render({ disabled: true }, () => { assert.equal(search(), false); old.resolve({ results: [result()] }); }); assert.equal(h.api.status, 'idle'); assert.equal(h.api.results.length, 0); await h.render({ disabled: false }); await h.type('Wien'); await h.submit(); await h.resolve(); const choose = h.api.choose;
  await h.render({ isCurrent: () => false }, () => assert.equal(choose('place-0'), false)); assert.equal(h.api.results.length, 0); assert.equal(h.choices.length, 0);
});

test('Closing another Canvas panel clears its pending geocode even when the parent is simultaneously no longer current', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const old = h.geocodes[0];
  await h.render({ disabled: true, isCurrent: () => false }); await h.render({ disabled: false, isCurrent: () => true });
  assert.equal(h.api.query, ''); assert.equal(h.api.status, 'idle'); await h.type('Wien'); await h.submit(); assert.equal(h.geocodes.length, 2);
  await h.resolve([result({ formatted_address: 'Obsolete Bern' })], old); assert.equal(h.api.status, 'searching'); assert.equal(h.api.results.length, 0);
  await h.resolve([result({ formatted_address: 'Current Wien' })]); assert.equal(h.api.results[0].label, 'Current Wien');
});

test('A closed parent-owned search never revives ready results or an old result choice when reopened', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.resolve(); const choose = h.api.choose;
  await h.render({ disabled: true, isCurrent: () => false }); await h.render({ disabled: false, isCurrent: () => true });
  assert.equal(h.api.query, ''); assert.equal(h.api.results.length, 0); await h.act(() => assert.equal(choose('place-0'), false)); assert.equal(h.choices.length, 0);
});

test('Closing a no-longer-current parent search before SDK completion cannot start old geocoding after reopening', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit();
  await h.render({ disabled: true, isCurrent: () => false }); await h.render({ disabled: false, isCurrent: () => true }); await h.act(() => h.sdk.resolve(h.maps));
  assert.equal(h.constructors.length, 0); assert.equal(h.api.status, 'idle'); await h.type('Wien'); await h.submit(); assert.equal(h.geocodes.length, 1); assert.equal(h.geocodes[0].request.address, 'Wien'); await h.resolve();
});

test('Logout/deletion stay latched for the same account and old listeners cannot close a successor owner', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const old = h.geocodes[0], logout = h.events.find(item => item.name === 'jagdlatein-logout').callback;
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout'))); assert.equal(h.api.status, 'blocked'); await h.render({ scopeKey: 'same-account' }); assert.equal(h.api.status, 'blocked'); await h.resolve([result()], old); assert.equal(h.api.results.length, 0);
  await h.render({ accountKey: OTHER }); await h.type('Wien'); await h.submit(); await h.act(logout); await h.resolve(); assert.equal(h.api.status, 'ready'); await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-account-deleted'))); assert.equal(h.api.status, 'blocked');
});

test('Actual unmount before SDK completion prevents constructors and all retained actions', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit(); const api = h.api; await h.unmount(); await h.act(() => { assert.equal(api.search(), false); assert.equal(api.setQuery('Wien'), false); assert.equal(api.cancel(), false); assert.equal(api.choose('place-0'), false); h.sdk.resolve(h.maps); }); assert.equal(h.constructors.length, 0);
});

test('Actual unmount during geocoding ignores late resolution without UI or callback updates', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.unmount(); await h.resolve(); assert.equal(h.choices.length, 0);
});

test('Timeout closes a stalled request; late SDK or geocoder work cannot restart it', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit(); h.setNow(h.now + 18000); await h.act(() => h.timers[0].callback()); assert.match(h.api.error, /zu lange/); await h.act(() => h.sdk.resolve(h.maps)); assert.equal(h.geocodes.length, 0);
  await h.type('Wien'); await h.submit(); const job = h.geocodes[0]; h.setNow(h.now + 18000); await h.resolve([result()], job); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /zu lange/); assert.equal(h.api.results.length, 0);
});

test('An elapsed deadline is enforced before the timeout task or a pending SDK continuation can run', async t => {
  const h = await fixture(t, { ready: false }); await h.type('Bern'); await h.submit(); h.setNow(h.now + 18001); await h.act(() => h.sdk.resolve(h.maps)); assert.equal(h.constructors.length, 0); assert.match(h.api.error, /zu lange/);
});

test('Empty results and safe denied/quota errors never expose provider diagnostics', async t => {
  const h = await fixture(t);
  for (const code of ['ZERO_RESULTS', 'REQUEST_DENIED', 'OVER_QUERY_LIMIT', 'UNKNOWN_ERROR']) { await h.type('Bern'); await h.submit(); await h.reject({ code, message: 'PRIVATE_PROVIDER_DETAIL' }); assert.doesNotMatch(h.api.error, /PRIVATE/); assert.equal(h.api.status, code === 'ZERO_RESULTS' ? 'empty' : 'error'); }
  await h.type('Bern'); await h.submit(); await h.resolve([]); assert.equal(h.api.status, 'empty'); await h.type('Bern'); await h.submit(); await h.act(() => h.geocodes.at(-1).resolve({ results: null })); assert.equal(h.api.status, 'error');
});

test('Lazy official geocoding-library completion is fenced after owner replacement', async t => {
  const h = await fixture(t, { lazy: true }); await h.type('Bern'); await h.submit(); assert.deepEqual(h.imports, ['geocoding']); await h.render({ accountKey: OTHER }); await h.act(() => h.library.resolve({ Geocoder: h.GeocoderDouble })); assert.equal(h.constructors.length, 0); assert.equal(h.geocodes.length, 0);
});

test('Current lazy Geocoder library is used once after explicit submit without a Places service', async t => {
  const h = await fixture(t, { lazy: true }); await h.type('Bern'); await h.submit(); await h.act(() => h.library.resolve({ Geocoder: h.GeocoderDouble })); assert.equal(h.geocodes.length, 1); await h.resolve(); assert.equal(h.api.status, 'ready'); assert.deepEqual(h.imports, ['geocoding']);
});

test('A reentrant Maps constructor getter cannot start a constructor after native URL invalidation', async t => {
  const h = await fixture(t); Object.defineProperty(h.maps, 'Geocoder', { get() { h.dom.window.history.replaceState(null, '', ROUTE + '#changed'); return h.GeocoderDouble; } }); await h.type('Bern'); await h.submit(); assert.equal(h.constructors.length, 0); assert.equal(h.geocodes.length, 0);
});

test('A reentrant geocode method getter cannot send input after the parent invalidates', async t => {
  let valid = true, sent = 0; const h = await fixture(t, { initial: { isCurrent: () => valid } }); h.maps.Geocoder = class { get geocode() { valid = false; return () => { sent++; return Promise.resolve({ results: [result()] }); }; } }; await h.type('Bern'); await h.submit(); assert.equal(sent, 0); assert.equal(h.choices.length, 0);
});

test('Reentrant provider result getters never publish into a replaced raw route', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); const location = { lng() { h.dom.window.history.replaceState(null, '', ROUTE + '#changed'); return 8; }, lat() { return 47; } }; await h.resolve([result({ geometry: { location } })]); await h.render({ routePath: ROUTE + '#changed' }); assert.equal(h.api.results.length, 0); assert.equal(h.choices.length, 0);
});

test('A changed current callback receives an explicit choice, while synchronous SDK failure remains safe', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.resolve(); const chosen = []; await h.render({ onChoose: value => chosen.push(value) }); await h.act(() => h.api.choose('place-0')); assert.equal(chosen.length, 1); assert.equal(h.choices.length, 0);
  h.options.loadError = Error('PRIVATE_PROVIDER_DETAIL'); await h.type('Wien'); await h.submit(); assert.equal(h.api.status, 'error'); assert.doesNotMatch(h.api.error, /PRIVATE/);
});

test('Malformed accounts, parent refusal and expected-route mismatch never load Maps even on submit', async t => {
  const h = await fixture(t, { initial: { accountKey: '' } }); await h.act(() => { assert.equal(h.api.setQuery('Bern'), false); assert.equal(h.api.search(), false); });
  await h.render({ accountKey: ACCOUNT, isCurrent: () => false }); await h.act(() => assert.equal(h.api.search(), false)); await h.render({ isCurrent: () => true, routePath: ROUTE + '#different' }); await h.act(() => assert.equal(h.api.search(), false)); assert.equal(h.loads.length, 0);
});

test('Throwing provider status getters and Geocoder methods produce generic errors only', async t => {
  const h = await fixture(t); await h.type('Bern'); await h.submit(); await h.reject({ get code() { throw Error('PRIVATE_STATUS'); } }); assert.equal(h.api.status, 'error'); assert.doesNotMatch(h.api.error, /PRIVATE/);
  h.maps.Geocoder = class { geocode() { throw Error('PRIVATE_GEOCODE'); } }; await h.type('Wien'); await h.submit(); assert.equal(h.api.status, 'error'); assert.doesNotMatch(h.api.error, /PRIVATE/);
});

test('Configuration-side reentrant invalidation is blocked before even the Maps loader', async t => {
  let valid = true; const h = await fixture(t, { initial: { isCurrent: () => valid }, onConfig() { valid = false; } }); await h.type('Bern'); await h.submit(); assert.equal(h.loads.length, 0); assert.equal(h.geocodes.length, 0);
});

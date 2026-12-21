// Actual ReactDOM/StrictMode and synthetic browser geolocation callbacks only.
// No device location, maps SDK, network, storage, account or save endpoint.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const fs = require('node:fs'), vm = require('node:vm');
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER_ACCOUNT = '22222222-2222-4222-8222-222222222222';
const NOW = Date.parse('2026-11-29T19:00:00.000Z');
const sample = (changes = {}) => ({ coords: { longitude: 8.123456, latitude: 47.123456, accuracy: 7.5 }, timestamp: NOW, ...changes });
const nativeMapScript = fs.readFileSync('mobile/ios/App/App/SceneDelegate.swift', 'utf8').match(/let mapLocationSource = """\r?\n([\s\S]*?)\r?\n\s*"""/)?.[1];
function futureIOS(h, origin = 'https://jagdlatein.de') {
  h.dom.reconfigure({ url: origin + '/mein-revier?ansicht=karte' });
  h.dom.window.jagdlateinPhotoCapture = true;
  assert.ok(nativeMapScript);
  vm.runInNewContext(nativeMapScript.replace('\\(originsJSON)', JSON.stringify([origin])), { window: h.dom.window });
}
function futureAndroid(h) {
  h.dom.reconfigure({ url: 'https://jagdlatein.de/mein-revier?ansicht=karte' });
  h.dom.window.Capacitor = { getPlatform: () => 'android', isNativePlatform: () => true };
  Object.defineProperty(h.dom.window.navigator, 'userAgent', { configurable: true, value: 'Synthetic Android wv JagdlateinMapLocationV1' });
}

test('Server rendering stays idle without a browser or any location access', () => {
  const useLocation = createLoader()('hooks/useRevierMapLocation.js').default;
  function Probe() { const state = useLocation({ accountKey: ACCOUNT }); return React.createElement('output', null, state.status); }
  assert.equal(local('react-dom/server').renderToStaticMarkup(React.createElement(Probe)), '<output>idle</output>');
});

async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier?ansicht=karte' });
  const descriptors = new Map(), positions = [], native = [], timers = [], forbidden = [], events = [], errors = [];
  let now = NOW, watch = 0, permissionQueries = 0;
  const geolocation = { getCurrentPosition(success, error, options) { assert.equal(this, geolocation); native.push({ success, error, options }); }, watchPosition() { watch++; throw Error('No tracking'); }, clearWatch() { watch++; throw Error('No watch exists'); } };
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, value: geolocation });
  Object.defineProperty(dom.window.navigator, 'permissions', { configurable: true, value: { query() { permissionQueries++; throw Error('No preliminary permission query'); } } });
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { get() { forbidden.push(name); throw Error('No persistence'); } });
  const add = dom.window.addEventListener.bind(dom.window), remove = dom.window.removeEventListener.bind(dom.window);
  dom.window.addEventListener = (name, callback, options) => { if (/jagdlatein-(logout|account-deleted)/.test(name)) events.push({ name, callback, removed: false }); return add(name, callback, options); };
  dom.window.removeEventListener = (name, callback, options) => { for (const item of events) if (item.name === name && item.callback === callback) item.removed = true; return remove(name, callback, options); };
  const nativeSetTimeout = global.setTimeout, nativeClearTimeout = global.clearTimeout, nativeNow = Date.now;
  global.setTimeout = (callback, delay, ...args) => { if (delay !== 12000 && delay !== 72000) return nativeSetTimeout(callback, delay, ...args); const timer = { callback, delay, cleared: false, syntheticLocationTimer: true }; timers.push(timer); return timer; };
  global.clearTimeout = timer => { if (timer?.syntheticLocationTimer) timer.cleared = true; else nativeClearTimeout(timer); };
  Date.now = () => now;
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: (...args) => { forbidden.push(args); throw Error('No network'); } })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const useLocation = createLoader()('hooks/useRevierMapLocation.js').default, container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  const originalError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args); };
  let values = { accountKey: ACCOUNT, scopeKey: {}, routePath: '/mein-revier?ansicht=karte', disabled: false, isCurrent: () => true, onPosition: position => positions.push(position), ...initial }, api, before, closed = false;
  function Probe() { api = useLocation(values); return React.createElement('div', null, React.createElement('button', { onClick: api.request }, 'Standort'), React.createElement('button', { onClick: api.cancel }, 'Abbrechen'), React.createElement('output', null, `${api.status}|${api.error}`)); }
  function Owner() { React.useLayoutEffect(() => { const action = before; before = null; action?.(); }); return React.createElement(Probe); }
  async function act(action) { await React.act(async () => { action?.(); await new Promise(done => setImmediate(done)); }); }
  async function render(next = {}, beforeCleanup) { values = { ...values, ...next }; before = beforeCleanup; await act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Owner)))); }
  async function unmount() { if (!closed) { closed = true; await act(() => root.unmount()); } }
  t.after(async () => { try { await unmount(); assert.equal(forbidden.length, 0); assert.equal(watch, 0); assert.equal(permissionQueries, 0); assert.ok(timers.every(item => item.cleared)); assert.ok(events.every(item => item.removed)); assert.equal(errors.filter(value => /not wrapped in act|unmounted component|Cannot update a component/i.test(value)).length, 0); } finally { console.error = originalError; Date.now = nativeNow; global.setTimeout = nativeSetTimeout; global.clearTimeout = nativeClearTimeout; dom.window.close(); for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } } });
  await render();
  return { dom, native, positions, timers, events, geolocation, container, render, act, unmount, setNow: value => { now = value; }, get api() { return api; }, click: () => act(() => container.querySelector('button').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))) };
}

test('Mount, StrictMode and ordinary renders remain entirely idle until the real button is clicked', async t => {
  const h = await fixture(t); assert.equal(h.api.status, 'idle'); assert.equal(h.native.length, 0); assert.equal(h.timers.length, 0);
  await h.render(); assert.equal(h.native.length, 0); await h.click();
  assert.equal(h.native.length, 1); assert.equal(h.api.status, 'locating'); assert.deepEqual(h.native[0].options, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }); assert.equal(h.timers.length, 1);
});

test('A current position emits exact XY, native accuracy and native measurement time once without saving', async t => {
  const h = await fixture(t); await h.click(); const callback = h.native[0];
  const position = sample({ coords: { longitude: 8.123456, latitude: 47.123456, accuracy: 7.5, altitude: 999, heading: 270, speed: 5 }, private: 'not transferred' });
  await h.act(() => callback.success(position));
  assert.deepEqual(h.positions, [{ point: [8.123456, 47.123456], accuracy: 7.5, measuredAt: '2026-11-29T19:00:00.000Z' }]); assert.equal(h.api.status, 'ready'); assert.equal(h.api.error, ''); assert.equal(h.timers[0].cleared, true);
  await h.act(() => { callback.success(sample()); callback.error({ code: 1, message: 'private detail' }); }); assert.equal(h.positions.length, 1); assert.equal(h.api.status, 'ready');
});

test('Duplicate clicks and retained request handlers cannot restart a finished request', async t => {
  const h = await fixture(t), request = h.api.request;
  await h.act(() => { assert.equal(request(), true); assert.equal(request(), false); }); assert.equal(h.native.length, 1);
  await h.act(() => h.native[0].success(sample())); await h.act(() => assert.equal(request(), false)); assert.equal(h.native.length, 1);
  await h.click(); assert.equal(h.native.length, 2);
});

test('Denied, unavailable and timeout errors are distinct and never expose native diagnostic text', async t => {
  const h = await fixture(t);
  for (const [code, expected] of [[1, /Standortzugriff wurde abgelehnt/], [2, /gerade nicht verfügbar/], [3, /zu lange gedauert/], [999, /gerade nicht verfügbar/]]) {
    await h.click(); await h.act(() => h.native.at(-1).error({ code, message: 'private native diagnostic' }));
    assert.equal(h.api.status, 'error'); assert.match(h.api.error, expected); assert.doesNotMatch(h.container.textContent, /private native/); assert.equal(h.positions.length, 0);
  }
});

test('The independent wall-clock timer fails a stalled browser request and makes late callbacks inert', async t => {
  const h = await fixture(t); await h.click(); const old = h.native[0];
  h.setNow(NOW + 12000); await h.act(() => h.timers[0].callback()); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /zu lange gedauert/);
  await h.act(() => { old.success(sample({ timestamp: NOW + 12000 })); old.error({ code: 1 }); }); assert.equal(h.positions.length, 0); assert.match(h.api.error, /zu lange gedauert/);
});

test('A success queued at the deadline is rejected even before the timeout task runs', async t => {
  const h = await fixture(t); await h.click(); h.setNow(NOW + 12000);
  await h.act(() => h.native[0].success(sample({ timestamp: NOW + 12000 }))); assert.equal(h.positions.length, 0); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /zu lange gedauert/);
});

test('Cancel only invalidates its own ticket and an old cancel cannot affect a replacement request', async t => {
  const h = await fixture(t), idleCancel = h.api.cancel; await h.click(); const cancel = h.api.cancel, old = h.native[0];
  await h.act(() => assert.equal(idleCancel(), false)); assert.equal(h.api.status, 'locating');
  await h.act(() => assert.equal(cancel(), true)); assert.equal(h.api.status, 'idle'); await h.click(); assert.equal(h.native.length, 2);
  await h.act(() => { assert.equal(cancel(), false); old.success(sample()); old.error({ code: 3 }); }); assert.equal(h.api.status, 'locating'); assert.equal(h.positions.length, 0);
  await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Scope and account replacement block retained actions before passive cleanup and every former callback', async t => {
  const h = await fixture(t); await h.click(); const old = h.native[0], oldRequest = h.api.request, oldCancel = h.api.cancel;
  await h.render({ scopeKey: {} }, () => { old.success(sample()); old.error({ code: 1 }); assert.equal(oldRequest(), false); assert.equal(oldCancel(), false); });
  assert.equal(h.native.length, 1); assert.equal(h.positions.length, 0); assert.equal(h.api.status, 'idle'); assert.equal(h.timers[0].cleared, true);
  await h.click(); const second = h.native[1];
  await h.render({ accountKey: OTHER_ACCOUNT }, () => second.success(sample())); assert.equal(h.positions.length, 0); assert.equal(h.api.status, 'idle');
  await h.click(); await h.act(() => h.native[2].success(sample())); assert.equal(h.positions.length, 1);
});

test('Full native query and hash changes block old callbacks before the owner rerenders', async t => {
  const h = await fixture(t); await h.click(); const old = h.native[0], request = h.api.request, cancel = h.api.cancel;
  h.dom.window.history.pushState(null, '', '/mein-revier?ansicht=karte&revier=other#position');
  await h.act(() => { old.success(sample()); old.error({ code: 1 }); assert.equal(request(), false); assert.equal(cancel(), false); }); assert.equal(h.positions.length, 0);
  await h.render({ routePath: '/mein-revier?ansicht=karte&revier=other#position' }); assert.equal(h.api.status, 'idle'); await h.click(); assert.equal(h.native.length, 2);
});

test('An explicit expected-route mismatch, malformed account and parent invalidation never request location', async t => {
  const h = await fixture(t, { routePath: '/mein-revier?ansicht=liste' }); await h.click(); assert.equal(h.native.length, 0);
  for (const accountKey of [null, '', '__proto__', ['CH']]) { await h.render({ accountKey, routePath: '/mein-revier?ansicht=karte' }); await h.click(); assert.equal(h.native.length, 0); }
  let current = true; await h.render({ accountKey: ACCOUNT, isCurrent: () => current }); await h.click(); const old = h.native[0]; current = false;
  await h.act(() => { old.success(sample()); old.error({ code: 1 }); }); assert.equal(h.positions.length, 0);
  await h.render({ isCurrent: () => false }); await h.click(); assert.equal(h.native.length, 1);
});

test('Disabled start is idle; disabling a pending request invalidates it before effects and permits a later explicit retry', async t => {
  const h = await fixture(t, { disabled: true }); await h.click(); assert.equal(h.native.length, 0);
  await h.render({ disabled: false }); await h.click(); const old = h.native[0], cancel = h.api.cancel;
  await h.render({ disabled: true }, () => { old.success(sample()); old.error({ code: 1 }); assert.equal(cancel(), false); }); assert.equal(h.positions.length, 0); assert.equal(h.api.status, 'idle'); assert.equal(h.timers[0].cleared, true);
  await h.render({ disabled: false }); await h.click(); await h.act(() => { old.success(sample()); assert.equal(cancel(), false); }); assert.equal(h.api.status, 'locating');
  await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Unmount removes listeners and timer and blocks retained requests, cancels and native callbacks', async t => {
  const h = await fixture(t); await h.click(); const { request, cancel } = h.api, old = h.native[0]; await h.unmount();
  await h.act(() => { assert.equal(request(), false); assert.equal(cancel(), false); old.success(sample()); old.error({ code: 1 }); h.timers[0].callback(); });
  assert.equal(h.positions.length, 0); assert.equal(h.native.length, 1); assert.equal(h.container.textContent, '');
});

test('Logout stays blocked for the same account; an obsolete logout listener cannot invalidate a new account', async t => {
  const h = await fixture(t); await h.click(); const old = h.native[0], listener = h.events.findLast(item => item.name === 'jagdlatein-logout').callback;
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout'))); assert.equal(h.api.status, 'blocked'); await h.act(() => old.success(sample())); assert.equal(h.positions.length, 0);
  await h.render({ scopeKey: {} }); await h.click(); assert.equal(h.native.length, 1); assert.equal(h.api.status, 'blocked');
  await h.render({ accountKey: OTHER_ACCOUNT }, listener); assert.equal(h.api.status, 'idle'); await h.click(); await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Account deletion invalidates a pending operation exactly as logout does', async t => {
  const h = await fixture(t); await h.click(); await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-account-deleted')));
  await h.act(() => h.native[0].success(sample())); assert.equal(h.api.status, 'blocked'); assert.equal(h.positions.length, 0);
});

test('Malformed coordinates, accuracy and timestamps fail without a substitute position', async t => {
  const h = await fixture(t);
  const invalid = [null, {}, sample({ coords: null }), sample({ coords: { longitude: '8', latitude: 47, accuracy: 1 } }), sample({ coords: { longitude: 181, latitude: 47, accuracy: 1 } }), sample({ coords: { longitude: 8, latitude: 85.052, accuracy: 1 } }), sample({ coords: { longitude: NaN, latitude: 47, accuracy: 1 } }), sample({ coords: { longitude: 8, latitude: 47, accuracy: -1 } }), sample({ coords: { longitude: 8, latitude: 47, accuracy: Infinity } }), sample({ coords: { longitude: 8, latitude: 47, accuracy: 1000001 } }), sample({ timestamp: NOW - 30001 }), sample({ timestamp: NOW + 5001 }), sample({ timestamp: '2026-11-29T19:00:00Z' }), sample({ timestamp: NaN })];
  for (const value of invalid) { await h.click(); await h.act(() => h.native.at(-1).success(value)); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /nicht zuverlässig/); assert.equal(h.positions.length, 0); }
});

test('Supported coordinate edges and cached/future-skew timestamp limits retain exact values', async t => {
  const h = await fixture(t);
  for (const [longitude, latitude, accuracy, timestamp] of [[180, 85.0511287798066, 0, NOW - 30000], [-180, -85.0511287798066, 1000000, NOW + 5000]]) {
    await h.click(); await h.act(() => h.native.at(-1).success({ coords: { longitude, latitude, accuracy }, timestamp }));
    assert.deepEqual(h.positions.at(-1), { point: [longitude, latitude], accuracy, measuredAt: new Date(timestamp).toISOString() });
  }
});

test('Browser absence, insecure context and a synchronous native error are explicit and retryable', async t => {
  const h = await fixture(t); Object.defineProperty(h.dom.window.navigator, 'geolocation', { configurable: true, value: undefined }); await h.click(); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /Dieser Browser/);
  Object.defineProperty(h.dom.window.navigator, 'geolocation', { configurable: true, value: h.geolocation }); Object.defineProperty(h.dom.window, 'isSecureContext', { configurable: true, value: false }); await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /sichere Verbindung/);
  Object.defineProperty(h.dom.window, 'isSecureContext', { configurable: true, value: true }); const original = h.geolocation.getCurrentPosition; h.geolocation.getCurrentPosition = () => { throw Error('private native failure'); }; await h.click(); assert.match(h.api.error, /gerade nicht verfügbar/); assert.doesNotMatch(h.api.error, /private native/);
  h.geolocation.getCurrentPosition = original; await h.click(); assert.equal(h.native.length, 1);
});

test('A new current onPosition callback receives the result instead of a retained earlier callback', async t => {
  const h = await fixture(t), next = []; await h.click(); await h.render({ onPosition: value => next.push(value) }); await h.act(() => h.native[0].success(sample()));
  assert.equal(h.positions.length, 0); assert.equal(next.length, 1);
});

test('Reentrant invalidation while reading native coordinates cannot deliver a position', async t => {
  let current = true; const h = await fixture(t, { isCurrent: () => current }); await h.click();
  const coords = { get longitude() { current = false; return 8.12; }, latitude: 47.12, accuracy: 5 };
  await h.act(() => h.native[0].success({ coords, timestamp: NOW })); assert.equal(h.positions.length, 0);
  current = true; await h.act(() => h.native[0].success(sample())); assert.equal(h.positions.length, 0, 'An observed stale callback permanently ends its ticket');
  await h.render(); assert.equal(h.api.status, 'idle'); await h.click(); await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Existing iOS and Android native bridges never enter browser geolocation and explain the web fallback', async t => {
  const h = await fixture(t);
  for (const platform of ['ios', 'android']) {
    h.dom.window.Capacitor = { getPlatform: () => platform, isNativePlatform: () => true };
    await h.click(); assert.equal(h.native.length, 0); assert.equal(h.api.status, 'error'); assert.match(h.api.error, /Diese App-Version/); assert.match(h.api.error, /Standort im Webbrowser/); assert.match(h.api.error, /Ort auf der Karte/); assert.equal(h.positions.length, 0);
  }
});

test('Only the future immutable custom-iOS capability permits one explicit standard request and handles denied or approximate positions', async t => {
  const h = await fixture(t); futureIOS(h); await h.render(); assert.equal(h.native.length, 0);
  await h.click(); assert.equal(h.native.length, 1); assert.equal(h.api.status, 'locating');
  await h.act(() => h.native[0].error({ code: 1, message: 'private OS details' }));
  assert.equal(h.api.status, 'error'); assert.match(h.api.error, /Standortzugriff wurde abgelehnt/); assert.equal(h.positions.length, 0);
  await h.click(); assert.equal(h.native.length, 2);
  await h.act(() => h.native[1].success(sample({ coords: { longitude: 8.12, latitude: 47.12, accuracy: 5000 } })));
  assert.deepEqual(h.positions, [{ point: [8.12, 47.12], accuracy: 5000, measuredAt: '2026-11-29T19:00:00.000Z' }]);
});

test('A plain mutable, accessor, false or inherited capability never unlocks a former native app', async t => {
  const h = await fixture(t); h.dom.reconfigure({ url: 'https://jagdlatein.de/mein-revier?ansicht=karte' }); h.dom.window.jagdlateinPhotoCapture = true;
  for (const descriptor of [{ value: true, writable: true, configurable: true }, { value: false, configurable: true }, { get() { throw Error('private marker getter'); }, configurable: true }]) {
    Object.defineProperty(h.dom.window, 'jagdlateinMapLocationV1', descriptor); await h.click();
    assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); delete h.dom.window.jagdlateinMapLocationV1;
  }
  const prototype = Object.getPrototypeOf(h.dom.window); Object.defineProperty(prototype, 'jagdlateinMapLocationV1', { configurable: true, value: true });
  try { await h.click(); assert.equal(h.native.length, 0); } finally { delete prototype.jagdlateinMapLocationV1; }
});

test('Even a valid future capability rejects foreign origins, embedded contexts and contradictory native bridges', async t => {
  const h = await fixture(t); futureIOS(h);
  h.dom.reconfigure({ url: 'https://evil.test/mein-revier?ansicht=karte' }); await h.click(); assert.equal(h.native.length, 0);
  h.dom.reconfigure({ url: 'https://jagdlatein.de/mein-revier?ansicht=karte', windowTop: {} }); await h.click(); assert.equal(h.native.length, 0);
  h.dom.reconfigure({ windowTop: h.dom.window });
  h.dom.window.Capacitor = { getPlatform: () => 'android', isNativePlatform: () => true }; await h.click(); assert.equal(h.native.length, 0);
  delete h.dom.window.Capacitor; delete h.dom.window.jagdlateinPhotoCapture; await h.click(); assert.equal(h.native.length, 0);
});

test('The future capability retains exact raw-route, logout and unmount fences for late native callbacks', async t => {
  const h = await fixture(t); futureIOS(h); await h.click(); const old = h.native[0];
  h.dom.window.history.replaceState({}, '', '/mein-revier?ansicht=karte#changed');
  await h.act(() => old.success(sample())); assert.equal(h.positions.length, 0);
  h.dom.window.history.replaceState({}, '', '/mein-revier?ansicht=karte'); await h.render({ scopeKey: {} }); await h.click(); const next = h.native.at(-1);
  await h.act(() => { h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')); next.success(sample()); }); assert.equal(h.positions.length, 0);
  await h.render({ accountKey: OTHER_ACCOUNT }); await h.click(); const last = h.native.at(-1); await h.unmount();
  await h.act(() => { last.success(sample()); last.error({ code: 1 }); }); assert.equal(h.positions.length, 0);
});

test('The separately prepared Android UA and matching native bridge allow only the explicit standard one-shot request', async t => {
  const h = await fixture(t); futureAndroid(h); await h.render(); assert.equal(h.native.length, 0);
  await h.click(); assert.equal(h.native.length, 1);
  await h.act(() => h.native[0].success(sample({ coords: { longitude: 8.12, latitude: 47.12, accuracy: 3500 } })));
  assert.deepEqual(h.positions, [{ point: [8.12, 47.12], accuracy: 3500, measuredAt: '2026-11-29T19:00:00.000Z' }]);
});

test('The Android marker rejects partial tokens, ambiguous bridges, foreign frames/origins and every iOS marker', async t => {
  const h = await fixture(t); futureAndroid(h);
  for (const bridge of [undefined, {}, { getPlatform: () => 'ios', isNativePlatform: () => true }, { getPlatform: () => 'android', isNativePlatform: () => false }, { getPlatform: () => 'android' }, { getPlatform() { throw Error('private bridge'); }, isNativePlatform: () => true }]) {
    h.dom.window.Capacitor = bridge; await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/);
  }
  futureAndroid(h);
  for (const ua of ['Synthetic Android wv xJagdlateinMapLocationV1', 'Synthetic Android wv JagdlateinMapLocationV10', 'Synthetic Android wv JagdlateinMapLocationV1-extra']) {
    Object.defineProperty(h.dom.window.navigator, 'userAgent', { configurable: true, value: ua }); await h.click(); assert.equal(h.native.length, 0);
  }
  futureAndroid(h); h.dom.reconfigure({ url: 'https://jagdlatein-sandbox.vercel.app/mein-revier?ansicht=karte' }); await h.click(); assert.equal(h.native.length, 0);
  futureAndroid(h); h.dom.reconfigure({ windowTop: {} }); await h.click(); assert.equal(h.native.length, 0);
  h.dom.reconfigure({ windowTop: h.dom.window }); h.dom.window.jagdlateinMapLocationV1 = undefined; await h.click(); assert.equal(h.native.length, 0);
});

test('The prepared Android branch preserves denial and immediate account/logout/unmount response fences', async t => {
  const h = await fixture(t); futureAndroid(h); await h.click();
  await h.act(() => h.native[0].error({ code: 1 })); assert.match(h.api.error, /Standortzugriff wurde abgelehnt/);
  await h.click(); const old = h.native[1]; await h.render({ accountKey: OTHER_ACCOUNT }, () => old.success(sample())); assert.equal(h.positions.length, 0);
  await h.click(); const current = h.native[2]; await h.act(() => { h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')); current.success(sample()); }); assert.equal(h.positions.length, 0);
  await h.unmount(); await h.act(() => { old.success(sample()); current.error({ code: 2 }); }); assert.equal(h.positions.length, 0);
});

for (const [platform, prepare] of [['Android', futureAndroid], ['iOS', futureIOS]]) {
  test(platform + ' missing an OS location API keeps the app-specific fallback', async t => {
    const h = await fixture(t); prepare(h);
    Object.defineProperty(h.dom.window.navigator, 'geolocation', {configurable:true, value:undefined});
    await h.click();
    assert.equal(h.api.unsupportedApp,true); assert.match(h.api.error,/Standort im Webbrowser/);
    assert.equal(h.native.length,0); assert.equal(h.positions.length,0);
  });

  test(platform + ' accepts a fresh fix after the system prompt without extending GPS acquisition or allowing tracking', async t => {
    const h = await fixture(t); prepare(h); await h.click();
    assert.equal(h.native.length, 1);
    assert.deepEqual(h.native[0].options, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    assert.equal(h.timers[0].delay, 72000);
    h.setNow(NOW + 16000);
    await h.act(() => h.native[0].success(sample({ timestamp: NOW + 15900 })));
    assert.equal(h.api.status, 'ready'); assert.equal(h.positions.length, 1);
    assert.equal(h.timers[0].cleared, true);
    await h.act(() => h.timers[0].callback());
    assert.equal(h.api.status, 'ready');
  });

  test(platform + ' distinguishes a slow refusal from a timeout and rejects a fix predating the dialog by too long', async t => {
    const h = await fixture(t); prepare(h); await h.click();
    h.setNow(NOW + 25000); await h.act(() => h.native[0].error({ code: 1 }));
    assert.match(h.api.error, /Standortzugriff wurde abgelehnt/);
    assert.match(h.api.error, platform === 'Android' ? /Berechtigungen/ : /Ortungsdienste/);
    await h.click(); h.setNow(NOW + 70000);
    await h.act(() => h.native[1].success(sample({ timestamp: NOW + 25000 })));
    assert.match(h.api.error, /nicht zuverlässig/); assert.equal(h.positions.length, 0);
  });

  test(platform + ' still rejects late, cancelled and timed-out results during the permission window', async t => {
    const h = await fixture(t); prepare(h); await h.click();
    h.setNow(NOW + 18000); await h.act(() => h.api.cancel());
    await h.act(() => h.native[0].success(sample({ timestamp: NOW + 18000 })));
    assert.equal(h.positions.length, 0); assert.equal(h.api.status, 'idle');
    await h.click(); h.setNow(NOW + 90000);
    await h.act(() => h.native[1].success(sample({ timestamp: NOW + 90000 })));
    assert.match(h.api.error, /zu lange gedauert/); assert.equal(h.positions.length, 0);
    await h.click(); await h.act(() => h.timers.at(-1).callback());
    await h.act(() => h.native[2].success(sample({ timestamp: NOW + 90000 })));
    assert.match(h.api.error, /zu lange gedauert/); assert.equal(h.positions.length, 0);
  });
}

test('An unknown, contradictory or throwing Capacitor bridge fails closed without native location', async t => {
  const h = await fixture(t);
  for (const bridge of [false, 0, '', {}, { getPlatform: () => 'unknown' }, { getPlatform() { throw Error('private bridge failure'); }, isNativePlatform: () => true }, { getPlatform: () => 'web', isNativePlatform: () => true }, { getPlatform: () => 'web', isNativePlatform() { throw Error('private bridge failure'); } }]) {
    h.dom.window.Capacitor = bridge; await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); assert.doesNotMatch(h.api.error, /private bridge/);
  }
  Object.defineProperty(h.dom.window, 'Capacitor', { configurable: true, get() { throw Error('private bridge getter'); } }); await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/);
});

test('A confirmed web Capacitor shim and a normal browser retain explicit standard geolocation', async t => {
  const h = await fixture(t); h.dom.window.Capacitor = { getPlatform: () => 'web', isNativePlatform: () => false };
  assert.equal(h.native.length, 0); await h.click(); assert.equal(h.native.length, 1); await h.act(() => h.native[0].success(sample())); assert.equal(h.positions.length, 1);
  delete h.dom.window.Capacitor; await h.click(); assert.equal(h.native.length, 2); await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 2);
});

test('The actual custom iOS push globals, WebKit handler and photo marker block before any geolocation access', async t => {
  const h = await fixture(t); let bridgeCalls = 0;
  h.dom.window.jagdlateinNativePush = Object.freeze({ status() { bridgeCalls++; }, enable() { bridgeCalls++; }, disable() { bridgeCalls++; } });
  await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); delete h.dom.window.jagdlateinNativePush;
  h.dom.window.webkit = { messageHandlers: { jagdlateinNativePush: { postMessage() { bridgeCalls++; } } } };
  await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); delete h.dom.window.webkit;
  h.dom.window.jagdlateinPhotoCapture = true; await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); assert.equal(bridgeCalls, 0);
});

test('Unknown or broken custom native sentinels fail closed instead of falling through to iOS geolocation', async t => {
  const h = await fixture(t);
  Object.defineProperty(h.dom.window, 'jagdlateinNativePush', { configurable: true, get() { throw Error('private custom bridge failure'); } });
  await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); delete h.dom.window.jagdlateinNativePush;
  Object.defineProperty(h.dom.window, 'webkit', { configurable: true, get() { throw Error('private webkit failure'); } });
  await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/); assert.doesNotMatch(h.api.error, /private/);
});

test('Native iOS WebView, Android wv and first-party UA fallbacks block even without Capacitor', async t => {
  const h = await fixture(t);
  for (const userAgent of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'Mozilla/5.0 (Linux; Android 15; Test wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36', 'JagdlateinApp/1.0']) {
    Object.defineProperty(h.dom.window.navigator, 'userAgent', { configurable: true, value: userAgent }); await h.click(); assert.equal(h.native.length, 0); assert.match(h.api.error, /Diese App-Version/);
  }
});

test('Normal iPhone Safari, Android Chrome and installed iPhone web app retain standard explicit location', async t => {
  const h = await fixture(t);
  for (const [userAgent, standalone] of [['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', false], ['Mozilla/5.0 (Linux; Android 15; Test) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36', false], ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', true]]) {
    Object.defineProperty(h.dom.window.navigator, 'userAgent', { configurable: true, value: userAgent }); Object.defineProperty(h.dom.window.navigator, 'standalone', { configurable: true, value: standalone });
    const count = h.native.length; await h.click(); assert.equal(h.native.length, count + 1); await h.act(() => h.native.at(-1).success(sample())); assert.equal(h.api.status, 'ready');
  }
});

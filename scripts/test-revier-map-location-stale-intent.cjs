// Actual Canvas and actual location hook in local ReactDOM/StrictMode only.
// Camera, native callbacks, timers and read-only catalogue responses are doubles.
// No Maps SDK, provider, real GPS, storage, account, database or save is used.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const ROUTE = '/mein-revier?ansicht=karte', LOCATE = 'Mein Standort anzeigen';
const propsOf = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const sample = () => ({ coords: { longitude: 8.004321, latitude: 47.004567, accuracy: 8 }, timestamp: Date.now() - 1000 });
const close = (actual, expected) => actual.every((value, index) => Math.abs(value - expected[index]) < 1e-8);

async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + ROUTE, pretendToBeVisual: true });
  const saved = new Map(), native = [], timers = [], google = [], positions = [], forbidden = [], errors = [], observers = [];
  let api, probe = null, disposed = false, inLayoutProbe = false;
  const assign = (key, value) => { saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  const nativeSet = global.setTimeout, nativeClear = global.clearTimeout;
  global.setTimeout = (callback, ms, ...args) => {
    if (ms !== 12000) return nativeSet(callback, ms, ...args);
    const timer = { callback, cleared: false }; timers.push(timer); return timer;
  };
  global.clearTimeout = timer => { if (timers.includes(timer)) timer.cleared = true; else nativeClear(timer); };
  dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 390, bottom: 640, width: 390, height: 640 });
  // The map checks the existing weather preference on mount. Only allow that
  // Boolean read for these two synthetic owners. GPS must never use storage.
  const weatherKeys = new Set([ACCOUNT, OTHER].map(id => 'jagdlatein:revier-weather-auto:v1:' + id));
  let opens = 0, reads = 0;
  function denyStorage() { forbidden.push('storage'); throw Error('Unexpected storage access'); }
  const store = new Proxy({
    getItem(key) {
      if (!weatherKeys.has(key)) return denyStorage();
      reads++;
      return '0';
    },
  }, {
    get(target, key) { return key === 'getItem' ? target.getItem : denyStorage(); },
    set: denyStorage, defineProperty: denyStorage, deleteProperty: denyStorage,
  });
  Object.defineProperty(dom.window, 'localStorage', { configurable:true, get() { opens++; return store; } });
  Object.defineProperty(dom.window, 'sessionStorage', { configurable:true, get:denyStorage });
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(success, error, options) { native.push({ success, error, options }); },
    watchPosition() { forbidden.push('watchPosition'); throw Error('No tracking'); },
  } });
  Object.defineProperty(dom.window.navigator, 'permissions', { configurable: true, value: { query() { forbidden.push('permission query'); throw Error('Explicit request only'); } } });
  class Observer { constructor() { this.disconnected = false; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } }
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement,
    SVGElement: dom.window.SVGElement, ResizeObserver: Observer, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url, options = {}) => {
      assert.ok(typeof url === 'string' && url.startsWith('/api/revier/boundaries?')); assert.ok(!options.method || options.method === 'GET');
      return Promise.resolve(Response.json({ message: 'Synthetic unavailable catalogue' }, { status: 503 }));
    },
  })) assign(key, value);
  const originalError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args); };
  const ActualLocation = createLoader()('hooks/useRevierMapLocation.js').default;
  function LocationProbe(properties) {
    const result = ActualLocation({ ...properties, onPosition: value => { positions.push(value); return properties.onPosition?.(value); } });
    // Observe the camera's hook, while recording any location callback from either owner.
    if (!properties.fresh) api = result;
    return result;
  }
  const maps = createLoader()('lib/revier-google-maps.js');
  const Component = createLoader({
    '../lib/revier-google-maps': { ...maps, getRevierGoogleMapsConfig: () => ({ apiKey: 'AIza' + 'S'.repeat(35) }) },
    '../hooks/useRevierMapLocation': { __esModule: true, default: LocationProbe },
    './RevierGoogleMap': properties => { google.push(properties); return React.createElement('div', { 'data-isolated-camera': '' }); },
  })('components/RevierMapCanvas.js').default;
  let properties = {
    territory: { id: 'synthetic', name: 'Synthetische Fläche', country: 'CH', region: 'ZH', boundary: { type: 'Polygon', coordinates: [[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]] }, facilities: [], observations: [] },
    accountKey: ACCOUNT, scopeKey: ROUTE, routePath: ROUTE, autoOpenConfiguredMap: true, isCurrent: () => true, ...initial,
  };
  const container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  function Wrapper() {
    React.useLayoutEffect(() => { const callback = probe; probe = null; if (callback) { inLayoutProbe = true; try { callback(); } finally { inLayoutProbe = false; } } });
    return React.createElement(Component, properties);
  }
  const element = () => React.createElement(React.StrictMode, null, React.createElement(Wrapper));
  async function act(callback) { await React.act(async () => { callback(); await new Promise(done => setImmediate(done)); }); }
  async function commit(action, beforePassive, next = {}) {
    properties = { ...properties, ...next }; probe = beforePassive;
    await act(() => { action?.(); root.render(element()); });
  }
  function button(label) { const found = [...container.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(found.length, 1, label); return found[0]; }
  const click = label => act(() => propsOf(button(label)).onClick());
  async function unmount() { if (!disposed) await act(() => { root.unmount(); disposed = true; }); }
  const unmountNow = () => { if (!disposed) { root.unmount(); disposed = true; } };
  t.after(async () => {
    try { await unmount(); assert.equal(forbidden.length, 0); assert.ok(timers.every(timer => timer.cleared)); assert.ok(observers.every(observer => observer.disconnected));
      assert.ok(reads > 0); assert.equal(opens, reads, 'No storage access outside the weather preference check');
      assert.equal(errors.filter(message => /not wrapped in act|unmounted component|Cannot update a component/i.test(message)).length, 0);
      assert.equal(dom.window.document.querySelectorAll('script[src],iframe,img').length, 0);
    } finally { console.error = originalError; global.setTimeout = nativeSet; global.clearTimeout = nativeClear; dom.window.close();
      for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    }
  });
  await commit();
  return { container, native, timers, google, positions, button, click, act, commit, unmount, unmountNow, window: dom.window,
    get api() { return api; }, get properties() { return properties; }, get inLayoutProbe() { return inLayoutProbe; } };
}

for (const completion of ['success', 'error', 'timer']) test(`A stale GPS ${completion} after the new camera commit clears only its locating state before passive cancellation`, async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], timer = h.timers[0], camera = h.google.at(-1);
  let observedCommittedWindow = false;
  await h.commit(() => camera.onViewChange({ center: [8.02,47.02], zoom: 14 }), () => {
    assert.equal(h.inLayoutProbe, true); assert.equal(h.api.status, 'locating'); assert.equal(h.button(LOCATE).disabled, true);
    assert.ok(close(h.google.at(-1).view.center, [8.02,47.02])); observedCommittedWindow = true;
    if (completion === 'success') old.success(sample()); else if (completion === 'error') old.error({ code: 1, message: 'Private native diagnostic' }); else timer.callback();
  });
  assert.equal(observedCommittedWindow, true); assert.equal(h.api.status, 'idle'); assert.equal(h.api.error, ''); assert.equal(h.button(LOCATE).disabled, false);
  assert.equal(h.positions.length, 0); assert.ok(close(h.google.at(-1).view.center, [8.02,47.02])); assert.equal(timer.cleared, true);
  // No unrelated render is used to release the button; the next user click works.
  await h.click(LOCATE); assert.equal(h.native.length, 2); assert.equal(h.api.status, 'locating');
  assert.deepEqual(h.native[1].options, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  const fresh = sample(); await h.act(() => h.native[1].success(fresh)); assert.equal(h.positions.length, 1);
  assert.ok(close(h.google.at(-1).view.center, [fresh.coords.longitude,fresh.coords.latitude]));
});

test('An obsolete cancel, native callback or timer cannot cancel a successor job of the same mounted owner', async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], oldCancel = h.api.cancel, oldTimer = h.timers[0], camera = h.google.at(-1);
  await h.commit(() => camera.onViewChange({ center: [8.02,47.02], zoom: 14 }), () => old.success(sample()));
  await h.click(LOCATE); const fresh = h.native[1];
  await h.act(() => { assert.equal(oldCancel(), false); old.error({ code: 1 }); old.success(sample()); oldTimer.callback(); });
  assert.equal(h.api.status, 'locating'); assert.equal(h.api.error, ''); assert.equal(h.timers[1].cleared, false); assert.equal(h.positions.length, 0);
  await h.act(() => fresh.success(sample())); assert.equal(h.positions.length, 1); assert.equal(h.api.status, 'ready');
});

test('A throwing native position getter after a reentrant newer camera intent clears its own pending status without publishing an error or point', async t => {
  const h = await fixture(t);
  for (const field of ['coords','timestamp']) {
    await h.click(LOCATE); const old = h.native.at(-1), camera = h.google.at(-1); let reads = 0;
    const center = field === 'coords' ? [8.03,47.03] : [8.04,47.04];
    const value = field === 'coords' ? { get coords() { reads++; camera.onViewChange({ center, zoom: 14 }); throw Error('Private native value'); }, timestamp: Date.now() }
      : { coords: sample().coords, get timestamp() { reads++; camera.onViewChange({ center, zoom: 14 }); throw Error('Private native value'); } };
    await h.act(() => old.success(value)); assert.equal(reads, 1); assert.equal(h.api.status, 'idle'); assert.equal(h.api.error, ''); assert.equal(h.button(LOCATE).disabled, false);
    assert.equal(h.positions.length, 0); assert.ok(close(h.google.at(-1).view.center, center)); assert.doesNotMatch(h.container.textContent, /Private native value/);
  }
});

test('Logout during a native getter keeps the new blocked state and the same account cannot revive it', async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], retained = h.api, timer = h.timers[0];
  await h.act(() => old.success({ get coords() { h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')); throw Error('Native getter after logout'); }, timestamp: Date.now() }));
  assert.equal(h.api.status, 'blocked'); assert.equal(h.container.textContent, '');
  await h.act(() => { old.success(sample()); old.error({ code: 1 }); timer.callback(); assert.equal(retained.request(), false); assert.equal(retained.cancel(), false); });
  await h.commit(); assert.equal(h.api.status, 'blocked'); assert.equal(h.native.length, 1); assert.equal(h.positions.length, 0);
});

for (const replacement of ['account','profile']) test(`A stale callback in the layout window cannot clear or publish into a replacement ${replacement} owner`, async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], retained = h.api, timer = h.timers[0];
  const next = replacement === 'account' ? { accountKey: OTHER } : { territory: { ...h.properties.territory, country: 'AT', region: 'T' } };
  await h.commit(null, () => { old.success(sample()); old.error({ code: 1 }); timer.callback(); assert.equal(retained.request(), false); assert.equal(retained.cancel(), false); }, next);
  assert.equal(h.api.status, 'idle'); assert.equal(h.positions.length, 0); await h.click(LOCATE); assert.equal(h.native.length, 2);
  await h.act(() => { old.success(sample()); old.error({ code: 3 }); timer.callback(); }); assert.equal(h.api.status, 'locating');
  await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Raw route drift cannot trigger stale cleanup into the old page, and a new route owner remains independently usable', async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], retained = h.api, timer = h.timers[0], raw = ROUTE + '&context=other#position';
  await h.act(() => { h.window.history.pushState(null, '', raw); old.success(sample()); old.error({ code: 1 }); timer.callback(); });
  assert.equal(h.positions.length, 0); assert.equal(h.native.length, 1); assert.equal(h.api, retained, 'A raw URL mismatch must not enqueue old-page cleanup state');
  await h.commit(null, () => { old.success(sample()); timer.callback(); }, { routePath: raw, scopeKey: raw });
  assert.equal(h.api.status, 'idle'); await h.click(LOCATE); assert.equal(h.native.length, 2);
  await h.act(() => h.native[1].success(sample())); assert.equal(h.positions.length, 1);
});

test('Actual unmount from a native getter leaves all retained native, cancel and timer continuations inert', async t => {
  const h = await fixture(t); await h.click(LOCATE); const old = h.native[0], retained = h.api, timer = h.timers[0];
  await h.act(() => old.success({ get coords() { h.unmountNow(); throw Error('Getter after unmount'); }, timestamp: Date.now() }));
  await h.act(() => { old.success(sample()); old.error({ code: 1 }); timer.callback(); assert.equal(retained.request(), false); assert.equal(retained.cancel(), false); });
  assert.equal(h.container.textContent, ''); assert.equal(h.positions.length, 0); assert.equal(h.native.length, 1);
});

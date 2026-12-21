// Genuine ReactDOM/StrictMode lifetimes in isolated JSDOM. Synthetic accounts
// and deferred HTTP doubles only; no hooks are replaced and no provider runs.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const territory = (id = 'wald') => ({ id, name: id === 'wald' ? 'Privates Waldrevier' : 'Zweites Revier', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [] });
const settings = () => ({ version: 1, territories: [territory(), territory('zweites')], activeId: 'wald', channels: { email: false, push: false } });
const dto = (value = settings(), accountKey = A, revision = 3) => ({ settings: value, accountKey, revision, deliveryReady: false, delivery: { message: 'Versand nicht aktiviert.' } });
const wrap = component => ({ __esModule: true, default: component });

async function fixture(t, { query = {}, strict = true, commitMapEntrySynchronously = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://example.invalid/mein-revier', pretendToBeVisual: true });
  const descriptors = new Map(), calls = [], navigations = [], planning = [], weather = [], scrolls = [], timers = new Map();
  // These Main/navigation cases explicitly keep weather off. A separate suite
  // covers the real map's absent-preference automatic first load.
  const weatherPreferenceReads = [], weatherPreferenceViolations = [];
  const weatherPreferenceKey = /^jagdlatein:revier-weather-auto:v1:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const denyWeatherStorage = operation => { weatherPreferenceViolations.push(operation); throw Error('Only explicit off weather preference reads are allowed'); };
  const weatherStorage = new Proxy({ getItem(key) { if (typeof key !== 'string' || !weatherPreferenceKey.test(key)) return denyWeatherStorage('getItem'); weatherPreferenceReads.push({ key, value: '0' }); return '0'; } }, { get(target, key) { if (key === 'getItem') return target.getItem; return () => denyWeatherStorage(String(key)); }, set() { return denyWeatherStorage('set'); } });
  Object.defineProperty(dom.window, 'localStorage', { configurable: true, value: weatherStorage });
  const nativeTimeout = global.setTimeout, nativeClear = global.clearTimeout;
  let timerId = 0, root, disposed = false, closed = false, probe = 0, layoutAction;
  dom.window.scrollTo = point => scrolls.push(point);
  const router = { isReady: true, query, pathname: '/mein-revier', asPath: '',
    push(href, _as, options) { const task = deferred(); navigations.push({ href, options, ...task }); return task.promise; } };
  function route(value) {
    router.query = value; router.asPath = '/mein-revier' + (Object.keys(value).length ? '?' + new URLSearchParams(value) : '');
    dom.window.history.replaceState({}, '', router.asPath);
  }
  route(query);
  const fetcher = (url, options = {}) => {
    assert.equal(typeof url, 'string');
    assert.ok(url === '/api/account/revier' || url.startsWith('/api/revier/updates?'), `No unexpected HTTP/provider request: ${url}`);
    assert.equal(options.credentials, 'same-origin'); assert.equal(options.cache, 'no-store');
    const task = deferred(); calls.push({ url, options, ...task });
    // Intentionally ignore abort so a late response really reaches the product
    // guard; a mock cancellation alone must not make lifecycle tests pass.
    return task.promise;
  };
  const fakeTimeout = (callback, delay, ...args) => {
    if (![18000, 20000].includes(delay)) return nativeTimeout(callback, delay, ...args);
    const id = --timerId; timers.set(id, { callback, delay, args }); return id;
  };
  const fakeClear = id => { if (!timers.delete(id)) nativeClear(id); };
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: fetcher, setTimeout: fakeTimeout, clearTimeout: fakeClear })) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const Layout = ({ title, children }) => React.createElement('main', {}, React.createElement('h1', { tabIndex: -1, 'data-learning-page-start': true }, title), children);
  const Link = ({ href, children, shallow, scroll, prefetch, ...props }) => React.createElement('a', {
    ...props, href: typeof href === 'string' ? href : href.pathname + (Object.keys(href.query || {}).length ? '?' + new URLSearchParams(href.query) : ''),
  }, children);
  const Child = () => null;
  const overrides = {
    'next/router': { useRouter: () => router }, 'next/link': wrap(Link), './LearningToolLayout': wrap(Layout), './AppIcon': wrap(Child),
    './RevierWeather': wrap(props => { weather.push(props); return React.createElement('section', { 'data-weather-mount': props.territory.id }); }),
    './RevierTeam': wrap(Child), './RevierBoundaryPicker': wrap(Child),
    './RevierPlanning': wrap(props => { planning.push(props); return React.createElement('section', { 'data-plan-owner': props.territory.id }); }),
  };
  if (commitMapEntrySynchronously) {
    // Force the legitimate parent commit before the awaited child's
    // continuation. Both Main and Canvas remain their real components.
    const Canvas = createLoader()('components/RevierMapCanvas.js').default;
    overrides['./RevierMapCanvas'] = wrap(props => React.createElement(Canvas, { ...props, onCreateAt: position => {
      let task; local('react-dom').flushSync(() => { task = props.onCreateAt(position); }); return task;
    } }));
  }
  const load = createLoader(overrides);
  const Component = load('components/MeinRevier.js').default, core = load('lib/revier-core.js'), planApi = load('lib/revier-planning.js');
  function Probe({ value }) { React.useLayoutEffect(() => { layoutAction?.(); }, [value]); return null; }
  const tree = () => React.createElement(strict ? React.StrictMode : React.Fragment, {}, React.createElement(Component), React.createElement(Probe, { value: probe }));
  const container = dom.window.document.getElementById('root');
  root = local('react-dom/client').createRoot(container);
  async function unmount() { if (disposed) return; await React.act(async () => root.unmount()); disposed = true; }
  async function close() {
    if (closed) return; closed = true; await unmount(); timers.clear(); dom.window.close();
    for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
    assert.equal(weatherPreferenceViolations.length, 0); assert.ok(weatherPreferenceReads.every(item => weatherPreferenceKey.test(item.key) && item.value === '0'));
  }
  t.after(close);
  await React.act(async () => root.render(tree()));
  const matches = (selector, text) => [...container.querySelectorAll(selector)].filter(node => node.textContent.includes(text));
  return { container, dom, calls, navigations, planning, weather, scrolls, timers, weatherPreferenceReads, weatherPreferenceViolations, core, planApi, router, nativeProps, close, unmount,
    button(text) { const found = matches('button', text); assert.equal(found.length, 1, text); return found[0]; },
    async respond(call, data, status = 200) { assert.ok(call, 'Deferred request exists'); await React.act(async () => call.resolve(Response.json(data, { status }))); },
    async ready(value = settings(), accountKey = A, revision = 3) {
      const active = calls.filter(call => call.url === '/api/account/revier' && !call.options.method).at(-1);
      await this.respond(active, dto(value, accountKey, revision));
    },
    async sources(status = 200, accountKey = A) {
      const call = calls.filter(call => call.url.startsWith('/api/revier/updates?')).at(-1);
      await this.respond(call, status === 200 ? { accountKey, sources: [], checkedAt: '2026-11-28T12:00:00Z' } : { message: 'Deine Anmeldung hat sich geändert.' }, status);
    },
    async act(fn) { await React.act(async () => { fn(); }); },
    async route(value, beforePassiveCleanup, hash = '') {
      route(value);
      if (hash) { router.asPath += hash; dom.window.history.replaceState({}, '', router.asPath); }
      layoutAction = beforePassiveCleanup; probe++;
      await React.act(async () => root.render(tree())); layoutAction = null;
    },
  };
}

test('StrictMode aborts its first settings GET, starts a second and reaches ready with real effects', async t => {
  const h = await fixture(t);
  const gets = h.calls.filter(call => call.url === '/api/account/revier');
  assert.equal(gets.length, 2); assert.equal(gets[0].options.signal.aborted, true); assert.equal(gets[1].options.signal.aborted, false);
  await h.ready(); assert.match(h.container.textContent, /Privates Waldrevier/);
  assert.equal(h.calls.filter(call => call.url.startsWith('/api/revier/updates?')).length, 1);
  const stale = settings(); stale.territories[0].name = 'Fremder verspäteter Altstand';
  await h.respond(gets[0], dto(stale, B));
  assert.match(h.container.textContent, /Privates Waldrevier/); assert.doesNotMatch(h.container.textContent, /Fremder verspäteter Altstand/);
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
test('source identity conflict clears private territories and prevents further writes', async t => {
  const h = await fixture(t, { query: { ansicht: 'einrichten' } }); await h.ready();
  assert.match(h.container.textContent, /Privates Waldrevier/);
  const old = nativeProps(h.container.querySelector('input[type=checkbox]')).onChange;
  const request = h.calls.find(call => call.url.startsWith('/api/revier/updates?'));
  await React.act(async () => {
    request.resolve(Response.json({ message: 'Deine Anmeldung hat sich geändert.' }, { status: 409 }));
    for (let i = 0; i < 12; i++) await Promise.resolve();
    old({ target: { checked: true } });
  });
  assert.doesNotMatch(h.container.textContent, /Privates Waldrevier/); assert.match(h.container.textContent, /Anmelden/);
  assert.equal(h.container.querySelectorAll('input[type=checkbox]').length, 0);
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
test('immediate logout blocks a retained checkbox before React commits, with genuine DOM state', async t => {
  const h = await fixture(t, { query: { ansicht: 'einrichten' } }); await h.ready();
  const old = nativeProps(h.container.querySelector('input[type=checkbox]')).onChange;
  await h.act(() => { h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')); old({ target: { checked: true } }); });
  assert.doesNotMatch(h.container.textContent, /Privates Waldrevier|Ungespeicherter Entwurf/);
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
test('a save rejected for identity clears private refs before another retained action in the same task', async t => {
  const h = await fixture(t, { query: { ansicht: 'einrichten' } }); await h.ready(); await h.sources();
  const old = nativeProps(h.container.querySelector('input[type=checkbox]')).onChange;
  await h.act(() => old({ target: { checked: true } }));
  let task;
  await h.act(() => { task = nativeProps(h.button('Im Konto speichern')).onClick(); });
  const request = h.calls.find(call => call.options.method === 'PUT');
  await React.act(async () => {
    request.resolve(Response.json({ message: 'Bitte erneut anmelden.' }, { status: 401 }));
    // Let the real nested fetch/json/save promise continuations settle while
    // keeping React's enclosing task open, then invoke the retained action.
    for (let i = 0; i < 12; i++) await Promise.resolve();
    old({ target: { checked: false } });
    await task;
  });
  assert.doesNotMatch(h.container.textContent, /Privates Waldrevier|Ungespeicherter Entwurf/);
  assert.equal(h.calls.filter(call => call.options.method === 'PUT').length, 1);
});
test('new route origin invalidates old actions in layout phase before passive effect cleanup', async t => {
  const h = await fixture(t, { query: { ansicht: 'einrichten', revier: 'wald' } }); await h.ready(); await h.sources();
  const old = nativeProps(h.container.querySelector('input[type=checkbox]')).onChange;
  await h.route({ ansicht: 'einrichten', revier: 'zweites' }, () => old({ target: { checked: true } }));
  assert.match(h.container.textContent, /Zweites Revier/); assert.equal(h.container.querySelector('input[type=checkbox]').checked, false);
  assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
test('planning callback creates only a validated owner-bound draft then uses explicit revision-bound save', async t => {
  const h = await fixture(t, { query: { ansicht: 'planung', revier: 'wald' } }); await h.ready(); await h.sources();
  const child = h.planning.at(-1), plan = h.planApi.createRevierPlan('wald', '33333333-3333-4333-8333-333333333333');
  assert.equal(child.territory.id, 'wald'); assert.equal(child.accountKey, A);
  await h.act(() => child.onSavePlan({ ...plan, title: 'Kontrollgang', startsAt: '2026-12-01T09:00', endsAt: '2026-12-01T10:00' }));
  assert.match(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
  const button = h.button('Im Konto speichern'); let task;
  await h.act(() => { task = nativeProps(button).onClick(); });
  const request = h.calls.find(call => call.options.method === 'PUT'); assert.ok(request);
  assert.equal(request.options.headers['X-Jagdlatein-Revier-Account'], A); assert.equal(request.options.headers['X-Jagdlatein-Revier-Revision'], '3');
  const sent = JSON.parse(request.options.body); assert.ok(h.core.normalizeRevierSettings(sent));
  assert.equal(sent.territories[0].plans[0].territoryId, 'wald'); assert.equal(sent.territories[0].plans[0].title, 'Kontrollgang');
  assert.equal(sent.territories[1].plans, undefined);
  await h.respond(request, dto(sent, A, 4)); await task;
  assert.match(h.container.textContent, /im Konto gespeichert/); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
});
test('old planning callback cannot attach an old territory plan after switching territory', async t => {
  const h = await fixture(t, { query: { ansicht: 'planung', revier: 'wald' } }); await h.ready(); await h.sources();
  const child = h.planning.at(-1), plan = h.planApi.createRevierPlan('wald', '33333333-3333-4333-8333-333333333333');
  await h.route({ ansicht: 'planung', revier: 'zweites' }, () => child.onSavePlan(plan));
  assert.equal(h.planning.at(-1).territory.id, 'zweites'); assert.equal(h.planning.at(-1).savedPlans.length, 0);
  assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
test('root integration does not fetch weather, register push or contact external providers on mount', async t => {
  const h = await fixture(t, { query: { ansicht: 'uebersicht' } }); await h.ready(); await h.sources();
  assert.ok(h.weather.length > 0, 'Weather child is mounted for the selected territory');
  assert.ok(h.calls.every(call => call.url === '/api/account/revier' || call.url.startsWith('/api/revier/updates?')));
  assert.equal(h.calls.some(call => /weather|push|met\.no|google/.test(call.url)), false);
});
test('bare entry opens the map without tiles, location permission or an automatic weather request', async t => {
  const h = await fixture(t); await h.ready(); await h.sources();
  assert.ok(h.container.querySelector('[aria-label="Interaktive Revierkarte"]'));
  assert.equal(h.container.querySelectorAll('image[href]').length,0); assert.equal(h.weather.length,0);
  assert.ok(h.calls.every(call => call.url === '/api/account/revier' || call.url.startsWith('/api/revier/updates?')));
});
test('late source response after genuine unmount cannot render private content or restart requests', async t => {
  const h = await fixture(t); await h.ready();
  const call = h.calls.find(call => call.url.startsWith('/api/revier/updates?')), count = h.calls.length;
  await h.unmount(); assert.equal(call.options.signal.aborted, true);
  await h.respond(call, { accountKey: A, sources: [], checkedAt: '2026-11-28T12:00:00Z' });
  assert.equal(h.container.childNodes.length, 0); assert.equal(h.calls.length, count);
});

async function prepareMapPoint(h) {
  const dirtyBefore = /Ungespeicherter Entwurf/.test(h.container.textContent);
  const add = h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]'); assert.ok(add);
  await h.act(() => nativeProps(add).onClick()); assert.equal(h.navigations.length, 0, 'The plus button only starts placement');
  await h.act(() => nativeProps(h.button('Mittelpunkt wählen')).onClick());
  const panel = h.container.querySelector('[data-map-entry-panel]'); assert.ok(panel);
  assert.equal(h.navigations.length, 0, 'Choosing the map point opens the local form on the same map');
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
  assert.equal(/Ungespeicherter Entwurf/.test(h.container.textContent), dirtyBefore, 'Choosing a point does not change the existing saved/draft state');
  return { submit: nativeProps(panel.querySelector('form')).onSubmit,
    change: nativeProps(panel.querySelector('input[maxlength="80"]')).onChange,
    close: nativeProps(panel.querySelector('button[aria-label="Karteneintrag schliessen"]')).onClick };
}
function mapCoordinateInputs(h) {
  const input = label => { const node = [...h.container.querySelectorAll('label')].find(node => node.textContent.trim().startsWith(label)); assert.ok(node, label); return node.querySelector('input'); };
  return [input('Breitengrad'), input('Längengrad')];
}
test('Map placement opens the shared inline form without coordinate fields on the same exact URL, without saving', async t => {
  const h = await fixture(t, { query: { revier: 'wald', q: 'eigener-kontext' } }); await h.ready(); await h.sources();
  const original = h.dom.window.location.href; await prepareMapPoint(h);
  assert.equal(h.dom.window.location.href, original); assert.equal(h.router.query.q, 'eigener-kontext');
  assert.ok(h.container.querySelector('[aria-label="Interaktive Revierkarte"]'));
  assert.doesNotMatch(h.container.querySelector('[data-map-entry-panel]').textContent, /Breitengrad|Längengrad|Koordinaten/);
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
  await h.act(() => nativeProps(h.container.querySelector('button[aria-label="Karteneintrag schliessen"]')).onClick());
  assert.equal(h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]').disabled, false);
  assert.equal(h.container.querySelector('button[aria-label="Mein Standort anzeigen"]').disabled, false);
  const fresh = await prepareMapPoint(h); assert.ok(h.container.querySelector('[data-map-entry-panel]'));
  await h.act(() => fresh.submit({preventDefault() {}}));
  assert.ok(h.container.querySelector('button[aria-label="Hochsitz anzeigen"]'));
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});
for (const [title, view, hash] of [
  ['an unrelated committed view', { ansicht: 'uebersicht', revier: 'wald' }, ''],
  ['a changed map-query context', { ansicht: 'karte', revier: 'wald', q: 'anderer-kontext' }, ''],
  ['an unexpected map fragment', { ansicht: 'karte', revier: 'wald' }, '#anderer-kontext'],
]) test(`A map form superseded by ${title} rejects retained actions and never fills a later manually opened entry`, async t => {
  const h = await fixture(t, { query: { revier: 'wald' } }); await h.ready(); await h.sources();
  const retained = await prepareMapPoint(h);
  await h.route(view, () => { retained.change({ target: { value: 'Stale map draft' } }); retained.submit({ preventDefault() {} }); retained.close(); }, hash);
  assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false);
  await h.route({ ansicht: 'einrichtungen', revier: 'wald' });
  assert.deepEqual(mapCoordinateInputs(h).map(input => input.value), ['', '']);
  assert.doesNotMatch(h.container.textContent, /Stale map draft/); assert.equal(h.navigations.length, 0);
  assert.equal(h.calls.some(call => call.options.method === 'PUT'), false); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
});

test('an inline map Add keeps a consented background with a normalized boundary, then saves the marker only with the existing account revision button', async t => {
  const value = settings(); value.territories[0].boundary = { type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47.1],[8,47]]] };
  const h = await fixture(t, { query: { revier: 'wald' } }); await h.ready(value); await h.sources();
  const load = h.container.querySelector('button[aria-label="Kartenhintergrund laden"]'); assert.ok(load);
  await h.act(() => nativeProps(load).onClick());
  // JSDOM has no image-resource loading: these are actual renderer elements,
  // while the HTTP double still rejects any external/provider fetch.
  const images = [...h.container.querySelectorAll('image[href]')], imageUrls = images.map(node => node.getAttribute('href'));
  assert.ok(images.length > 0); assert.ok(imageUrls.every(url => url.startsWith('https://wmts.geo.admin.ch/')));
  const original = h.dom.window.location.href, retained = await prepareMapPoint(h);
  await h.act(() => retained.change({ target: { value: 'Eigene Kanzel' } }));
  await h.act(() => nativeProps(h.container.querySelector('[data-map-entry-panel] form')).onSubmit({ preventDefault() {} }));
  assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false);
  assert.ok(h.container.querySelector('button[aria-label="Eigene Kanzel anzeigen"]'));
  assert.equal(h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]').disabled, false);
  assert.equal(h.container.querySelector('button[aria-label="Mein Standort anzeigen"]').disabled, false);
  assert.deepEqual([...h.container.querySelectorAll('image[href]')].map(node => node.getAttribute('href')), imageUrls);
  assert.equal(h.container.querySelector('image[href]'), images[0], 'Draft normalization preserves the loaded map image owner');
  assert.equal(h.dom.window.location.href, original); assert.equal(h.navigations.length, 0);
  assert.match(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
  let task; await h.act(() => { task = nativeProps(h.button('Im Konto speichern')).onClick(); });
  const request = h.calls.find(call => call.options.method === 'PUT'); assert.ok(request);
  assert.equal(request.options.headers['X-Jagdlatein-Revier-Account'], A); assert.equal(request.options.headers['X-Jagdlatein-Revier-Revision'], '3');
  const sent = JSON.parse(request.options.body); assert.ok(h.core.normalizeRevierSettings(sent));
  assert.equal(sent.territories[0].facilities.length, 1); assert.equal(sent.territories[0].facilities[0].name, 'Eigene Kanzel');
  assert.equal(sent.territories[0].facilities[0].position.length, 2); assert.ok(sent.territories[0].facilities[0].position.every(Number.isFinite));
  assert.equal(sent.territories[1].facilities.length, 0);
  await h.respond(request, dto(sent, A, 4)); await task;
  assert.match(h.container.textContent, /im Konto gespeichert/); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
  assert.ok(h.container.querySelector('button[aria-label="Eigene Kanzel anzeigen"]')); assert.equal(h.dom.window.location.href, original);
  assert.equal(h.container.querySelector('image[href]'), images[0], 'Confirmed settings normalization also preserves the consented map');
});

for (const finish of ['close', 'add']) test(`a synchronous parent inline ${finish} commit cannot strand the real Canvas placement operation`, async t => {
  const h = await fixture(t, { query: { revier: 'wald' }, commitMapEntrySynchronously: true }); await h.ready(); await h.sources();
  const retained = await prepareMapPoint(h);
  assert.equal(h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]').disabled, true);
  if (finish === 'add') {
    await h.act(() => retained.change({ target: { value: 'First inline entry' } }));
    await h.act(() => nativeProps(h.container.querySelector('[data-map-entry-panel] form')).onSubmit({ preventDefault() {} }));
    assert.ok(h.container.querySelector('button[aria-label="First inline entry anzeigen"]'));
  } else await h.act(() => retained.close());
  assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false);
  assert.equal(h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]').disabled, false, 'Parent completion releases the Canvas pending operation');
  assert.equal(h.container.querySelector('button[aria-label="Mein Standort anzeigen"]').disabled, false);
  await prepareMapPoint(h); assert.ok(h.container.querySelector('[data-map-entry-panel]'));
  assert.equal(h.navigations.length, 0); assert.equal(h.calls.some(call => call.options.method === 'PUT'), false);
});

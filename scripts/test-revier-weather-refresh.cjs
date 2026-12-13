// Independent real ReactDOM/StrictMode automatic-weather regressions.
// Only isolated clocks, browser visibility, local preference storage and own-API
// response doubles. No provider, SDK, GPS, real account, database or messages.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { createRoot } = local('react-dom/client');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const PREFIX = 'jagdlatein:revier-weather-auto:v1:', ROUTE = '/mein-revier?revier=synthetic#karte';
const START = Date.parse('2026-12-05T10:00:00.000Z'), MINUTE = 60000, HOUR = 60 * MINUTE;
const propsOf = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
function territory(id = 'synthetic') { return { id, name: 'PRIVATE-REVIER', country: 'CH', region: 'BE', boundary: { type: 'Polygon', coordinates: [[[8.115,47.115],[8.125,47.115],[8.125,47.125],[8.115,47.125],[8.115,47.115]]] }, facilities: [], observations: [] }; }
function forecast(now = START, extra = {}) { return { point: { lat: 47.12, lon: 8.12 }, modelUpdatedAt: new Date(now - HOUR).toISOString(), fetchedAt: new Date(now).toISOString(), checkedAt: new Date(now).toISOString(), nextFetchAt: new Date(now + 3 * HOUR).toISOString(), deprecated: false, entries: [1,3,6].map((hour, index) => ({ time: new Date(now + hour * HOUR).toISOString(), temperature: [4,7,9][index], windSpeed: 5, windDirection: [0,90,180][index] })), ...extra }; }
async function fixture(t, initial = {}, options = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + ROUTE, pretendToBeVisual: true });
  const saved = new Map(), jobs = [], timers = [], stored = options.stored || new Map(), storageCalls = [], invalidated = [], errors = [], created = [], navigated = [];
  let props, value, early, root, mounted = false, cleaned = false, now = START, visibility = 'visible', online = true, guard = true, storageDenied = false, gpsCalls = 0; const values = [];
  const assign = (name, item) => { saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: item }); };
  for (const name of ['window','document','navigator','HTMLElement','SVGElement']) assign(name, dom.window[name]);
  assign('IS_REACT_ACT_ENVIRONMENT', true);
  const storage = { getItem(key) { storageCalls.push(['get', key]); if (storageDenied) throw Error('Synthetic unavailable storage'); return stored.get(key) ?? null; }, setItem(key, item) { storageCalls.push(['set', key, String(item)]); if (storageDenied) throw Error('Synthetic unavailable storage'); stored.set(key, String(item)); }, removeItem(key) { storageCalls.push(['remove', key]); if (storageDenied) throw Error('Synthetic unavailable storage'); stored.delete(key); } };
  Object.defineProperty(dom.window, 'localStorage', { configurable: true, value: storage }); assign('localStorage', storage);
  Object.defineProperty(dom.window, 'sessionStorage', { configurable: true, get() { throw Error('No session storage'); } });
  Object.defineProperty(dom.window.document, 'visibilityState', { configurable: true, get: () => visibility });
  Object.defineProperty(dom.window.document, 'hidden', { configurable: true, get: () => visibility !== 'visible' });
  Object.defineProperty(dom.window.navigator, 'onLine', { configurable: true, get: () => online });
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, value: { getCurrentPosition() { gpsCalls++; throw Error('No GPS'); }, watchPosition() { gpsCalls++; throw Error('No GPS'); } } });
  assign('ResizeObserver', class { observe() {} disconnect() {} });
  assign('setTimeout', (fn, ms) => { const item = { fn, ms, due: now + ms, cleared: false, fired: false }; timers.push(item); return item; });
  assign('clearTimeout', item => { if (item) item.cleared = true; });
  assign('fetch', (url, request) => { assert.equal(url, '/api/revier/weather', 'Only the isolated own weather route may be contacted'); const job = { url, request, ...deferred() }; jobs.push(job); return job.promise; });
  const originalNow = Date.now; Date.now = () => now;
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 390, height: this.tagName === 'FOOTER' ? 60 : 640, right: 390, bottom: this.tagName === 'FOOTER' ? 60 : 640 }; };
  const originalError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args); };
  const weatherHook = options.hook || createLoader()('hooks/useRevierWeather.js').default;
  const google = createLoader()('lib/revier-google-maps.js');
  const Canvas = options.canvas ? createLoader({ '../lib/revier-google-maps': { ...google, getRevierGoogleMapsConfig: () => null } })('components/RevierMapCanvas.js').default : null;
  const area = territory();
  props = { territory: area, accountKey: ACCOUNT, scopeKey: {}, routePath: ROUTE, allowAutomatic: true, isCurrent: () => guard, onSessionInvalid: message => invalidated.push(message), ...initial };
  function Probe({ index = 0, override = null }) { const result = weatherHook(override ? { ...props, ...override } : props); values[index] = result; if (index === 0) value = result; return React.createElement('div', { 'data-phase': result.phase, 'data-probe': index }, result.error); }
  function Wrapper() { React.useLayoutEffect(() => { const action = early; early = null; action?.(); }); return Canvas ? React.createElement(Canvas, { territories: [props.territory], onCreateAt: point => created.push(point), onInfo: () => navigated.push('info'), onBoundary: () => navigated.push('boundary'), ...props }) : React.createElement(React.Fragment, null, [null, ...(options.siblings || [])].map((override, index) => React.createElement(Probe, { key: index, index, override }))); }
  const container = dom.window.document.getElementById('root');
  const act = async action => React.act(async () => { await action?.(); await new Promise(done => setImmediate(done)); await new Promise(done => setImmediate(done)); });
  const render = async (next = {}, before) => { props = { ...props, ...next }; early = before; if (!mounted) { root = createRoot(container); mounted = true; } await act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Wrapper)))); };
  const unmount = async () => { if (mounted) { mounted = false; await act(() => root.unmount()); } };
  const event = async name => act(() => (name === 'visibilitychange' ? dom.window.document : dom.window).dispatchEvent(new dom.window.Event(name)));
  const respond = async (job, data = forecast(now), status = 200, headers = {}) => act(() => job.resolve(new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })));
  const automatic = async enabled => act(() => value.setAutomatic(enabled));
  const load = async () => { let pending; await act(() => { pending = value.load(); }); return { pending }; };
  const runDue = async (includeTimeout = false) => { const due = timers.filter(item => !item.cleared && !item.fired && item.due <= now && (includeTimeout || item.ms !== 18000)); assert.ok(due.length < 40, 'The scheduler must not create a tight timer loop'); for (const timer of due) await act(() => { timer.fired = true; timer.fn(); }); return due.length; };
  const button = label => { const items = [...container.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(items.length, 1, label); return items[0]; };
  const click = label => act(() => button(label).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })));
  const dispose = async () => { if (cleaned) return; cleaned = true; try { await unmount(); await act(() => jobs.forEach(job => job.resolve(Response.json({})))); assert.equal(gpsCalls, 0); assert.equal(errors.filter(line => /not wrapped in act|unmounted component|Cannot update a component/i.test(line)).length, 0); } finally { console.error = originalError; Date.now = originalNow; dom.window.close(); for (const [name, descriptor] of saved) descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]; } };
  t.after(dispose);
  await render();
  return { dom, container, jobs, timers, stored, storageCalls, invalidated, created, navigated, act, render, unmount, dispose, hook: weatherHook, event, respond, automatic, load, runDue, button, click, get value() { return value; }, valueAt(index) { return values[index]; }, automaticAt(index, enabled) { return act(() => values[index].setAutomatic(enabled)); }, get props() { return props; }, get now() { return now; }, setNow(next) { now = next; }, setVisible(next) { visibility = next ? 'visible' : 'hidden'; }, setOnline(next) { online = next; }, setGuard(next) { guard = next; }, denyStorage() { storageDenied = true; }, path(next) { dom.window.history.replaceState(null, '', next); } };
}

async function enableAndResolve(h, data = forecast(h.now)) { await h.automatic(true); assert.equal(h.jobs.length, 1); await h.respond(h.jobs[0], data); assert.equal(h.value.phase, 'ready'); assert.equal(h.value.automatic, true); }
async function burst(h) { await h.act(() => { for (const name of ['focus','pageshow','online']) h.dom.window.dispatchEvent(new h.dom.window.Event(name)); h.dom.window.document.dispatchEvent(new h.dom.window.Event('visibilitychange')); }); }
async function storageEvent(h, key, newValue) { const event = new h.dom.window.Event('storage'); Object.defineProperties(event, { key: { value: key }, newValue: { value: newValue }, storageArea: { value: h.dom.window.localStorage } }); await h.act(() => h.dom.window.dispatchEvent(event)); }

test('Legacy embeddings never read automatic preferences or autoload, and their explicit load remains one-off', async t => {
  const h = await fixture(t, { allowAutomatic: false }, { stored: new Map([[PREFIX + ACCOUNT, '1']]) });
  assert.equal(h.value.automatic, false); assert.equal(h.value.automaticAvailable, false); assert.equal(h.storageCalls.length, 0); await burst(h); assert.equal(h.jobs.length, 0);
  const pending = await h.load(); assert.equal(h.jobs.length, 1); await h.respond(h.jobs[0]); assert.equal(await pending.pending, true);
  h.setNow(START + 8 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1); assert.equal(h.storageCalls.length, 0);
});

test('Automatic-capable mount, all browser wakeups and an ordinary manual load do not create automatic consent', async t => {
  const h = await fixture(t); assert.equal(h.value.automaticAvailable, true); assert.equal(h.value.automatic, false); assert.equal(h.jobs.length, 0);
  await burst(h); assert.equal(h.jobs.length, 0); const pending = await h.load(); await h.respond(h.jobs[0]); assert.equal(await pending.pending, true); assert.equal(h.value.automatic, false);
  h.setNow(START + 8 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1); assert.equal(h.storageCalls.filter(call => call[0] !== 'get').length, 0);
});

test('Explicit automatic opt-in starts one request and persists only an account-scoped Boolean preference', async t => {
  const h = await fixture(t), before = JSON.stringify(h.props.territory); await enableAndResolve(h); await burst(h); assert.equal(h.jobs.length, 1);
  assert.deepEqual([...h.stored.keys()], [PREFIX + ACCOUNT]); assert.equal(h.stored.get(PREFIX + ACCOUNT), '1', 'Only the agreed Boolean preference is stored');
  for (const call of h.storageCalls) assert.equal(call[1], PREFIX + ACCOUNT);
  const job = h.jobs[0]; assert.deepEqual(JSON.parse(job.request.body), { lat: 47.12, lon: 8.12 }); assert.equal(job.request.headers['X-Jagdlatein-Revier-Account'], ACCOUNT);
  assert.equal(job.request.credentials, 'same-origin'); assert.equal(job.request.mode, 'same-origin'); assert.equal(job.request.redirect, 'error'); assert.equal(job.request.cache, 'no-store');
  assert.equal(JSON.stringify(h.props.territory), before); assert.doesNotMatch(JSON.stringify([...h.stored]), /PRIVATE|synthetic|47\.12|8\.12|coordinates|boundary/);
});

test('The device preference survives remount and new same-account territory while old pending work is aborted', async t => {
  const h = await fixture(t); await enableAndResolve(h); const stored = h.stored.get(PREFIX + ACCOUNT); assert.ok(stored);
  await h.unmount(); await h.render(); assert.equal(h.value.automatic, true); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]);
  const old = h.value.load; await h.render({ territory: territory('same-account-new-area') }, () => { void old(); });
  assert.equal(h.jobs.length, 3); assert.equal(h.value.automatic, true); assert.equal(h.value.data, null); await h.respond(h.jobs[2]); assert.equal(h.value.phase, 'ready'); assert.equal(h.stored.get(PREFIX + ACCOUNT), stored);
  await h.render({ territory: { ...h.props.territory, boundary: { type: 'Polygon', coordinates: [[[8.125,47.115],[8.135,47.115],[8.135,47.125],[8.125,47.125],[8.125,47.115]]] } } });
  assert.equal(h.jobs.length, 4); const displaced = h.jobs[3]; await h.render({ territory: territory('third') }); assert.equal(displaced.request.signal.aborted, true); assert.equal(h.jobs.length, 5);
  await h.respond(displaced, forecast(h.now, { entries: [{ time: new Date(h.now + HOUR).toISOString(), temperature: 66, windSpeed: 1 }] })); assert.equal(h.value.data, null); await h.respond(h.jobs[4]); assert.equal(h.value.data.entries[0].temperature, 4);
});

test('Account preferences are isolated and an old account setter cannot modify the successor preference before cleanup', async t => {
  const h = await fixture(t); await enableAndResolve(h); const oldSetter = h.value.setAutomatic, oldChange = h.value.changeAutomatic; let reads = 0; const staleEvent = {}; Object.defineProperty(staleEvent, 'currentTarget', { get() { reads++; throw Error('Stale event must not be read'); } });
  await h.render({ accountKey: OTHER }, () => { oldSetter(false); oldChange(staleEvent); }); assert.equal(reads, 0); assert.equal(h.value.automatic, false); assert.equal(h.jobs.length, 1); assert.equal(h.stored.has(PREFIX + OTHER), false);
  assert.equal(h.stored.get(PREFIX + ACCOUNT), '1'); await h.automatic(true); assert.equal(h.jobs.length, 2); assert.ok(h.stored.has(PREFIX + OTHER));
  await h.respond(h.jobs[1]); await h.act(() => oldSetter(false)); assert.equal(h.value.automatic, true); assert.equal(h.stored.get(PREFIX + OTHER), '1');
});

test('Before nextFetchAt all wakeups remain cache-only; the exact due time and an event burst admit only one automatic job', async t => {
  const h = await fixture(t); await enableAndResolve(h); h.setNow(START + 3 * HOUR - 1); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  h.setNow(START + 3 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 2); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 2);
  await h.respond(h.jobs[1]); assert.equal(h.value.phase, 'ready'); assert.equal(h.value.data.checkedAt, new Date(h.now).toISOString()); assert.equal(h.value.data.nextFetchAt, new Date(h.now + 3 * HOUR).toISOString());
});

for (const condition of ['hidden','offline','disabled','parent']) test(`Due automatic weather waits while ${condition} and resumes exactly once when current and usable`, async t => {
  const h = await fixture(t); await enableAndResolve(h);
  if (condition === 'hidden') h.setVisible(false); if (condition === 'offline') h.setOnline(false); if (condition === 'disabled') await h.render({ disabled: true }); if (condition === 'parent') h.setGuard(false);
  h.setNow(START + 3 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  if (condition === 'hidden') h.setVisible(true); if (condition === 'offline') h.setOnline(true); if (condition === 'disabled') await h.render({ disabled: false }); if (condition === 'parent') h.setGuard(true);
  await burst(h); assert.equal(h.jobs.length, 2); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]);
});

test('A real scheduled deadline refreshes the visible map hook without requiring a focus event', async t => {
  const h = await fixture(t); await enableAndResolve(h); h.setNow(START + 3 * HOUR); assert.ok(await h.runDue()); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); assert.equal(h.value.phase, 'ready');
});

test('An unchanged or already elapsed nextFetchAt cannot create a timer or focus request loop inside fifteen minutes', async t => {
  const h = await fixture(t); await enableAndResolve(h, forecast(START, { nextFetchAt: new Date(START - HOUR).toISOString() })); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  h.setNow(START + 15 * MINUTE - 1); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  h.setNow(START + 15 * MINUTE); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1], forecast(h.now, { nextFetchAt: new Date(START - HOUR).toISOString() }));
  await burst(h); await h.runDue(); assert.equal(h.jobs.length, 2); h.setNow(START + 30 * MINUTE - 1); await burst(h); assert.equal(h.jobs.length, 2);
});

test('HTTP503 and malformed responses impose a real retry pause instead of repeating on every browser event', async t => {
  const h = await fixture(t); await h.automatic(true); await h.respond(h.jobs[0], { message: 'PRIVATE-UNTRUSTED-DETAIL' }, 503); assert.match(h.value.error, /Prognose/); assert.doesNotMatch(h.value.error, /PRIVATE/);
  await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1); h.setNow(START + 15 * MINUTE - 1); await burst(h); assert.equal(h.jobs.length, 1);
  h.setNow(START + 15 * MINUTE); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1], '{'); assert.equal(h.value.data, null); await burst(h); assert.equal(h.jobs.length, 2);
  h.setNow(START + 75 * MINUTE); await burst(h); assert.equal(h.jobs.length, 3); await h.respond(h.jobs[2]); assert.equal(h.value.phase, 'ready');
});

test('HTTP429 suppresses all automatic wakes until the next UTC day without parsing or showing private error details', async t => {
  const h = await fixture(t); await h.automatic(true); await h.respond(h.jobs[0], { message: 'PRIVATE-ERROR' }, 429); assert.match(h.value.error, /Tageslimit/); assert.doesNotMatch(h.value.error, /PRIVATE/);
  await h.automatic(false); await h.automatic(true); await burst(h); assert.equal(h.jobs.length, 1, 'Toggling the preference cannot evade the account quota pause');
  const midnight = Date.parse('2026-12-06T00:00:00.000Z'); h.setNow(midnight - 1); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  h.setNow(midnight); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); assert.equal(h.value.phase, 'ready');
});

test('Turning automatic off immediately aborts its pending fetch, persists the choice and leaves manual weather available', async t => {
  const h = await fixture(t); await h.automatic(true); const auto = h.jobs[0]; assert.equal(h.value.automatic, true); await h.automatic(false); assert.equal(auto.request.signal.aborted, true); assert.equal(h.value.automatic, false);
  assert.equal(h.stored.get(PREFIX + ACCOUNT), '0');
  await h.respond(auto); assert.equal(h.value.data, null); h.setNow(START + 4 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1);
  const manual = await h.load(); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); assert.equal(await manual.pending, true); assert.equal(h.value.automatic, false);
  await h.unmount(); await h.render(); assert.equal(h.value.automatic, false); assert.equal(h.jobs.length, 2);
});

test('A manual request and simultaneous automatic wakeups never overlap or replace each other', async t => {
  const h = await fixture(t); await enableAndResolve(h); h.setNow(START + 3 * HOUR); const manual = await h.load(); assert.equal(h.jobs.length, 2); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 2);
  await h.respond(h.jobs[1]); assert.equal(await manual.pending, true); await burst(h); assert.equal(h.jobs.length, 2);
});

test('An uncooperative automatic fetch hits the eighteen-second deadline and honours the failure retry pause', async t => {
  const h = await fixture(t); await h.automatic(true); const job = h.jobs[0], deadline = h.timers.find(item => item.ms === 18000 && !item.cleared); assert.ok(deadline);
  h.setNow(START + 18000); await h.act(() => { deadline.fired = true; deadline.fn(); }); assert.equal(job.request.signal.aborted, true); assert.equal(h.value.phase, 'error');
  await burst(h); assert.equal(h.jobs.length, 1); h.setNow(START + 18000 + 15 * MINUTE - 1); await burst(h); assert.equal(h.jobs.length, 1);
  h.setNow(START + 18000 + 15 * MINUTE); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); await h.respond(job, forecast(START)); assert.equal(h.value.data.checkedAt, new Date(h.now).toISOString());
});

test('Native raw-URL changes reject retained automatic setters and scheduled wakes before a React render', async t => {
  const h = await fixture(t); await enableAndResolve(h); const setter = h.value.setAutomatic, change = h.value.changeAutomatic, oldTimer = h.timers.filter(item => !item.cleared && item.ms !== 18000).at(-1); assert.ok(oldTimer); let reads = 0; const staleEvent = {}; Object.defineProperty(staleEvent, 'currentTarget', { get() { reads++; throw Error('Stale event must not be read'); } });
  h.path(ROUTE + '-different'); h.setNow(START + 3 * HOUR); await h.act(() => { setter(false); change(staleEvent); oldTimer.fn(); }); await burst(h); assert.equal(reads, 0); assert.equal(h.jobs.length, 1); assert.equal(h.stored.get(PREFIX + ACCOUNT), '1');
  await h.render({ routePath: ROUTE + '-different' }); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); await h.act(() => setter(false)); assert.equal(h.value.automatic, true);
});

for (const status of [401,403,409]) test(`Automatic HTTP${status} invalidates once and cannot be rearmed by old events or preference callbacks`, async t => {
  const h = await fixture(t); await h.automatic(true); const setter = h.value.setAutomatic; await h.respond(h.jobs[0], { message: 'PRIVATE' }, status); assert.equal(h.invalidated.length, 1); assert.equal(h.value.phase, 'blocked');
  h.setNow(START + 6 * HOUR); await burst(h); await h.act(() => { setter(true); setter(false); }); await h.runDue(); assert.equal(h.jobs.length, 1); assert.equal(h.invalidated.length, 1); assert.equal(h.value.data, null);
});

test('Logout and actual unmount abort work and make every retained automatic action inert', async t => {
  const h = await fixture(t); await h.automatic(true); const setter = h.value.setAutomatic, job = h.jobs[0], timer = h.timers.filter(item => item.ms !== 18000).at(-1);
  await h.event('jagdlatein-logout'); assert.equal(job.request.signal.aborted, true); await h.respond(job); assert.equal(h.value.data, null); await h.act(() => { setter(true); timer?.fn(); }); await burst(h); assert.equal(h.jobs.length, 1);
  await h.unmount(); await h.act(() => { setter(true); timer?.fn(); }); await burst(h); assert.equal(h.jobs.length, 1);
});

function automaticCheckbox(h) { const matches = [...h.container.querySelectorAll('input[type="checkbox"]')].filter(node => /automatisch/i.test((node.closest('label')?.textContent || '') + (node.getAttribute('aria-label') || ''))); assert.equal(matches.length, 1, 'Exactly one genuine automatic-weather preference'); return matches[0]; }
const hud = h => [...h.container.querySelectorAll('[data-revier-windrose]')].find(node => node.parentElement.classList.contains('control'));

test('The real Canvas explains automatic policy before its checkbox, then refreshes actual temperature and FROM rose without camera, saves or navigation', async t => {
  const h = await fixture(t, {}, { canvas: true, stored: new Map([[PREFIX + ACCOUNT, '0']]) }), before = JSON.stringify(h.props.territory); assert.equal(h.jobs.length, 0); await h.click('Wind & Wetter');
  const checkbox = automaticCheckbox(h), panel = checkbox.closest('aside'); assert.ok(panel); assert.equal(checkbox.checked, false);
  const text = panel.textContent, checkboxText = checkbox.closest('label')?.textContent || checkbox.getAttribute('aria-label'); assert.ok(text.indexOf('MET Norway') < text.indexOf(checkboxText), 'Provider and transmission explanation precede the checkbox'); assert.match(text, /Reviername, Konto und genaue Grenze werden nicht mitgesendet/); const explanation = h.dom.window.document.getElementById(checkbox.getAttribute('aria-describedby')); assert.ok(explanation); assert.match(explanation.textContent, /nur in der sichtbar geöffneten, verbundenen App.*Revier- oder Grenzwechsel/); assert.match(explanation.textContent, /Nur der gerundete Mittelpunkt.*MET Norway.*ohne Revierkennungen oder Koordinaten/); assert.ok(explanation.compareDocumentPosition(checkbox) & h.dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  await h.act(() => checkbox.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true }))); assert.equal(h.jobs.length, 1); assert.equal(automaticCheckbox(h).checked, true); await h.respond(h.jobs[0]); await h.click('Kartenwetter schliessen');
  const map = h.container.querySelector('svg.surface'), viewBox = map.getAttribute('viewBox'); assert.ok(hud(h).querySelector('[data-revier-wind-sector]')); assert.equal(hud(h).querySelector('[data-revier-wind-origin]').getAttribute('cy'), '19'); assert.equal(h.container.querySelector('[data-revier-wind-point]'), null);
  assert.match(h.button('Wind & Wetter').querySelector('small').textContent, /4\s*°C/);
  h.setNow(START + 3 * HOUR); await burst(h); assert.equal(h.jobs.length, 2); const replacement = forecast(h.now); replacement.entries[0] = { ...replacement.entries[0], temperature: 12, windDirection: 270 };
  await h.respond(h.jobs[1], replacement); assert.equal(h.container.querySelector('[data-revier-wind-point]'), null);
  assert.match(h.button('Wind & Wetter').querySelector('small').textContent, /12\s*°C/); assert.equal(hud(h).querySelector('[data-revier-wind-origin]').getAttribute('cx'), '19'); assert.equal(hud(h).querySelector('[data-revier-wind-origin]').getAttribute('cy'), '40'); assert.equal(h.container.querySelector('[data-revier-wind-point] path'), null);
  assert.equal(map.getAttribute('viewBox'), viewBox); assert.equal(JSON.stringify(h.props.territory), before); assert.equal(h.created.length + h.navigated.length, 0); assert.equal(h.dom.window.location.pathname + h.dom.window.location.search + h.dom.window.location.hash, ROUTE);
});

test('Replacing the forecast while a marker timer is queued removes it permanently, even at the same point', async t => {
  const h = await fixture(t, { defaultAutomatic: true }, { canvas: true });
  await h.click('Nur Grenzen anzeigen');
  await h.respond(h.jobs[0]);
  await h.click('Wind & Wetter');
  await h.click('Prognosepunkt auf der Karte zeigen');
  const marker = () => h.container.querySelector('[data-revier-wind-point]');
  assert.match(marker().textContent, /4\s*°C/);
  // Simulate a backgrounded clock without firing the queued timer.
  h.setNow(START + 3 * HOUR);
  await burst(h);
  assert.equal(h.jobs.length, 2);
  const replacement = forecast(h.now);
  replacement.entries[0] = { ...replacement.entries[0], temperature: 12 };
  await h.respond(h.jobs[1], replacement);
  assert.match(h.button('Wind & Wetter').querySelector('small').textContent, /12\s*°C/);
  assert.equal(marker(), null);
  await h.runDue();
  await burst(h);
  assert.equal(marker(), null);
  assert.equal(h.jobs.length, 2);
  assert.equal(h.created.length + h.navigated.length, 0);
});

test('Closing or replacing the actual weather panel cannot lend an old checkbox handler to the current view', async t => {
  const h = await fixture(t, {}, { canvas: true, stored: new Map([[PREFIX + ACCOUNT, '0']]) }); await h.click('Wind & Wetter'); const old = propsOf(automaticCheckbox(h)).onChange; assert.equal(typeof old, 'function'); await h.click('Kartenwetter schliessen'); let reads = 0; const staleEvent = {}; Object.defineProperty(staleEvent, 'currentTarget', { get() { reads++; throw Error('Stale panel event must not be read'); } });
  await h.act(() => old(staleEvent)); assert.equal(reads, 0); assert.equal(h.jobs.length, 0); assert.deepEqual([...h.stored], [[PREFIX + ACCOUNT, '0']]); await h.click('Wind & Wetter');
  await h.act(() => old(staleEvent)); assert.equal(reads, 0); assert.equal(h.jobs.length, 0); assert.equal(automaticCheckbox(h).checked, false);
  const current = propsOf(automaticCheckbox(h)).onChange; h.path(ROUTE + '-changed'); await h.act(() => current(staleEvent)); assert.equal(reads, 0); assert.equal(h.jobs.length, 0); assert.deepEqual([...h.stored], [[PREFIX + ACCOUNT, '0']]);
});

for (const condition of ['hidden','offline','disabled']) test(`An active automatic request aborts when ${condition}, but an explicit manual request remains independently owned`, async t => {
  const h = await fixture(t); await h.automatic(true); const automatic = h.jobs[0];
  async function setBlocked(blocked) { if (condition === 'hidden') { h.setVisible(!blocked); await h.event('visibilitychange'); } if (condition === 'offline') { h.setOnline(!blocked); await h.event(blocked ? 'offline' : 'online'); } if (condition === 'disabled') await h.render({ disabled: blocked }); }
  await setBlocked(true); assert.equal(automatic.request.signal.aborted, true); await h.respond(automatic); assert.equal(h.value.data, null); await burst(h); assert.equal(h.jobs.length, 1);
  await setBlocked(false); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]);
  const explicit = await h.load(); assert.equal(h.jobs.length, 3); const manual = h.jobs[2]; await setBlocked(true); assert.equal(manual.request.signal.aborted, false, 'Background policy must not reclassify an explicitly requested job');
  await h.respond(manual); assert.equal(await explicit.pending, true); assert.equal(h.value.phase, 'ready');
});

test('A valid old model stays available during automatic renewal while genuinely expired entries disappear', async t => {
  const h = await fixture(t); await enableAndResolve(h); h.setNow(START + 3 * HOUR); await burst(h); assert.equal(h.jobs.length, 2); assert.ok(h.value.data); assert.equal(h.value.data.entries[0].temperature, 7);
  h.setNow(START + 3 * HOUR + 1); await h.event('focus'); assert.ok(h.value.data); assert.equal(h.value.data.entries[0].temperature, 9); assert.equal(h.jobs.length, 2);
  h.setNow(START + 8 * HOUR); await h.event('focus'); assert.equal(h.value.data, null); assert.equal(h.jobs.length, 2);
  await h.respond(h.jobs[1]); assert.equal(h.value.phase, 'ready'); assert.equal(h.value.data.checkedAt, new Date(h.now).toISOString());
});

test('HTTP429 account cooldown survives same-account origin replacement and cannot be reset by switching away and back', async t => {
  const h = await fixture(t); await h.automatic(true); await h.respond(h.jobs[0], {}, 429); await h.render({ territory: territory('other-region') }); await burst(h); assert.equal(h.jobs.length, 1);
  await h.render({ accountKey: OTHER }); assert.equal(h.value.automatic, false); await h.render({ accountKey: ACCOUNT, territory: territory('third-region') }); assert.equal(h.value.automatic, true); await burst(h); assert.equal(h.jobs.length, 1);
  h.setNow(Date.parse('2026-12-06T00:00:00.000Z')); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]);
});

test('A denied device-preference write leaves only a safe session opt-in and never stores private fallback data', async t => {
  const h = await fixture(t); h.denyStorage(); await h.automatic(true); assert.equal(h.value.automatic, true); assert.equal(h.value.automaticMemoryOnly, true); assert.equal(h.jobs.length, 1); assert.equal(h.stored.size, 0); await h.respond(h.jobs[0]); assert.equal(h.value.phase, 'ready');
  assert.ok(h.storageCalls.some(call => call[0] === 'set' && call[1] === PREFIX + ACCOUNT)); await h.unmount(); await h.render(); assert.equal(h.value.automatic, true); assert.equal(h.value.automaticMemoryOnly, true); assert.equal(h.jobs.length, 2); assert.equal(h.stored.size, 0);
  const sameModule = h.hook, stored = h.stored, previousDocument = h.dom.window.document; await h.dispose(); const fresh = await fixture(t, {}, { hook: sameModule, stored }); assert.ok(fresh.dom.window.document !== previousDocument); assert.equal(fresh.value.automatic, false); assert.equal(fresh.jobs.length, 0); assert.equal(fresh.stored.size, 0);
});

test('Repeated automatic failures back off for fifteen, thirty and at most sixty minutes without event-driven retries', async t => {
  const h = await fixture(t); await h.automatic(true);
  for (const [index, delay] of [15,30,60,60].entries()) {
    await h.respond(h.jobs[index], {}, 503); const failedAt = h.now; h.setNow(failedAt + delay * MINUTE - 1); await burst(h); await h.runDue(); assert.equal(h.jobs.length, index + 1);
    h.setNow(failedAt + delay * MINUTE); await burst(h); assert.equal(h.jobs.length, index + 2);
  }
  await h.respond(h.jobs.at(-1)); assert.equal(h.value.phase, 'ready');
});

test('Storage events affect only the exact account preference and a current off event retires its automatic request immediately', async t => {
  const h = await fixture(t); await h.automatic(true); const job = h.jobs[0];
  async function changed(key, next, correctStorage = true) { const event = new h.dom.window.Event('storage'); Object.defineProperties(event, { key: { value: key }, newValue: { value: next }, storageArea: { value: correctStorage ? h.dom.window.localStorage : {} } }); await h.act(() => h.dom.window.dispatchEvent(event)); }
  await changed(PREFIX + OTHER, '0'); await changed(PREFIX + ACCOUNT, '0', false); assert.equal(h.value.automatic, true); assert.equal(job.request.signal.aborted, false);
  h.stored.set(PREFIX + ACCOUNT, '0'); await changed(PREFIX + ACCOUNT, '0'); assert.equal(h.value.automatic, false); assert.equal(job.request.signal.aborted, true); await h.respond(job); assert.equal(h.value.data, null); assert.equal(h.jobs.length, 1);
  h.stored.set(PREFIX + ACCOUNT, '1'); await changed(PREFIX + ACCOUNT, '1'); assert.equal(h.value.automatic, true); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]);
});

test('Turning automatic off cancels a response body already being streamed and a late stream cannot restore its values', async t => {
  const h = await fixture(t); await h.automatic(true); const job = h.jobs[0]; let cancelled = 0;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"point":')); }, cancel() { cancelled++; } });
  await h.act(() => job.resolve(new Response(body, { headers: { 'Content-Type': 'application/json' } }))); assert.equal(h.value.phase, 'loading'); await h.automatic(false);
  assert.equal(cancelled, 1); assert.equal(job.request.signal.aborted, true); assert.equal(h.value.data, null); await burst(h); assert.equal(h.jobs.length, 1); const manual = await h.load(); await h.respond(h.jobs[1]); assert.equal(await manual.pending, true); assert.equal(h.value.phase, 'ready');
});

test('A queued old enabled storage event cannot undo a newer local opt-out or restart a retired automatic job', async t => {
  const h = await fixture(t); await h.automatic(true); const job = h.jobs[0]; await h.automatic(false); assert.equal(h.stored.get(PREFIX + ACCOUNT), '0'); assert.equal(job.request.signal.aborted, true);
  await storageEvent(h, PREFIX + ACCOUNT, '1'); assert.equal(h.value.automatic, false); assert.equal(h.stored.get(PREFIX + ACCOUNT), '0'); await h.respond(job); assert.equal(h.value.data, null);
  h.setNow(START + 4 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1); assert.equal(h.value.automatic, false);
});

test('A queued old disabled storage event cannot erase a newer stored opt-in and the current scheduled renewal still runs', async t => {
  const h = await fixture(t); await enableAndResolve(h); assert.equal(h.stored.get(PREFIX + ACCOUNT), '1'); await storageEvent(h, PREFIX + ACCOUNT, '0'); assert.equal(h.value.automatic, true); assert.equal(h.stored.get(PREFIX + ACCOUNT), '1'); assert.equal(h.jobs.length, 1);
  h.setNow(START + 3 * HOUR); await burst(h); assert.equal(h.jobs.length, 2); await h.respond(h.jobs[1]); assert.equal(h.value.phase, 'ready'); assert.equal(h.value.automatic, true);
});

test('Clearing current device storage pauses automatic weather and immediately aborts its active response without restoring late values', async t => {
  const h = await fixture(t); await h.automatic(true); const job = h.jobs[0]; h.stored.clear(); await storageEvent(h, null, null); assert.equal(h.value.automatic, false); assert.equal(job.request.signal.aborted, true); assert.equal(h.stored.size, 0);
  await h.respond(job); assert.equal(h.value.data, null); h.setNow(START + 4 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 1); assert.equal(h.stored.size, 0);
});

async function localPreferenceEvent(h, accountKey, extra = {}) { await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.CustomEvent('jagdlatein-weather-auto-change', { detail: { accountKey, ...extra } }))); }

test('Two same-account hooks honour one local opt-out synchronously and queued local events cannot restart either retired request', async t => {
  const h = await fixture(t, {}, { siblings: [{}] }), details = []; h.dom.window.addEventListener('jagdlatein-weather-auto-change', event => details.push(event.detail));
  assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, false); await h.automatic(true); assert.equal(h.jobs.length, 2); assert.equal(h.value.automatic, true); assert.equal(h.valueAt(1).automatic, true);
  assert.deepEqual(Object.keys(details[0]), ['accountKey']); assert.equal(details[0].accountKey, ACCOUNT); assert.doesNotMatch(JSON.stringify(details), /PRIVATE|synthetic|47\.12|8\.12|coordinates|boundary/);
  await h.automaticAt(1, false); assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, false); assert.equal(h.jobs.every(job => job.request.signal.aborted), true); assert.equal(h.stored.get(PREFIX + ACCOUNT), '0');
  await localPreferenceEvent(h, ACCOUNT, { enabled: true }); assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, false); for (const job of h.jobs) await h.respond(job); assert.equal(h.value.data, null); assert.equal(h.valueAt(1).data, null);
  h.setNow(START + 4 * HOUR); await burst(h); await h.runDue(); assert.equal(h.jobs.length, 2);
});

test('Same-document preference notifications never change or cancel the other account hook', async t => {
  const h = await fixture(t, {}, { siblings: [{ accountKey: OTHER }] }); await h.automatic(true); assert.equal(h.jobs.length, 1); assert.equal(h.valueAt(1).automatic, false);
  await h.automaticAt(1, true); assert.equal(h.jobs.length, 2); const other = h.jobs.find(job => job.request.headers['X-Jagdlatein-Revier-Account'] === OTHER); assert.ok(other); await h.automatic(false);
  assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, true); assert.equal(other.request.signal.aborted, false); assert.equal(h.stored.get(PREFIX + ACCOUNT), '0'); assert.equal(h.stored.get(PREFIX + OTHER), '1');
  await localPreferenceEvent(h, ACCOUNT, { enabled: true }); assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, true); assert.equal(other.request.signal.aborted, false);
  await h.respond(other); assert.equal(h.valueAt(1).phase, 'ready'); assert.equal(h.value.data, null); assert.equal(h.jobs.length, 2);
});

test('A failed preference write coordinates only same-document session flags and one off action aborts every same-account automatic hook', async t => {
  const h = await fixture(t, {}, { siblings: [{}] }); h.denyStorage(); await h.automatic(true); assert.equal(h.jobs.length, 2); assert.equal(h.value.automatic, true); assert.equal(h.valueAt(1).automatic, true); assert.equal(h.value.automaticMemoryOnly, true); assert.equal(h.valueAt(1).automaticMemoryOnly, true); assert.equal(h.stored.size, 0);
  await h.automaticAt(1, false); assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, false); assert.equal(h.jobs.every(job => job.request.signal.aborted), true); assert.equal(h.stored.size, 0);
  await localPreferenceEvent(h, ACCOUNT, { enabled: true, memoryOnly: false }); assert.equal(h.value.automatic, false); assert.equal(h.valueAt(1).automatic, false); for (const job of h.jobs) await h.respond(job); assert.equal(h.value.data, null); assert.equal(h.valueAt(1).data, null); assert.equal(h.jobs.length, 2);
});

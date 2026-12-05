// Real React/DOM integration of shared learning, plans and manual weather.
// Network and downloads are isolated doubles; no private records are used.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), planCore = createLoader()('lib/revier-planning.js');
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const PLAN = '55555555-5555-4555-8555-555555555555';
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
function plan(territoryId = 'forest', extra = {}) { return { version: 1, id: PLAN, territoryId, title: 'Gemeinsamer Reviertag', startsAt: '2026-12-01T08:00', endsAt: '2026-12-01T11:00', meeting: 'Waldhütte Nord', participants: 'Anna · Organisation\nBen · Material', tasks: 'Wege kontrollieren\nMaterial bereitstellen', documents: 'Revierkarte\nAblaufblatt', contact: 'Koordination vor Ort', notes: 'Änderungen gemeinsam abstimmen.', ...extra }; }
function territory(extra = {}) { return { id: 'forest', name: 'Testwald', country: 'CH', region: 'ZH', boundary: { type: 'Polygon', coordinates: [[[8.12345, 47.12345], [8.12645, 47.12345], [8.12645, 47.12645], [8.12345, 47.12645], [8.12345, 47.12345]]] }, facilities: [], observations: [], plans: [plan()], ...extra }; }
async function fixture(t, initialProps = {}, options = {}) {
  const path = require('node:path'), { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier?ansicht=gruppe', pretendToBeVisual: true });
  const descriptors = new Map(), calls = [], downloads = [], links = [];
  if (options.automatic) dom.window.localStorage.setItem(`jagdlatein:revier-weather-auto:v1:${ACCOUNT}`, "1");
  const fetcher = (url, options) => { let resolve; const promise = new Promise((done, reject) => { resolve = done; options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }); }); calls.push({ url, options, resolve }); return promise; };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: fetcher })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  // Next's routing boundary is an ordinary anchor here. The actual component,
  // effects, native DOM events and nested weather component all run unchanged.
  function Link({ children, prefetch, ...props }) { links.push({ href: props.href, prefetch }); return React.createElement('a', props, children); }
  const Info = createLoader({ 'next/link': { __esModule: true, default: Link }, '../lib/revier-client': { downloadRevierFile(...args) { downloads.push(args); } } })('components/RevierTeamInfo.js').default;
  let props = { territory: territory(), accountKey: ACCOUNT, scopeKey: 'group-one:1:forest', ...initialProps }, probe, closed = false;
  const container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Info, props); }
  const rerender = async (next = {}, beforeCleanup) => { props = { ...props, ...next }; probe = beforeCleanup; await React.act(async () => { root.render(React.createElement(Wrapper)); }); };
  const button = label => { const node = [...container.querySelectorAll('button')].find(node => node.textContent === label); assert.ok(node, `Button ${label} exists`); return node; };
  const click = async label => React.act(async () => { nativeProps(button(label)).onClick(); });
  const disclosure = () => [...container.querySelectorAll('details')].find(node => node.querySelector(':scope > summary')?.textContent === 'Wetter für dieses Gruppenrevier');
  const nativeToggleTick = () => new Promise(done => dom.window.setTimeout(done, 0));
  const setWeatherOpen = async wanted => {
    const details = disclosure(); assert.ok(details, 'Native shared-weather disclosure exists');
    await React.act(async () => { if (details.open !== wanted) details.querySelector(':scope > summary').click(); await nativeToggleTick(); });
    assert.equal(details.open, wanted); return details;
  };
  const unmount = async () => { if (!closed) { closed = true; await React.act(async () => { root.unmount(); }); } };
  t.after(async () => { await unmount(); for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } dom.window.close(); });
  await rerender(); return { container, calls, downloads, links, button, click, rerender, unmount, disclosure, nativeToggleTick, openWeather: () => setWeatherOpen(true), closeWeather: () => setWeatherOpen(false), window: dom.window };
}

test('Shared learning links follow the territory region and no private values or prefetch', async t => {
  const s = await fixture(t), hrefs = () => [...s.container.querySelectorAll('nav a')].map(node => node.getAttribute('href'));
  assert.deepEqual(hrefs(), ['/jagdrecht/ch?region=ZH', '/lernen/wildjahr', '/lernen/wissen-fuers-revier']);
  assert.equal(s.links.every(link => link.prefetch === false), true);
  assert.equal(s.calls.length, 0); assert.equal(s.downloads.length, 0);
  await s.rerender({ territory: territory({ country: 'DE', region: 'BY' }), scopeKey: 'group-two:1:forest' });
  assert.deepEqual(hrefs(), ['/jagdrecht/de?region=BY', '/lernen/wildjahr', '/lernen/wissen-fuers-revier']);
  await s.rerender({ territory: territory({ country: 'AT', region: 'NOE' }), scopeKey: 'group-three:1:forest' });
  assert.equal(hrefs()[0], '/jagdrecht/at?region=NOE');
  assert.doesNotMatch(hrefs().join(' '), /Testwald|8\.12345|47\.12345|Waldhütte|group-/);
});

test('Full shared plan is read-only, dates are explicit, schematic discloses its limits', async t => {
  const s = await fixture(t), text = s.container.textContent;
  for (const value of Object.values(plan()).slice(3)) if (value) assert.ok(text.includes(value) || /^2026-/.test(value), `Visible plan value: ${value}`);
  assert.match(text, /01\.12\.2026 · 08:00/); assert.match(text, /01\.12\.2026 · 11:00/);
  assert.match(text, /Europe\/Zurich/); assert.match(text, /nur gelesen/);
  assert.match(text, /Kein Google-Luftbild und keine amtliche Reviergrenze/);
  assert.equal(s.container.querySelectorAll('input,textarea,select,iframe,img').length, 0);
  assert.equal(s.container.querySelectorAll('svg path[fill-rule="evenodd"]').length, 1); assert.equal(s.calls.length, 0);
});

test('Shared compound geometry draws every part and hole with visible official attribution', async t => {
  const boundary = { type: 'MultiPolygon', coordinates: [
    [[[8,47],[8.1,47],[8.1,47.1],[8,47.1],[8,47]], [[8.02,47.02],[8.04,47.02],[8.04,47.04],[8.02,47.04],[8.02,47.02]]],
    [[[8.2,47],[8.3,47],[8.3,47.1],[8.2,47.1],[8.2,47]]],
  ] };
  const source = { sourceId: 'ch-lu-jagdrevx-20241003', featureId: '12', datasetDate: '2024-10-03', fetchedAt: '2026-11-28T12:00:00.000Z', changed: false };
  const s = await fixture(t, { territory: territory({ country: 'CH', region: 'LU', boundary, boundarySource: source }) });
  const path = s.container.querySelector('svg path[fill-rule="evenodd"]'); assert.ok(path);
  assert.equal((path.getAttribute('d').match(/M/g) || []).length, 3);
  assert.match(s.container.querySelector('[aria-label="Grenzquelle"]').textContent, /rawi Kanton Luzern/);
  assert.match(s.container.textContent, /heute geltenden Grenze/); assert.equal(s.calls.length, 0);
});

test('Explicit JSON and calendar exports preserve all validated plan fields without sending invitations', async t => {
  const s = await fixture(t); await s.click('Plan als JSON herunterladen');
  assert.equal(s.downloads.length, 1); const [json, filename, mime] = s.downloads[0];
  assert.deepEqual(planCore.parseRevierPlan(json, 'forest'), planCore.normalizeRevierPlan(plan(), 'forest'));
  assert.equal(filename, `jagdlatein-gruppenplan-forest-${PLAN}.json`); assert.equal(mime, 'application/json;charset=utf-8');
  await s.click('Termin als Kalenderdatei'); assert.equal(s.downloads.length, 2);
  const [calendar, icsName, icsMime] = s.downloads[1], unfolded = calendar.replace(/\r\n /g, '');
  assert.equal(icsName, `jagdlatein-gruppenplan-forest-${PLAN}.ics`); assert.equal(icsMime, 'text/calendar;charset=utf-8');
  assert.match(unfolded, /DTSTART:20261201T070000Z/); assert.match(unfolded, /DTEND:20261201T100000Z/);
  for (const value of ['Gemeinsamer Reviertag', 'Waldhütte Nord', 'Anna', 'Material bereitstellen', 'Revierkarte', 'Koordination vor Ort', 'Änderungen gemeinsam abstimmen.']) assert.ok(unfolded.includes(value));
  assert.doesNotMatch(unfolded, /ATTENDEE:|METHOD:REQUEST|MAILTO:/); assert.equal(s.calls.length, 0);
  assert.match(s.container.textContent, /keine Einladungen versendet/);
});

test('A group switch with the same territory id blocks retained exports before effect cleanup', async t => {
  const s = await fixture(t), oldJson = nativeProps(s.button('Plan als JSON herunterladen')).onClick, oldIcs = nativeProps(s.button('Termin als Kalenderdatei')).onClick;
  await s.rerender({ territory: territory({ name: 'Anderer Wald', plans: [plan('forest', { title: 'Anderer Plan' })] }), scopeKey: 'group-two:1:forest' }, () => { oldJson(); oldIcs(); });
  assert.equal(s.downloads.length, 0); assert.doesNotMatch(s.container.textContent, /Gemeinsamer Reviertag/);
  await s.click('Plan als JSON herunterladen'); assert.equal(JSON.parse(s.downloads[0][0]).title, 'Anderer Plan');
});

test('Parent invalidation blocks old export, weather and link handlers before props or cleanup', async t => {
  let active = true; const s = await fixture(t, { isCurrent: () => active });
  const json = nativeProps(s.button('Plan als JSON herunterladen')).onClick, ics = nativeProps(s.button('Termin als Kalenderdatei')).onClick;
  await s.openWeather();
  const weather = s.button('Prognose laden');
  const weatherClick = nativeProps(weather).onClick, linkClick = nativeProps(s.container.querySelector('nav a')).onClick;
  active = false; let prevented = 0;
  await React.act(async () => { json(); ics(); weatherClick(); linkClick({ preventDefault() { prevented++; } }); });
  assert.equal(s.downloads.length, 0); assert.equal(s.calls.length, 0); assert.equal(prevented, 1);
  await s.rerender(); assert.equal(s.container.textContent, '');
});

test('Logout synchronously blocks retained export and clears visible private plan', async t => {
  const s = await fixture(t), json = nativeProps(s.button('Plan als JSON herunterladen')).onClick;
  await React.act(async () => { s.window.dispatchEvent(new s.window.Event('jagdlatein-logout')); json(); });
  assert.equal(s.downloads.length, 0); assert.equal(s.container.textContent, '');
});

test('Shared weather never autoloads, and explicit request sends only approved rounded point', async t => {
  const s = await fixture(t); assert.equal(s.calls.length, 0);
  assert.equal(s.container.querySelectorAll('input[type=checkbox]').length, 0, 'Closed disclosure has no mounted forecast hook');
  await s.openWeather(); assert.equal(s.calls.length, 0);
  const weather = s.button('Prognose laden');
  await React.act(async () => { nativeProps(weather).onClick(); }); assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].url, '/api/revier/weather'); assert.deepEqual(JSON.parse(s.calls[0].options.body), { lat: 47.12, lon: 8.12 });
  assert.equal(s.calls[0].options.headers['X-Jagdlatein-Revier-Account'], ACCOUNT);
  assert.doesNotMatch(s.calls[0].options.body, /Testwald|group|forest|8\.12345|47\.12345|plans|name/);
});

test('Undated plan permits portable JSON but no calendar; corrupt or foreign plans are not exported', async t => {
  const s = await fixture(t, { territory: territory({ plans: [plan('forest', { startsAt: '', endsAt: '' })] }) });
  assert.equal(s.button('Termin als Kalenderdatei').disabled, true); assert.match(s.container.textContent, /Noch nicht festgelegt/);
  await s.click('Plan als JSON herunterladen'); assert.equal(JSON.parse(s.downloads[0][0]).startsAt, '');
  await s.rerender({ territory: territory({ plans: [plan('foreign')] }), scopeKey: 'group-one:2:forest' });
  assert.match(s.container.textContent, /ungültig/); assert.equal(s.container.querySelectorAll('article').length, 0);
  assert.equal(s.downloads.length, 1); assert.equal(s.calls.length, 0);
});

test('An empty account is hidden before passive cleanup and actual unmount blocks exports', async t => {
  const s = await fixture(t), oldJson = nativeProps(s.button('Plan als JSON herunterladen')).onClick;
  await s.rerender({ accountKey: '' }, () => { oldJson(); assert.equal(s.container.textContent, ''); });
  assert.equal(s.downloads.length, 0); await s.unmount(); await React.act(async () => { oldJson(); }); assert.equal(s.downloads.length, 0);
});


test('Saved automatic consent stays idle behind native closed team details and closing retires work before toggle cleanup', async t => {
  const s = await fixture(t, {}, { automatic: true });
  assert.equal(s.disclosure().open, false); assert.equal(s.container.querySelectorAll('input[type=checkbox]').length, 0); assert.equal(s.calls.length, 0);
  await React.act(async () => { s.window.dispatchEvent(new s.window.Event('focus')); s.window.dispatchEvent(new s.window.Event('pageshow')); }); assert.equal(s.calls.length, 0);
  const details = await s.openWeather(); assert.equal(s.calls.length, 1); const job = s.calls[0];
  const oldLoad = nativeProps(s.button('Prognose laden')).onClick, oldChange = nativeProps(s.container.querySelector('input[type=checkbox]')).onChange;
  let reads = 0; const staleEvent = {}; Object.defineProperty(staleEvent, 'currentTarget', { get() { reads++; throw Error('Closed event must not be read'); } });
  await React.act(async () => { details.open = false; oldLoad(); oldChange(staleEvent); assert.equal(reads, 0); assert.equal(s.calls.length, 1); await s.nativeToggleTick(); });
  assert.equal(job.options.signal.aborted, true); assert.equal(s.container.querySelectorAll('input[type=checkbox]').length, 0);
  await s.openWeather(); assert.equal(s.calls.length, 2);
  await React.act(async () => { oldLoad(); oldChange(staleEvent); }); assert.equal(reads, 0); assert.equal(s.calls.length, 2, 'Reopening never lends the fresh disclosure session to old actions');
  await s.closeWeather(); assert.equal(s.calls[1].options.signal.aborted, true); assert.equal(s.calls.length, 2);
});

test('Shared weather origin replacement and actual unmount reject retained native toggle and child actions before reading events', async t => {
  const s = await fixture(t, {}, { automatic: true }); await s.openWeather(); assert.equal(s.calls.length, 1);
  const details = s.disclosure(), oldToggle = nativeProps(details).onToggle, oldLoad = nativeProps(s.button('Prognose laden')).onClick;
  const oldChange = nativeProps(s.container.querySelector('input[type=checkbox]')).onChange;
  let reads = 0; const staleEvent = {}; Object.defineProperty(staleEvent, 'currentTarget', { get() { reads++; throw Error('Retired event must not be read'); } });
  await s.rerender({ scopeKey: 'group-two:2:forest' }, () => { oldToggle(staleEvent); oldLoad(); oldChange(staleEvent); });
  assert.equal(reads, 0); assert.equal(s.calls.length, 1); assert.equal(s.calls[0].options.signal.aborted, true); assert.notEqual(s.disclosure(), details); assert.equal(s.disclosure().open, false);
  await s.openWeather(); assert.equal(s.calls.length, 2); const currentToggle = nativeProps(s.disclosure()).onToggle, currentChange = nativeProps(s.container.querySelector('input[type=checkbox]')).onChange;
  await s.unmount(); await React.act(async () => { currentToggle(staleEvent); currentChange(staleEvent); oldLoad(); }); assert.equal(reads, 0); assert.equal(s.calls.length, 2); assert.equal(s.calls[1].options.signal.aborted, true);
});

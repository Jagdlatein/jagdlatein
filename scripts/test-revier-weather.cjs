const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), render = local('react-dom/server').renderToStaticMarkup;
const load = createLoader(), { getOfficialRevierWeather } = load('lib/revier-weather.js');
const helpers = load('lib/revier-weather.js');
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const territory = { id: 'private', name: 'PrivateHütte', country: 'CH', boundary: { type: 'Polygon', coordinates: [[[8.12345, 47.12345], [8.12645, 47.12345], [8.12645, 47.12645], [8.12345, 47.12645], [8.12345, 47.12345]]] } };
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve; const promise = new Promise(a => { resolve = a; }); return { promise, resolve }; };
function responseData(point = { lat: 47.12, lon: 8.12 }) {
  const now = Date.now();
  return { point, modelUpdatedAt: new Date(now - 3600000).toISOString(), fetchedAt: new Date(now).toISOString(), checkedAt: new Date(now).toISOString(), nextFetchAt: new Date(now + 3 * 3600000).toISOString(), deprecated: false,
    entries: [1, 2, 3].map(hour => ({ time: new Date(now + hour * 3600000).toISOString(), temperature: 4.3, windSpeed: 2.7 })) };
}

test('Weather gateways select only fixed official country links and reject inherited keys', () => {
  const hosts = { CH: 'www.meteoschweiz.admin.ch', AT: 'www.geosphere.at', DE: 'wettergefahren.de' };
  for (const [country, host] of Object.entries(hosts)) {
    const source = getOfficialRevierWeather(country);
    assert.equal(new URL(source.url).hostname, host); assert.equal(source.country, country); assert.ok(Object.isFrozen(source));
  }
  for (const country of [null, ['CH'], 'ch', 'XX', '__proto__', 'constructor']) assert.equal(getOfficialRevierWeather(country), null);
});

test('Only a valid polygon produces a coarsened centroid; no GPS or facility fallback is synthesized', () => {
  assert.deepEqual(helpers.getRevierWeatherPoint(territory), { lat: 47.12, lon: 8.12 });
  for (const bad of [null, { ...territory, boundary: null }, { ...territory, country: 'XX' }, { ...territory, boundary: { type: 'Point', coordinates: [8, 47] } }, { ...territory, boundary: { type: 'Polygon', coordinates: [[[8, 47], [9, 48], [9, 47], [8, 48]]] } }]) assert.equal(helpers.getRevierWeatherPoint(bad), null);
  assert.equal(helpers.normalizeRevierWeatherPoint({ lat: 47.1, lon: 8.1, account: 'private' }), null);
});

async function fixture(t, initialProps = {}) {
  const path = require('node:path'), { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier' });
  const descriptors = new Map(), calls = [];
  const fetcher = (url, options) => { const task = deferred(); calls.push({ url, options, ...task }); return task.promise; };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: fetcher })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const Weather = createLoader()('components/RevierWeather.js').default;
  let props = { territory, accountKey: ACCOUNT, ...initialProps }, probe, closed = false;
  const container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Weather, props); }
  const rerender = async (next = {}, beforeCleanup) => { props = { ...props, ...next }; probe = beforeCleanup; await React.act(async () => root.render(React.createElement(Wrapper))); };
  const unmount = async () => { if (!closed) { closed = true; await React.act(async () => root.unmount()); } };
  t.after(async () => { await unmount(); for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } dom.window.close(); });
  await rerender();
  return { container, calls, rerender, unmount, button: () => container.querySelector('button'), click: async () => React.act(async () => { nativeProps(container.querySelector('button')).onClick(); }), respond: async (index, data = responseData(), status = 200) => React.act(async () => { calls[index].resolve(Response.json(data, { status })); }) };
}

test('Real weather view does not autoload; explicit click sends only roundedpoint to authenticated same-origin proxy', async t => {
  const s = await fixture(t); assert.equal(s.calls.length, 0); assert.match(s.container.textContent, /zwei Dezimalstellen/);
  const click = nativeProps(s.button()).onClick; await React.act(async () => { click(); click(); });
  assert.equal(s.calls.length, 1); const call = s.calls[0];
  assert.equal(call.url, '/api/revier/weather'); assert.equal(call.options.method, 'POST'); assert.equal(call.options.credentials, 'same-origin');
  assert.deepEqual(JSON.parse(call.options.body), { lat: 47.12, lon: 8.12 });
  assert.equal(call.options.headers['X-Jagdlatein-Revier-Account'], ACCOUNT);
  assert.doesNotMatch(call.options.body, /PrivateHütte|47\.12345|8\.12345|private|account|boundary/);
  await s.respond(0); assert.match(s.container.textContent, /4.3 °C|4,3 °C/); assert.match(s.container.textContent, /Modellstand/); assert.equal(s.calls.length, 1);
});

test('Territory change invalidates old click before cleanup and prevents late values from appearing', async t => {
  const s = await fixture(t), oldClick = nativeProps(s.button()).onClick;
  await s.click(); const signal = s.calls[0].options.signal;
  await s.rerender({ territory: { ...territory, id: 'other', boundary: { type: 'Polygon', coordinates: [[[9, 48], [9.01, 48], [9.01, 48.01], [9, 48.01], [9, 48]]] } } }, oldClick);
  assert.equal(s.calls.length, 1); assert.equal(signal.aborted, true);
  assert.equal(s.button().disabled, false, 'New territory is not left disabled by the former pending request');
  await s.respond(0); assert.doesNotMatch(s.container.textContent, /4[.,]3 °C|Modellstand/);
  assert.equal(s.calls.length, 1);
});

test('Account replacement and actual unmount block captured weather actions and ignore completed requests', async t => {
  const s = await fixture(t); await s.click(); const oldClick = nativeProps(s.button()).onClick;
  await s.rerender({ accountKey: '22222222-2222-4222-8222-222222222222' }, oldClick);
  assert.equal(s.calls.length, 1); await s.respond(0); assert.doesNotMatch(s.container.textContent, /Modellstand/);
  const current = nativeProps(s.button()).onClick; await s.unmount(); await React.act(async () => current()); assert.equal(s.calls.length, 1);
});

test('Corrupt successful responses become a visible error and permit an explicit retry', async t => {
  const s = await fixture(t); await s.click(); const corrupted = responseData(); corrupted.entries[0].temperature = '5'; await s.respond(0, corrupted);
  assert.match(s.container.textContent, /konnte nicht geladen/); assert.doesNotMatch(s.container.textContent, /Modellstand/); assert.equal(s.button().disabled, false);
  await s.click(); assert.equal(s.calls.length, 2); await s.respond(1); assert.match(s.container.textContent, /Modellstand/);
});

test('Parent lifetime guard blocks retained weather clicks synchronously without waiting for child cleanup',async t=>{
  let parentCurrent=true;
  const s=await fixture(t,{isCurrent:()=>parentCurrent}),oldClick=nativeProps(s.button()).onClick;
  parentCurrent=false;
  await React.act(async()=>oldClick());
  assert.equal(s.calls.length,0);
  parentCurrent=true;
  await s.rerender({isCurrent:()=>false},oldClick);
  assert.equal(s.calls.length,0,'A replacement parent guard also blocks a retained handler before passive cleanup');
  await React.act(async()=>nativeProps(s.button()).onClick());
  assert.equal(s.calls.length,0);
});

test('Parent invalidation after HTTP headers prevents even reading the obsolete response body',async t=>{
  let parentCurrent=true,bodyReads=0;
  const s=await fixture(t,{isCurrent:()=>parentCurrent});await s.click();
  parentCurrent=false;
  await React.act(async()=>s.calls[0].resolve({ok:true,status:200,json(){bodyReads++;return Promise.resolve(responseData());}}));
  assert.equal(bodyReads,0);assert.doesNotMatch(s.container.textContent,/Modellstand|4[.,]3 °C/);
});

test('Parent invalidation while JSON is pending prevents old group weather from returning',async t=>{
  let parentCurrent=true;const body=deferred();
  const s=await fixture(t,{isCurrent:()=>parentCurrent});await s.click();
  await React.act(async()=>s.calls[0].resolve({ok:true,status:200,json:()=>body.promise}));
  parentCurrent=false;
  await React.act(async()=>body.resolve(responseData()));
  assert.doesNotMatch(s.container.textContent,/Modellstand|4[.,]3 °C/);
  assert.equal(s.calls.length,1);
});

test('Actual weather view discloses absent live data and carries no location or automatic provider request', () => {
  const previous = global.fetch; let requests = 0; global.fetch = () => { requests++; throw new Error('No provider access allowed'); };
  try {
    const Weather = load('components/RevierWeather.js').default;
    const html = render(React.createElement(Weather, { territory: { id: 'private', name: 'PrivateHütte', country: 'CH', boundary: { coordinates: [[[8.12345, 47.12345]]] } } }));
    assert.equal(requests, 0); assert.match(html, /Keine Live-Messung/); assert.match(html, /noopener noreferrer/);
    assert.doesNotMatch(html, /PrivateHütte|8\.12345|47\.12345|iframe|<img|<script/);
    assert.equal(new URL(html.match(/href="([^"]+)"/)[1]).search, '');
  } finally { global.fetch = previous; }
});

test('Several territory weather panels have unique accessible heading references',()=>{
  const Weather=load('components/RevierWeather.js').default;
  const html=render(React.createElement(React.Fragment,null,React.createElement(Weather,{territory,accountKey:ACCOUNT}),React.createElement(Weather,{territory:{...territory,id:'another-private'},accountKey:ACCOUNT})));
  const references=[...html.matchAll(/aria-labelledby="([^"]+)"/g)].map(match=>match[1]);
  const headings=[...html.matchAll(/<h2 id="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(references.length,2);assert.equal(new Set(references).size,2);assert.deepEqual(headings,references);
});

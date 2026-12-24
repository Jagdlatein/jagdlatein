const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..'); const pr = createRequire(path.join(root, 'package.json')); const swc = pr('next/dist/build/swc');
function load(file, overrides = {}, cache = new Map()) {
  const filename = path.join(root, file); if (cache.has(filename)) return cache.get(filename);
  if (filename.endsWith('.json')) return JSON.parse(fs.readFileSync(filename, 'utf8'));
  const mod = { exports: {} }; cache.set(filename, mod.exports);
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename, disableNextSsg: true, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2020', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  new Function('require', 'module', 'exports', code)(id => {
    if (Object.hasOwn(overrides, id)) return overrides[id];
    if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) };
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), id.endsWith('.json') ? id : id + '.js')), overrides, cache);
    return pr(id);
  }, mod, mod.exports); cache.set(filename, mod.exports); return mod.exports;
}
const now = Date.parse('2026-10-04T16:00:00Z');
const source = { id: 'test', label: 'Research source', homepage: 'https://research.example/', domains: ['research.example'], defaultTopic: 'nature' };
const item = (title, link = 'https://research.example/article', date = 'Thu, 01 Oct 2026 10:00:00 GMT') => `<item><title><![CDATA[${title}]]></title><link>${link}</link><pubDate>${date}</pubDate></item>`;
const rss = entries => `<rss version="2.0"><channel><title>Forschung</title>${entries}</channel></rss>`;
test('News accepts dated RSS and Atom only, deduplicates links and strips markup without executing it', () => {
  const { parseNewsFeed } = load('lib/jagd-news-feeds.js');
  const result = parseNewsFeed(rss(item('Studie zur Wildtierforschung <script>danger()</script> &amp; Natur') + item('Doppelte Waldstudie') + item('Neue Waldstudie', 'javascript:alert(1)') + item('Waldbericht', 'https://evil.example/a') + item('Waldstudie ohne Datum', 'https://research.example/no-date', '') + item('Waldstudie aus der Zukunft', 'https://research.example/future', 'Thu, 01 Oct 2027 10:00:00 GMT')), source, now);
  assert.equal(result.length, 1); assert.equal(result[0].title, 'Studie zur Wildtierforschung & Natur'); assert.equal(result[0].topic, 'science');
  assert.ok(!('description' in result[0]) && !('content' in result[0]));
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Gamswild beobachten</title><published>2026-10-02T10:00:00Z</published><link rel="self" href="https://evil.example/self"/><link rel="alternate" href="/gams"/></entry></feed>`;
  assert.equal(parseNewsFeed(atom, source, now)[0].url, 'https://research.example/gams');
});
test('Politics, association positions, administration and distant subjects are excluded from knowledge news', () => {
  const { classifyNews } = load('lib/jagd-news-feeds.js');
  for (const title of ['Jagdpolitik im Wald', 'Ministerin besucht die Wald-Forschung', 'Neue Jagdgesetz-Novelle', 'Partei fordert mehr Jagd', 'Neue Waldschutzverordnung', 'Verbandsposition zur Natur', 'Stellenangebot: Wildtierforschung', 'Korea: Waldwissen', 'Geparden und genetische Forschung']) assert.equal(classifyNews(title), null, title);
  assert.equal(classifyNews('Wildtiere beobachten', 'Die Regierung fordert neue Maßnahmen.'), null);
  assert.equal(classifyNews('Tagesspiegel zählt Thomas Hildebrandt zu den 100 wichtigsten Köpfen der Berliner Wissenschaft', 'Wildtierforschung an Arten und Lebensräumen', 'science'), null);
  for (const title of ['Forstministerin stellt neue Waldstrategie vor', 'Bundesregierung beschließt mehr Schutz für Wildtiere', 'Bundesministerin besucht Wildtierforschung']) assert.equal(classifyNews(title), null, title);
  assert.equal(classifyNews('Studie zu Wildtieren und ihren Lebensräumen'), 'science');
  assert.equal(classifyNews('Gamswild erkennen'), 'hunting'); assert.equal(classifyNews('Waldränder aufwerten'), 'nature');
  assert.equal(classifyNews('Wildtiere sicher immobilisieren', '', 'science'), 'science');
  assert.equal(classifyNews('Hirschkäfer im Wald beobachten'), 'nature');
});
test('XML declarations cannot load entities and malformed, deeply nested or oversized feeds fail closed', () => {
  const { parseNewsFeed, NEWS_MAX_BYTES, trustedNewsUrl } = load('lib/jagd-news-feeds.js');
  assert.throws(() => parseNewsFeed('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///private">]>' + rss(item('Wald &x;')), source, now));
  assert.throws(() => parseNewsFeed('<rss><channel><item></rss>', source, now));
  assert.throws(() => parseNewsFeed('<rss>' + '<x>'.repeat(50) + '</x>'.repeat(50) + '</rss>', source, now));
  assert.throws(() => parseNewsFeed('a'.repeat(NEWS_MAX_BYTES + 1), source, now));
  for (const url of ['', 'https://research.example.evil.example/a', 'https://research.example@evil.example/a', 'https://research.example:8080/a', 'http://research.example/a']) assert.equal(trustedNewsUrl(url, source), null, url);
  assert.equal(trustedNewsUrl('https://research.example/a?utm_source=tracking#foo', source), 'https://research.example/a');
  assert.equal(trustedNewsUrl('http://research.example/a', { ...source, upgradeHttp: true }), 'https://research.example/a');
});
test('Verified HTML adapters read article cards, preserve winter dates and reject a changed source structure', () => {
  const { parseNewsHtml } = load('lib/jagd-news-feeds.js');
  const izw = `<div class="layout_latest arc_5 block"><p><time datetime="2026-09-10T11:00:00+02:00">10.09.2026</time></p><h2><a href="/research">Studie zu Wildtieren</a></h2></div><a href="/unrelated">Waldstudie</a>`;
  assert.equal(parseNewsHtml(izw, { ...source, format: 'izw-html' }, now).length, 1);
  const vetmed = `<div class="col-md-4 news-list-item article-0"><time>01.12.2025</time><a class="news-headline-link" title="Wildtiere" href="/wild">Wildtiere sicher beobachten</a></div>`;
  const result = parseNewsHtml(vetmed, { ...source, format: 'vetmed-html' }, now);
  assert.equal(load('lib/news-catalog.js').formatNewsDate(result[0].publishedAt), '01.12.2025');
  assert.throws(() => parseNewsHtml('<h2>News redesigned</h2>', { ...source, format: 'izw-html' }, now));
});

test('HTML calendar dates are visible in the morning while future days and future exact times stay excluded', () => {
  const { parseNewsHtml } = load('lib/jagd-news-feeds.js');
  const morning = Date.parse('2026-10-18T08:00:00Z');
  const card = (date, id) => `<div class="news-list-item"><time datetime="${date}"></time><a class="news-headline-link" href="/${id}">Neue Studie zu Wildtieren</a></div>`;
  const html = card('18.10.2026', 'today') + card('2026-10-18', 'iso-day') + card('19.10.2026', 'tomorrow')
    + card('31.02.2026', 'invalid') + card('2026-10-18T08:00:01Z', 'future-second') + card('2026-10-18T08:00:00Z', 'exact');
  const result = parseNewsHtml(html, { ...source, format: 'vetmed-html' }, morning);
  assert.deepEqual(new Set(result.map(item => item.url)), new Set(['https://research.example/today', 'https://research.example/iso-day', 'https://research.example/exact']));
  assert.equal(result.find(item => item.url.endsWith('/today')).publishedDate, '2026-10-18');
  assert.equal(result.find(item => item.url.endsWith('/iso-day')).publishedDate, '2026-10-18');
  assert.ok(!Object.hasOwn(result.find(item => item.url.endsWith('/exact')), 'publishedDate'));

  const swarovski = { ...source, format: 'swarovski-html' };
  const press = (date, id) => `<a href="https://research.example/at/de/jagd/press-releases/${id}">Neues Fernglas ${date}</a>`;
  const products = parseNewsHtml(press('18. Oktober 2026', 'today') + press('19. Oktober 2026', 'future'), swarovski, morning);
  assert.equal(products.length, 1);
  assert.equal(products[0].publishedDate, '2026-10-18');
});

test('Publication precision follows the DACH civil day across summer, winter and invalid calendar values', () => {
  const { isNewsPublicationCurrent } = load('lib/news-publication-date.js');
  const day = value => ({ publishedDate: value, publishedAt: `${value}T12:00:00Z` });
  for (const [current, today, tomorrow] of [
    ['2026-06-01T22:30:00Z', '2026-06-02', '2026-06-03'],
    ['2026-01-01T23:30:00Z', '2026-01-02', '2026-01-03'],
    ['2026-03-28T23:30:00Z', '2026-03-29', '2026-03-30'],
    ['2026-10-24T22:30:00Z', '2026-10-25', '2026-10-26'],
  ]) {
    assert.equal(isNewsPublicationCurrent(day(today), Date.parse(current)), true, current);
    assert.equal(isNewsPublicationCurrent(day(tomorrow), Date.parse(current)), false, current);
  }
  assert.equal(isNewsPublicationCurrent(day('2026-06-02'), Date.parse('2026-06-01T21:59:59Z')), false);
  assert.equal(isNewsPublicationCurrent(day('2026-01-02'), Date.parse('2026-01-01T22:59:59Z')), false);
  const current = Date.parse('2026-10-18T08:00:00Z');
  for (const invalid of [day('2026-02-30'), day('2026-02-29'), day('2025-01-01'), { ...day('2026-10-18'), publishedDate: null }, { ...day('2026-10-18'), publishedAt: '2026-10-19T12:00:00Z' }]) assert.equal(isNewsPublicationCurrent(invalid, current), false);
  assert.equal(isNewsPublicationCurrent({ publishedAt: '2026-10-18T08:00:00Z' }, current), true);
  assert.equal(isNewsPublicationCurrent({ publishedAt: '2026-10-18T08:00:01Z' }, current), false);
  assert.equal(isNewsPublicationCurrent({ publishedAt: '2026-10-18T12:00:00Z' }, current), false, 'An old noon timestamp is never guessed to be a date-only publication');
});

test('Server assembly and saved initial news preserve date-only eligibility without admitting future entries', async () => {
  const { newsSources } = load('lib/news-catalog.js');
  const morning = Date.parse('2026-10-18T08:00:00Z');
  const rows = [
    { id: 'today', url: 'https://research.example/today', publishedDate: '2026-10-18', publishedAt: '2026-10-18T12:00:00Z' },
    { id: 'tomorrow', url: 'https://research.example/tomorrow', publishedDate: '2026-10-19', publishedAt: '2026-10-19T12:00:00Z' },
    { id: 'future-time', url: 'https://research.example/future-time', publishedAt: '2026-10-18T08:00:01Z' },
    { id: 'exact', url: 'https://research.example/exact', publishedAt: '2026-10-18T08:00:00Z' },
  ];
  const snapshot = { fetchedAt: '2026-10-18T07:00:00Z', items: rows };
  const server = load('lib/jagd-news-server.js', {
    'next/cache': { unstable_cache: fn => fn },
    './jagd-news-feeds': { fetchNewsSource: async () => { throw new Error('offline'); } },
    './jagd-news-fallback.json': { [newsSources[0].id]: snapshot },
  });
  const first = server.getInitialJagdNews(morning);
  assert.deepEqual(first.items.map(item => item.id), ['today', 'exact']);
  assert.equal(first.latestPublishedDate, '2026-10-18');
  assert.equal(first.sources[0].lastPublishedDate, '2026-10-18');
  assert.equal(first.sources[0].fetchedAt, snapshot.fetchedAt);
  assert.equal(first.sources[0].status, 'fallback');
  const collected = await server.collectJagdNews(async value => value.id === newsSources[0].id ? snapshot : { items: [], fetchedAt: snapshot.fetchedAt }, morning);
  assert.deepEqual(collected.items.map(item => item.id), ['today', 'exact']);
  const originalNow = Date.now; Date.now = () => morning;
  try {
    const fallback = await server.getJagdNews();
    assert.deepEqual(fallback.items.map(item => item.id), ['today', 'exact']);
    assert.equal(fallback.sources[0].fetchedAt, snapshot.fetchedAt);
    assert.equal(fallback.sources[0].status, 'fallback');
  } finally { Date.now = originalNow; }
});
test('Fetching is bounded and does not follow feed redirects or save transport errors as successes', async () => {
  const { fetchNewsSource, NEWS_MAX_BYTES } = load('lib/jagd-news-feeds.js'); let observed;
  const snapshot = await fetchNewsSource({ ...source, feed: 'https://research.example/rss' }, { now: () => now, fetchImpl: async (url, options) => { observed = { url, options }; return new Response(rss(item('Studie zu Wildtieren'))); } });
  assert.equal(observed.options.redirect, 'error'); assert.equal(snapshot.fetchedAt, new Date(now).toISOString()); assert.equal(snapshot.items.length, 1);
  await assert.rejects(() => fetchNewsSource(source, { fetchImpl: async () => new Response('failed', { status: 503 }) }));
  await assert.rejects(() => fetchNewsSource(source, { fetchImpl: async () => new Response('a'.repeat(NEWS_MAX_BYTES + 1)) }));
});
test('News refreshes in a new 15-minute window; failures preserve truthful dates while other countries keep updating', async () => {
  const { newsSources, newsRefreshSeconds } = load('lib/news-catalog.js'); let time = now; let calls = 0; const fails = new Set();
  const cache = { unstable_cache(fn, keys) { const values = new Map(); return async (...args) => { const key = JSON.stringify(args); if (!values.has(key)) values.set(key, await fn(...args)); return values.get(key); }; } };
  const server = load('lib/jagd-news-server.js', { 'next/cache': cache, './jagd-news-feeds': { fetchNewsSource: async source => { calls++; if (fails.has(source.id)) throw new Error('offline'); return { fetchedAt: new Date(time).toISOString(), items: [{ id: source.id, title: 'Forschung im Wald', url: source.homepage, publishedAt: new Date(now - 3600000).toISOString(), sourceId: source.id, sourceLabel: source.label, topic: 'science' }] }; } } });
  const originalNow = Date.now; Date.now = () => time;
  try {
    const first = await server.getJagdNews(); await server.getJagdNews(); assert.equal(calls, newsSources.length); assert.equal(first.sources.length, newsSources.length);
    time += newsRefreshSeconds * 1000; const second = await server.getJagdNews(); assert.equal(calls, newsSources.length * 2); assert.ok(second.sources.every(s => s.fetchedAt === new Date(time).toISOString()));
    const oldDate = second.sources[0].fetchedAt; fails.add(newsSources[0].id); time += newsRefreshSeconds * 1000;
    const third = await server.getJagdNews(); assert.equal(third.sources[0].status, 'fallback'); assert.equal(third.sources[0].fetchedAt, oldDate); assert.equal(third.sources[1].status, 'ok');
    const mixed = await server.collectJagdNews(async source => { if (source.id === newsSources[0].id) throw new Error('offline'); return { items: [], fetchedAt: new Date(time).toISOString() }; }, time);
    assert.equal(mixed.sources[0].status, 'unavailable'); assert.equal(mixed.sources[0].fetchedAt, null); assert.equal(mixed.sources[1].status, 'ok');
  } finally { Date.now = originalNow; }
});
test('Discovery finds topics and sources; the public API accepts no requested feed URL and page access stays scoped', async () => {
  const { filterNewsItems, newsSources } = load('lib/news-catalog.js');
  const items = [{ title: 'Gämse im Wald', sourceLabel: 'Schweizerische Vogelwarte', topic: 'science', sourceId: 'vogelwarte' }, { title: 'Waldränder', sourceLabel: 'BFW', topic: 'nature', sourceId: 'bfw' }];
  assert.equal(filterNewsItems(items, { query: 'Gaemse' }).length, 1); assert.equal(filterNewsItems(items, { topic: 'nature', source: 'bfw' }).length, 1);
  assert.ok(['DE', 'AT', 'CH'].every(country => newsSources.some(source => source.country === country)));
  let invoked = 0; const route = load('app/api/news/route.js', { '../../../lib/jagd-news-server': { getJagdNews: async () => { invoked++; return { items: [], sources: [] }; } } });
  const response = await route.GET(new Request('https://jagdlatein.example/api/news?feed=http://169.254.169.254/'));
  assert.equal(response.status, 200); assert.equal(invoked, 1); assert.match(response.headers.get('cache-control'), /s-maxage=60/);
  const { middleware } = load('middleware.js', { './lib/account-session-edge': { JL_ACCOUNT_COOKIE: 'jl_account', readAccountSessionEdge: async () => null } });
  const request = pathname => ({ url: 'https://jagdlatein.example' + pathname, nextUrl: new URL('https://jagdlatein.example' + pathname), cookies: { get: () => undefined } });
  assert.equal((await middleware(request('/news'))).status, 200); assert.equal((await middleware(request('/news/private'))).status, 307);
});
test('Homepage shows three linked real headlines with separate publication dates and source retrieval times', () => {
  const React = pr('react'); const ssr = pr('react-dom/server');
  const links = { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
  const HomeNews = load('components/HomeNews.js', { 'next/link': links }).default;
  const sources = load('lib/news-catalog.js').newsSources; const initialNews = { generatedAt: new Date(now).toISOString(), latestPublishedAt: new Date(now - 3600000).toISOString(), sources: sources.map(s => ({ ...s, status: 'ok', fetchedAt: new Date(now).toISOString() })), items: Array.from({ length: 5 }, (_, i) => ({ id: String(i), title: 'Wildtierforschung ' + i, url: sources[i].homepage, sourceLabel: sources[i].label, sourceId: sources[i].id, publishedAt: new Date(now - 3600000).toISOString(), topic: 'science' })) };
  const html = ssr.renderToStaticMarkup(React.createElement(HomeNews, { initialNews }));
  assert.equal((html.match(/<article/g) || []).length, 3); assert.match(html, /Veröffentlicht:/); assert.match(html, /Quelle abgerufen:/); assert.match(html, /href="\/news"/); assert.ok(!html.includes('Wildtierforschung 4'));
});

test('Homepage renders dated saved news without waiting for or invoking external source requests', async () => {
  let fetches = 0;
  const server = load('lib/jagd-news-server.js', {
    'next/cache': { unstable_cache: fn => fn },
    './jagd-news-feeds': { fetchNewsSource: () => { fetches++; return new Promise(() => {}); } },
  });
  const now = Math.max(...Object.values(load('lib/jagd-news-fallback.json')).map(value => Date.parse(value.fetchedAt))) + 60000;
  const seed = server.getInitialJagdNews(now);
  assert.equal(fetches, 0);
  assert.equal(seed.refreshPending, true);
  assert.equal(seed.items.length, 3);
  assert.ok(seed.sources.some(snapshot => snapshot.fetchedAt && snapshot.status === 'fallback'));
  for (const entry of seed.items) {
    assert.ok(Date.parse(entry.publishedAt) <= now && Date.parse(entry.publishedAt) >= now - 366 * 86400000);
    assert.notEqual(seed.sources.find(snapshot => snapshot.id === entry.sourceId).fetchedAt, seed.generatedAt);
  }
  assert.equal(server.getInitialJagdNews(Date.parse('2030-01-01T00:00:00Z')).items.length, 0);
  const page = load('pages/index.js', {
    'next/head': () => null, 'next/link': () => null,
    '../lib/account-access': { readRequestAccountSession: req => req.testSession || null },
    '../lib/jagd-news-server': { getInitialJagdNews: () => seed, getJagdNews: () => { throw new Error('Homepage must not request live feeds'); } },
    '../components/AppIcon': () => null, '../components/HomeNews': () => null, '../components/CommunityInvite': () => null,
    '../lib/offline-learning': {}, '../lib/daily-review': {}, '@capacitor/core': {}, '@capacitor/push-notifications': {},
  });
  const signedOut = await page.getServerSideProps({ req: {} });
  const signedIn = await page.getServerSideProps({ req: { testSession: { email: 'account@example.test' } } });
  assert.equal(signedOut.props.loggedIn, false);
  assert.equal(signedIn.props.loggedIn, true);
  assert.equal(signedOut.props.initialNews, seed);
  assert.equal(fetches, 0);
  const React = pr('react');
  const markup = pr('react-dom/server').renderToStaticMarkup(React.createElement(load('components/HomeNews.js', { 'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) } }).default, { initialNews: seed }));
  assert.match(markup, /Gespeicherte Meldungen sind bereits sichtbar/);
  assert.doesNotMatch(markup, /derzeit kein erfolgreicher neuer Abruf/);
});

function newsHookHarness(initialNews, options) {
  let cursor = 0; const slots = []; const pending = [];
  const React = pr('react');
  const changed = (old, deps) => !old || !deps || deps.some((dep, index) => !Object.is(dep, old.deps?.[index]));
  const hooks = { ...React,
    useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useRef(initial) { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
    useCallback(fn, deps) { const index = cursor++; if (changed(slots[index], deps)) slots[index] = { value: fn, deps }; return slots[index].value; },
    useEffect(fn, deps) { const index = cursor++; const old = slots[index]; if (changed(old, deps)) { slots[index] = { deps, cleanup: old?.cleanup }; pending.push(() => { slots[index].cleanup?.(); slots[index].cleanup = fn(); }); } },
  };
  const hook = load('components/JagdNews.js', { react: hooks }).useJagdNews;
  return {
    render() { cursor = 0; const result = hook(initialNews, options); while (pending.length) pending.shift()(); return result; },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
}

test('Homepage refreshes after first paint, skips hidden background work and aborts without erasing saved headlines', async () => {
  const originals = { fetch: global.fetch, document: global.document, setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, setInterval: global.setInterval, clearInterval: global.clearInterval };
  const timeouts = new Map(); const intervals = new Map(); const listeners = new Map(); let sequence = 0; let requests = 0; let release; let signal;
  global.document = { visibilityState: 'visible', addEventListener: (event, listener) => listeners.set(event, listener), removeEventListener: event => listeners.delete(event) };
  global.setTimeout = (callback, delay) => { const id = ++sequence; timeouts.set(id, { callback, delay }); return id; };
  global.clearTimeout = id => timeouts.delete(id);
  global.setInterval = (callback, delay) => { const id = ++sequence; intervals.set(id, { callback, delay }); return id; };
  global.clearInterval = id => intervals.delete(id);
  global.fetch = (url, options) => { assert.equal(url, '/api/news'); requests++; signal = options.signal; return new Promise(resolve => { release = resolve; }); };
  const initialNews = { generatedAt: new Date().toISOString(), refreshPending: true, sources: [], items: [{ id: 'saved' }] };
  const harness = newsHookHarness(initialNews, { refreshOnMount: true });
  try {
    assert.equal(harness.render().news.items[0].id, 'saved');
    assert.equal(requests, 0);
    const scheduled = [...timeouts.values()].find(timer => timer.delay === 1000);
    assert.ok(scheduled, 'Initial refresh must not wait 15 minutes');
    global.document.visibilityState = 'hidden'; scheduled.callback(); assert.equal(requests, 0);
    global.document.visibilityState = 'visible'; listeners.get('visibilitychange')(); assert.equal(requests, 1);
    listeners.get('visibilitychange')(); assert.equal(requests, 1, 'Visibility events share one pending request');
    release(new Response('unavailable', { status: 503 }));
    await new Promise(resolve => setImmediate(resolve));
    const failed = harness.render();
    assert.equal(failed.refreshError, true); assert.equal(failed.news.items[0].id, 'saved');
    listeners.get('visibilitychange')(); assert.equal(requests, 2);
    harness.unmount(); assert.equal(signal.aborted, true); assert.equal(intervals.size, 0); assert.equal(listeners.size, 0);
    release(new Response('{}')); await new Promise(resolve => setImmediate(resolve));
  } finally { harness.unmount(); Object.assign(global, originals); }
});

test('News retries saved or unavailable sources promptly, waits while hidden, and keeps the normal interval after recovery', async () => {
  const originals = { fetch: global.fetch, document: global.document, setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, setInterval: global.setInterval, clearInterval: global.clearInterval };
  const timeouts = new Map(); const intervals = new Map(); const listeners = new Map(); let sequence = 0; let requests = 0; let release;
  global.document = { visibilityState: 'visible', addEventListener: (event, listener) => listeners.set(event, listener), removeEventListener: event => listeners.delete(event) };
  global.setTimeout = (callback, delay) => { const id = ++sequence; timeouts.set(id, { callback, delay }); return id; };
  global.clearTimeout = id => timeouts.delete(id);
  global.setInterval = (callback, delay) => { const id = ++sequence; intervals.set(id, { callback, delay }); return id; };
  global.clearInterval = id => intervals.delete(id);
  global.fetch = () => { requests++; return new Promise(resolve => { release = resolve; }); };
  const stamp = new Date().toISOString();
  const fresh = { generatedAt: stamp, items: [{ id: 'recent', sourceId: 'lwf', url: 'https://www.lwf.bayern.de/news', publishedAt: stamp }], sources: load('lib/news-catalog.js').newsSources.map(({ id }) => ({ id, fetchedAt: stamp, status: 'ok', stale: false })) };
  const cases = [
    { ...fresh, sources: [{ id: 'source', status: 'fallback' }] },
    { ...fresh, sources: [{ id: 'source', status: 'unavailable' }] },
    { ...fresh, sources: [{ id: 'source', status: 'ok', stale: true }] },
    { ...fresh, refreshPending: true },
  ];
  let harness;
  try {
    for (const initialNews of cases) {
      timeouts.clear(); intervals.clear(); listeners.clear(); const before = requests;
      harness = newsHookHarness(initialNews);
      assert.equal(harness.render().news, initialNews);
      assert.equal(requests, before, 'Rendering must not block on source requests');
      const first = [...timeouts.values()].find(timer => timer.delay === 1000);
      assert.ok(first, 'Saved or unavailable sources must not wait another 15 minutes');
      global.document.visibilityState = 'hidden'; first.callback();
      assert.equal(requests, before, 'The early timer must not load a hidden tab');
      assert.equal([...intervals.values()][0].delay, 15 * 60 * 1000);
      global.document.visibilityState = 'visible'; listeners.get('visibilitychange')(); listeners.get('visibilitychange')();
      assert.equal(requests, before + 1, 'Returning to a stale tab starts one shared request');
      release(new Response(JSON.stringify(fresh))); await new Promise(resolve => setImmediate(resolve));
      assert.equal(harness.render().news.items[0].id, 'recent');
      listeners.get('visibilitychange')();
      assert.equal(requests, before + 1, 'A fresh successful response must not refetch on every focus');
      harness.unmount(); harness = null;
    }
    timeouts.clear(); intervals.clear(); listeners.clear(); const before = requests;
    harness = newsHookHarness(fresh); harness.render();
    assert.ok([...timeouts.values()].every(timer => timer.delay > 1000), 'A fresh successful feed keeps its normal refresh schedule');
    assert.equal(requests, before);
  } finally { harness?.unmount(); Object.assign(global, originals); }
});

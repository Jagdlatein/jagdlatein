const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const React = local('react');
const el = React.createElement;
const load = createLoader({
  'next/head': { __esModule: true, default: () => null },
  'next/link': { __esModule: true, default: ({ href, children }) => el('a', { href: typeof href === 'string' ? href : href.pathname }, children) },
});
const { default: News, updatedNews } = load('components/JagdNews.js');
const { homeHeadlines, filterNewsItems, newsSources, newsRefreshSeconds } = load('lib/news-catalog.js');
const at = '2026-12-24T12:00:35.000Z';
const past = '2026-12-24T12:00:00.000Z';
const byId = id => newsSources.find(source => source.id === id);
function article(id, time, title = id) {
  const source = byId(id);
  return { id: title, sourceId: id, title, publishedAt: time, sourceLabel: source.label, url: source.homepage + encodeURIComponent(title), topic: source.defaultTopic };
}
const fixture = (items, time = at) => ({
  generatedAt: time, items, sources: newsSources.map(({ id, label }) => ({ id, label, status: 'ok', fetchedAt: time, stale: false })),
});

test('The linked start selection balances three countries and preserves the newest editorial order', () => {
  const news = fixture(['waldwissen', 'waldkauz', 'wsl', 'vogelwarte', 'lwf', 'jagdfakten'].map(id => article(id, past)));
  assert.deepEqual(homeHeadlines(news).map(row => row.sourceId), ['wsl', 'lwf', 'jagdfakten']);
  news.sources.find(s => s.id === 'wsl').stale = true;
  assert.deepEqual(homeHeadlines(news).map(row => row.sourceId), ['vogelwarte', 'lwf', 'jagdfakten']);
  const partial = fixture(news.items.slice(0, 4));
  assert.equal(homeHeadlines(partial).length, 3);
  assert.equal(homeHeadlines(fixture([])).length, 0);
  const html = local('react-dom/server').renderToStaticMarkup(el(load('components/HomeNews.js').default, { initialNews: news }));
  const root = JSDOM.fragment(html);
  assert.equal(root.querySelectorAll('article').length, 3);
  assert.deepEqual([...root.querySelectorAll('article .country')].map(n => n.textContent), ['Schweiz', 'Deutschland', 'Österreich']);
  assert.equal(root.querySelectorAll('article .country svg').length, 3);
  assert.ok(root.querySelector('.homeIcon svg'));
});

test('The dated saved set matches all current sources and gives a balanced offline start', () => {
  const data = load('lib/jagd-news-fallback.json');
  assert.deepEqual(Object.keys(data).sort(), newsSources.map(source => source.id).sort());
  for (const [id, snapshot] of Object.entries(data)) {
    assert.ok(Number.isFinite(Date.parse(snapshot.fetchedAt)));
    for (const item of snapshot.items) {
      assert.equal(item.sourceId, id);
      assert.equal(item.sourceLabel, byId(id).label);
      assert.equal(new URL(item.url).protocol, 'https:');
      assert.ok(byId(id).domains.some(domain => new URL(item.url).hostname === domain || new URL(item.url).hostname.endsWith('.' + domain)));
    }
  }
  const server = createLoader({ 'next/cache': { unstable_cache: fn => fn } })('lib/jagd-news-server.js');
  const initial = server.getInitialJagdNews(Math.max(...Object.values(data).map(source => Date.parse(source.fetchedAt))) + 60000);
  assert.deepEqual(initial.items.map(item => byId(item.sourceId).country).sort(), ['AT', 'CH', 'DE']);
  assert.ok(initial.sources.every(source => source.status === 'fallback'));
});

test('Countries come from the publisher and combine with topics, searches and exact source IDs', () => {
  const items = [article('wsl', past, 'Gämse'), article('jagdfakten', past, 'Gaemse'), article('waldwissen', past, 'Gämse im Wald')];
  items[2].country = 'AT';
  assert.deepEqual(filterNewsItems(items, { country: 'AT', topic: 'science', query: 'Gämse' }), [items[1]]);
  assert.deepEqual(filterNewsItems(items, { country: 'CH', source: 'jagdfakten' }), []);
  assert.deepEqual(filterNewsItems(items, { country: 'DE' }), []);
  assert.deepEqual(filterNewsItems(items, { query: 'gaemse' }), items);
  assert.equal(newsRefreshSeconds, 900);
});

test('An older server reply cannot roll back the date, status, or recent headlines, even across a catalogue change', () => {
  const prev = fixture([article('wsl', '2026-12-24T12:00:20.000Z'), article('bfw', past)]);
  Object.assign(prev.sources.find(s => s.id === 'bfw'), { status: 'fallback', stale: true });
  const old = fixture([{ sourceId: 'leica', url: 'https://leica-hunting-blog.com/' }, article('bfw', past, 'old')], past);
  old.sources = old.sources.filter(s => s.id !== 'wsl').concat({ id: 'leica', status: 'ok', fetchedAt: past });
  const result = updatedNews(prev, old);
  assert.equal(result.generatedAt, at);
  assert.deepEqual(result.items.map(item => item.id), ['wsl', 'bfw']);
  assert.equal(result.latestPublishedAt, prev.items[0].publishedAt);
  for (const key of ['bfw', 'wsl']) assert.equal(result.sources.find(s => s.id === key).status, 'fallback');
  assert.equal(result.sources.some(s => s.id === 'leica'), false);
  assert.throws(() => updatedNews(prev, { generatedAt: at, items: [], sources: [] }));
  assert.throws(() => updatedNews(prev, fixture([{ ...article('wsl', at), url: byId('izw').homepage }])));
});

test('Only unexpired headlines survive an outage. The partial homepage never displaces a full successful feed', () => {
  const prev = fixture([article('wsl', past), article('lwf', '2024-01-01T00:00:00.000Z')]);
  const outage = fixture([article('jagdfakten', at)]);
  for (const row of outage.sources.filter(s => ['wsl','lwf'].includes(s.id))) Object.assign(row, { fetchedAt: null, status: 'unavailable' });
  assert.deepEqual(updatedNews(prev, outage).items.map(item => item.id), ['jagdfakten', 'wsl']);
  const seed = { ...prev, refreshPending: true };
  assert.deepEqual(updatedNews(seed, fixture([article('wsl', past,'one'), article('wsl', past,'two')], past)).items.map(i => i.id), ['one', 'two']);
});

test('Real country buttons switch in place, reset pagination, constrain sources and keep the current selection on refresh', async t => {
  const dom = new JSDOM('<main id="app"></main>', { url: 'https://example.invalid/news', pretendToBeVisual: true });
  const original = { window: global.window, document: global.document, fetch: global.fetch, IS_REACT_ACT_ENVIRONMENT: global.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(global, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('app');
  const root = local('react-dom/client').createRoot(container);
  let mounted = true;
  t.after(async () => {
    if (mounted) await React.act(() => root.unmount());
    dom.window.close(); Object.assign(global, original);
  });
  const current = new Date().toISOString();
  const data = fixture([...Array.from({ length: 14 }, (_, i) => article('lwf', current, 'Wald ' + i)), article('jagdfakten', current), article('vogelwarte', current)], current);
  const operations = [];
  global.fetch = (url, { signal }) => new Promise(resolve => operations.push({ url, signal, resolve }));
  const render = value => React.act(() => root.render(el(React.StrictMode, null, el(News, { initialNews: value }))));
  const click = target => React.act(() => target.click());
  const region = code => [...container.querySelectorAll('.regions button')].find(b => b.querySelector('span').textContent === code);
  await render(data);
  assert.equal(operations.length, 0);
  assert.equal(container.querySelectorAll('article').length, 12);
  await click(container.querySelector('nav button:last-child'));
  assert.match(container.querySelector('.results').textContent, /Seite 2/);
  await click(region('CH'));
  assert.equal(region('CH').getAttribute('aria-pressed'), 'true');
  assert.equal(container.querySelectorAll('article').length, 1);
  assert.equal(container.querySelector('article h3').textContent, 'vogelwarte');
  const refinements = container.querySelector('details.moreFilters');
  assert.ok(!refinements.open);
  await click(refinements.querySelector('summary'));
  assert.ok(refinements.open);
  const source = container.querySelectorAll('select')[1];
  assert.deepEqual([...source.options].map(o => o.value), ['all', 'vogelwarte', 'wsl']);
  await React.act(() => { source.value = 'wsl'; source.dispatchEvent(new window.Event('change', { bubbles: true })); });
  assert.equal(container.querySelectorAll('article').length, 0);
  assert.match(container.textContent, /gemeinsame DACH-Quellen/);
  assert.match(refinements.querySelector('summary').textContent, /1 aktiv/);
  await click(region('AT'));
  assert.equal(source.value, 'all');
  assert.equal(container.querySelector('article h3').textContent, 'jagdfakten');
  await click(container.querySelector('.toolbar button'));
  assert.equal(operations[0].url, '/api/news');
  await React.act(async () => operations[0].resolve(Response.json(fixture([article('bfw', current, 'Neu')], current))));
  assert.equal(container.querySelector('article h3').textContent, 'Neu');
  assert.equal(region('AT').getAttribute('aria-pressed'), 'true');
  await click(container.querySelector('.filterRow button'));
  assert.equal(region('Alle').getAttribute('aria-pressed'), 'true');
  await click(container.querySelector('.toolbar button'));
  await render({ ...data, refreshPending: true });
  assert.ok(operations[1].signal.aborted);
  await React.act(() => window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: false })));
  assert.equal(operations.length, 2);
  await React.act(() => window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true })));
  assert.equal(operations.length, 3);
  await React.act(async () => operations[1].resolve(Response.json(fixture([], current))));
  assert.ok(container.querySelector('.toolbar button').disabled);
  assert.equal(container.querySelectorAll('article').length, 12);
  await React.act(async () => operations[2].resolve(new Response('', { status: 503 })));
  assert.match(container.textContent, /Abruf fehlgeschlagen/);
  await React.act(() => window.dispatchEvent(new window.Event('online')));
  assert.equal(operations.length, 4);
  await React.act(() => root.unmount());
  mounted = false;
  assert.ok(operations[3].signal.aborted);
  window.dispatchEvent(new window.Event('online'));
  assert.equal(operations.length, 4);
});

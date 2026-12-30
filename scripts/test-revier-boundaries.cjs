const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const key = '11111111-1111-4111-8111-111111111111';
const boundary = () => ({ type: 'Polygon', coordinates: [[[8.4,47.3],[8.5,47.3],[8.5,47.4],[8.4,47.4],[8.4,47.3]]] });
const feature = (id = 1, geometry = boundary()) => ({ type: 'Feature', properties: { revnr: id, reviername: `Revier ${id}`, jagdbeznr: 1, jagdbezirk: 'Amt' }, geometry });
const collection = features => ({ type: 'FeatureCollection', numberMatched: features.length, features });
const response = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const zhCatalogue = (count = 1, first = 1) => ({
  './revier-zurich-catalogue.json': Array.from({ length: count }, (_, i) => [String(first + i), 'Revier ' + (first + i), 1]),
});
const api = (count, first) => createLoader(zhCatalogue(count, first))('lib/revier-boundaries-server.js');
test('selection accepts only one valid jurisdiction and numeric territory ID, never an external URL', () => {
  const a = api();
  assert.deepEqual(a.validateBoundarySelection(new URLSearchParams({ country: 'CH', region: 'ZH', id: '1' })), { country: 'CH', region: 'ZH', id: '1' });
  for (const query of ['country=CH&region=ZH&url=https://bad.invalid', 'country=CH&region=ZH&region=BE', 'country=CH&region=ZH&id=', 'country=CH&region=ZH&id=1&id=2', 'country=CH&region=BW', 'country=CH&region=ZH&id=../']) assert.throws(() => a.validateBoundarySelection(new URLSearchParams(query)), { code: 'INVALID_REVIER_BOUNDARY' });
});
test('known complete counts are mandatory; missing optional numberReturned matches actual WFS contract', () => {
  const a = api(), valid = collection([feature()]);
  const counts = a.parseOfficialBoundaries(valid, '2026-12-30T12:00:00Z').completeness;
  assert.equal(counts.complete, true); assert.equal(counts.numberReturned, null); assert.equal(counts.featureCount, 1);
  for (const value of [{ ...valid, numberMatched: undefined }, { ...valid, numberMatched: 'unknown' }, { ...valid, numberMatched: '1' }, { ...valid, numberMatched: 2 }, { ...valid, numberReturned: '1' }, { ...valid, numberReturned: 0 }, { ...valid, next: 'https://maps.zh.ch/page2' }, { ...valid, links: [{ rel: 'next', href: 'https://maps.zh.ch/page2' }] }, { ...valid, links: [{ rel: 'http://www.opengis.net/def/rel/ogc/1.0/next', href: 'page2' }] }]) assert.throws(() => a.parseOfficialBoundaries(value, ''), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
});
test('duplicate identifiers and malformed names reject the entire catalogue instead of dropping records', () => {
  const a = api();
  assert.throws(() => a.parseOfficialBoundaries(collection([feature(1), feature(1)]), ''), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  const bad = feature(); bad.properties.reviername = 'bad\u0000name';
  assert.throws(() => a.parseOfficialBoundaries(collection([bad]), ''), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
});
test('valid holes and multipart geometries remain exact while outside holes are never partly returned', () => {
  const a = api(4), hole = boundary(); hole.coordinates.push([[8.41,47.31],[8.42,47.31],[8.42,47.32],[8.41,47.31]]);
  const multi = { type: 'MultiPolygon', coordinates: [boundary().coordinates] }, outside = boundary();
  outside.coordinates.push([[9,48],[9.1,48],[9.1,48.1],[9,48]]);
  const result = a.parseOfficialBoundaries(collection([feature(1), feature(2, hole), feature(3, multi), feature(4, outside)]), '2026-12-30T12:00:00Z');
  assert.equal(result.completeness.featureCount, 4); assert.equal(result.completeness.ready, 3); assert.equal(result.completeness.unsupported, 1);
  assert.deepEqual(result.entries.find(x => x.id === '2').boundary, hole); assert.deepEqual(result.entries.find(x => x.id === '3').boundary, multi);
  assert.equal(result.entries.find(x => x.id === '4').boundary, null);
});
test('budgeted sweep accepts large simple catalogues without assuming every edge intersects every other edge', () => {
  const ring = Array.from({ length: 999 }, (_, i) => [8.5 + Math.cos(i / 999 * Math.PI * 2) * .1, 47.4 + Math.sin(i / 999 * Math.PI * 2) * .1]); ring.push(ring[0]);
  const features = Array.from({ length: 51 }, (_, i) => feature(i + 1, { type: 'Polygon', coordinates: [ring] }));
  const result = api(51).parseOfficialBoundaries(collection(features), '2026-12-30T12:00:00.000Z');
  assert.equal(result.completeness.ready, 51); assert.equal(result.completeness.unsupported, 0);
  assert.deepEqual(result.entries[0].boundary.coordinates[0], ring);
});
test('HTTP requests use one fixed WFS URL, longitude/latitude CRS and redirect refusal', async () => {
  const a = api(); let seen;
  const result = await a.fetchOfficialBoundaries({ useCache: false, fetcher: async (url, options) => { seen = { url, options }; return response(collection([feature()])); } });
  const url = new URL(seen.url); assert.equal(url.origin, 'https://maps.zh.ch'); assert.equal(url.searchParams.get('COUNT'), '500'); assert.match(url.searchParams.get('SRSNAME'), /4326/); assert.equal(seen.options.redirect, 'error');
  assert.equal(Object.hasOwn(seen.options.headers, 'Cookie'), false); assert.deepEqual(result.entries[0].boundary.coordinates[0][0], [8.4,47.3]);
});
test('wrong MIME, HTTP failure, redirect indicators, declared oversize and malformed UTF8 remain unavailable', async () => {
  const redirected = response(collection([feature()])); Object.defineProperty(redirected, 'redirected', { value: true });
  const wrongUrl = response(collection([feature()])); Object.defineProperty(wrongUrl, 'url', { value: 'http://127.0.0.1/private' });
  const values = [new Response('', { status: 302 }), new Response('{}', { headers: { 'content-type': 'text/html' } }), redirected, wrongUrl,
    new Response('{}', { headers: { 'content-type': 'application/json', 'content-length': String(8 * 1024 * 1024 + 1) } }),
    new Response(new Uint8Array([0xff]), { headers: { 'content-type': 'application/json' } })];
  for (const value of values) await assert.rejects(api().fetchOfficialBoundaries({ useCache: false, fetcher: async () => value }), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
});
test('actual streaming overflow cancels without waiting on an uncooperative cancellation promise', async () => {
  let cancelled = false;
  const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(8 * 1024 * 1024 + 1)); }, cancel() { cancelled = true; return new Promise(() => {}); } });
  await assert.rejects(api().fetchOfficialBoundaries({ useCache: false, fetcher: async () => new Response(stream, { headers: { 'content-type': 'application/json' } }) }), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  assert.equal(cancelled, true);
});
test('true timeout rejects an abort-ignoring fetch, clears pending work and late completion cannot poison cache', async () => {
  const a = api(1, 2), native = global.setTimeout; let resolve, signal;
  try {
    global.setTimeout = (fn, ms, ...args) => native(fn, ms === a.OFFICIAL_BOUNDARY_TIMEOUT_MS ? 5 : ms, ...args);
    const first = a.fetchOfficialBoundaries({ fetcher: async (_url, options) => { signal = options.signal; return new Promise(done => { resolve = done; }); } });
    await assert.rejects(first, { code: 'REVIER_BOUNDARIES_UNAVAILABLE' }); assert.equal(signal.aborted, true);
  } finally { global.setTimeout = native; }
  resolve(response(collection([feature(2, { type: 'MultiPolygon', coordinates: [boundary().coordinates] })]))); await new Promise(done => setImmediate(done));
  let calls = 0;
  const fresh = await a.fetchOfficialBoundaries({ fetcher: async () => { calls++; return response(collection([feature(2)])); } });
  assert.equal(calls, 1); assert.equal(fresh.entries[0].id, '2'); assert.deepEqual(fresh.entries[0].boundary, boundary());
});
test('shared catalogue fetch is deduplicated and list responses do not send every geometry', async () => {
  const a = api(); let calls = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  const options = { fetcher: async () => { calls++; await gate; return response(collection([feature()])); } };
  const first = a.getOfficialBoundaryResponse({ country: 'CH', region: 'ZH', id: null }, options);
  const second = a.getOfficialBoundaryResponse({ country: 'CH', region: 'ZH', id: null }, options); release();
  const [left, right] = await Promise.all([first, second]); assert.equal(calls, 1); assert.deepEqual(left, right); assert.equal(Object.hasOwn(left.entries[0], 'boundary'), false);
  const chosen = await a.getOfficialBoundaryResponse({ country: 'CH', region: 'ZH', id: '1' }, options); assert.ok(chosen.entry.boundary);
});
test('unsupported regions never fetch a guessed service and missing IDs fail without substitute polygons', async () => {
  const a = api(), options = { fetcher() { throw new Error('must not fetch'); } };
  assert.equal((await a.getOfficialBoundaryResponse({ country: 'AT', region: 'OOE', id: null }, options)).available, false);
  await assert.rejects(a.getOfficialBoundaryResponse({ country: 'CH', region: 'ZH', id: '2' }, { useCache: false, fetcher: async () => response(collection([feature()])) }), { code: 'REVIER_BOUNDARY_NOT_FOUND' });
});
test('API requires authenticated current generation before and after source retrieval', async () => {
  const previous = global.fetch; let calls = 0, current = 0;
  global.fetch = async () => { calls++; return response(collection([feature()])); };
  const session = { email: 'synthetic@example.invalid', accountGeneration: key };
  const actor = { requireAccountSession() { return session; }, getAccountDatabase() { return {}; }, async requireCurrentAccount() { current++; } };
  try {
    const route = createLoader({ ...zhCatalogue(), '../../../../lib/course-progress-server': actor })('app/api/revier/boundaries/route.js');
    const result = await route.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH'));
    const data = await result.json(); assert.equal(result.status, 200); assert.equal(current, 2); assert.equal(calls, 1); assert.equal(data.accountKey, key); assert.equal(data.entries[0].id, '1');
    assert.match(result.headers.get('cache-control'), /private, no-store/);
    const revoked = createLoader({ ...zhCatalogue(), '../../../../lib/course-progress-server': { ...actor, async requireCurrentAccount() { if (++current === 4) throw Object.assign(new Error('Bitte erneut anmelden.'), { status: 401 }); } } })('app/api/revier/boundaries/route.js');
    const denied = await revoked.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH'));
    assert.equal(denied.status, 401); assert.equal(Object.hasOwn(await denied.json(), 'entries'), false);
  } finally { global.fetch = previous; }
});
test('unsigned API requests are denied before database or source access', async () => {
  const route = createLoader({ '../../../../lib/course-progress-server': {
    requireAccountSession() { throw Object.assign(new Error('Bitte anmelden.'), { status: 401 }); },
    getAccountDatabase() { throw Error('Must not access database'); }, requireCurrentAccount() { throw Error('Must not access identity'); },
  } })('app/api/revier/boundaries/route.js');
  const result = await route.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH'));
  assert.equal(result.status, 401); assert.equal(Object.hasOwn(await result.json(), 'entries'), false);
});

const walk = (node, predicate) => Array.isArray(node) ? node.flatMap(x => walk(x, predicate)) : node && typeof node === 'object' ? [...(predicate(node) ? [node] : []), ...walk(node.props?.children, predicate)] : [];
const words = node => Array.isArray(node) ? node.map(words).join('') : node && typeof node === 'object' ? words(node.props?.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
function pickerHarness() {
  let cursor = 0, dirty = false, disposed = false, tree;
  const slots = [], queue = [], requests = [], chosen = [], events = new Map();
  const previous = { window: global.window, fetch: global.fetch };
  global.window = { addEventListener(name, fn) { events.set(name, fn); }, removeEventListener(name) { events.delete(name); } };
  global.fetch = (url, options) => new Promise(resolve => { requests.push({ url, options, resolve }); });
  const hooks = { ...React,
    useState(initial) { const n = cursor++; slots[n] ||= { value: typeof initial === 'function' ? initial() : initial }; return [slots[n].value, value => { assert.equal(disposed, false, 'No state update after unmount'); const next = typeof value === 'function' ? value(slots[n].value) : value; dirty ||= !Object.is(next, slots[n].value); slots[n].value = next; }]; },
    useRef(initial) { const n = cursor++; slots[n] ||= { current: initial }; return slots[n]; },
    useEffect(fn, deps) { const n = cursor++, old = slots[n]; if (!old || deps.some((x, i) => !Object.is(x, old.deps[i]))) { slots[n] = { deps, cleanup: old?.cleanup }; queue.push(() => { slots[n].cleanup?.(); slots[n].cleanup = fn(); }); } },
  };
  const load = createLoader({ react: hooks, './revier-zurich-catalogue.json': [['1', 'A', 1], ['2', 'B', 1]] }), Component = load('components/RevierBoundaryPicker.js').default;
  let props = { territory: { id: 'wald', country: 'CH', region: 'ZH' }, accountKey: key, onSelect: (...args) => chosen.push(args) };
  const source = load('lib/revier-boundaries-server.js').REVIER_BOUNDARY_SOURCE;
  const render = () => {
    cursor = 0; dirty = false; tree = Component(props);
    if (typeof tree?.type === 'function') {
      assert.equal(tree.type.name, 'LegacyRevierBoundaryPicker', 'Only the real legacy picker child is unwrapped');
      tree = tree.type(tree.props);
    }
  };
  const flush = () => { let count = 0; do { if (++count > 20) throw Error('Unstable renderer'); render(); while (queue.length) queue.shift()(); } while (dirty); };
  const nodes = (type, pred = () => true) => walk(tree, n => n.type === type && pred(n));
  const button = text => { const b = nodes('button', n => words(n).includes(text)); assert.equal(b.length, 1, text); return b[0]; };
  async function reply(request, data, status = 200) { request.resolve({ ok: status === 200, status, json: async () => data }); await new Promise(resolve => setImmediate(resolve)); flush(); }
  const base = { available: true, accountKey: key, source, fetchedAt: '2026-12-30T12:00:00.000Z',
    completeness: { numberMatched: 2, numberReturned: 2, featureCount: 2, complete: true, territories: 2, protectedAreas: 0, referenceAreas: 0, ready: 2, unsupported: 0 } };
  const catalog = { ...base, entries: ['A', 'B'].map((name, i) => ({ id: String(i + 1), name, status: 'ready', kind: 'territory', message: 'Vollständige Geometrie.' })), message: 'Datierter amtlicher Datensatz.' };
  async function start() { flush(); const p = button('Verfügbare Reviere').props.onClick(); flush(); await reply(requests.at(-1), catalog); await p; flush(); }
  function select(id) { nodes('select')[0].props.onChange({ target: { value: id } }); flush(); }
  async function preview(id = '1') { select(id); const p = button('Grenze zur Vorschau').props.onClick(); flush(); await reply(requests.at(-1), { ...base, boundarySource: { sourceId: source.id, featureId: id, datasetDate: source.datasetDate, fetchedAt: catalog.fetchedAt, changed: false }, entry: { ...catalog.entries.find(entry => entry.id === id), boundary: boundary() } }); await p; flush(); }
  function dispose() { for (const slot of slots) slot?.cleanup?.(); disposed = true; Object.assign(global, previous); }
  return { requests, chosen, events, nodes, button, flush, start, select, preview, reply, dispose,
    setProps(next) { props = { ...props, ...next }; render(); }, source, catalog, get tree() { return tree; } };
}
test('retained preview A apply and load handlers cannot submit after selecting B, even before React commits', async () => {
  const h = pickerHarness(); try {
    await h.start(); await h.preview('1');
    const applyA = h.button('Zur Importvorschau').props.onClick, loadA = h.button('Grenze zur Vorschau').props.onClick;
    h.nodes('select')[0].props.onChange({ target: { value: '2' } });
    applyA(); await loadA(); h.flush();
    assert.equal(h.chosen.length, 0); assert.equal(h.requests.length, 2); assert.equal(h.nodes('h4').length, 0);
  } finally { h.dispose(); }
});
test('a confirmed preview is consumed once and logout immediately blocks all retained controls', async () => {
  const h = pickerHarness(); try {
    await h.start(); await h.preview(); const old = h.button('Zur Importvorschau').props.onClick;
    old(); old(); h.flush(); assert.equal(h.chosen.length, 1);
    await h.preview(); const apply = h.button('Zur Importvorschau').props.onClick, reload = h.button('Verfügbare Reviere').props.onClick;
    h.events.get('jagdlatein-logout')(); apply(); await reload(); h.flush();
    assert.equal(h.chosen.length, 1); assert.equal(h.requests.length, 3); assert.equal(h.nodes('h4').length, 0);
  } finally { h.dispose(); }
});
test('new account props invalidate old preview before the effect cleanup and before any callback', async () => {
  const h = pickerHarness(); try {
    await h.start(); await h.preview(); const old = h.button('Zur Importvorschau').props.onClick;
    h.setProps({ accountKey: '22222222-2222-4222-8222-222222222222' }); old(); h.flush(); assert.equal(h.chosen.length, 0);
  } finally { h.dispose(); }
});
test('late boundary response after actual unmount cannot update state or call its parent', async () => {
  const h = pickerHarness(); h.flush(); const p = h.button('Verfügbare Reviere').props.onClick(); h.flush(); const request = h.requests[0]; h.dispose();
  request.resolve({ ok: true, status: 200, json: async () => h.catalog }); await p; assert.equal(request.options.signal.aborted, true); assert.equal(h.chosen.length, 0);
});

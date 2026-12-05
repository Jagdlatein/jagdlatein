const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const fs = require('node:fs');
const key = '11111111-1111-4111-8111-111111111111';
const territory = (id = 'wald') => ({ id, name: id === 'wald' ? 'Waldrevier' : 'Zweites Revier', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [] });
const settings = () => ({ version: 1, territories: [territory(), territory('zweites')], activeId: 'wald', channels: { email: false, push: false } });
const body = value => ({ accountKey: key, revision: 0, settings: value || settings(), deliveryReady: false, delivery: { message: 'Versand nicht aktiviert.' } });
const walk = (node, predicate) => Array.isArray(node) ? node.flatMap(item => walk(item, predicate)) : node && typeof node === 'object' ? [...(predicate(node) ? [node] : []), ...walk(node.props?.children, predicate)] : [];
const words = node => Array.isArray(node) ? node.map(words).join('') : node && typeof node === 'object' ? words(node.props?.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';

function harness(query = {}, ready = true) {
  const slots = [], queue = [], requests = [], pushes = [], events = new Map(), downloads = [];
  let cursor = 0, dirty = false, disposed = false, tree, focus = 0;
  const previous = { window: global.window, document: global.document, fetch: global.fetch };
  global.window = { addEventListener(name, fn) { events.set(name, fn); }, removeEventListener(name) { events.delete(name); }, scrollTo() {} };
  global.document = { getElementById: () => null, createElement: () => ({ click() { downloads.push(true); }, remove() {} }), body: { appendChild() {} } };
  global.fetch = (url, options) => new Promise((resolve, reject) => { requests.push({ url, options, resolve }); options.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })), { once: true }); });
  const router = { isReady: ready, query, pathname: '/mein-revier', asPath: '',
    push(href, _as, options) { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); pushes.push({ href, options, resolve, reject }); return promise; } };
  function route(next) { router.query = next; router.asPath = '/mein-revier' + (Object.keys(next).length ? '?' + new URLSearchParams(next) : ''); }
  route(query);
  const hooks = { ...React,
    useState(initial) { const index = cursor++; if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial }; return [slots[index].value, next => { assert.equal(disposed, false, 'No state write after unmount'); const value = typeof next === 'function' ? next(slots[index].value) : next; dirty ||= !Object.is(value, slots[index].value); slots[index].value = value; }]; },
    useRef(initial) { const index = cursor++; slots[index] ||= { current: initial }; return slots[index]; },
    useEffect(callback, dependencies) { const index = cursor++, prior = slots[index]; if (!prior || !dependencies || dependencies.some((value, i) => !Object.is(value, prior.dependencies?.[i]))) { slots[index] = { dependencies, cleanup: prior?.cleanup }; queue.push(() => { slots[index].cleanup?.(); slots[index].cleanup = callback(); }); } },
  };
  const load = createLoader({ react: hooks, 'next/router': { useRouter: () => router },
    '../hooks/useSelectionPageStart': { __esModule: true, default: () => ({ focusSelection() { focus++; } }) },
    // This element-tree harness attaches no DOM refs or browser viewport. The
    // real measured header/panel lifetimes are covered in the DOM suites.
    '../hooks/useRevierPanelViewport': { __esModule: true, default: () => ({}) },
    '../hooks/useRevierSelectionHeader': { __esModule: true, default: () => 0 },
  });
  const product = load('components/MeinRevier.js');
  function render() {
    cursor = 0; dirty = false; tree = product.default();
    // Attach the same parent/map relationship needed by the existing map-save
    // guard; ReactDOM's actual ref lifetime is exercised in the DOM suites.
    const header = walk(tree, node => node.type === 'div' && node.props['data-revier-selection-header'] === '')[0];
    if (header) header.props.ref.current = { focus() {}, parentElement: { querySelector(selector) {
      if (selector !== '[data-revier-map]') return null;
      return { getAttribute(name) { return name === 'data-map-tools-open' ? String(Boolean(walk(tree, node => node.type === load('components/RevierMapCanvas.js').default)[0]?.props.externalPanelOpen)) : name === 'data-map-sketch-open' ? 'false' : null; }, querySelector() { return null; } };
    } } };
  }
  function flush() { let tries = 0; do { if (++tries > 30) throw new Error('Unstable render'); render(); while (queue.length) queue.shift()(); } while (dirty); return tree; }
  const nodes = (type, predicate = () => true) => walk(tree, node => node.type === type && predicate(node));
  const button = text => { const result = nodes('button', node => words(node).includes(text)); assert.equal(result.length, 1, text); return result[0]; };
  const field = text => { const label = nodes('label', node => words(node).startsWith(text))[0]; assert.ok(label, text); return walk(label.props.children, node => ['input', 'select', 'textarea'].includes(node.type))[0]; };
  async function reply(request, value, status = 200) { request.resolve({ ok: status >= 200 && status < 300, status, json: async () => value }); await new Promise(resolve => setImmediate(resolve)); flush(); }
  async function start(value) { flush(); await reply(requests[0], body(value)); return tree; }
  function openBoundaryTools() {
    // This isolated element-tree harness has no ReactDOM ref attachment. Model
    // that attachment, then use the same visible map action as a real user.
    const panel = nodes('details', node => node.props.className === 'boundaryTools')[0]; assert.ok(panel);
    panel.props.ref.current = { open: false };
    nodes(load('components/RevierMapCanvas.js').default)[0].props.onBoundary(); flush();
    assert.equal(nodes('details', node => node.props.className === 'boundaryTools')[0].props.open, true);
  }
  function dispose() { for (const slot of slots) slot?.cleanup?.(); disposed = true; Object.assign(global, previous); }
  return { router, requests, pushes, events, product, MapCanvas: load('components/RevierMapCanvas.js').default, nodes, button, field, flush, start, reply, dispose, route, openBoundaryTools,
    get tree() { return tree; }, get focus() { return focus; }, get downloads() { return downloads; } };
}

test('unready, unknown, empty and repeated selection fields never show another territory', () => {
  const load = createLoader({ 'next/router': { useRouter: () => ({}) } });
  const { readRevierSelection } = load('components/MeinRevier.js');
  assert.equal(readRevierSelection({ isReady: false }, settings()).territory, null);
  for (const query of [{ revier: '' }, { revier: ['wald', 'zweites'] }, { revier: 'fremd' }, { ansicht: '' }, { ansicht: ['karte'] }, { ansicht: 'unbekannt' }]) {
    const selection = readRevierSelection({ isReady: true, query }, settings()); assert.equal(selection.invalid, true); assert.equal(selection.territory, null);
  }
  assert.equal(readRevierSelection({ isReady: true, query: {} }, settings()).territory.id, 'wald');
  assert.equal(readRevierSelection({ isReady: true, query: {} }, settings()).view, 'karte');
  assert.equal(readRevierSelection({ isReady: true, query: { ansicht: 'uebersicht' } }, settings()).view, 'uebersicht');
});

test('entry is account guarded and no anonymous middleware exception was added', () => {
  const page = fs.readFileSync('pages/mein-revier.js', 'utf8');
  const middleware = fs.readFileSync('middleware.js', 'utf8');
  assert.match(page, /getAccountPageProps\(context\)/);
  const publicPaths = middleware.slice(middleware.indexOf('const PUBLIC_PATHS'), middleware.indexOf('// Ziel:'));
  assert.doesNotMatch(publicPaths, /mein-revier/);
  assert.match(middleware, /isAccountPage = \[[^\n]*"\/mein-revier"/);
});

test('loading performs a read only, no local persistence or notifications', async () => {
  const h = harness(); try { await h.start(); assert.equal(h.requests[0].options.method, undefined); assert.equal(h.requests.filter(request => request.options.method === 'PUT').length, 0); assert.match(words(h.tree), /Waldrevier/); assert.equal(h.requests.length, 2, 'Only settings and official sources are read'); } finally { h.dispose(); }
});

test('failed navigation preserves current view and exact query context', async () => {
  const h = harness({ revier: 'wald', ansicht: 'einrichten', q: 'alter Suchkontext' });
  try { await h.start(); const selector = h.nodes('select', node => node.props['aria-label'] === 'Revier auswählen')[0];
    const pending = selector.props.onChange({ target: { value: 'zweites' } }); h.flush();
    assert.equal(h.pushes[0].href.query.q, 'alter Suchkontext'); assert.equal(h.pushes[0].href.query.revier, 'zweites'); assert.match(words(h.tree), /Waldrevier/);
    h.pushes[0].reject(new Error('cancelled')); await pending; h.flush(); assert.match(words(h.tree), /nicht geöffnet/); assert.match(words(h.tree), /Waldrevier/);
    h.route({ revier: 'zweites', ansicht: 'karte' }); h.flush(); assert.match(words(h.tree), /Zweites Revier/); assert.ok(h.focus >= 2);
  } finally { h.dispose(); }
});

test('channel opt-in stays a draft until explicit account- and revision-bound save', async () => {
  const h = harness({ ansicht: 'einrichten' }); try { await h.start();
    const checkbox = h.nodes('input', node => node.props.type === 'checkbox')[0]; checkbox.props.onChange({ target: { checked: true } }); h.flush();
    assert.equal(h.requests.filter(request => request.options.method === 'PUT').length, 0);
    const pending = h.button('Im Konto speichern').props.onClick(); h.flush();
    const request = h.requests.find(item => item.options.method === 'PUT'); assert.equal(request.options.headers['X-Jagdlatein-Revier-Account'], key); assert.equal(request.options.headers['X-Jagdlatein-Revier-Revision'], '0');
    const sent = JSON.parse(request.options.body); assert.equal(sent.channels.email, true); assert.equal(sent.channels.push, false);
    await h.reply(request, { ...body(sent), revision: 1 }); await pending; h.flush(); assert.match(words(h.tree), /im Konto gespeichert/); assert.doesNotMatch(words(h.tree), /Ungespeicherter Entwurf/);
  } finally { h.dispose(); }
});

test('late settings response after true unmount is ignored', async () => {
  const h = harness(); h.flush(); const request = h.requests[0]; h.dispose();
  request.resolve({ ok: true, status: 200, json: async () => body() }); await new Promise(resolve => setImmediate(resolve)); assert.equal(request.options.signal.aborted, true);
});

test('logout clears private territory content and old actions cannot save or navigate', async () => {
  const h = harness({ ansicht: 'einrichten' }); try { await h.start(); const oldCheckbox = h.nodes('input', node => node.props.type === 'checkbox')[0].props.onChange;
    h.events.get('jagdlatein-logout')(); h.flush(); assert.doesNotMatch(words(h.tree), /Waldrevier/); oldCheckbox({ target: { checked: true } }); h.flush();
    assert.equal(h.requests.filter(request => request.options.method === 'PUT').length, 0); assert.equal(h.pushes.length, 0);
  } finally { h.dispose(); }
});

test('superseded file read never replaces a newer boundary', async () => {
  const h = harness({ ansicht: 'karte' }); try { await h.start(); h.openBoundaryTools(); const input = h.nodes('input', node => node.props.type === 'file')[0];
    let resolve; const pendingText = new Promise(done => { resolve = done; });
    const first = input.props.onChange({ target: { files: [{ name: 'alt.geojson', size: 100, text: () => pendingText }], value: 'alt' } });
    const geometry = { type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47.1],[8,47]]] };
    await input.props.onChange({ target: { files: [{ name: 'neu.geojson', size: 100, text: async () => JSON.stringify(geometry) }], value: 'neu' } }); h.flush();
    resolve('invalid'); await first; h.flush(); assert.equal(h.nodes(h.MapCanvas)[0].props.territory.boundary, null, 'Reading a file only prepares a preview'); assert.doesNotMatch(words(h.tree), /nicht gelesen/);
    h.button('Import übernehmen · vorhandene Einträge behalten').props.onClick(); h.flush();
    const boundary = h.nodes(h.MapCanvas); assert.equal(boundary.length, 1);
    assert.deepEqual(boundary[0].props.territory.boundary, geometry, 'The committed complete geometry reaches the actual interactive renderer');
  } finally { h.dispose(); }
});

test('old actions immediately after logout cannot restore private content before React commits', async () => {
  const h = harness({ ansicht: 'einrichten' }); try { await h.start(); const old = h.nodes('input', node => node.props.type === 'checkbox')[0].props.onChange;
    h.events.get('jagdlatein-logout')(); old({ target: { checked: true } }); h.flush();
    assert.doesNotMatch(words(h.tree), /Waldrevier|Ungespeicherter Entwurf/); assert.equal(h.requests.filter(item => item.options.method === 'PUT').length, 0);
  } finally { h.dispose(); }
});

test('a retained edit A form cannot submit the newer edit B draft', async () => {
  const value = settings(); value.territories[0].facilities = [{ id: 'a', name: 'Hütte A', type: 'huette', position: [8,47], note: 'A' }, { id: 'b', name: 'Hochsitz B', type: 'hochsitz', position: [8.1,47.1], note: 'B' }];
  const h = harness({ ansicht: 'einrichtungen' }); try { await h.start(value);
    h.nodes('button', node => words(node) === 'Bearbeiten')[0].props.onClick(); h.flush(); const oldSubmit = h.nodes('form')[0].props.onSubmit;
    h.nodes('button', node => words(node) === 'Bearbeiten')[1].props.onClick(); h.flush(); oldSubmit({ preventDefault() {} }); h.flush();
    assert.doesNotMatch(words(h.tree), /Ungespeicherter Entwurf/); assert.equal(h.field('Bezeichnung').props.value, 'Hochsitz B');
  } finally { h.dispose(); }
});

test('own KML reimport previews identical records and preserves them exactly once', async () => {
  const value = settings(); value.territories[0].boundary = { type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47.1],[8,47]]] };
  value.territories[0].facilities = [{ id: 'a', name: 'Eigene Hütte', type: 'huette', position: [8.02,47.02], note: 'Bleibt erhalten' }];
  const { exportRevierKml } = createLoader()('lib/revier-core.js');
  const h = harness({ ansicht: 'karte' }); try { await h.start(value); h.openBoundaryTools(); const file = h.nodes('input', node => node.props.type === 'file')[0];
    await file.props.onChange({ target: { files: [{ name: 'mein-revier.kml', size: 2000, text: async () => exportRevierKml(value.territories[0]) }], value: 'x' } }); h.flush();
    assert.match(words(h.tree), /1 unverändert/); h.button('Import übernehmen · vorhandene Einträge behalten').props.onClick(); h.flush();
    const save = h.button('Im Konto speichern').props.onClick(); h.flush(); const request = h.requests.find(item => item.options.method === 'PUT');
    const next = JSON.parse(request.options.body); assert.deepEqual(next.territories[0].facilities, value.territories[0].facilities);
    await h.reply(request, { ...body(next), revision: 1 }); await save;
  } finally { h.dispose(); }
});

test('stale confirmed save cannot create a second request after an already successful save', async () => {
  const h = harness({ ansicht: 'einrichten' }); try { await h.start(); h.nodes('input', node => node.props.type === 'checkbox')[0].props.onChange({ target: { checked: true } }); h.flush();
    const oldSave = h.button('Im Konto speichern').props.onClick; const pending = oldSave(); h.flush(); const request = h.requests.find(item => item.options.method === 'PUT'); const next = JSON.parse(request.options.body);
    await h.reply(request, { ...body(next), revision: 1 }); await pending; await oldSave(); h.flush(); assert.equal(h.requests.filter(item => item.options.method === 'PUT').length, 1);
  } finally { h.dispose(); }
});

test('map projection keeps non-square boundaries and symbols in the same coordinate system', () => {
  const load = createLoader(); const { boundaryPreview } = load('lib/revier-core.js');
  const { getRevierProjection, revierPointToSvg, svgToRevierPoint } = load('lib/revier-map.js');
  const polygon = { type: 'Polygon', coordinates: [[[8,47],[8.4,47],[8.4,47.1],[8,47.1],[8,47]]] };
  const preview = boundaryPreview(polygon), projection = getRevierProjection(polygon);
  const expected = preview.points.split(' ').map(value => value.split(',').map(Number));
  polygon.coordinates[0].forEach((position, index) => { const actual = revierPointToSvg(projection, position); assert.ok(actual.every((value, axis) => Math.abs(value - expected[index][axis]) <= .006)); assert.deepEqual(svgToRevierPoint(projection, actual), position); });
  assert.equal(svgToRevierPoint(projection, [1]), null); assert.equal(revierPointToSvg(projection, [1,2,3]), null);
});

test('functional field edits combine into one actual facility; no auto saving or invented coordinates', async () => {
  const h = harness({ ansicht: 'einrichtungen' }); try { await h.start();
    h.field('Bezeichnung').props.onChange({ target: { value: 'Hütte am Waldrand' } });
    h.field('Breitengrad').props.onChange({ target: { value: '47.1' } }); h.field('Längengrad').props.onChange({ target: { value: '8.2' } });
    h.field('Kommentar').props.onChange({ target: { value: 'Eigene Notiz' } }); h.flush();
    const form = h.nodes('form')[0]; form.props.onSubmit({ preventDefault() {} }); h.flush();
    assert.match(words(h.tree), /Hütte am Waldrand/); assert.match(words(h.tree), /Eigene Notiz/); assert.match(words(h.tree), /47.1, 8.2/);
    assert.equal(h.requests.filter(request => request.options.method === 'PUT').length, 0);
  } finally { h.dispose(); }
});

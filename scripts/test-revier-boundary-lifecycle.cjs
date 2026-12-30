// Real React effects with synthetic HTTP replies only. No account, provider,
// browser profile or operating-system file is used by these regressions.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const accountKey = '11111111-1111-4111-8111-111111111111';
const pending = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const propsOf = element => element?.[Object.keys(element).find(key => key.startsWith('__reactProps$'))];

async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier', pretendToBeVisual: true });
  const previous = new Map(), requests = [], selected = [];
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url, options) => { const task = pending(); requests.push({ url, options, ...task }); return task.promise; } })) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const load = createLoader(), Component = load('components/RevierBoundaryPicker.js').default;
  const source = load('lib/revier-boundaries-server.js').REVIER_BOUNDARY_SOURCE;
  const { createRoot } = local('react-dom/client'), root = createRoot(dom.window.document.getElementById('root'));
  let props = { territory: { id: 'forest', country: 'CH', region: 'ZH' }, accountKey, onSelect: (...args) => selected.push(args), isCurrent: () => true, ...initial }, disposed = false;
  const catalog = { accountKey, available: true, source, fetchedAt: '2026-12-30T12:00:00.000Z', message: 'Datierte Quelle.', entries: [{ id: '1', name: 'Synthetische Testfläche', status: 'ready', kind: 'territory' }] };
  const detail = { ...catalog, boundarySource: { sourceId: source.id, featureId: '1', datasetDate: source.datasetDate, fetchedAt: catalog.fetchedAt, changed: false }, entry: { id: '1', kind: 'territory', name: 'Synthetische Testfläche', boundary: { type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47]]] } } };
  if (props.territory.region === 'ZH') {
    catalog.entries = require('../lib/revier-zurich-catalogue.json').map(([id, name, code]) => ({
      id, name, status: id === '181' ? 'unsupported' : 'ready', kind: code ? 'territory' : 'reference-area'
    }));
    detail.entry.name = 'Aesch';
  }
  async function render(next) { props = { ...props, ...next }; await React.act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(Component, props))); }); }
  function button(text) { const found = [...dom.window.document.querySelectorAll('button')].filter(node => node.textContent.includes(text)); assert.equal(found.length, 1, text); return found[0]; }
  async function call(handler, event) { await React.act(async () => { handler(event); await new Promise(done => setImmediate(done)); }); }
  async function reply(request, body) { await React.act(async () => { request.resolve({ ok: true, status: 200, json: async () => body }); await new Promise(done => setImmediate(done)); }); }
  async function catalogue() { await call(propsOf(button('Verfügbare Reviere')).onClick); assert.equal(requests.length, 1); await reply(requests[0], catalog); }
  async function preview() {
    await catalogue(); await call(propsOf(dom.window.document.querySelector('select')).onChange, { target: { value: '1' } });
    await call(propsOf(button('Grenze zur Vorschau')).onClick); assert.equal(requests.length, 2); await reply(requests[1], detail);
  }
  async function unmount() { if (!disposed) { await React.act(async () => root.unmount()); disposed = true; } }
  t.after(async () => { await unmount(); dom.window.close(); for (const [name, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; } });
  await render();
  return { dom, requests, selected, render, button, call, catalogue, preview, unmount, catalog, detail, reply };
}

test('boundary picker StrictMode stays manual and consumes a valid current preview exactly once', async t => {
  const h = await fixture(t); assert.equal(h.requests.length, 0); await h.preview();
  const apply = propsOf(h.button('Zur Importvorschau')).onClick;
  await h.call(() => { apply(); apply(); }); assert.equal(h.selected.length, 1); assert.deepEqual(h.selected[0][0], h.detail.entry.boundary);
  assert.deepEqual(h.selected[0][2], h.detail.boundarySource);
});

test('Luzern ban objects are visible separately but cannot trigger a detail fetch or be adopted', async t => {
  const h = await fixture(t, { territory: { id: 'lucerne', country: 'CH', region: 'LU' } });
  const source = createLoader()('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','LU');
  h.catalog.source = source;
  h.catalog.entries = [{id:'1',name:'Revier',status:'ready',kind:'territory'},{id:'2',name:'Banngebiet',status:'ready',kind:'federal-ban'}];
  await h.catalogue();
  const groups = [...h.dom.window.document.querySelectorAll('optgroup')];
  assert.equal(groups.length,2); assert.match(groups[1].label,/Banngebietsobjekte/); assert.equal(groups[1].querySelector('option').disabled,true);
  await h.call(propsOf(h.dom.window.document.querySelector('select')).onChange,{target:{value:'2'}});
  assert.equal(h.requests.length,1); assert.equal(h.dom.window.document.querySelector('select').value,''); assert.equal(h.selected.length,0);
});

test('Thurgau preview explains metadata date and unknown boundary currency before explicit adoption', async t => {
  const h = await fixture(t, { territory: { id: 'synthetic-tg', country: 'CH', region: 'TG' } });
  const source = createLoader()('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'TG');
  h.catalog.source = source; h.detail.source = source;
  h.detail.entry.status = 'ready';
  h.detail.boundarySource = { sourceId: source.id, featureId: '1', datasetDate: source.datasetDate, fetchedAt: h.catalog.fetchedAt, changed: false };
  await h.preview();
  const text = h.dom.window.document.body.textContent;
  assert.match(text, /Metadatenstand: 2026-01-06/); assert.doesNotMatch(text, /Angegebener Datenstand: 2026-01-06/);
  assert.match(text, /Katalogangaben/); assert.match(text, /Grenzlinien.*Pachtperiode.*nicht bestätigt/);
  assert.equal(h.selected.length, 0); await h.call(propsOf(h.button('Zur Importvorschau')).onClick);
  assert.equal(h.selected.length, 1); assert.deepEqual(h.selected[0][2], h.detail.boundarySource); assert.deepEqual(h.selected[0][0], h.detail.entry.boundary);
});

test('Forged source links or missing provenance never reach the boundary adoption callback', async t => {
  const h = await fixture(t); await h.catalogue();
  await h.call(propsOf(h.dom.window.document.querySelector('select')).onChange,{target:{value:'1'}});
  await h.call(propsOf(h.button('Grenze zur Vorschau')).onClick);
  await h.reply(h.requests[1],{...h.detail,source:{...h.detail.source,termsUrl:'https://evil.invalid'}});
  assert.equal(h.dom.window.document.querySelector('.status h4'),null); assert.equal(h.selected.length,0); assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
  await h.call(propsOf(h.button('Grenze zur Vorschau')).onClick);
  await h.reply(h.requests[2],{...h.detail,boundarySource:null});
  assert.equal(h.dom.window.document.querySelector('.status h4'),null); assert.equal(h.selected.length,0);
});

test('Logout stays latched when the territory changes within the same old account generation', async t => {
  const h = await fixture(t), retained = propsOf(h.button('Verfügbare Reviere')).onClick;
  await h.call(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  await h.render({territory:{id:'replacement',country:'CH',region:'LU'}});
  await h.call(retained); await h.call(propsOf(h.button('Verfügbare Reviere')).onClick);
  assert.equal(h.requests.length,0);
});

test('parent navigation blocks a retained catalogue request before React renders the replacement', async t => {
  let current = true; const h = await fixture(t, { isCurrent: () => current });
  const retained = propsOf(h.button('Verfügbare Reviere')).onClick;
  current = false; await h.call(retained); assert.equal(h.requests.length, 0); assert.equal(h.selected.length, 0);
});

test('obsolete catalogue response is rejected before its JSON body is read', async t => {
  let current = true, reads = 0; const h = await fixture(t, { isCurrent: () => current });
  await h.call(propsOf(h.button('Verfügbare Reviere')).onClick); current = false;
  await React.act(async () => { h.requests[0].resolve({ ok: true, status: 200, json: async () => { reads++; return h.catalog; } }); await new Promise(done => setImmediate(done)); });
  assert.equal(reads, 0); assert.equal(h.dom.window.document.querySelector('select'), null);
});

test('parent invalidation during JSON parsing cannot reveal or apply a late boundary', async t => {
  let current = true; const h = await fixture(t, { isCurrent: () => current }); await h.catalogue();
  await h.call(propsOf(h.dom.window.document.querySelector('select')).onChange, { target: { value: '1' } });
  await h.call(propsOf(h.button('Grenze zur Vorschau')).onClick);
  const body = pending(); let reads = 0;
  await React.act(async () => { h.requests[1].resolve({ ok: true, status: 200, json: () => { reads++; return body.promise; } }); await new Promise(done => setImmediate(done)); });
  assert.equal(reads, 1); current = false;
  await React.act(async () => { body.resolve(h.detail); await new Promise(done => setImmediate(done)); });
  assert.equal(h.dom.window.document.querySelector('.status h4'), null); assert.equal(h.selected.length, 0);
});

test('a retained preview cannot be adopted after parent navigation before child cleanup', async t => {
  let current = true; const h = await fixture(t, { isCurrent: () => current }); await h.preview();
  const retained = propsOf(h.button('Zur Importvorschau')).onClick;
  current = false; await h.call(retained); assert.equal(h.selected.length, 0);
});

test('latest parent guard also blocks handlers captured from an earlier always-current prop', async t => {
  const h = await fixture(t); await h.preview(); const apply = propsOf(h.button('Zur Importvorschau')).onClick;
  const load = propsOf(h.button('Verfügbare Reviere')).onClick;
  await h.render({ isCurrent: () => false }); await h.call(() => { apply(); load(); });
  assert.equal(h.requests.length, 2); assert.equal(h.selected.length, 0); assert.equal(h.dom.window.document.querySelector('section'), null);
});

test('a throwing parent guard fails closed and unmounted load handlers never start HTTP', async t => {
  const h = await fixture(t); const load = propsOf(h.button('Verfügbare Reviere')).onClick;
  await h.render({ isCurrent: () => { throw Error('Parent no longer present'); } }); await h.call(load); assert.equal(h.requests.length, 0);
  await h.unmount(); await h.call(load); assert.equal(h.requests.length, 0);
});

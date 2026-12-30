// Actual Main/Choice/Canvas in isolated ReactDOM. Header rectangles and browser
// observers are explicit layout doubles: this is no browser hit-test claim.
// The original Bern snapshot passes the actual parser/normalizer before use.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { createRequire } = require('node:module');
const { createLoader, local, root: repository } = require('./helpers/project-module.cjs');
const postcss = local('postcss'), React = local('react'), load = createLoader();
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'BE');
const snapshotText = fs.readFileSync(path.join(repository, 'data/geodata/be-wildraeume-20260101.json'), 'utf8').replace(/\r\n/g, '\n');
assert.equal(crypto.createHash('sha256').update(snapshotText).digest('hex'), '13c73f4d887dbf3f6dbff6f9e9e972a777660380fc31dd234e39959a39a38584');
const snapshot = JSON.parse(snapshotText), parsed = load('lib/revier-boundaries-server.js').parseOfficialBoundaries(snapshot, snapshot.provenance.fetchedAt, source);
const bern = { ...load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(parsed, { country: 'CH', region: 'BE' }), accountKey: A };
assert.equal(bern.completeness.ready, 16);
const reserve = root => root.querySelector('[data-revier-region-choice-map]')?.style.getPropertyValue('--revier-preview-header-height');
const header = root => root.querySelector('[data-revier-region-choice-map]>header');
const region = root => root.querySelector('[aria-label="Region wählen"]');
let layout;
function measuredEnvironment(dom, saved) {
  const state = layout;
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
    const choiceHeader = this.tagName === 'HEADER' && this.parentElement?.hasAttribute('data-revier-region-choice-map');
    if (choiceHeader) state.reads++;
    const height = choiceHeader ? state.height : this.tagName === 'FOOTER' ? 44 : 640;
    return { left: 0, top: choiceHeader ? state.top : 0, right: 390, bottom: choiceHeader ? state.top + height : height, width: 390, height };
  };
  if (!saved.has('ResizeObserver')) saved.set('ResizeObserver', Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver'));
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: state.withoutObserver ? undefined : class {
    constructor(callback) { this.callback = callback; this.elements = new Set(); this.disconnected = false; state.observers.push(this); }
    observe(element) { this.elements.add(element); }
    disconnect() { this.disconnected = true; }
  } });
}
function helpers(file, mode) {
  const filename = path.join(__dirname, file), text = fs.readFileSync(filename, 'utf8'), end = text.indexOf('\ntest(');
  assert(end > 0); let prefix = text.slice(0, end);
  if (mode === 'main') {
    const observer = "assign('ResizeObserver',class{observe(){}disconnect(){}});";
    assert(prefix.includes(observer)); prefix = prefix.replace(observer, 'measuredEnvironment(dom,descriptors);');
    const reply = "return Promise.resolve(Response.json(matched?{...matched,accountKey:account}:{message:'Synthetic catalogue not loaded'},{status:matched?200:503}));";
    assert(prefix.includes(reply)); prefix = prefix.replace(reply, "return Promise.resolve(Response.json(matched?{...matched,accountKey:account}:{message:'Synthetic catalogue not loaded'},{status:matched?200:503,headers:matched?{'X-Jagdlatein-Boundary-Transport':'json-stream-v1'}:{}}));");
  } else {
    const component = "const Component = createLoader(zhFixture)('components/RevierTerritoryChoice.js').default";
    assert(prefix.includes(component)); prefix = prefix.replace(component, 'measuredEnvironment(dom,saved); ' + component);
  }
  const mod = { exports: {} }, names = mode === 'main' ? 'fixture,settings,stGallenCatalogue,chooseRegion,puts,propsOf' : 'fixture,nativeProps,own';
  new Function('require', 'module', 'exports', '__dirname', 'measuredEnvironment', prefix + '\nmodule.exports={' + names + '};')(createRequire(filename), mod, mod.exports, __dirname, measuredEnvironment);
  return mod.exports;
}
const main = helpers('test-revier-map-territory-choice.cjs', 'main'), quick = helpers('test-revier-quick-choice.cjs', 'quick');
async function direct(t, extra = {}) {
  layout = { height: 52, top: 0, reads: 0, observers: [], ...extra.layout };
  const h = await quick.fixture(t, { territory: quick.own({ region: 'BE' }), ...extra.props });
  await h.act(() => h.requests.at(-1).resolve(Response.json(bern, { headers: { 'X-Jagdlatein-Boundary-Transport': 'json-stream-v1' } })));
  return { h, state: layout };
}
const ownerObserver = (h, state) => {
  const result = state.observers.filter(observer => observer.elements.has(header(h.container)) && !observer.disconnected);
  assert.equal(result.length, 1, 'One measured current Region header'); return result[0];
};

test('Main SG→Bern layers close preserves the selected region and separates the mobile close targets by measured header height', async t => {
  layout = { height: 52, top: 0, reads: 0, observers: [] };
  const settings = main.settings(), original = JSON.stringify(settings), h = await main.fixture(t, { main: true, value: settings, body: main.stGallenCatalogue(), catalogues: [bern] });
  await main.chooseRegion(h, 'CH', 'BE'); assert.equal(h.google.boundaries.length, 16);
  assert.equal(reserve(h.container), '52px'); await h.click('Kartenebenen');
  const css = postcss.parse(fs.readFileSync(path.join(repository, 'styles/RevierMapCanvas.module.css'), 'utf8'));
  const rules = []; css.walkRules(rule => { if (rule.selector.includes('[data-map-selection-preview=true]') && rule.selector.includes('[data-map-panel-open=true]')) rules.push(rule); });
  const mobile = rules.find(rule => rule.parent.type === 'atrule' && rule.parent.name === 'media' && /max-width:\s*899px/.test(rule.parent.params));
  assert(mobile, 'A preview-only mobile rule must reserve the actual Region header');
  assert(mobile.selector.includes('.panel') && mobile.selector.includes('.infoBody'));
  const top = mobile.nodes.find(node => node.type === 'decl' && node.prop === 'top')?.value;
  assert.match(top || '', /--revier-panel-top/); assert.match(top || '', /--revier-preview-header-height/);
  assert.equal(mobile.nodes.some(node => node.type === 'decl' && node.prop === 'z-index'), false);
  // These offsets are Root's observed production button geometry, used only as
  // an explicit model. The independently read CSS now adds the real header.
  const parentBottom = 48, childCenter = Number.parseFloat(reserve(h.container)) + 38;
  assert(childCenter > parentBottom, 'The modelled child centre is below the parent close');
  await h.click('Kartenebenen schliessen'); assert.equal(h.container.querySelector('aside[aria-label="Kartenebenen"]'), null);
  assert.equal(region(h.container).value, source.id); assert.equal(h.navigations.length, 1); assert.equal(h.google.boundaries.length, 16);
  assert.equal(main.puts(h).length, 0); assert.equal(JSON.stringify(settings), original);
});

test('Measured header grows with its real row, remains bounded in a short keyboard viewport and does not introduce a new window', async t => {
  const { h, state } = await direct(t), observer = ownerObserver(h, state);
  assert.equal(reserve(h.container), '52px'); await h.click('Kartenebenen');
  const select = region(h.container); select.focus();
  state.height = 83.25; await h.act(() => observer.callback()); assert.equal(reserve(h.container), '84px');
  assert.equal(h.dom.window.document.activeElement, select, 'Measuring the row must not steal keyboard focus');
  // Explicit400px viewport/keyboard-offset model; these are not device pixels
  // read from JSDOM. Header and child are shifted together below visual top.
  for (const [height, visualTop] of [[844, 0], [400, 0], [400, 110]]) {
    const reserveHeight = Number.parseFloat(reserve(h.container)), panelBottom = height - 88;
    assert(visualTop + reserveHeight + 58 <= panelBottom, 'Nested close remains in the visible tool area');
    assert(visualTop + reserveHeight + 38 > visualTop + state.height, 'Nested close is below its measured parent row');
  }
  assert.equal(h.container.querySelectorAll('[role="dialog"]').length, 0);
  await h.click('Kartenebenen schliessen'); assert.equal(region(h.container).value, source.id); assert.equal(h.cancelled.length, 0);
});

for (const transition of ['region', 'account', 'raw-url', 'blocked', 'parent-not-ready', 'logout', 'unmount']) test(`An obsolete header observer cannot read or change the current reservation after ${transition}`, async t => {
  const { h, state } = await direct(t), observer = ownerObserver(h, state), reads = () => state.reads;
  if (transition === 'region') await h.act(() => quick.nativeProps(region(h.container)).onChange({ target: { value: 'region:CH:UR' } }));
  else if (transition === 'account') await h.render({ accountKey: B });
  else if (transition === 'raw-url') h.dom.window.history.replaceState({}, '', h.dom.window.location.pathname + h.dom.window.location.search + '#changed');
  else if (transition === 'blocked') await h.render({ disabled: true });
  else if (transition === 'parent-not-ready') await h.render({ isCurrent: () => false });
  else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  const before = reserve(h.container), count = reads(); state.height = 321;
  await h.act(() => observer.callback()); assert.equal(reads(), count, 'A retired callback must stop before reading layout'); assert.equal(reserve(h.container), before);
  assert.equal(h.chosen.length + h.cancelled.length + h.created.length, 0);
});

test('Resize fallback and parent readiness restore the current header while invalid measurements cannot displace it', async t => {
  const { h, state } = await direct(t);
  state.height = 68; await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('resize'))); assert.equal(reserve(h.container), '68px');
  const observer = ownerObserver(h, state);
  for (const height of [NaN, Infinity, -1, 0, 4097]) { state.height = height; await h.act(() => observer.callback()); assert.equal(reserve(h.container), '68px'); }
  await h.render({ isCurrent: () => false }); assert.equal(header(h.container), null);
  state.height = 72; await h.render({ isCurrent: () => true }); assert.equal(reserve(h.container), '72px'); assert.equal(ownerObserver(h, state).disconnected, false);
});

test('Without ResizeObserver, the current window-resize fallback updates the row and is retired on unmount', async t => {
  const { h, state } = await direct(t, { layout: { withoutObserver: true } });
  assert.equal(state.observers.length, 0); assert.equal(reserve(h.container), '52px');
  state.height = 74; await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('resize'))); assert.equal(reserve(h.container), '74px');
  await h.unmount(); const before = state.reads;
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('resize'))); assert.equal(state.reads, before);
});

test('The reservation is scoped to mobile selection previews; desktop and ordinary map CSS retain their existing geometry', () => {
  const text = fs.readFileSync(path.join(repository, 'styles/RevierMapCanvas.module.css'), 'utf8'), css = postcss.parse(text), affected = [];
  css.walkDecls(decl => { if (decl.value.includes('--revier-preview-header-height')) affected.push(decl); });
  assert.equal(affected.length, 1); const declaration = affected[0], rule = declaration.parent;
  assert(rule.selector.includes('.workspace[data-map-selection-preview=true][data-map-panel-open=true]'));
  assert.equal(rule.parent.name, 'media'); assert.match(rule.parent.params, /max-width:\s*899px/);
  assert.equal(declaration.prop, 'top'); assert.equal(rule.nodes.some(node => node.prop === 'z-index'), false);
  assert(text.includes('.workspace[data-map-panel-open=true] :is(.panel,.infoBody,aside[data-revier-map-weather]){position:fixed;inset:calc(var(--revier-panel-top,0px) + var(--revier-selection-header-height,0px))'));
  assert(text.includes('@media(min-width:900px)'));
});

test('Server rendering does not read a header, register an observer or emit an extra window', () => {
  assert.equal(typeof window, 'undefined'); const errors = [], old = console.error; console.error = (...args) => errors.push(args.map(String).join(' '));
  try {
    const Component = createLoader()('components/RevierTerritoryChoice.js').default;
    const html = local('react-dom/server').renderToString(React.createElement(Component, { territory: quick.own({ region: 'BE' }), accountKey: A, scopeKey: {}, isCurrent: () => true }));
    assert.match(html, /Bern/); assert.match(html, /Region wählen/); assert.equal(html.includes('role="dialog"'), false); assert.equal(errors.some(text => /useLayoutEffect|window is not defined|hydration/i.test(text)), false);
  } finally { console.error = old; }
});

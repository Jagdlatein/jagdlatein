// Actual ReactDOM/StrictMode, native details activation and synthetic keyboard
// metrics. No browser-pixel, Android-device or external-provider check is claimed.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const dependencies = require('./helpers/project-module.cjs'), React = dependencies.local('react');
const mapFrames = [], CanvasDouble = props => { mapFrames.push(props); return React.createElement('div', { 'data-search-map-double': props.territory.region }); };
const googleFrames = [], googleConfig = dependencies.createLoader()('lib/revier-google-maps.js');
function existingFixture(filename, names, canvasDouble = false) {
  const file = path.join(__dirname, filename), source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
  assert.ok(end > 0, 'Reuse the original fixture before its independent test registrations');
  const originalRequire = createRequire(file), module = { exports: {} };
  const requireFixture = id => id === './helpers/project-module.cjs' ? { ...dependencies,
    createLoader: overrides => dependencies.createLoader({ ...overrides, ...(canvasDouble === 'real' ? {
      '../lib/revier-google-maps': { ...googleConfig, getRevierGoogleMapsConfig: () => ({ apiKey: 'AIzaSyntheticSearchNoNetworkKey1234567' }) },
      './RevierGoogleMap': { __esModule: true, default: props => { googleFrames.push(props); return React.createElement('div', { 'data-search-google-double': '' }); } },
    } : canvasDouble ? { './RevierMapCanvas': { __esModule: true, default: CanvasDouble } } : {}) }),
  } : originalRequire(id);
  new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports = {' + names + '};')(requireFixture, module, module.exports, __dirname);
  return module.exports;
}
const { fixture, catalogue, nativeProps, exactButton, sources, A, B } = existingFixture('test-revier-quick-choice.cjs', 'fixture,catalogue,nativeProps,exactButton,sources,A,B', true);
const viewportFixture = existingFixture('test-revier-panel-viewport.cjs', 'fixture').fixture;
const realMapFixture = existingFixture('test-revier-quick-choice.cjs', 'fixture', 'real').fixture;
const chooser = h => h.container.querySelector('[data-revier-region-choice-map]');
const panel = h => h.container.querySelector('details.searchPanel');
const input = h => h.container.querySelector('input[aria-label="Revier suchen"]');
const privateActions = h => h.chosen.length + h.created.length + h.cancelled.length;
const openState = h => chooser(h)?.getAttribute('data-revier-search-open');
const nativeAct = callback => React.act(async () => { callback?.(); await new Promise(done => setTimeout(done, 10)); });
async function ready(t, props = {}, body = catalogue()) { const h = await fixture(t, props); await h.reply(h.requests.at(-1), body); return h; }
async function clickSummary(h) { await nativeAct(() => panel(h).querySelector(':scope>summary').click()); }
async function type(h, value) { await h.act(() => nativeProps(input(h)).onChange({ target: { value } })); }
function invokeOpenWithoutNativeEvent(node, callback) {
  const descriptor = Object.getOwnPropertyDescriptor(node, 'open');
  Object.defineProperty(node, 'open', { configurable: true, value: true });
  try { callback({ target: node, currentTarget: node }); }
  finally { if (descriptor) Object.defineProperty(node, 'open', descriptor); else delete node.open; }
}

test('Native search summary opens the full tool page before focus and closing preserves the local query', async t => {
  const h = await ready(t), requests = h.requests.length, focus = [], originalFocus = h.dom.window.HTMLElement.prototype.focus;
  h.dom.window.HTMLElement.prototype.focus = function (...args) { if (this === input(h)) focus.push({ state: openState(h), fullPage: chooser(h).classList.contains('searchOpen'), open: panel(h).open }); return originalFocus.apply(this, args); };
  t.after(() => { h.dom.window.HTMLElement.prototype.focus = originalFocus; });
  assert.equal(openState(h), 'false'); await clickSummary(h);
  assert.equal(openState(h), 'true'); assert.ok(chooser(h).classList.contains('searchOpen')); assert.equal(panel(h).open, true);
  const preview = h.container.querySelector('.mapPreview'); assert.ok(preview.hasAttribute('inert')); assert.equal(preview.getAttribute('aria-hidden'), 'true'); assert.equal(mapFrames.at(-1).externalPanelOpen, true);
  assert.equal(h.dom.window.document.activeElement, input(h)); assert.ok(focus.length > 0);
  assert.ok(focus.every(value => value.state === 'true' && value.fullPage && value.open), 'Focus must see the committed full-page search layout');
  await type(h, 'Talrevier'); await clickSummary(h);
  assert.equal(openState(h), 'false'); assert.equal(panel(h).open, false); assert.equal(input(h).value, 'Talrevier');
  assert.equal(preview.hasAttribute('inert'), false); assert.equal(preview.hasAttribute('aria-hidden'), false); assert.equal(mapFrames.at(-1).externalPanelOpen, false);
  await clickSummary(h); assert.equal(input(h).value, 'Talrevier'); assert.ok(exactButton(h.container, 'Revier Synthetisches Talrevier öffnen'));
  assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

test('Native details toggle events converge with controlled state and repeated equal events do not clear search', async t => {
  const h = await ready(t), requests = h.requests.length;
  await nativeAct(() => { panel(h).open = true; }); assert.equal(openState(h), 'true'); await type(h, 'Wald');
  const search = panel(h); await h.act(() => nativeProps(search).onToggle({ target: search, currentTarget: search }));
  assert.equal(openState(h), 'true'); assert.equal(input(h).value, 'Wald');
  await nativeAct(() => { search.open = false; }); assert.equal(openState(h), 'false'); assert.equal(input(h).value, 'Wald');
  assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

test('Opening nested source details preserves focus without reopening the keyboard or closing search', async t => {
  const h = await ready(t); await clickSummary(h); await type(h, 'Wald');
  const nested = panel(h).querySelector('details.sources'), summary = nested.querySelector('summary'); summary.focus();
  await nativeAct(() => summary.click());
  assert.equal(nested.open, true); assert.equal(h.dom.window.document.activeElement, summary); assert.equal(openState(h), 'true'); assert.equal(input(h).value, 'Wald');
  assert.equal(privateActions(h), 0);
});

test('A rejected territory adoption keeps the search query, results and full-page search available', async t => {
  const h = await ready(t, { onChoose: () => false }), requests = h.requests.length;
  await clickSummary(h); await type(h, 'Wald'); await h.click('Revier Synthetisches Waldrevier öffnen');
  assert.equal(openState(h), 'true'); assert.equal(input(h).value, 'Wald'); assert.ok(exactButton(h.container, 'Revier Synthetisches Waldrevier öffnen'));
  assert.match(h.container.querySelector('[role="alert"]').textContent, /konnte nicht geöffnet/); assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

test('A rejected chooser cancellation preserves local search when it is reopened', async t => {
  const h = await ready(t, { onCancel: () => false }), requests = h.requests.length;
  await clickSummary(h); await type(h, 'Tal'); await clickSummary(h); await h.click('Revierauswahl schliessen');
  assert.equal(openState(h), 'false'); assert.match(h.container.querySelector('[role="alert"]').textContent, /konnte nicht geöffnet/);
  await clickSummary(h); assert.equal(openState(h), 'true'); assert.equal(input(h).value, 'Tal');
  assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

for (const transition of ['source', 'account', 'scope']) test(`A retained search toggle cannot reopen a successor after ${transition}`, async t => {
  const h = await ready(t); await clickSummary(h); await type(h, 'Wald');
  const oldPanel = panel(h), toggle = nativeProps(oldPanel).onToggle;
  if (transition === 'source') {
    await nativeAct(() => nativeProps(h.container.querySelector('select[aria-label="Region wählen"]')).onChange({ target: { value: sources.getRevierBoundarySource('CH', 'LU').id } }));
    await h.reply(h.requests.at(-1), catalogue({ region: 'LU' }));
  } else { await h.render(transition === 'account' ? { accountKey: B } : { scopeKey: {} }); await h.reply(h.requests.at(-1), catalogue({ accountKey: transition === 'account' ? B : A })); }
  assert.equal(openState(h), 'false'); assert.equal(input(h).value, '');
  const requests = h.requests.length, heading = chooser(h).querySelector('h2'); heading.focus();
  await h.act(() => invokeOpenWithoutNativeEvent(oldPanel, toggle));
  assert.equal(openState(h), 'false'); assert.equal(input(h).value, ''); assert.equal(h.dom.window.document.activeElement, heading);
  assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

for (const transition of ['unmount', 'logout', 'disabled', 'route']) test(`A retained search toggle is inert after ${transition}`, async t => {
  const h = await ready(t); await clickSummary(h); const oldPanel = panel(h), toggle = nativeProps(oldPanel).onToggle;
  if (transition === 'unmount') await h.unmount();
  else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else if (transition === 'disabled') await h.render({ disabled: true });
  else h.dom.window.history.replaceState({}, '', '/andere-seite');
  const requests = h.requests.length, focus = h.dom.window.document.createElement('button'); h.dom.window.document.body.append(focus); focus.focus();
  await h.act(() => invokeOpenWithoutNativeEvent(oldPanel, toggle));
  assert.equal(h.dom.window.document.activeElement, focus); assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

test('A retained search toggle cannot cover the long-name form and returning preserves its filtered search', async t => {
  const name = 'Langer synthetischer Originalname '.repeat(4).trim(), body = catalogue({ rows: [{ id: '1', name, kind: 'territory', status: 'ready' }] });
  const h = await ready(t, {}, body); await clickSummary(h); await type(h, 'Originalname');
  const oldPanel = panel(h), toggle = nativeProps(oldPanel).onToggle, requests = h.requests.length;
  await h.click(`Revier ${name} öffnen`); const field = h.container.querySelector('form input'); assert.ok(field); assert.equal(h.dom.window.document.activeElement, field);
  assert.equal(openState(h), 'false'); assert.ok(chooser(h).classList.contains('longForm')); assert.equal(panel(h), null);
  await h.act(() => invokeOpenWithoutNativeEvent(oldPanel, toggle)); assert.equal(h.dom.window.document.activeElement, field); assert.equal(openState(h), 'false');
  await h.click('Zur Revierliste'); assert.equal(openState(h), 'true'); assert.equal(input(h).value, 'Originalname'); assert.ok(h.dom.window.document.activeElement === input(h), 'Returning to the open search must focus its input after all effects');
  assert.equal(h.requests.length, requests); assert.equal(privateActions(h), 0);
});

test('The search uses the full measured keyboard tool bounds independently of persistent and regional headers', async t => {
  const h = await viewportFixture(t); await h.flush(); Object.assign(h.viewport, { height: 350 }); await h.fire();
  assert.equal(h.window.innerHeight, 800); assert.deepEqual(h.style(), { '--revier-panel-top': '0px', '--revier-panel-bottom': '546px', '--revier-panel-height': '254px' });
  const postcss = dependencies.local('postcss'), choice = postcss.parse(fs.readFileSync(path.join(__dirname, '../styles/RevierTerritoryChoice.module.css'), 'utf8'));
  const rules = selector => { const found = []; choice.walkRules(rule => { if (rule.selector === selector) found.push(Object.fromEntries(rule.nodes.filter(node => node.type === 'decl').map(node => [node.prop, node.value]))); }); return found; };
  const full = rules('.choice.searchOpen'); assert.equal(full.length, 1); assert.equal(full[0].position, 'fixed'); assert.equal(full[0].inset, 'var(--revier-panel-top,0px) 0 var(--revier-panel-bottom,88px)'); assert.equal(full[0].height, 'auto');
  assert.deepEqual(rules('.choice.searchOpen>header,.choice.searchOpen>.limit'), [{ display: 'none' }]);
  assert.ok(rules('.searchPanel[open]').some(rule => rule.overflow === 'auto' && rule.inset === '0'));
  assert.ok(rules('.mapPreview').some(rule => rule.height === '100%' && rule['min-height'] === '0'));
  assert.deepEqual(rules('.choice.searchOpen .mapPreview'), [{ visibility: 'hidden', 'pointer-events': 'none' }]);
  const main = postcss.parse(fs.readFileSync(path.join(__dirname, '../styles/MeinRevier.module.css'), 'utf8')); let raised = false;
  main.walkRules(rule => { if (rule.selector !== '.territoryChoice') return; rule.walkDecls('z-index', value => { if (Number(value.value) >= Number(full[0]['z-index'])) raised = true; }); });
  assert.equal(raised, true, 'The search ancestor rises above the persistent own-territory selector');
  let headerHidden = false; main.walkRules(rule => { if (rule.selector === '.mapPage:has([data-revier-search-open="true"]) .mapHeading') rule.walkDecls('visibility', value => { if (value.value === 'hidden') headerHidden = true; }); });
  assert.equal(headerHidden, true, 'The persistent selection is hidden while search owns the full tool page');
});

test('A held real Canvas boundary action cannot select through the full-page search and the current action resumes after closing', async t => {
  const h = await realMapFixture(t), body = catalogue(); await h.reply(h.requests.at(-1), body);
  assert.ok(googleFrames.length > 0); const old = googleFrames.at(-1).onBoundary, key = `official:${body.source.id}:1`, requests = h.requests.length;
  await clickSummary(h); assert.equal(openState(h), 'true'); assert.equal(googleFrames.at(-1).disabled, true);
  await h.act(() => { old(key); googleFrames.at(-1).onBoundary(key); }); assert.equal(h.chosen.length, 0); assert.equal(h.requests.length, requests);
  await clickSummary(h); assert.equal(openState(h), 'false'); assert.equal(googleFrames.at(-1).disabled, false);
  await h.act(() => googleFrames.at(-1).onBoundary(key)); assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, '1');
  assert.equal(h.requests.length, requests); assert.equal(h.created.length + h.cancelled.length, 0);
});

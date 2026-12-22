// Independent real ReactDOM/StrictMode regressions. Synthetic forecasts,
// accounts, router commits and SDK only; no provider/GPS/storage/account calls.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
function fixtureOnly(name, stop, exported) {
  const file = path.join(__dirname, name), source = fs.readFileSync(file, 'utf8'), end = source.indexOf(stop), module = { exports: {} };
  assert.ok(end > 0, 'Fixture-only prefix: ' + name);
  new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports={' + exported + '};')(createRequire(file), module, module.exports, path.dirname(file));
  return module.exports;
}
const { fixture: weatherFixture, model, START, propsOf } = fixtureOnly('test-revier-map-weather-integration.cjs', '\ntest(', 'fixture,model,START,propsOf');
const { fixture: mapFixture } = fixtureOnly('test-revier-map-cleanup.cjs', '\ntest(', 'fixture');
const { fixture: googleFixture } = fixtureOnly('test-revier-google-weather.cjs', '\ntest(', 'fixture');
const { fixture: mainFixture, dto, settings, A } = fixtureOnly('test-revier-ui-dom.cjs', '\ntest(', 'fixture,dto,settings,A');
const display = createLoader()('lib/revier-weather-display.js');
const from = (direction, speed = 5) => display.getRevierWindDisplay({ windSpeed: speed, ...(direction === null ? {} : { windDirection: direction }) });
const sector = root => root.querySelector('[data-revier-wind-sector]');
const originDot = root => root.querySelector('[data-revier-wind-origin]');
const hud = h => [...h.container.querySelectorAll('[data-revier-windrose]')].find(node => node.parentElement.classList.contains('control'));
const closeEnough = (actual, expected, message) => assert.ok(Math.abs(Number(actual) - expected) < .001, message + ': ' + actual + ' / ' + expected);
function position(rose, x, y) { const dot = originDot(rose); assert.ok(dot); closeEnough(dot.getAttribute('cx'), x, 'FROM dot x'); closeEnough(dot.getAttribute('cy'), y, 'FROM dot y'); }
function noDirection(rose, state) { assert.ok(rose); assert.equal(rose.dataset.windroseState, state); assert.equal(Boolean(sector(rose)), false); assert.equal(Boolean(originDot(rose)), false); }

async function roseFixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/rose', pretendToBeVisual: true }), previous = new Map();
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })) { previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { configurable: true, writable: true, value }); }
  const Component = createLoader()('components/RevierWindRose.js').default, container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  let props = initial;
  async function render(next = {}) { props = { ...props, ...next }; await React.act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(Component, props)))); }
  t.after(async () => { await React.act(async () => root.unmount()); dom.window.close(); for (const [name, descriptor] of previous) descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]; });
  await render(); return { container, render, get rose() { return container.querySelector('svg'); } };
}

test('The real rose marks wind FROM, not its opposite flow, in actual rotated screen coordinates', async t => {
  const h = await roseFixture(t);
  for (const [direction, heading, x, y] of [[0,0,40,19],[0,90,19,40],[90,90,40,19],[180,270,19,40],[270,180,61,40],[225,45,40,61]]) {
    const wind = from(direction); await h.render({ wind, heading }); position(h.rose, x, y); const arc = sector(h.rose); assert.ok(arc); assert.match(arc.getAttribute('d'), /^M [-\d.]+ [-\d.]+ A 21 21 0 0 1 [-\d.]+ [-\d.]+$/); assert.equal(arc.getAttribute('fill'), 'none'); assert.equal(arc.hasAttribute('marker-end'), false);
    assert.equal(h.rose.querySelectorAll('text').length, 4); assert.match(h.rose.getAttribute('aria-label'), new RegExp('aus ' + wind.from));
    assert.equal([...h.rose.querySelectorAll('path')].some(node => node.getAttribute('d') === display.REVIER_WIND_ARROW_PATH), false, 'No old arrowhead path');
  }
  await h.render({ wind: from(0), heading: 90 }); const north = [...h.rose.querySelectorAll('text')].find(node => node.textContent === 'N');
  closeEnough(north.getAttribute('x'), 10, 'North moves left at actual heading90'); closeEnough(north.getAttribute('y'), 40, 'North stays centred vertically');
});

test('Calm, missing and unloaded wind keep a neutral compass while unknown orientation invents no cardinal labels', async t => {
  const h = await roseFixture(t, { known: true, heading: 180 });
  for (const [wind, state] of [[null,'unloaded'],[from(180,0),'calm'],[from(null),'missing-direction']]) { await h.render({ wind }); noDirection(h.rose, state); assert.equal(h.rose.querySelectorAll('text').length, 4); }
  for (const heading of [90, NaN, Infinity, '90']) { await h.render({ wind: from(0), heading, known: heading === 90 ? false : true }); noDirection(h.rose, 'unknown-orientation'); assert.equal(h.rose.textContent, '?'); assert.equal(h.rose.dataset.windroseHeading, 'unknown'); assert.match(h.rose.getAttribute('aria-label'), /Kartenausrichtung nicht verfügbar/); }
});

test('Decorative weather roses retain the real geometry without duplicating the accessible weather-button description', async t => {
  const h = await roseFixture(t, { wind: from(90), decorative: true, size: 21 }); position(h.rose, 61, 40); assert.equal(h.rose.getAttribute('aria-hidden'), 'true'); assert.equal(h.rose.hasAttribute('aria-label'), false); assert.equal(h.rose.hasAttribute('role'), false); assert.equal(h.rose.getAttribute('width'), '21');
});

test('Actual SVG map uses a fixed FROM rose, an on-demand forecast point and the existing north-reset action', async t => {
  const h = await weatherFixture(t), before = JSON.stringify(h.props.territory); await h.load(); assert.equal(h.point(), null);
  await h.click('Prognosepunkt auf der Karte zeigen'); assert.ok(h.point()); assert.equal(h.point().querySelector('path'), null); assert.match(h.point().getAttribute('aria-label'), /18 km\/h aus N/);
  position(hud(h), 40, 19); assert.equal(hud(h).closest('svg.surface'), null, 'HUD is outside the rotating map surface');
  await h.open(); await h.change(model().entries[1].time); assert.equal(h.point(), null); await h.click('Prognosepunkt auf der Karte zeigen'); position(hud(h), 61, 40); assert.match(h.point().textContent, /4\s*°C/);
  await h.click('Kartenwerkzeuge'); assert.equal(h.point(), null); const slider = h.container.querySelector('input[aria-label="Kartendrehung"]'); assert.ok(slider); await h.act(() => propsOf(slider).onChange({ target: { value: '90' } })); await h.click('Kartenwerkzeuge schliessen'); position(hud(h), 40, 19); assert.equal(hud(h).dataset.windroseHeading, '90');
  await h.click('Karte nach Norden ausrichten'); position(hud(h), 61, 40); assert.equal(hud(h).dataset.windroseHeading, '0'); assert.equal(h.jobs.length, 1); assert.equal(h.created.length + h.navigated.length, 0); assert.equal(JSON.stringify(h.props.territory), before);
});

test('Actual cached replacement, calm, missing direction and expiry never leave an old sector or spatial arrow', async t => {
  const h = await weatherFixture(t), calm = model(); calm.entries[0] = { ...calm.entries[0], windSpeed: 0, windDirection: 180 };
  await h.load(calm); await h.click('Kartenwetter schliessen'); noDirection(hud(h), 'calm'); assert.equal(h.point(), null);
  await h.open(); await h.click('Prognosepunkt auf der Karte zeigen'); assert.ok(h.point()); assert.equal(h.point().querySelector('path'), null);
  await h.open(); await h.click('Prognose laden'); await h.click('Kartenwetter schliessen'); noDirection(hud(h), 'unloaded'); assert.equal(Boolean(h.point()), false);
  await h.respond(h.jobs.at(-1), model({ direction: false })); noDirection(hud(h), 'missing-direction'); assert.equal(h.point(), null);
  await h.open(); await h.click('Prognosepunkt auf der Karte zeigen'); assert.ok(h.point());
  await h.open(); await h.click('Prognose laden'); await h.respond(h.jobs.at(-1), model()); await h.click('Kartenwetter schliessen'); assert.ok(sector(hud(h)));
  h.setNow(START + 8 * 3600000); await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('focus'))); noDirection(hud(h), 'unloaded'); assert.equal(Boolean(h.point()), false); assert.equal(h.container.querySelector('[data-revier-map-weather]'), null); assert.match(h.button('Wind & Wetter').title, /abgelaufen/); assert.equal(h.button('Wind & Wetter').getAttribute('data-weather-phase'), 'expired'); assert.equal(h.jobs.length, 3);
});

test('Map HUD is absent behind permission, tool pages, placement and insufficient height, then restores as one control', async t => {
  const h = await mapFixture(t); assert.equal(Boolean(hud(h)), false); await h.click('Nur Grenzen anzeigen'); assert.ok(hud(h)); assert.equal(h.container.querySelectorAll('.tools .compass,.tools .north').length, 0);
  await h.click('Kartenebenen'); assert.equal(Boolean(hud(h)), false); await h.click('Kartenebenen schliessen'); assert.ok(hud(h));
  await h.click('Neuen Eintrag auf der Karte anlegen'); assert.equal(Boolean(hud(h)), false); await h.act(() => propsOf(h.container.querySelector('.canvas')).onKeyDown({ key: 'Escape', target: h.container.querySelector('.canvas'), currentTarget: h.container.querySelector('.canvas'), preventDefault() {} })); assert.ok(hud(h));
  await h.render({ externalPanelOpen: true }); assert.equal(Boolean(hud(h)), false); await h.render({ externalPanelOpen: false }); await h.resize(360, 299, 44); assert.equal(Boolean(hud(h)), false); await h.resize(360, 300, 44); assert.ok(hud(h)); assert.equal(h.created.length + h.boundaryActions.length, 0);
});

test('Standalone Canvas validates the optional selector reserve without altering its measured map or geometry', async t => {
  const h = await mapFixture(t); await h.click('Nur Grenzen anzeigen'); const map = h.container.querySelector('[data-revier-map]'), geometry = JSON.stringify(h.props.territory), viewBox = h.surface().getAttribute('viewBox');
  for (const [input, expected] of [[0,0],[80.2,81],[4096,4096],[-1,0],[4097,0],[NaN,0],[Infinity,0],['80',0],[null,0]]) { await h.render({ selectionHeaderHeight: input }); assert.equal(map.style.getPropertyValue('--revier-selection-header-height'), expected + 'px'); assert.equal(h.surface().getAttribute('viewBox'), viewBox); }
  assert.equal(JSON.stringify(h.props.territory), geometry); assert.equal(h.created.length + h.boundaryActions.length, 0);
});

test('Real Google weather features preserve validated bearings but every current marker is a neutral non-clickable circle', async t => {
  const h = await googleFixture(t), map = h.map, layer = h.layer;
  for (const bearing of [0,90,180,270,359.999,null]) { await h.render({ weather: { point: [8.12,47.12], flowBearing: bearing } }); const feature = layer.getFeatureById('weather'), style = layer.style(feature); assert.ok(feature); assert.equal(style.icon.path, h.sdk.namespace.SymbolPath.CIRCLE); assert.equal(style.icon.rotation, 0); assert.equal(style.clickable, false); assert.equal(feature.value.properties.flowBearing, bearing); assert.ok(h.map === map); assert.ok(h.layer === layer); }
  const feature = layer.getFeatureById('weather'); await h.call(layer.handler('click'), { feature }); assert.equal(h.selected.length + h.placed.length, 0);
});

test('A disabled replacement removes the obsolete Google model point and re-enabling adopts only the latest neutral point', async t => {
  const h = await googleFixture(t), layer = h.layer, map = h.map, loadCalls = h.loadCalls;
  await h.render({ disabled: true, weather: null }); assert.equal(Boolean(layer.getFeatureById('weather')), false);
  await h.render({ weather: { point: [8.13,47.13], flowBearing: 90 } }); assert.equal(Boolean(layer.getFeatureById('weather')), false);
  await h.render({ weather: { point: [8.14,47.14], flowBearing: 270 } }); await h.render({ disabled: false }); const feature = layer.getFeatureById('weather'); assert.ok(feature); assert.equal(JSON.stringify(feature.value.geometry.coordinates), '[8.14,47.14]'); assert.equal(layer.style(feature).icon.path, h.sdk.namespace.SymbolPath.CIRCLE); assert.equal(layer.style(feature).icon.rotation, 0); assert.ok(h.map === map); assert.equal(h.loadCalls, loadCalls);
  await h.render({ weather: null }); assert.equal(Boolean(layer.getFeatureById('weather')), false); assert.equal(layer.features.size, h.props.boundaries.length + h.props.markers.length);
});

// Navigation cases below exercise the actual parent and actual Canvas together.
const ownSelect = h => { const found = h.container.querySelectorAll('select[aria-label="Revier auswählen"]'); assert.equal(found.length, 1, 'One persistent own-territory selector'); return found[0]; };
const puts = h => h.calls.filter(call => call.options.method === 'PUT');
const choose = (h, value, handler = h.nativeProps(ownSelect(h)).onChange) => h.act(() => handler({ target: { value } }));
const confirmation = h => h.container.querySelector('[data-revier-switch-confirm]');
const mainButton = (h, label) => { const found = [...h.container.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(found.length, 1, label); return found[0]; };
const clickMain = (h, label) => h.act(() => mainButton(h, label).dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true })));
async function readyMain(t, dirty = false, extra = false) {
  const value = settings(); if (extra) value.territories.push({ ...value.territories[1], id: 'drittes', name: 'Drittes Testrevier' });
  const h = await mainFixture(t, { query: dirty ? { ansicht: 'planung', revier: 'wald', q: 'retained-context' } : { revier: 'wald', q: 'retained-context' } }); await h.ready(value); await h.sources();
  if (dirty) { const plan = h.planApi.createRevierPlan('wald', '33333333-3333-4333-8333-333333333333'); await h.act(() => h.planning.at(-1).onSavePlan({ ...plan, title: 'Accepted local plan', startsAt: '2026-12-05T12:00', endsAt: '2026-12-05T12:30' })); await h.route({ revier: 'wald', q: 'retained-context' }); }
  if (h.container.querySelector('button[aria-label="Nur Grenzen anzeigen"]')) await clickMain(h, 'Nur Grenzen anzeigen');
  return h;
}
async function openEntry(h, name = 'Unaccepted local entry') { if (h.container.querySelector('button[aria-label="Nur Grenzen anzeigen"]')) await clickMain(h, 'Nur Grenzen anzeigen'); await clickMain(h, 'Neuen Eintrag auf der Karte anlegen'); await clickMain(h, 'Mittelpunkt wählen'); const panel = h.container.querySelector('[data-map-entry-panel]'); assert.ok(panel); await h.act(() => h.nativeProps(panel.querySelector('input[maxlength="80"]')).onChange({ target: { value: name } })); return panel; }

test('Selecting a territory commits through push and genuine Back while preserving accepted drafts without an extra save', async t => {
  const h = await readyMain(t, true), initialAddress = h.router.asPath; await choose(h, 'zweites'); assert.equal(h.navigations.length, 1); assert.equal(ownSelect(h).value, 'wald'); assert.equal(Boolean(confirmation(h)), false); assert.equal(ownSelect(h).disabled, true); const navigation = h.navigations[0]; assert.equal(navigation.href.query.q, 'retained-context'); assert.equal(navigation.href.query.revier, 'zweites'); assert.equal(navigation.options.shallow, true);
  await h.act(() => navigation.resolve(true)); assert.equal(ownSelect(h).value, 'wald', 'Acceptance alone is not a URL commit'); const next = navigation.href.pathname + '?' + new URLSearchParams(navigation.href.query); h.dom.window.history.pushState({}, '', next); await h.route(navigation.href.query); assert.equal(ownSelect(h).value, 'zweites'); assert.match(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(puts(h).length, 0);
  await new Promise(resolve => { h.dom.window.addEventListener('popstate', resolve, { once: true }); h.dom.window.history.back(); }); assert.equal(h.dom.window.location.pathname + h.dom.window.location.search, initialAddress); await h.route(Object.fromEntries(new URLSearchParams(h.dom.window.location.search))); assert.equal(ownSelect(h).value, 'wald'); assert.equal(puts(h).length, 0);
  let pending; await h.act(() => { pending = h.nativeProps(h.button('Im Konto speichern')).onClick(); }); const request = puts(h)[0]; assert.ok(request); const sent = JSON.parse(request.options.body); assert.equal(sent.territories[0].plans[0].title, 'Accepted local plan'); assert.equal(sent.territories[1].plans?.length || 0, 0); await h.respond(request, dto(sent, A, 4)); await pending; assert.equal(puts(h).length, 1);
});

test('Current territory, missing, empty, array and unknown choices are no-ops before push or confirmation', async t => { const h = await readyMain(t); for (const value of ['wald', '', undefined, ['zweites'], 'unknown']) await choose(h, value); assert.equal(h.navigations.length, 0); assert.equal(Boolean(confirmation(h)), false); assert.equal(puts(h).length, 0); assert.equal(ownSelect(h).value, 'wald'); });

for (const transition of ['raw-address','committed-other-origin','logout','unmount']) test('Retained own-territory choice is inert after ' + transition, async t => {
  const h = await readyMain(t), held = h.nativeProps(ownSelect(h)).onChange;
  if (transition === 'raw-address') h.dom.window.history.replaceState({}, '', h.router.asPath + '#new-native-context');
  else if (transition === 'committed-other-origin') await h.route({ revier: 'wald', q: 'different' }, () => held({ target: { value: 'zweites' } }));
  else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  let reads = 0; await h.act(() => held({ get target() { reads++; throw Error('A stale event must not be inspected'); } })); assert.equal(reads, 0); assert.equal(h.navigations.length, 0); assert.equal(puts(h).length, 0);
});

test('Pending revision-bound save blocks even a retained selector before React commits, then releases the current choice', async t => {
  const h = await readyMain(t, true), held = h.nativeProps(ownSelect(h)).onChange; await h.act(() => { h.nativeProps(h.button('Im Konto speichern')).onClick(); held({ target: { value: 'zweites' } }); }); assert.equal(puts(h).length, 1); assert.equal(h.navigations.length, 0); assert.equal(ownSelect(h).disabled, true);
  await h.respond(puts(h)[0], { message: 'Synthetic retained draft' }, 503); assert.equal(ownSelect(h).disabled, false); await choose(h, 'zweites'); assert.equal(h.navigations.length, 1); assert.equal(puts(h).length, 1); await h.act(() => h.navigations[0].resolve(false)); assert.equal(ownSelect(h).value, 'wald'); assert.match(h.container.textContent, /Ungespeicherter Entwurf/);
});

test('Rejected and failed confirmed changes preserve unaccepted entry input until an actual committed URL retires it', async t => {
  const h = await readyMain(t), panel = await openEntry(h); await choose(h, 'zweites'); assert.ok(confirmation(h)); assert.equal(confirmation(h).getAttribute('role'), 'group'); assert.equal(h.navigations.length, 0);
  await clickMain(h, 'Offene Eingaben verwerfen und wechseln'); assert.equal(h.navigations.length, 1); await h.act(() => h.navigations[0].resolve(false)); assert.ok(panel.isConnected); assert.equal(panel.querySelector('input[maxlength="80"]').value, 'Unaccepted local entry'); assert.ok(confirmation(h));
  await clickMain(h, 'Offene Eingaben verwerfen und wechseln'); await h.act(() => h.navigations[1].reject(new Error('Synthetic navigation refused'))); assert.ok(panel.isConnected); assert.ok(confirmation(h)); assert.equal(puts(h).length, 0);
  await clickMain(h, 'Offene Eingaben verwerfen und wechseln'); await h.act(() => h.navigations[2].resolve(true)); assert.ok(panel.isConnected); assert.ok(confirmation(h)); assert.equal(ownSelect(h).value, 'wald'); await h.route(h.navigations[2].href.query); assert.equal(ownSelect(h).value, 'zweites'); assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false); assert.equal(Boolean(confirmation(h)), false); assert.equal(puts(h).length, 0);
});

test('A newer inline switch request owns confirm and cancel; current cancel keeps the form and its input', async t => {
  const h = await readyMain(t, false, true), panel = await openEntry(h); await choose(h, 'zweites'); const oldConfirm = h.nativeProps(h.button('Offene Eingaben verwerfen und wechseln')).onClick, oldCancel = h.nativeProps(h.button('Hier bleiben')).onClick;
  await h.act(() => { h.nativeProps(ownSelect(h)).onChange({ target: { value: 'drittes' } }); oldConfirm(); oldCancel(); }); assert.ok(confirmation(h)); assert.equal(h.navigations.length, 0); assert.ok(panel.isConnected);
  await clickMain(h, 'Hier bleiben'); assert.equal(Boolean(confirmation(h)), false); assert.ok(panel.isConnected); assert.equal(panel.querySelector('input[maxlength="80"]').value, 'Unaccepted local entry'); assert.equal(puts(h).length, 0);
});

test('The measured persistent header reserves its real height, ignores page magnification and preserves viewport bounds', async t => {
  const h = await mainFixture(t, { query: { revier: 'wald' } }), observers = [], oldObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver'), prototype = h.dom.window.HTMLElement.prototype, oldRect = prototype.getBoundingClientRect;
  let height = 60.2;
  class ResizeDouble { constructor(callback) { this.callback = callback; this.elements = []; this.disconnected = false; observers.push(this); } observe(node) { this.elements.push(node); } disconnect() { this.disconnected = true; } }
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: ResizeDouble });
  prototype.getBoundingClientRect = function () { return this.classList.contains('mapHeading') ? { left: 12, top: 32, width: 240, height, right: 252, bottom: 32 + height } : oldRect.call(this); };
  const visual = new h.dom.window.EventTarget(); Object.assign(visual, { height: 500, offsetTop: 20, scale: 1 }); Object.defineProperty(h.dom.window, 'visualViewport', { configurable: true, value: visual }); Object.defineProperty(h.dom.window, 'innerHeight', { configurable: true, value: 900 });
  t.after(() => { prototype.getBoundingClientRect = oldRect; oldObserver ? Object.defineProperty(globalThis, 'ResizeObserver', oldObserver) : delete globalThis.ResizeObserver; });
  await h.ready(); await h.sources(); const header = ownSelect(h).closest('.mapHeading'), map = h.container.querySelector('[data-revier-map]'); assert.ok(header); assert.equal(map.style.getPropertyValue('--revier-selection-header-height'), '85px');
  height = 140; await h.act(() => observers.filter(item => item.elements.includes(header) && !item.disconnected).forEach(item => item.callback())); assert.equal(map.style.getPropertyValue('--revier-selection-header-height'), '164px');
  await openEntry(h); const panel = h.container.querySelector('[data-map-entry-panel]'); assert.equal(panel.style.getPropertyValue('--revier-selection-header-height'), '164px'); assert.ok(header.isConnected); assert.equal(ownSelect(h).disabled, false);
  visual.scale = 2; height = 200; await h.act(() => visual.dispatchEvent(new h.dom.window.Event('resize'))); assert.equal(map.style.getPropertyValue('--revier-selection-header-height'), '164px', 'Browser magnification does not replace valid header geometry');
  visual.scale = 1; visual.height = 150; await h.act(() => visual.dispatchEvent(new h.dom.window.Event('resize'))); assert.equal(map.style.getPropertyValue('--revier-selection-header-height'), '150px'); assert.equal(panel.style.getPropertyValue('--revier-panel-top'), '20px'); assert.equal(panel.style.getPropertyValue('--revier-panel-bottom'), '730px'); assert.equal(puts(h).length + h.navigations.length, 0);
  const css = local('postcss').parse(fs.readFileSync(path.join(__dirname, '../styles/MeinRevier.module.css'), 'utf8')), parentRules = [];
  const chooserSelectors = new Set(['.mapPage:has([data-revier-search-open="true"]) .mapHeading', '.mapPage:has([data-revier-region-choice-map]) .mapHeading']), chooserRules = [];
  css.walkRules(rule => { if (/(?:^|\s)\.mapHeading$/.test(rule.selector)) { const values = {}; rule.walkDecls(declaration => { values[declaration.prop] = declaration.value; }); if (chooserSelectors.has(rule.selector)) chooserRules.push({ selector: rule.selector, values }); else parentRules.push(values); } });
  assert.deepEqual(chooserRules.map(rule => rule.selector).sort(), [...chooserSelectors].sort(), 'Only the two exact deliberate chooser modes hide the persistent header');
  for (const rule of chooserRules) assert.deepEqual(rule.values, { visibility: 'hidden' }, 'Each deliberate chooser exception has exactly visibility:hidden and no extra suppression');
  let touchMinimum = null, mobileRight = null; css.walkRules(rule => { if (rule.selector === '.mapHeading .hero select') rule.walkDecls('min-height', declaration => { touchMinimum = declaration.value; }); if (rule.selector === '.mapHeading') { let mobile = false; for (let parent = rule.parent; parent; parent = parent.parent) if (parent.type === 'atrule' && parent.name === 'media' && /max-width\s*:\s*899px/.test(parent.params)) mobile = true; if (mobile) rule.walkDecls('right', declaration => { mobileRight = declaration.value; }); } }); assert.equal(touchMinimum, '44px', 'The persistent native selector keeps a 44px touch height'); assert.equal(mobileRight, '128px', 'The persistent mobile selector reserves the GPS and weather controls'); assert.ok(parentRules.some(values => Number(values['z-index']) > 20), 'The actual selector sits above tool pages'); assert.equal(parentRules.some(values => values.visibility === 'hidden' || values.display === 'none' || values['pointer-events'] === 'none'), false);
});

test('One enabled selector remains available in layers, weather, Info and empty boundary management without phantom confirmations', async t => {
  const h = await readyMain(t);
  for (const page of ['layers','weather','info','boundary']) {
    if (page === 'weather') await clickMain(h, 'Wind & Wetter');
    else if (page === 'info') await h.act(() => h.container.querySelector('footer .creditLine>details>summary').dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true })));
    else { await clickMain(h, page === 'boundary' ? 'Kartenwerkzeuge' : 'Kartenebenen'); if (page === 'boundary') await clickMain(h, 'Reviergrenze verwalten'); }
    assert.equal(ownSelect(h).disabled, false); await choose(h, 'zweites'); assert.equal(Boolean(confirmation(h)), false); const navigation = h.navigations.at(-1); assert.ok(navigation); assert.equal(ownSelect(h).value, 'wald'); await h.act(() => navigation.resolve(false)); assert.equal(ownSelect(h).disabled, false);
    await clickMain(h, { layers: 'Kartenebenen schliessen', weather: 'Kartenwetter schliessen', info: 'Kartenlegende schliessen', boundary: 'Grenzverwaltung schliessen' }[page]);
  }
  assert.equal(h.navigations.length, 4); assert.equal(puts(h).length, 0);
});

test('Replacing an unaccepted import invalidates its old confirmation; failed navigation keeps the new preview', async t => {
  const h = await readyMain(t); await clickMain(h, 'Kartenwerkzeuge'); await clickMain(h, 'Reviergrenze verwalten'); const input = h.container.querySelector('details.boundaryTools input[type="file"]'); assert.ok(input);
  async function preview(name, x) { const text = JSON.stringify({ type: 'Polygon', coordinates: [[[x,47],[x+.01,47],[x+.01,47.01],[x,47.01],[x,47]]] }); await React.act(async () => h.nativeProps(input).onChange({ target: { value: 'synthetic', files: [{ name, size: text.length, text: async () => text }] } })); }
  await preview('first.geojson', 8); await choose(h, 'zweites'); const old = h.nativeProps(mainButton(h, 'Offene Eingaben verwerfen und wechseln')).onClick;
  await preview('second.geojson', 8.1); assert.equal(Boolean(confirmation(h)), false); await h.act(() => old()); assert.equal(h.navigations.length, 0); const currentPreview = h.container.querySelector('[aria-label="Importvorschau"]'); assert.ok(currentPreview); assert.match(currentPreview.textContent, /second\.geojson/);
  await choose(h, 'zweites'); await clickMain(h, 'Offene Eingaben verwerfen und wechseln'); await h.act(() => h.navigations[0].resolve(false)); assert.ok(currentPreview.isConnected); assert.match(currentPreview.textContent, /second\.geojson/); assert.ok(confirmation(h));
  await clickMain(h, 'Hier bleiben'); assert.equal(Boolean(confirmation(h)), false); assert.ok(currentPreview.isConnected); assert.equal(h.container.querySelector('path.boundary'), null, 'The preview was never silently adopted'); assert.equal(puts(h).length, 0);
});

test('A discarded sketch cannot lend an old confirmation to a new sketch generation on the same map', async t => {
  const h = await readyMain(t); async function draw() { await clickMain(h, 'Kartenwerkzeuge'); await clickMain(h, 'Eigene Grenze zeichnen'); const node = h.container.querySelector('svg.sketchOverlay'); assert.ok(node); return node; }
  const first = await draw(); await choose(h, 'zweites'); const old = h.nativeProps(mainButton(h, 'Offene Eingaben verwerfen und wechseln')).onClick; await clickMain(h, 'Abbrechen'); assert.equal(Boolean(confirmation(h)), false); const second = await draw(); assert.ok(first !== second); assert.equal(first.isConnected, false);
  await h.act(() => old()); assert.equal(h.navigations.length, 0); assert.ok(second.isConnected); await choose(h, 'zweites'); await clickMain(h, 'Offene Eingaben verwerfen und wechseln'); await h.act(() => h.navigations[0].resolve(true)); assert.ok(second.isConnected); await h.route(h.navigations[0].href.query); assert.equal(ownSelect(h).value, 'zweites'); assert.equal(Boolean(h.container.querySelector('svg.sketchOverlay')), false); assert.equal(puts(h).length, 0);
});

for (const transition of ['raw-address','account-rejection','unmount']) test('Retained inline confirmation and cancellation are inert after ' + transition, async t => {
  const h = await mainFixture(t, { query: { revier: 'wald' } }); await h.ready(); const sourceRequest = h.calls.filter(call => call.url.startsWith('/api/revier/updates?')).at(-1); await openEntry(h); await choose(h, 'zweites'); const confirm = h.nativeProps(mainButton(h, 'Offene Eingaben verwerfen und wechseln')).onClick, cancel = h.nativeProps(mainButton(h, 'Hier bleiben')).onClick;
  if (transition === 'raw-address') h.dom.window.history.replaceState({}, '', h.router.asPath + '#new-context');
  else if (transition === 'account-rejection') { assert.ok(sourceRequest); await h.respond(sourceRequest, { message: 'Synthetic changed account' }, 403); }
  else await h.unmount();
  await h.act(() => { confirm(); cancel(); }); assert.equal(h.navigations.length, 0); assert.equal(puts(h).length, 0); if (transition === 'raw-address') assert.ok(confirmation(h)); else assert.equal(Boolean(confirmation(h)), false);
});

test('Adopting an entry retires its warning and a subsequent territory change preserves that accepted draft without a phantom prompt', async t => {
  const h = await readyMain(t), panel = await openEntry(h, 'Accepted entry after prompt'); await choose(h, 'zweites'); const old = h.nativeProps(mainButton(h, 'Offene Eingaben verwerfen und wechseln')).onClick;
  await h.act(() => h.nativeProps(panel.querySelector('form')).onSubmit({ preventDefault() {} })); assert.equal(Boolean(confirmation(h)), false); assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false); assert.match(h.container.textContent, /Ungespeicherter Entwurf/); await h.act(() => old()); assert.equal(h.navigations.length, 0);
  await choose(h, 'zweites'); assert.equal(Boolean(confirmation(h)), false); assert.equal(h.navigations.length, 1); await h.act(() => h.navigations[0].resolve(true)); await h.route(h.navigations[0].href.query); assert.equal(ownSelect(h).value, 'zweites'); await h.route({ revier: 'wald' }); assert.ok(h.container.querySelector('button[aria-label="Accepted entry after prompt anzeigen"]')); assert.equal(puts(h).length, 0);
  await h.act(() => h.nativeProps(mainButton(h, 'Im Konto speichern')).onClick()); assert.equal(puts(h).length, 1, 'A retired prompt does not block the explicit revision-bound save'); const request = puts(h)[0], sent = JSON.parse(request.options.body); assert.equal(sent.territories[0].facilities[0].name, 'Accepted entry after prompt'); assert.equal(sent.territories[1].facilities.length, 0); await h.respond(request, dto(sent, A, 4)); assert.equal(puts(h).length, 1); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
});

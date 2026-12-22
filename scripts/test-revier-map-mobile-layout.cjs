// Independent mobile-layout regressions. Real ReactDOM with controlled measurements;
// CSS declarations are analysed as geometry, not claimed as a browser/device render.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const fixtureFile = path.join(__dirname, 'test-revier-map-cleanup.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8');
const end = fixtureSource.indexOf('\ntest(');
assert.ok(end > 0, 'Use the existing fixture only, never replay its tests');
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', fixtureSource.slice(0, end) + '\nmodule.exports={fixture,local,propsOf};')(
  createRequire(fixtureFile), fixtureModule, fixtureModule.exports, __dirname);
const { fixture, local, propsOf } = fixtureModule.exports;
const cameraFixtureFile = path.join(__dirname, 'test-revier-boundary-camera-menu.cjs');
const cameraFixtureSource = fs.readFileSync(cameraFixtureFile, 'utf8');
const cameraFixtureEnd = cameraFixtureSource.indexOf('\nfor(const mode of');
assert.ok(cameraFixtureEnd > 0 && !cameraFixtureSource.slice(0, cameraFixtureEnd).includes('\ntest('));
const cameraFixtureModule = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', cameraFixtureSource.slice(0, cameraFixtureEnd) + '\nmodule.exports={fixture,bodies,SG};')(
  createRequire(cameraFixtureFile), cameraFixtureModule, cameraFixtureModule.exports, __dirname);
const { fixture: cameraFixture, bodies: cameraBodies, SG: syntheticSG } = cameraFixtureModule.exports;
const postcss = local('postcss');
const cssFile = path.join(__dirname, '../styles/RevierMapCanvas.module.css');
const css = () => postcss.parse(fs.readFileSync(cssFile, 'utf8'));
const normalize = selector => selector.replace(/["']/g, '').replace(/\s+/g, '');
function splitSelectors(value) {
  let depth = 0, start = 0; const result = [];
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(' || value[i] === '[') depth++;
    if (value[i] === ')' || value[i] === ']') depth--;
    if (value[i] === ',' && depth === 0) { result.push(value.slice(start, i)); start = i + 1; }
  }
  result.push(value.slice(start));
  return result.flatMap(selector => {
    const group = /:is\(([^()]*)\)/.exec(selector);
    return group ? splitSelectors(group[1]).map(item => selector.slice(0, group.index) + item + selector.slice(group.index + group[0].length)) : [selector];
  });
}
function declarations(selector, sheet = css()) {
  const result = {};
  for (const rule of sheet.nodes) {
    if (rule.type !== 'rule' || !splitSelectors(rule.selector).some(item => normalize(item) === normalize(selector))) continue;
    for (const declaration of rule.nodes) if (declaration.type === 'decl') result[declaration.prop] = declaration.value;
  }
  return result;
}
// Only CSS pixel arithmetic used by the rail/FAB budget is supported. No eval.
function pixels(value, variables = {}) {
  assert.equal(typeof value, 'string', 'A real CSS declaration is required');
  const tokens = []; const expression = /\s+|--[a-zA-Z0-9-]+|\d+(?:\.\d+)?(?:px)?|[a-zA-Z]+|[(),+\-*/]/gy;
  let offset = 0;
  while (offset < value.length) {
    expression.lastIndex = offset; const token = expression.exec(value);
    assert.ok(token && token.index === offset, 'Unsupported CSS arithmetic: ' + value);
    offset = expression.lastIndex; if (!/^\s+$/.test(token[0])) tokens.push(token[0]);
  }
  let cursor = 0;
  const take = token => { assert.equal(tokens[cursor++], token, value); };
  function atom() {
    const token = tokens[cursor++];
    if (/^\d/.test(token || '')) return Number.parseFloat(token);
    if (token === '(') { const answer = sum(); take(')'); return answer; }
    assert.ok(['calc', 'max', 'min', 'var'].includes(token), 'Unsupported CSS function in ' + value);
    take('(');
    if (token === 'var') {
      const name = tokens[cursor++]; assert.match(name || '', /^--/);
      let fallback;
      if (tokens[cursor] === ',') { cursor++; fallback = sum(); }
      take(')');
      if (Object.hasOwn(variables, name)) return pixels(String(variables[name]), variables);
      assert.ok(Number.isFinite(fallback), 'Unresolved CSS variable ' + name); return fallback;
    }
    const values = [sum()];
    while (tokens[cursor] === ',') { cursor++; values.push(sum()); }
    take(')');
    return token === 'max' ? Math.max(...values) : token === 'min' ? Math.min(...values) : values[0];
  }
  function product() {
    let value = atom();
    while (tokens[cursor] === '*' || tokens[cursor] === '/') { const operator = tokens[cursor++], right = atom(); value = operator === '*' ? value * right : value / right; }
    return value;
  }
  function sum() {
    let value = product();
    while (tokens[cursor] === '+' || tokens[cursor] === '-') { const operator = tokens[cursor++], right = product(); value = operator === '+' ? value + right : value - right; }
    return value;
  }
  const answer = sum(); assert.equal(cursor, tokens.length); assert.ok(Number.isFinite(answer)); return answer;
}
const map = h => h.container.querySelector('[data-revier-map]');
async function activate(h, google) {
  if (google) {
    await h.click('Google Maps · Satellit laden');
    await h.act(() => h.google.onOrientationChange({ heading: 0, supported: true, known: true }));
  } else await h.click('Nur Grenzen anzeigen');
}

for (const google of [false, true]) for (const size of [
  { width: 394, height: 524, footer: 150, compact: true, short: false, tiny: false },
  { width: 360, height: 376, footer: 200, compact: true, short: false, tiny: false },
  { width: 320, height: 276, footer: 180, compact: true, short: true, tiny: false },
  { width: 320, height: 180, footer: 160, compact: true, short: true, tiny: true },
]) test(`${google ? 'Google' : 'Local'} ${size.height}px free canvas ignores its ${size.footer}px credit footer when choosing mobile controls`, async t => {
  const h = await fixture(t, { google, width: size.width, height: size.height, footerHeight: size.footer, initial: { onSketchBoundary: () => true } });
  await activate(h, google);
  assert.equal(map(h).dataset.mapGoogle, String(google));
  assert.equal(map(h).dataset.mapCompact, String(size.compact));
  assert.equal(map(h).dataset.mapShort, String(size.short));
  assert.equal(map(h).dataset.mapTiny, String(size.tiny));
  assert.equal(map(h).style.getPropertyValue('--map-canvas-height'), size.height + 'px');
  assert.equal(map(h).style.getPropertyValue('--map-attribution-height'), size.footer + 'px');
  for (const label of ['Ort suchen', 'Kartenebenen', 'Kartenwerkzeuge', 'Karte vergrössern', 'Karte verkleinern', 'Ganzes Revier anzeigen', 'Neuen Eintrag auf der Karte anlegen']) assert.ok(h.button(label), label);
  const rose = h.container.querySelector('button[aria-label="Karte nach Norden ausrichten"] [data-revier-windrose]');
  assert.equal(Boolean(rose), size.height >= 300, 'The rose is available on usable maps and omitted in a keyboard-short frame');
  if (rose) { assert.equal(rose.dataset.windroseHeading, '0'); assert.deepEqual([...rose.querySelectorAll('text')].map(node => node.textContent), ['N', 'O', 'S', 'W']); }
  assert.equal(h.container.querySelector('button[aria-label="Eigene Grenze zeichnen"]'), null, 'Drawing is not a permanent map button');
  assert.equal(h.container.querySelector('button[aria-label="Reviergrenze verwalten"]'), null, 'Boundary management is not a permanent map button');
  // The deliberately tiny canvas hides the whole rail. Restore usable space
  // before opening tools through an actually available user control.
  if (size.tiny) await h.resize(size.width, 640, size.footer);
  await h.click('Kartenwerkzeuge');
  const panel = h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]'); assert.ok(panel);
  assert.ok(panel.contains(h.button('Eigene Grenze zeichnen')));
  assert.ok(panel.contains(h.button('Reviergrenze verwalten')));
  await h.click('Kartenwerkzeuge schliessen');
  assert.equal(h.container.querySelector('button[aria-label="Eigene Grenze zeichnen"]'), null);
  assert.equal(h.container.querySelector('button[aria-label="Reviergrenze verwalten"]'), null);
  assert.equal(h.created.length + h.selections.length, 0);
});

test('Mobile control thresholds follow the measured free canvas at their exact edges', async t => {
  const h = await fixture(t, { width: 394, height: 640, footerHeight: 200 });
  for (const [height, compact, short, tiny] of [[640, false, false, false], [600, false, false, false], [599, true, false, false], [350, true, false, false], [349, true, true, false], [200, true, true, false], [199, true, true, true]]) {
    await h.resize(394, height, 200);
    assert.equal(map(h).dataset.mapCompact, String(compact), 'compact at ' + height);
    assert.equal(map(h).dataset.mapShort, String(short), 'short at ' + height);
    assert.equal(map(h).dataset.mapTiny, String(tiny), 'tiny at ' + height);
  }
});

test('Changing only required-credit height cannot enlarge a toolbar or alter the actual Google camera', async t => {
  const h = await fixture(t, { google: true, height: 524, footerHeight: 44 }); await activate(h, true);
  const before = structuredClone(h.google.view), root = map(h);
  for (const footer of [150, 220, 44]) {
    await h.resize(360, 524, footer);
    assert.equal(root.dataset.mapCompact, 'true'); assert.equal(root.dataset.mapShort, 'false'); assert.equal(root.dataset.mapTiny, 'false');
    assert.equal(root.style.getPropertyValue('--map-canvas-height'), '524px'); assert.equal(root.style.getPropertyValue('--map-attribution-height'), footer + 'px');
    assert.deepEqual(h.google.view, before); assert.equal(h.created.length, 0);
  }
});

test('The bounded tool rail keeps 44px targets, visible focus padding and native vertical scrolling', () => {
  const rail = declarations('.tools');
  assert.equal(rail['box-sizing'], 'border-box'); assert.equal(pixels(rail.width), 60); assert.equal(pixels(rail.padding), 4);
  assert.equal(pixels(rail['grid-template-columns']), 44); assert.equal(pixels(rail['grid-auto-rows']), 44);
  assert.equal(pixels(rail.top) + pixels(rail.padding), 80, 'First target remains below the header');
  assert.equal(rail['overflow-y'], 'auto'); assert.equal(rail['overflow-x'], 'hidden');
  assert.equal(rail['overscroll-behavior'], 'contain'); assert.equal(rail['touch-action'], 'pan-y');
  assert.match(rail['max-height'] || '', /--map-canvas-height/);
});

for (const google of [false, true]) test(`${google ? 'Google' : 'Local'} rail budget stays above Add and clear of copyright at mobile and wide sizes`, () => {
  const rail = declarations('.tools'), add = { ...declarations('.add'), ...(google ? declarations('.workspace[data-map-google=true] .add') : {}) };
  const baseVariables = { ...declarations('.workspace'), ...(google ? declarations('.workspace[data-map-google=true]') : {}) };
  const compactRule = declarations('.workspace[data-map-compact=true] .tools');
  const compactPosition = declarations('.workspace[data-map-compact=true][data-map-short=false] .tools');
  for (const width of [320, 394, 768]) for (const height of [200, 276, 349, 350, 376, 408, 524, 599, 600, 640]) for (const footer of [44, 150, 220]) {
    const compact = height < 600, short = height < 350, count = compact ? short ? 4 : 5 : 7;
    const variables = { ...baseVariables, ...(short ? declarations('.workspace[data-map-short=true]') : {}), ...(google && short ? declarations('.workspace[data-map-google=true][data-map-short=true]') : {}), '--map-canvas-height': height + 'px', '--map-attribution-height': footer + 'px' };
    const gap = pixels(compact ? compactRule.gap : rail.gap), content = pixels(rail.padding) * 2 + count * pixels(rail['grid-auto-rows']) + (count - 1) * gap;
    const vertical = compact && !short ? compactPosition : rail;
    const actualRailHeight = Math.max(pixels(rail.padding) * 2, Math.min(content, pixels(vertical['max-height'], variables)));
    const railBottom = pixels(vertical.top) + actualRailHeight;
    assert.ok(pixels(vertical.top) >= 64, 'Clear of the top row');
    if (height === 408) assert.ok(actualRailHeight >= 2 * pixels(rail.padding) + 4 * 44 + 3 * gap, 'Ort, Ebenen, Revier and Region fit with no scrolling');
    const addTop = height + footer - pixels(add.bottom, variables) - pixels(add.height);
    const position = short ? { ...rail, ...declarations('.workspace[data-map-short=true] .tools') } : rail;
    const railRight = width - pixels(position.right), railLeft = railRight - pixels(rail.width);
    const addRight = width - pixels(add.right), addLeft = addRight - pixels(add.width);
    assert.ok(actualRailHeight >= 0, 'Nonnegative rail budget');
    assert.ok(actualRailHeight - pixels(rail.padding) * 2 >= 44, 'At least one complete target remains available above the tiny-frame cutoff');
    if (railLeft < addRight && railRight > addLeft) assert.ok(addTop - railBottom >= (google ? 20 : 22), JSON.stringify({ width, height, footer, railBottom, addTop }));
    else assert.ok(railRight <= addLeft || addRight <= railLeft, 'A very short frame may separate the entire rail horizontally');
    assert.ok(railBottom <= height - (google ? 64 : 0), 'Rail cannot cover the Google branding strip or the local footer');
  }
});

test('The windrose stays on the left, above chat on tall maps and beside it on compact maps', () => {
  const sheet = name => postcss.parse(fs.readFileSync(path.join(__dirname, '../styles', name + '.module.css'), 'utf8'));
  const rose = sheet('RevierWindRose'), nav = sheet('GlobalNavigation');
  const chat = declarations('.revierNav.mapNav .chatLauncher', nav);
  const regular = declarations('.control', rose);
  const compact = { ...regular, ...declarations(':global([data-map-compact=true]) .control', rose) };
  const tall = ':global([data-map-compact=false]) ';
  const lift = declarations(tall + '.control', rose).transform;
  assert.equal(lift, declarations(tall + '.locationRaised', rose).transform, 'Location feedback moves with the rose');
  const shift = /^translateY\(-([\d.]+px)\)$/.exec(lift);
  assert.ok(shift, 'Only a vertical offset on tall maps');
  assert.ok(pixels(regular.left) >= 6 && pixels(regular.left) <= 12, 'Leave space for the focus ring at the left edge');
  assert.equal(compact.transform, undefined);
  assert.ok(pixels(compact.left) >= pixels(chat.left) + pixels(chat.width) + 8);
  for (const google of [false, true]) {
    const control = google ? declarations(':global([data-map-google=true]) .control', rose) : regular;
    const launcher = google ? declarations(':global(body:has([data-revier-map][data-map-google=true])) .revierNav.mapNav .chatLauncher', nav) : chat;
    // GlobalHomeButton reserves 8px above the dock where the map workspace ends.
    const chatTop = pixels(launcher.bottom, { '--navigation-panel-bottom': '8px' }) + pixels(chat.height);
    const roseBottom = pixels(control.bottom, { '--map-attribution-height': '44px' }) + pixels(shift[1]);
    assert.ok(roseBottom >= chatTop + 8, 'Even the minimum footer leaves a gap above chat');
  }
  for (const width of [300, 320, 360, 390, 768, 1280]) {
    const cap = pixels(compact['max-width'].replace('50%', width / 2 + 'px'));
    const compactWidth = Math.min(pixels(compact.width), cap);
    assert.ok(compactWidth >= pixels(declarations('.control>svg', rose).width));
    assert.ok(pixels(compact.left) + compactWidth <= width / 2 - 8);
    assert.ok(pixels(regular.left) + pixels(regular.width) <= width / 2 - 8);
  }
});

test('Tiny frames hide conflicting rail groups while the usable compact map has a visible windrose', () => {
  assert.equal(declarations('.workspace[data-map-tiny=true] .tools').display, 'none');
  assert.equal(declarations('.workspace[data-map-tiny=true] .add').display, 'none');
  const rose = postcss.parse(fs.readFileSync(path.join(__dirname, '../styles/RevierWindRose.module.css'), 'utf8'));
  assert.equal(declarations('.control', rose).display, 'flex');
  assert.equal(declarations('.control>svg', rose).width, '72px');
  assert.equal(declarations('.control>svg', rose).height, '72px');
  assert.equal(declarations(':global([data-map-short=true]) .control>svg', rose).width, '56px');
  assert.equal(declarations(':global([data-map-short=true]) .control>svg', rose).height, '56px');
  for (const sheet of [css(), rose]) sheet.walkRules(rule => assert.ok(!/data-map-north-up|\.compass\b|\.north\b/.test(rule.selector), 'The north-up rose has no obsolete hide rule or old arrow control'));
  assert.equal(declarations('.workspace[data-map-compact=true] .tools button[aria-label="Karte vergrössern"]').display, 'none');
  assert.equal(declarations('.workspace[data-map-compact=true] .tools button[aria-label="Karte verkleinern"]').display, 'none');
  assert.equal(declarations('.workspace[data-map-short=true] .tools button[aria-label="Ganzes Revier anzeigen"]').display, 'none');
});

for (const google of [false, true]) test(`${google ? 'Google' : 'Local'} full-page tools retire the underlying map and restore it without remounting or new consent`, async t => {
  const h = await fixture(t, { google, height: 524, footerHeight: 150 }); await activate(h, google);
  const frame = h.container.querySelector('.canvas'), footer = h.container.querySelector('footer'), host = google ? h.container.querySelector('[data-cleanup-google-double]') : h.surface();
  const originalView = google ? structuredClone(h.google.view) : h.boundary(), session = google ? h.google.session : null;
  const blocked = (value, legend = false, sdkBlocked = false) => {
    assert.equal(h.container.querySelector('.canvas'), frame, 'Keep the current map host');
    assert.equal(frame.hasAttribute('inert'), value); assert.equal(frame.getAttribute('aria-hidden'), value ? 'true' : null);
    assert.equal(frame.tabIndex, value ? -1 : 0);
    assert.equal(h.container.querySelector('footer'), footer);
    assert.equal(footer.hasAttribute('inert'), value && !legend);
    assert.equal(footer.getAttribute('aria-hidden'), value && !legend ? 'true' : null);
    assert.equal(footer.tabIndex, value && !legend ? -1 : 0);
    if (google) { assert.equal(h.google.disabled, sdkBlocked, 'The native inert frame and programmatic camera have different lifetimes'); assert.equal(h.google.session, session); assert.deepEqual(h.google.view, originalView); assert.equal(h.container.querySelector('[data-cleanup-google-double]'), host); }
    else { assert.equal(h.surface(), host); assert.equal(h.boundary(), originalView); }
  };
  blocked(false);
  await h.click('Kartenebenen'); blocked(true); await h.click('Kartenebenen schliessen'); blocked(false);
  await h.click('Wind & Wetter'); blocked(true); await h.click('Kartenwetter schliessen'); blocked(false);
  await h.toggleLegend(); blocked(true, true); await h.click('Kartenlegende schliessen'); blocked(false);
  await h.render({ externalPanelOpen: true }); blocked(true, false, true); await h.render({ externalPanelOpen: false }); blocked(false);
  assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'), null);
  assert.equal(h.created.length + h.selections.length, 0);
});

test('Visual-viewport scroll alone updates the open search page above a tall credit footer without losing its input or focus', async t => {
  const h = await fixture(t, { google: true, width: 360, height: 520, footerHeight: 160, dock: true });
  await activate(h, true); await h.click('Ort suchen');
  const workspace = map(h), panel = h.container.querySelector('[aria-label="Ortssuche"]'), input = panel.querySelector('input');
  assert.equal(workspace.style.getPropertyValue('--revier-map-height'), '680px');
  await h.act(() => { input.focus(); propsOf(input).onChange({ target: { value: 'Alp' } }); });
  assert.equal(input.value, 'Alp'); assert.equal(h.window.document.activeElement, input);
  const apiCalls = h.api.length, prototype = h.window.HTMLElement.prototype, original = prototype.getBoundingClientRect;
  let dockTop = 320;
  prototype.getBoundingClientRect = function () {
    const box = original.call(this);
    return this.hasAttribute('data-revier-navigation') ? { ...box, top: dockTop, bottom: dockTop + box.height } : box;
  };
  Object.assign(h.window.visualViewport, { height: 416, offsetTop: 0 });
  await h.act(() => h.window.visualViewport.dispatchEvent(new h.window.Event('scroll')));
  assert.equal(workspace.style.getPropertyValue('--revier-map-height'), '320px', 'A scroll event is sufficient; no resize may be required');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-top'), '0px');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-height'), '320px', 'The 160px map footer is not subtracted from the full-page search');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-bottom'), '456px');
  Object.assign(h.window.visualViewport, { height: 376, offsetTop: 40 });
  await h.act(() => h.window.visualViewport.dispatchEvent(new h.window.Event('scroll')));
  assert.equal(workspace.style.getPropertyValue('--revier-panel-top'), '40px');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-height'), '280px');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-bottom'), '456px');
  dockTop = 680; Object.assign(h.window.visualViewport, { height: 776, offsetTop: 0 });
  await h.act(() => h.window.visualViewport.dispatchEvent(new h.window.Event('scroll')));
  assert.equal(workspace.style.getPropertyValue('--revier-map-height'), '680px');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-height'), '680px');
  assert.equal(workspace.style.getPropertyValue('--revier-panel-bottom'), '96px');
  assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'), panel); assert.equal(panel.querySelector('input'), input);
  assert.equal(input.value, 'Alp'); assert.equal(h.window.document.activeElement, input);
  assert.equal(h.api.length, apiCalls, 'Typing and keyboard motion must not submit a location search');
  assert.equal(h.created.length + h.selections.length, 0); assert.equal(h.external.length, 0);
});

test('The real Google adapter accepts the current layer slider and boundary fit while the native map stays inert beneath the tool page', async t => {
  const h = await cameraFixture(t, { mode: 'google', vector: true }), sdkMap = h.sdk.maps.at(-1), mapHost = h.container.querySelector('[data-revier-google-map]');
  const before = structuredClone(h.props.territory), calls = h.requests.length;
  await h.open();
  const frame = h.container.querySelector('.canvas'); assert.equal(frame.hasAttribute('inert'), true);
  const slider = h.container.querySelector('input[type="range"][aria-label="Kartendrehung"]'); assert.ok(slider); assert.equal(slider.disabled, false);
  await h.call(propsOf(slider).onChange, { target: { value: '90' } });
  assert.equal(sdkMap.getHeading(), 90, 'A live layer control must reach the actual SDK camera despite the native background being inert');
  assert.equal(h.container.querySelector('.canvas'), frame); assert.equal(frame.hasAttribute('inert'), true);
  assert.equal(h.menu(), null);
  await h.click('Kartenwerkzeuge schliessen');
  const select = await h.openObjects(); assert.equal(frame.hasAttribute('inert'), true);
  await h.call(propsOf(select).onChange, { target: { value: 'official:' + syntheticSG + ':56' } });
  assert.ok(h.panel()); assert.equal(h.panel().querySelector('strong').textContent, 'Valens');
  assert.equal(sdkMap.getHeading(), 0); assert.equal(frame.hasAttribute('inert'), true, 'The selected-boundary tool page is still active during the camera fit');
  const selected = cameraBodies(h.props.accountKey).get(syntheticSG).entries.find(entry => entry.id === '56');
  assert.notEqual(sdkMap.center.lng, 8.005);
  const size = 256 * 2 ** sdkMap.zoom;
  const world = point => [(point[0] + 180) / 360 * size, (1 - Math.log(Math.tan(point[1] * Math.PI / 180) + 1 / Math.cos(point[1] * Math.PI / 180)) / Math.PI) / 2 * size];
  const center = world([sdkMap.center.lng, sdkMap.center.lat]);
  for (const point of selected.boundary.coordinates[0]) {
    const value = world(point), x = value[0] - center[0] + 195, y = value[1] - center[1] + 320;
    assert.ok(x >= 72 - 1e-6 && x <= 318 + 1e-6 && y >= 72 - 1e-6 && y <= 568 + 1e-6, 'The complete original synthetic polygon must actually fit on the SDK camera');
  }
  await h.click('Reviergrenze schliessen'); assert.equal(frame.hasAttribute('inert'), false);
  assert.equal(h.container.querySelector('[data-revier-google-map]'), mapHost); assert.equal(h.sdk.maps.at(-1), sdkMap);
  assert.deepEqual(h.props.territory, before); assert.equal(h.requests.length, calls);
});

test('A retained native marker callback cannot open a second panel above current layers, but a fresh visible-map selection still works', async t => {
  const h = await fixture(t, { google: true, height: 524, footerHeight: 150 }); await activate(h, true);
  const held = h.google.onMarker, key = h.google.markers[0]?.key; assert.equal(typeof key, 'string');
  const before = structuredClone(h.google.view);
  await h.click('Kartenebenen'); const layers = h.container.querySelector('aside[aria-label="Kartenebenen"]'); assert.ok(layers);
  await h.act(() => held(key));
  assert.equal(h.container.querySelector('aside[aria-label="Kartenebenen"]'), layers);
  assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), null, 'A retained SDK click must not create a second tool page');
  assert.deepEqual(h.google.view, before); assert.equal(map(h).dataset.mapPanelOpen, 'true');
  await h.click('Kartenebenen schliessen'); await h.act(() => h.google.onMarker(key));
  assert.ok(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), 'The valid marker remains selectable after the layer tool closes');
  assert.equal(h.created.length + h.selections.length, 0);
});

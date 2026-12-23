// Real MeinRevier + RevierMapCanvas in ReactDOM StrictMode. Reuse the isolated
// map fixture (synthetic account, URL, clock, GPS, HTTP and Google surface).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const file = path.join(__dirname, 'test-revier-map-territory-choice.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, own, settings, exact, puts, propsOf, weatherCalls, forecast } = new Function('require', source.slice(0, end) +
  '\nreturn { fixture, own, settings, exact, puts, propsOf, weatherCalls, forecast };')(createRequire(file));

const MORE = 'Weitere Kartenwerkzeuge';
const FULL = 'Karte im Vollbild anzeigen';
const EXIT = 'Vollbild beenden';
const map = h => h.container.querySelector('[data-revier-map]');
const button = (h, label) => exact(map(h), label);
const escape = (h, node = map(h)) => h.act(() => {
  node.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
});

async function ready(t, google = true) {
  const value = settings({ territories: [own(), own({ id: 'other', name: 'Other area' })] });
  const h = await fixture(t, { main: true, google, value });
  if (!google) await h.click('Nur Grenzen anzeigen');
  t.after(() => {
    assert.equal(puts(h).length, 0);
    assert.equal(weatherCalls(h).length, 0);
    assert.equal(h.gps.length, 0);
    assert.equal(h.navigations.length, 0);
  });
  compact(h);
  return h;
}

function quiet(h) {
  assert.notEqual(map(h).dataset.fieldExpanded, 'true');
  assert.notEqual(map(h).dataset.fieldFocus, 'true');
}
function compact(h) {
  quiet(h);
  assert.equal(map(h).dataset.fieldDock, 'true');
  assert.equal(button(h, MORE).getAttribute('aria-expanded'), 'false');
  assert.equal(button(h, MORE).disabled, false);
}
async function expand(h) {
  await h.click(MORE);
  assert.equal(map(h).dataset.fieldExpanded, 'true');
  assert.equal(button(h, MORE).getAttribute('aria-expanded'), 'true');
  assert.notEqual(map(h).dataset.fieldFocus, 'true');
  assert.equal(map(h).dataset.mapPanelOpen, 'false');
  assert.equal(button(h, FULL).disabled, false);
}
async function full(h) {
  await expand(h);
  await h.click(FULL);
  assert.equal(map(h).dataset.fieldFocus, 'true');
  assert.notEqual(map(h).dataset.fieldExpanded, 'true');
  assert.equal(button(h, EXIT).disabled, false);
}

for (const google of [true, false]) {
  test((google ? 'Google' : 'Local') + ' map toggles its toolbar and full view via button and Escape without remounting', async t => {
    const h = await ready(t, google);
    const canvas = map(h).querySelector(google ? '[data-google-double]' : 'svg[aria-label^="Grenze und eigene Einträge"]');
    assert.ok(canvas);
    const initial = h.calls.length, url = h.router.asPath;
    const before = structuredClone(h.canvases.at(-1).territory);
    await expand(h);
    for (const label of ['Kartenebenen', 'Kartenwerkzeuge', 'Ganzes Revier anzeigen', 'Region anzeigen']) button(h, label);
    await h.click(MORE);
    compact(h);
    await expand(h);
    await escape(h);
    compact(h);
    await full(h);
    await h.click(EXIT);
    compact(h);
    await full(h);
    await escape(h);
    compact(h);
    assert.ok(map(h).contains(canvas));
    assert.equal(h.calls.length, initial);
    assert.equal(h.router.asPath, url);
    assert.deepEqual(h.canvases.at(-1).territory, before);
  });
}

test('A place search collapses the toolbar, keeps the search field usable and restores the compact dock on Escape', async t => {
  const h = await ready(t);
  const calls = h.calls.length;
  await expand(h);
  await h.click('Ort suchen');
  quiet(h);
  const input = map(h).querySelector('aside[aria-label="Ortssuche"] input[type="search"]');
  assert.ok(input);
  assert.equal(input.disabled, false);
  assert.equal(map(h).dataset.mapPanelOpen, 'true');
  await escape(h, input);
  compact(h);
  assert.equal(input.isConnected, false);
  assert.equal(h.calls.length, calls);
});

test('Opening the map legend exits full view and leaves the normal controls available', async t => {
  const h = await ready(t);
  await full(h);
  const info = map(h).querySelector('summary[aria-label="Legende & Quellen"]');
  await h.act(() => info.click());
  assert.equal(info.closest('details').open, true);
  assert.equal(map(h).dataset.mapPanelOpen, 'true');
  quiet(h);
  await h.click('Kartenlegende schliessen');
  compact(h);
  for (const label of ['Mein Standort anzeigen', 'Wind & Wetter', 'Tagesüberblick öffnen', 'Neuen Eintrag auf der Karte anlegen']) {
    assert.equal(button(h, label).disabled, false, label);
  }
  await h.click('Tagesüberblick öffnen');
  assert.ok(map(h).querySelector('[data-revier-day]'));
  await h.click('Tagesüberblick schliessen');
  compact(h);
  await h.click('Neuen Eintrag auf der Karte anlegen');
  assert.ok(map(h).querySelector('[data-revier-placement-mode]'));
  await h.click('Abbrechen');
  compact(h);
});

test('Full view keeps map gestures live, preserves the chosen camera and releases the normal pin panel', async t => {
  const h = await ready(t), session = h.google.session;
  await full(h);
  assert.equal(h.google.disabled, false);
  const position = { center: [8.5012, 47.0012], zoom: 15 };
  await h.act(() => h.google.onViewChange(position));
  assert.equal(map(h).dataset.fieldFocus, 'true');
  assert.equal(h.google.view.zoom, position.zoom);
  assert.ok(h.google.view.center.every((v, i) => Math.abs(v - position.center[i]) < 1e-7));
  const marker = h.google.markers[0];
  assert.ok(marker);
  await h.act(() => h.google.onMarker(marker.key));
  const card = map(h).querySelector('[data-revier-pin-card]');
  assert.ok(card);
  assert.match(card.textContent, /Private seat/);
  quiet(h);
  await h.click('Karteneinträge schliessen');
  compact(h);
  assert.equal(h.google.session, session);
  assert.equal(h.google.view.zoom, position.zoom);
});

test('Tools and basemap picker open in place of More and do not return to an expanded row', async t => {
  const h = await ready(t);
  for (const [name, selector] of [['Kartenwerkzeuge', '[data-revier-layers]'], ['Kartenebenen', '[data-revier-basemaps]']]) {
    await expand(h);
    await h.click(name);
    quiet(h);
    assert.ok(map(h).querySelector(selector));
    assert.equal(map(h).querySelectorAll('[data-revier-layers],[data-revier-basemaps]').length, 1);
    await h.click(name + ' schliessen');
    compact(h);
  }
});

test('A territory change retires both More and full view, including retained callbacks before passive cleanup', async t => {
  const h = await ready(t);
  const more = propsOf(button(h, MORE)).onClick;
  await expand(h);
  const show = propsOf(button(h, FULL)).onClick;
  await h.route({ revier: 'other' }, () => { show(); more(); });
  assert.equal(h.canvases.at(-1).territory.id, 'other');
  compact(h);
  await h.act(() => { more(); show(); });
  compact(h);
  await full(h);
  const leave = propsOf(button(h, EXIT)).onClick;
  await h.route({ revier: 'original' });
  compact(h);
  await full(h);
  await h.act(() => { leave(); });
  assert.equal(map(h).dataset.fieldFocus, 'true');
  await h.click(EXIT);
  compact(h);
});

test('A raw URL change retires the toolbar before the next router render', async t => {
  const h = await ready(t);
  const more = propsOf(button(h, MORE)).onClick;
  h.path(h.router.asPath + '#different');
  await h.act(() => { more(); });
  compact(h);
  h.path(h.router.asPath);
  await expand(h);
  const show = propsOf(button(h, FULL)).onClick;
  h.path(h.router.asPath + '#changed');
  await h.act(() => { show(); });
  assert.notEqual(map(h).dataset.fieldFocus, 'true');
  await h.unmount();
  await h.act(() => { more(); show(); });
});

test('Switching to full view during a GPS request keeps the single fix and its accuracy', async t => {
  const h = await fixture(t, { main: true, granted: true });
  await h.click('Mein Standort anzeigen');
  assert.equal(h.gps.length, 1);
  await full(h);
  await h.act(() => h.gps[0].success({ coords: { latitude: 47.005, longitude: 8.505, accuracy: 21 }, timestamp: Date.now() }));
  assert.equal(map(h).dataset.fieldFocus, 'true');
  assert.ok(map(h).querySelector('[aria-label^="Dein einmalig bestimmter Standort"]'));
  await h.click(EXIT);
  compact(h);
  assert.match(map(h).querySelector('[data-field-gps]').textContent, /±21 m/);
  assert.equal(h.gps.length, 1);
  assert.equal(puts(h).length, 0);
});

test('Fitting the area from the tools row returns focus and an old row cannot open full view', async t => {
  const h = await ready(t);
  const row = map(h).querySelector('#revier-field-tools');
  assert.equal(row.hidden, true);
  await expand(h);
  assert.equal(row.hidden, false);
  const previous = propsOf(button(h, FULL)).onClick;
  await h.click(MORE);
  await expand(h);
  await h.act(() => previous());
  assert.equal(map(h).dataset.fieldExpanded, 'true');
  const fit = button(h, 'Ganzes Revier anzeigen');
  fit.focus();
  await h.click('Ganzes Revier anzeigen');
  compact(h);
  assert.equal(row.hidden, true);
  assert.equal(h.dom.window.document.activeElement, button(h, MORE));
});

test('The compact field credits keep the archive and copyright in view, and link the forecast in Info', async t => {
  const area = own({ boundarySource: { sourceId: 'ch-sg-jagdreviere-20240819', featureId: '56',
    datasetDate: '2024-08-19', fetchedAt: '2026-12-06T08:00:00.000Z', changed: false } });
  const h = await fixture(t, { main: true, automatic: true, value: settings({territories:[area]}) });
  const w = weatherCalls(h).at(-1);
  await h.respond(w, forecast(w, -2.3));
  const verify = () => {
    const footer = map(h).querySelector('footer');
    const line = footer.querySelector('.mapCredits');
    assert.match(line.textContent, /© Kanton St.Gallen · ANJF \/ AREG/);
    assert.match(line.textContent, /Archiv 19\.08\.2024 · unbestätigt\. Ohne Rechtswirkung/);
    assert.equal(map(h).dataset.fieldEmpty, undefined);
    assert.equal(line.querySelector('a[href="https://api.met.no/"]'), null);
    const source = footer.querySelector('details [data-revier-weather-status]');
    assert.equal(source.querySelector('a').textContent, 'MET Norway');
    assert.equal(source.querySelector('a + a').href, 'https://creativecommons.org/licenses/by/4.0/');
  };
  verify();
  await full(h);
  verify();
  assert.equal(h.google.weather, null);
  await h.act(() => map(h).querySelector('summary[aria-label="Legende & Quellen"]').click());
  assert.ok(map(h).querySelector('footer details').open);
  assert.match(map(h).querySelector('footer details').textContent, /10–25 m/);
  assert.equal(weatherCalls(h).length, 1);
});

// Evaluate the actual CSS pixel budgets. This does not simulate font metrics
// or device rendering. Reuse only the selector and calc() readers, no fixtures.
const postcss = require('./helpers/project-module.cjs').local('postcss');
const mobile = fs.readFileSync(path.join(__dirname, 'test-revier-map-mobile-layout.cjs'), 'utf8');
const start = mobile.indexOf('const normalize = selector'), finish = mobile.indexOf('const map = h =>', start);
assert.ok(start > 0 && finish > start);
const { declarations, pixels } = new Function('assert', mobile.slice(start, finish) +
  '\nreturn { declarations, pixels };')(assert);
const sheets = new Map();
function fieldStyle(sheet, selector, width, height) {
  if (!sheets.has(sheet)) {
    sheets.set(sheet, postcss.parse(fs.readFileSync(path.join(__dirname, '../styles', sheet + '.module.css'), 'utf8')));
  }
  const nodes = sheets.get(sheet).nodes.flatMap(node => {
    if (node.type !== 'atrule' || node.name !== 'media') return [node];
    const match = /^\(\s*(max|min)-(width|height):\s*(\d+)px\s*\)$/.exec(node.params);
    if (!match) return [];
    const value = match[2] === 'width' ? width : height;
    return (match[1] === 'max' ? value <= +match[3] : value >= +match[3]) ? node.nodes : [];
  });
  return declarations(selector, { nodes });
}
const sizes = [[320, 640], [354, 740], [360, 740], [380, 810], [390, 844], [430, 932],
  [509, 920], [510, 920], [520, 920], [640, 320], [844, 390], [932, 430]];
const page = '.mapPage:has([data-field-dock=true])', dock = '.workspace[data-field-dock=true]';
const tray = '.workspace[data-revier-map][data-field-dock=true] .tools';
function budget(width, height, expanded = false) {
  const rule = (sheet, selector) => fieldStyle(sheet, selector, width, height);
  const canvas = selector => rule('RevierMapCanvas', selector);
  const vars = { ...rule('MeinRevier', page), ...canvas(dock), '--field-bottom': '76px',
    ...(expanded ? rule('MeinRevier', '.mapPage:has([data-field-expanded=true])') : {}) };
  const px = value => pixels(value?.replace(/100%/g, width + 'px'), vars);
  return { rule, canvas, px };
}

test('The selector, forecast, compass, Heute, Mehr and Neu fit one row across mobile widths and landscape', () => {
  for (const [width, height] of sizes) {
    const { rule, canvas, px } = budget(width, height);
    const selector = rule('MeinRevier', page + ' .mapHeading');
    const controls = [
      { ...selector, height: rule('MeinRevier', page + ' .mapHeading .hero select').height },
      { ...canvas(dock + ' .quickTools'), height: canvas(dock + ' .quickTools button').height },
      rule('RevierWindRose', ':global([data-revier-map][data-field-dock=true]) .control'),
      rule('RevierDay', '.today'), canvas('.moreTools'), canvas(dock + ' .add')
    ];
    const row = canvas(dock + '::before'), bottom = px(row.bottom);
    let edge = px(row.left);
    for (const [i, control] of controls.entries()) {
      const size = px(control.width), start = i ? width - px(control.right) - size : px(control.left);
      const label = width + 'px control #' + (i + 1);
      assert.ok(size >= 44 && px(control.height) >= 44, label + ' has a usable target');
      assert.ok(start >= edge && start + size <= width - px(row.right), label + ' fits without overlapping');
      assert.ok(px(control.bottom) >= bottom && px(control.bottom) + px(control.height) <= bottom + px(row.height), label);
      edge = start + size;
    }
    assert.equal(rule('MeinRevier', page + ' .mapHeading .hero select')['text-overflow'], 'ellipsis');
  }
});

test('Only the expanded tool row reserves extra height, fitting between the primary controls and GPS', () => {
  for (const [width, height] of sizes) {
    const base = budget(width, height), { canvas, px } = budget(width, height, true);
    const tools = canvas(tray), row = canvas(dock + '::before'), locate = canvas(dock + ' .locate');
    assert.equal(canvas(tray + '[hidden]').display, 'none');
    assert.equal(tools['flex-flow'], 'row nowrap');
    const closed = base.px(row.height), open = px(row.height);
    assert.ok(closed < 60 && open - closed >= px(tools.height));
    assert.ok(px(tools.bottom) >= px(canvas('.moreTools').bottom) + px(canvas('.moreTools').height));
    assert.ok(px(tools.bottom) + px(tools.height) <= px(row.bottom) + open);
    assert.ok(px(locate.bottom) >= px(row.bottom) + open);
    assert.equal(px(locate.bottom) - base.px(locate.bottom), open - closed);
    const zoom = ['vergrössern', 'verkleinern'].filter(word =>
      canvas(dock + ' .tools button[aria-label="Karte ' + word + '"]').display !== 'none');
    const basis = canvas(dock + ' .tools button').flex.split(/\s+/)[2];
    assert.ok(width - px(tools.left) - px(tools.right) >= (6 + zoom.length) * px(basis), width + 'px toolbar');
  }
});

test('Full view uses the dynamic viewport, hides both docks and keeps the return control above attribution', () => {
  for (const [width, height] of sizes) {
    const { rule, canvas, px } = budget(width, height);
    const full = '.workspace[data-field-focus=true]';
    const frame = canvas('.workspace[data-revier-map][data-field-focus=true]');
    assert.equal(frame.position, 'fixed');
    assert.equal(frame.inset, '0');
    assert.equal(frame.width, '100%');
    assert.equal(frame['max-width'], 'none');
    assert.equal(frame.height, '100dvh');
    for (const part of ['::before', ' .quickTools', ' .add', ' .locate', ' [data-revier-today]']) {
      assert.equal(canvas(full + part).display, 'none');
    }
    assert.equal(rule('RevierWindRose', ':global([data-revier-map][data-field-focus=true]) .control').display, 'none');
    assert.equal(rule('MeinRevier', '.mapPage:has([data-field-focus=true]) .mapHeading').display, 'none');
    assert.equal(rule('GlobalNavigation', ':global(body:has([data-revier-map][data-field-focus=true])) .nav.revierNav.mapNav').display, 'none');
    const exit = canvas('.leaveMap');
    assert.equal(exit.display, 'flex');
    assert.ok(px(exit.bottom) >= px(canvas(dock + '::before').bottom));
    assert.ok(px(exit.bottom) + px(exit.height) < height && px(exit.right) > 0);
  }
});

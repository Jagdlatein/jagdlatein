// Independent real ReactDOM view/owner regressions. No live SDK, provider,
// account, storage, location or payment operation is permitted by the fixtures.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
function fixtureOnly(name, stop, exports) {
  const file = path.join(__dirname, name), source = fs.readFileSync(file, 'utf8'), end = source.indexOf(stop), module = { exports: {} };
  assert.ok(end > 0, 'A fixture-only prefix is required: ' + name);
  new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports={' + exports + '};')(
    createRequire(file), module, module.exports, path.dirname(file));
  return module.exports;
}
const { fixture: mapFixture, propsOf } = fixtureOnly('test-revier-map-cleanup.cjs', '\ntest(', 'fixture,propsOf');
const { fixture: cameraFixture } = fixtureOnly('test-revier-boundary-camera-menu.cjs', '\nfor(const mode of', 'fixture');
const { fixture: mainFixture, React: MainReact, dto, A, B } = fixtureOnly('test-revier-ui-dom.cjs', '\ntest(', 'fixture,React,dto,A,B');
const layer = h => h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
const selection = h => h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');
const sketch = h => h.container.querySelector('[aria-label="Eigene Grenze zeichnen"]:not(button)');
const buttons = (root, label) => [...root.querySelectorAll('button')].filter(n => n.getAttribute('aria-label') === label || n.textContent.trim() === label);
function oneButton(root, label) { const found = buttons(root, label); assert.equal(found.length, 1, label); return found[0]; }
const boundaryLabel = 'Reviergrenze verwalten', drawLabel = 'Eigene Grenze zeichnen';
async function activate(h, google) {
  if (google) { await h.click('Google Maps · Satellit laden'); await h.act(() => h.google.onOrientationChange({ heading: 0, supported: true, known: true })); }
  else await h.click('Nur Grenzen anzeigen');
}
const replacement = previous => ({ ...previous, facilities: [{ id: 'new-seat', name: 'Replacement synthetic seat', type: 'hochsitz', position: [8.0025, 47.007], note: 'Synthetic current note' }], observations: [] });

test('Map tools have short visible labels, distinct symbols and one group for the four visibility switches', async t => {
  const h = await mapFixture(t, { google: true, width: 360, height: 682 }); await activate(h, true);
  const rail = h.container.querySelector('[role="group"][aria-label="Kartensteuerung"]');
  assert.ok(rail); oneButton(rail, 'Kartenebenen'); oneButton(rail, 'Kartenwerkzeuge');
  const symbols = new Set();
  for (const [name, label] of [
    ['Mein Standort anzeigen', 'GPS'], ['Ort suchen', 'Ort'], ['Kartenebenen', 'Ebenen'], ['Kartenwerkzeuge', 'Extras'],
    ['Ganzes Revier anzeigen', 'Revier'], ['Region anzeigen', 'Region'],
    ['Neuen Eintrag auf der Karte anlegen', 'Neu'], ['Karte vergrössern'], ['Karte verkleinern'],
  ]) {
    const button = oneButton(h.container, name);
    if (label) assert.equal(button.querySelector('small')?.textContent, label);
    const icon = button.querySelector('svg')?.innerHTML;
    assert.ok(icon && !symbols.has(icon), name);
    symbols.add(icon);
  }
  await h.click('Kartenwerkzeuge');
  const page = layer(h), switches = page.querySelectorAll('input[type=checkbox]');
  const title = caption => [...page.querySelectorAll('h3')].find(node => node.textContent === caption);
  assert.equal(switches.length, 4);
  for (const toggle of switches) {
    assert.ok(title('Auf der Karte').compareDocumentPosition(toggle) & h.window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok(toggle.closest('.layerList'));
  }
  assert.equal(title('Hintergrund'), undefined);
});

test('The quick entry chooser focuses the selected mode and returns to Neu on cancel without creating an entry', async t => {
  const h = await mapFixture(t, { google: true, width: 320, height: 440 }); await activate(h, true);
  const name = 'Neuen Eintrag auf der Karte anlegen';
  const add = oneButton(h.container, name);
  await h.click(name);
  const group = h.container.querySelector('[role=group][aria-label="Eintrag wählen"]');
  assert.deepEqual([...group.querySelectorAll('button')].map(button => button.textContent), ['Einrichtung', 'Sichtung', 'Wildkamera']);
  assert.equal(h.window.document.activeElement, oneButton(group, 'Einrichtung einzeichnen'));
  for (const mode of ['Wildkamera', 'Sichtung']) {
    await h.click(mode + ' einzeichnen');
    assert.equal(group.querySelectorAll('[aria-pressed=true]').length, 1);
    assert.equal(group.querySelector('[aria-pressed=true]').textContent, mode);
    assert.match(group.parentElement.querySelector('[role=status]').textContent, new RegExp(mode));
  }
  await h.click('Abbrechen');
  assert.ok(!group.isConnected);
  assert.equal(h.window.document.activeElement, add);
  assert.deepEqual(h.created, []);
});

for (const google of [false, true]) test(`${google ? 'Google' : 'Local'} default map keeps everyday actions while boundary management and drawing belong to the map tools`, async t => {
  const h = await mapFixture(t, { google, height: 524, footerHeight: 150, initial: { onSketchBoundary: () => true } }); await activate(h, google);
  assert.equal(buttons(h.container.querySelector('.quickTools'), boundaryLabel).length, 0, 'Boundary management must not occupy the default quick bar');
  assert.equal(buttons(h.container.querySelector('.tools'), drawLabel).length, 0, 'Drawing must not occupy the default rail');
  assert.equal(h.container.querySelector('button[title="Reviergrenze verwalten"]'), null, 'The moved action is not duplicated outside its closed page');
  assert.equal(buttons(h.container, drawLabel).length, 0);
  for (const label of ['Ort suchen', 'Kartenebenen', 'Kartenwerkzeuge', 'Karte vergrössern', 'Karte verkleinern', 'Ganzes Revier anzeigen', 'Mein Standort anzeigen', 'Neuen Eintrag auf der Karte anlegen']) oneButton(h.container, label);
  oneButton(h.container, 'Wind & Wetter');
  const host = google ? h.container.querySelector('[data-cleanup-google-double]') : h.surface(), session = google ? h.google.session : null, original = structuredClone(h.props.territory);
  await h.click('Kartenwerkzeuge'); const page = layer(h); assert.ok(page);
  const boundary = oneButton(page, boundaryLabel), draw = oneButton(page, drawLabel);
  assert.equal(boundary.title, boundaryLabel); assert.equal(draw.title, drawLabel);
  assert.equal(buttons(h.container, boundaryLabel).length, 1); assert.equal(buttons(h.container, drawLabel).length, 1);
  assert.equal(h.container.querySelector('aside[aria-label="Wind und Temperatur"]'), null);
  assert.equal(h.container.querySelector('.canvas').hasAttribute('inert'), true);
  if (google) { assert.equal(h.google.session, session); assert.equal(h.container.querySelector('[data-cleanup-google-double]'), host); }
  else assert.equal(h.surface(), host);
  assert.deepEqual(h.props.territory, original); assert.equal(h.created.length + h.boundaryActions.length + h.selections.length, 0);
});

test('Map tools show the current territory, while the separate background picker discloses data sharing before loading', async t => {
  const h = await cameraFixture(t, { mode: 'google', vector: true, initial: { onSketchBoundary: () => true } });
  const page = await h.open(), current = page.querySelector('[aria-label="Revierwerkzeuge"] h3');
  assert.equal(page.querySelector('select, details, [aria-label="Kartenhintergrund wählen"]'), null); assert.equal(h.menu(), null);
  assert.ok(current); assert.equal(current.textContent, h.props.territory.name);
  for (const label of [boundaryLabel, drawLabel]) oneButton(page, label);
  await h.click('Kartenwerkzeuge schliessen'); await h.click('Kartenebenen');
  const picker = h.container.querySelector('aside[aria-label="Kartenebenen"]');
  assert.equal(layer(h), null); assert.equal(picker.querySelector('details'), null);
  const disclosure = [...picker.querySelectorAll('p')].find(n => n.textContent.includes('IP-Adresse'));
  assert.ok(disclosure); assert.match(disclosure.textContent, /Kartenausschnitt/);
  const provider = picker.querySelector('[aria-label="Kartenhintergrund wählen"]'); assert.ok(provider);
  assert.ok(disclosure.compareDocumentPosition(provider) & h.window.Node.DOCUMENT_POSITION_FOLLOWING);
  const sources = h.container.querySelector('footer .creditLine > details');
  assert.ok(sources); assert.equal(sources.open, false);
  assert.match(sources.textContent, /Google Maps.*genauen.*Grenz- und Eintragskoordinaten/);
  assert.ok(sources.querySelector('a[href="https://www.google.com/help/terms_maps/"]'));
});

for (const google of [false, true]) test(`${google ? 'Google' : 'Local'} current boundary and drawing choices replace the map tools without saving or changing geometry`, async t => {
  const h = await mapFixture(t, { google, initial: { onSketchBoundary: () => true } }); await activate(h, google);
  const before = structuredClone(h.props.territory), imports = h.api.length;
  await h.click('Kartenwerkzeuge'); await h.click(boundaryLabel);
  assert.equal(h.boundaryActions.length, 1); assert.equal(layer(h), null); assert.equal(sketch(h), null);
  await h.click('Kartenwerkzeuge'); await h.click(drawLabel);
  assert.equal(layer(h), null); assert.ok(sketch(h)); assert.equal(h.container.querySelectorAll('svg.sketchOverlay circle').length, 0);
  assert.match(sketch(h).textContent, /Eigene Skizze, keine amtliche Grenze/);
  assert.equal(h.boundaryActions.length, 1); assert.equal(h.created.length + h.selections.length, 0); assert.equal(h.api.length, imports);
  assert.deepEqual(h.props.territory, before);
});

for (const transition of ['close-reopen', 'weather', 'account', 'raw-path', 'disabled', 'unmount']) test(`Retained tool actions cannot start drawing or management after ${transition}`, async t => {
  const h = await mapFixture(t, { google: true, initial: { onSketchBoundary: () => true } }); await activate(h, true); await h.click('Kartenwerkzeuge');
  const oldBoundary = propsOf(oneButton(layer(h), boundaryLabel)).onClick, oldDraw = propsOf(oneButton(layer(h), drawLabel)).onClick;
  let currentPage;
  if (transition === 'close-reopen') { await h.click('Kartenwerkzeuge schliessen'); await h.click('Kartenwerkzeuge'); currentPage = layer(h); }
  if (transition === 'weather') { await h.click('Kartenwerkzeuge schliessen'); await h.click('Wind & Wetter'); currentPage = h.container.querySelector('[aria-label="Wind und Temperatur"]'); }
  if (transition === 'account') await h.render({ accountKey: '22222222-2222-4222-8222-222222222222' });
  if (transition === 'raw-path') h.window.history.replaceState({}, '', '/mein-revier?ansicht=karte#new-origin');
  if (transition === 'disabled') { await h.render({ disabled: true }); currentPage = layer(h); }
  if (transition === 'unmount') await h.unmount();
  const requests = h.api.length; await h.act(() => { oldBoundary(); oldDraw(); });
  assert.equal(h.boundaryActions.length + h.created.length + h.selections.length, 0); assert.equal(sketch(h), null); assert.equal(h.api.length, requests);
  if (currentPage) assert.equal(currentPage.isConnected, true, 'The newer current page is retained');
  if (transition === 'close-reopen') { assert.equal(layer(h), currentPage); await h.click(drawLabel); assert.ok(sketch(h), 'A fresh current action still works'); }
  if (transition === 'unmount') assert.equal(h.container.innerHTML, '');
});

test('Removing a selected marker releases stale selection IDs and permits a valid replacement marker in the same map session', async t => {
  const h = await mapFixture(t, { google: true }); await activate(h, true);
  await h.act(() => h.google.onMarker(h.google.markers[0].key)); assert.ok(selection(h));
  const session = h.google.session; await h.render({ territory: replacement(h.props.territory) });
  assert.equal(h.google.session, session); assert.equal(selection(h), null); assert.equal(h.container.querySelector('.canvas').hasAttribute('inert'), false);
  await h.act(() => h.google.onMarker(h.google.markers[0].key));
  assert.ok(selection(h)); assert.match(selection(h).textContent, /Replacement synthetic seat/); assert.doesNotMatch(selection(h).textContent, /Private synthetic note/);
  assert.equal(h.created.length + h.boundaryActions.length + h.selections.length, 0);
});

test('A genuinely displayed marker selection still blocks retained SDK choices instead of mistaking it for an empty derived selection', async t => {
  const h = await mapFixture(t, { google: true, initial: { territory: { id: 'two', name: 'Synthetic only', country: 'CH', region: 'ZH', boundary: null, facilities: [
    { id: 'one', name: 'First synthetic seat', type: 'hochsitz', position: [8, 47] }, { id: 'two', name: 'Second synthetic seat', type: 'hochsitz', position: [8.01, 47.01] },
  ], observations: [] } } }); await activate(h, true);
  const first = h.google.markers[0].key, second = h.google.markers[1].key, held = h.google.onMarker;
  await h.act(() => held(first)); const page = selection(h); assert.ok(page); const text = page.textContent;
  await h.act(() => { held(second); h.google.onMarker(second); });
  assert.equal(selection(h), page); assert.equal(page.textContent, text); assert.equal(h.container.querySelector('.canvas').hasAttribute('inert'), true);
});

const success = h => [...h.container.querySelectorAll('p,[role="status"]')].find(n => n.textContent.includes('Dein Revier ist im Konto gespeichert.'));
const dismiss = h => oneButton(h.container, 'Hinweis schliessen');
async function readyMain(t, account = A) { const h = await mainFixture(t, { query: { ansicht: 'planung', revier: 'wald' } }); await h.ready(undefined, account, 3); await h.sources(200, account); return h; }
async function draft(h, n = 1) {
  const plan = h.planApi.createRevierPlan('wald', '33333333-3333-4333-8333-333333333333');
  await h.act(() => h.planning.at(-1).onSavePlan({ ...plan, title: 'Synthetic round ' + n, startsAt: '2026-12-05T10:00', endsAt: '2026-12-05T10:30' }));
  assert.match(h.container.textContent, /Ungespeicherter Entwurf/);
}
async function pendingSave(h) {
  let task; await h.act(() => { task = h.nativeProps(h.button('Im Konto speichern')).onClick(); });
  const request = h.calls.filter(c => c.options.method === 'PUT').at(-1); assert.ok(request);
  return { request, task, sent: JSON.parse(request.options.body) };
}
async function saved(h, revision = 4, account = A) { const run = await pendingSave(h); await h.respond(run.request, dto(run.sent, account, revision)); await run.task; assert.ok(success(h)); return run; }

test('Three identical successful saves have independent dismiss owners, including responses before React commits', async t => {
  const h = await readyMain(t); await draft(h, 1); await saved(h, 4); const first = h.nativeProps(dismiss(h)).onClick;
  await draft(h, 2); const secondRun = await pendingSave(h);
  await MainReact.act(async () => { secondRun.request.resolve(Response.json(dto(secondRun.sent, A, 5))); for (let i = 0; i < 14; i++) await Promise.resolve(); first(); await secondRun.task; });
  assert.ok(success(h), 'The first owner cannot hide the second identical success'); const secondButton = dismiss(h), second = h.nativeProps(secondButton).onClick;
  const calls = h.calls.length, navigations = h.navigations.length; await h.act(() => second({ currentTarget: secondButton })); assert.equal(success(h), undefined); assert.equal(h.calls.length, calls); assert.equal(h.navigations.length, navigations);
  await draft(h, 3); const thirdRun = await pendingSave(h);
  await MainReact.act(async () => { thirdRun.request.resolve(Response.json(dto(thirdRun.sent, A, 6))); for (let i = 0; i < 14; i++) await Promise.resolve(); first(); second(); await thirdRun.task; });
  assert.ok(success(h)); await h.act(() => dismiss(h).dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true })));
  assert.equal(success(h), undefined); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
  const puts = h.calls.filter(c => c.options.method === 'PUT'); assert.equal(puts.length, 3); assert.deepEqual(puts.map(c => c.options.headers['X-Jagdlatein-Revier-Revision']), ['3', '4', '5']); assert.equal(h.navigations.length, 0);
});

test('An old success dismiss cannot hide a later dirty draft or a failed-save explanation', async t => {
  const h = await readyMain(t); await draft(h); await saved(h); const held = h.nativeProps(dismiss(h)).onClick;
  await draft(h, 2); await h.act(() => held()); assert.match(h.container.textContent, /Ungespeicherter Entwurf/);
  const run = await pendingSave(h); await h.respond(run.request, { message: 'Synthetic save unavailable' }, 503); await run.task;
  const calls = h.calls.length; await h.act(() => held()); assert.equal(h.calls.length, calls); assert.match(h.container.textContent, /Synthetic save unavailable/); assert.match(h.container.textContent, /Ungespeicherter Entwurf/);
});

test('A raw URL change blocks an old dismiss before any router render or effect cleanup', async t => {
  const h = await readyMain(t); await draft(h); await saved(h); const held = h.nativeProps(dismiss(h)).onClick, original = success(h);
  h.dom.window.history.replaceState({}, '', h.router.asPath + '#new-page'); const calls = h.calls.length;
  await h.act(() => held()); assert.equal(success(h), original); assert.equal(h.calls.length, calls); assert.equal(h.navigations.length, 0);
});

test('A route render retires the previous dismiss during layout, while the new current dismiss remains usable', async t => {
  const h = await readyMain(t); await draft(h); await saved(h); const held = h.nativeProps(dismiss(h)).onClick;
  await h.route({ ansicht: 'planung', revier: 'zweites' }, () => held()); assert.ok(success(h));
  await h.act(() => dismiss(h).dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true }))); assert.equal(success(h), undefined); assert.equal(h.navigations.length, 0);
});

test('A previous account dismiss cannot hide the successor account success or issue another request', async t => {
  const h = await readyMain(t); await draft(h); await saved(h); const held = h.nativeProps(dismiss(h)).onClick;
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout'))); assert.equal(success(h), undefined);
  await h.act(() => h.nativeProps(h.button('Erneut laden')).onClick()); await h.ready(undefined, B, 3); await h.sources(200, B);
  await draft(h, 2); await saved(h, 4, B); const calls = h.calls.length; await h.act(() => held()); assert.ok(success(h)); assert.equal(h.calls.length, calls);
});

test('Dismiss keeps a foreign input focused and returns focus only from the actually focused close button', async t => {
  const h = await readyMain(t); await draft(h); await saved(h);
  const input = h.dom.window.document.createElement('input'); h.dom.window.document.body.append(input); input.value = 'Synthetic active text';
  await h.act(() => input.focus()); const first = dismiss(h); await h.act(() => h.nativeProps(first).onClick({ currentTarget: first }));
  assert.equal(h.dom.window.document.activeElement, input); assert.equal(input.value, 'Synthetic active text'); assert.equal(success(h), undefined);
  await draft(h, 2); await saved(h, 5); const close = dismiss(h), heading = h.container.querySelector('div[tabindex="-1"]'); assert.ok(heading);
  const focused = [], nativeFocus = heading.focus; heading.focus = function(options) { focused.push(options); return nativeFocus.call(this, options); };
  await h.act(() => close.focus()); await h.act(() => close.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true })));
  assert.equal(h.dom.window.document.activeElement, heading); assert.deepEqual(focused, [{ preventScroll: true }]);
  const css = fs.readFileSync(path.join(__dirname, '../styles/MeinRevier.module.css'), 'utf8'), rule = /\.noticeDismiss\s*\{([^}]+)\}/.exec(css); assert.ok(rule);
  for (const dimension of ['width', 'height']) { const match = new RegExp('(?:min-)?' + dimension + ':\\s*(\\d+)px').exec(rule[1]); assert.ok(match, dimension + ' CSS target'); assert.ok(Number(match[1]) >= 44); }
});

test('Actual unmount retires a held success dismiss without a late render, request or navigation', async t => {
  const h = await readyMain(t); await draft(h); await saved(h); const held = h.nativeProps(dismiss(h)).onClick, calls = h.calls.length;
  await h.unmount(); await h.act(() => held()); assert.equal(h.container.innerHTML, ''); assert.equal(h.calls.length, calls); assert.equal(h.navigations.length, 0);
});

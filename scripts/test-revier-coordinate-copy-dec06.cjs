// Real React/DOM and isolated Clipboard doubles only. Existing own HTTP/Google
// presentation fixture remains synthetic: no SDK, provider, GPS or real account.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const load = createLoader(), { revierCoordinateText } = load('lib/revier-coordinate-text.js'), Copy = load('components/RevierCoordinateCopy.js').default;
const fixtureFile = path.join(__dirname, 'test-revier-map-territory-choice.cjs'), source = fs.readFileSync(fixtureFile, 'utf8'), end = source.indexOf('\ntest('), moduleFixture = { exports: {} };
assert.ok(end > 0);
new Function('require', 'module', 'exports', source.slice(0, end) + '\nmodule.exports={fixture,own,settings,propsOf,puts,deferred,A,B};\n')(createRequire(fixtureFile), moduleFixture, moduleFixture.exports);
const { fixture, own, settings, propsOf, puts, deferred, A, B } = moduleFixture.exports;
const point = [8.5081234567, 47.0087654321], expected = '47.0087654321, 8.5081234567';
const sighting = (extra = {}) => ({ id: 'sighting', species: 'Private species', count: 2, observedAt: '2026-12-06T18:00:00.000Z', position: point, note: 'Private sighting note', ...extra });
const area = () => own({ facilities: [own().facilities[0]], observations: [sighting()] });
const values = () => settings({ territories: [area(), own({ id: 'other', name: 'Other private territory' })] });
const blocks = scope => [...scope.querySelectorAll('[data-revier-coordinate-copy]')];
const copyButton = block => { assert.ok(block); const button = block.querySelector('button'); assert.equal(button.textContent, 'Koordinaten kopieren'); return button; };
const selected = h => h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');
function clipboard(dom, writer) {
  const calls = [], api = { writeText(text) { assert.equal(this, api); calls.push(text); return writer?.(text); }, readText() { throw Error('Clipboard reads are forbidden'); }, read() { throw Error('Clipboard reads are forbidden'); } };
  Object.defineProperty(dom.window.navigator, 'clipboard', { configurable: true, value: api }); return calls;
}
async function standalone(t, initial = {}) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.invalid/mein-revier?ansicht=einrichtungen#entry' }), saved = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  let props = { record: { position: point }, scopeKey: {}, isCurrent: () => true, ...initial }, root = local('react-dom/client').createRoot(document.getElementById('root'));
  function Owner({ visible, afterRemoval }) {
    React.useLayoutEffect(() => { if (!visible) afterRemoval?.(); }, [visible, afterRemoval]);
    return visible ? React.createElement(Copy, props) : React.createElement('div', { id: 'successor' }, 'New view');
  }
  const act = action => React.act(async () => { await action?.(); for (let n = 0; n < 8; n++) await Promise.resolve(); });
  const render = (next = {}, visible = true, early) => { props = { ...props, ...next }; return act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Owner, { visible, afterRemoval: early })))); };
  const unmount = async () => { if (root) { await act(() => root.unmount()); root = null; } };
  t.after(async () => { await unmount(); dom.window.close(); for (const [key, descriptor] of saved) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]; });
  await render();
  return { dom, act, render, unmount, get props() { return props; }, button: () => document.querySelector('button'), text: () => document.body.textContent };
}
async function main(t, options = {}) { return fixture(t, { main: true, google: false, query: { ansicht: 'einrichtungen', revier: 'original', q: 'retained' }, value: values(), ...options }); }
async function map(t, initial = {}) { const territory = area(); return fixture(t, { initial: { territory, territories: [territory], ...initial } }); }
async function open(h) {
  const marker = h.google.markers.find(item => item.position[0] === point[0] && item.position[1] === point[1]); assert.ok(marker);
  await h.act(() => h.google.onMarker(marker.key)); assert.ok(selected(h)); return copyButton(blocks(selected(h))[0]);
}

test('coordinate text preserves existing precision, explicit latitude-longitude order and range endpoints', () => {
  assert.equal(revierCoordinateText(point), expected);
  assert.equal(revierCoordinateText([-180, -90]), '-90, -180');
  assert.equal(revierCoordinateText([180, 90]), '90, 180');
  assert.equal(revierCoordinateText([0, 0]), '0, 0');
  assert.deepEqual(point, [8.5081234567, 47.0087654321]);
});
test('invalid, extra, sparse, coerced and non-finite coordinates never yield clipboard text', () => {
  for (const position of [null, {}, [], [8], [8, 47, 0], ['8', 47], [8, '47'], [NaN, 47], [8, Infinity], [180.01, 47], [8, -90.01], Array(2), { 0: 8, 1: 47, length: 2 }]) assert.equal(revierCoordinateText(position), null);
});
test('SSR shows manual latitude-longitude text and a normal button without accessing clipboard', () => {
  const html = local('react-dom/server').renderToStaticMarkup(React.createElement(Copy, { record: { position: point }, isCurrent: () => true }));
  assert.ok(html.includes('Breite, Länge:')); assert.ok(html.includes(expected)); assert.ok(html.includes('Koordinaten kopieren'));
});
test('mounting never accesses clipboard; an explicit native click writes exact coordinates only', async t => {
  const h = await standalone(t); let reads = 0;
  Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, get() { reads++; throw Error('Not requested yet'); } });
  await h.render(); assert.equal(reads, 0);
  const calls = clipboard(h.dom); await h.act(() => h.button().click());
  assert.deepEqual(calls, [expected]); assert.ok(h.text().includes('Koordinaten kopiert.'));
});
for (const mode of ['missing', 'rejected', 'throwing']) test(`${mode} clipboard keeps manual coordinates, explains failure and allows an explicit retry`, async t => {
  const h = await standalone(t);
  if (mode === 'missing') Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: undefined });
  else clipboard(h.dom, () => { if (mode === 'throwing') throw Error('Synthetic clipboard failure'); return Promise.reject(Error('Synthetic refusal')); });
  await h.act(() => h.button().click());
  assert.ok(h.text().includes(expected)); assert.match(h.text(), /Kopieren nicht möglich.*manuell/); assert.equal(h.button().disabled, false);
  const calls = clipboard(h.dom); await h.act(() => h.button().click()); assert.deepEqual(calls, [expected]); assert.ok(h.text().includes('Koordinaten kopiert.'));
});
test('pending copying is single-flight and an equivalent parent render preserves its valid success', async t => {
  const h = await standalone(t), pending = deferred(), calls = clipboard(h.dom, () => pending.promise), old = propsOf(h.button()).onClick;
  await h.act(() => { old(); old(); }); assert.deepEqual(calls, [expected]); assert.equal(h.button().disabled, true);
  await h.render({ isCurrent: () => true }); await h.act(() => pending.resolve());
  assert.ok(h.text().includes('Koordinaten kopiert.')); assert.equal(h.button().disabled, false);
});
test('a copy that settles while its parent is temporarily blocked cannot leave the released current button locked', async t => {
  let current = true;
  const h = await standalone(t, { isCurrent: () => current }), pending = deferred(), calls = clipboard(h.dom, () => pending.promise);
  await h.act(() => h.button().click()); current = false;
  await h.act(() => pending.resolve()); assert.equal(h.text().includes('Koordinaten kopiert.'), false);
  current = true; await h.render({ isCurrent: () => current });
  assert.equal(h.button().disabled, false);
  clipboard(h.dom); await h.act(() => h.button().click()); assert.deepEqual(calls, [expected]); assert.ok(h.text().includes('Koordinaten kopiert.'));
});
test('a replacement parent guard for the same record releases only busy state when the original guard retired', async t => {
  let originalCurrent = true;
  const h = await standalone(t, { isCurrent: () => originalCurrent }), pending = deferred(); clipboard(h.dom, () => pending.promise);
  await h.act(() => h.button().click()); originalCurrent = false;
  await h.render({ isCurrent: () => true }); assert.equal(h.button().disabled, true);
  await h.act(() => pending.resolve());
  assert.equal(h.text().includes('Koordinaten kopiert.'), false); assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(h.button().disabled, false);
  const calls = clipboard(h.dom); await h.act(() => h.button().click()); assert.deepEqual(calls, [expected]);
});
test('an old copy completion cannot release or overwrite a newer record copy', async t => {
  const h = await standalone(t), first = deferred(), second = deferred(); let count = 0;
  const calls = clipboard(h.dom, () => (++count === 1 ? first.promise : second.promise));
  await h.act(() => h.button().click()); await h.render({ record: { position: [9, 48] } }); await h.act(() => h.button().click());
  await h.act(() => first.resolve()); assert.equal(h.button().disabled, true); assert.equal(h.text().includes('Koordinaten kopiert.'), false);
  await h.act(() => second.resolve()); assert.equal(h.button().disabled, false); assert.ok(h.text().includes('Koordinaten kopiert.'));
  assert.deepEqual(calls, [expected, '48, 9']);
});
for (const [name, guard] of [['false', () => false], ['throwing', () => { throw Error('Retired'); }], ['nonboolean', () => 'yes'], ['missing', null]]) test(`the latest ${name} guard blocks retained actions before clipboard access`, async t => {
  const h = await standalone(t), calls = clipboard(h.dom), old = propsOf(h.button()).onClick;
  await h.render({ isCurrent: guard }); await h.act(old); assert.deepEqual(calls, []);
});
test('a clipboard getter that retires the owner cannot start writeText', async t => {
  let current = true; const h = await standalone(t, { isCurrent: () => current }), calls = [];
  Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, get() { current = false; return { writeText(text) { calls.push(text); } }; } });
  await h.act(() => h.button().click()); assert.deepEqual(calls, []); assert.equal(h.text().includes('Koordinaten kopiert.'), false);
});
for (const suffix of ['?ansicht=karte', '#changed']) test(`a raw URL ${suffix} retires an old callback even if history returns before a render`, async t => {
  const h = await standalone(t), calls = clipboard(h.dom), old = propsOf(h.button()).onClick, original = h.dom.window.location.href;
  h.dom.window.history.replaceState({}, '', '/mein-revier' + suffix); await h.act(old);
  h.dom.window.history.replaceState({}, '', original); await h.act(old); assert.deepEqual(calls, []);
  await h.render(); await h.act(() => h.button().click()); assert.deepEqual(calls, [expected]);
});
test('actual layout removal detaches the button before passive cleanup and blocks clipboard getters', async t => {
  const h = await standalone(t), node = h.button(), old = propsOf(node).onClick; let reads = 0;
  Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, get() { reads++; throw Error('Detached clipboard access'); } });
  await h.render({}, false, () => { assert.equal(node.isConnected, false); assert.ok(document.getElementById('successor')); old(); }); assert.equal(reads, 0);
});
test('a replaced exact record retires old callbacks and pending status without blocking a new copy', async t => {
  const h = await standalone(t), pending = deferred(), calls = clipboard(h.dom, () => pending.promise), old = propsOf(h.button()).onClick;
  await h.act(old); await h.render({ record: { position: [9, 48] } }); await h.act(old);
  assert.deepEqual(calls, [expected]); assert.equal(h.button().disabled, false);
  await h.act(() => pending.reject(Error('Old refusal'))); assert.equal(document.querySelector('[role="alert"]'), null);
  clipboard(h.dom); await h.act(() => h.button().click()); assert.ok(h.text().includes('Koordinaten kopiert.'));
});
test('an already-started copy finishing after unmount creates no stale success and old callbacks cannot start again', async t => {
  const h = await standalone(t), pending = deferred(), calls = clipboard(h.dom, () => pending.promise), old = propsOf(h.button()).onClick;
  await h.act(old); await h.unmount(); await h.act(() => { pending.resolve(); old(); }); assert.deepEqual(calls, [expected]);
});

test('the selected map observation and facility copy only their own coordinates with manual fallback visible', async t => {
  const h = await map(t), calls = clipboard(h.dom); await open(h);
  const before = h.calls.length; assert.equal(blocks(selected(h)).length, 1); assert.match(selected(h).textContent, /Breite, Länge:/);
  await h.act(() => copyButton(blocks(selected(h))[0]).click()); assert.deepEqual(calls, [expected]); assert.equal(h.calls.length, before);
  await h.click('Karteneinträge schliessen');
  const facility = h.google.markers.find(item => item.position[0] === 8.501 && item.position[1] === 47.001); assert.ok(facility);
  await h.act(() => h.google.onMarker(facility.key)); await h.act(() => copyButton(blocks(selected(h))[0]).click());
  assert.deepEqual(calls, [expected, '47.001, 8.501']); assert.equal(puts(h).length, 0); assert.equal(h.gps.length, 0);
});
for (const change of ['raw-url', 'account', 'scope', 'disabled', 'external-panel', 'logout', 'unmount', 'closed-selection']) test(`a retained map copy cannot cross ${change}`, async t => {
  const h = await map(t), calls = clipboard(h.dom), old = propsOf(await open(h)).onClick;
  if (change === 'raw-url') h.path(h.router.asPath + '#changed');
  else if (change === 'account') await h.render({ accountKey: B }, old);
  else if (change === 'scope') await h.render({ scopeKey: {} }, old);
  else if (change === 'disabled') await h.render({ disabled: true }, old);
  else if (change === 'external-panel') await h.render({ externalPanelOpen: true }, old);
  else if (change === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else if (change === 'closed-selection') await h.click('Karteneinträge schliessen');
  else await h.unmount();
  await h.act(old); assert.deepEqual(calls, []); assert.equal(puts(h).length, 0);
});
test('same-ID map record replacement blocks the old copy before cleanup and exposes the new exact position', async t => {
  const h = await map(t), calls = clipboard(h.dom), old = propsOf(await open(h)).onClick;
  const replacement = sighting({ position: [9, 48] }); await h.render({ territory: { ...h.props.territory, observations: [replacement] } }, old);
  assert.deepEqual(calls, []); await h.act(() => copyButton(blocks(selected(h))[0]).click()); assert.deepEqual(calls, ['48, 9']);
});
test('a pending map entry action blocks copy and a current refusal restores it without a new record', async t => {
  const task = deferred(), h = await map(t, { onEditObservation: () => task.promise }), calls = clipboard(h.dom), old = propsOf(await open(h)).onClick;
  await h.click('Sichtung Private species bearbeiten'); await h.act(old); assert.deepEqual(calls, []);
  await h.act(() => task.resolve(false)); await h.act(() => copyButton(blocks(selected(h))[0]).click()); assert.deepEqual(calls, [expected]); assert.equal(puts(h).length, 0);
});
for (const [name, guard] of [['false', () => false], ['throwing', () => { throw Error('No owner'); }], ['nonboolean', () => 'yes'], ['missing', null]]) test(`the latest ${name} Main-to-Map copy guard fails closed`, async t => {
  const h = await map(t), calls = clipboard(h.dom), old = propsOf(await open(h)).onClick;
  await h.render({ isCoordinateCopyCurrent: guard }, old); await h.act(old); assert.deepEqual(calls, []);
});
test('the existing own-entry list displays labelled original coordinates and copies no names, notes or records', async t => {
  const h = await main(t), calls = clipboard(h.dom), list = h.container.querySelector('ul.list'), before = h.calls.length;
  assert.ok(list); assert.equal(blocks(list).length, 2); assert.match(list.textContent, /Breite, Länge: 47\.001, 8\.501/);
  for (const block of blocks(list)) await h.act(() => copyButton(block).click());
  assert.deepEqual(calls, ['47.001, 8.501', expected]); assert.equal(h.calls.length, before); assert.equal(puts(h).length, 0);
});
for (const change of ['raw-query', 'raw-hash', 'mutable-query', 'new-view', 'new-territory', 'logout', 'unmount']) test(`a retained list copy cannot cross ${change}`, async t => {
  const h = await main(t), calls = clipboard(h.dom), old = propsOf(copyButton(blocks(h.container.querySelector('ul.list'))[0])).onClick;
  if (change === 'raw-query') h.path(h.router.asPath + '&later=1');
  else if (change === 'raw-hash') h.path(h.router.asPath + '#changed');
  else if (change === 'mutable-query') h.router.query.q = 'changed-before-render';
  else if (change === 'new-view') await h.route({ ansicht: 'uebersicht', revier: 'original' }, old);
  else if (change === 'new-territory') await h.route({ ansicht: 'einrichtungen', revier: 'other' }, old);
  else if (change === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  await h.act(old); assert.deepEqual(calls, []); assert.equal(puts(h).length, 0);
});
test('a same-ID list edit retires the captured record before repaint while the current record remains copyable', async t => {
  const h = await main(t), calls = clipboard(h.dom), block = blocks(h.container.querySelector('ul.list'))[0], old = propsOf(copyButton(block)).onClick, row = block.closest('li');
  await h.act(() => [...row.querySelectorAll('button')].find(n => n.textContent === 'Bearbeiten').click());
  const form = h.container.querySelector('#revier-pin-title').closest('section').querySelector('form');
  const note = [...form.querySelectorAll('label')].find(node => node.textContent.startsWith('Kommentar')).querySelector('textarea');
  await h.act(() => propsOf(note).onChange({ target: { value: 'Changed own note' } }));
  await h.act(() => { propsOf(form).onSubmit({ preventDefault() {} }); old(); }); assert.deepEqual(calls, []);
  await h.act(() => copyButton(blocks(h.container.querySelector('ul.list'))[0]).click()); assert.deepEqual(calls, ['47.001, 8.501']); assert.equal(puts(h).length, 0);
});
test('pending list navigation and Save block copying until their original current context is released', async t => {
  const h = await main(t), calls = clipboard(h.dom), old = propsOf(copyButton(blocks(h.container.querySelector('ul.list'))[0])).onClick;
  await h.act(() => { propsOf(h.container.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'other' } }); });
  await h.act(old); assert.deepEqual(calls, []); await h.act(() => h.navigations[0].resolve(false));
  const other = blocks(h.container.querySelector('ul.list'))[1].closest('li');
  await h.act(() => [...other.querySelectorAll('button')].find(n => n.textContent === 'Aus Entwurf entfernen').click());
  const current = propsOf(copyButton(blocks(h.container.querySelector('ul.list'))[0])).onClick;
  await h.click('Im Konto speichern'); await h.act(current); assert.deepEqual(calls, []); assert.equal(puts(h).length, 1);
});
test('the real Main-to-Map guard blocks an entry copy while parent territory navigation is pending', async t => {
  const h = await main(t, { google: true, query: { ansicht: 'karte', revier: 'original', q: 'retained' } }), calls = clipboard(h.dom), old = propsOf(await open(h)).onClick;
  await h.act(() => { propsOf(h.container.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'other' } }); });
  assert.equal(h.navigations.length, 1); await h.act(old); assert.deepEqual(calls, []); assert.equal(puts(h).length, 0);
});

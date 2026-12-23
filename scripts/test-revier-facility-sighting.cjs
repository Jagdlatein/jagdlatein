// Reuse the real ReactDOM Main/Canvas fixture. All providers and records are synthetic.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, 'test-revier-map-entry-types.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, own, settings, editor, active, field, fill, submit, save, puts, propsOf, B } =
  new Function('require', '__dirname', source.slice(0, end) +
    '\nreturn { fixture, own, settings, editor, active, field, fill, submit, save, puts, propsOf, B };')(require, __dirname);

const point = [8.501014219, 47.001004321];
const camera = { id: 'cam', type: 'wildkamera', name: 'Kamera am Weg', position: point, note: 'Nur an der Kamera' };
const sighting = { id: 'cam', species: 'Reh', count: 7, position: [8.50101, 47.00101],
  observedAt: '2026-01-01T11:00:00.000Z', note: 'Frühere Sichtung' };
const group = () => own({ facilities: [...own().facilities, camera], observations: [sighting] });
const value = () => settings({ territories: [group(), own({ id: 'second', name: 'Zweites Revier', facilities: [camera] })] });
const buttons = h => [...h.container.querySelectorAll('[data-revier-pin-actions] [data-revier-sighting-here]')];
const label = 'Sichtung hier eintragen · Einrichtung Kamera am Weg';
async function open(h) {
  const marker = h.google.markers.find(item => item.role === 'cluster');
  assert.ok(marker);
  await h.act(() => h.google.onMarker(marker.key));
}

test('The second grouped facility opens one clean, current sighting draft at its precise imported point', async t => {
  const initial = value(), h = await fixture(t, { main: true, value: initial });
  const before = h.core.normalizeRevierSettings(initial);
  await open(h);
  assert.deepEqual(buttons(h).map(node => node.closest('article').querySelector('strong').textContent),
    ['Private seat', camera.name]);
  assert.equal(buttons(h)[1].textContent, 'Sichtung hier eintragen');
  const start = Date.now();
  await h.click(label);
  assert.equal(h.container.querySelectorAll('[data-map-entry-panel]').length, 1);
  assert.equal(h.container.querySelector('[role=dialog], [data-revier-placement-mode], [data-revier-pin-card]'), null);
  assert.equal(field(editor(h), 'Eintrag').value, 'observation');
  assert.equal(field(editor(h), 'Beobachtete Anzahl').value, '1');
  assert.equal(field(editor(h), 'Wildart / Beobachtung').value, '');
  assert.equal(field(editor(h), 'Kommentar').value, '');
  const when = new Date(field(editor(h), 'Beobachtet am').value).getTime();
  assert.ok(when >= start - 60000 && when <= Date.now());
  assert.deepEqual(active(h), before.territories[0]);
  assert.equal(puts(h).length, 0);
  await fill(h, 'Wildart / Beobachtung', 'Fuchs');
  await submit(h);
  assert.equal(puts(h).length, 0);
  const sent = await save(h);
  const added = sent.territories[0].observations.pop();
  assert.equal(added.species, 'Fuchs');
  assert.deepEqual(added.position, point);
  assert.deepEqual(sent.territories, before.territories);
  assert.equal(h.navigations.length, 0);
});

test('The parent rejects a foreign record, stale copy, wrong point or wrong intent and allows cancellation', async t => {
  const h = await fixture(t, { main: true, value: value() });
  const canvas = h.canvases.at(-1), current = active(h).facilities[1];
  const other = h.core.normalizeRevierSettings(value()).territories[1].facilities[0];
  const intent = { kind: 'observation' };
  for (const args of [[point, intent, other], [point, intent, { ...current }], [[8, 47], intent, current],
    [point, { kind: 'facility' }, current]]) {
    await h.act(async () => assert.equal(await canvas.onCreateAt(...args), false));
    assert.equal(editor(h), null);
  }
  await open(h);
  await h.click(label);
  assert.ok(editor(h));
  await h.click('Abbrechen');
  assert.equal(editor(h), null);
  assert.deepEqual(active(h).observations, [sighting]);
  assert.equal(puts(h).length, 0);
});

test('Only a creator can open the action and no pending group removal can be bypassed', async t => {
  const calls = [], initial = { territory: group(), onRemoveFacility: () => true };
  const h = await fixture(t, { initial });
  await open(h);
  assert.equal(buttons(h).length, 0);
  await h.render({ onCreateAt: (...args) => { calls.push(args); return true; } });
  const held = propsOf(buttons(h)[1]).onClick;
  await h.click('Einrichtung Private seat entfernen');
  assert.ok(buttons(h).every(node => node.disabled));
  await h.act(held);
  assert.equal(calls.length, 0);
  await h.click('Behalten');
  await h.click(label);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], [point, { kind: 'observation' }, camera]);
  assert.notEqual(calls[0][0], point);
  assert.equal(calls[0][2], camera);
});

test('One pending action blocks duplicates, retains current details on failure and permits retry', async t => {
  let attempts = 0;
  const job = Promise.withResolvers();
  const h = await fixture(t, { initial: { territory: group(), onCreateAt: () => ++attempts === 1 ? job.promise : true } });
  await open(h);
  const held = propsOf(buttons(h)[1]).onClick;
  await h.act(() => { held(); held(); });
  assert.equal(attempts, 1);
  assert.ok(buttons(h).every(node => node.disabled));
  await h.act(() => job.reject(Error('Private error')));
  const article = buttons(h)[1].closest('article');
  assert.match(article.querySelector('[role=alert]').textContent, /Die Sichtung konnte nicht geöffnet werden/);
  assert.doesNotMatch(article.textContent, /Private error/);
  await h.click(label);
  assert.equal(attempts, 2);
  assert.equal(buttons(h).length, 0);
});

for (const accepted of [true, false]) {
  test('A delayed ' + accepted + ' cannot close or show an error on a replacement record', async t => {
    const job = Promise.withResolvers(), calls = [];
    const onCreateAt = (...args) => { calls.push(args); return calls.length === 1 ? job.promise : true; };
    const h = await fixture(t, { initial: { territory: own(), onCreateAt } });
    await h.act(() => h.google.onMarker(h.google.markers[0].key));
    await h.click('Sichtung hier eintragen');
    const next = own();
    next.facilities[0].position = [8.50102, 47.00101];
    await h.render({ territory: next });
    await h.act(() => job.resolve(accepted));
    assert.equal(buttons(h)[0].disabled, false);
    assert.equal(h.container.querySelector('[data-revier-pin-card] [role=alert]'), null);
    await h.click('Sichtung hier eintragen');
    assert.equal(calls.length, 2);
    assert.equal(calls[1][2], next.facilities[0]);
    assert.deepEqual(calls[1][0], next.facilities[0].position);
  });
}

for (const change of ['account', 'route', 'disabled', 'external panel', 'record', 'callback', 'reopen', 'logout', 'unmount']) {
  test('A retained sighting action is inert after ' + change, async t => {
    let calls = 0;
    const h = await fixture(t, { initial: { territory: group(), onCreateAt: () => { calls++; return true; } } });
    await open(h);
    const held = propsOf(buttons(h)[1]).onClick;
    if (change === 'account') await h.render({ accountKey: B }, held);
    if (change === 'route') h.path(h.router.asPath + '#changed');
    if (change === 'disabled') await h.render({ disabled: true }, held);
    if (change === 'external panel') await h.render({ externalPanelOpen: true }, held);
    if (change === 'record') await h.render({ territory: own({ facilities: [...own().facilities, { ...camera }] }) }, held);
    if (change === 'callback') await h.render({ onCreateAt: () => { calls++; return true; } }, held);
    if (change === 'reopen') { await h.click('Karteneinträge schliessen'); await open(h); }
    if (change === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
    if (change === 'unmount') await h.unmount();
    await h.act(held);
    assert.equal(calls, 0);
  });
}

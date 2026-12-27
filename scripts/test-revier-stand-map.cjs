// Real React, planner map and Google adapter. Only the provider SDK is simulated.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const path = require('node:path'), { createRequire } = require('node:module');
const { local, createLoader } = require('./helpers/project-module.cjs');
const React = local('react');
const fixtureFile = path.join(__dirname, 'test-revier-google-maps.cjs');
const source = fs.readFileSync(fixtureFile, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const suite = { exports: {} };
new Function('require', 'module', 'exports', source.slice(0, end) + '\nmodule.exports={ isolated, SYNTHETIC_KEY, compound, propsOf };')(createRequire(fixtureFile), suite, suite.exports);
const { isolated, SYNTHETIC_KEY, compound, propsOf } = suite.exports;
const territory = { id: 'revier-private', name: 'Testwald', country: 'CH', boundary: compound(), facilities: [
  { id: 'hoch', name: 'Hochsitz West', position: [8.01, 47.005] },
] };
const stands = [
  { id: 'private-a', number: 17, name: 'Privater Name', label: 'Wald', point: [8.005, 47.005] },
  { id: 'private-b', number: 901, name: 'Jemand', label: 'Test', point: [8.021, 47.002] },
  { id: 'private-c', number: 25, name: 'Dritte', label: '', point: null },
];

async function fixture(t, extra = {}, configured = true) {
  const h = isolated(t), choices = [], placed = [];
  h.sdk.namespace.Point = class Point { constructor(x, y) { this.x = x; this.y = y; } };
  const load = createLoader({ '../lib/revier-google-maps': { ...h.api, getRevierGoogleMapsConfig: () => configured ? { apiKey: SYNTHETIC_KEY } : null } });
  const Component = load('components/RevierStandMap.js').default;
  const node = h.document.getElementById('root'), root = local('react-dom/client').createRoot(node);
  const box = { left: 15, top: 30, width: 340, height: 300 };
  h.window.Element.prototype.getBoundingClientRect = () => box;
  let props = { territory, stands, activeId: stands[0].id, placing: false, isCurrent: () => true,
    onSelect: id => choices.push(id), onPlace: (id, point) => placed.push({ id, point }), ...extra };
  let removed = false;
  const unmount = async () => { if (!removed) { removed = true; await h.call(() => root.unmount()); } };
  h.cleanup.push(unmount);
  async function render(next = {}) {
    props = { ...props, ...next };
    await h.call(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Component, props))));
  }
  const button = name => [...node.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === name || b.textContent === name);
  const tap = name => h.call(() => button(name).click());
  const surface = () => node.querySelector('svg[role="group"]');
  const pin = number => button('Stand ' + number + ' auswählen');
  const preview = () => node.querySelector('[data-revier-drag-pin]');
  function event(name, x = 170, y = 150, id = 1, target = surface(), pointerType = 'touch') {
    const input = new h.window.Event('pointer' + name, { bubbles: true, cancelable: true });
    Object.assign(input, { pointerId: id, clientX: box.left + x, clientY: box.top + y, button: 0, pointerType, isPrimary: id === 1 });
    return h.call(() => target.dispatchEvent(input));
  }
  const place = async (x, y) => { await event('down', x, y); await event('up', x, y); };
  await render();
  return { ...h, render, unmount, choices, placed, node, surface, pin, button, tap, event, place, preview, box };
}

function pixel(h) {
  const { left, top } = h.preview().style;
  return [parseFloat(left) * h.box.width / 100, parseFloat(top) * h.box.height / 100];
}
const drag = (h, name, dx = 0, dy = 0, type = 'touch') => {
  const [x, y] = pixel(h);
  return h.event(name, x + dx, y + dy, 1, h.preview(), type);
};
const near = (actual, expected) => expected.forEach((value, index) => assert.ok(Math.abs(value - actual[index]) < 1e-7));

test('Skizze erhält Löcher, Teilflächen, vorhandene Einrichtungen und stabile Standnummern', async t => {
  const h = await fixture(t);
  assert.equal(h.scripts().length, 0);
  const polygon = h.surface().querySelector('path[fill-rule="evenodd"]');
  assert.equal(polygon.getAttribute('d').split('M').length, 4);
  assert.match(h.surface().textContent, /Hochsitz West/);
  assert.equal(h.pin(17).getAttribute('aria-pressed'), 'true');
  assert.ok(!h.pin(25));
  await h.place();
  assert.deepEqual(h.placed, []);
  await h.tap('Stand 901 auswählen');
  assert.deepEqual(h.choices, ['private-b']);
  const previous = propsOf(h.pin(17)).onClick;
  await h.render({ stands: stands.slice(1), activeId: 'private-b' });
  await h.call(previous);
  assert.deepEqual(h.choices, ['private-b']);
  assert.equal(h.pin(901).getAttribute('aria-pressed'), 'true');
  assert.equal(h.scripts().length, 0);
});

test('Antippen platziert genau die gewählte Person in Längen-/Breitengrad, auch nach Zoom und Verschieben', async t => {
  const h = await fixture(t, { activeId: 'private-c', placing: true });
  const position = () => [parseFloat(h.pin(17).style.left), parseFloat(h.pin(17).style.top)];
  const start = position();
  await h.place(...start);
  assert.equal(h.placed.length, 1);
  assert.equal(h.placed[0].id, 'private-c');
  h.placed[0].point.forEach((v, i) => assert.ok(Math.abs(v - stands[0].point[i]) < 1e-8));
  await h.tap('Vergrössern');
  assert.ok(position()[0] < start[0]);
  const afterZoom = position();
  await h.event('down'); await h.event('move', 225); await h.event('up', 225);
  assert.ok(Math.abs(position()[0] - afterZoom[0] - 55) < 1e-6);
  assert.equal(h.placed.length, 1);
  await h.tap('Alle Stände zeigen');
  assert.deepEqual(position(), start);
});

test('Zwei Finger zoomen ohne einen Punkt zu setzen. Abbruch und Wechsel sperren alte Gesten', async t => {
  let live = true;
  const h = await fixture(t, { placing: true, isCurrent: () => live });
  const oldX = parseFloat(h.pin(17).style.left);
  await h.event('down', 140); await h.event('down', 200, 150, 2);
  await h.event('move', 245, 150, 2); await h.event('up', 245, 150, 2); await h.event('up', 140);
  assert.notEqual(parseFloat(h.pin(17).style.left), oldX);
  await h.event('down'); await h.event('cancel'); await h.event('up');
  await h.event('down'); await h.render({ activeId: 'private-b' }); await h.event('up');
  await h.render({ disabled: true }); await h.place();
  await h.render({ disabled: false }); live = false; await h.place();
  assert.deepEqual(h.placed, []);
});

for (const changePerson of [true, false]) test(
  (changePerson ? 'Personenwechsel' : 'Filterwechsel bei gleicher Person') + ' verwirft den alten Kontakt und erlaubt sofort das Ziehen des nächsten Vorschlags',
  async t => {
    const h = await fixture(t, { activeId: stands[2].id, placing: true, rosterScope: {} });
    const next = changePerson ? stands[0] : stands[2];
    const surface = h.surface();
    await h.event('down', 120, 140);
    await h.render(changePerson ? { activeId: next.id } : { rosterScope: {} });
    assert.equal(h.surface(), surface);
    // No lostpointercapture, blur or fresh map tap to clear the old contact.
    await h.event('up', 120, 140);
    assert.deepEqual(h.placed, []);

    await h.render({ previewPoint: territory.facilities[0].position });
    assert.equal(h.preview().textContent, String(next.number));
    const start = pixel(h);
    await drag(h, 'down');
    await drag(h, 'move', 18, -12);
    assert.equal(h.preview().dataset.pinDragging, 'true');
    assert.deepEqual(h.placed, []);
    await drag(h, 'up', 18, -12);
    assert.equal(h.placed.length, 1);
    assert.equal(h.placed[0].id, next.id);
    await h.render({ previewPoint: h.placed[0].point });
    near(pixel(h), [start[0] + 18, start[1] - 12]);
    assert.deepEqual(h.choices, []);
  }
);

test('Leere Gebiete erlauben keinen blinden Entwurf. Die Karte bleibt auch ohne Google-Konfiguration nutzbar', async t => {
  const h = await fixture(t, { placing: true, territory: { ...territory, boundary: null, facilities: [] }, stands: [stands[2]], activeId: 'private-c' }, false);
  assert.ok(!h.button('Satellit'));
  await h.place(); assert.equal(h.placed.length, 0);
  await h.render({ territory: { ...territory, boundary: null } });
  await h.place();
  assert.equal(h.placed.length, 1);
  assert.ok(Math.abs(h.placed[0].point[0] - territory.facilities[0].position[0]) < 1e-8);
  assert.equal(h.scripts().length, 0);
});

test('Ausserhalb liegende Punkte bleiben über die Liste erreichbar. Eine alte Geste setzt nach dem Zentrieren keinen Stand', async t => {
  const h = await fixture(t, { placing: true });
  await h.event('down');
  await h.event('move', 590);
  await h.event('up', 590);
  assert.ok(!h.pin(901));
  await h.render({ activeId: 'private-b' });
  assert.ok(h.pin(901));
  assert.ok(Math.abs(parseFloat(h.pin(901).style.left) - 170) < 1e-6);
  await h.event('down');
  await h.tap('Alle Stände zeigen');
  await h.event('up');
  assert.deepEqual(h.placed, []);
  assert.ok(h.pin(17));
  assert.ok(h.pin(901));
});

test('Satellit lädt nur nach Auswahl und zeigt Nummern ohne Namen, Notizen oder private IDs im SDK', async t => {
  const h = await fixture(t);
  assert.equal(h.scripts().length, 0);
  await h.tap('Satellit'); await h.finish();
  await h.tap('Satellit');
  const layer = h.sdk.layers.at(-1);
  assert.equal(layer.imports.at(-1).features.length, 3);
  const pin = layer.getFeatureById('p1'), first = layer.style(layer.getFeatureById('p0')), second = layer.style(pin);
  assert.ok(first.zIndex > second.zIndex);
  assert.match(decodeURIComponent(second.icon.url), />901<\/text>/);
  assert.doesNotMatch(JSON.stringify([layer.imports, first, second]), /Privater|private-|Hochsitz|Testwald|Jemand/);
  await h.call(() => layer.fire('click', { feature: pin }));
  assert.deepEqual(h.choices, ['private-b']);
  await h.render({ activeId: 'private-b', stands: stands.slice(1) });
  await h.call(() => layer.fire('click', { feature: pin }));
  assert.deepEqual(h.choices, ['private-b']);
  assert.match(decodeURIComponent(layer.style(layer.getFeatureById('p0')).icon.url), />901<\/text>/);
  assert.equal(h.sdk.maps.length, 1);
});

test('Google übergibt nur gültige Standpunkte im Setzmodus. Nach Wechsel und Unmount bleibt die Auswahl geschützt', async t => {
  const h = await fixture(t, { territory: { ...territory, boundary: null, facilities: [] }, stands: [stands[2]], activeId: 'private-c' });
  await h.tap('Satellit'); await h.finish();
  const map = h.sdk.maps.at(-1);
  const click = (lat = 47.9) => map.fire('click', { latLng: h.sdk.coordinate({ lng: 9.5, lat }) });
  await h.call(click);
  assert.equal(h.placed.length, 0);
  await h.render({ placing: true });
  const host = h.node.querySelector('[data-revier-google-map]');
  await h.call(propsOf(host).onPointerDownCapture, { pointerId: 1 });
  await h.call(propsOf(host).onPointerUpCapture, { pointerId: 1 });
  await h.call(() => click(85.01));
  await h.call(click);
  assert.deepEqual(h.placed, [{ id: 'private-c', point: [9.5, 47.9] }]);
  const old = map.handler('click');
  await h.tap('Skizze');
  await h.call(old, { latLng: h.sdk.coordinate({ lng: 8, lat: 49 }) });
  const oldProvider = propsOf(h.button('Satellit')).onClick;
  await h.unmount(); await h.call(oldProvider);
  assert.equal(h.placed.length, 1);
  assert.equal(h.sdk.maps.length, 1);
});

for (const type of ['touch', 'mouse']) test('Ein einzelner Vorschlag folgt ' + type + ' lokal und meldet erst beim Loslassen die neue Position', async t => {
  const h = await fixture(t, { placing: true, previewPoint: stands[0].point, children: React.createElement('button', null, 'Bestätigen') });
  assert.ok(!h.pin(17)); assert.ok(h.pin(901));
  const handle = h.preview(), before = pixel(h), other = h.pin(901).style.cssText;
  assert.equal(handle.textContent, '17');
  assert.match(handle.getAttribute('aria-description'), /Bestätigung/);
  assert.equal(handle.closest('.frame').nextElementSibling.textContent, 'Bestätigen');
  await drag(h, 'down', 4, 1, type);
  await drag(h, 'move', 28, 12, type);
  assert.equal(h.preview().dataset.pinDragging, 'true');
  assert.equal(h.placed.length, 0);
  await drag(h, 'up', 28, 12, type);
  assert.equal(h.placed.length, 1);
  assert.equal(h.placed[0].id, 'private-a');
  await h.render({ previewPoint: h.placed[0].point });
  near(pixel(h), [before[0] + 24, before[1] + 11]);
  assert.equal(h.pin(901).style.cssText, other);
  assert.deepEqual(stands[0].point, [8.005, 47.005]);
  await h.place(172, 140);
  assert.equal(h.placed.length, 2);
  await h.render({ previewPoint: h.placed[1].point });
  near(pixel(h), [172, 140]);
  await h.call(() => h.surface().dispatchEvent(new h.window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
  assert.equal(h.placed.length, 3);
  await h.render({ previewPoint: h.placed[2].point });
  near(pixel(h), [170, 150]);
});

test('Abbruch, weiterer Finger, Tasten, unzulässige Ziele und alte Drag-Handler ändern den Vorschlag nicht', async t => {
  let live = true;
  const h = await fixture(t, { placing: true, previewPoint: stands[0].point, isCurrent: () => live });
  const begin = async () => { await drag(h, 'down'); await drag(h, 'move', 13, 12); };
  await begin(); await drag(h, 'cancel'); await drag(h, 'up', 13, 12);
  await begin(); await h.call(() => h.window.dispatchEvent(new h.window.KeyboardEvent('keydown', { key: 'Escape' }))); await drag(h, 'up', 13, 12);
  await begin(); await h.event('down', 80, 80, 2); await h.event('up', 80, 80, 2); await drag(h, 'up', 13, 12);
  await begin(); await drag(h, 'up', 500, 0);
  await begin(); live = false; await drag(h, 'up', 13, 12); live = true;
  await begin(); await h.render({ previewPoint: [8.014, 47.001] }); await drag(h, 'up', 14, 15);
  await begin();
  const oldUp = propsOf(h.preview()).onPointerUp;
  await h.render({ placing: false, previewPoint: null });
  assert.ok(h.pin(17)); assert.ok(!h.preview());
  await h.call(oldUp, { pointerId: 1, clientX: 120, clientY: 140 });
  assert.deepEqual(h.placed, []); assert.deepEqual(h.choices, []);
});

test('Ein externer Vorschlag zentriert nur einmal. Manuelles Schieben bleibt erhalten, Abbruch holt den ursprünglichen Stand zurück', async t => {
  const h = await fixture(t, { placing: true, previewPoint: stands[0].point });
  await h.render({ previewPoint: [9, 47] });
  near(pixel(h), [170, 150]);
  await h.event('down'); await h.event('move', 230, 160); await h.event('up', 230, 160);
  near(pixel(h), [230, 160]);
  await h.render({ previewPoint: [9, 47] });
  near(pixel(h), [230, 160]);
  await h.render({ placing: false, previewPoint: null });
  assert.ok(h.pin(17));
  near([parseFloat(h.pin(17).style.left), parseFloat(h.pin(17).style.top)], [170, 150]);
  assert.deepEqual(h.placed, []);
});

test('Google: nur der lokale Vorschlag ist verschiebbar. Gedrehte Projektion, SDK-Tap und Kameragrenze bleiben korrekt', async t => {
  const h = await fixture(t, { placing: true, previewPoint: stands[0].point });
  await h.tap('Satellit'); await h.finish();
  const map = h.sdk.maps.at(-1), layer = h.sdk.layers.at(-1);
  const projected = h.loader('lib/revier-map-view.js');
  assert.deepEqual(layer.imports.at(-1).features.filter(f => f.geometry.type === 'Point').map(f => f.geometry.coordinates), [stands[1].point]);
  assert.equal(h.preview().textContent, '17');
  const view = { center: [map.center.lng, map.center.lat], zoom: map.zoom };
  const original = pixel(h);
  map.options.heading = 90;
  await h.call(() => map.fire('heading_changed'));
  const rotated = projected.rotateRevierMapPixel(original, h.box, 90);
  near(pixel(h), rotated);
  await drag(h, 'down'); await drag(h, 'move', 22, -12);
  assert.equal(h.placed.length, 0);
  await drag(h, 'up', 22, -12);
  assert.equal(h.placed.length, 1);
  near(h.placed[0].point, projected.revierMapViewportToPoint(view, h.box, [rotated[0] + 22, rotated[1] - 12], 90));
  await h.render({ previewPoint: h.placed[0].point });
  assert.deepEqual(map.centerChanges, []); assert.deepEqual(map.zoomChanges, []);
  await drag(h, 'down'); await drag(h, 'move', 22, -12);
  map.zoom += 1; await drag(h, 'up', 22, -12); map.zoom -= 1;
  assert.equal(h.placed.length, 1);
  const host = h.node.querySelector('[data-revier-google-map]');
  await h.call(propsOf(host).onPointerDownCapture, { pointerId: 1 });
  await h.call(propsOf(host).onPointerUpCapture, { pointerId: 1 });
  const bottom = projected.revierMapViewportToPoint(view, h.box, [174, 261], 90);
  await h.call(() => map.fire('click', { latLng: h.sdk.coordinate({ lng: bottom[0], lat: bottom[1] }) }));
  assert.equal(h.placed.length, 2);
  await h.render({ previewPoint: h.placed[1].point });
  near(pixel(h), [170, 150]);
  await h.render({ placing: false, previewPoint: null });
  assert.ok(!h.preview());
  assert.equal(layer.imports.at(-1).features.filter(f => f.geometry.type === 'Point').length, 2);
});

// Real StrictMode map canvas, measured frame and synthetic data. The shared
// fixture rejects live location, provider, storage and weather side effects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { revierPointToMapViewport, revierMapViewportToPoint, rotateRevierMapPixel, fitRevierMapPoints } =
  createLoader()('lib/revier-map-view.js');

const file = path.join(__dirname, 'test-revier-map-cleanup.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, territory } = new Function('require', '__dirname', source.slice(0, end) +
  '\nreturn {fixture, territory};')(createRequire(file), __dirname);

const frames = [
  { width: 390, height: 640, pins: .052, edge: .057 },
  { width: 320, height: 500, pins: .034, edge: .041 },
];
const pointArea = delta => territory({
  boundary: null,
  facilities: [{ id: 'seat', name: 'Hütte', type: 'huette', position: [9, 47 - delta] }],
  observations: delta ? [{ id: 'obs', species: 'Reh', count: 1, position: [9, 47 + delta], observedAt: '2026-12-22T10:00:00.000Z' }] : [],
});
const tools = h => h.container.querySelector('[data-revier-map]').dataset.fieldDock;
async function open(t, size, google, area, extra = {}) {
  const h = await fixture(t, { ...size, google, dock: true,
    initial: { territory: area, onDayView: () => assert.fail('Unexpected view change'), ...extra } });
  await h.click(google ? 'Google Maps · Satellit laden' : 'Nur Grenzen anzeigen');
  if (google) await h.act(() => h.google.onOrientationChange({ heading: 0, supported: true, known: true }));
  assert.equal(tools(h), 'true');
  assert.ok(h.container.querySelector('[data-revier-today]'));
  return h;
}
function pinPixels(h, size) {
  const records = [...h.props.territory.facilities, ...h.props.territory.observations];
  if (h.google) {
    assert.deepEqual(h.google.markers.map(m => m.position), records.map(r => r.position));
    return records.map(r => revierPointToMapViewport(h.google.view, size, r.position));
  }
  return records.map(r => {
    const pin = h.button((r.name || r.species) + ' anzeigen');
    return [parseFloat(pin.style.left) * size.width / 100, parseFloat(pin.style.top) * size.height / 100];
  });
}
function checkFrame(pixels, { width, height }, inset, bottom) {
  assert.ok(pixels.length);
  for (const [x, y] of pixels) {
    assert.ok(x >= inset - .01 && x <= width - inset + .01, 'horizontal edge: ' + x);
    assert.ok(y >= inset - .01, 'upper edge: ' + y);
    assert.ok(y <= height - bottom + .01, 'lower edge: ' + y + ' > ' + (height - bottom));
  }
}
async function show(h, action) {
  await h.click('Kartenwerkzeuge');
  assert.equal(tools(h), undefined);
  await h.click(action);
  assert.equal(tools(h), 'true');
}

for (const google of [true, false]) for (const size of frames) {
  const title = (google ? 'Google ' : 'SVG ') + size.width;
  test(title + ' clears the dock even for pins on the vertical centre line', async t => {
    const area = pointArea(size.pins), original = structuredClone(area);
    const points = [area.facilities[0].position, area.observations[0].position];
    const old = fitRevierMapPoints(points, size, 96);
    const [x, y] = revierPointToMapViewport(old, size, points[0]);
    assert.ok(Math.abs(x - size.width / 2) < .01 && y > size.height - (google ? 132 : 106));
    const h = await open(t, size, google, area);
    const bottom = google ? 210 : 184;
    checkFrame(pinPixels(h, size), size, 72, bottom);
    await h.click('Karte vergrössern');
    await show(h, 'Einträge anzeigen');
    checkFrame(pinPixels(h, size), size, 96, bottom);
    await h.click('Karte vergrössern');
    await h.click('Ganzes Revier anzeigen');
    checkFrame(pinPixels(h, size), size, 72, bottom);
    assert.deepEqual(h.props.territory, original);
    assert.equal(h.created.length + h.selections.length + h.boundaryActions.length, 0);
  });

  test(title + ' frames all polygon edges above controls, excluding the footer exactly once', async t => {
    const s = 47 - size.edge, n = 47 + size.edge;
    const ring = [[9, s], [9.004, s], [9.004, n], [9, n], [9, s]];
    const h = await open(t, size, google, territory({ facilities: [], boundary: { type: 'Polygon', coordinates: [ring] } }));
    function edges() {
      if (google) return ring.map(p => revierPointToMapViewport(h.google.view, size, p));
      return Array.from(h.boundary().matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g), m => [+m[1], +m[2]]);
    }
    const initial = edges();
    assert.equal(initial.length, ring.length);
    checkFrame(initial, size, 72, google ? 144 : 118);
    await h.resize(size.width, size.height, 120);
    assert.deepEqual(edges(), initial);
    await h.click('Karte vergrössern');
    await show(h, 'Alle Grenzen anzeigen');
    assert.deepEqual(edges(), initial);
    await h.click('Karte vergrössern');
    await h.click('Ganzes Revier anzeigen');
    assert.deepEqual(edges(), initial);
  });
}

test('One pin on a short map stays reachable without changing the single-point zoom', async t => {
  const size = { width: 320, height: 360 };
  const h = await open(t, size, true, pointArea(0));
  checkFrame(pinPixels(h, size), size, 72, 210);
  await show(h, 'Einträge anzeigen');
  checkFrame(pinPixels(h, size), size, 96, 210);
  assert.equal(h.google.view.zoom, 15);
});

for (const moving of [false, true]) test((moving ? 'Moving' : 'Adding') + ' a pin clears returning controls and preserves rotation', async t => {
  const size = frames[1], moves = [];
  const h = await open(t, size, true, pointArea(0), { onMoveEntry(...args) { moves.push(args); return true; } });
  await h.act(() => h.google.onOrientationChange({ heading: 90, supported: true, known: true }));
  if (moving) {
    await h.act(() => h.google.onMarker(h.google.markers[0].key));
    await h.click('Einrichtung Hütte verschieben');
  } else await h.click('Neuen Eintrag auf der Karte anlegen');
  assert.equal(tools(h), undefined);
  const before = h.google.view, tap = [46, size.height - 92];
  const position = revierMapViewportToPoint(before, size, tap, 90);
  await h.act(() => h.google.onPlace(position));
  assert.deepEqual(h.created, moving ? [] : [position]);
  assert.deepEqual(moves, moving ? [['facility', h.props.territory.facilities[0], position]] : []);
  assert.equal(tools(h), 'true');
  assert.equal(h.google.heading, 90);
  assert.equal(h.google.view.zoom, before.zoom);
  const pixel = rotateRevierMapPixel(revierPointToMapViewport(h.google.view, size, position), size, 90);
  checkFrame([pixel], size, 32, 210);
  assert.ok(Math.abs(pixel[0] - tap[0]) < .01);
});

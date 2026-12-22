// Real ReactDOM canvas, synthetic territory and measured viewport. The fixture
// rejects storage, GPS, provider requests and mutations outside its own doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { fitRevierMapPoints, revierPointToMapViewport, panRevierMapView } = createLoader()('lib/revier-map-view.js');

const file = path.join(__dirname, 'test-revier-map-cleanup.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest('), harness = {};
assert.ok(end > 0);
new Function('require', 'module', '__dirname', source.slice(0, end) + '\nmodule.exports = { fixture, territory, propsOf, OTHER };')(
  createRequire(file), harness, __dirname);
const { fixture, territory, propsOf, OTHER } = harness.exports;

const size = { width: 360, height: 640 };
const label = 'Einträge anzeigen';
const panel = h => h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
const action = h => panel(h)?.querySelector('button[aria-label="Einträge anzeigen"]');
const sample = () => territory({
  facilities: [{ id: 'f1', name: 'Hütte', type: 'huette', position: [8.0002, 47.001], note: 'Testnotiz' }],
  observations: [{ id: 'o1', species: 'Reh', count: 3, observedAt: '2026-11-29T07:00:00.000Z', position: [8.0038, 47.0049] }],
});
async function ready(t, google = true, initial = {}) {
  const h = await fixture(t, { ...size, google, initial: { territory: sample(), ...initial } });
  await h.click(google ? 'Google Maps · Satellit laden' : 'Nur Grenzen anzeigen');
  if (google) await h.act(() => h.google.onOrientationChange({ heading: 0, supported: true, known: true }));
  await h.click('Kartenwerkzeuge');
  assert.ok(panel(h));
  return h;
}
async function toggle(h, key) {
  const input = panel(h).querySelector('label[data-revier-layer="' + key + '"] input');
  const checked = input.checked;
  await h.act(() => input.click());
  assert.equal(input.checked, !checked);
}
async function show(h, records, dimensions = size) {
  const before = structuredClone(h.props.territory), url = h.window.location.href, requests = h.api.length;
  const session = h.google?.session, points = records.map(item => item.position);
  const centred = fitRevierMapPoints(points, dimensions, 96);
  assert.ok(centred);
  // In portrait the southwest sample would be under the wind rose. Keep
  // zoom 16 but shift the pair up. The replacement pair runs down the
  // centre, clear of the wind rose, just like the single pin and landscape.
  const expected = dimensions === size && records.length === 2 && points[0][0] === 8.0002
    ? panRevierMapView(centred, dimensions, 0, h.google ? -82 : -58) : centred;
  assert.ok(action(h), 'Active entry layers offer framing');
  assert.equal(action(h).disabled, false);
  await h.click(label);
  assert.equal(panel(h), null);
  assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapNorthUp, 'true');
  assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'), null);
  if (h.google) {
    assert.equal(h.google.session, session);
    assert.equal(h.google.heading, 0);
    assert.equal(h.google.view.zoom, expected.zoom);
    assert.ok(expected.center.every((v, i) => Math.abs(h.google.view.center[i] - v) < 1e-8));
    assert.deepEqual(h.google.markers.map(item => item.position), points);
  } else {
    assert.equal(h.images().length, 0);
    assert.equal(h.container.querySelectorAll('button.marker').length, records.length);
    for (const record of records) {
      const marker = h.button((record.name || record.species) + ' anzeigen');
      const [x, y] = revierPointToMapViewport(expected, dimensions, record.position);
      assert.ok(Math.abs(parseFloat(marker.style.left) * dimensions.width / 100 - x) < .01);
      assert.ok(Math.abs(parseFloat(marker.style.top) * dimensions.height / 100 - y) < .01);
    }
  }
  assert.equal(h.window.location.href, url);
  assert.deepEqual(h.props.territory, before);
  assert.equal(h.api.length, requests);
  assert.equal(h.created.length + h.boundaryActions.length + h.selections.length, 0);
}

for (const google of [true, false]) test((google ? 'Google' : 'SVG') + ' fits only enabled entry layers, north up and without opening an entry', async t => {
  const h = await ready(t, google);
  const { facilities, observations } = h.props.territory;
  const slider = panel(h).querySelector('input[aria-label="Kartendrehung"]');
  await h.act(() => propsOf(slider).onChange({ target: { value: '90' } }));
  assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapNorthUp, 'false');
  await show(h, [...facilities, ...observations]);
  await h.click('Kartenwerkzeuge');
  await toggle(h, 'facilities');
  await show(h, observations);
  await h.click('Kartenwerkzeuge');
  await toggle(h, 'observations');
  assert.equal(action(h).disabled, true, 'No visible entry layer');
  await h.act(() => propsOf(action(h)).onClick());
  assert.ok(panel(h));
  await toggle(h, 'facilities');
  await show(h, facilities);
});

test('Framing resolves an offscreen cluster from active records and retires the previous camera', async t => {
  const other = territory({ id: 'other', name: 'Neighbour', facilities: [{ id: 'other-f1', name: 'Test', type: 'huette', position: [9, 48] }] });
  const h = await ready(t, true, { territories: [other] });
  await h.click('Kartenwerkzeuge schliessen');
  const far = { center: [14, 51], zoom: 8 };
  await h.act(() => h.google.onViewChange(far));
  const stale = h.google.onViewChange;
  assert.deepEqual(h.google.markers.map(item => item.role), ['cluster']);
  const { facilities, observations } = h.props.territory;
  assert.ok(revierPointToMapViewport(h.google.view, size, facilities[0].position)[1] > size.height);
  await h.click('Kartenwerkzeuge');
  await show(h, [...facilities, ...observations]);
  const focused = h.google.view;
  await h.act(() => stale({ center: [12, 50], zoom: 6 }));
  assert.deepEqual(h.google.view, focused);
});

test('The short Google map leaves the southwest marker clear of the wind rose, including its forecast', async t => {
  const data = sample(), compact = { width: 360, height: 500 };
  const points = [[8, 47], [8.0015, 47.002]];
  [data.facilities[0].position, data.observations[0].position] = points;
  const h = await ready(t, true, { territory: data });
  await h.resize(compact.width, compact.height);
  const original = fitRevierMapPoints(points, compact, 96);
  const [x, y] = revierPointToMapViewport(original, compact, points[0]);
  assert.ok(x >= 64 && x <= 160 && y >= 345 && y <= 436);
  await h.click(label);
  assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapWindrose, 'true');
  assert.equal(h.google.view.zoom, 16);
  for (const point of points) {
    const [px, py] = revierPointToMapViewport(h.google.view, compact, point);
    assert.ok(px >= 96 && px <= 264 && py >= 96 && py <= 300);
  }
});

test('Framing entries temporarily clears the missing-boundary controls and returning to the territory restores them', async t => {
  const data = sample(), points = [[8, 47], [8, 47.0031]];
  [data.facilities[0].position, data.observations[0].position] = points;
  const h = await ready(t, true, { territory: { ...data, boundary: null, region: 'SG' } });
  const controls = () => h.container.querySelectorAll('.boundaryHint, .officialMapLink').length;
  await h.click('Kartenwerkzeuge schliessen');
  assert.equal(controls(), 2);
  await h.click('Kartenwerkzeuge');
  await h.click(label);
  const [, y] = revierPointToMapViewport(h.google.view, size, points[1]);
  assert.ok(y > 80 && y < 124);
  assert.equal(controls(), 0);
  assert.equal(h.google.markers.length, 2);
  await h.click('Ganzes Revier anzeigen');
  assert.equal(controls(), 2);
  assert.equal(h.boundaryActions.length, 0);
});

for (const preview of [false, true]) test(preview ? 'Region previews never offer private entry framing' : 'An empty territory offers no entry framing', async t => {
  const h = await ready(t, true, preview ? { selectionPreview: true } : { territory: territory({ facilities: [], observations: [] }) });
  assert.equal(action(h), null);
  assert.equal(h.google.markers.length, 0);
});

for (const change of ['filter', 'records', 'viewport', 'reopen', 'scope', 'account', 'unmount']) test('An old entry framing action is inert after ' + change, async t => {
  const h = await ready(t);
  const old = propsOf(action(h)).onClick;
  let dimensions = size;
  if (change === 'filter') await toggle(h, 'observations');
  if (change === 'records') {
    const next = sample();
    next.facilities[0].position = [8.0033, 47.011];
    await h.render({ territory: next });
  }
  if (change === 'viewport') {
    dimensions = { width: 690, height: 360 };
    await h.resize(dimensions.width, dimensions.height);
  }
  if (change === 'reopen') { await h.click('Kartenwerkzeuge schliessen'); await h.click('Kartenwerkzeuge'); }
  if (change === 'scope' || change === 'account') {
    await h.render(change === 'scope' ? { scopeKey: 'new-view' } : { accountKey: OTHER });
    await h.click('Google Maps · Satellit laden');
    await h.click('Kartenwerkzeuge');
  }
  if (change === 'unmount') await h.unmount();
  const current = panel(h), before = h.google.view, requests = h.api.length;
  await h.act(() => old());
  assert.equal(panel(h), current);
  assert.deepEqual(h.google.view, before);
  assert.equal(h.api.length, requests);
  assert.equal(h.created.length + h.boundaryActions.length + h.selections.length, 0);
  if (change === 'unmount') return assert.equal(h.container.childElementCount, 0);
  const { facilities, observations } = h.props.territory;
  await show(h, change === 'filter' ? facilities : [...facilities, ...observations], dimensions);
});

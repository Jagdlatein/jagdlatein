// Real ReactDOM SVG gestures and original geometry in an isolated DOM. SDK,
// imagery, customer accounts, GPS and persistence are never contacted.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const map = createLoader()('lib/revier-map-view.js');
const fixtureFile = path.join(__dirname, 'test-revier-map-pinch.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8');
const fixtureEnd = fixtureSource.indexOf('\ntest(');
assert.ok(fixtureEnd > 0);
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', fixtureSource.slice(0, fixtureEnd) + '\nmodule.exports={fixture,propsOf};')(createRequire(fixtureFile), fixtureModule, fixtureModule.exports, __dirname);
const { fixture, propsOf } = fixtureModule.exports;
const close = (a, b, tolerance = .04) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≈ ${b}`);
const plane = h => h.container.querySelector('[data-revier-north-plane]');
const angle = h => -Number(plane(h).getAttribute('transform').match(/^rotate\(([-\d.]+)/)[1]);
function displayed(h) {
  const match = plane(h).getAttribute('transform').match(/^rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)$/);
  assert.ok(match);
  const radians = Number(match[1]) * Math.PI / 180, cx = Number(match[2]), cy = Number(match[3]);
  return h.points().map(([x, y]) => [cx + (x - cx) * Math.cos(radians) - (y - cy) * Math.sin(radians), cy + (x - cx) * Math.sin(radians) + (y - cy) * Math.cos(radians)]);
}
async function twist(h, first, second) {
  await h.pair();
  await h.act(() => { h.dispatch('pointermove', 41, ...first); h.dispatch('pointermove', 93, ...second); });
}
async function release(h) { await h.pointer('pointerup', 41); await h.pointer('pointerup', 93); }
async function turn(h, value) {
  await h.click('Kartenwerkzeuge');
  const slider = h.container.querySelector('[aria-label="Kartendrehung"]');
  assert.ok(slider);
  await h.act(() => propsOf(slider).onChange({ target: { value: String(value) } }));
  await h.click('Kartenwerkzeuge schliessen');
}

for (const [degrees, first, second] of [[90, [150, 200], [150, 300]], [180, [200, 250], [100, 250]], [270, [150, 300], [150, 200]]]) {
  test(`SVG finger twist moves every original vertex ${degrees} degrees without double rotation`, async t => {
    const h = await fixture(t), original = structuredClone(h.props.territory), before = displayed(h);
    await twist(h, first, second);
    close(angle(h), (360 - degrees) % 360, 1e-8);
    const radians = degrees * Math.PI / 180, actual = displayed(h);
    before.forEach(([x, y], index) => { close(actual[index][0], 150 + (x - 150) * Math.cos(radians) - (y - 250) * Math.sin(radians)); close(actual[index][1], 250 + (x - 150) * Math.sin(radians) + (y - 250) * Math.cos(radians)); });
    await release(h);
    assert.equal(h.created.length, 0);
    assert.deepEqual(h.props.territory, original);
  });
}

test('SVG simultaneous scale, twist and translation preserve the original finger midpoint anchor', async t => {
  const h = await fixture(t), before = displayed(h);
  await twist(h, [210, 180], [210, 380]);
  close(angle(h), 270, 1e-8);
  displayed(h).forEach(([x, y], index) => { close(x, 210 - (before[index][1] - 250) * 2); close(y, 280 + (before[index][0] - 150) * 2); });
  assert.equal(h.created.length, 0);
});

test('A full continuous finger revolution returns every displayed vertex to its original position', async t => {
  const h = await fixture(t), before = displayed(h); await h.pair();
  for (const [first, second] of [[[150, 200], [150, 300]], [[200, 250], [100, 250]], [[150, 300], [150, 200]], [[100, 250], [200, 250]]])
    await h.act(() => { h.dispatch('pointermove', 41, ...first); h.dispatch('pointermove', 93, ...second); });
  close(angle(h), 0, 1e-8);
  displayed(h).forEach(([x, y], index) => { close(x, before[index][0]); close(y, before[index][1]); });
  await release(h); assert.equal(h.created.length, 0);
});

test('Pinching an already rotated non-cardinal view retains its screen midpoint anchor and orientation', async t => {
  const h = await fixture(t); await turn(h, 123); const before = displayed(h); await h.pair();
  await h.pointer('pointermove', 93, 225, 250);
  close(angle(h), 123, 1e-8);
  displayed(h).forEach(([x, y], index) => { close(x, 162.5 + (before[index][0] - 150) * 1.25); close(y, 250 + (before[index][1] - 250) * 1.25); });
});

test('A fresh one-finger drag follows screen right after a 90-degree camera rotation', async t => {
  const h = await fixture(t); await turn(h, 90); const before = displayed(h);
  await h.pointer('pointerdown', 41, 170, 290); await h.pointer('pointermove', 41, 230, 315); await h.pointer('pointerup', 41, 230, 315);
  displayed(h).forEach(([x, y], index) => { close(x - before[index][0], 60); close(y - before[index][1], 25); });
  close(angle(h), 90, 1e-8);
});

test('A rotated SVG tap converts a visible corner to the exact world point once', async t => {
  const h = await fixture(t), before = structuredClone(h.props.territory);
  await turn(h, 90); await h.click('Neuen Eintrag auf der Karte anlegen');
  await h.pointer('pointerdown', 41, 20, 20); await h.pointer('pointerup', 41, 20, 20);
  assert.equal(h.created.length, 1);
  const view = map.fitRevierMapView(h.props.territory.boundary, { width: 390, height: 640 }, 72);
  const world = map.lonLatToRevierWorld(view.center, view.zoom), result = map.lonLatToRevierWorld(h.created[0], view.zoom);
  // Inverse of a -90-degree map turn: screen offset(-175,-300)
  // becomes north-frame offset(+300,-175), outside the old frame width.
  close(result[0] - world[0], 300, 1e-5); close(result[1] - world[1], -175, 1e-5);
  assert.deepEqual(h.props.territory, before);
});

test('Rotating while placing never creates an entry, but a subsequent intentional tap works', async t => {
  const h = await fixture(t); await h.click('Neuen Eintrag auf der Karte anlegen');
  await twist(h, [150, 200], [150, 300]); await release(h); assert.equal(h.created.length, 0);
  await h.pointer('pointerdown', 41, 190, 300); await h.pointer('pointerup', 41, 190, 300); assert.equal(h.created.length, 1);
});

test('HTML entry position follows the rotated camera while its icon remains upright', async t => {
  const boundary = { type: 'Polygon', coordinates: [[[8, 47], [8.01, 47], [8.01, 47.01], [8, 47.01], [8, 47]]] };
  const facility = { id: 'seat', name: 'Synthetischer Sitz', type: 'hochsitz', position: [8.006, 47.006] };
  const h = await fixture(t, { territory: { id: 'synthetic', name: 'Synthetic forest', country: 'CH', region: 'ZH', boundary, facilities: [facility], observations: [] } });
  const marker = () => h.container.querySelector('[aria-label="Synthetischer Sitz anzeigen"]');
  const before = [parseFloat(marker().style.left) * 3.9, parseFloat(marker().style.top) * 6.4];
  await turn(h, 90);
  const after = [parseFloat(marker().style.left) * 3.9, parseFloat(marker().style.top) * 6.4];
  close(after[0], 195 + before[1] - 320); close(after[1], 320 - before[0] + 195);
  assert.equal(marker().style.transform, ''); assert.equal(marker().closest('[data-revier-north-plane]'), null);
});

for (const change of ['provider', 'viewport', 'account', 'route', 'disabled', 'panel', 'unmount']) {
  test(`Retained SVG movement is inert after ${change} replacement`, async t => {
    const h = await fixture(t); await h.pair(); const old = propsOf(h.surface()), surface = h.surface();
    if (change === 'provider') await h.click('Kartenhintergrund laden');
    else if (change === 'viewport') await h.resize(780, 470);
    else if (change === 'account') await h.render({ accountKey: '22222222-2222-4222-8222-222222222222' });
    else if (change === 'route') h.window.history.pushState(null, '', '/mein-revier?ansicht=plan');
    else if (change === 'disabled') await h.render({ disabled: true });
    else if (change === 'panel') await h.render({ externalPanelOpen: true });
    else await h.unmount();
    const before = h.container.innerHTML;
    await h.act(() => { old.onPointerMove({ pointerId: 93, pointerType: 'touch', clientX: 150, clientY: 350, currentTarget: surface }); old.onPointerUp({ pointerId: 41, pointerType: 'touch', clientX: 100, clientY: 250, currentTarget: surface }); });
    assert.equal(h.container.innerHTML, before); assert.equal(h.created.length, 0);
  });
}

test('A retired SVG cancel cannot cancel a new gesture after provider replacement', async t => {
  const h = await fixture(t); await h.pair(); const cancel = propsOf(h.surface()).onPointerCancel;
  await h.click('Kartenhintergrund laden'); await h.pair();
  await h.act(() => cancel({ pointerId: 41 }));
  const before = displayed(h); await h.pointer('pointermove', 93, 240, 250);
  assert.notDeepEqual(displayed(h), before);
});

test('Rotated image coverage includes every inverse-rotated viewport corner and retains original 32-tile budget', () => {
  const view = { center: [8, 47], zoom: 12.25 }, dimensions = { width: 390, height: 640 };
  assert.deepEqual(map.getVisibleRevierTiles(view, dimensions), map.getVisibleRevierTiles(view, dimensions, 0));
  for (const heading of [0, 15, 45, 90, 135, 180, 225, 270, 315, 359]) {
    const tiles = map.getVisibleRevierTiles(view, dimensions, heading); assert.ok(tiles && tiles.length <= 32);
    const radians = heading * Math.PI / 180;
    for (const [x, y] of [[.001, .001], [389.999, .001], [389.999, 639.999], [.001, 639.999], [195, 320]]) {
      const north = [195 + (x - 195) * Math.cos(radians) - (y - 320) * Math.sin(radians), 320 + (x - 195) * Math.sin(radians) + (y - 320) * Math.cos(radians)];
      assert.ok(tiles.some(tile => north[0] >= tile.left - 1e-6 && north[0] <= tile.left + tile.size + 1e-6 && north[1] >= tile.top - 1e-6 && north[1] <= tile.top + tile.size + 1e-6), `heading ${heading}, corner ${x},${y}`);
    }
  }
  assert.equal(map.getVisibleRevierTiles({ center: [8, 47], zoom: 12 }, { width: 1280, height: 1280 }, 45), null);
  for (const bad of [null, '45', NaN, Infinity]) assert.equal(map.getVisibleRevierTiles(view, dimensions, bad), null);
});

test('Loaded imagery and original paths share one rotation plane, while attribution stays outside it', async t => {
  const h = await fixture(t), original = structuredClone(h.props.territory); await h.click('Kartenhintergrund laden'); await turn(h, 45);
  const images = [...h.container.querySelectorAll('svg image')]; assert.ok(images.length > 0 && images.length <= 32);
  for (const image of images) assert.equal(image.closest('[data-revier-north-plane]'), plane(h));
  assert.equal(h.container.querySelector('path.boundary').closest('[data-revier-north-plane]'), plane(h));
  const credit = h.container.querySelector('[aria-label="Kartenherkunft und Hinweise"]') || h.container.querySelector('.attribution');
  assert.ok(credit); assert.equal(credit.closest('[data-revier-north-plane]'), null); assert.deepEqual(h.props.territory, original);
});

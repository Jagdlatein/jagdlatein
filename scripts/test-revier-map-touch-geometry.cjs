// Pure coordinate checks only: no provider, device, GPS, account or map calls.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { createRevierTouchBaseline: baseline, projectRevierTouchCamera: project } = createLoader()('lib/revier-map-touch-gesture.js');
const dimensions = { width: 400, height: 800 }, view = { center: [8, 47], zoom: 12 };
const horizontal = [[150, 400], [250, 400]];
const close = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);
const closePoint = (actual, expected, tolerance) => actual.forEach((value, index) => close(value, expected[index], tolerance));

// Independent XYZ and camera equations: deliberately do not import the
// production projection/rotation helpers to assert the geographic anchor.
const world = (point, zoom) => {
  const size = 256 * 2 ** zoom, sin = Math.sin(point[1] * Math.PI / 180);
  return [(point[0] + 180) / 360 * size, (.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size];
};
const midpoint = points => [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2];
const anchorAt = (camera, point, viewport = dimensions) => {
  const center = world(camera.view.center, camera.view.zoom), angle = camera.heading * Math.PI / 180;
  const dx = point[0] - viewport.width / 2, dy = point[1] - viewport.height / 2;
  return [(center[0] + dx * Math.cos(angle) - dy * Math.sin(angle)) / 2 ** camera.view.zoom,
    (center[1] + dx * Math.sin(angle) + dy * Math.cos(angle)) / 2 ** camera.view.zoom];
};
const pairAt = (middle, distance, degrees) => {
  const angle = degrees * Math.PI / 180, dx = Math.cos(angle) * distance / 2, dy = Math.sin(angle) * distance / 2;
  return [[middle[0] - dx, middle[1] - dy], [middle[0] + dx, middle[1] + dy]];
};

test('baseline is a deeply frozen independent copy without coordinate or dimension rounding', () => {
  const inputView = { center: [8.123456789123, 47.987654321123], zoom: 12.125 }, inputSize = { width: 390.125, height: 719.875 };
  const inputPoints = [[10.125, 20.875], [200.333333333, 400.111111111]], before = structuredClone({ inputView, inputSize, inputPoints });
  const result = baseline(inputView, -30, inputSize, inputPoints);
  assert.deepEqual(result.view, before.inputView); assert.deepEqual(result.dimensions, before.inputSize); assert.deepEqual(result.points, before.inputPoints); assert.equal(result.heading, 330);
  for (const item of [result, result.view, result.view.center, result.dimensions, result.points, ...result.points]) assert.ok(Object.isFrozen(item));
  inputView.center[0] = 9; inputSize.width = 500; inputPoints[0][0] = 30;
  assert.deepEqual(result.view, before.inputView); assert.deepEqual(result.dimensions, before.inputSize); assert.deepEqual(result.points, before.inputPoints);
});

test('unchanged contacts preserve a non-rounded camera and valid fractional zoom', () => {
  const start = baseline(view, 73.123456789, dimensions, horizontal), result = project(start, horizontal);
  closePoint(result.view.center, view.center, 1e-10); close(result.view.zoom, view.zoom); close(result.heading, start.heading);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.view) && Object.isFrozen(result.view.center));
});

test('clockwise finger quarter/half turns produce the matching opposite compass heading', () => {
  const start = baseline({ center: [0, 0], zoom: 10 }, 0, dimensions, horizontal);
  for (const [angle, expected] of [[90, 270], [-90, 90], [180, 180], [-180, 180], [0, 0]]) {
    const result = project(start, pairAt([200, 400], 100, angle));
    close(result.heading, expected); closePoint(result.view.center, [0, 0], 1e-10); close(result.view.zoom, 10);
  }
});

test('cardinal baseline headings translate fingers in the correct independent world axes', () => {
  const centered = { center: [0, 0], zoom: 3 }, moved = horizontal.map(([x, y]) => [x + 32, y]);
  for (const [heading, expectedWorld] of [[0, [992, 1024]], [90, [1024, 992]], [180, [1056, 1024]], [270, [1024, 1056]]]) {
    const result = project(baseline(centered, heading, dimensions, horizontal), moved);
    closePoint(world(result.view.center, 3), expectedWorld); close(result.heading, heading);
  }
});

test('pinch-in and pinch-out change fractional zoom by the distance ratio and preserve centred location', () => {
  const start = baseline(view, 115, dimensions, horizontal);
  for (const [distance, expected] of [[200, 13], [50, 11], [100 * Math.sqrt(2), 12.5], [100 / Math.sqrt(2), 11.5]]) {
    const result = project(start, pairAt([200, 400], distance, 0));
    close(result.view.zoom, expected); closePoint(result.view.center, view.center, 1e-10); close(result.heading, 115);
  }
});

test('off-centre geographic anchor follows combined pinch, translation and twist at multiple headings', () => {
  const initialPoints = pairAt([70, 190], 115, -35), finalPoints = pairAt([311, 570], 198, 52);
  for (const heading of [0, 37, 90, 180, 270, 359.5]) {
    const start = baseline(view, heading, dimensions, initialPoints), result = project(start, finalPoints);
    closePoint(anchorAt(start, midpoint(initialPoints)), anchorAt(result, midpoint(finalPoints)), 1e-9);
    close(result.view.zoom, 12 + Math.log2(198 / 115)); close(result.heading, (heading - 87 + 360) % 360);
  }
});

test('signed angle wrap through the atan2 seam never becomes the opposite rotation', () => {
  for (const [initialAngle, finalAngle, initialHeading, expected] of [[179, -179, 5, 3], [-179, 179, 355, 357], [170, -170, 10, 350], [-170, 170, 350, 10]]) {
    const result = project(baseline(view, initialHeading, dimensions, pairAt([200, 400], 100, initialAngle)), pairAt([200, 400], 100, finalAngle));
    close(result.heading, expected);
  }
});

test('heading normalization wraps multiple full turns without rounding the fractional remainder', () => {
  for (const [heading, expected] of [[720.125, .125], [-720.125, 359.875], [360, 0], [-360, 0]]) {
    const start = baseline(view, heading, dimensions, horizontal); close(start.heading, expected);
    close(project(start, horizontal).heading, expected);
  }
});

test('raster mode retains baseline heading while accepting two-finger pan and pinch', () => {
  const initialPoints = pairAt([70, 210], 100, 0), finalPoints = pairAt([300, 530], 200, 90), start = baseline(view, 63, dimensions, initialPoints);
  const result = project(start, finalPoints, false);
  assert.equal(result.heading, 63); close(result.view.zoom, 13);
  closePoint(anchorAt(start, midpoint(initialPoints)), anchorAt(result, midpoint(finalPoints)), 1e-9);
  assert.notDeepEqual(result.view.center, start.view.center);
});

test('zoom clamps at existing 3/18 limits using the actual clamped scale for the anchor', () => {
  const initialPoints = pairAt([95, 280], 100, 20);
  for (const [zoom, distance, expected] of [[17.5, 1000, 18], [3.5, 3, 3]]) {
    const start = baseline({ center: [8, 47], zoom }, 30, dimensions, initialPoints), finalPoints = pairAt([300, 500], distance, -10);
    const result = project(start, finalPoints); assert.equal(result.view.zoom, expected);
    closePoint(anchorAt(start, midpoint(initialPoints)), anchorAt(result, midpoint(finalPoints)), 1e-9);
  }
});

test('extreme translations clamp centre to legal Mercator world edges without viewport shrinking', () => {
  const huge = { width: 8192, height: 8192 }, start = baseline({ center: [0, 0], zoom: 3 }, 0, huge, [[4046, 4096], [4146, 4096]]);
  assert.ok(start); assert.deepEqual(start.dimensions, huge);
  for (const [amount, expected] of [[1e10, [-180, 85.0511287798066]], [-1e10, [180, -85.0511287798066]]]) {
    const result = project(start, start.points.map(([x, y]) => [x + amount, y + amount]));
    closePoint(result.view.center, expected, 1e-10); assert.equal(result.view.zoom, 3);
  }
});

test('successive independent baselines support a complete turn and return to the initial view', () => {
  let state = { view: { center: [8.123456789, 47.123456789], zoom: 12.75 }, heading: 15 };
  const original = structuredClone(state), points = pairAt([110, 250], 120, 0);
  for (let step = 0; step < 8; step++) {
    const start = baseline(state.view, state.heading, dimensions, points);
    state = project(start, pairAt([110, 250], 120, 45));
  }
  close(state.heading, original.heading); close(state.view.zoom, original.view.zoom);
  closePoint(state.view.center, original.view.center, 1e-9);
});

test('gesture calculations never mutate contacts, baseline or inputs even across repeated movement', () => {
  const inputView = structuredClone(view), inputSize = { ...dimensions }, first = structuredClone(horizontal), last = pairAt([310, 550], 170, 80);
  const inputBefore = structuredClone({ inputView, inputSize, first, last }), start = baseline(inputView, 60, inputSize, first), before = structuredClone(start);
  const expected = project(start, last);
  for (let count = 0; count < 20; count++) assert.deepEqual(project(start, last), expected);
  assert.deepEqual(start, before); assert.deepEqual({ inputView, inputSize, first, last }, inputBefore);
});

test('invalid view, non-Mercator centres, dimensions and headings fail closed', () => {
  const sparse = new Array(2); sparse[0] = 8;
  for (const invalid of [null, [], {}, { center: [8, 47] }, { ...view, center: sparse }, { ...view, center: [8, 47, 10] }, { ...view, center: [181, 47] }, { ...view, center: [8, 86] }, { ...view, center: [8, NaN] }, { ...view, zoom: 2.99 }, { ...view, zoom: 18.01 }, { ...view, zoom: '12' }, { ...view, zoom: Infinity }]) assert.equal(baseline(invalid, 0, dimensions, horizontal), null);
  for (const invalid of [null, [], {}, { width: 0, height: 1 }, { width: 8192.01, height: 1 }, { width: 1, height: 8192.01 }, { width: -1, height: 1 }, { width: NaN, height: 1 }, { width: 1, height: Infinity }, { width: '400', height: 800 }]) assert.equal(baseline(view, 0, invalid, horizontal), null);
  for (const invalid of [NaN, Infinity, -Infinity, '0', null, undefined]) assert.equal(baseline(view, invalid, dimensions, horizontal), null);
});

test('sparse contacts, invalid numbers, collapsed or overflowing distances are rejected at both entry points', () => {
  const sparsePoints = new Array(2); sparsePoints[0] = [1, 2];
  const sparsePair = new Array(2); sparsePair[0] = 1;
  const invalidPoints = [null, [], {}, [[1, 2]], [[1, 2], [3, 4], [5, 6]], sparsePoints, [sparsePair, [3, 4]], [[1, 2], [3]], [[1, 2], [3, 4, 5]], [[0, 0], [0, 0]], [[0, 0], [1.999, 0]], [[0, 0], [NaN, 4]], [[0, 0], ['4', 0]], [[0, 0], [Infinity, 0]], [[-Number.MAX_VALUE, 0], [Number.MAX_VALUE, 0]]];
  const start = baseline(view, 0, dimensions, horizontal);
  for (const invalid of invalidPoints) { assert.equal(baseline(view, 0, dimensions, invalid), null); assert.equal(project(start, invalid), null); }
  for (const invalid of [null, [], {}, { ...start, heading: NaN }, { ...start, dimensions: { width: 0, height: 1 } }, { ...start, points: sparsePoints }]) assert.equal(project(invalid, horizontal), null);
  for (const invalid of [null, 'true', 1, {}]) assert.equal(project(start, horizontal, invalid), null);
});

test('finite contacts outside the viewport remain valid for continued pointer capture', () => {
  assert.ok(baseline(view, 0, dimensions, [[0, 0], [2, 0]]), 'The existing exact two-pixel minimum remains valid.');
  const points = [[-100, 900], [100, 900]], start = baseline(view, 0, dimensions, points);
  assert.ok(start); assert.ok(project(start, [[-110, 850], [110, 850]]));
  assert.ok(baseline(view, 0, { width: .25, height: .5 }, horizontal));
});

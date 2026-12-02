const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const geometry = load('lib/revier-geometry.js');
const core = load('lib/revier-core.js');
const weather = load('lib/revier-weather.js');
const square = (x = 0, y = 0, size = 4) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
const polygon = rings => ({ type: 'Polygon', coordinates: rings });
const repeat = ring => ring.flatMap(point => [[...point], [...point], [...point]]);
const positions = value => (value.type === 'Polygon' ? [value.coordinates] : value.coordinates).reduce((n, part) => n + part.reduce((k, ring) => k + ring.length, 0), 0);
const close = (actual, expected) => actual.forEach((n, i) => assert.ok(Math.abs(n - expected[i]) < 1e-12, `${actual} differs from ${expected}`));
const preserved = input => {
  const before = structuredClone(input), result = geometry.validateRevierGeometry(input);
  assert.deepEqual(result, before);
  assert.deepEqual(input, before);
  assert.notEqual(result.coordinates, input.coordinates);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.coordinates));
  assert.equal(geometry.revierGeometryInfo(result).positions, positions(input));
  return result;
};

for (const [name, ring] of [
  ['duplicate start', [[0, 0], ...square()]],
  ['duplicate interior corner', [[0, 0], [4, 0], [4, 0], [4, 4], [0, 4], [0, 0]]],
  ['duplicate closure', [...square(), [0, 0], [0, 0]]],
  ['duplicate both sides of every corner', repeat(square())],
]) test(`Independent zero-edge integration: ${name} retains exact storage and cyclic adjacency`, () => {
  const shape = preserved(polygon([ring]));
  close(geometry.getRevierGeometryCentroid(shape), [2, 2]);
  assert.deepEqual(geometry.revierGeometryInfo(shape).bounds, { west: 0, south: 0, east: 4, north: 4 });
  assert.ok(shape.coordinates[0].every(Object.isFrozen));
});

test('Independent zero-edge integration: original holes, winding, heights and separate parts retain their centroid', () => {
  const input = { type: 'MultiPolygon', coordinates: [
    [repeat(square(0, 0, 10)), repeat(square(2, 2, 2)).reverse()],
    [repeat(square(12, 0, 2)).reverse()],
  ].map(part => part.map(ring => ring.map(point => [...point, 450]))) };
  const shape = preserved(input);
  // Outer100 minus hole4 plus separate part4 = total100.
  close(geometry.getRevierGeometryCentroid(shape), [5.4, 4.92]);
  assert.deepEqual(geometry.revierGeometryInfo(shape).polygons, input.coordinates);
});

test('Independent zero-edge integration: a separate island remains valid inside an excluded hole', () => {
  const input = { type: 'MultiPolygon', coordinates: [
    [repeat(square(0, 0, 10)), repeat(square(2, 2, 4))],
    [repeat(square(3, 3, 1))],
  ] };
  assert.deepEqual(preserved(input), input);
});

test('Independent zero-edge integration: real collinear forward edges remain distinct and retained', () => {
  const input = polygon([repeat([[0, 0], [2, 0], [4, 0], [4, 4], [0, 4], [0, 0]])]);
  assert.deepEqual(preserved(input), input);
});

test('Independent zero-edge integration: nonadjacent repeated vertices still reject a self-touch', () => {
  for (const ring of [
    [[0, 0], [4, 0], [4, 4], [2, 2], [0, 4], [2, 2], [0, 0]],
    [[0, 0], [4, 0], [4, 4], [0, 0], [-2, 4], [0, 0]],
  ]) assert.throws(() => geometry.validateRevierGeometry(polygon([repeat(ring)])), /wiederholte|berührende/);
});

test('Independent zero-edge integration: nonzero self-crossing and adjacent overlap still reject', () => {
  const crossed = repeat([[0, 0], [4, 4], [0, 4], [3, 0], [0, 0]]);
  const overlap = repeat([[0, 0], [4, 0], [2, 0], [4, 4], [0, 4], [0, 0]]);
  assert.throws(() => geometry.validateRevierGeometry(polygon([crossed])), /überschneidet|berührt/);
  assert.throws(() => geometry.validateRevierGeometry(polygon([overlap])), /überlappende/);
});

test('Independent zero-edge integration: touching, nested and overlapping holes remain rejected', () => {
  for (const rings of [
    [square(0, 0, 10), square(0, 2, 2)],
    [square(0, 0, 10), square(9, 2, 2)],
    [square(0, 0, 10), square(2, 2, 4), square(3, 3, 1)],
    [square(0, 0, 10), square(2, 2, 3), square(4, 4, 2)],
    [square(0, 0, 10), square(2, 2, 2), square(4, 2, 2)],
  ]) assert.throws(() => geometry.validateRevierGeometry(polygon(rings.map(repeat))));
});

test('Independent zero-edge integration: touching or overlapping MultiPolygon boundaries remain rejected', () => {
  for (const parts of [
    [square(0, 0, 2), square(2, 0, 2)],
    [square(0, 0, 2), square(2, 2, 2)],
    [square(0, 0, 4), square(1, 1, 1)],
    [square(0, 0, 4), square(3, 3, 2)],
  ]) assert.throws(() => geometry.validateRevierGeometry({ type: 'MultiPolygon', coordinates: parts.map(r => [repeat(r)]) }), /Teilflächen|Ringe/);
});

test('Independent zero-edge integration: a height mismatch at repeated XY or ring closure never becomes a zero edge', () => {
  const base = square().map(point => [...point, 100]);
  const adjacentMismatch = structuredClone(base); adjacentMismatch.splice(1, 0, [0, 0, 101]);
  const closureMismatch = structuredClone(base); closureMismatch[closureMismatch.length - 1][2] = 101;
  const extraClosingMismatch = structuredClone(base); extraClosingMismatch.splice(extraClosingMismatch.length - 1, 0, [0, 0, 101]);
  for (const ring of [adjacentMismatch, closureMismatch, extraClosingMismatch]) {
    assert.throws(() => geometry.validateRevierGeometry(polygon([ring])), /wiederholte|berührende|geschlossen/);
  }
});

test('Independent zero-edge integration: mixed dimensions and invalid duplicate coordinates are checked before topology', () => {
  const mixed = square(); mixed.splice(1, 0, [0, 0, 450]);
  assert.throws(() => geometry.validateRevierGeometry(polygon([mixed])), /Dimension/);
  for (const point of [[Infinity, 0], [0, NaN], [181, 0], [0, -91]]) {
    assert.throws(() => geometry.validateRevierGeometry(polygon([[point, [...point], ...square()]])), /Koordinaten/);
  }
});

test('Independent zero-edge integration: zero-only and two-corner rings remain invalid', () => {
  for (const ring of [Array.from({ length: 20 }, () => [0, 0]), repeat([[0, 0], [4, 0], [0, 0]])]) {
    assert.throws(() => geometry.validateRevierGeometry(polygon([ring])), /mindestens|leer|wiederholte|überlappende/);
  }
});

test('Independent zero-edge integration: tiny nonzero backtracking edges are not approximately deduplicated', () => {
  const input = polygon([[[0, 0], [1e-14, 0], [0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]]);
  assert.throws(() => geometry.validateRevierGeometry(input), /wiederholte|überlappende|berührende/);
});

test('Independent zero-edge integration: all original positions count towards the unchanged 8192 hard limit', () => {
  const atLimit = polygon([[...Array.from({ length: 8188 }, () => [0, 0]), ...square().slice(1)]]);
  assert.equal(atLimit.coordinates[0].length, 8192);
  assert.equal(preserved(atLimit).coordinates[0].length, 8192);
  const overLimit = structuredClone(atLimit); overLimit.coordinates[0].splice(0, 0, [0, 0]);
  assert.throws(() => geometry.validateRevierGeometry(overLimit), /8192/);
  assert.throws(() => geometry.validateRevierGeometry(atLimit, geometry.createRevierGeometryBudget(8191)), /Rechenleistung/);
});

test('Independent zero-edge integration: frozen quotas and invalid shared tokens stay unchanged', () => {
  assert.deepEqual(geometry.REVIER_GEOMETRY_LIMITS, { positions: 8192, rings: 64, polygons: 32, operations: 2000000, settingsOperations: 4000000, maxSharedOperations: 12000000, exactOrientations: 16384 });
  assert.ok(Object.isFrozen(geometry.REVIER_GEOMETRY_LIMITS));
  assert.throws(() => geometry.createRevierGeometryBudget(12000001), /Prüfgrenze/);
  assert.throws(() => geometry.validateRevierGeometry(polygon([repeat(square())]), { remaining: Infinity }), /Prüfgrenze/);
  const shared = geometry.createRevierGeometryBudget(30);
  assert.throws(() => geometry.validateRevierGeometry(polygon([repeat(square())]), shared), /Rechenleistung/);
  assert.throws(() => geometry.validateRevierGeometry(polygon([square()]), shared), /Rechenleistung/);
});

test('Independent zero-edge integration: per-ring and per-part hard limits include duplicated original storage', () => {
  const manyRings = [square(0, 0, 100), ...Array.from({ length: 64 }, (_, i) => square(i, 1, 0.1))].map(repeat);
  assert.throws(() => geometry.validateRevierGeometry(polygon(manyRings)), /64/);
  const manyParts = Array.from({ length: 33 }, (_, i) => [repeat(square(i * 2, 0, 1))]);
  assert.throws(() => geometry.validateRevierGeometry({ type: 'MultiPolygon', coordinates: manyParts }), /32/);
});

test('Independent zero-edge integration: JSON, KML, preview and weather retain all original repeated positions', () => {
  const input = polygon([repeat(square(8, 47, 4)), repeat(square(10, 48, 1))]);
  const imported = core.importRevierBoundary(JSON.stringify(input), 'json');
  assert.deepEqual(imported, input);
  const area = { id: 'zero-edge-review', name: 'Testfläche', country: 'DE', region: 'BY', boundary: imported, facilities: [], observations: [] };
  const kml = core.exportRevierKml(area);
  assert.deepEqual(core.importRevierKml(kml).boundary, input);
  assert.equal(core.boundaryPreview(imported).fillRule, 'evenodd');
  assert.deepEqual(weather.getRevierWeatherPoint(area), { lon: 9.97, lat: 49.03 });
});

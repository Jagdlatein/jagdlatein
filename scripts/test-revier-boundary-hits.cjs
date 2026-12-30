// Synthetic DACH coordinates only. No service, device or account access.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { boundaryHits } = load('lib/revier-boundary-hits.js');
const { createRevierMapProjector, rotateRevierMapPixel, revierMapViewportToPoint } = load('lib/revier-map-view.js');
const { getRevierBounds } = load('lib/revier-core.js');
const box = (x, y, d = 1) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
const polygon = (...coordinates) => ({ boundary: { type: 'Polygon', coordinates } });
function fixed(value) {
  if (value && typeof value === 'object') Object.values(value).forEach(fixed);
  return Object.freeze(value);
}
function expect(lines, point, ...wanted) {
  const found = boundaryHits(lines, point);
  assert.equal(found.length, wanted.length);
  wanted.forEach((item, i) => assert.equal(found[i], item));
}

test('Overlays keep identity and order across identical IDs, private copies and reference areas', () => {
  const a = { id: '7', key: 'first', ...polygon(box(8, 47)) };
  const b = { id: '7', key: 'second', own: true, ...polygon(box(8.2, 47.2).reverse()) };
  const c = { kind: 'reference-area', ...polygon(box(8, 47)) };
  const lines = fixed([a, b, c]), point = fixed([8.5, 47.5]);
  expect(lines, point, a, b, c);
  expect([c, b, a], point, c, b, a);
  expect([b], point, b);
  expect(lines, [8.1, 47.5], a, c);
  expect(lines, [7.9, 47.5]);
});

test('All neighbours count along a shared side, horizontal edge and corner, with only rounding tolerance', () => {
  const lines = [polygon(box(8, 47)), polygon(box(9, 47)), polygon(box(8, 48)), polygon(box(9, 48))];
  for (const line of lines) line.bounds = getRevierBounds(line.boundary);
  const [sw, se, nw] = fixed(lines);
  expect(lines, [9, 47.5], sw, se);
  expect(lines, [8.5, 48], sw, nw);
  expect(lines, [9, 48], ...lines);
  expect(lines, [9 + 1e-13, 47.5], sw, se);
  expect(lines, [9 - 1e-7, 47.5], sw);
  expect(lines, [9 + 1e-7, 47.5], se);
  expect(lines, [8 - 1e-7, 47]);
});

test('Hole interiors are empty, shared perimeters and corners remain selectable regardless of winding', () => {
  const hole = box(8.1, 47.1, .3);
  const outer = polygon(box(8, 47), hole, box(8.6, 47.6, .2).reverse());
  const inner = polygon(hole);
  const both = fixed([outer, inner]);
  expect(both, [8.2, 47.2], inner);
  expect(both, [8.1, 47.2], outer, inner);
  expect(both, [8.1, 47.1], outer, inner);
  expect(both, [8.7, 47.7]);
  expect(both, [8.7, 47.8], outer);
  expect(both, [8.5, 47.5], outer);
});

test('A multipart surface returns its object once, respects islands and excludes the gap in its bounding box', () => {
  const shape = { type: 'MultiPolygon', coordinates: [
    [box(8, 47), box(8.2, 47.2, .6)], [box(8.3, 47.3, .1)], [box(10, 47)]
  ] };
  const line = fixed({ boundary: shape, bounds: getRevierBounds(shape) });
  assert.ok(line.bounds);
  expect([line], [8.1, 47.1], line);
  expect([line], [8.25, 47.25]);
  expect([line], [8.35, 47.35], line);
  expect([line], [9.5, 47.5]);
  expect([line], [10.1, 47.3], line);
});

test('Concave 3D rings handle duplicate positions and horizontal rays through vertices', () => {
  const ring = [[8, 47], [9, 47], [9, 47], [9, 47.3], [8.3, 47.3], [8.3, 48], [8, 48], [8, 47]];
  const line = fixed(polygon(ring.map(([x, y]) => [x, y, 713])));
  expect([line], [8.2, 47.3], line);
  expect([line], [8.3, 47.3], line);
  expect([line], [8.9, 47.3], line);
  expect([line], [8.6, 47.6]);
  expect([line], [7.9, 47.3]);
});

test('A sloping common edge is tested in the same projection as a rotated display, not interpolated latitude', () => {
  const view = { center: [8.5, 47.5], zoom: 8 }, viewport = { width: 390, height: 720 };
  const a = [8, 47], b = [9, 48], upper = polygon([a, b, [8, 48], a]), lower = polygon([b, a, [9, 47], b]);
  const project = createRevierMapProjector(view, viewport);
  const mid = project(a).map((v, i) => (v + project(b)[i]) / 2);
  const pixel = rotateRevierMapPixel(mid, viewport, 69);
  const point = revierMapViewportToPoint(view, viewport, pixel, 69);
  assert.ok(point[1] > 47.501);
  expect([upper, lower], point, upper, lower);
  expect([upper, lower], [8.5, 47.5], lower);
  expect([upper, lower], [8.5, point[1] + 1e-6], upper);
});

test('Precomputed bounds reject distant entries before touching coordinates, missing bounds still work', () => {
  let reads = 0;
  const far = Array.from({ length: 1732 }, () => ({
    bounds: { west: 12, east: 13, south: 46, north: 47 },
    get boundary() { reads++; return null; }
  }));
  const near = polygon(box(8, 47));
  expect([...far, near], [8.5, 47.5], near);
  assert.equal(reads, 0);
  expect([{ ...near, bounds: { north: 47 } }], [9.1, 47.5]);
});

test('Bad input and missing geometry produce no false target or interrupted search', () => {
  const good = polygon(box(8, 47));
  const bad = [null, {}, polygon(), polygon(null), polygon([[8, 47], [9, 47], [9, 48], [8, 48]]),
    polygon([[8, 47], [9, Infinity], [9, 48], [8, 47]]), polygon(box(8, 47), []),
    { boundary: { type: 'LineString', coordinates: box(8, 47) } }, { boundary: { type: 'MultiPolygon', coordinates: [null] } }];
  expect([...bad, good], [8.5, 47.5], good);
  expect(null, [8.5, 47.5]);
  for (const point of [null, 0, [], [8], [8, 47, 0], ['8', 47], [NaN, 47], [181, 47], [8, 92]]) expect([good], point);
});

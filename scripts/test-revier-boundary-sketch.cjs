const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), sketch = load('lib/revier-boundary-sketch.js');
const core = load('lib/revier-core.js'), geometry = load('lib/revier-geometry.js');
const { REVIER_SKETCH_MAX_POINTS, normalizeRevierSketchPoints: normalize, appendRevierSketchPoint: append,
  undoRevierSketchPoint: undo, finishRevierBoundarySketch: finish } = sketch;
const square = () => [[8, 47], [8.01, 47], [8.01, 47.01], [8, 47.01]];
const circle = count => Array.from({ length: count }, (_, index) =>
  [8 + Math.cos(index * 2 * Math.PI / count) * .1, 47 + Math.sin(index * 2 * Math.PI / count) * .1]);
const polygon = ring => ({ type: 'Polygon', coordinates: [ring] });
const frozenPoints = points => { assert.ok(Object.isFrozen(points)); for (const point of points) assert.ok(Object.isFrozen(point)); };

test('Open sketches close exactly once and preserve every point and either winding', () => {
  for (const points of [square(), square().reverse(), [[8, 47], [8.01, 47], [8, 47.01]]]) {
    const expected = polygon([...points, [...points[0]]]), actual = finish(points);
    assert.deepEqual(actual, expected); assert.ok(Object.isFrozen(actual)); frozenPoints(actual.coordinates[0]);
    assert.equal(geometry.validateRevierGeometry(actual), actual);
    assert.deepEqual(core.importRevierBoundary(JSON.stringify(actual), 'geojson'), expected);
  }
});

test('An exactly closed input stays exact; a merely nearby point is never snapped or removed', () => {
  const closed = [...square(), [8, 47]];
  assert.deepEqual(finish(closed), polygon(closed));
  const nearby = [...square(), [8, 47.000001]], actual = finish(nearby);
  assert.deepEqual(actual, polygon([...nearby, [8, 47]]));
  assert.equal(actual.coordinates[0].length, nearby.length + 1);
});

test('All outputs own frozen coordinate copies and never freeze or alias mutable input', () => {
  const input = square(), extra = [7.99, 47.005];
  const normalized = normalize(input), appended = append(input, extra), undone = undo(input), boundary = finish(input);
  for (const value of [normalized, appended, undone, boundary.coordinates[0]]) {
    frozenPoints(value); assert.notEqual(value, input);
    for (let index = 0; index < Math.min(value.length, input.length); index++) assert.notEqual(value[index], input[index]);
  }
  assert.notEqual(boundary.coordinates[0][0], boundary.coordinates[0].at(-1));
  assert.equal(Object.isFrozen(input), false); assert.equal(Object.isFrozen(input[0]), false);
  input[0][0] = 99; input.push([3, 4]); extra[0] = 5;
  assert.equal(normalized[0][0], 8); assert.equal(appended[4][0], 7.99);
  assert.equal(undone.length, 3); assert.equal(boundary.coordinates[0][0][0], 8);
  const copiedAgain = normalize(normalized); assert.notEqual(copiedAgain, normalized); assert.notEqual(copiedAgain[0], normalized[0]);
});

test('Undo is bounded, immutable and works through an empty draft without inventing points', () => {
  const empty = [], result = undo(empty); assert.deepEqual(result, []); assert.notEqual(result, empty); frozenPoints(result);
  let points = normalize(square());
  for (let length = 3; length >= 0; length--) { const previous = points; points = undo(points); assert.equal(points.length, length); assert.equal(previous.length, length + 1); }
  const appended = append(points, [8, 47]); assert.deepEqual(appended, [[8, 47]]); assert.deepEqual(points, []);
});

test('The local limit is 128 entered points, with only the required closure added', () => {
  assert.equal(REVIER_SKETCH_MAX_POINTS, 128); assert.equal(geometry.REVIER_GEOMETRY_LIMITS.positions, 8192);
  const points = circle(128), actual = finish(points);
  assert.equal(normalize(points).length, 128); assert.deepEqual(actual, polygon([...points, [...points[0]]]));
  assert.equal(actual.coordinates[0].length, 129);
  assert.throws(() => append(points, [8, 47]), /128.*zurücknehmen/);
  assert.throws(() => normalize(circle(129)), /höchstens 128/);
  assert.throws(() => finish(circle(129)), /höchstens 128/);
  let enumerations = 0;
  const oversized = new Proxy(new Array(129), { ownKeys() { enumerations++; throw Error('must not enumerate'); } });
  assert.throws(() => normalize(oversized), /höchstens 128/); assert.equal(enumerations, 0);
  const closed = circle(127); closed.push([...closed[0]]); assert.equal(finish(closed).coordinates[0].length, 128);
});

test('Only finite two-dimensional WGS84 drawing coordinates within the map latitude limit are accepted', () => {
  assert.deepEqual(normalize([[-180, -85], [180, 85], [-0, 0]]), [[-180, -85], [180, 85], [-0, 0]]);
  for (const point of [[180.01, 47], [-180.01, 47], [8, 85.01], [8, -85.01], [NaN, 47], [Infinity, 47],
    [8, -Infinity], ['8', 47], [8, null], [8], [8, 47, 500], { 0: 8, 1: 47, length: 2 }, new Float64Array([8, 47])]) {
    assert.throws(() => normalize([point]), Error); assert.throws(() => append([], point), Error);
  }
  for (const value of [null, undefined, {}, '8,47', 3]) assert.throws(() => normalize(value), /Punktliste/);
});

test('Sparse, inherited, hidden or additional array fields are rejected instead of read or coerced', () => {
  const sparsePoint = [8, 47]; delete sparsePoint[1];
  const inheritedPoint = [8, 47]; delete inheritedPoint[1]; Object.setPrototypeOf(inheritedPoint, Object.assign(Object.create(Array.prototype), { 1: 47 }));
  const hiddenPoint = [8, 47]; Object.defineProperty(hiddenPoint, '1', { value: 47, enumerable: false });
  const taggedPoint = [8, 47]; taggedPoint.label = 'kein Zusatzfeld';
  const symbolPoint = [8, 47]; symbolPoint[Symbol('hidden')] = true;
  const sparseOuter = new Array(1), taggedOuter = square(); taggedOuter.note = 'Zusatz';
  const symbolOuter = square(); symbolOuter[Symbol('hidden')] = true;
  for (const points of [[sparsePoint], [inheritedPoint], [hiddenPoint], [taggedPoint], [symbolPoint], sparseOuter, taggedOuter, symbolOuter]) {
    assert.throws(() => normalize(points), Error); assert.throws(() => undo(points), Error); assert.throws(() => finish(points), Error);
  }
});

test('Element accessors are rejected before execution at either array level in every entry point', () => {
  let reads = 0;
  const accessorPoint = [8, 47]; Object.defineProperty(accessorPoint, '0', { get() { reads++; return 8; }, enumerable: true });
  const accessorOuter = square(); Object.defineProperty(accessorOuter, '0', { get() { reads++; return [8, 47]; }, enumerable: true });
  for (const points of [[accessorPoint], accessorOuter]) for (const operation of [normalize, undo, finish, value => append(value, [8, 47])]) assert.throws(() => operation(points), Error);
  assert.throws(() => append([], accessorPoint), Error); assert.equal(reads, 0);
});

test('Completing requires three different points and never silently deduplicates a draft', () => {
  for (const points of [[], [[8, 47]], [[8, 47], [9, 48]], [[8, 47], [9, 48], [8, 47]]]) assert.throws(() => finish(points), /mindestens drei unterschiedliche/);
  const repeated = [...square(), square()[1]];
  assert.deepEqual(normalize(repeated), repeated); assert.deepEqual(append(square(), square()[1]), repeated);
  assert.throws(() => finish(repeated), /wiederholte|berührende/);
  assert.throws(() => finish([...square(), square()[0], square()[0]]), /wiederholte|berührende/);
});

test('Crossings, zero area, overlapping edges and unsupported dateline spans fail through the existing geometry checks', () => {
  assert.throws(() => finish([[8, 47], [8.04, 47.04], [8, 47.04], [8.03, 47]]), /überschneidet|berührt/);
  assert.throws(() => finish([[8, 47], [8.01, 47], [8.02, 47]]), /leer|klein|überlappende/);
  assert.throws(() => finish([[8, 47], [8.02, 47], [8.01, 47], [8.01, 47.01], [8, 47.01]]), /überlappende/);
  assert.throws(() => finish([[179, 47], [-179, 47], [-179, 48], [179, 48]]), /180\. Längengrad/);
});

test('A completed own outline survives personal settings and a full KML round trip without official provenance', () => {
  const boundary = finish(square()), area = { id: 'eigene-skizze', name: 'Eigene Gebietsskizze', country: 'CH', region: 'SG', boundary, facilities: [], observations: [] };
  const settings = core.normalizeRevierSettings({ version: 1, territories: [area], activeId: area.id, channels: { email: false, push: false } });
  assert.ok(settings); assert.deepEqual(settings.territories[0].boundary, boundary); assert.equal(Object.hasOwn(settings.territories[0], 'boundarySource'), false);
  const kml = core.exportRevierKml(area), imported = core.importRevierKml(kml);
  assert.deepEqual(imported.boundary, boundary); assert.equal(Object.hasOwn(imported, 'boundarySource'), false);
  assert.match(kml, /Selbst erfasste Gebietsgrenze und Einträge; keine amtliche Reviergrenze/);
  assert.doesNotMatch(kml, /ch-sg|metadata\.geo\.sg|jagdlateinBoundarySource/);
});

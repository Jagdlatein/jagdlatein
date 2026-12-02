const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const geometry = createLoader()('lib/revier-geometry.js');
const square = (x = 0, y = 0, size = 2) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon = (...rings) => ({ type: 'Polygon', coordinates: rings.length ? rings : [square()] });
const stutter = ring => ring.flatMap(point => [[...point],[...point],[...point]]);
const withRuns = shape => ({ type: shape.type, coordinates: shape.type === 'Polygon'
  ? shape.coordinates.map(stutter) : shape.coordinates.map(part => part.map(stutter)) });
const denseSquare = (positions, x = 0, y = 0, size = 2) => {
  const ring = square(x,y,size); return [...Array.from({length:positions-4}, () => [...ring[0]]), ...ring.slice(1)];
};
const close = (actual, expected) => actual.forEach((n,i) => assert.ok(Math.abs(n-expected[i]) < 1e-12));

test('Exact consecutive positions survive deep normalization in their original order', () => {
  const input = withRuns(polygon()), snapshot = structuredClone(input), result = geometry.validateRevierGeometry(input);
  assert.deepEqual(result, snapshot); assert.deepEqual(input, snapshot);
  assert.notEqual(result.coordinates, input.coordinates);
  assert.notEqual(result.coordinates[0], input.coordinates[0]);
  for (let i=0;i<input.coordinates[0].length;i++) {
    assert.notEqual(result.coordinates[0][i], input.coordinates[0][i]);
    assert.ok(Object.isFrozen(result.coordinates[0][i]));
  }
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.coordinates));
  assert.ok(Object.isFrozen(result.coordinates[0]));
  input.coordinates[0][0][0] = 77; assert.deepEqual(result, snapshot);
  assert.equal(geometry.validateRevierGeometry(result), result);
});

test('Repeated starts, repeated closure positions and every cyclic start preserve the complete ring', () => {
  const base = square().slice(0,-1);
  for (let start=0;start<base.length;start++) for (const reverse of [false,true]) {
    const corners = [...base.slice(start),...base.slice(0,start)]; if (reverse) corners.reverse();
    const ring = [...Array.from({length:4},()=>[...corners[0]]), ...corners.slice(1),
      ...Array.from({length:5},()=>[...corners[0]])];
    const input = polygon(ring), result = geometry.validateRevierGeometry(input);
    assert.deepEqual(result,input); assert.equal(result.coordinates[0].length,12);
    close(geometry.getRevierGeometryCentroid(result),[1,1]);
  }
});

test('The topology view is private: geometry info exposes all original positions and winding', () => {
  const input = withRuns(polygon(square(0,0,10),square(1,1,2).reverse()));
  const output = geometry.validateRevierGeometry(input), info = geometry.revierGeometryInfo(output);
  assert.deepEqual(info.polygons,[input.coordinates]);
  assert.equal(info.polygons[0][0],output.coordinates[0]);
  assert.equal(info.positions,30); assert.deepEqual(info.areaSigns,[[1,-1]]);
  assert.deepEqual(info.bounds,{west:0,south:0,east:10,north:10});
  assert.ok(Object.isFrozen(info)); assert.ok(Object.isFrozen(info.polygons));
  assert.ok(Object.isFrozen(info.areaSigns[0]));
});

test('Three-dimensional duplicate positions preserve every altitude and original array', () => {
  const input = withRuns(polygon(square().map((p,i)=>[...p,i===4?450:450+i])));
  const output = geometry.validateRevierGeometry(input);
  assert.deepEqual(output,input); assert.equal(output.coordinates[0].length,15);
  close(geometry.getRevierGeometryCentroid(output),[1,1]);
});

test('Equal XY with a different altitude is never treated as a zero-length segment', () => {
  for (const ring of [
    [[0,0,1],[0,0,2],[2,0,1],[2,2,1],[0,2,1],[0,0,1]],
    [[0,0,1],[2,0,1],[2,2,1],[0,2,1],[0,0,2],[0,0,1]],
    [[0,0,1],[2,0,1],[2,2,1],[0,2,1],[0,0,2]],
  ]) assert.throws(()=>geometry.validateRevierGeometry(polygon(ring)),/wiederholte|geschlossen/);
});

test('Numeric signed zero is retained even when the zero-length edge is ignored internally', () => {
  const input = polygon([[-0,0],[0,0],[2,0],[2,2],[0,2],[-0,0],[0,0]]);
  const output = geometry.validateRevierGeometry(input);
  assert.deepEqual(output,input); assert.ok(Object.is(output.coordinates[0][0][0],-0));
  assert.ok(Object.is(output.coordinates[0][1][0],0));
});

test('No epsilon rounding coalesces a genuinely distinct nearby corner', () => {
  const ring = [[0,0],[1e-13,0],[2,0],[2,2],[0,2],[0,0]], input = polygon(stutter(ring));
  const output = geometry.validateRevierGeometry(input);
  assert.deepEqual(output,input); assert.equal(output.coordinates[0][3][0],1e-13);
});

test('All-equal, two-distinct-point and collinear rings remain invalid despite long repeated runs', () => {
  for (const ring of [
    [[0,0],[0,0],[0,0],[0,0]], [[0,0],[2,0],[2,0],[0,0]],
    [[0,0],[1,0],[2,0],[0,0]], [[0,0],[2,0],[1,0],[0,0]],
  ]) assert.throws(()=>geometry.validateRevierGeometry(polygon(stutter(ring))),/drei Eckpunkte|leer|klein|überlappende/);
});

test('Nonadjacent repeated corners and a mid-ring return to the start remain invalid', () => {
  for (const ring of [
    [[0,0],[2,0],[2,2],[2,0],[0,2],[0,0]],
    [[0,0],[2,0],[0,0],[2,2],[0,2],[0,0]],
  ]) assert.throws(()=>geometry.validateRevierGeometry(polygon(stutter(ring))),/wiederholte/);
});

test('A self-crossing, a corner touching another edge and a backwards overlapping edge still fail', () => {
  for (const ring of [
    [[0,0],[4,4],[0,4],[3,0],[0,0]],
    [[0,0],[3,0],[3,3],[1,0],[0,3],[0,0]],
    [[0,0],[3,0],[2,0],[3,3],[0,3],[0,0]],
  ]) assert.throws(()=>geometry.validateRevierGeometry(polygon(stutter(ring))),/überschneidet|berührt|überlappende/);
});

test('Touching, crossing, exterior, overlapping and nested holes are still rejected whole', () => {
  for (const rings of [
    [square(0,0,10),square(0,2,2)], [square(0,0,10),square(9,2,2)],
    [square(0,0,10),square(12,0,1)], [square(0,0,10),square(2,2,4),square(3,3,1)],
    [square(0,0,10),square(2,2,3),square(4,4,2)],
    [square(0,0,10),square(2,2,2),square(4,2,2)],
  ]) assert.throws(()=>geometry.validateRevierGeometry(withRuns(polygon(...rings))));
});

test('Touching, overlapping, contained and identical MultiPolygon parts remain rejected', () => {
  for (const rings of [
    [square(),square(2,0,2)], [square(),square(2,2,2)],
    [square(),square(1,1,2)], [square(0,0,5),square(1,1,1)], [square(),square()],
  ]) assert.throws(()=>geometry.validateRevierGeometry(withRuns({type:'MultiPolygon',coordinates:rings.map(r=>[r])})),/Teilflächen|Ringe/);
});

test('Weighted centroid subtracts holes and retains disjoint parts with either ring winding', () => {
  const value = {type:'MultiPolygon',coordinates:[[square(0,0,10),square(1,1,2)],[square(20,0,2)]]};
  for (const reverse of [false,true]) {
    const input = withRuns({...value,coordinates:value.coordinates.map(p=>p.map(r=>reverse?[...r].reverse():r))});
    const output = geometry.validateRevierGeometry(input);
    assert.deepEqual(output,input); close(geometry.getRevierGeometryCentroid(output),[5.76,4.96]);
    assert.equal(geometry.revierGeometryInfo(output).positions,45);
    assert.equal(geometry.getRevierGeometryCentroid(output),geometry.getRevierGeometryCentroid(output));
  }
});

test('A separate island in a hole remains valid when every ring has redundant consecutive positions', () => {
  const input = withRuns({type:'MultiPolygon',coordinates:[[square(0,0,10),square(2,2,4)],[square(3,3,1)]]});
  assert.deepEqual(geometry.validateRevierGeometry(input),input);
});

test('Exactly 8192 original positions remain supported while 8193 are refused before topology work', () => {
  const input = polygon(denseSquare(8192)), output = geometry.validateRevierGeometry(input);
  assert.deepEqual(output,input); assert.equal(geometry.revierGeometryInfo(output).positions,8192);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(denseSquare(8193)),geometry.createRevierGeometryBudget(1)),/8192/);
});

test('The original position quota counts all rings together rather than only unique positions', () => {
  const input = polygon(denseSquare(4096,0,0,10),denseSquare(4096,1,1,2));
  assert.deepEqual(geometry.validateRevierGeometry(input),input);
  input.coordinates[1].push([1,1]);
  assert.throws(()=>geometry.validateRevierGeometry(input),/8192/);
});

test('Every duplicate original position still spends the existing hard work budget', () => {
  const input = polygon(denseSquare(8192));
  assert.throws(()=>geometry.validateRevierGeometry(input,geometry.createRevierGeometryBudget(8191)),/Rechenleistung/);
  const shared = geometry.createRevierGeometryBudget(100);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(denseSquare(101)),shared),/Rechenleistung/);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(),shared),/Rechenleistung/);
});

test('Shared budget tokens remain frozen and cannot be forged or increased', () => {
  const shared = geometry.createRevierGeometryBudget(200); assert.ok(Object.isFrozen(shared));
  let accepted = 0;
  for (let i=0;i<20;i++) {
    try { geometry.validateRevierGeometry(withRuns(polygon()),shared); accepted++; }
    catch (error) { assert.match(error.message,/Rechenleistung/); break; }
  }
  assert.ok(accepted>0&&accepted<20);
  assert.throws(()=>geometry.validateRevierGeometry(withRuns(polygon()),{remaining:Infinity}),/Prüfgrenze/);
  for (const n of [0,Infinity,NaN,12000001,'200']) assert.throws(()=>geometry.createRevierGeometryBudget(n));
});

test('The exact-orientation quota also remains shared and finite after ignoring zero edges', () => {
  const shared = geometry.createRevierGeometryBudget(geometry.REVIER_GEOMETRY_LIMITS.maxSharedOperations);
  const input = polygon(stutter([[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1],[0,0]]));
  let accepted = 0, exhausted = false;
  for (let i=0;i<10000;i++) {
    try { geometry.validateRevierGeometry(input,shared); accepted++; }
    catch (error) { assert.match(error.message,/numerisch schwierige/); exhausted=true; break; }
  }
  assert.ok(accepted>0&&accepted<10000); assert.equal(exhausted,true);
});

test('Adversarial nonzero slabs with duplicates still meet the unchanged computation limit', () => {
  const ring=[[-1,0],[1,0]];
  for(let i=1;i<2500;i++) ring.push([i%2?0:1,i/2500]);
  ring.push([1,1],[-1,1],[-1,0]);
  const input = polygon(ring.flatMap(p=>[[...p],[...p],[...p]]));
  assert.ok(input.coordinates[0].length<8192);
  assert.throws(()=>geometry.validateRevierGeometry(input),/Rechenleistung/);
});

test('Invalid, sparse and dimension-mismatched duplicate-looking coordinates cannot bypass checks', () => {
  for (const point of [[NaN,0],[Infinity,0],[181,0],[0,91],[0,0,1,2],new Array(2),[0]]) {
    const ring = square(); ring.splice(1,0,point); assert.throws(()=>geometry.validateRevierGeometry(polygon(ring)));
  }
  const mixed = square(); mixed.splice(1,0,[0,0,0]);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(mixed)),/Dimension/);
  const open = stutter(square()); open[open.length-1]=[.01,0];
  assert.throws(()=>geometry.validateRevierGeometry(polygon(open)),/geschlossen/);
});

test('Ring, polygon, original point and numeric-work limits remain unchanged', () => {
  assert.deepEqual(geometry.REVIER_GEOMETRY_LIMITS,{positions:8192,rings:64,polygons:32,operations:2000000,settingsOperations:4000000,maxSharedOperations:12000000,exactOrientations:16384});
  assert.throws(()=>geometry.validateRevierGeometry({type:'MultiPolygon',coordinates:Array.from({length:33},(_,i)=>[stutter(square(i*3,0,1))])}),/32/);
  assert.throws(()=>geometry.validateRevierGeometry(polygon(square(0,0,100),...Array.from({length:64},(_,i)=>stutter(square(i,1,.1))))),/64/);
});

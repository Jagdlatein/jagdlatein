// Display-only rotation: fixed compass expectations and complete visible rings.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const map = createLoader()('lib/revier-map-view.js');
const viewport = { width: 390, height: 720 }, center = [195, 360];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} / ${b}`);
const outsidePoint = (view,pixel) => { const world=map.lonLatToRevierWorld(view.center,view.zoom); return map.revierWorldToLonLat([world[0]+pixel[0]-viewport.width/2,world[1]+pixel[1]-viewport.height/2],view.zoom); };
test('East-up rotation places geographic north on the left and east at the top', () => {
  for (const [point, expected] of [[[195,260],[95,360]], [[295,360],[195,260]], [[195,460],[295,360]], [[95,360],[195,460]]]) {
    const actual = map.rotateRevierMapPixel(point, viewport, 90); actual.forEach((value, i) => close(value, expected[i]));
  }
});
test('Full turns, signed headings and inverse turns preserve display points without mutating inputs', () => {
  const point = [25, 85], original = [...point];
  for (const angle of [0, 1, 45, 90, 179, 270, 359, 360, 720, -1, -90, -1080]) {
    const rotated = map.rotateRevierMapPixel(point, viewport, angle), back = map.rotateRevierMapPixel(rotated, viewport, -angle);
    back.forEach((value, i) => close(value, point[i])); assert.ok(Object.isFrozen(rotated));
    assert.deepEqual(map.rotateRevierMapPixel(center, viewport, angle), center);
  }
  assert.deepEqual(point, original);
});
test('Non-numeric angles, invalid viewport and malformed pixels fail closed', () => {
  for (const angle of [NaN, Infinity, null, '90', {}, []]) assert.equal(map.rotateRevierMapPixel([1, 2], viewport, angle), null);
  for (const point of [null, [1], [1,2,3], ['1',2], [1,Infinity], Array(2), [,2], [1,,]]) assert.equal(map.rotateRevierMapPixel(point, viewport, 90), null);
  assert.equal(map.rotateRevierMapPixel([1,2], {width:0,height:5},90),null);
});
test('A boundary outside the unrotated width remains visible when rotation brings it into the frame', () => {
  const view = { center: [8,47], zoom: 12 };
  const a = outsidePoint(view,[480,350]), b = outsidePoint(view,[490,360]);
  const bounds = { west:a[0], east:b[0], north:a[1], south:b[1] }, original = structuredClone(bounds);
  assert.equal(map.revierMapBoundsVisible(bounds,view,viewport), false);
  assert.equal(map.revierMapBoundsVisible(bounds,view,viewport,90), true);
  assert.equal(map.revierMapBoundsVisible(bounds,view,viewport,270), true);
  assert.deepEqual(bounds, original);
});
test('Every rotated visible original point retains its complete containing boundary at all integer headings', () => {
  const view = {center:[8,47],zoom:13};
  for (let heading=0;heading<360;heading++) for (const pixel of [[0,0],[389,0],[0,719],[389,719],[195,360]]) {
    const unrotated = map.rotateRevierMapPixel(pixel,viewport,-heading), point = outsidePoint(view,unrotated);
    const bounds = {west:point[0]-.000001,east:point[0]+.000001,south:point[1]-.000001,north:point[1]+.000001};
    assert.equal(map.revierMapBoundsVisible(bounds,view,viewport,heading),true,`Corner ${pixel} at ${heading}`);
  }
});
test('Far-away boundaries stay culled through a full turn and invalid headings never become a match', () => {
  const view={center:[8,47],zoom:14},bounds={west:15,east:15.01,south:50,north:50.01};
  for (let heading=0;heading<360;heading++) assert.equal(map.revierMapBoundsVisible(bounds,view,viewport,heading),false);
  for (const heading of [NaN,Infinity,'90',null]) assert.equal(map.revierMapBoundsVisible(bounds,view,viewport,heading),false);
});

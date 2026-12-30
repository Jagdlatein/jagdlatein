// Real closed rings from the local 30 December archive, no map provider or GPS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const { outlineSources, readOutlines, nearbyOutlineLines: pick } = createLoader()('lib/revier-outlines.js');
const accountKey = '11111111-1111-4111-8111-111111111111';
const hits = (...indices) => ({ crowded: false, indices });

async function overview(t, id) {
  const source = outlineSources.find(s => s.id === 'lines-' + id);
  assert.equal(source.pages.length, 1);
  const bytes = fs.readFileSync(path.join(root, 'data/geodata/outlines-v1', source.id, '0.json'));
  const controller = new AbortController();
  let live = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/revier/boundaries/regional?source=' + source.id + '&page=0');
    assert.equal(options.signal, controller.signal);
    return new Response(bytes, { headers: {
      'content-type': 'application/json', 'x-jagdlatein-account-generation': accountKey,
    } });
  });
  const map = await readOutlines({ source, accountKey, current: () => live, signal: controller.signal,
    block: () => assert.fail('unexpected account block'), progress() {} });
  const archive = new Map(JSON.parse(bytes).map(([label, kind, rings]) => [label, { kind, rings }]));
  return { map, view: map.select(-1), row: i => archive.get(map.labels[i]),
    abort: () => controller.abort(), expire: () => { live = false; } };
}

// Independent screen-space construction via ln(tan), with a perpendicular
// displacement in pixels. The tested code receives only [longitude, latitude].
function pointOn(a, b, zoom, pixels = 0, fraction = .5) {
  const scale = 256 * 2 ** zoom;
  const project = ([lon, lat]) => [scale * lon / 360, -scale * Math.log(Math.tan((90 + lat) * Math.PI / 360)) / (2 * Math.PI)];
  const [u, v] = project(a), [x, y] = project(b);
  const dx = x - u, dy = y - v, len = Math.hypot(dx, dy);
  assert.ok(len > 0);
  const sx = u + fraction * dx - pixels * dy / len;
  const sy = v + fraction * dy + pixels * dx / len;
  return [sx * 360 / scale, Math.atan(Math.sinh(-2 * Math.PI * sy / scale)) * 180 / Math.PI];
}

test('A real interior point does not select a district, its stroke does on either side', async t => {
  const { row, view } = await overview(t, 'de-bb-beelitz');
  const [ring] = row(0).rings;
  const inside = [12.975603534491153, 52.26526838365658];
  // Independent ray crossing for this single test point.
  let crossings = 0;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1], [u, v] = ring[i];
    if ((y > inside[1]) !== (v > inside[1]) && inside[0] < x + (u - x) * (inside[1] - y) / (v - y)) crossings++;
  }
  assert.equal(crossings % 2, 1);
  assert.deepEqual(pick(view, inside, 22), hits());
  for (const zoom of [19.25, 22]) {
    for (const delta of [-12.02, -11.98, 0, 11.98, 12.02]) {
      const point = pointOn(ring[7], ring[8], zoom, delta);
      assert.deepEqual(pick(view, point, zoom), Math.abs(delta) < 12 ? hits(0) : hits());
    }
  }
  assert.deepEqual(pick(view, pointOn(ring[7], ring[8], 22, 0, -.01), 22), hits(), 'past the endpoint');
});

test('The segment on each side of a chunk seam is hittable, distinct rings have no connecting stroke', async t => {
  const { row, view } = await overview(t, 'de-bb-beelitz');
  const [first, ring] = row(0).rings;
  for (const i of [95, 96]) assert.deepEqual(pick(view, pointOn(ring[i], ring[i + 1], 22), 22), hits(0));
  assert.deepEqual(pick(view, ring[96], 22), hits(0));
  assert.deepEqual(pick(view, pointOn(first.at(-1), ring[0], 22), 22), hits());
});

test('Reversed common Neuss edge and triple junction return all and only the touching objects', async t => {
  const { map, row, view } = await overview(t, 'de-nw-rkn');
  const first = row(0).rings[0];
  assert.equal(map.labels[0], 'Objekt 1');
  assert.equal(map.labels[60], 'Objekt 61');
  assert.deepEqual(row(60).rings[0].slice(560, 562), [first[1], first[0]]);
  assert.deepEqual(pick(view, pointOn(first[0], first[1], 22), 22), hits(0, 60));
  assert.deepEqual(pick(view, first[0], 22), hits(0, 60));
  assert.deepEqual(first[51], row(12).rings[0][0]);
  assert.deepEqual(first[51], row(60).rings[0][513]);
  assert.deepEqual(pick(view, first[51], 22), hits(0, 12, 60));
});

test('Repeated vertices and touching parts cannot duplicate a hit or invalidate a real segment', async t => {
  const { row, view } = await overview(t, 'de-nw-rkn');
  const repeated = row(78).rings[0];
  assert.deepEqual(repeated[16], repeated[17]);
  assert.deepEqual(pick(view, repeated[17], 22), hits(78, 123));
  const [part, other] = row(138).rings;
  assert.ok(part.some(([x, y]) => x === other[2][0] && y === other[2][1]));
  assert.deepEqual(pick(view, other[2], 22), hits(83, 138, 139));
});

test('Solothurn contact preserves both the district and the distinct protected outline', async t => {
  const { map, row, view } = await overview(t, 'ch-so');
  assert.deepEqual([row(0).kind, row(66).kind], [0, 1]);
  assert.match(map.labels[66], /Schongebiet Stadt Grenchen/);
  const contact = row(0).rings[0][0];
  assert.deepEqual(contact, row(66).rings[0][19]);
  assert.deepEqual(pick(view, contact, 22), hits(0, 66));
});

test('Nearest first at fractional zoom, six allowed, no arbitrary shortlist over six', async t => {
  const { row, view } = await overview(t, 'de-nw-rkn');
  const p = row(1).rings[0][0];
  assert.deepEqual(p, [6.75272786373544, 51.12350789503981]);
  // Independently measured perpendicular distances on the projected archive.
  // At 9.50, the 6th/7th are 11.963/13.307 px. At 9.25 the 7th/8th are
  // 11.190/12.502 px, so exactly one additional object crosses the threshold.
  assert.deepEqual(pick(view, p, 10), hits(1, 3, 47, 45));
  assert.deepEqual(pick(view, p, 9.5), hits(1, 3, 47, 45, 127, 46));
  for (const zoom of [9.25, 3]) assert.deepEqual(pick(view, p, zoom), { crowded: true, indices: [] });
  assert.deepEqual(pick(view, [0, 0], 3), hits());
});

test('Only a live issued overview accepts taps; copying or selecting one line does not issue another overview', async t => {
  const { map, row, view, expire } = await overview(t, 'de-bb-beelitz');
  const p = row(0).rings[0][0];
  assert.deepEqual(pick(view, p, 22), hits(0));
  assert.ok(Object.isFrozen(view) && Object.isFrozen(view.bounds));
  for (const fake of [null, undefined, {}, { ...view }, structuredClone(view), map, map.select(0)])
    assert.equal(pick(fake, p, 22), null);
  expire();
  assert.equal(pick(view, p, 22), null);
});

test('Cancelling an already issued view also disables line picking', async t => {
  const { row, view, abort } = await overview(t, 'de-bb-beelitz');
  const p = row(0).rings[0][0];
  assert.deepEqual(pick(view, p, 3), hits(0));
  abort();
  assert.equal(pick(view, p, 3), null);
});

test('Reject invalid zoom, missing ordinates and non-numeric taps before projection', async t => {
  const { row, view } = await overview(t, 'de-bb-beelitz');
  const p = row(0).rings[0][0];
  for (const zoom of [2.999, 22.001, -1, NaN, Infinity, '10', null, undefined]) assert.equal(pick(view, p, zoom), null);
  for (const point of [null, {}, 0, [], [1], new Array(2), [, 51], [7, ,], new Float64Array(p), [7, 51, 9], [NaN, 51],
    [7, Infinity], [7, '51'], [null, 51], [180.1, 51], [-181, 51], [7, -85.1], [7, 85.1]]) {
    assert.equal(pick(view, point, 15), null, String(point));
  }
  for (const point of [[180, 85], [-180, -85]]) assert.deepEqual(pick(view, point, 15), hits());
});

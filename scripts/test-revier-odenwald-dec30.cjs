// Odenwaldkreis WFS, 2026-12-30. Public outlines only, no device or network.
// Digests are independent of the shipped index. They pin the reviewed UTM
// conversion, feature order, all positions (including repeats) and exclusions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const { createRevierGeometryBudget, validateRevierGeometry, revierGeometryInfo } = load('lib/revier-geometry.js');
const { boundaryHits } = load('lib/revier-boundary-hits.js');
const sourceId = 'de-he-odenwaldkreis-jagdbezirke-20261110';
const source = regionalSource(sourceId), index = regionalIndex(sourceId);
const folder = path.join(root, 'data/geodata/regional-v1', sourceId);
const sha = data => createHash('sha256').update(data).digest('hex');
const expected = [
  { bytes: 1337689, sha256: 'd37982d47042c3dac20fb1df28fd424d89aafe122d9cf8bd7042df8091f5e084', count: 146, positions: 34814, ready: 145 },
  { bytes: 163519, sha256: '7e16adc0d24aa26e3a32341fcac9eecc79cb296f5aeddd0a3110cea756282f10', count: 17, positions: 4259, ready: 16 },
];
const parts = expected.map((_, i) => fs.readFileSync(path.join(folder, i + '.json')));
const rows = parts.flatMap(raw => JSON.parse(raw));
const byId = new Map(rows.map(row => [row.id, row]));
const points = row => row.geometry.coordinates[0][0];

test('Odenwaldkreis retains both exact archive pages and the distinct dates of the dataset and district 140', () => {
  assert.equal(source.id, sourceId);
  assert.equal(source.datasetDate, '2026-11-10');
  assert.equal(index.fetchedAt, '2026-12-30T09:08:15.423Z');
  const text = [source.description, source.notice].join(' ');
  assert.match(text, /\b140\b/);
  assert.match(text, /\b(?:16\.02\.2014|16\.\s*Februar\s+2014|2014-02-16)\b/);
  assert.deepEqual(fs.readdirSync(folder).filter(name => name.endsWith('.json')).sort(), ['0.json', '1.json']);
  assert.deepEqual(index.pages, expected);
  for (const [i, raw] of parts.entries()) {
    const page = JSON.parse(raw), available = page.filter(row => row.geometry !== null);
    const positions = available.reduce((n, row) => n + points(row).length, 0);
    assert.ok(positions <= 35000);
    assert.deepEqual({ bytes: raw.length, sha256: sha(raw), count: page.length, positions, ready: available.length }, expected[i]);
  }
  assert.equal(points(byId.get('140')).length, 184);
  assert.deepEqual(points(byId.get('140'))[0], [9.01598184469308, 49.775616706966076]);
});

test('All 163 Odenwald numbers survive literally, with separate 108a parts, local 136 and no 136 Bergstrasse', () => {
  assert.equal(rows.length, 163);
  assert.equal(byId.size, 163);
  assert.deepEqual(rows.map(row => row.id), index.ids);
  assert.equal(sha(JSON.stringify(index.ids)), 'b11d66b8fad0535749149e501d96904d471ac7f39a8e21327c77090b8b8c3e0b');
  assert.deepEqual(index.blocked, ['33', '93']);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['geometry', 'id', 'kind', 'name']);
    assert.equal(row.kind, 'territory');
    assert.equal(row.name, row.id);
    const blocked = row.id === '33' || row.id === '93';
    assert.equal(row.geometry === null, blocked, row.id);
    assert.equal(regionalTerritoryId(sourceId, row.id), !blocked, row.id);
  }
  const split = rows.filter(row => row.id.startsWith('108a'));
  assert.deepEqual(split.map(row => row.id), ['108a-1', '108a-2', '108a-3', '108a-4', '108a-5', '108a-6']);
  assert.deepEqual(split.map(row => points(row).length), [138, 162, 137, 184, 35, 37]);
  for (const id of ['108a', '108a1', '108a-7', '136 Bergstrasse', '6431_136']) {
    assert.equal(byId.has(id), false);
    assert.equal(regionalTerritoryId(sourceId, id), false);
  }
  assert.equal(points(byId.get('136')).length, 128);
  assert.deepEqual(points(byId.get('136'))[0], [8.891410500358996, 49.65001909377584]);
});

test('161 Odenwald MultiPolygons keep 39,073 reviewed positions, including all six consecutive repeats', () => {
  const budget = createRevierGeometryBudget(12000000);
  const geometryByNumber = [], repeats = [];
  let positions = 0;
  for (const { id, geometry } of rows) {
    if (geometry === null) continue;
    const boundary = validateRevierGeometry(geometry, budget);
    assert.equal(boundary.type, 'MultiPolygon');
    assert.equal(boundary.coordinates.length, 1);
    assert.equal(boundary.coordinates[0].length, 1);
    const ring = boundary.coordinates[0][0];
    assert.deepEqual(ring[0], ring.at(-1));
    assert.equal(revierGeometryInfo(boundary).positions, ring.length);
    for (let i = 1; i < ring.length; i++) {
      if (ring[i][0] === ring[i-1][0] && ring[i][1] === ring[i-1][1]) repeats.push(id);
    }
    positions += ring.length;
    geometryByNumber.push([id, boundary.coordinates]);
  }
  assert.equal(geometryByNumber.length, 161);
  assert.equal(positions, 39073); // 39,828 in WFS, excluding 92 foreign and 359 + 304 unsupported positions.
  assert.deepEqual(repeats, ['133', '38', '56', '57', '75', '75']);
  assert.equal(sha(JSON.stringify(geometryByNumber)), 'dd26dff20f73e25a04aa20bb8fa08b37fd5be65d869c07b21bc31f658bda8fb0');
});

test('Odenwald map tap inside the real 101/56 overlap keeps both hits, with one hit on either side', () => {
  const lines = rows.filter(r => r.geometry).map(({ id, geometry }) => {
    const boundary = validateRevierGeometry(geometry);
    return { id, boundary, bounds: revierGeometryInfo(boundary).bounds };
  });
  // Derived from the two public UTM outlines. This point lies about 0.2 m
  // inside each polygon. The controls are 10 m west and east in EPSG:25832.
  const both = [8.92317255, 49.69820756];
  const ids = (entries, point) => boundaryHits(entries, point).map(line => line.id);
  assert.deepEqual(ids(lines, both), ['101', '56']);
  assert.deepEqual(ids([...lines].reverse(), both), ['56', '101']);
  assert.deepEqual(ids(lines, [8.92303389, 49.69820747]), ['56']);
  assert.deepEqual(ids(lines, [8.92331122, 49.69820765]), ['101']);
});

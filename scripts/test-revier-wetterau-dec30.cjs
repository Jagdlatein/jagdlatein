// Public WFS sample, 2026-12-30. The constants below come from the
// reviewed EPSG:25832 conversion, independently of the runtime index.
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
const sourceId = 'de-he-wetteraukreis-jagdbezirke-20260824';
const source = regionalSource(sourceId), index = regionalIndex(sourceId);
const folder = path.join(root, 'data/geodata/regional-v1', sourceId);
const sha = data => createHash('sha256').update(data).digest('hex');
const expected = [
  { bytes: 1341422, sha256: '8117c3a27f9dcb0d491b7005657c8576d34be00fe9064c5f5897518c811d2ff9', count: 163, positions: 34793, ready: 161 },
  { bytes: 467005, sha256: '4ca6f8db237be8089be4b9c86f1ba8013e8b159478a071744f61a53652b51110', count: 58, positions: 12113, ready: 57 },
];
const pages = expected.map((_, i) => fs.readFileSync(path.join(folder, i + '.json')));
const rows = pages.flatMap(bytes => JSON.parse(bytes));
const byId = new Map(rows.map(row => [row.id, row]));

test('Wetterau numbers are ordered, even when their parts repeat or a reversed number is selectable', () => {
  const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
  const search = territorySearchRows({ source, entries: rows }, []);
  assert.equal(search.length, 221);
  const find = text => matchRevierTerritories(search, text).map(row => row.entry.id);
  for (const entry of rows) {
    for (const term of [entry.id, 'Nr. ' + entry.id, entry.id.replace(/[ _]/, ''), entry.id.replace('_', ' '), entry.name]) {
      assert.deepEqual(find(term), [entry.id], term);
    }
  }
  for (const missing of ['07_04', '07_09', '09_02', '09_03', '09_12', '09_32']) {
    assert.deepEqual(find(missing), []);
  }
  assert.deepEqual(find('Gedern 1008'), ['10_08']);
  assert.deepEqual(find('10_08 Echzell'), []);
  const copy = { country: 'DE', region: 'HE', boundarySource: { sourceId, featureId: '08_10' } };
  const named = name => territorySearchRows({ source, entries: rows }, [{ ...copy, name }]);
  assert.deepEqual(matchRevierTerritories(named('Wald 2026'), 'Wald 2026').map(row => row.entry.id), ['08_10']);
  assert.deepEqual(matchRevierTerritories(named('Nr. 10_08'), 'Nr. 10_08').map(row => row.entry.id), ['10_08']);
});

test('Wetterau keeps the revision, fetch and two individual dates separate, with clear source and reuse terms', () => {
  assert.deepEqual([source.id, source.country, source.region, source.partial], [sourceId, 'DE', 'HE', true]);
  assert.equal(source.url, 'https://www.geoportal.hessen.de/spatial-objects/874');
  assert.equal(source.licenseUrl, 'https://www.govdata.de/dl-de/by-2-0');
  assert.equal(source.attribution, 'Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle Wetteraukreis · bearbeitet durch Jagdlatein, dl-de/by-2-0');
  assert.equal(source.dateLabel, 'Datensatzrevision');
  assert.equal(source.datasetDate, '2026-08-24');
  assert.equal(index.fetchedAt, '2026-12-30T08:30:00.835Z');
  assert.match(source.description, /10_08[^.]*10_09[^.]*22\.06\.2026/);
  assert.match(source.description, /10_08[^.]*Fläche[^.]*Umriss/);
  assert.match(source.description, /f14c9fd6-5e27-424b-81ad-4baca4af6206/);
});

test('Wetterau has two exact archive pages within the 35,000 position limit', () => {
  assert.deepEqual(fs.readdirSync(folder).filter(n => n.endsWith('.json')).sort(), ['0.json', '1.json']);
  assert.deepEqual(index.pages, expected);
  for (const [i, bytes] of pages.entries()) {
    const page = JSON.parse(bytes), available = page.filter(row => row.geometry !== null);
    const positions = available.reduce((n, row) => n + row.geometry.coordinates[0][0].length, 0);
    assert.ok(positions <= 35000);
    assert.deepEqual({ bytes: bytes.length, sha256: sha(bytes), count: page.length, positions, ready: available.length }, expected[i]);
  }
  assert.equal(sha(Buffer.concat(pages)), 'db99c579bbc6efcd6306f1114301138dbc48c29191ce85ad7527e4d14fe04a9d');
});

test('Wetterau preserves literal numbers, including 04 17, and the corresponding original municipality labels', () => {
  assert.equal(rows.length, 221); // 236 WFS objects minus three missing numbers and six pairs.
  assert.equal(byId.size, 221);
  assert.deepEqual(rows.map(r => r.id), index.ids);
  assert.equal(sha(JSON.stringify(index.ids)), '67cccce7bd26b4e7bd5c882e5399913abfe2204c3dbebf0bce013b1ce9f90575');
  assert.equal(sha(JSON.stringify(rows.map(r => [r.id, r.name]))), '52c82a101a502a50bcc73dcb89bd74084f806e907c524285a6dfa7c5cc0586d9');
  assert.equal(byId.get('04 17').name, '04 17 · Florstadt');
  assert.equal(byId.get('01_03').name, '01_03 · Ober-Mörlen, Rosbach v. d. Höhe, Friedberg (Hessen)');
  assert.equal(rows.filter(r => r.name.includes(',')).length, 6);
  for (const id of ['', '04_17', '0417', '07_04', '07_09', '09_02', '09_03', '09_12', '09_32']) {
    assert.equal(byId.has(id), false);
    assert.equal(regionalTerritoryId(sourceId, id), false);
  }
});

test('Two self-crossing boundaries and the 10_08 area conflict stay listed but blocked, unlike 10_09', () => {
  const blocked = ['02_16', '05_04', '10_08'];
  assert.deepEqual(index.blocked, blocked);
  assert.equal(byId.get('10_08').name, '10_08 · Gedern');
  assert.equal(byId.get('10_09').name, '10_09 · Gedern');
  assert.equal(byId.get('10_09').geometry.coordinates[0][0].length, 161);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['geometry', 'id', 'kind', 'name']);
    assert.equal(row.kind, 'territory');
    assert.equal(row.geometry === null, blocked.includes(row.id), row.id);
    assert.equal(regionalTerritoryId(sourceId, row.id), !blocked.includes(row.id), row.id);
  }
});

test('218 Wetterau polygons retain 46,906 reviewed positions, including eleven consecutive repeats', () => {
  const budget = createRevierGeometryBudget(12000000), shapes = [], repeats = [];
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
      if (ring[i][0] === ring[i - 1][0] && ring[i][1] === ring[i - 1][1]) repeats.push(id);
    }
    positions += ring.length;
    shapes.push([id, boundary.coordinates]);
  }
  assert.equal(shapes.length, 218);
  assert.equal(positions, 46906);
  assert.deepEqual(repeats, ['02_05', '02_13', '04_20', '05_11', '06_17', '06_21', '08_12', '09_06', '10_25', '10_25', '10_26']);
  assert.equal(sha(JSON.stringify(shapes)), '7c0d19c30bf762e1358c998e61127187f7d091358bb4275717d64a65ce457c33');
});

test('An actual Karben overlap offers both districts independently, with single hits 10 m west and east', () => {
  const lines = rows.filter(row => row.geometry).map(({ id, name, geometry }) => {
    const boundary = validateRevierGeometry(geometry);
    return { id, name, boundary, bounds: revierGeometryInfo(boundary).bounds };
  });
  // UTM 32N (479932.743, 5564212.500), at least 1.3 m inside both outlines.
  const both = [8.71865015, 50.22973888];
  const matches = boundaryHits(lines, both);
  assert.deepEqual(matches.map(m => m.name), ['05_08 · Karben', '05_09 · Karben']);
  for (const hit of matches) assert.equal(regionalTerritoryId(sourceId, hit.id), true);
  assert.deepEqual(boundaryHits([...lines].reverse(), both).map(m => m.id), ['05_09', '05_08']);
  for (const [point, expectedHit] of [[[8.71850995, 50.22973854], matches[0]], [[8.71879036, 50.22973922], matches[1]]]) {
    const hits = boundaryHits(lines, point);
    assert.equal(hits.length, 1);
    assert.equal(hits[0], expectedHit);
  }
});

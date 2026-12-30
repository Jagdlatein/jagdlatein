const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs'), path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { regionalIndex, regionalSource, HOCHSAUERLAND: id } = load('lib/revier-regional-sources.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const { normalizeRevierBoundarySource } = load('lib/revier-provenance.js');
const index = regionalIndex(id), source = regionalSource(id);
const bytes = index.pages.map((pin, n) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', id, n + '.json')));
const rows = bytes.flatMap(raw => JSON.parse(raw));

test('Hochsauerland keeps the checked November snapshot, district numbers only, seven null shapes', () => {
  assert.equal(id, 'de-nw-hochsauerlandkreis-jagdreviere-20261101');
  assert.equal(source.datasetDate, '2026-11-01');
  assert.equal(index.fetchedAt, '2026-12-30T07:22:46.326Z');
  assert.equal(bytes.length, 9);
  assert.equal(createHash('sha256').update(Buffer.concat(bytes)).digest('hex'), 'f49f42c7e047cfb406ad8b85d8aa5d97d7e9e77d31a11915d511c19c8e80e106');
  assert.equal(new Set(rows.map(row => row.id)).size, 575);
  assert.deepEqual(rows.filter(row => row.geometry === null).map(row => row.id), ['M1-12','M4-18','M5-13','M5-26','M5-27','M6-40','M6-49']);
  let count = 0;
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), ['id', 'name', 'kind', 'geometry']);
    assert.equal(row.name, row.id);
    assert.match(row.name, /^[ABM]\d-\d\d$/);
    assert.equal(row.kind, 'territory');
    if (row.geometry) count += row.geometry.coordinates.flat(Infinity).length / 2;
  }
  assert.equal(count, 335399);
});

test('All 575 HSK codes rank their own untouched entry first, with and without hyphen', () => {
  const search = territorySearchRows({ source, entries: rows }, []);
  for (const row of rows) {
    for (const term of [row.id, row.id.toLowerCase().replace('-', '')]) {
      assert.strictEqual(matchRevierTerritories(search, term)[0].entry, row);
    }
  }
});

test('Wesel and HSK provenance remain distinct and source and licence links survive KML', () => {
  const profile = { country: 'DE', region: 'NW' };
  const row = rows.find(item => item.geometry);
  const boundarySource = { sourceId: id, featureId: row.id, datasetDate: source.datasetDate, fetchedAt: index.fetchedAt, changed: false };
  const territory = { ...profile, id: 'hsk-test', name: row.name, boundary: row.geometry, boundarySource, facilities: [], observations: [] };
  assert.deepEqual(normalizeRevierBoundarySource(boundarySource, profile), boundarySource);
  for (const forged of [{ sourceId: 'de-nw-wesel-jagdbezirke-20261124' }, { featureId: 'A0-00' }, { featureId: 'M6-40' }, { datasetDate: '2026-12-30' }]) {
    assert.equal(normalizeRevierBoundarySource({ ...boundarySource, ...forged }, profile), null);
  }
  assert.equal(normalizeRevierBoundarySource(boundarySource, { country: 'CH', region: 'NW' }), null);
  const xml = exportRevierKml(territory);
  for (const value of ['Land NRW - Hochsauerlandkreis (2026)', 'Abruf 30.12.2026', 'bearbeitet, dl-de/by-2-0', source.licenseUrl, source.url]) assert.ok(xml.includes(value));
  assert.deepEqual(importRevierKml(xml).boundarySource, boundarySource);
  assert.match(getRevierCoverage('DE', 'NW', id).boundary.label, /Hochsauerlandkreis/);
  assert.match(getRevierCoverage('DE', 'NW').boundary.label, /Wesel/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { OSTERHOLZ, MAERKISCHER_KREIS, regionalIndex, regionalSource,
  regionalTerritoryId, isRegionalReference, isDrawableRegionalReference } = load('lib/revier-regional-sources.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const { exportRevierOfflineMap } = load('lib/revier-offline-map.js');
const { getRevierBoundaryDateLabel, normalizeRevierBoundarySource } = load('lib/revier-provenance.js');

const snapshots = [
  { id: OSTERHOLZ, length: 129, pages: 2, positions: 40131, region: 'NI', date: '2025-07-16', label: 'Metadatenstand',
    time: '2026-12-30T08:05:30.160Z', sha: '676800af56018bb6e346532e8cd80d0799b5f90427fb609cab7429d29d1603c9',
    credit: '© Landkreis Osterholz 2026 (dl-de/by-2-0) · bearbeitet',
    refs: ['1233','1237','1260','1261','1262','1264','1294','1296'],
    unavailable: ['1210','1229','1237','1243','1245','1262','1265','1271','1299'] },
  { id: MAERKISCHER_KREIS, length: 344, pages: 4, positions: 149546, region: 'NW', date: '2026-11-15', label: 'Downloadliste',
    time: '2026-12-30T08:13:50.098Z', sha: '10cb2677879981b46685c8d7fa66cdf49b6c561d4344ee2cd20bc2235cce8360',
    credit: 'Land NRW – Märkischer Kreis (2026) · bearbeitet, dl-de/by-2-0', refs: [],
    unavailable: ['10035','11000','11005','11013','12007','12014','12046','14030','14031','14034','14039','2013','3008','5017','5018','5033','8008','8014','9023'] },
];

for (const snapshot of snapshots) {
  const { id, refs, unavailable, region } = snapshot;
  const source = regionalSource(id), index = regionalIndex(id);
  const parts = index.pages.map((_, p) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', id, p + '.json')));
  const rows = parts.flatMap(bytes => JSON.parse(bytes));
  const profile = { country: 'DE', region };
  const provenance = featureId => ({ sourceId: id, featureId, fetchedAt: index.fetchedAt, datasetDate: source.datasetDate, changed: false });
  test(source.area + ' retains the complete reviewed selection, without additional fields', () => {
    assert.equal(source.datasetDate, snapshot.date);
    assert.equal(index.fetchedAt, snapshot.time);
    assert.equal(getRevierBoundaryDateLabel(id), snapshot.label);
    assert.equal(getRevierCoverage('DE', region, id).boundary.url, source.url);
    assert.notEqual(getRevierCoverage('CH', region, id).boundary.url, source.url);
    assert.equal(parts.length, snapshot.pages);
    assert.equal(createHash('sha256').update(Buffer.concat(parts)).digest('hex'), snapshot.sha);
    assert.equal(new Set(rows.map(r => r.id)).size, snapshot.length);
    assert.deepEqual(rows.map(r => r.id), index.ids);
    assert.deepEqual(rows.filter(r => !r.geometry).map(r => r.id), unavailable);
    assert.deepEqual(rows.filter(r => r.kind === 'reference-area').map(r => r.id), refs);
    assert.equal(rows.reduce((n, r) => n + (r.geometry ? r.geometry.coordinates.flat(Infinity).length / 2 : 0), 0), snapshot.positions);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ['geometry','id','kind','name']);
      assert.equal(isRegionalReference(id, row.id), refs.includes(row.id));
      assert.equal(isDrawableRegionalReference(id, row.id), refs.includes(row.id) && !unavailable.includes(row.id));
      assert.equal(regionalTerritoryId(id, row.id), !refs.includes(row.id) && !unavailable.includes(row.id));
    }
  });
  test(source.area + ' denies inaccessible map roles and replacement outlines', () => {
    const geometry = rows.find(r => !!r.geometry).geometry;
    for (const featureId of new Set([...unavailable, ...refs, '12020', '12020-EJ', 'unknown'])) {
      assert.equal(normalizeRevierBoundarySource(provenance(featureId), profile), null);
      for (const role of ['official', 'protected', 'reference', 'active', 'own']) {
        if (role === 'reference' && refs.includes(featureId) && !unavailable.includes(featureId)) continue;
        assert.throws(() => createRevierGoogleFeatures([{ key: 'official:' + id + ':' + featureId, role, geometry }]));
      }
    }
  });
  test(source.area + ' numbers stay searchable and keep their own origins in KML and offline maps', () => {
    const search = territorySearchRows({ source, entries: rows }, []);
    assert.equal(search.length, snapshot.length - refs.length);
    for (const { entry } of search) assert.strictEqual(matchRevierTerritories(search, entry.name)[0].entry, entry);
    const samples = id === OSTERHOLZ ? [rows.find(row => row.geometry && row.kind === 'territory')] :
      matchRevierTerritories(search, 'Nr. 12020').map(r => r.entry);
    if (id === MAERKISCHER_KREIS) {
      assert.deepEqual(samples.map(e => e.id), ['12020-EJB','12020-GJB']);
      assert.deepEqual(samples.map(e => e.name), ['12020 · EJB','12020 · GJB']);
      assert.notDeepEqual(samples[0].geometry, samples[1].geometry);
      assert.equal(matchRevierTerritories(search, '11')[0].entry.id, '11');
    }
    for (const row of samples) {
      const territory = { ...profile, id: 'area-1', name: row.name, boundary: row.geometry,
        boundarySource: provenance(row.id), facilities: [], observations: [] };
      const kml = exportRevierKml(territory);
      const restored = importRevierKml(kml);
      assert.deepEqual(restored.boundarySource, territory.boundarySource);
      assert.deepEqual(restored.boundary, territory.boundary);
      const svg = exportRevierOfflineMap(territory, false, new Date('2027-01-01T15:00:00Z'));
      const plain = svg.replace(/<[^>]+>/g, '').replace(/\s/g, '');
      for (const value of [snapshot.credit, source.url, source.licenseUrl, source.termsUrl, snapshot.label]) {
        assert.ok(kml.includes(value), value);
        assert.ok(plain.includes(value.replace(/\s/g, '')), value);
      }
    }
  });
}

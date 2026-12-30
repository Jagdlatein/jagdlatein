// Münster jagd01: public archive and synthetic credentials only. No live services.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { MUENSTER, regionalSource, regionalIndex, regionalTerritoryId, isRegionalReference,
  isDrawableRegionalReference } = load('lib/revier-regional-sources.js');
const { readRegionalMap } = load('lib/revier-regional-pages.js');
const { normalizeRevierMapBoundaries } = load('lib/revier-map-boundaries.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { territorySearchRows } = load('lib/revier-territory-search.js');
const { getRevierMapRequiredCredits } = load('lib/revier-map-credits.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { normalizeRevierBoundarySource, normalizeRevierDocumentSource, getRevierBoundaryDateLabel,
  getRevierBoundaryNotices } = load('lib/revier-provenance.js');
const { normalizeRevierSettings, exportRevierKml, importRevierKml, importRevierBoundary } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');
const source = regionalSource(MUENSTER), meta = regionalIndex(MUENSTER);
const pages = [0, 1].map(n => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', MUENSTER, n + '.json')));
const entries = pages.flatMap(buffer => JSON.parse(buffer));
const excluded = ['O_30', 'O_7', 'W_25']; // Both occurrences of O_30 are excluded.
const profile = { country: 'DE', region: 'NW' };
const proof = featureId => ({ sourceId: MUENSTER, featureId, datasetDate: '2026-10-14',
  fetchedAt: '2026-12-30T14:49:03.768Z', changed: false });
const key = id => 'official:' + MUENSTER + ':' + id;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('Münster preserves the classified jagd01 outlines, codes and original positions across both pages', () => {
  assert.equal(MUENSTER, 'de-nw-muenster-jagdbezirke-20261014');
  assert.equal(meta.fetchedAt, proof('A_1').fetchedAt);
  assert.deepEqual(meta.pages, [
    { bytes: 1105470, sha256: '923f5328d3873dffccb8c10ff82e4b459b9a33c0cded3bc20f1052d2033bb4cc', count: 52, positions: 28862, ready: 52 },
    { bytes: 795246, sha256: '1c56d20c33fb5752abd0fffffa45099811ba95bb856d833f6ff0a08ddcdfa382', count: 34, positions: 20773, ready: 34 },
  ]);
  for (const [i, page] of pages.entries()) {
    assert.equal(page.length, meta.pages[i].bytes);
    assert.equal(sha(page), meta.pages[i].sha256);
    assert.equal(JSON.parse(page).length, meta.pages[i].count);
  }
  const ids = entries.map(e => e.id);
  assert.equal(ids.length, 86);
  assert.equal(new Set(ids).size, 86);
  assert.deepEqual(meta.ids, ids);
  assert.deepEqual(meta.blocked, ids);
  assert.deepEqual(ids, [...ids].sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(2)) - Number(b.slice(2))));
  for (const id of excluded) assert.ok(!ids.includes(id));
  const groups = {}, originals = [];
  for (const entry of entries) {
    const { id, name, kind, geometry } = entry;
    assert.deepEqual(Object.keys(entry).sort(), ['geometry', 'id', 'kind', 'name']);
    assert.match(id, /^[AOSW]_[1-9]\d?$/);
    assert.match(name, /^[AOSW]_[1-9]\d? · (Eigenjagd|Jagd|Jagd-Bogen)$/);
    const [code, label] = name.split(' · ');
    assert.equal(code, id);
    assert.equal(kind, 'reference-area');
    assert.equal(isRegionalReference(MUENSTER, id), true);
    assert.equal(isDrawableRegionalReference(MUENSTER, id), true);
    assert.equal(regionalTerritoryId(MUENSTER, id), false);
    const group = groups[label] ||= { count: 0, positions: 0 };
    group.count++;
    assert.ok(['Polygon', 'MultiPolygon'].includes(geometry.type));
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const polygon of polygons) for (const ring of polygon) {
      assert.deepEqual(ring.at(-1), ring[0]);
      group.positions += ring.length;
      for (const point of ring) {
        assert.equal(point.length, 2);
        const [x, y] = point;
        assert.ok(x > 7.35 && x < 7.92 && y > 51.75 && y < 52.2);
      }
    }
    originals.push([id, label, sha(JSON.stringify(geometry))]);
  }
  assert.deepEqual(groups, {
    Eigenjagd: { count: 45, positions: 19664 }, Jagd: { count: 14, positions: 10011 },
    'Jagd-Bogen': { count: 27, positions: 19960 },
  });
  // SHA-256 of the filtered WFS triples in natural code order, independently of archive metadata.
  assert.equal(sha(JSON.stringify(originals)), 'd10b63a0be38dd1af024bbcfed195c70d42f7de8dc4dd36e10ac5a094e523e6e');
});

test('Münster is a separate NRW orientation layer with a dataset revision and linked credit', () => {
  const url = 'https://opendata.stadt-muenster.de/dataset/jagdbezirke-der-stadt-m%C3%BCnster';
  const licenseUrl = 'https://www.govdata.de/dl-de/by-2-0';
  const license = 'Datenlizenz Deutschland – Namensnennung – Version 2.0';
  const title = 'Stadt Münster · Jagdbezirke';
  const attribution = title + ' · Daten geändert durch Jagdlatein · dl-de/by-2-0';
  assert.deepEqual([source.country, source.region, source.area, source.title], ['DE', 'NW', 'Stadt Münster · Orientierung', title]);
  assert.equal(source.referenceOnly, true);
  assert.equal(source.partial, true);
  assert.equal(source.datasetDate, '2026-10-14');
  assert.equal(getRevierBoundaryDateLabel(MUENSTER), 'Datensatzrevision');
  assert.deepEqual([source.url, source.attribution, source.license, source.licenseUrl], [url, attribution, license, licenseUrl]);
  assert.match(source.notice, /Grenzstand unbekannt.*überlappen.*Keine Revierübernahme.*Jagdrechten/);
  for (const marker of ['86 von 90', 'jagd01', ...excluded]) assert.ok(source.description.includes(marker), marker);
  const coverage = getRevierCoverage('DE', 'NW', MUENSTER).boundary;
  assert.equal(coverage.url, url);
  assert.match(coverage.label, /Orientierung/);
  assert.match(getRevierCoverage('DE', 'NW').boundary.label, /Wesel/);
  assert.notEqual(getRevierCoverage('CH', 'NW', MUENSTER).boundary.url, url);
  assert.equal(getRevierBoundaryNotices(proof('A_1')).attribution, attribution);
  assert.deepEqual(getRevierMapRequiredCredits(entries.map(e => proof(e.id))),
    [{ sourceId: MUENSTER, text: attribution, url, license, licenseUrl }]);
});

test('Only a complete, verified pair of Münster pages produces 86 references and no territory choices', async t => {
  const accountKey = '11111111-1111-4111-8111-111111111111';
  let live = true, corruptSecond = false;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const i = input.endsWith('&page=0') ? 0 : 1;
    assert.equal(input, '/api/revier/boundaries/regional?source=' + MUENSTER + '&page=' + i);
    assert.equal(options.headers['x-jagdlatein-account-generation'], accountKey);
    const content = Buffer.from(pages[i]);
    if (corruptSecond && i === 1) content[0] ^= 1;
    return new Response(content, { headers: { 'content-type': 'application/json', 'x-jagdlatein-account-generation': accountKey } });
  });
  const read = () => readRegionalMap({ sourceId: MUENSTER, accountKey, signal: new AbortController().signal,
    current: () => live, owner: () => live, block: assert.fail, progress: () => {} });
  const data = await read(), context = { ...profile, accountKey };
  assert.equal(normalizeRevierMapBoundaries(data, context), data);
  assert.equal(normalizeRevierMapBoundaries(structuredClone(data), context), null);
  assert.deepEqual(data.completeness, { numberMatched: 86, numberReturned: 86, featureCount: 86, complete: true,
    territories: 0, protectedAreas: 0, referenceAreas: 86, ready: 86, unsupported: 0 });
  assert.deepEqual(territorySearchRows(data, []), []);
  const google = createRevierGoogleFeatures(data.entries.map(e => ({ key: key(e.id), role: 'reference', geometry: e.boundary })));
  assert.equal(google.geojson.features.length, 86);
  for (const [i, feature] of google.geojson.features.entries()) {
    const { id, geometry, name } = entries[i], entry = data.entries[i];
    assert.deepEqual([entry.id, entry.name, entry.status, entry.kind], [id, name, 'ready', 'reference-area']);
    assert.deepEqual(entry.boundarySource, proof(id));
    assert.deepEqual(entry.boundary, geometry);
    assert.match(entry.message, /Keine Übernahme/);
    assert.equal(google.lookup.get(feature.id).key, key(id));
    assert.deepEqual(feature.properties, { role: 'reference' });
    assert.deepEqual(feature.geometry, geometry);
  }
  corruptSecond = true;
  await assert.rejects(read(), /nicht vollständig geprüft/);
  live = false;
  assert.equal(normalizeRevierMapBoundaries(data, context), null);
});

test('Münster codes cannot be repurposed as personal, official or protected features', () => {
  const roles = ['active', 'own', 'official', 'protected'];
  const reject = (id, role, geometry) => assert.throws(() => createRevierGoogleFeatures([{ key: key(id), role, geometry }]),
    /Ungültige Kartenebene/, id + ' ' + role);
  for (const { id, geometry } of entries) {
    for (const role of roles) reject(id, role, geometry);
  }
  for (const id of [...excluded, 'O_30:1', 'A_1:2', 'A_01', 'A_1 ', 'a_1', 'A 1', 'A_1 · Jagd', '1', '']) {
    assert.equal(isRegionalReference(MUENSTER, id), false);
    assert.equal(isDrawableRegionalReference(MUENSTER, id), false);
    assert.equal(regionalTerritoryId(MUENSTER, id), false);
    assert.equal(normalizeRevierBoundarySource(proof(id)), null);
    for (const role of [...roles, 'reference']) reject(id, role, entries[0].geometry);
  }
});

test('Map provenance never authorizes Münster adoption, including edited or regionless KML', () => {
  const own = { ...profile, id: 'one', name: 'Test', facilities: [], observations: [],
    boundary: { type: 'Polygon', coordinates: [[[7, 51], [7.01, 51], [7, 51.01], [7, 51]]] } };
  const settings = area => normalizeRevierSettings({ version: 1, activeId: area.id, territories: [area],
    channels: { email: false, push: false } });
  const kml = exportRevierKml(own);
  assert.ok(settings(own));
  assert.deepEqual(importRevierKml(kml).boundary, own.boundary);
  assert.deepEqual(importRevierBoundary(kml, 'kml'), own.boundary);
  for (const { id, geometry } of entries) {
    assert.deepEqual(normalizeRevierBoundarySource(proof(id)), proof(id));
    for (const changed of [false, true]) {
      const boundarySource = { ...proof(id), changed };
      const area = { ...own, boundary: geometry, boundarySource };
      assert.equal(normalizeRevierBoundarySource(boundarySource, profile), null);
      assert.equal(normalizeRevierDocumentSource(boundarySource), null);
      assert.equal(normalizeRevierDocumentSource(boundarySource, {}), null);
      assert.equal(settings(area), null);
      assert.throws(() => mergeRevierBoundary(own, area), /Grenzquelle/);
      assert.throws(() => exportRevierKml(area), /Herkunftsangabe/);
      const encoded = JSON.stringify(boundarySource).replaceAll('"', '&quot;');
      const forged = kml.replace('</ExtendedData>', '<Data name="jagdlateinBoundarySource"><value>' +
        encoded + '</value></Data></ExtendedData>');
      assert.notEqual(forged, kml);
      assert.throws(() => importRevierKml(forged), /Quellenangaben/);
      assert.throws(() => importRevierBoundary(forged, 'kml'), /Quellenangaben/);
    }
  }
});

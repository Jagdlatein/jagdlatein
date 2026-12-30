// Public archive only. The WFS comparison is pinned below, with no live requests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { HERNE, regionalSource, regionalIndex, regionalTerritoryId, isRegionalReference,
  isDrawableRegionalReference } = load('lib/revier-regional-sources.js');
const { readRegionalMap } = load('lib/revier-regional-pages.js');
const { normalizeRevierMapBoundaries } = load('lib/revier-map-boundaries.js');
const { boundaryHits } = load('lib/revier-boundary-hits.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { territorySearchRows } = load('lib/revier-territory-search.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { getRevierMapRequiredCredits } = load('lib/revier-map-credits.js');
const { normalizeRevierBoundarySource, normalizeRevierDocumentSource } = load('lib/revier-provenance.js');
const { normalizeRevierSettings, exportRevierKml, importRevierKml, importRevierBoundary } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');

const sourceId = 'de-nw-herne-jagdbezirke-20261230';
const fetchedAt = '2026-12-30T16:59:39.842Z';
const source = regionalSource(HERNE), meta = regionalIndex(HERNE);
const buffer = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', sourceId, '0.json'));
const entries = JSON.parse(buffer);
const profile = { country: 'DE', region: 'NW' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const key = id => 'official:' + sourceId + ':' + id;
const proof = featureId => ({ sourceId, featureId, datasetDate: '2026-12-30', fetchedAt, changed: false });

test('Herne retains both district outlines and all 22 separate befriedete Bezirke from the three WFS layers', () => {
  assert.equal(HERNE, sourceId);
  assert.equal(meta.fetchedAt, fetchedAt);
  const hash = '57e6db3248d08bcbbc09f28cfef3f1a826411a1c2e455fdb303eb5093bfdf85b';
  assert.equal(sha(buffer), hash);
  assert.equal(buffer.length, 156651);
  assert.deepEqual(meta.pages, [{ bytes: 156651, sha256: hash, count: 24, positions: 4005, ready: 24 }]);
  // Hash JSON pairs [original gml:id, WGS84 ring] in each WFS response's order.
  // Computed independently from EPSG:25832 GML, PROJ ETRS89 to WGS 84 (1), reversed winding.
  const layers = [
    ['jagdbezirk', [3], 2716, 61, 'af576f2ad0bc6f251441a78f5f0270ff708a96d50753bb8bd3235be8190b3365'],
    ['eigenjagdbezirkrvr', [1], 204, 0, 'cfa1bbd6cd3a4957540787f7637579ee3ebfe95d3cd1bab685c7dfcf8451e5c9'],
    ['befriedete_bezirke', [62, 59, 60, 61, 63, 65, 66, 57, 54, 55, 58, 51, 52, 53, 69, 70, 71, 72, 67, 49, 56, 73],
      1085, 37, 'b0e1f81d067b8e1d09ff5f55443cd2878a9ff210e7d7bb4a0b761002ba74d7cf'],
  ];
  let offset = 0;
  for (const [layer, numbers, positions, repeats, digest] of layers) {
    let total = 0, duplicate = 0;
    const pairs = numbers.map(number => {
      const row = entries[offset++], id = layer.replace('_', '-') + '-' + number;
      assert.deepEqual(Object.keys(row).sort(), ['geometry', 'id', 'kind', 'name']);
      assert.equal(row.id, id);
      assert.equal(row.name, layer === 'jagdbezirk' ? 'Gemeinschaftlicher Jagdbezirk Herne'
        : layer === 'eigenjagdbezirkrvr' ? 'Eigenjagdbezirk RVR · Resser Wald' : 'Befriedeter Bezirk · Objekt ' + number);
      assert.equal(row.kind, 'reference-area');
      assert.equal(row.geometry.type, 'Polygon');
      assert.equal(row.geometry.coordinates.length, 1);
      const [ring] = row.geometry.coordinates;
      assert.deepEqual(ring[0], ring.at(-1));
      total += ring.length;
      ring.forEach((point, i) => {
        const [x, y] = point;
        assert.ok(point.length === 2 && x > 7.12 && x < 7.30 && y > 51.50 && y < 51.58);
        if (i && x === ring[i - 1][0] && y === ring[i - 1][1]) duplicate++;
      });
      return [layer + '.' + number, ring];
    });
    assert.equal(total, positions);
    assert.equal(duplicate, repeats);
    assert.equal(sha(JSON.stringify(pairs)), digest);
  }
  assert.equal(offset, entries.length);
  assert.deepEqual(meta.ids, entries.map(row => row.id));
  assert.deepEqual(meta.blocked, meta.ids);
});

test('Herne has separate NRW orientation metadata and one linked municipal credit', () => {
  assert.deepEqual([source.country, source.region, source.area], ['DE', 'NW', 'Stadt Herne · Orientierung']);
  assert.equal(source.partial, true);
  assert.equal(source.referenceOnly, true);
  assert.equal(source.datasetDate, '2026-12-30');
  assert.equal(source.dateLabel, 'Abrufstand');
  assert.equal(source.url, 'https://geodaten.herne.de/geoserver/jagd/jagdbezirke?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetCapabilities');
  assert.match(source.notice, /überlappende Jagdbezirke.*22 befriedete Bezirke.*Orientierung/);
  assert.equal(source.licenseUrl, 'https://www.govdata.de/dl-de/zero-2-0');
  assert.match(source.license, /Zero.*2\.0/);
  assert.match(source.attribution, /Stadt Herne/);
  const coverage = getRevierCoverage('DE', 'NW', HERNE).boundary;
  assert.equal(coverage.url, source.url);
  assert.match(coverage.label, /Herne.*Orientierung/);
  assert.match(getRevierCoverage('DE', 'NW').boundary.label, /Wesel/);
  assert.deepEqual(getRevierMapRequiredCredits(entries.map(row => proof(row.id))),
    [{ sourceId, text: source.attribution, url: source.url, license: source.license, licenseUrl: source.licenseUrl }]);
});

test('Herne shows all overlaps as references without offering any territory choices', async t => {
  const accountKey = '11111111-1111-4111-8111-111111111111';
  const generation = 'x-jagdlatein-account-generation';
  let live = true, corrupt = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/revier/boundaries/regional?source=' + sourceId + '&page=0');
    assert.equal(options.headers[generation], accountKey);
    const body = Buffer.from(buffer);
    if (corrupt) body[0] ^= 1;
    return new Response(body, { headers: { 'content-type': 'application/json', [generation]: accountKey } });
  });
  const read = () => readRegionalMap({ sourceId, accountKey, signal: new AbortController().signal,
    current: () => live, owner: () => live, block: assert.fail, progress: () => {} });
  const data = await read(), context = { ...profile, accountKey };
  assert.equal(normalizeRevierMapBoundaries(data, context), data);
  assert.equal(normalizeRevierMapBoundaries(structuredClone(data), context), null);
  assert.deepEqual(data.completeness, { numberMatched: 24, numberReturned: 24, featureCount: 24, complete: true,
    territories: 0, protectedAreas: 0, referenceAreas: 24, ready: 24, unsupported: 0 });
  assert.deepEqual(territorySearchRows(data, []), []);
  const hits = point => boundaryHits(data.entries, point).map(row => row.id);
  assert.deepEqual(hits([7.1314426, 51.5500568]), ['jagdbezirk-3', 'eigenjagdbezirkrvr-1']);
  assert.deepEqual(hits([7.1502891, 51.5098877]), ['jagdbezirk-3', 'befriedete-bezirke-62']);
  assert.deepEqual(hits([7.1464116, 51.5563088]), ['befriedete-bezirke-71']);
  const google = createRevierGoogleFeatures(data.entries.map(e => ({ key: key(e.id), role: 'reference', geometry: e.boundary })));
  assert.equal(google.geojson.features.length, 24);
  for (const [i, row] of data.entries.entries()) {
    const { id, name, geometry } = entries[i], feature = google.geojson.features[i];
    assert.deepEqual([row.id, row.name, row.status, row.kind], [id, name, 'ready', 'reference-area']);
    assert.deepEqual(row.boundarySource, proof(id));
    assert.match(row.message, /Keine Übernahme/);
    assert.equal(google.lookup.get(feature.id).key, key(id));
    assert.deepEqual(feature.properties, { role: 'reference' });
    assert.deepEqual(feature.geometry, geometry);
  }
  corrupt = true;
  await assert.rejects(read(), /nicht vollständig geprüft/);
  live = false;
  assert.equal(normalizeRevierMapBoundaries(data, context), null);
});

test('Herne technical IDs cannot be relabelled as hunting rights, copied or imported as personal boundaries', () => {
  const own = { ...profile, id: 'one', name: 'Test', facilities: [], observations: [],
    boundary: { type: 'Polygon', coordinates: [[[7, 51], [7.01, 51], [7, 51.01], [7, 51]]] } };
  const settings = area => normalizeRevierSettings({ version: 1, activeId: area.id, territories: [area],
    channels: { email: false, push: false } });
  const kml = exportRevierKml(own);
  assert.ok(settings(own));
  assert.deepEqual(importRevierKml(kml).boundary, own.boundary);
  for (const { id, geometry } of entries) {
    assert.equal(isRegionalReference(HERNE, id), true);
    assert.equal(isDrawableRegionalReference(HERNE, id), true);
    assert.equal(regionalTerritoryId(HERNE, id), false);
    assert.deepEqual(normalizeRevierBoundarySource(proof(id)), proof(id));
    for (const role of ['own', 'active', 'official', 'protected']) {
      assert.throws(() => createRevierGoogleFeatures([{ key: key(id), role, geometry }]), /Ungültige Kartenebene/);
    }
    for (const changed of [false, true]) {
      const boundarySource = { ...proof(id), changed };
      const area = { ...own, boundary: geometry, boundarySource };
      assert.equal(normalizeRevierBoundarySource(boundarySource, profile), null);
      assert.equal(normalizeRevierDocumentSource(boundarySource), null);
      assert.equal(settings(area), null);
      assert.throws(() => mergeRevierBoundary(own, area), /Grenzquelle/);
      assert.throws(() => exportRevierKml(area), /Herkunftsangabe/);
      const forged = kml.replace('</ExtendedData>', '<Data name="jagdlateinBoundarySource"><value>' +
        JSON.stringify(boundarySource).replaceAll('"', '&quot;') + '</value></Data></ExtendedData>');
      assert.throws(() => importRevierBoundary(forged, 'kml'), /Quellenangaben/);
    }
  }
  for (const id of ['3', 'jagdbezirk.3', 'jagdbezirk-03', 'eigenjagdbezirkrvr-3', 'befriedete-bezirke-50', 'jagdbezirk-3:1']) {
    assert.equal(isRegionalReference(HERNE, id), false);
    assert.equal(regionalTerritoryId(HERNE, id), false);
    assert.equal(normalizeRevierBoundarySource(proof(id)), null);
    assert.throws(() => createRevierGoogleFeatures([{ key: key(id), role: 'reference',
      geometry: entries[0].geometry }]), /Ungültige Kartenebene/);
  }
});

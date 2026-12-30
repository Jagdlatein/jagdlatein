// Local public archive, synthetic settings and a canvas double. No live requests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const load = createLoader();
const { ESSEN, regionalSource, regionalIndex, regionalTerritoryId, isRegionalReference } = load('lib/revier-regional-sources.js');
const { readRegionalMap } = load('lib/revier-regional-pages.js');
const { normalizeRevierMapBoundaries } = load('lib/revier-map-boundaries.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { getRevierMapRequiredCredits } = load('lib/revier-map-credits.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { normalizeRevierBoundarySource, getRevierBoundaryDateLabel, getRevierBoundaryNotices } = load('lib/revier-provenance.js');
const { normalizeRevierSettings, exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');
const source = regionalSource(ESSEN), meta = regionalIndex(ESSEN);
const page = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', ESSEN, '0.json'));
const entries = JSON.parse(page), blocked = ['103', '123', '3535'];
const profile = { country: 'DE', region: 'NW' };
const url = 'https://opendata.essen.de/dataset/jagdbezirkskarte-der-stadt-essen';
const licenseUrl = 'https://www.govdata.de/dl-de/by-2-0';
const title = 'Stadt Essen · Jagdbezirkskarte';
const attribution = title + ' · Daten geändert durch Jagdlatein · dl-de/by-2-0';
const proof = featureId => ({ sourceId: ESSEN, featureId, datasetDate: '2026-04-02', fetchedAt: meta.fetchedAt, changed: false });
const territory = entry => ({ ...profile, id: 'one', name: entry.name, boundary: entry.geometry,
  boundarySource: proof(entry.id), facilities: [], observations: [] });
const settings = area => normalizeRevierSettings({ version: 1, activeId: area.id, territories: [area], channels: { email: false, push: false } });
const key = id => 'official:' + ESSEN + ':' + id;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('Essen preserves the 41 original ID/label pairs, 38 exact rings and all four consecutive duplicates', () => {
  assert.equal(ESSEN, 'de-nw-essen-jagdbezirke-20260402');
  assert.equal(meta.fetchedAt, '2026-12-30T14:23:46.812Z');
  assert.equal(meta.pages.length, 1);
  assert.equal(meta.pages[0].sha256, '771b083e6a3b6512e04945e4a6a662cd0e4bd1317b3ae5a4cf8b1d410548d138');
  assert.equal(digest(page), meta.pages[0].sha256);
  assert.equal(page.length, meta.pages[0].bytes);
  assert.deepEqual(meta.ids, entries.map(e => e.id));
  assert.equal(new Set(meta.ids).size, 41);
  assert.deepEqual(meta.blocked, blocked);
  const sorted = [...entries].sort((a, b) => Number(a.id) - Number(b.id));
  const lengths = [], repeats = [], xy = createHash('sha256'), pair = Buffer.alloc(16);
  for (const { id, name, geometry, kind } of sorted) {
    assert.equal(typeof id, 'string');
    assert.match(id, /^[1-9]\d*$/);
    assert.match(name, /^Jagdbezirk .+$/);
    assert.equal(kind, 'territory');
    assert.equal(isRegionalReference(ESSEN, id), false);
    assert.equal(regionalTerritoryId(ESSEN, id), !blocked.includes(id));
    if (blocked.includes(id)) {
      assert.equal(geometry, null);
      lengths.push([id, null]);
      continue;
    }
    assert.equal(geometry.type, 'MultiPolygon');
    assert.equal(geometry.coordinates.length, 1);
    assert.equal(geometry.coordinates[0].length, 1);
    const ring = geometry.coordinates[0][0];
    assert.deepEqual(ring[0], ring.at(-1));
    lengths.push([id, ring.length]);
    for (const [i, point] of ring.entries()) {
      assert.equal(point.length, 2);
      const [x, y] = point;
      if (i && ring[i-1][0] === x && ring[i-1][1] === y) repeats.push(id);
      pair.writeDoubleBE(x, 0); pair.writeDoubleBE(y, 8); xy.update(pair);
    }
  }
  // Independent comparison of the municipal GeoJSON and the EPSG:4647 Shapefile.
  const originals = sorted.map(e => [e.id, e.name.slice('Jagdbezirk '.length)]);
  assert.equal(digest(JSON.stringify(originals)), '84f0b37a769230aa442921cc1e625802137375a2664af559241e19027e49944a');
  assert.equal(digest(JSON.stringify(lengths)), '2b3c363754b45d0bf1843d31037f2046e913446e91e505fa951c3c18b91c1aa0');
  assert.deepEqual(repeats, ['2525', '3201', '3434', '4403']);
  assert.equal(lengths.reduce((n, [, size]) => n + (size || 0), 0), 32818);
  assert.equal(xy.digest('hex'), '30dab20a874793f1ffee5bec3e2b3844289ab126de2014b38e96135a81ffd126');
});

test('Essen is a separate partial NRW catalogue with a file revision and linked attribution', () => {
  assert.deepEqual([source.country, source.region, source.area, source.partial, source.title], ['DE', 'NW', 'Stadt Essen', true, title]);
  assert.equal(source.datasetDate, '2026-04-02');
  assert.equal(getRevierBoundaryDateLabel(ESSEN), 'Datensatzrevision');
  assert.equal(source.url, url);
  assert.equal(source.licenseUrl, licenseUrl);
  assert.equal(source.license, 'Datenlizenz Deutschland – Namensnennung – Version 2.0');
  assert.equal(source.attribution, attribution);
  assert.match(source.notice, /Grenzstand unbekannt.*Datum betrifft die Datei.*Jagdrechte sind nicht bestätigt/);
  assert.equal(getRevierCoverage('DE', 'NW', ESSEN).boundary.url, url);
  assert.match(getRevierCoverage('DE', 'NW').boundary.label, /Wesel/);
  assert.notEqual(getRevierCoverage('CH', 'NW', ESSEN).boundary.url, url);
  assert.equal(getRevierBoundaryNotices(proof('101')).attribution, attribution);
  assert.deepEqual(getRevierMapRequiredCredits([proof('101'), proof('2424')]),
    [{ sourceId: ESSEN, text: attribution, url, license: source.license, licenseUrl }]);
  const Credit = load('components/RevierDistrictCredit.js').default;
  const html = local('react-dom/server').renderToStaticMarkup(local('react').createElement(Credit, { sourceId: ESSEN }));
  assert.deepEqual([...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m => m.slice(1)), [[url, title], [licenseUrl, 'dl-de/by-2-0']]);
  assert.equal(html.replace(/<[^>]+>/g, ''), attribution);
});

test('Only the complete, verified Essen page supplies the 38 official Google polygons', async t => {
  const accountKey = '11111111-1111-4111-8111-111111111111';
  let current = true, content = page;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    assert.equal(input, '/api/revier/boundaries/regional?source=' + ESSEN + '&page=0');
    assert.equal(options.headers['x-jagdlatein-account-generation'], accountKey);
    return new Response(content, { headers: { 'content-type': 'application/json', 'x-jagdlatein-account-generation': accountKey } });
  });
  const read = () => readRegionalMap({ sourceId: ESSEN, accountKey, signal: new AbortController().signal,
    current: () => current, owner: () => current, block: assert.fail, progress: () => {} });
  const data = await read(), context = { ...profile, accountKey };
  assert.strictEqual(normalizeRevierMapBoundaries(data, context), data);
  assert.equal(normalizeRevierMapBoundaries(structuredClone(data), context), null);
  assert.equal(normalizeRevierMapBoundaries(data, { ...context, region: 'NI' }), null);
  assert.deepEqual(data.completeness, { numberMatched: 41, numberReturned: 41, featureCount: 41, complete: true,
    territories: 41, protectedAreas: 0, referenceAreas: 0, ready: 38, unsupported: 3 });
  const ready = data.entries.filter(e => e.status === 'ready');
  for (const e of data.entries) {
    assert.equal(e.kind, 'territory');
    assert.equal(e.status, blocked.includes(e.id) ? 'unsupported' : 'ready');
    assert.deepEqual(e.boundarySource, e.boundary ? proof(e.id) : null);
    assert.deepEqual(e.boundary, entries.find(row => row.id === e.id).geometry);
  }
  const google = createRevierGoogleFeatures(ready.map(e => ({ key: key(e.id), role: 'official', geometry: e.boundary })));
  assert.equal(google.geojson.features.length, 38);
  for (const [n, feature] of google.geojson.features.entries()) {
    assert.equal(google.lookup.get(feature.id).key, key(ready[n].id));
    assert.equal(feature.properties.role, 'official');
    assert.deepEqual(feature.geometry, ready[n].boundary);
  }
  content = Buffer.from(page); content[0] ^= 1;
  await assert.rejects(read());
  current = false;
  assert.equal(normalizeRevierMapBoundaries(data, context), null);
});

test('A technical Essen ID cannot be replaced by the printed label, a blocked ID, or a different role', () => {
  const area = territory(entries.find(e => e.id === '101'));
  const kml = exportRevierKml(area);
  const roles = ['active', 'own', 'official', 'protected', 'reference'];
  for (const id of ['101', ...blocked, 'I/1', '24', '35 + 36', '0101', '101 ', '101:2', '0', '999999']) {
    for (const role of roles) {
      if (id === '101' && role === 'official') continue;
      assert.throws(() => createRevierGoogleFeatures([{ role, key: key(id), geometry: area.boundary }]), id + ' ' + role);
    }
    if (id === '101') continue;
    assert.equal(regionalTerritoryId(ESSEN, id), false);
    const forged = kml.replace('&quot;featureId&quot;:&quot;101&quot;', '&quot;featureId&quot;:&quot;' + id + '&quot;');
    assert.notEqual(forged, kml);
    assert.throws(() => importRevierKml(forged), /Quellenangaben/);
    assert.throws(() => mergeRevierBoundary(area, importRevierKml(forged)));
  }
  for (const patch of [...blocked.map(featureId => ({ featureId })), { featureId: 101 }, { featureId: 'I/1' },
    { datasetDate: '2026-09-21' }, { fetchedAt: '2026-12-30T14:23:46.813Z' }, { url: 'https://example.invalid' }]) {
    const boundarySource = { ...proof('101'), ...patch };
    const forged = { ...area, boundarySource };
    assert.equal(normalizeRevierBoundarySource(boundarySource, profile), null);
    assert.equal(settings(forged), null);
    assert.throws(() => mergeRevierBoundary(area, forged));
    assert.throws(() => exportRevierKml(forged));
  }
  for (const wrong of [{ country: 'CH', region: 'NW' }, { country: 'DE', region: 'NI' }]) {
    assert.equal(normalizeRevierBoundarySource(area.boundarySource, wrong), null);
    assert.throws(() => mergeRevierBoundary({ ...area, ...wrong }, area));
  }
});

test('KML preserves every eligible Essen outline, including its original order, provenance and changes', () => {
  for (const entry of entries.filter(e => e.geometry)) {
    const area = territory(entry);
    const original = settings(area).territories[0];
    assert.deepEqual(original.boundarySource, proof(entry.id));
    const kml = exportRevierKml(original);
    for (const marker of [attribution, url, licenseUrl, source.license, 'Datensatzrevision 2026-04-02', meta.fetchedAt]) {
      assert.ok(kml.includes(marker), marker);
    }
    const restored = mergeRevierBoundary({ ...profile, boundary: null }, importRevierKml(kml));
    assert.deepEqual(restored.boundarySource, proof(entry.id));
    assert.deepEqual(restored.boundary, entry.geometry);
  }
  const area = territory(entries.find(e => e.id === '2424'));
  const edited = mergeRevierBoundary(area, { boundary: { type: 'Polygon', coordinates: [[[7,51],[7.01,51],[7,51.01],[7,51]]] } });
  assert.deepEqual(edited.boundarySource, { ...proof('2424'), changed: true });
  const kml = exportRevierKml({ ...area, ...edited });
  assert.match(kml, /Bearbeitete Grenzskizze/);
  assert.ok(kml.includes(attribution));
  assert.deepEqual(importRevierKml(kml).boundarySource, edited.boundarySource);
});

test('Organiser PDF verifies origin before drawing the sketch and credit while personal sheets omit both', async t => {
  const { createStandPdf } = load('lib/revier-stand-pdf.js');
  const { createRevierPlan } = load('lib/revier-planning.js');
  const area = territory(entries.find(e => e.id === '101'));
  const plan = { ...createRevierPlan(area.id, '00000000-0000-4000-8000-000000000001'),
    startsAt: '2027-01-12T07:30', endsAt: '2027-01-12T11:00',
    stands: [{ id: '00000000-0000-4000-8000-000000000002', number: 1, name: 'Test', label: '', point: [7, 51.45] }] };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => { if (before) Object.defineProperty(globalThis, 'document', before); else delete globalThis.document; });
  const lines = [], noop = () => {};
  const ctx = { beginPath: noop, fillRect: noop, strokeRect: noop, closePath: noop, moveTo: noop, lineTo: noop,
    fill: noop, stroke: noop, arc: noop, scale: noop,
    measureText: value => ({ width: value.length * parseFloat(ctx.font.split(' ')[1]) * 0.65 }),
    fillText: value => lines.push(value) };
  globalThis.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    return { getContext: () => ctx, toBlob(resolve, type) {
      assert.equal(type, 'image/jpeg');
      resolve(new Blob([Uint8Array.of(255, 216, 255, 217)], { type }));
    } };
  } };
  const pdf = await createStandPdf({ plan, territory: area, standId: null });
  assert.equal(pdf.type, 'application/pdf');
  const text = lines.join(' ');
  for (const marker of ['Übernommene Grenzskizze', attribution, 'Datensatzrevision 2026-04-02 · Objekt 101', source.license, url, licenseUrl]) {
    assert.ok(text.includes(marker), marker);
  }
  for (const forged of [
    { ...area, boundarySource: { ...proof('101'), fetchedAt: '2026-12-30T14:23:46.813Z' } },
    { ...area, region: 'NI' }, { ...area, country: 'CH' },
    ...blocked.map(id => ({ ...area, boundarySource: proof(id) })),
    { id: area.id, name: area.name, boundary: area.boundary, boundarySource: proof('103') },
  ]) await assert.rejects(createStandPdf({ plan, territory: forged, standId: null }));

  lines.length = 0;
  const privateArea = { id: area.id, get boundary() { assert.fail('Personal PDF read the outline'); },
    get boundarySource() { assert.fail('Personal PDF read the origin'); } };
  const personal = await createStandPdf({ plan, territory: privateArea, standId: plan.stands[0].id });
  assert.equal(personal.type, 'application/pdf');
  assert.match(lines.join(' '), /PERSÖNLICHES STANDBLATT/);
  assert.doesNotMatch(lines.join(' '), /Stadt Essen|Grenzskizze|Datensatzrevision/);
});

// Actual SH parser, map and save/export schemas with synthetic input only.
// No live provider, customer account, database, SDK, GPS or notification access.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const SOURCE = 'ch-sh-jagdreviere-20261125';
const PREFIX = 'sh.administrative_einteilungen.jagdreviere.';
const ACCOUNT = '11111111-1111-4111-8111-111111111111', TEAM = '22222222-2222-4222-8222-222222222222';
const STAMP = '2026-12-01T09:30:00.000Z', profile = { country: 'CH', region: 'SH' };
const sourceFields = ['sourceId', 'featureId', 'datasetDate', 'fetchedAt', 'changed'];
const clone = value => structuredClone(value);
const polygon = () => ({ type: 'Polygon', coordinates: [
  [[8.6,47.6,400],[8.6,47.64,401],[8.64,47.64,402],[8.64,47.6,403],[8.6,47.6,400]],
  [[8.61,47.61,410],[8.62,47.61,411],[8.62,47.62,412],[8.61,47.62,413],[8.61,47.61,410]],
] });
const multipart = () => ({ type: 'MultiPolygon', coordinates: [polygon().coordinates,
  [[[8.66,47.6,420],[8.67,47.6,421],[8.67,47.61,422],[8.66,47.61,423],[8.66,47.6,420]]],
] });
function feature(id, geometry = polygon()) {
  const uuid = '10000000-0000-4000-8000-' + String(id).padStart(12, '0');
  return { type: 'Feature', bbox: [8.4,47.5,8.9,47.9], id: PREFIX + uuid, properties: { name: 'Synthetische Fläche ' + id, nummer: String(id), uuid }, geometry };
}
const collection = features => ({ type: 'FeatureCollection', bbox: [8.4,47.5,8.9,47.9], features });
const hits = count => `<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs" numberOfFeatures="${count}"/>`;
function ready() {
  const load = createLoader();
  return { load, registry: load('lib/revier-boundary-sources.js'), server: load('lib/revier-boundaries-server.js'),
    map: load('lib/revier-map-boundaries.js'), provenance: load('lib/revier-provenance.js'),
    core: load('lib/revier-core.js'), team: load('lib/revier-team-core.js'), merge: load('lib/revier-import.js') };
}
function prepared(features = [feature(17), feature(3, multipart())]) {
  const a = ready(), source = a.registry.getRevierBoundarySourceById(SOURCE), raw = collection(features);
  assert.ok(source, 'The reviewed SH source must exist');
  const catalog = a.server.parseOfficialBoundaries(raw, STAMP, source, { count: features.length });
  const body = a.map.createRevierMapBoundaryResponse(catalog, profile); assert.ok(body);
  const client = a.map.normalizeRevierMapBoundaries(clone({ ...body, accountKey: ACCOUNT }), { ...profile, accountKey: ACCOUNT }); assert.ok(client);
  return { ...a, source, raw, catalog, body, client };
}
function territory(entry) {
  return { id: 'synthetic-' + entry.id, name: 'Synthetisches Revier ' + entry.id, ...profile,
    boundary: entry.boundary, boundarySource: entry.boundarySource,
    facilities: [{ id: 'facility', name: 'Synthetische Einrichtung', type: 'hochsitz', position: [8.63,47.63], note: 'Synthetisch & <ohne Adresse>' }],
    observations: [{ id: 'observation', species: 'Rehwild', count: 1, observedAt: STAMP, position: [8.63,47.63], note: 'Synthetische Beobachtung' }] };
}
const settings = entry => ({ version: 1, territories: [territory(entry)], activeId: 'synthetic-' + entry.id, channels: { email: true, push: true } });
function offlineOptions(raw, calls = []) {
  return { now: () => Date.parse(STAMP), fetcher: async (url, options) => {
    calls.push({ url, options });
    const isHits = [...new URL(url).searchParams].some(([key,value]) => key.toLowerCase() === 'resulttype' && value.toLowerCase() === 'hits');
    return new Response(isHits ? hits(raw.features.length) : JSON.stringify(raw), { headers: { 'content-type': isHits ? 'text/xml; subtype=gml/3.1.1; charset=utf-8' : 'application/vnd.geo+json; charset=utf-8' } });
  } };
}

test('SH provenance resolves free-use terms and an explicit metadata date without inventing a CC0 or legal-currentness claim', () => {
  const a = prepared(), record = a.client.entries[0].boundarySource;
  assert.equal(a.source.country, 'CH'); assert.equal(a.source.region, 'SH'); assert.equal(a.source.partial, true);
  assert.equal(a.source.license, 'Freie Nutzung · opendata.swiss');
  assert.equal(a.source.licenseUrl, 'https://opendata.swiss/terms-of-use#terms_open');
  assert.equal(a.source.termsUrl, 'https://sh.ch/CMS/get/file/d29ded58-2747-4cb3-9410-a2d7fc55e0a0');
  assert.equal(a.source.datasetDate, '2026-11-25'); assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE), 'Metadatenstand');
  assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE, 'Quelldatum'), 'Metadatenstand');
  assert.deepEqual(Object.keys(record).sort(), [...sourceFields].sort());
  assert.deepEqual(record, { sourceId: SOURCE, featureId: a.client.entries[0].id, datasetDate: '2026-11-25', fetchedAt: STAMP, changed: false });
  const notices = a.provenance.getRevierBoundaryNotices(record);
  assert.deepEqual(Object.keys(notices).sort(), ['title','url','license','licenseUrl','termsUrl','attribution','description',...sourceFields].sort());
  assert.match(notices.attribution, /Geodaten Kanton Schaffhausen/); assert.doesNotMatch(notices.license, /CC0|CC BY/);
  assert.match(a.provenance.getRevierBoundaryDateNotice(SOURCE), /Stand der Grenzlinien.*nicht bestätigt/);
});

test('SH parser, complete map DTO and current client keep every 3D hole and multipart coordinate and expose unsupported objects without a shape', () => {
  const originals = [feature(17), feature(3, multipart()), feature(9, { type: 'Point', coordinates: [8.63,47.63] })];
  const before = clone(originals), a = prepared(originals); assert.deepEqual(a.raw.features, before);
  assert.deepEqual(a.client.completeness, { numberMatched: 3, numberReturned: 3, featureCount: 3, complete: true, territories: 3, protectedAreas: 0, ready: 2, unsupported: 1 });
  for (const input of before.slice(0,2)) {
    const entry = a.client.entries.find(value => value.id === input.properties.nummer);
    assert.equal(entry.status, 'ready'); assert.deepEqual(entry.boundary, input.geometry);
    assert.equal(entry.boundarySource.sourceId, SOURCE); assert.equal(entry.boundarySource.featureId, input.properties.nummer);
    assert.ok(Object.isFrozen(entry.boundary)); assert.ok(Object.isFrozen(entry.boundary.coordinates)); assert.ok(Object.isFrozen(entry.boundarySource));
  }
  const excluded = a.client.entries.find(value => value.id === '9');
  assert.equal(excluded.status, 'unsupported'); assert.equal(excluded.boundary, null); assert.equal(excluded.boundarySource, null);
  assert.match(a.client.message, /Nicht unterstützte Geometrien bleiben ohne Form/); assert.match(a.client.message, /Keine vollständige DACH-Abdeckung/);
  assert.deepEqual(originals, before);
});

test('Counted SH transport serves map, geometry-free list and explicit detail from the same cached complete catalogue', async () => {
  const a = ready(), raw = collection([feature(17), feature(3, multipart())]), before = clone(raw), calls = [], options = offlineOptions(raw, calls);
  const body = await a.server.getOfficialBoundaryResponse({ ...profile, id: null, mode: 'map' }, options);
  const client = a.map.normalizeRevierMapBoundaries({ ...body, accountKey: ACCOUNT }, { ...profile, accountKey: ACCOUNT });
  const list = await a.server.getOfficialBoundaryResponse({ ...profile, id: null }, options);
  const detail = await a.server.getOfficialBoundaryResponse({ ...profile, id: '3' }, options);
  assert.ok(client); assert.equal(calls.length, 2); assert.ok(list.entries.every(entry => !Object.hasOwn(entry, 'boundary')));
  assert.deepEqual(detail.entry.boundary, multipart()); assert.deepEqual(detail.boundarySource, client.entries.find(entry => entry.id === '3').boundarySource);
  assert.deepEqual(Object.keys(detail.boundarySource).sort(), [...sourceFields].sort()); assert.deepEqual(raw, before);
  for (const call of calls) {
    const url = new URL(call.url); assert.equal(url.hostname, 'wfs.geo.sh.ch'); assert.equal(call.options.redirect, 'error');
    assert.equal(Object.hasOwn(call.options.headers, 'Cookie'), false);
    assert.ok([...url.searchParams].every(([key]) => !['bbox','address','accountkey','latitude','longitude'].includes(key.toLowerCase())));
  }
});

test('SH source geometry and all five provenance fields survive personal settings, shared settings and the actual team-save schema', () => {
  const a = prepared(), input = settings(a.client.entries.find(value => value.id === '3')), before = clone(input);
  const personal = a.core.normalizeRevierSettings(clone(input)); assert.ok(personal);
  const shared = a.team.sharedRevierSettings(clone(personal)); assert.ok(shared);
  assert.deepEqual(personal.channels, { email: true, push: true }); assert.deepEqual(shared.channels, { email: false, push: false });
  for (const normalized of [personal,shared]) {
    assert.deepEqual(normalized.territories[0].boundary, multipart()); assert.deepEqual(normalized.territories[0].boundarySource, input.territories[0].boundarySource);
    assert.deepEqual(normalized.territories[0].facilities, input.territories[0].facilities); assert.deepEqual(normalized.territories[0].observations, input.territories[0].observations);
    assert.deepEqual(a.core.normalizeRevierSettings(JSON.parse(JSON.stringify(normalized))), normalized);
  }
  const operation = a.team.normalizeRevierTeamOperation({ action: 'save_settings', teamId: TEAM, revision: 1, settings: shared });
  assert.ok(operation); assert.deepEqual(operation.settings, shared);
  assert.equal(a.team.normalizeRevierTeamOperation({ action: 'save_settings', teamId: TEAM, revision: 1, settings: personal }), null);
  assert.deepEqual(input, before);
});

test('SH full KML and the real attribution component retain source, free-use proof, cantonal terms and visible metadata-date meaning', () => {
  const a = prepared(), entry = a.client.entries.find(value => value.id === '3'), original = territory(entry), before = clone(original);
  for (const value of [a.core.normalizeRevierSettings(settings(entry)), a.team.sharedRevierSettings(settings(entry))]) {
    const saved = value.territories[0], kml = a.core.exportRevierKml(saved), restored = a.core.importRevierKml(kml);
    assert.deepEqual(restored.boundary, multipart()); assert.deepEqual(restored.boundarySource, entry.boundarySource);
    assert.deepEqual(restored.facilities, original.facilities); assert.deepEqual(restored.observations, original.observations);
    assert.match(kml, /Metadatenstand 2026-11-25/); assert.ok(kml.includes(a.source.url)); assert.ok(kml.includes(a.source.termsUrl));
    assert.ok(kml.includes('Nutzungsnachweis: https://opendata.swiss/terms-of-use#terms_open.')); assert.ok(kml.includes(a.source.license));
    assert.match(kml, /jagdlateinRingReversal/); assert.doesNotMatch(kml, /CC0|CC BY/);
    assert.throws(() => a.core.importRevierBoundary(kml, 'kml'), /Punkteinträge.*vollständigen Jagdlatein-KML-Import/);
    assert.throws(() => a.core.importRevierBoundary(a.core.exportRevierKml({ ...saved, facilities: [], observations: [] }), 'kml'), /Quellen- und Lizenzangaben/);
    const adopted = a.merge.mergeRevierImport(saved, restored); assert.deepEqual(adopted.boundary, saved.boundary); assert.deepEqual(adopted.boundarySource, saved.boundarySource);
  }
  const React = local('react'), Notice = a.load('components/RevierBoundaryNotice.js').default;
  const html = local('react-dom/server').renderToStaticMarkup(React.createElement(Notice, { source: entry.boundarySource }));
  assert.match(html, /Metadatenstand/); assert.match(html, /2026-11-25/); assert.match(html, /Freie Nutzung/);
  assert.ok(html.includes(a.source.licenseUrl)); assert.ok(html.includes(a.source.termsUrl));
  assert.ok(html.indexOf('<details>') > html.indexOf('Metadatenstand')); assert.ok(html.indexOf('<details>') > html.indexOf('nicht bestätigt'));
  assert.doesNotMatch(html, /<details[^>]+open/); assert.deepEqual(original, before);
});

test('Pure GeoJSON preserves SH coordinates and refuses to silently lose imported source metadata', () => {
  const a = prepared(), original = territory(a.client.entries.find(entry => entry.id === '17')), before = clone(original);
  const bare = a.core.importRevierBoundary(JSON.stringify(original.boundary), 'geojson'); assert.deepEqual(bare, polygon());
  const featureValue = { type: 'Feature', properties: {}, geometry: original.boundary };
  assert.deepEqual(a.core.importRevierBoundary(JSON.stringify(featureValue), 'geojson'), polygon());
  const sourced = { ...featureValue, properties: { boundarySource: original.boundarySource } };
  for (const value of [sourced,{ type: 'FeatureCollection', features: [sourced] }]) {
    assert.throws(() => a.core.importRevierBoundary(JSON.stringify(value), 'geojson'), /Quellenangaben.*nicht verloren gehen/);
  }
  assert.deepEqual(original, before);
});

test('Forged SH date roles, extra source fields, wrong accounts and other jurisdictions cannot create a trusted geometry claim', () => {
  const a = prepared(), entry = a.client.entries[0], input = settings(entry);
  const forgedMap = clone({ ...a.body, accountKey: ACCOUNT }); forgedMap.source.dateLabel = 'Geometriestand';
  assert.equal(a.map.normalizeRevierMapBoundaries(forgedMap, { ...profile, accountKey: ACCOUNT }), null);
  assert.equal(a.map.normalizeRevierMapBoundaries({ ...a.body, accountKey: ACCOUNT }, { ...profile, accountKey: TEAM }), null);
  for (const patch of [{ dateLabel: 'Geometriestand' },{ datasetDate: '2026-12-01' },{ fetchedAt: '2026-11-24T12:00:00.000Z' },{ url: 'https://example.invalid' }]) {
    const value = clone(input); value.territories[0].boundarySource = { ...entry.boundarySource, ...patch };
    assert.equal(a.core.normalizeRevierSettings(value), null); assert.equal(a.team.sharedRevierSettings(value), null);
  }
  for (const region of ['ZH','LU','TG','SG']) {
    const value = clone(input); value.territories[0].region = region; assert.equal(a.core.normalizeRevierSettings(value), null);
    assert.equal(a.map.normalizeRevierMapBoundaries({ ...a.body, accountKey: ACCOUNT }, { country: 'CH', region, accountKey: ACCOUNT }), null);
  }
  assert.equal(a.provenance.getRevierBoundaryDateLabel({ sourceId: SOURCE, dateLabel: 'Geometriestand' }), 'Datenstand');
});

test('Repeated-corner and over-8192 SH originals stay listed but unsupported without any partial geometry or individual adoption', async () => {
  const repeated = { type: 'Polygon', coordinates: [[[8.6,47.6],[8.61,47.6],[8.61,47.61],[8.61,47.6],[8.6,47.61],[8.6,47.6]]] };
  const ring = Array.from({ length: 8192 }, (_, i) => [8.6 + Math.cos(i / 8192 * Math.PI * 2) * .01,47.6 + Math.sin(i / 8192 * Math.PI * 2) * .01]); ring.push([...ring[0]]);
  const oversized = { type: 'Polygon', coordinates: [ring] }, originals = [feature(17,repeated),feature(3,oversized)], before = clone(originals), a = prepared(originals);
  assert.deepEqual(a.client.completeness, { numberMatched: 2, numberReturned: 2, featureCount: 2, complete: true, territories: 2, protectedAreas: 0, ready: 0, unsupported: 2 });
  for (const entry of a.client.entries) {
    assert.equal(entry.status, 'unsupported'); assert.equal(entry.boundary, null); assert.equal(entry.boundarySource, null);
    assert.match(entry.message, /nicht vereinfacht oder teilweise übernommen/);
    await assert.rejects(a.server.getOfficialBoundaryResponse({ ...profile, id: entry.id }, offlineOptions(a.raw)), { code: 'REVIER_BOUNDARY_UNSUPPORTED' });
  }
  assert.throws(() => a.core.importRevierBoundary(JSON.stringify(oversized), 'geojson'), /Eckpunkte|8192|gross/);
  assert.throws(() => a.core.exportRevierKml({ name: 'Synthetische Fläche', ...profile, boundary: oversized, facilities: [], observations: [] }), /Eckpunkte|8192/);
  assert.equal(a.map.REVIER_MAP_BOUNDARY_LIMITS.positions, 250000); assert.equal(a.map.REVIER_MAP_BOUNDARY_LIMITS.bytes, 8 * 1024 * 1024);
  assert.deepEqual(originals,before); assert.equal(oversized.coordinates[0].length,8193);
});

test('One-MiB KML cap is retained while a complete SH source boundary round-trips without shortening', () => {
  const a = prepared(), entry = a.client.entries.find(value => value.id === '17'), kml = a.core.exportRevierKml(territory(entry));
  const padded = kml + ' '.repeat(1024 * 1024 - Buffer.byteLength(kml)); assert.equal(Buffer.byteLength(padded),1024 * 1024);
  const restored = a.core.importRevierKml(padded); assert.deepEqual(restored.boundary,polygon()); assert.deepEqual(restored.boundarySource,entry.boundarySource);
  assert.throws(() => a.core.importRevierKml(padded + ' '), /Datei ist zu gross.*1 MiB/);
});

test('Explicit replacement marks a copied SH shape as edited while preserving its origin and free-use terms through another save/export', () => {
  const a = prepared(), original = territory(a.client.entries.find(value => value.id === '17')), before = clone(original);
  const next = { ...original, ...a.merge.mergeRevierBoundary(original,{ boundary: multipart() }) };
  assert.deepEqual(next.boundarySource,{ ...original.boundarySource,changed:true }); assert.deepEqual(next.boundary,multipart());
  const saved = a.core.normalizeRevierSettings({ ...settings(a.client.entries.find(value => value.id === '17')), territories:[next] }); assert.ok(saved);
  const kml = a.core.exportRevierKml(saved.territories[0]), restored = a.core.importRevierKml(kml);
  assert.match(kml,/Bearbeitete Grenzskizze/); assert.ok(kml.includes(a.source.termsUrl)); assert.ok(kml.includes(a.source.licenseUrl));
  assert.deepEqual(restored.boundary,next.boundary); assert.deepEqual(restored.boundarySource,next.boundarySource); assert.deepEqual(original,before);
});

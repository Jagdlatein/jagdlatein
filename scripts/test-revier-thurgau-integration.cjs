// Synthetic address-free geometry and local schema/rendering integration only.
// No real provider, customer, account, database, GPS or notification is accessed.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const SOURCE = 'ch-tg-jagdreviere-20260106';
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const TEAM = '22222222-2222-4222-8222-222222222222';
const STAMP = '2026-11-30T12:00:00.000Z';
const profile = { country: 'CH', region: 'TG' };
const sourceFields = ['sourceId', 'featureId', 'datasetDate', 'fetchedAt', 'changed'];
const clone = value => structuredClone(value);
const polygon = () => ({ type: 'Polygon', coordinates: [
  [[8.8,47.5,400],[8.8,47.54,401],[8.84,47.54,402],[8.84,47.5,403],[8.8,47.5,400]],
  [[8.81,47.51,410],[8.82,47.51,411],[8.82,47.52,412],[8.81,47.52,413],[8.81,47.51,410]],
] });
const multipart = () => ({ type: 'MultiPolygon', coordinates: [polygon().coordinates,
  [[[8.86,47.5,420],[8.87,47.5,421],[8.87,47.51,422],[8.86,47.51,423],[8.86,47.5,420]]],
] });
const feature = (id, geometry = polygon(), name = 'Synthetische Fläche ' + id) => ({
  type: 'Feature', properties: { ogc_fid: String(Number(id) + 100), irnummer: String(id), rname: name }, geometry,
});
const collection = features => ({ type: 'FeatureCollection', name: 'jagdreviere_Layer', numberMatched: features.length, features });
const hits = count => `<?xml version="1.0"?><wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" numberMatched="${count}" numberReturned="0"/>`;
function ready() {
  const load = createLoader();
  return { load, registry: load('lib/revier-boundary-sources.js'), server: load('lib/revier-boundaries-server.js'),
    map: load('lib/revier-map-boundaries.js'), provenance: load('lib/revier-provenance.js'),
    core: load('lib/revier-core.js'), team: load('lib/revier-team-core.js'), merge: load('lib/revier-import.js') };
}
function prepared(features = [feature(17), feature(3, multipart())]) {
  const a = ready(), source = a.registry.getRevierBoundarySourceById(SOURCE), raw = collection(features);
  const catalog = a.server.parseOfficialBoundaries(raw, STAMP, source, { count: features.length });
  const body = a.map.createRevierMapBoundaryResponse(catalog, profile);
  assert.ok(body);
  const client = a.map.normalizeRevierMapBoundaries(clone({ ...body, accountKey: ACCOUNT }), { ...profile, accountKey: ACCOUNT });
  assert.ok(client);
  return { ...a, source, raw, catalog, body, client };
}
function territory(entry) {
  return { id: 'synthetic-' + entry.id, name: 'Synthetisches Revier ' + entry.id, ...profile,
    boundary: entry.boundary, boundarySource: entry.boundarySource,
    facilities: [{ id: 'facility', name: 'Synthetische Einrichtung', type: 'hochsitz', position: [8.83,47.53], note: 'Synthetisch & <ohne Adresse>' }],
    observations: [{ id: 'observation', species: 'Rehwild', count: 1, observedAt: STAMP, position: [8.83,47.53], note: 'Synthetische Beobachtung' }] };
}
const settings = entry => ({ version: 1, territories: [territory(entry)], activeId: 'synthetic-' + entry.id, channels: { email: true, push: true } });
function offlineOptions(raw, calls = []) {
  return { now: () => Date.parse(STAMP), fetcher: async (url, options) => {
    calls.push({ url, options });
    const isHits = new URL(url).searchParams.get('resultType') === 'hits';
    return new Response(isHits ? hits(raw.features.length) : JSON.stringify(raw), { headers: { 'content-type': isHits ? 'text/xml' : 'application/geo+json' } });
  } };
}

test('TG provenance resolves one versioned partial address-free source and calls its catalogue date metadata', () => {
  const a = prepared(), record = a.client.entries[0].boundarySource;
  assert.equal(a.source.country, 'CH'); assert.equal(a.source.region, 'TG'); assert.equal(a.source.partial, true);
  assert.equal(a.source.license, 'CC BY 4.0'); assert.equal(a.source.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert.equal(a.source.datasetDate, '2026-01-06'); assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE), 'Metadatenstand');
  assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE, 'Quelldatum'), 'Metadatenstand');
  assert.deepEqual(Object.keys(record).sort(), [...sourceFields].sort());
  assert.deepEqual(record, { sourceId: SOURCE, featureId: a.client.entries[0].id, datasetDate: '2026-01-06', fetchedAt: STAMP, changed: false });
  const notices = a.provenance.getRevierBoundaryNotices(record);
  assert.deepEqual(Object.keys(notices).sort(), ['title','url','license','licenseUrl','termsUrl','attribution','description',...sourceFields].sort());
  assert.equal(notices.datasetDate, record.datasetDate); assert.equal(notices.fetchedAt, STAMP);
  assert.match(notices.description, /keinen bestätigten Geometriestand/); assert.match(notices.description, /Pachtperiode.*nicht bestätigt/);
  for (const id of ['ch-zh-jagdreviere-20240909','ch-lu-jagdrevx-20241003','de-nw-wesel-jagdbezirke-20261124']) {
    assert.equal(a.provenance.getRevierBoundaryDateLabel(id), 'Datenstand');
    assert.equal(a.provenance.getRevierBoundaryDateLabel(id, 'Quelldatum'), 'Quelldatum');
  }
});

test('Actual TG parser, complete map DTO and current client validator preserve every 3D hole and multipart coordinate', () => {
  const originals = [feature(17), feature(3, multipart()), feature(9, { type: 'Point', coordinates: [8.83,47.53] })];
  const before = clone(originals), a = prepared(originals);
  assert.deepEqual(a.raw.features, before); assert.equal(a.client.entries.length, 3);
  assert.deepEqual(a.client.completeness, { numberMatched: 3, numberReturned: 3, featureCount: 3, complete: true, territories: 3, protectedAreas: 0, ready: 2, unsupported: 1 });
  for (const input of before.slice(0, 2)) {
    const entry = a.client.entries.find(value => value.id === input.properties.irnummer);
    assert.equal(entry.status, 'ready'); assert.deepEqual(entry.boundary, input.geometry);
    assert.equal(entry.boundarySource.sourceId, SOURCE); assert.equal(entry.boundarySource.featureId, entry.id);
    assert.ok(Object.isFrozen(entry.boundary)); assert.ok(Object.isFrozen(entry.boundary.coordinates)); assert.ok(Object.isFrozen(entry.boundarySource));
  }
  const unsupported = a.client.entries.find(value => value.id === '9');
  assert.equal(unsupported.status, 'unsupported'); assert.equal(unsupported.boundary, null); assert.equal(unsupported.boundarySource, null);
  assert.equal(a.map.REVIER_MAP_BOUNDARY_LIMITS.positions, 250000);
  assert.equal(a.map.REVIER_MAP_BOUNDARY_LIMITS.bytes, 8 * 1024 * 1024);
  assert.match(a.client.source.description, /Teilabdeckung/); assert.match(a.client.message, /Keine vollständige DACH-Abdeckung/);
  assert.deepEqual(originals, before);
});

test('Offline provider transport serves map, geometry-free list and explicit detail from the same counted TG catalogue', async () => {
  const a = ready(), raw = collection([feature(17), feature(3, multipart())]), before = clone(raw), calls = [], options = offlineOptions(raw, calls);
  const body = await a.server.getOfficialBoundaryResponse({ ...profile, id: null, mode: 'map' }, options);
  const client = a.map.normalizeRevierMapBoundaries({ ...body, accountKey: ACCOUNT }, { ...profile, accountKey: ACCOUNT });
  const list = await a.server.getOfficialBoundaryResponse({ ...profile, id: null }, options);
  const detail = await a.server.getOfficialBoundaryResponse({ ...profile, id: '3' }, options);
  assert.ok(client); assert.equal(calls.length, 2); assert.ok(list.entries.every(entry => !Object.hasOwn(entry, 'boundary')));
  assert.deepEqual(detail.entry.boundary, multipart()); assert.deepEqual(detail.boundarySource, client.entries.find(entry => entry.id === '3').boundarySource);
  assert.deepEqual(Object.keys(detail.boundarySource).sort(), [...sourceFields].sort()); assert.deepEqual(raw, before);
  for (const call of calls) {
    const url = new URL(call.url); assert.equal(url.hostname, 'ows.geo.tg.ch');
    assert.equal(call.options.redirect, 'error'); assert.equal(Object.hasOwn(call.options.headers, 'Cookie'), false);
    assert.equal(url.searchParams.has('bbox'), false); assert.equal(url.searchParams.has('address'), false);
  }
});

test('Personal settings, shared settings and the real team-save schema retain TG geometry and all five provenance fields', () => {
  const a = prepared(), input = settings(a.client.entries.find(entry => entry.id === '3')), before = clone(input);
  const personal = a.core.normalizeRevierSettings(clone(input)); assert.ok(personal);
  const shared = a.team.sharedRevierSettings(clone(personal)); assert.ok(shared);
  assert.deepEqual(personal.channels, { email: true, push: true }); assert.deepEqual(shared.channels, { email: false, push: false });
  for (const normalized of [personal, shared]) {
    assert.deepEqual(normalized.territories[0].boundary, multipart());
    assert.deepEqual(normalized.territories[0].boundarySource, input.territories[0].boundarySource);
    assert.deepEqual(normalized.territories[0].facilities, input.territories[0].facilities);
    assert.deepEqual(normalized.territories[0].observations, input.territories[0].observations);
    assert.deepEqual(a.core.normalizeRevierSettings(JSON.parse(JSON.stringify(normalized))), normalized);
  }
  const operation = a.team.normalizeRevierTeamOperation({ action: 'save_settings', teamId: TEAM, revision: 1, settings: shared });
  assert.ok(operation); assert.deepEqual(operation.settings, shared);
  assert.equal(a.team.normalizeRevierTeamOperation({ action: 'save_settings', teamId: TEAM, revision: 1, settings: personal }), null);
  assert.deepEqual(input, before);
});

test('Full KML and the actual attribution notice retain source, explicit CC BY URL and metadata-date meaning', () => {
  const a = prepared(), entry = a.client.entries.find(value => value.id === '3'), original = territory(entry), before = clone(original);
  for (const value of [a.core.normalizeRevierSettings(settings(entry)), a.team.sharedRevierSettings(settings(entry))]) {
    const saved = value.territories[0], kml = a.core.exportRevierKml(saved), restored = a.core.importRevierKml(kml);
    assert.deepEqual(restored.boundary, multipart()); assert.deepEqual(restored.boundarySource, entry.boundarySource);
    assert.deepEqual(restored.facilities, original.facilities); assert.deepEqual(restored.observations, original.observations);
    assert.match(kml, /Metadatenstand 2026-01-06/); assert.ok(kml.includes(a.source.url)); assert.ok(kml.includes(a.source.termsUrl));
    assert.ok(kml.includes('Lizenznachweis: https://creativecommons.org/licenses/by/4.0/'));
    assert.match(kml, /jagdlateinRingReversal/); assert.match(kml, /keinen bestätigten Geometriestand/);
    assert.throws(() => a.core.importRevierBoundary(kml, 'kml'), /Punkteinträge.*vollständigen Jagdlatein-KML-Import/);
    const sourcedBoundaryOnly = a.core.exportRevierKml({ ...saved, facilities: [], observations: [] });
    assert.throws(() => a.core.importRevierBoundary(sourcedBoundaryOnly, 'kml'), /Quellen- und Lizenzangaben/);
    const adopted = a.merge.mergeRevierImport(saved, restored); assert.deepEqual(adopted.boundary, saved.boundary); assert.deepEqual(adopted.boundarySource, saved.boundarySource);
  }
  const React = local('react'), Notice = a.load('components/RevierBoundaryNotice.js').default;
  const html = local('react-dom/server').renderToStaticMarkup(React.createElement(Notice, { source: entry.boundarySource }));
  assert.match(html, /Metadatenstand/); assert.match(html, /2026-01-06/); assert.match(html, /CC BY 4.0/);
  assert.ok(html.includes(a.source.licenseUrl)); assert.ok(html.indexOf('<details>') > html.indexOf('Metadatenstand'));
  assert.doesNotMatch(html, /<details[^>]+open/); assert.deepEqual(original, before);
});

test('Pure GeoJSON imports preserve the shape and cannot silently strip TG provenance', () => {
  const a = prepared(), original = territory(a.client.entries.find(entry => entry.id === '17')), before = clone(original);
  const bare = a.core.importRevierBoundary(JSON.stringify(original.boundary), 'geojson'); assert.deepEqual(bare, polygon());
  const featureValue = { type: 'Feature', properties: {}, geometry: original.boundary };
  assert.deepEqual(a.core.importRevierBoundary(JSON.stringify(featureValue), 'geojson'), polygon());
  const sourced = { ...featureValue, properties: { boundarySource: original.boundarySource } };
  for (const value of [sourced, { type: 'FeatureCollection', features: [sourced] }]) {
    assert.throws(() => a.core.importRevierBoundary(JSON.stringify(value), 'geojson'), /Quellenangaben.*nicht verloren gehen/);
  }
  const replacement = a.merge.mergeRevierBoundary(original, { boundary: bare });
  assert.deepEqual(replacement.boundary, original.boundary);
  assert.deepEqual(replacement.boundarySource, { ...original.boundarySource, changed: true });
  assert.equal(original.boundarySource.changed, false); assert.deepEqual(original, before);
});

test('Forged date roles, source fields and other jurisdictions cannot turn a TG metadata date into a geometry claim', () => {
  const a = prepared(), entry = a.client.entries[0], input = settings(entry);
  const forgedMap = clone({ ...a.body, accountKey: ACCOUNT }); forgedMap.source.dateLabel = 'Geometriestand';
  assert.equal(a.map.normalizeRevierMapBoundaries(forgedMap, { ...profile, accountKey: ACCOUNT }), null);
  for (const patch of [{ dateLabel: 'Geometriestand' }, { datasetDate: '2026-11-30' }, { fetchedAt: '2026-01-05T12:00:00.000Z' }, { url: 'https://example.invalid' }]) {
    const value = clone(input); value.territories[0].boundarySource = { ...entry.boundarySource, ...patch };
    assert.equal(a.core.normalizeRevierSettings(value), null); assert.equal(a.team.sharedRevierSettings(value), null);
  }
  for (const region of ['ZH','LU','SG']) {
    const value = clone(input); value.territories[0].region = region;
    assert.equal(a.core.normalizeRevierSettings(value), null);
    assert.equal(a.map.normalizeRevierMapBoundaries({ ...a.body, accountKey: ACCOUNT }, { country: 'CH', region, accountKey: ACCOUNT }), null);
  }
  assert.equal(a.provenance.getRevierBoundaryDateLabel({ sourceId: SOURCE, dateLabel: 'Geometriestand' }), 'Datenstand');
  assert.deepEqual(a.client.entries[0].boundarySource, entry.boundarySource);
});

test('A synthetic TG feature above 8192 positions remains explicitly unsupported rather than clipped or individually adopted', async () => {
  const ring = Array.from({ length: 8192 }, (_, i) => [Number((8.8 + Math.cos(i / 8192 * Math.PI * 2) * .1).toFixed(5)), Number((47.5 + Math.sin(i / 8192 * Math.PI * 2) * .1).toFixed(5))]);
  ring.push([...ring[0]]);
  const geometry = { type: 'Polygon', coordinates: [ring] }, original = clone(geometry), a = prepared([feature(17, geometry)]);
  assert.equal(a.client.completeness.unsupported, 1); assert.equal(a.client.completeness.ready, 0);
  assert.equal(a.client.entries[0].boundary, null); assert.equal(a.client.entries[0].boundarySource, null);
  assert.equal(a.client.entries[0].status, 'unsupported'); assert.match(a.client.entries[0].message, /nicht vereinfacht oder teilweise übernommen/);
  await assert.rejects(a.server.getOfficialBoundaryResponse({ ...profile, id: '17' }, offlineOptions(a.raw)), { code: 'REVIER_BOUNDARY_UNSUPPORTED' });
  assert.throws(() => a.core.exportRevierKml({ name: 'Synthetische Fläche', ...profile, boundary: geometry, facilities: [], observations: [] }), /Eckpunkte|8192/);
  assert.ok(Buffer.byteLength(JSON.stringify(geometry)) < 256 * 1024);
  assert.throws(() => a.core.importRevierBoundary(JSON.stringify(geometry), 'geojson'), /Eckpunkte|8192/);
  assert.deepEqual(geometry, original); assert.equal(geometry.coordinates[0].length, 8193);
  assert.equal(a.map.REVIER_MAP_BOUNDARY_LIMITS.positions, 250000);
});

test('The full KML byte cap accepts exactly one MiB and rejects one extra byte without shortening a TG boundary', () => {
  const a = prepared(), entry = a.client.entries.find(value => value.id === '17'), kml = a.core.exportRevierKml(territory(entry));
  const padded = kml + ' '.repeat(1024 * 1024 - Buffer.byteLength(kml));
  assert.equal(Buffer.byteLength(padded), 1024 * 1024);
  const restored = a.core.importRevierKml(padded); assert.deepEqual(restored.boundary, polygon()); assert.deepEqual(restored.boundarySource, entry.boundarySource);
  assert.throws(() => a.core.importRevierKml(padded + ' '), /Datei ist zu gross.*1 MiB/);
  assert.deepEqual(a.client.entries.find(value => value.id === '17').boundary, polygon());
});

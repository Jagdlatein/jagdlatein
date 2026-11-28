const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { normalizeRevierSettings, EMPTY_REVIER_SETTINGS, importRevierBoundary, importRevierKml, exportRevierKml, boundaryPreview, getRevierBounds } = createLoader()('lib/revier-core.js');
const polygon = { type: 'Polygon', coordinates: [[[8, 47], [9, 47], [9, 48], [8, 48], [8, 47]]] };
const territory = (id = 'revier-1') => ({ id, name: 'Mein Gebiet', country: 'CH', region: 'ZH', boundary: structuredClone(polygon) });
const facility = (id = 'f-1') => ({ id, name: 'Hütte <A> & B', type: 'huette', position: [8.5, 47.5], note: 'Eigener Eintrag.\nKeine Zustandsfreigabe.' });
const observation = (id = 'o-1') => ({ id, species: 'Reh', count: 2, observedAt: '2026-11-28T10:00:00.000Z', position: [8.6, 47.4], note: 'Eigene Beobachtung & keine Prognose.' });
const settings = () => ({ version: 1, territories: [territory()], activeId: 'revier-1', channels: { email: false, push: false } });
const kml = coordinates => `<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${coordinates}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;

test('settings validate all DACH region selections, normalize names and clone/freeze geometry', () => {
  const input = settings(); input.territories[0].name = '  Mein Gebiet  ';
  const value = normalizeRevierSettings(input);
  assert.equal(value.territories[0].name, 'Mein Gebiet');
  assert.notEqual(value.territories[0].boundary, input.territories[0].boundary);
  assert.ok(Object.isFrozen(value) && Object.isFrozen(value.territories) && Object.isFrozen(value.channels));
  assert.ok(Object.isFrozen(value.territories[0].boundary.coordinates[0][0]));
  input.territories[0].boundary.coordinates[0][0][0] = 100;
  assert.equal(value.territories[0].boundary.coordinates[0][0][0], 8);
  for (const country of createLoader()('lib/exam-profile.js').examCountries) for (const region of country.regions) {
    const candidate = settings(); Object.assign(candidate.territories[0], { country: country.code, region: region.code });
    assert.ok(normalizeRevierSettings(candidate));
  }
});

test('empty settings and territories without boundaries remain valid without subscriptions', () => {
  assert.deepEqual(normalizeRevierSettings(EMPTY_REVIER_SETTINGS), EMPTY_REVIER_SETTINGS);
  assert.ok(Object.isFrozen(EMPTY_REVIER_SETTINGS.territories));
  const input = settings(); input.territories[0].boundary = null; input.activeId = null;
  const value = normalizeRevierSettings(input);
  assert.ok(value);
  assert.deepEqual(value.territories[0].facilities, []); assert.deepEqual(value.territories[0].observations, []);
  assert.equal(boundaryPreview(null), null); assert.equal(getRevierBounds(null), null);
});

test('invalid schema, IDs, target regions, channels and excess territories are rejected whole', () => {
  const changes = [v => v.version = 2, v => v.extra = true, v => delete v.channels, v => v.channels.push = 'yes',
    v => v.channels.extra = true, v => v.activeId = 'missing', v => v.activeId = ['revier-1'],
    v => v.territories[0].region = 'BY', v => v.territories[0].country = 'ch', v => v.territories[0].region = 'BUND',
    v => v.territories[0].name = '', v => v.territories[0].name = 'x'.repeat(81), v => v.territories[0].name = 'bad\u0000name',
    v => v.territories[0].id = '../x', v => delete v.territories[0].boundary, v => v.territories[0].extra = true,
    v => v.territories.push(territory()), v => v.territories = Array.from({ length: 11 }, (_, i) => territory(`r-${i}`))];
  for (const change of changes) { const input = settings(); change(input); assert.equal(normalizeRevierSettings(input), null); }
  for (const value of [null, [], 'x', Object.create(settings())]) assert.equal(normalizeRevierSettings(value), null);
  const ten = settings(); ten.territories = Array.from({ length: 10 }, (_, i) => territory(`r-${i}`)); ten.activeId = 'r-9';
  assert.equal(normalizeRevierSettings(ten).territories.length, 10);
});

test('GeoJSON geometry, single Feature and single FeatureCollection import the same complete shape', () => {
  for (const value of [polygon, { type: 'Feature', properties: { name: '<script>' }, geometry: polygon },
    { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: polygon }] }]) {
    assert.deepEqual(importRevierBoundary(JSON.stringify(value), 'geojson'), polygon);
  }
  assert.deepEqual(importRevierBoundary('\uFEFF' + JSON.stringify(polygon), '.JSON'), polygon);
  const height = { type: 'Polygon', coordinates: [polygon.coordinates[0].map(point => [...point, 450])] };
  assert.deepEqual(importRevierBoundary(JSON.stringify(height), 'json'), height);
});

test('ambiguous collections, invalid holes, other geometries and unclosed rings are never simplified', () => {
  for (const value of [{ type: 'FeatureCollection', features: [] }, { type: 'FeatureCollection', features: [polygon, polygon] },
    { type: 'Point', coordinates: [8, 47] },
    { type: 'Polygon', coordinates: [...polygon.coordinates, polygon.coordinates[0]] },
    { type: 'Polygon', coordinates: [polygon.coordinates[0].slice(0, -1)] }, { ...polygon, extra: 1 }]) {
    assert.throws(() => importRevierBoundary(JSON.stringify(value), 'geojson'));
  }
  const multi = { type: 'MultiPolygon', coordinates: [polygon.coordinates] };
  assert.deepEqual(importRevierBoundary(JSON.stringify(multi), 'geojson'), multi);
  assert.throws(() => importRevierBoundary('{', 'json'), /JSON/);
  assert.throws(() => importRevierBoundary('', 'kml'), /leere/);
  assert.throws(() => importRevierBoundary('x', 'kmz'), /KMZ/);
});

test('coordinate bounds, finiteness, dimensions and closed height are enforced', () => {
  for (const first of [[181, 47], [8, 91], ['8', 47], [8], [8, 47, 0, 1], [8, Infinity]]) {
    const shape = structuredClone(polygon); shape.coordinates[0][0] = first;
    const input = settings(); input.territories[0].boundary = shape;
    assert.equal(normalizeRevierSettings(input), null);
  }
  assert.throws(() => importRevierBoundary(kml('8,47,0 9,47,0 9,48,0 8,47,1'), 'kml'), /geschlossen/);
  assert.throws(() => importRevierBoundary(kml('8,47 9,47,0 9,48 8,47'), 'kml'), /Koordinaten/);
});

test('self crossings, repeated vertices, touching edges, backtracking and zero area are rejected', () => {
  const rings = [
    [[8, 47], [9, 48], [8, 48], [9, 47], [8, 47]],
    [[8, 47], [9, 47], [9, 48], [9, 47], [8, 48], [8, 47]],
    [[0, 0], [4, 0], [4, 4], [2, 0], [0, 4], [0, 0]],
    [[0, 0], [4, 0], [2, 0], [2, 4], [0, 4], [0, 0]],
    [[8, 47], [9, 48], [10, 49], [8, 47]],
  ];
  for (const ring of rings) assert.throws(() => importRevierBoundary(JSON.stringify({ type: 'Polygon', coordinates: [ring] }), 'json'));
  const validConcave = { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 4], [2, 2], [0, 4], [0, 0]]] };
  assert.deepEqual(importRevierBoundary(JSON.stringify(validConcave), 'json'), validConcave);
  const clockwise = { type: 'Polygon', coordinates: [[...polygon.coordinates[0]].reverse()] };
  assert.deepEqual(importRevierBoundary(JSON.stringify(clockwise), 'json'), clockwise);
});

test('bounded imports reject large text, many vertices and antimeridian shapes explicitly', () => {
  assert.throws(() => importRevierBoundary(' '.repeat(262144) + '{}', 'json'), /gross/);
  assert.throws(() => importRevierBoundary('ä'.repeat(140000), 'json'), /gross/);
  const ring = Array.from({ length: 1000 }, (_, i) => [8 + Math.cos(i * 2 * Math.PI / 1000), 47 + Math.sin(i * 2 * Math.PI / 1000)]);
  ring.push([...ring[0]]);
  const larger = { type: 'Polygon', coordinates: [ring] };
  assert.deepEqual(importRevierBoundary(JSON.stringify(larger), 'json'), larger);
  assert.throws(() => importRevierBoundary(JSON.stringify({ type: 'Polygon', coordinates: [Array.from({ length: 8193 }, () => [8, 47])] }), 'json'), /viele Eckpunkte/);
  assert.throws(() => importRevierBoundary(kml('179,47 -179,47 -179,48 179,47'), 'kml'), /180/);
});

test('KML import preserves coordinates and altitude; safe local polygon styles are accepted', () => {
  assert.deepEqual(importRevierBoundary(kml('8,47 9,47 9,48 8,48 8,47'), 'kml'), polygon);
  const value = kml('8,47,450 9,47,450 9,48,450 8,48,450 8,47,450')
    .replace('<Document>', '<Document><Style id="boundary"><LineStyle><color>ff00ff00</color></LineStyle></Style>')
    .replace('<Placemark>', '<Placemark><name>A &amp; B</name><styleUrl>#boundary</styleUrl>');
  assert.deepEqual(importRevierBoundary(value, 'kml').coordinates[0][0], [8, 47, 450]);
});

test('unsafe XML, entities, network references and active or unsupported KML elements are rejected', () => {
  const base = kml('8,47 9,47 9,48 8,47');
  for (const value of [
    '<!DOCTYPE kml [<!ENTITY x SYSTEM "file:///private">]>' + base,
    base.replace('<Document>', '<Document><name>&evil;</name>'),
    base.replace('<Document>', '<Document><description><![CDATA[x]]></description>'),
    '<?fetch http://example.invalid?>' + base,
    '<?xml-stylesheet href="https://example.invalid/x"?>' + base,
    '<?xml version="1.0"?><?xml version="1.0"?>' + base,
    base.replace('<Document>', '<Document><NetworkLink><Link><href>https://example.invalid</href></Link></NetworkLink>'),
    base.replace('<Placemark>', '<Placemark><script>alert(1)</script>'),
    base.replace('<Placemark>', '<Placemark onclick="alert(1)">'),
    base.replace('<Placemark>', '<Placemark><styleUrl>https://example.invalid/a</styleUrl>'),
    base.replace('<Polygon>', '<MultiGeometry><MultiGeometry><Polygon>').replace('</Polygon>', '</Polygon></MultiGeometry></MultiGeometry>'),
    base.replace('<outerBoundaryIs>', '<innerBoundaryIs>').replace('</outerBoundaryIs>', '</innerBoundaryIs>'),
    base + base, base.replace('</kml>', ''),
  ]) assert.throws(() => importRevierBoundary(value, 'kml'));
  const grouped = base.replace('<Polygon>', '<MultiGeometry><Polygon>').replace('</Polygon>', '</Polygon></MultiGeometry>');
  assert.deepEqual(importRevierBoundary(grouped, 'kml'), { type: 'MultiPolygon', coordinates: [[[[8, 47], [9, 47], [9, 48], [8, 47]]]] });
});

test('multiple KML polygons and excessive nesting fail without selecting a convenient first polygon', () => {
  const base = kml('8,47 9,47 9,48 8,47');
  const placemark = base.match(/<Placemark>.*<\/Placemark>/)[0];
  assert.throws(() => importRevierBoundary(base.replace('</Document>', placemark + '</Document>'), 'kml'), /genau eine/);
  assert.throws(() => importRevierBoundary('<kml>' + '<Folder>'.repeat(30) + placemark + '</Folder>'.repeat(30) + '</kml>', 'kml'), /verschachtelt/);
});

test('KML export escapes text, declares user-defined boundaries and round trips geometry exactly', () => {
  const input = { ...territory(), name: '<Mein & "Gebiet">\' Zürich' };
  const xml = exportRevierKml(input);
  assert.match(xml, /&lt;Mein &amp; &quot;Gebiet&quot;&gt;&apos; Zürich/);
  assert.doesNotMatch(xml, /<Mein/); assert.match(xml, /keine amtliche Reviergrenze/);
  assert.deepEqual(importRevierBoundary(xml, 'kml'), polygon);
  input.boundary = { type: 'Polygon', coordinates: [polygon.coordinates[0].map(point => [...point, 450])] };
  assert.deepEqual(importRevierBoundary(exportRevierKml(input), 'kml'), input.boundary);
  assert.throws(() => exportRevierKml({ ...territory(), boundary: null }));
});

test('preview has bounded finite SVG points, correct north orientation and exact coordinate bounds', () => {
  const preview = boundaryPreview(polygon);
  assert.equal(preview.viewBox, '0 0 320 200');
  assert.deepEqual(preview.bounds, { west: 8, south: 47, east: 9, north: 48 });
  assert.deepEqual(getRevierBounds(polygon), preview.bounds);
  const points = preview.points.split(' ').map(pair => pair.split(',').map(Number));
  assert.equal(points.length, polygon.coordinates[0].length);
  assert.ok(points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 320 && y >= 0 && y <= 200));
  assert.ok(points[2][1] < points[1][1]); assert.deepEqual(points[0], points.at(-1));
  assert.equal(boundaryPreview({ type: 'Point', coordinates: [8, 47] }), null);
});

test('facility and sighting records normalize without turning them into official facts', () => {
  const input = settings(); Object.assign(input.territories[0], { facilities: [facility()], observations: [observation()] });
  const value = normalizeRevierSettings(input);
  assert.deepEqual(value.territories[0].facilities[0], facility());
  assert.deepEqual(value.territories[0].observations[0], observation());
  assert.ok(Object.isFrozen(value.territories[0].facilities[0].position));
  assert.ok(Object.isFrozen(value.territories[0].observations[0]));
  input.territories[0].observations[0].observedAt = '2024-02-29T10:00:00Z';
  assert.equal(normalizeRevierSettings(input).territories[0].observations[0].observedAt, '2024-02-29T10:00:00.000Z');
});

test('invalid facilities, duplicate IDs, oversized collections and unsafe positions reject whole settings', () => {
  for (const change of [v => v.id = '../x', v => v.name = '', v => v.type = 'automatic-safe',
    v => v.position = [8, Infinity], v => v.position = [8, 91], v => v.position = [8, 47, 0],
    v => v.note = 'x'.repeat(281), v => v.note = '\u0000', v => v.extra = true]) {
    const input = settings(), entry = facility(); change(entry); input.territories[0].facilities = [entry];
    assert.equal(normalizeRevierSettings(input), null);
  }
  for (const entries of [null, [facility(), facility()], Array.from({ length: 51 }, (_, i) => facility(`f-${i}`))]) {
    const input = settings(); input.territories[0].facilities = entries; assert.equal(normalizeRevierSettings(input), null);
  }
  const input = settings(); input.territories[0].facilities = Array.from({ length: 50 }, (_, i) => facility(`f-${i}`));
  assert.equal(normalizeRevierSettings(input).territories[0].facilities.length, 50);
});

test('sightings require real calendar dates, whole positive counts and bounded data', () => {
  for (const change of [v => v.species = '', v => v.species = 'x'.repeat(81), v => v.count = 0, v => v.count = 10001,
    v => v.count = 1.5, v => v.count = '2', v => v.observedAt = '2026-02-30T10:00:00Z',
    v => v.observedAt = '2026-11-28T25:00:00Z', v => v.observedAt = '2026-11-28', v => v.position = [-181, 47],
    v => v.note = 'x'.repeat(281), v => v.extra = true]) {
    const input = settings(), entry = observation(); change(entry); input.territories[0].observations = [entry];
    assert.equal(normalizeRevierSettings(input), null);
  }
  for (const entries of [null, [observation(), observation()], Array.from({ length: 101 }, (_, i) => observation(`o-${i}`))]) {
    const input = settings(); input.territories[0].observations = entries; assert.equal(normalizeRevierSettings(input), null);
  }
  const input = settings(); input.territories[0].observations = Array.from({ length: 100 }, (_, i) => observation(`o-${i}`));
  assert.equal(normalizeRevierSettings(input).territories[0].observations.length, 100);
});

test('full typed KML round trips polygon, facilities and sightings with escaped user text', () => {
  const input = { ...territory(), facilities: [facility()], observations: [{ ...observation(), species: 'Reh & <Tier>', note: 'Text mit " und \' sowie NetworkLink href.' }] };
  const xml = exportRevierKml(input);
  assert.match(xml, /<Point>/); assert.match(xml, /&lt;Tier&gt;/); assert.match(xml, /jagdlateinSchema/);
  assert.doesNotMatch(xml, /<Tier>/);
  assert.deepEqual(importRevierKml(xml), { boundary: polygon, facilities: input.facilities, observations: input.observations });
  assert.throws(() => importRevierBoundary(xml, 'kml'), /Punkteinträge/);
  assert.deepEqual(importRevierKml(kml('8,47 9,47 9,48 8,48 8,47')), { boundary: polygon, facilities: [], observations: [] });
});

test('full KML supports records without a polygon and never fabricates a boundary', () => {
  const input = { ...territory(), boundary: null, facilities: [facility()], observations: [observation()] };
  assert.deepEqual(importRevierKml(exportRevierKml(input)), { boundary: null, facilities: input.facilities, observations: input.observations });
  assert.throws(() => exportRevierKml({ ...territory(), boundary: null }), /keine Fläche/);
});

test('foreign or corrupted point metadata is rejected rather than partially imported', () => {
  const original = exportRevierKml({ ...territory(), facilities: [facility()], observations: [observation()] });
  const mutations = [
    xml => xml.replace('<value>1</value>', '<value>2</value>'),
    xml => xml.replace('name="kind"', 'name="unknown"'),
    xml => xml.replace('<value>facility</value>', '<value>other</value>'),
    xml => xml.replace('<value>huette</value>', '<value>safe</value>'),
    xml => xml.replace('<value>2</value>', '<value>2.5</value>'),
    xml => xml.replace('<value>2026-11-28T10:00:00.000Z</value>', '<value>2026-02-30T10:00:00.000Z</value>'),
    xml => xml.replace('<Data name="type">', '<Data name="id">'),
    xml => xml.replace('<coordinates>8.5,47.5</coordinates>', '<coordinates>8.5,47.5 8.6,47.6</coordinates>'),
    xml => xml.replace('<coordinates>8.5,47.5</coordinates>', '<coordinates>8.5,47.5,450</coordinates>'),
  ];
  for (const mutate of mutations) assert.throws(() => importRevierKml(mutate(original)));
  assert.throws(() => importRevierKml('<kml><Document><Placemark><Point><coordinates>8,47</coordinates></Point></Placemark></Document></kml>'), /vollständigen/);
});

test('full maximum-size collections survive KML round trip without truncation', () => {
  const input = { ...territory(), facilities: Array.from({ length: 50 }, (_, i) => ({ ...facility(`f-${i}`), name: '"'.repeat(80), note: '"'.repeat(280) })),
    observations: Array.from({ length: 100 }, (_, i) => ({ ...observation(`o-${i}`), species: '"'.repeat(80), note: '"'.repeat(280) })) };
  const value = importRevierKml(exportRevierKml(input));
  assert.deepEqual(value.facilities, input.facilities); assert.deepEqual(value.observations, input.observations);
  assert.equal(value.facilities.length, 50); assert.equal(value.observations.length, 100);
  assert.throws(() => importRevierKml(' '.repeat(1024 * 1024) + '<kml/>'), /1 MiB/);
});

test('sparse collections are rejected before they can be saved as misleading partial records', () => {
  for (const key of ['facilities', 'observations']) {
    const input = settings(); input.territories[0][key] = new Array(1);
    assert.equal(normalizeRevierSettings(input), null);
  }
});

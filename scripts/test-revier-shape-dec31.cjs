const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { parseRevierShape } = load('lib/revier-shape.js');
const { validateRevierGeometry } = load('lib/revier-geometry.js');

// Independent WKT1 examples and projected points from pyproj.CRS.to_wkt and
// Transformer.from_crs(4326, code, always_xy=True). No runtime GIS fixtures.
const { square, file, wgs } = require('./helpers/revier-shape-fixture.cjs');
const etrs32 = 'PROJCS["ETRS_1989_UTM_Zone_32N",GEOGCS["GCS_ETRS_1989",DATUM["D_ETRS_1989",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",9.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
const etrs33 = 'PROJCS["ETRS89 / UTM zone 33N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101,AUTHORITY["EPSG","7019"]],AUTHORITY["EPSG","6258"]],PRIMEM["Greenwich",0,AUTHORITY["EPSG","8901"]],UNIT["degree",0.0174532925199433,AUTHORITY["EPSG","9122"]],AUTHORITY["EPSG","4258"]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",15],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1,AUTHORITY["EPSG","9001"]],AXIS["Easting",EAST],AXIS["Northing",NORTH],AUTHORITY["EPSG","25833"]]';
const wgs32 = `PROJCS["WGS_1984_UTM_Zone_32N",${wgs},PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",9.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]`;
const wgs33 = wgs32.replace('32N', '33N').replace('9.0]', '15.0]');
const mercator = `PROJCS["WGS_1984_Web_Mercator_Auxiliary_Sphere",${wgs},PROJECTION["Mercator_Auxiliary_Sphere"],PARAMETER["False_Easting",0.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",0.0],PARAMETER["Standard_Parallel_1",0.0],PARAMETER["Auxiliary_Sphere_Type",0.0],UNIT["Meter",1.0]]`;

test('Read an exact byte view and return the registered frozen WGS 84 geometry', () => {
  const src = file();
  const padded = Buffer.concat([Buffer.alloc(5), src, Buffer.alloc(10)]);
  const geometry = parseRevierShape(padded.subarray(5, 5 + src.length), wgs, 'BW');
  assert.deepEqual(geometry, { type: 'Polygon', coordinates: [square()] });
  assert.equal(validateRevierGeometry(geometry), geometry);
  assert.ok(Object.isFrozen(geometry.coordinates[0][1]));
  assert.deepEqual(padded.subarray(5, 5 + src.length), src);
});

test('Assign holes by containment even if they precede their shells', () => {
  const a = square(), b = square(8.9);
  const hole = square(8.92, 48.12, 0.05).reverse();
  const island = square(8.93, 48.13, 0.02);
  const geometry = parseRevierShape(file([hole, a, b, island]), wgs, 'BW');
  assert.deepEqual(geometry, { type: 'MultiPolygon', coordinates: [[a], [b, hole], [island]] });
});

test('UTM 32N, 33N and ESRI Web Mercator recover independent WGS 84 reference points', () => {
  for (const [prj, region, x, y, lon, lat] of [
    [etrs32, 'BW', 474270.88116109814, 5334363.986336981, 8.654, 48.162],
    [etrs33, 'BY', 383818.50085601944, 5381076.27023006, 13.425, 48.572],
    [wgs32, 'BW', 474270.88116133295, 5334363.986459127, 8.654, 48.162],
    [wgs33, 'BY', 383818.5008570935, 5381076.270352443, 13.425, 48.572],
    [mercator, 'BW', 963358.8733249895, 6133848.303011636, 8.654, 48.162],
    [mercator, 'BY', 1494464.1638996978, 6202548.337216124, 13.425, 48.572],
  ]) {
    const src = file([square(x, y, 300), square(x + 10, y + 10, 80).reverse()]);
    const geometry = parseRevierShape(src, prj.replaceAll(',', ',\n '), region);
    assert.equal(geometry.coordinates.length, 2);
    const [lng, latitude] = geometry.coordinates[0][0];
    assert.ok(Math.abs(lng - lon) < 1e-8 && Math.abs(latitude - lat) < 1e-8);
    assert.deepEqual(geometry.coordinates[0].at(-1), [lng, latitude]);
  }
});

test('Only the fixed ESRI Web Mercator definition and plausible local coordinates are accepted', () => {
  const x = 963358, y = 6133848, src = file([square(x, y, 500)]);
  const gdal = 'PROJCS["WGS 84 / Pseudo-Mercator",GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563,AUTHORITY["EPSG","7030"]],AUTHORITY["EPSG","6326"]],PRIMEM["Greenwich",0,AUTHORITY["EPSG","8901"]],UNIT["degree",0.0174532925199433,AUTHORITY["EPSG","9122"]],AUTHORITY["EPSG","4326"]],PROJECTION["Mercator_1SP"],PARAMETER["central_meridian",0],PARAMETER["scale_factor",1],PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1,AUTHORITY["EPSG","9001"]],AXIS["Easting",EAST],AXIS["Northing",NORTH],EXTENSION["PROJ4","+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs"],AUTHORITY["EPSG","3857"]]';
  for (const prj of [gdal, 'EPSG:3857', mercator.replace('6378137', '6371000'),
    mercator.replace('Auxiliary_Sphere_Type",0', 'Auxiliary_Sphere_Type",1'),
    mercator.replace('Standard_Parallel_1",0', 'Standard_Parallel_1",10'),
    mercator.replace('Meter', 'Foot'), mercator.replace('PROJECTION[', 'EXTENSION["PROJ4","+proj=merc"],PROJECTION['),
  ]) assert.throws(() => parseRevierShape(src, prj, 'BW'), /PRJ/);
  assert.throws(() => parseRevierShape(src, mercator, 'BY'), /Bundesland/);
  for (const [east, north] of [[x + 2 * Math.PI * 6378137, y], [x, 5334000], [x, 6600000]]) {
    assert.throws(() => parseRevierShape(file([square(east, north, 300)]), mercator, 'BW'), /Bundesland/);
  }
});

test('A contact on a diagonal Web Mercator edge is rejected before inverse projection', () => {
  const point = (x, y) => [963358 + x, 6133848 + y];
  const shell = [point(0, 0), point(0, 600), point(600, 600), point(0, 0)];
  const hole = [point(300, 300), point(300, 380), point(220, 320), point(300, 300)];
  assert.throws(() => parseRevierShape(file([shell, hole]), mercator, 'BW'), /berühr|Innenring/);
});

test('Reject missing or conflicting WKT, extensions and mismatched region without echoing input', () => {
  for (const prj of [null, '', 'EPSG:4326', wgs + 'secret', wgs.repeat(70),
    wgs.replace('Greenwich', 'secret'), wgs.replace('0.0]', '1.0]'),
    etrs33.replace('25833', '25832'), etrs33.replace('EAST]', 'WEST]'),
    etrs32.replace('500000.0', '500010.0'), etrs32.replace('9.0]', '15.0]'),
    etrs32.replace('Meter', 'Foot'), etrs32.replace('0.9996', '1.0'),
    etrs32.replace('PROJECTION[', 'EXTENSION["PROJ4","secret"],PROJECTION['),
  ]) {
    assert.throws(() => parseRevierShape(file(), prj, 'BW'), e => /PRJ/.test(e.message) && !/secret/.test(e.message));
  }
  assert.throws(() => parseRevierShape(file(), wgs, 'BY'), /Bundesland/);
  assert.throws(() => parseRevierShape(file(), wgs, 'HE'), /Baden-Württemberg/);
  assert.throws(() => parseRevierShape(file(), etrs32, 'BW'), /Bundesland/);
  assert.throws(() => parseRevierShape(file([square(10.49)]), wgs, 'BW'), /Bundesland/);
  assert.doesNotThrow(() => parseRevierShape(file([square(7.50)]), wgs, 'BW'));
});

test('Reject truncation, invalid headers, trailing bytes and a second record', () => {
  const src = file();
  for (const bytes of [null, src.buffer, src.subarray(0, 143), src.subarray(0, -1), Buffer.concat([src, src.subarray(100)])]) {
    assert.throws(() => parseRevierShape(bytes, wgs, 'BW'), /SHP/);
  }
  const two = Buffer.concat([src, src.subarray(100)]);
  two.writeInt32BE(two.length / 2, 24);
  two.writeInt32BE(2, src.length);
  assert.throws(() => parseRevierShape(two, wgs, 'BW'), /Datensatz/);
  for (const offset of [0, 4, 24, 28, 32, 36, 60, 68, 100, 104, 108, 112, 136, 144, 148, 152]) {
    const bytes = file();
    bytes[offset] ^= 1;
    assert.throws(() => parseRevierShape(bytes, wgs, 'BW'), Error, 'offset ' + offset);
  }
});

test('Keep the original point, ring and polygon limits and validate all part starts', () => {
  for (const start of [-1, 0, 3, 6, 10, 0x7fffffff]) {
    const src = file([square(), square(8.8)]);
    src.writeInt32LE(start, 156);
    assert.throws(() => parseRevierShape(src, wgs, 'BW'), /SHP|geschlossen/);
  }
  const ring = square();
  const atLimit = [...Array(8187).fill(ring[0]), ...ring];
  assert.equal(parseRevierShape(file([atLimit]), wgs, 'BW').coordinates[0].length, 8192);
  assert.throws(() => parseRevierShape(file([[ring[0], ...atLimit]]), wgs, 'BW'), /8192/);
  assert.throws(() => parseRevierShape(file(Array(65).fill(ring)), wgs, 'BW'), /64/);
  assert.throws(() => parseRevierShape(file(Array(33).fill(ring)), wgs, 'BW'), /32/);
});

test('A bad coordinate, malformed shell, touching hole or overlap rejects the whole import', () => {
  for (const rings of [
    [square(), square(NaN)], [square(Infinity)], [square().slice(0, 4)], [square().reverse()],
    [square(), square(8.6).reverse()], [square(), square(8.2, 48.13, 0.02).reverse()],
    [square(), square(8.24)], [square(), square(8.22, 48.12, 0.03)],
    [square(), square(8.22, 48.12, 0.03), square(8.23, 48.13, 0.01).reverse()],
  ]) assert.throws(() => parseRevierShape(file(rings), wgs, 'BW'), Error);
});

test('A UTM hole touching a straight edge must not drift inside during reprojection', () => {
  const shell = square(474270, 5334000, 500);
  const touches = square(474500, 5334000, 50).reverse();
  assert.throws(() => parseRevierShape(file([shell, touches]), etrs32, 'BW'), /berühr|Innenring/);
});

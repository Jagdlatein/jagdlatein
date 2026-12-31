import proj4 from 'proj4';
import { createRevierGeometryBudget, REVIER_GEOMETRY_LIMITS as limits, validateRevierGeometry } from './revier-geometry';
import { getRevierRegionView } from './revier-region-views';

const INVALID = 'Die SHP-Datei ist unvollständig oder beschädigt. Bitte erneut exportieren.';
const SINGLE = 'Bitte genau einen Datensatz als zweidimensionales Polygon exportieren.';
const PROJECTION = 'Bitte eine passende PRJ-Datei im Format WKT1 verwenden (WGS 84, ESRI Web Mercator oder UTM 32N/33N mit ETRS89 oder WGS 84).';
const LOCATION = 'Die Fläche liegt ausserhalb des gewählten Kartenausschnitts. Bitte Bundesland und PRJ-Datei prüfen.';

function check(condition, message = INVALID) {
  if (!condition) throw new Error(message);
}

// Compare complete WKT1 definitions, including datum, units, zone and any authority
// codes. Never send a user-provided projection definition or parameter to proj4.
function wktKey(wkt) {
  return wkt.toLowerCase().split(/([\[\],])/).map(token => token.trim()
    .replace(/^(\d+)\.0+$/, '$1')
    .replace(/^(0\.\d*?[1-9])0+$/, '$1')
    .replace(/^0\.01745329251994329[56]$/, '0.0174532925199433')).join('');
}

const WEB_MERCATOR = '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs';
const projections = new Map();
for (const etrs of [false, true]) {
  const name = etrs ? 'ETRS89' : 'WGS 84';
  const esriName = etrs ? 'ETRS_1989' : 'WGS_1984';
  const datum = etrs ? 'European_Terrestrial_Reference_System_1989' : 'WGS_1984';
  const spheroid = etrs ? 'GRS 1980' : 'WGS 84';
  const radius = etrs ? '6378137,298.257222101' : '6378137,298.257223563';
  const esri = `GEOGCS["GCS_${esriName}",DATUM["D_${esriName}",SPHEROID["${etrs ? 'GRS_1980' : 'WGS_1984'}",${radius}]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]]`;
  if (!etrs) {
    projections.set(wktKey(esri), null);
    // EPSG:3857 in WKT1_ESRI. No GDAL EXTENSION or user-defined sphere.
    const mercator = `PROJCS["WGS_1984_Web_Mercator_Auxiliary_Sphere",${esri},PROJECTION["Mercator_Auxiliary_Sphere"],PARAMETER["False_Easting",0],PARAMETER["False_Northing",0],PARAMETER["Central_Meridian",0],PARAMETER["Standard_Parallel_1",0],PARAMETER["Auxiliary_Sphere_Type",0],UNIT["Meter",1]]`;
    projections.set(wktKey(mercator), WEB_MERCATOR);
  }

  // Common ESRI and GDAL exports use different orders for the same five parameters.
  for (const zone of [32, 33]) {
    const central = zone === 32 ? 9 : 15;
    const definition = `+proj=utm +zone=${zone} +${etrs ? 'ellps=GRS80' : 'datum=WGS84'} +units=m +no_defs`;
    const epsg = (etrs ? 25800 : 32600) + zone;
    const parameters = [
      `PARAMETER["False_Easting",500000],PARAMETER["False_Northing",0],PARAMETER["Central_Meridian",${central}],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0]`,
      `PARAMETER["Latitude_Of_Origin",0],PARAMETER["Central_Meridian",${central}],PARAMETER["Scale_Factor",0.9996],PARAMETER["False_Easting",500000],PARAMETER["False_Northing",0]`,
    ];
    for (const params of parameters) {
      const method = `PROJECTION["Transverse_Mercator"],${params}`;
      projections.set(wktKey(`PROJCS["${esriName}_UTM_Zone_${zone}N",${esri},${method},UNIT["Meter",1]]`), definition);
      for (const degree of [null, 9122, 9102]) {
        const auth = id => degree ? `,AUTHORITY["EPSG","${id}"]` : '';
        const geog = `GEOGCS["${name}",DATUM["${datum}",SPHEROID["${spheroid}",${radius}${auth(etrs ? 7019 : 7030)}]${auth(etrs ? 6258 : 6326)}],PRIMEM["Greenwich",0${auth(8901)}],UNIT["degree",0.0174532925199433${auth(degree)}]${auth(etrs ? 4258 : 4326)}]`;
        if (!etrs) projections.set(wktKey(geog), null);
        for (const axes of ['', ',AXIS["Easting",EAST],AXIS["Northing",NORTH]']) {
          projections.set(wktKey(`PROJCS["${name} / UTM zone ${zone}N",${geog},${method},UNIT["metre",1${auth(9001)}]${axes}${auth(epsg)}]`), definition);
        }
      }
    }
  }
}

function readRings(shp) {
  // ESRI Shapefile Technical Description, main file and Polygon record.
  // Both lengths are in 16-bit words. Only file and record headers use big endian.
  check(shp instanceof Uint8Array && shp.byteLength >= 152);
  check(shp.byteLength <= 152 + 4 * limits.rings + 16 * limits.positions, 'Die SHP-Datei ist zu gross für eine einzelne Revierfläche.');
  const view = new DataView(shp.buffer, shp.byteOffset, shp.byteLength);
  const be = at => view.getInt32(at);
  const le = at => view.getInt32(at, true);
  const number = at => view.getFloat64(at, true);
  check(be(0) === 9994 && le(28) === 1000 && be(24) * 2 === shp.byteLength);
  for (let at = 4; at < 24; at += 4) check(be(at) === 0);
  check(le(32) === 5 && be(100) === 1 && be(104) * 2 === shp.byteLength - 108 && le(108) === 5, SINGLE);
  for (let at = 68; at < 100; at += 8) check(number(at) === 0);
  const parts = le(144), count = le(148);
  check(parts > 0 && parts <= limits.rings, `Die Fläche braucht 1 bis ${limits.rings} Ringe.`);
  check(count >= parts * 4 && count <= limits.positions, `Bitte höchstens ${limits.positions} Punkte und mindestens vier Positionen je Ring verwenden.`);
  const start = 152 + 4 * parts;
  check(start + count * 16 === shp.byteLength && le(152) === 0);
  const rings = [], bounds = [Infinity, Infinity, -Infinity, -Infinity];
  let first = 0;
  for (let part = 0; part < parts; part++) {
    const end = part + 1 === parts ? count : le(152 + 4 * (part + 1));
    check(end >= first + 4 && end <= count);
    const ring = [];
    for (let i = first; i < end; i++) {
      const x = number(start + i * 16), y = number(start + i * 16 + 8);
      check(Number.isFinite(x) && Number.isFinite(y), 'Die SHP-Datei enthält ungültige Koordinaten.');
      bounds[0] = Math.min(bounds[0], x);
      bounds[1] = Math.min(bounds[1], y);
      bounds[2] = Math.max(bounds[2], x);
      bounds[3] = Math.max(bounds[3], y);
      ring.push([x, y]);
    }
    check(ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1], 'Jeder Ring der SHP-Datei muss geschlossen sein.');
    rings.push(ring);
    first = end;
  }
  check(bounds.every((n, i) => n === number(36 + i * 8) && n === number(112 + i * 8)), 'Die Koordinaten passen nicht zum Begrenzungsrahmen der SHP-Datei.');
  return rings;
}

// ESRI winding is defined in source coordinates. Translate near the origin
// before summing products to avoid subtracting large projected coordinates.
function isOuter(ring) {
  const [x, y] = ring[0];
  let area = 0, magnitude = 0;
  for (let i = 1; i < ring.length; i++) {
    const a = (ring[i - 1][0] - x) * (ring[i][1] - y);
    const b = (ring[i][0] - x) * (ring[i - 1][1] - y);
    area += a - b;
    magnitude += Math.abs(a) + Math.abs(b);
  }
  check(Math.abs(area) > Number.EPSILON * magnitude * (ring.length + 4), 'Die Richtung eines Polygonrings ist nicht eindeutig.');
  return area < 0;
}

// Only a candidate assignment. The shared topology validator checks all
// crossings, contacts, overlaps and containment before any geometry is returned.
function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}

function geometry(polygons) {
  return polygons.length === 1
    ? { type: 'Polygon', coordinates: polygons[0] }
    : { type: 'MultiPolygon', coordinates: polygons };
}

export function parseRevierShape(shp, prj, region) {
  check(region === 'BW' || region === 'BY', 'Bitte Baden-Württemberg oder Bayern auswählen.');
  check(typeof prj === 'string' && prj.length <= 8192 && /^[\t\r\n -~]+$/.test(prj), PROJECTION);
  const definition = projections.get(wktKey(prj));
  check(definition !== undefined, PROJECTION);
  const rings = readRings(shp);
  const polygons = [], holes = [];
  for (const ring of rings) {
    if (isOuter(ring)) polygons.push([ring]);
    else holes.push(ring);
  }
  check(polygons.length && polygons.length <= limits.polygons, `Bitte 1 bis ${limits.polygons} Aussenringe im Uhrzeigersinn verwenden.`);
  for (const hole of holes) {
    const parents = polygons.filter(([outer]) => contains(outer, hole[0]));
    check(parents.length === 1, 'Ein Innenring lässt sich keinem eindeutigen Aussenring zuordnen.');
    parents[0].push(hole);
  }

  const view = getRevierRegionView('DE', region);
  const budget = createRevierGeometryBudget();
  if (definition) {
    // Reprojecting just the vertices can hide a contact on a straight edge.
    // Scale by a power of two to fit the planar validator's coordinate range
    // exactly. This temporary topology check shares the final check's budget.
    const webMercator = definition === WEB_MERCATOR;
    const scaled = polygons.map(polygon => polygon.map(ring => ring.map(([x, y]) => {
      if (webMercator) {
        // Union of the two padded views in EPSG:3857, rounded out to metres.
        check(x >= 833782 && x <= 1542889 && y >= 5982976 && y <= 6549088, LOCATION);
        return [x / 131072, y / 131072];
      }
      check(x >= -100000 && x <= 1000000 && y >= 5000000 && y <= 5800000, LOCATION);
      return [x / 65536, y / 65536];
    })));
    validateRevierGeometry(geometry(scaled), budget);
  }
  const transform = definition && proj4(definition, '+proj=longlat +datum=WGS84 +no_defs');
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    if (transform) {
      try { ring[i] = transform.forward(ring[i]); }
      catch { throw new Error(LOCATION); }
    }
    const [lon, lat] = ring[i];
    check(lon >= view.west - 0.02 && lon <= view.east + 0.02 &&
      lat >= view.south - 0.02 && lat <= view.north + 0.02, LOCATION);
  }
  return validateRevierGeometry(geometry(polygons), budget);
}

// No browser, network, provider credentials or private account records.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { CZECH_VIEWS, czechTileUrl, czechInfoUrl, czechMapFeatures, attachCzechMap } =
  createLoader()('lib/revier-czech-map.js');

// Unrounded WGS84 extents from ČÚZK, RÚIAN / VÚSC layer 17, 30 December 2026.
// CC BY 4.0. Derived from the source polygons before camera rounding.
const regions = [
  ['CZ032', 'Plzeňský kraj', 12.400502, 48.941258, 13.840329, 50.104423],
  ['CZ072', 'Zlínský kraj', 17.109693, 48.854133, 18.41556, 49.539766],
  ['CZ010', 'Hlavní město Praha', 14.224437, 49.9419, 14.706788, 50.17743],
  ['CZ020', 'Středočeský kraj', 13.39646, 49.501345, 15.535458, 50.61895],
  ['CZ052', 'Královéhradecký kraj', 15.104231, 50.038397, 16.585521, 50.780458],
  ['CZ071', 'Olomoucký kraj', 16.711996, 49.268793, 17.918103, 50.44945],
  ['CZ051', 'Liberecký kraj', 14.342645, 50.4719, 15.632634, 51.023221],
  ['CZ053', 'Pardubický kraj', 15.362811, 49.572126, 16.867397, 50.207644],
  ['CZ064', 'Jihomoravský kraj', 15.542427, 48.616539, 17.646932, 49.633255],
  ['CZ042', 'Ústecký kraj', 12.940345, 50.076949, 14.652851, 51.0557],
  ['CZ080', 'Moravskoslezský kraj', 17.146527, 49.392588, 18.859247, 50.327977],
  ['CZ031', 'Jihočeský kraj', 13.53597, 48.551809, 15.604206, 49.621113],
  ['CZ063', 'Kraj Vysočina', 14.888181, 48.937589, 16.418305, 49.861222],
  ['CZ041', 'Karlovarský kraj', 12.090572, 49.890404, 13.301753, 50.460291],
];

// Captured NLI GetFeatureInfo response, sample-detail.json. The provider used
// a 512px map in the sample. Our tests separately check the 256px tile grid.
const sample = {
  type: 'FeatureCollection',
  features: [{
    layerName: 'Honitby_hranice',
    type: 'Feature',
    properties: { 'Označení': 'CZ3107110005', 'Název': 'BECOV', 'Výměra (ha)': '2404' },
  }],
};

test('The country and all fourteen regional frames enclose the original extents rounded outwards', () => {
  assert.ok(Object.isFrozen(CZECH_VIEWS));
  assert.equal(CZECH_VIEWS.length, 15);
  const views = new Map(CZECH_VIEWS.map(view => [view.code, view]));
  assert.equal(views.size, 15);
  const all = views.get('CZ');
  assert.ok(all);
  assert.deepEqual(all.bounds, { west: 12.09, south: 48.55, east: 18.86, north: 51.06 });
  for (const [code, name, west, south, east, north] of regions) {
    const view = views.get(code);
    assert.equal(view?.name, name);
    const b = view.bounds;
    assert.deepEqual(b, {
      west: Math.floor(west * 100) / 100, south: Math.floor(south * 100) / 100,
      east: Math.ceil(east * 100) / 100, north: Math.ceil(north * 100) / 100,
    }, code);
    assert.ok(all.bounds.west <= b.west && all.bounds.south <= b.south &&
      all.bounds.east >= b.east && all.bounds.north >= b.north);
  }
  for (const view of views.values()) {
    assert.ok(Object.isFrozen(view) && Object.isFrozen(view.bounds));
    assert.equal(view.boundary, undefined);
  }
});

// Compute metric Web Mercator coordinates first. Derive XYZ and I/J from
// integer global pixels, independent of the implementation's tile fractions.
const radius = 6378137, world = 2 * Math.PI * radius;
function pixel([lon, lat], z) {
  const east = radius * lon * Math.PI / 180;
  const north = radius * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const resolution = world / (256 * 2 ** z);
  const u = Math.floor((world / 2 + east) / resolution);
  const v = Math.floor((world / 2 - north) / resolution);
  return { x: Math.floor(u / 256), y: Math.floor(v / 256), z, i: u % 256, j: v % 256 };
}
function fromMetres(east, north) {
  return [east / radius * 180 / Math.PI, (2 * Math.atan(Math.exp(north / radius)) - Math.PI / 2) * 180 / Math.PI];
}
function checkWms(raw, { x, y, z, i, j }, info = false) {
  const url = new URL(raw);
  assert.equal(url.origin + url.pathname, 'https://gp1.nli.gov.cz/wms_mysl/service.svc/get');
  assert.equal(url.username + url.password + url.hash, '');
  const expected = {
    SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: info ? 'GetFeatureInfo' : 'GetMap',
    LAYERS: 'Honitby_hranice', STYLES: '', CRS: 'EPSG:3857', FORMAT: 'image/png',
    TRANSPARENT: 'TRUE', WIDTH: '256', HEIGHT: '256',
    ...(info ? { QUERY_LAYERS: 'Honitby_hranice', INFO_FORMAT: 'application/geo+json',
      FEATURE_COUNT: '5', I: String(i), J: String(j) } : {}),
  };
  const params = url.searchParams;
  assert.deepEqual([...params.keys()].sort(), [...Object.keys(expected), 'BBOX'].sort());
  for (const [key, value] of Object.entries(expected)) assert.equal(params.get(key), value, key);
  const span = world / 2 ** z;
  const west = (x - 2 ** (z - 1)) * span, north = (2 ** (z - 1) - y) * span;
  const bbox = params.get('BBOX').split(',').map(Number);
  assert.equal(bbox.length, 4);
  [west, north - span, west + span, north].forEach((number, index) => {
    assert.ok(Math.abs(bbox[index] - number) < 0.0000051, 'EPSG:3857 BBOX coordinate ' + index);
  });
  return params.get('BBOX');
}

test('GetMap uses the public XYZ cell, including eastern Czechia, and rejects non-intersecting neighbours', () => {
  for (const z of [5, 8, 12, 15, 19]) {
    const nw = pixel([12.09, 51.06], z), se = pixel([18.86, 48.55], z);
    for (const cell of [nw, se, pixel([18.75, 49.65], z)]) {
      checkWms(czechTileUrl({ ...cell, accountKey: 'private', name: 'private', gps: [1, 2] }), cell);
    }
    for (const outside of [{ ...nw, x: nw.x - 1 }, { ...nw, y: nw.y - 1 },
      { ...se, x: se.x + 1 }, { ...se, y: se.y + 1 }]) assert.equal(czechTileUrl(outside), null);
  }
});

test('GetFeatureInfo uses top-left pixel indices, identical map cells and bounded tap precision', () => {
  for (const point of [fromMetres(1605000, 6355000), [12.09, 51.06], [18.86, 48.55], [18.7554321, 49.6567891]]) {
    for (const [zoom, z] of [[5,12], [11.99,12], [12,12], [13.75,13], [14.99,14], [15,15], [19,15]]) {
      const cell = pixel(point, z);
      const bbox = checkWms(czechInfoUrl(point, zoom), cell, true);
      assert.equal(bbox, checkWms(czechTileUrl(cell), cell));
    }
  }
  const { x, y, z } = pixel([14.42, 50.08], 15), span = world / 2 ** z;
  for (const [i, j] of [[0, 255], [255, 0], [70, 114]]) {
    const tap = fraction => fromMetres((x + (i + fraction) / 256) * span - world / 2,
      world / 2 - (y + (j + fraction) / 256) * span);
    checkWms(czechInfoUrl(tap(0.1), 19), { x, y, z, i, j }, true);
    assert.equal(czechInfoUrl(tap(0.1), 19), czechInfoUrl(tap(0.9), 15));
  }
});

test('Malformed coordinates, unsupported zoom and out-of-frame taps never produce a request', () => {
  const cell = pixel([14, 50], 12);
  for (const value of [null, undefined, [], {}, 'test', { ...cell, x: String(cell.x) },
    { ...cell, x: -1 }, { ...cell, y: NaN }, { ...cell, y: cell.y + 0.5 }, { ...cell, z: 12.1 },
    pixel([14, 50], 4), pixel([14, 50], 20)]) assert.equal(czechTileUrl(value), null);
  for (const point of [null, undefined, {}, [14], [14, 50, 1], [50, 14], ['14', 50], [NaN, 50],
    [14, Infinity], [12.08999, 50], [18.86001, 50], [15, 51.06001], [15, 48.54999]]) {
    assert.equal(czechInfoUrl(point, 12), null);
  }
  for (const zoom of [4.99, 19.01, NaN, Infinity, '12', null, undefined]) assert.equal(czechInfoUrl([14, 50], zoom), null);
});

test('The captured NLI result exposes only the public code and name, with zero to five features', () => {
  const before = structuredClone(sample);
  assert.deepEqual(czechMapFeatures(sample), [{ id: 'CZ3107110005', name: 'BECOV' }]);
  assert.deepEqual(sample, before);
  assert.deepEqual(czechMapFeatures({ type: 'FeatureCollection', features: [] }), []);
  const features = Array.from({ length: 5 }, (_, index) => ({
    ...sample.features[0], geometry: { type: 'Point', coordinates: [14, 50] },
    properties: { 'Označení': 'CZ000000000' + index, 'Název': '  Test č. ' + index + '  ', extra: 'not retained' },
  }));
  assert.deepEqual(czechMapFeatures({ ...sample, features }),
    features.map((_, i) => ({ id: 'CZ000000000' + i, name: 'Test č. ' + i })));
  assert.equal(czechMapFeatures({ ...sample, features: [...features, sample.features[0]] }), null);
});

test('Wrong layers, invalid feature types, unsafe names and invalid codes reject the entire response', () => {
  const row = sample.features[0];
  for (const input of [null, [], {}, { ...sample, type: 'Feature' }, { ...sample, features: null }]) {
    assert.equal(czechMapFeatures(input), null);
  }
  const change = props => ({ ...row, properties: { ...row.properties, ...props } });
  const invalid = [null, {}, { ...row, properties: null }, { ...row, type: 'Geometry' }, { ...row, layerName: 'Other' },
    ...['CZ123456789', 'CZ12345678901', 'SK3107110005', 'CZ310711000X', 3107110005, null].map(id => change({ 'Označení': id })),
    ...['', '   ', 'x'.repeat(151), '<img>', 'Hidden\u202e', 'bad\u0000value', 7, null].map(name => change({ 'Název': name }))];
  for (const bad of invalid) assert.equal(czechMapFeatures({ ...sample, features: [row, bad] }), null);
});

function sdkDouble() {
  const list = [], requests = [];
  const overlayMapTypes = {
    getLength: () => list.length, getAt: index => list[index],
    push: item => list.push(item), removeAt: index => list.splice(index, 1)[0],
  };
  class Size { constructor(width, height) { this.width = width; this.height = height; } }
  const doc = {
    createElement(tagName) {
      let src;
      return {
        tagName, style: {}, get src() { return src; },
        set src(value) {
          requests.push({ url: value, cors: this.crossOrigin, referrer: this.referrerPolicy });
          src = value;
        },
        removeAttribute(name) { assert.equal(name, 'src'); src = undefined; },
      };
    },
  };
  return { map: { overlayMapTypes }, maps: { Size }, doc, list, requests };
}

test('Missing and malformed SDK capabilities report one failure without attaching anything', () => {
  const { map, maps, list } = sdkDouble();
  for (const [target, sdk] of [[null, maps], [map, null], [map, { Size: true }],
    ...['push', 'getLength', 'getAt', 'removeAt'].map(key => [{ overlayMapTypes: { ...map.overlayMapTypes, [key]: 1 } }, maps])]) {
    let failures = 0;
    attachCzechMap(target, sdk, { failure: () => failures++ }, () => true);
    assert.equal(failures, 1);
    assert.equal(list.length, 0);
  }
});

test('Only active in-frame SDK tiles request imagery and a failed tile disappears', () => {
  const { map, maps, doc, list, requests } = sdkDouble();
  let active = true, failures = 0;
  const dispose = attachCzechMap(map, maps, { failure: () => failures++ }, () => active);
  const overlay = list[0];
  assert.deepEqual(overlay.tileSize, new maps.Size(256, 256));
  for (const coord of [null, {}, { x: 0, y: 0 }]) assert.equal(overlay.getTile(coord, 12, doc).tagName, 'div');
  assert.equal(requests.length, 0);
  const cell = pixel([18.75, 49.65], 12), image = overlay.getTile(cell, 12, doc);
  assert.equal(image.tagName, 'img');
  assert.equal(image.width, 256);
  assert.equal(image.height, 256);
  assert.equal(image.style.pointerEvents, 'none');
  assert.deepEqual(requests, [{ url: czechTileUrl(cell), cors: 'anonymous', referrer: 'no-referrer' }]);
  image.onerror();
  assert.equal(failures, 1);
  assert.equal(image.style.visibility, 'hidden');
  const pending = overlay.getTile(cell, 12, doc), lateError = pending.onerror;
  active = false;
  lateError();
  assert.equal(failures, 1);
  assert.equal(overlay.getTile(cell, 12, doc).tagName, 'div');
  assert.equal(requests.length, 2);
  dispose();
  assert.equal(pending.src, undefined);
  assert.equal(list.length, 0);
});

test('Tile release and repeated disposal retire old errors without touching foreign or replacement overlays', () => {
  const { map, maps, doc, list, requests } = sdkDouble();
  let oldErrors = 0, newErrors = 0;
  const first = { key: 'first' }, last = { key: 'last' };
  list.push(first);
  const dispose = attachCzechMap(map, maps, { failure: () => oldErrors++ }, () => true);
  const old = list.at(-1), cell = pixel([14.42, 50.08], 13);
  const released = old.getTile(cell, 13, doc), retained = old.getTile(cell, 13, doc);
  const afterRelease = released.onerror, afterDispose = retained.onerror;
  old.releaseTile(released);
  old.releaseTile(released);
  afterRelease();
  assert.equal(released.src, undefined);
  assert.equal(released.onerror, null);
  assert.equal(oldErrors, 0);
  assert.ok(retained.src);
  const removeNext = attachCzechMap(map, maps, { failure: () => newErrors++ }, () => true);
  const next = list.at(-1), live = next.getTile(cell, 13, doc);
  list.push(last);
  old.releaseTile(live);
  dispose();
  dispose();
  afterDispose();
  assert.equal(oldErrors, 0);
  assert.equal(retained.src, undefined);
  assert.equal(retained.onerror, null);
  assert.deepEqual(list, [first, next, last]);
  assert.equal(old.getTile(cell, 13, doc).tagName, 'div');
  assert.equal(requests.length, 3);
  assert.ok(live.src);
  live.onerror();
  assert.equal(newErrors, 1);
  removeNext();
  assert.equal(live.src, undefined);
  assert.deepEqual(list, [first, last]);
});

// Synthetic XYZ inputs only. Constructing URLs must never request an image.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { getRevierGoogleMapBackground, getRevierMapBackgrounds, getRevierMapTileUrl } = createLoader()('lib/revier-map-backgrounds.js');
const googleTypes = ['hybrid', 'satellite', 'terrain', 'roadmap'];
const ids = value => getRevierMapBackgrounds(value).map(source => source.id);
const all = [...new Map(['CH', 'AT', 'DE'].flatMap(country => getRevierMapBackgrounds({ country, region: 'NW' })).map(source => [source.id, source])).values()];

test('Google is offered only by the strict rollout gate, ahead of all preserved regional alternatives', () => {
  for (const profile of [{country:'CH',region:'ZH'},{country:'AT',region:'T'},{country:'DE',region:'NW'},{country:'DE',region:'BY'}]) {
    const standard = ids(profile);
    for (const off of [undefined,false,'true',1,{}]) assert.deepEqual(getRevierMapBackgrounds(profile,off).map(item=>item.id),standard);
    const enabled = getRevierMapBackgrounds(profile,true);
    assert.deepEqual(enabled.map(item=>item.id),[...googleTypes.map(type => `google-${type}`), ...standard]);
    assert.ok(Object.isFrozen(enabled));
    assert.deepEqual(enabled.filter(item => item.kind === 'google').map(item => item.mapTypeId), googleTypes);
  }
});

test('Google styles retain source credits and distinguish imagery from drawn maps', () => {
  const styles = googleTypes.map(getRevierGoogleMapBackground);
  assert.deepEqual(styles.map(item => item.label), ['Google Maps · Satellit', 'Google Maps · Satellit ohne Beschriftung', 'Google Maps · Gelände', 'Google Maps · Strassenkarte']);
  for (const item of styles) {
    assert.ok(Object.isFrozen(item));
    assert.equal(item.id, `google-${item.mapTypeId}`);
    assert.equal(item.attribution, 'Google Maps');
    for (const key of ['sourceUrl', 'termsUrl', 'attributionUrl']) assert.equal(new URL(item[key]).protocol, 'https:');
    assert.equal(item.minZoom, 3); assert.equal(item.maxZoom, 18);
    if (['hybrid', 'satellite'].includes(item.mapTypeId)) assert.match(item.dateHint, /kein Livebild/);
    else { assert.equal(item.nativeResolution, null); assert.match(item.dateHint, /kein Luftbild/); }
  }
  for (const input of [undefined, null, ['terrain'], {}, 'google-roadmap', 'osm', '__proto__', 'https://example.invalid']) assert.equal(getRevierGoogleMapBackground(input), styles[0]);
});

test('Google never passes through the public XYZ/WMS URL builder or leaks a key into another provider', () => {
  for (const type of googleTypes) {
    assert.equal(getRevierMapTileUrl(`google-${type}`,{z:12,x:1234,y:1567}),null);
    assert.equal(getRevierMapTileUrl(`google-${type}`,{z:12,x:1234,y:1567,key:'SYNTHETIC'}),null);
  }
  assert.equal(getRevierMapTileUrl('Google Maps',{z:12,x:1234,y:1567}),null);
  assert.equal(new URL(getRevierMapTileUrl('osm',{z:12,x:1234,y:1567,key:'SYNTHETIC'})).search,'');
});

test('Only the selected DACH jurisdiction receives its verified local aerial provider', () => {
  assert.deepEqual(ids({ country: 'CH', region: 'NW' }), ['ch-swissimage', 'eu-sentinel2021', 'osm']);
  assert.deepEqual(ids({ country: 'AT' }), ['at-orthofoto', 'eu-sentinel2021', 'osm']);
  assert.deepEqual(ids({ country: 'DE', region: 'NW' }), ['de-nrw-dop', 'eu-sentinel2021', 'osm']);
  assert.deepEqual(ids({ country: 'DE', region: 'BY' }), ['eu-sentinel2021', 'osm']);
  assert.deepEqual(ids({ country: 'de', region: 'nw' }), ids({ country: 'DE', region: 'NW' }));
  for (const value of [undefined, null, [], '', {}, { country: 'US' }, { country: 1 }, { country: ['CH'] }]) assert.deepEqual(ids(value), ['osm']);
});

test('Metadata is immutable, labelled by real imagery kind and retains visible source and age limits', () => {
  for (const source of all) {
    assert.ok(Object.isFrozen(source));
    for (const key of ['label', 'provider', 'attribution', 'dateHint']) assert.ok(typeof source[key] === 'string' && source[key].length > 0);
    for (const key of ['sourceUrl', 'termsUrl', 'attributionUrl']) assert.equal(new URL(source[key]).protocol, 'https:');
    assert.ok(['aerial', 'satellite', 'street'].includes(source.kind));
    assert.ok(Number.isInteger(source.minZoom) && Number.isInteger(source.maxZoom));
    if (source.extent) { assert.ok(Object.isFrozen(source.extent)); assert.ok(source.extent.west < source.extent.east && source.extent.south < source.extent.north); }
  }
  assert.ok(Object.isFrozen(getRevierMapBackgrounds({ country: 'CH' })));
  assert.match(all.find(source => source.id === 'eu-sentinel2021').dateHint, /2021/);
  assert.match(all.find(source => source.id === 'eu-sentinel2021').nativeResolution, /10 m.*keine Bilddetails/);
  assert.equal(all.find(source => source.id === 'osm').kind, 'street');
  assert.equal(all.some(source => /eox|esri|google/i.test(source.provider)), false);
});

test('Swiss and Austrian URL templates preserve their different column and row ordering', () => {
  assert.equal(getRevierMapTileUrl('ch-swissimage', { z: 12, x: 1234, y: 1567 }), 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage-product/default/current/3857/12/1234/1567.jpeg');
  assert.equal(getRevierMapTileUrl('at-orthofoto', { z: 12, x: 1234, y: 1567 }), 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/12/1567/1234.jpeg');
});

test('NRW matrices are two digits and offset five zoom levels while retaining global XYZ indexes', () => {
  assert.equal(getRevierMapTileUrl('de-nrw-dop', { z: 5, x: 31, y: 30 }), 'https://www.wmts.nrw.de/geobasis/wmts_nw_dop/tiles/nw_dop/EPSG_3857_16/00/31/30');
  assert.equal(getRevierMapTileUrl('de-nrw-dop', { z: 18, x: 140000, y: 80000 }), 'https://www.wmts.nrw.de/geobasis/wmts_nw_dop/tiles/nw_dop/EPSG_3857_16/13/140000/80000');
  assert.match(getRevierMapTileUrl('de-nrw-dop', { z: 21, x: 2097151, y: 2097151 }), /\/16\/2097151\/2097151$/);
});

test('BKG requests are reproducible Web Mercator grid bounds with fixed mosaic year, layer and dimensions', () => {
  const url = new URL(getRevierMapTileUrl('eu-sentinel2021', { z: 3, x: 4, y: 3 })), query = url.searchParams;
  assert.equal(url.origin + url.pathname, 'https://sgx.geodatenzentrum.de/wms_sen2europe');
  assert.equal(query.get('CRS'), 'EPSG:3857'); assert.equal(query.get('VERSION'), '1.3.0');
  assert.equal(query.get('LAYERS'), 'rgb'); assert.equal(query.get('TIME'), '2021-01-01');
  assert.equal(query.get('FORMAT'), 'image/jpeg'); assert.equal(query.get('WIDTH'), '256'); assert.equal(query.get('HEIGHT'), '256');
  const bbox = query.get('BBOX').split(',').map(Number), quarter = 20037508.342789244 / 4;
  assert.ok(Math.abs(bbox[0]) < 1e-8 && Math.abs(bbox[1]) < 1e-8);
  assert.ok(Math.abs(bbox[2] - quarter) < 1e-8 && Math.abs(bbox[3] - quarter) < 1e-8);
  const next = new URL(getRevierMapTileUrl('eu-sentinel2021', { z: 3, x: 5, y: 3 })).searchParams.get('BBOX').split(',').map(Number);
  assert.equal(next[0], bbox[2]);
});

test('Every provider rejects non-integer, out-of-world, unrecognised and unverified zoom inputs', () => {
  for (const source of all) {
    const good = { x: 0, y: 0, z: source.minZoom };
    assert.ok(getRevierMapTileUrl(source.id, good));
    assert.ok(getRevierMapTileUrl(source.id, { x: 2 ** source.maxZoom - 1, y: 2 ** source.maxZoom - 1, z: source.maxZoom }));
    for (const tile of [null, [], {}, { ...good, x: -1 }, { ...good, y: -1 }, { ...good, x: 2 ** good.z }, { ...good, y: 2 ** good.z }, { ...good, x: .5 }, { ...good, y: '0' }, { ...good, z: NaN }, { ...good, z: Infinity }, { ...good, z: source.minZoom - 1 }, { ...good, z: source.maxZoom + 1 }]) assert.equal(getRevierMapTileUrl(source.id, tile), null);
  }
  for (const id of ['https://example.invalid', '../osm', '__proto__', 'constructor', '', null, ['osm']]) assert.equal(getRevierMapTileUrl(id, { x: 0, y: 0, z: 3 }), null);
});

test('URLs contain no caller-supplied names, keys, timestamps or extra fields and no side effects occur', () => {
  let calls = 0; const oldFetch = global.fetch;
  global.fetch = () => { calls++; throw new Error('No requests allowed'); };
  try {
    for (const source of all) {
      const input = { x: 1, y: 2, z: Math.max(5, source.minZoom), name: 'PRIVATE-TERRITORY', key: 'PRIVATE-KEY', url: 'https://private.invalid', timestamp: Date.now() };
      const first = getRevierMapTileUrl(source.id, input), second = getRevierMapTileUrl(source.id, input);
      assert.equal(first, second); assert.doesNotMatch(first, /PRIVATE|private|timestamp|api[-_]?key/i);
      if (source.id !== 'eu-sentinel2021') assert.equal(new URL(first).search, '');
    }
    assert.equal(calls, 0);
  } finally { global.fetch = oldFetch; }
});

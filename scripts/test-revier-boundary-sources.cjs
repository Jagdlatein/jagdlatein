const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), registry = load('lib/revier-boundary-sources.js'), provenance = load('lib/revier-provenance.js');
const stamp = '2026-11-28T12:00:00.000Z';
const polygon = () => ({ type: 'Polygon', coordinates: [[[8,47],[8.1,47],[8.1,47.1],[8,47]]] });
const luFeature = (id, status = '0') => ({ type: 'Feature', properties: { OBJECTID: id + 100, REV_NR: id, STATUS: status, REV_NAME: 'Originalobjekt ' + id }, geometry: polygon() });
const luCollection = features => ({ type: 'FeatureCollection', features });
const confirmation = features => ({ count: features.length, objectIdFieldName: 'OBJECTID', objectIds: features.map(feature => feature.properties.OBJECTID) });
const weselFeature = (id = 631) => ({ type: 'Feature', id, properties: { name_jagdbezirk: 'Originalbezirk', nr_jagdbezirk: '1604 KL-SJ06' }, geometry: polygon() });
const collection = features => ({ type: 'FeatureCollection', numberMatched: features.length, numberReturned: features.length, features });
const response = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/geo+json' } });
const api = () => createLoader()('lib/revier-boundaries-server.js');
const lu = registry.getRevierBoundarySource('CH', 'LU'), wesel = registry.getRevierBoundarySource('DE', 'NW');
const sourceValue = (source = lu) => ({ sourceId: source.id, featureId: '1', datasetDate: source.datasetDate, fetchedAt: stamp, changed: false });

test('Versioned boundary registry keeps fixed original sources and explicit regional coverage', () => {
  assert.equal(registry.REVIER_BOUNDARY_SOURCES.length, 14);
  assert.equal(new Set(registry.REVIER_BOUNDARY_SOURCES.map(source => source.id)).size, 14);
  assert.deepEqual(registry.REVIER_BOUNDARY_SOURCES.map(source => source.region), ['ZH', 'NW', 'LU', 'TG', 'SH', 'SO', 'AG', 'V', 'NI', 'RP', 'SG', 'HE', 'SN', 'BE']);
  assert.equal(registry.getRevierBoundarySource('CH', 'SO').id, 'ch-so-jagdreviere-20230301');
  assert.equal(registry.getRevierBoundarySource('CH', 'AG').id, 'ch-ag-jagdreviere-20190101');
  assert.equal(registry.getRevierBoundarySource('AT', 'V').id, 'at-v-jagdreviere-20260420');
  for (const source of registry.REVIER_BOUNDARY_SOURCES) {
    assert.ok(Object.isFrozen(source)); assert.equal(new URL(source.url).protocol, 'https:');
    assert.equal(new URL(source.licenseUrl).protocol, 'https:'); assert.equal(new URL(source.termsUrl).protocol, 'https:');
    assert.strictEqual(registry.getRevierBoundarySourceById(source.id), source);
  }
  const baseline = require('./fixtures/revier-source-baseline-pre-bern-dec12.json');
  assert.equal(registry.getRevierBoundarySource('CH','ZH').id, 'ch-zh-jagdreviere-20261203');
  assert.deepEqual(registry.getRevierBoundarySourceById('ch-zh-jagdreviere-20240909'), baseline.sources[0]);
  assert.deepEqual(registry.REVIER_BOUNDARY_SOURCES.slice(1,13), baseline.sources.slice(1));
  assert.equal(registry.getRevierBoundarySource('CH','BE').id, 'ch-be-wildraeume-20260101');
  assert.equal(wesel.area, 'Kreis Wesel'); assert.equal(wesel.partial, true); assert.match(wesel.description, /Keine vollständige Abdeckung/);
  for (const [country, region] of [['CH','BL'], ['DE','BW'], ['AT','T'], ['DE',['NW']], ['https://evil.invalid','LU']]) assert.equal(registry.getRevierBoundarySource(country, region), null);
});

test('Provenance accepts exact five-field known-source records and cannot store arbitrary links', () => {
  const valid = sourceValue(), normalized = provenance.normalizeRevierBoundarySource(valid, { country: 'CH', region: 'LU' });
  assert.deepEqual(normalized, valid); assert.ok(Object.isFrozen(normalized)); assert.notStrictEqual(normalized, valid);
  const invalid = [null, [], {}, { ...valid, url: 'https://evil.invalid' }, { ...valid, sourceId: 'unknown' }, { ...valid, datasetDate: '2026-11-28' },
    { ...valid, fetchedAt: '2026-02-30T12:00:00.000Z' }, { ...valid, fetchedAt: '2024-10-02T12:00:00.000Z' }, { ...valid, fetchedAt: 'today' },
    { ...valid, featureId: '../2' }, { ...valid, featureId: 1 }, { ...valid, changed: 'false' }];
  for (const input of invalid) assert.equal(provenance.normalizeRevierBoundarySource(input), null);
  assert.equal(provenance.normalizeRevierBoundarySource(valid, { country: 'CH', region: 'ZH' }), null);
  assert.deepEqual(provenance.markRevierBoundaryChanged(valid), { ...valid, changed: true });
  assert.equal(valid.changed, false); assert.equal(provenance.markRevierBoundaryChanged(null), null);
});

test('Luzern attribution and onward terms resolve statically and survive an altered copy', () => {
  const changed = provenance.markRevierBoundaryChanged(sourceValue());
  assert.equal(provenance.getRevierBoundaryAttribution(changed, new Date('2027-01-01T00:00:00Z')), '© 2027, rawi Kanton Luzern');
  const notices = provenance.getRevierBoundaryNotices(changed);
  assert.equal(notices.termsUrl, 'https://geoportal.lu.ch/Nutzungsbedingungen'); assert.equal(notices.featureId, '1'); assert.equal(notices.changed, true);
  assert.equal(notices.datasetDate, '2024-10-03'); assert.match(notices.description, /keine Rechtswirkung/);
  assert.equal(provenance.getRevierBoundaryAttribution({ ...changed, sourceId: 'unknown' }), null);
});

test('Luzern complete object list preserves both ban categories separately from hunting territories', () => {
  const features = [luFeature(1), luFeature(2, '1'), luFeature(3, '2')];
  const result = api().parseOfficialBoundaries(luCollection(features), stamp, lu, confirmation(features));
  assert.deepEqual(result.completeness, { numberMatched: 3, numberReturned: 3, featureCount: 3, complete: true, territories: 1, protectedAreas: 2, ready: 3, unsupported: 0 });
  assert.deepEqual(result.entries.map(entry => entry.kind), ['territory', 'federal-ban', 'cantonal-ban']);
  for (const entry of result.entries) assert.deepEqual(entry.boundary, polygon());
});

test('Luzern refuses absent/mismatched counts, missing or duplicate object IDs and unknown classification', () => {
  const a = api(), features = [luFeature(1), luFeature(2)], data = luCollection(features), good = confirmation(features);
  for (const bad of [null, { ...good, count: 3 }, { ...good, objectIds: [101] }, { ...good, objectIds: [101,101] }, { ...good, objectIds: [101,999] }, { ...good, objectIdFieldName: 'REV_NR' }, { ...good, exceededTransferLimit: true }]) assert.throws(() => a.parseOfficialBoundaries(data, stamp, lu, bad), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  for (const patch of [{ exceededTransferLimit: true }, { next: '/page2' }, { links: [{ rel: 'next' }] }, { crs: { type: 'name', properties: { name: 'EPSG:2056' } } }]) assert.throws(() => a.parseOfficialBoundaries({ ...data, ...patch }, stamp, lu, good), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  for (const status of ['99','__proto__','toString','constructor',0,null]) {
    const unknown = [luFeature(1, status)]; assert.throws(() => a.parseOfficialBoundaries(luCollection(unknown), stamp, lu, confirmation(unknown)), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  }
  const duplicated = [luFeature(1), luFeature(1)]; duplicated[1].properties.OBJECTID = 102;
  assert.throws(() => a.parseOfficialBoundaries(luCollection(duplicated), stamp, lu, confirmation(duplicated)), { code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
});

test('Luzern fetch uses exactly the confirmed polygon service, full WGS84 geometry and independent count/ID proof', async () => {
  const a = api(), features = [luFeature(1), luFeature(2, '1')], seen = [];
  const fetcher = async (input, options) => {
    const url = new URL(input); seen.push({ url, options });
    return response(url.searchParams.has('returnCountOnly') ? { count: 2 } : url.searchParams.has('returnIdsOnly') ? confirmation(features) : luCollection(features));
  };
  const list = await a.getOfficialBoundaryResponse({ country: 'CH', region: 'LU', id: null }, { fetcher });
  assert.equal(seen.length, 3); assert.ok(seen.every(item => item.url.origin === 'https://public.geo.lu.ch' && item.url.pathname.endsWith('/MapServer/1/query') && item.options.redirect === 'error'));
  const geometry = seen.find(item => item.url.searchParams.get('f') === 'geojson').url;
  assert.equal(geometry.searchParams.get('outSR'), '4326'); assert.equal(geometry.searchParams.get('returnGeometry'), 'true');
  assert.equal(geometry.searchParams.has('geometryPrecision'), false); assert.equal(geometry.searchParams.has('maxAllowableOffset'), false);
  assert.equal(list.entries.length, 2); assert.ok(list.entries.every(entry => !Object.hasOwn(entry, 'boundary')));
  const detail = await a.getOfficialBoundaryResponse({ country: 'CH', region: 'LU', id: '1' }, { fetcher });
  assert.equal(seen.length, 3); assert.equal(detail.boundarySource.sourceId, lu.id); assert.equal(detail.boundarySource.featureId, '1');
  assert.deepEqual(detail.entry.boundary, polygon());
  await assert.rejects(a.getOfficialBoundaryResponse({ country: 'CH', region: 'LU', id: '2' }, { fetcher }), { code: 'REVIER_BOUNDARY_PROTECTED' });
});

test('Different providers have independent cache and in-flight promises, with no synthetic cross-region fallback', async () => {
  const a = createLoader({ './revier-zurich-catalogue.json': [['9', 'ZH Original', 1]] })('lib/revier-boundaries-server.js');
  const calls = [], features = [luFeature(1)]; let release;
  const gate = new Promise(resolve => { release = resolve; });
  const fetcher = async input => {
    const url = new URL(input); calls.push(url); await gate;
    if (url.hostname === 'maps.zh.ch') return response(collection([{ type:'Feature', properties:{revnr:9,reviername:'ZH Original',jagdbeznr:1,jagdbezirk:'Amt'}, geometry:polygon() }]));
    if (url.hostname === 'gdi-api.krzn.de') return response(collection([weselFeature()]));
    return response(url.searchParams.has('returnCountOnly') ? { count: 1 } : url.searchParams.has('returnIdsOnly') ? confirmation(features) : luCollection(features));
  };
  const zh = a.fetchOfficialBoundaries({ fetcher }), luzern = a.fetchOfficialBoundaries({ region: 'LU', fetcher });
  const secondLu = a.fetchOfficialBoundaries({ region: 'LU', fetcher }), nw = a.fetchOfficialBoundaries({ country:'DE', region:'NW', fetcher }); release();
  const [z,l,l2,w] = await Promise.all([zh,luzern,secondLu,nw]);
  assert.equal(calls.length, 5); assert.strictEqual(l,l2); assert.equal(z.source.region,'ZH'); assert.equal(l.source.region,'LU'); assert.equal(w.source.area,'Kreis Wesel');
  assert.notEqual(z.entries[0].id,l.entries[0].id); assert.notEqual(w.entries[0].id,l.entries[0].id);
  await a.fetchOfficialBoundaries({ region:'LU',fetcher }); assert.equal(calls.length,5);
});

test('Wesel object IDs remain distinct even when several original polygons carry the same district number', async () => {
  const a = api(), first = weselFeature(631), second = weselFeature(639);
  second.geometry = { type:'MultiPolygon', coordinates:[polygon().coordinates] };
  const data = collection([first,second]), result = a.parseOfficialBoundaries(data,stamp,wesel);
  assert.equal(result.entries.length,2); assert.equal(result.completeness.ready,2);
  assert.equal(result.entries[0].districtNumber,result.entries[1].districtNumber); assert.notEqual(result.entries[0].id,result.entries[1].id);
  assert.deepEqual(result.entries.find(entry=>entry.id==='639').boundary,second.geometry);
  for (const bad of [{...data,numberReturned:1},{...data,numberMatched:3},{...data,next:'page2'},{...data,features:[first,{...second,id:631}]}]) assert.throws(()=>a.parseOfficialBoundaries(bad,stamp,wesel),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  let seen;
  await a.fetchOfficialBoundaries({country:'DE',region:'NW',useCache:false,fetcher:async input=>{seen=new URL(input);return response(data);}});
  assert.equal(seen.origin,'https://gdi-api.krzn.de'); assert.equal(seen.searchParams.get('profile'),'rfc7946'); assert.equal(seen.searchParams.get('limit'),'10000');
  assert.equal(seen.searchParams.get('properties'),'gdo_gid,name_jagdbezirk,nr_jagdbezirk,geometry'); assert.equal(seen.searchParams.has('simplify'),false);
});

test('Luzern three-response transport enforces one shared 8MiB cap before accepting any catalogue', async () => {
  const a=api(),features=[luFeature(1)],padding=' '.repeat(3*1024*1024);
  await assert.rejects(a.fetchOfficialBoundaries({region:'LU',useCache:false,fetcher:async input=>{
    const url=new URL(input),value=url.searchParams.has('returnCountOnly')?{count:1}:url.searchParams.has('returnIdsOnly')?confirmation(features):luCollection(features);
    return new Response(padding+JSON.stringify(value),{headers:{'content-type':'application/json'}});
  }}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

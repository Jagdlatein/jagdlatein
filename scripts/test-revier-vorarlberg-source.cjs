// Isolated original-source contracts and bounded HTTP doubles only.
// No live provider, account, map, DB, location or saved territory is contacted.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const stamp = '2026-12-02T15:10:00.000Z';
const source = Object.freeze({ id: 'at-v-jagdreviere-20260420', country: 'AT', region: 'V', datasetDate: '2026-04-20' });
const prepared = () => createLoader()('lib/revier-vorarlberg-server.js');
const box = [9.8, 47.1, 9.81, 47.11];
const polygon = () => ({ type: 'MultiPolygon', coordinates: [[[[9.8,47.1],[9.81,47.1],[9.81,47.11],[9.8,47.11],[9.8,47.1]]]] });
const feature = (id = 1, extra = {}) => ({ type: 'Feature', id: `reviere.${id}`, geometry_name: 'the_geom', bbox: [...box], geometry: polygon(),
  properties: { reviere_: 7, reviere_id: 7, art_neu: 'EJ Originalname', gemeinde: 'Originalgemeinde' }, ...extra });
const collection = (features = [feature()]) => ({ type: 'FeatureCollection', features, totalFeatures: features.length,
  numberMatched: features.length, numberReturned: features.length, timeStamp: stamp,
  crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4326' } }, bbox: [...box] });
const full = () => collection(Array.from({ length: 503 }, (_, i) => feature(i + 1)));
const hits = (count = 503, attrs = '', content = '') => `<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" numberMatched="${count}" numberReturned="0"${attrs}>${content}</wfs:FeatureCollection>`;
const providerNext = 'https://vogis.cnv.at/geoserver/vogis/wfs?RESULTTYPE=results&amp;REQUEST=GetFeature&amp;VERSION=2.0.0&amp;TYPENAMES=vogis%3Areviere&amp;SERVICE=WFS&amp;STARTINDEX=0';
const clone = value => JSON.parse(JSON.stringify(value));
const response = (value, mime = 'application/json', extra = {}) => {
  const body = typeof value === 'string' || value instanceof Uint8Array || value instanceof ReadableStream ? value : JSON.stringify(value);
  const result = new Response(body, { status: extra.status || 200, headers: { 'content-type': mime, ...extra.headers } });
  for (const key of ['url','redirected']) if (Object.hasOwn(extra,key)) Object.defineProperty(result,key,{value:extra[key]});
  return result;
};
function transport(adapter, { value = full(), xml = hits(), featureMime = 'application/json;charset=UTF-8', featureExtra = {}, hitsExtra = {} } = {}) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    assert.ok([adapter.VORARLBERG_BOUNDARY_URL, adapter.VORARLBERG_BOUNDARY_HITS_URL].includes(url));
    return url === adapter.VORARLBERG_BOUNDARY_HITS_URL ? response(xml,'text/xml',hitsExtra) : response(value,featureMime,featureExtra);
  };
  return { calls, fetcher };
}
const options = fetcher => ({ source, fetcher, now: () => Date.parse(stamp) });
const rejects = promise => assert.rejects(promise,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
const fails = fn => assert.throws(fn,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
const tick = () => new Promise(resolve => setImmediate(resolve));

test('Vorarlberg uses its own country/region and bounded provider contract without changing shared geometry limits', () => {
  const a = prepared(), g = createLoader()('lib/revier-geometry.js');
  assert.equal(a.VORARLBERG_BOUNDARY_SOURCE_ID,source.id);
  assert.deepEqual(a.VORARLBERG_BOUNDARY_LIMITS,{bytes:8388608,hitsBytes:65536,features:503,positions:311000,operations:12000000,timeoutMs:18000});
  assert.equal(g.REVIER_GEOMETRY_LIMITS.positions,8192); assert.equal(g.REVIER_GEOMETRY_LIMITS.rings,64); assert.equal(g.REVIER_GEOMETRY_LIMITS.polygons,32);
  assert.match(a.VORARLBERG_BOUNDARY_URL,/propertyName=the_geom,reviere_,reviere_id,art_neu,gemeinde/);
  assert.doesNotMatch(a.VORARLBERG_BOUNDARY_URL,/owner|pächter|email|anschrift|adress/i);
});

test('Original feature identity stays separate from duplicate business IDs and duplicate names; every polygon coordinate stays exact', () => {
  const a=prepared(), geometry={type:'MultiPolygon',coordinates:[[polygon().coordinates[0][0]],[[[9.82,47.1],[9.83,47.1],[9.83,47.11],[9.82,47.11],[9.82,47.1]]]]};
  const raw=collection([feature(9,{geometry}),feature(12)]), result=a.parseVorarlbergBoundaries(raw,stamp,source,{count:2});
  assert.deepEqual(result.entries.map(x=>x.id),['9','12']); assert.deepEqual(result.entries[0].boundary,geometry);
  assert.deepEqual(result.entries.map(x=>x.name),['EJ Originalname','EJ Originalname']);
  assert.deepEqual(result.completeness,{numberMatched:2,numberReturned:2,featureCount:2,complete:true,territories:2,protectedAreas:0,ready:2,unsupported:0});
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.entries)); assert.ok(Object.isFrozen(result.entries[0].boundary.coordinates));
  assert.deepEqual(raw.features[0].geometry,geometry);
});

test('Original EJ and GJ names remain verbatim, nullable nonidentity IDs are accepted without inventing their meaning', () => {
  const a=prepared(), one=feature(), two=feature(2); one.properties.reviere_=null; two.properties.reviere_id=null; two.properties.art_neu='GJ Tosters 4.3';
  const result=a.parseVorarlbergBoundaries(collection([one,two]),stamp,source,{count:2});
  assert.deepEqual(result.entries.map(x=>x.name),['EJ Originalname','GJ Tosters 4.3']); assert.ok(result.entries.every(x=>x.kind==='territory'));
});

test('Wrong source, calendar date, count, CRS, continuation and provider error metadata reject the entire catalogue', () => {
  const a=prepared(), parse=(raw,confirmation={count:1},s=source,date=stamp)=>a.parseVorarlbergBoundaries(raw,date,s,confirmation);
  for(const s of [null,{...source,country:'CH'},{...source,region:'T'},{...source,id:'unreviewed'},{...source,datasetDate:'2025-01-01'}]) fails(()=>parse(collection(),{count:1},s));
  for(const date of ['2026-02-30T00:00:00.000Z','2026-04-19T00:00:00.000Z','2026-12-02'])fails(()=>parse(collection(),{count:1},source,date));
  for(const mutate of [v=>v.features=[],v=>v.features=Array.from({length:504},(_,i)=>feature(i+1)),v=>v.numberMatched=2,v=>v.numberReturned=0,
    v=>v.totalFeatures='1',v=>v.crs.properties.name='EPSG:2056',v=>v.timeStamp='invalid',v=>v.bbox[2]=NaN,
    v=>v.next='https://example.invalid/page2',v=>v.exceededTransferLimit=true,v=>v.links=[{rel:'next',href:'https://example.invalid'}],v=>v.error='provider-error']){
    const raw=collection();mutate(raw);fails(()=>parse(raw));
  }
  for(const confirmation of [null,{count:0},{count:2},{count:'1'},{count:1,next:'x'}])fails(()=>parse(collection(),confirmation));
});

test('Unexpected or ambiguous original object identities, properties, namespaces and names cannot become another territory', () => {
  const a=prepared();
  for(const mutate of [f=>f.id='reviere.0',f=>f.id='other.1',f=>f.id='reviere.01',f=>f.geometry_name='unknown',f=>f.bbox[0]=200,
    f=>f.properties.owner='not requested',f=>delete f.properties.gemeinde,f=>f.properties.reviere_=-1,f=>f.properties.reviere_id='7',
    f=>f.properties.art_neu='Unknown area',f=>f.properties.art_neu=' EJ Originalname',f=>f.properties.gemeinde='x\u0000y',f=>f.next='x']){
    const raw=collection();mutate(raw.features[0]);fails(()=>a.parseVorarlbergBoundaries(raw,stamp,source,{count:1}));
  }
  fails(()=>a.parseVorarlbergBoundaries(collection([feature(1),feature(1)]),stamp,source,{count:2}));
});

test('Unsupported and overcomplex original geometries remain labelled without a repaired, simplified or partial shape', () => {
  const a=prepared(), repeated=polygon();repeated.coordinates[0][0].splice(3,0,[9.81,47.1]);
  const tooMany=polygon();tooMany.coordinates[0][0]=Array.from({length:8193},()=>[9.8,47.1]);
  const raw=collection([feature(1,{geometry:repeated}),feature(2,{geometry:tooMany}),feature(3)]), before=clone(raw);
  const result=a.parseVorarlbergBoundaries(raw,stamp,source,{count:3});
  assert.equal(result.completeness.unsupported,2); assert.equal(result.completeness.ready,1);
  assert.deepEqual(result.entries.filter(x=>x.status==='unsupported').map(x=>x.boundary),[null,null]); assert.deepEqual(raw,before);
});

test('Complete original coordinate budget includes unsupported objects, and cannot be bypassed with unusable shapes', () => {
  const a=prepared(), geometry={type:'MultiPolygon',coordinates:[[Array.from({length:311001},()=>[9.8,47.1])]]};
  fails(()=>a.parseVorarlbergBoundaries(collection([feature(1,{geometry})]),stamp,source,{count:1}));
});

test('HTTP adapter requests only the pinned datensparse layer and independent hits; it preserves a complete 503-object response', async () => {
  const a=prepared(), io=transport(a,{xml:hits(503,` next="${providerNext}"`)}), result=await a.fetchVorarlbergBoundaries(options(io.fetcher));
  assert.equal(result.entries.length,503);assert.equal(result.completeness.ready,503);assert.equal(io.calls.length,2);
  for(const {url,options:request} of io.calls){assert.equal(request.redirect,'error');assert.equal(request.headers['Accept-Encoding'],'identity');assert.ok(request.signal.aborted);
    assert.equal(Object.hasOwn(request.headers,'Cookie'),false);assert.equal(Object.hasOwn(request.headers,'Authorization'),false);assert.doesNotMatch(url,/account|customer|email|adressen/);}
  assert.equal(io.calls[0].options.signal,io.calls[1].options.signal);
});

test('Partial, changed, oversized and malicious XML counts never cause a first-page or follow-up request', async () => {
  const a=prepared();
  for(const xml of [hits(502),hits(504),hits('unknown'),hits(503,' numberReturned="1"'),hits(503,'','<feature/>'),
    hits(503,' xmlns:other="https://example.invalid"'),hits(503,' next="https://example.invalid/next"'),
    '<!DOCTYPE x [<!ENTITY bad "503">]>'+hits('&bad;'),hits(503).replace('http://www.opengis.net/wfs/2.0','https://example.invalid')]){
    const io=transport(a,{xml});await rejects(a.fetchVorarlbergBoundaries(options(io.fetcher)));assert.equal(io.calls.length,2);
  }
  const io=transport(a,{value:collection([feature()])});await rejects(a.fetchVorarlbergBoundaries(options(io.fetcher)));
});

test('HTTP status, MIME, redirected identity, coding and declared lengths are verified before accepting source bytes', async () => {
  const a=prepared();
  for(const change of [{featureMime:'text/html'},{featureExtra:{status:500}},{featureExtra:{redirected:true}},
    {featureExtra:{url:'https://example.invalid/reviere'}},{featureExtra:{headers:{'content-encoding':'gzip'}}},
    {featureExtra:{headers:{'content-length':'8388609'}}},{featureExtra:{headers:{'content-length':'12'}}},
    {hitsExtra:{headers:{'content-length':'65537'}}},{hitsExtra:{headers:{'content-length':'12x'}}}]){
    const io=transport(a,change);await rejects(a.fetchVorarlbergBoundaries(options(io.fetcher)));
  }
});

test('Actual streamed byte limits and malformed UTF-8 or JSON reject, including absent bodies', async () => {
  const a=prepared();
  for(const value of [new Uint8Array(8388609),new Uint8Array([0xff,0xfe]),'{"type":']){
    const io=transport(a,{value});await rejects(a.fetchVorarlbergBoundaries(options(io.fetcher)));
  }
  const io=transport(a,{xml:'x'.repeat(65537)});await rejects(a.fetchVorarlbergBoundaries(options(io.fetcher)));
  await rejects(a.fetchVorarlbergBoundaries(options(async()=>({status:200,redirected:false,url:'',headers:new Headers({'content-type':'application/json'}),body:null}))));
});

test('Timeout before fetch resolves rejects immediately and an eventual old response is cancelled before reading', {concurrency:false}, async () => {
  const a=prepared(), originalSet=global.setTimeout,originalClear=global.clearTimeout;let timeout, release, reads=0,cancels=0;
  global.setTimeout=(fn,ms)=>{assert.equal(ms,18000);timeout=fn;return 7};global.clearTimeout=()=>{};
  try{
    const responsePromise=new Promise(resolve=>{release=resolve});const job=a.fetchVorarlbergBoundaries(options(async()=>responsePromise));
    timeout();await rejects(job);
    release({status:200,redirected:false,url:'',headers:new Headers({'content-type':'application/json'}),body:{cancel(){cancels++;return Promise.resolve()},getReader(){reads++;throw Error('late read')}}});
    await tick();assert.equal(reads,0);assert.equal(cancels,2);
  }finally{global.setTimeout=originalSet;global.clearTimeout=originalClear}
});

test('Timeout during an awaited stream read cancels both readers and cannot accept a delayed done result', {concurrency:false}, async () => {
  const a=prepared(),originalSet=global.setTimeout,originalClear=global.clearTimeout;let timeout,signal;const releases=[];let cancellations=0;
  global.setTimeout=(fn,ms)=>{assert.equal(ms,18000);timeout=fn;return 9};global.clearTimeout=()=>{};
  try{
    const job=a.fetchVorarlbergBoundaries(options(async(url,request)=>{signal=request.signal;return{status:200,redirected:false,url,
      headers:new Headers({'content-type':url===a.VORARLBERG_BOUNDARY_HITS_URL?'text/xml':'application/json'}),body:{getReader(){return{read(){return new Promise(resolve=>releases.push(resolve))},cancel(){cancellations++;return Promise.resolve()},releaseLock(){}}}}}}));
    await tick();assert.equal(releases.length,2);timeout();await rejects(job);assert.ok(signal.aborted);assert.ok(cancellations>=2);
    releases.forEach(resolve=>resolve({done:true}));await tick();
  }finally{global.setTimeout=originalSet;global.clearTimeout=originalClear}
});

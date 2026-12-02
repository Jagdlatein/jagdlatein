// Isolated public-source doubles only. No provider, address layer, account,
// database, notification, device location or customer territory is accessed.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const PROFILE = { country: 'CH', region: 'SH' }, STAMP = '2026-12-01T10:00:00.000Z';
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const BASE = 'https://wfs.geo.sh.ch/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=sh.administrative_einteilungen.jagdreviere';
const FEATURES = BASE + '&SRSNAME=EPSG:4326&OUTPUTFORMAT=GeoJSON&MAXFEATURES=500', HITS = BASE + '&RESULTTYPE=hits';
const PREFIX = 'sh.administrative_einteilungen.jagdreviere.', WFS = 'http://www.opengis.net/wfs';
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tick = () => new Promise(resolve => setImmediate(resolve));
const ring = (x = 8.6, y = 47.7, size = .01) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon = () => ({ type: 'Polygon', coordinates: [ring()] });
const multipart = () => ({ type: 'MultiPolygon', coordinates: [[ring(), ring(8.602,47.702,.002)], [ring(8.62,47.7,.004)]] });
const feature = (number = '1', identity = uuid(number), geometry = polygon()) => ({ type: 'Feature', id: PREFIX + identity, bbox: [8.4,47.54,8.89,47.82], properties: { name: `Revier ${number}`, nummer: number, uuid: identity }, geometry });
const collection = (features = [feature()]) => ({ type: 'FeatureCollection', bbox: [8.4,47.54,8.89,47.82], features });
const hits = (count = 1, attributes = '', children = '') => `<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="${WFS}" numberOfFeatures="${count}"${attributes}>${children}</wfs:FeatureCollection>`;
function response(body, mime = 'application/json', extra = {}) {
  const value = new Response(typeof body === 'string' || body instanceof Uint8Array || body instanceof ReadableStream ? body : JSON.stringify(body), { status: extra.status || 200, headers: { 'content-type': mime, ...extra.headers } });
  if (extra.url !== undefined) Object.defineProperty(value, 'url', { value: extra.url });
  if (extra.redirected !== undefined) Object.defineProperty(value, 'redirected', { value: extra.redirected });
  return value;
}
function prepared(overrides = {}) {
  const load = createLoader(overrides), server = load('lib/revier-boundaries-server.js'), sources = load('lib/revier-boundary-sources.js');
  return { load, server, sources, source: sources.getRevierBoundarySource('CH','SH'), map: load('lib/revier-map-boundaries.js') };
}
function transport({ raw = collection(), xml = hits(Array.isArray(raw?.features) ? raw.features.length : 1), featureMime = 'application/vnd.geo+json; charset=utf-8', hitsMime = 'text/xml; subtype=gml/3.1.1; charset=utf-8', featureExtra = {}, hitsExtra = {} } = {}) {
  const calls = [];
  const fetcher = async (url, options) => { calls.push({ url, options }); assert.ok([FEATURES,HITS].includes(url), 'Only the fixed address-free complete layer and count may be requested'); return url === HITS ? response(xml,hitsMime,hitsExtra) : response(raw,featureMime,featureExtra); };
  return { fetcher, calls };
}
const options = fetcher => ({ ...PROFILE, fetcher, useCache: false, now: () => Date.parse(STAMP) });

test('SH is an explicitly partial free-use source with metadata date, original authority and no invented CC licence or live counts', () => {
  const source=prepared().source;
  assert.equal(source.id,'ch-sh-jagdreviere-20261125'); assert.equal(source.partial,true); assert.equal(source.area,'Kanton Schaffhausen · veröffentlichte Revierebene');
  assert.equal(source.datasetDate,'2026-11-25'); assert.equal(source.dateLabel,'Metadatenstand'); assert.equal(source.license,'Freie Nutzung · opendata.swiss');
  assert.equal(source.licenseUrl,'https://opendata.swiss/terms-of-use#terms_open'); assert.equal(source.termsUrl,'https://sh.ch/CMS/get/file/d29ded58-2747-4cb3-9410-a2d7fc55e0a0');
  assert.equal(source.url,'https://opendata.swiss/de/dataset/jagdreviere-kanton-schaffhausen'); assert.equal(source.attribution,'Quelle: Geodaten Kanton Schaffhausen · Jagdreviere');
  assert.match(source.description,/keinen bestätigten Geometriestand/); assert.match(source.description,/Nicht unterstützte Originalgeometrien bleiben ohne Form/); assert.match(source.description,/Keine vollständige Kantonsabdeckung/);
  assert.doesNotMatch([source.title,source.area,source.description,source.license].join(' '),/\b(?:32|46|CC0)\b/); assert.ok(Object.isFrozen(source));
});

test('Original numbers identify territories while distinct UUIDs and every polygon part remain checked and unchanged', () => {
  const a=prepared(),raw=collection([feature('1',uuid(1),multipart()),feature('2')]),before=structuredClone(raw);
  const parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:2});
  assert.deepEqual(parsed.entries.map(entry=>entry.id),['1','2']); assert.deepEqual(parsed.entries[0].boundary,raw.features[0].geometry); assert.deepEqual(raw,before);
  assert.deepEqual(parsed.completeness,{numberMatched:2,numberReturned:2,featureCount:2,complete:true,territories:2,protectedAreas:0,ready:2,unsupported:0});
  const map=a.map.createRevierMapBoundaryResponse(parsed,PROFILE),checked=a.map.normalizeRevierMapBoundaries({...map,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});
  assert.ok(checked); assert.deepEqual(checked.entries[0].boundary,raw.features[0].geometry); assert.equal(checked.source.partial,true); assert.equal(checked.source.dateLabel,'Metadatenstand');
  assert.deepEqual(Object.keys(checked.entries[0].boundarySource).sort(),['changed','datasetDate','featureId','fetchedAt','sourceId']); assert.equal(checked.entries[0].boundarySource.featureId,'1');
});

test('Complete source counts retain every unsupported object without a substitute shape or provenance', () => {
  const a=prepared(),bad=polygon(); bad.coordinates[0].splice(3,0,[...bad.coordinates[0][1]]);
  const raw=collection([feature(),feature('2',uuid(2),bad),feature('3',uuid(3),{type:'Point',coordinates:[8.6,47.7]})]),before=structuredClone(raw);
  const parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:3}),map=a.map.createRevierMapBoundaryResponse(parsed,PROFILE);
  assert.equal(parsed.completeness.complete,true); assert.equal(parsed.completeness.featureCount,3); assert.equal(parsed.completeness.ready,1); assert.equal(parsed.completeness.unsupported,2);
  assert.equal(map.entries.length,3); for(const entry of map.entries.slice(1)){assert.equal(entry.status,'unsupported');assert.equal(entry.boundary,null);assert.equal(entry.boundarySource,null);}
  assert.deepEqual(raw,before);
});

test('Missing or conflicting complete-count evidence, pagination and unknown JSON schema fail closed', () => {
  const a=prepared(),raw=collection();
  const bad=[[raw,null],[raw,{count:2}],[raw,{count:'1'}],[raw,{count:0}],[raw,{count:501}],[raw,{count:1,next:'page2'}],
    [{...raw,numberMatched:1},{count:1}],[{...raw,numberReturned:1},{count:1}],[{...raw,next:'page2'},{count:1}],
    [{...raw,links:[{rel:'next',href:'page2'}]},{count:1}],[{...raw,crs:{type:'name',properties:{name:'EPSG:2056'}}},{count:1}]];
  for(const [value,count] of bad)assert.throws(()=>a.server.parseOfficialBoundaries(value,STAMP,a.source,count),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  const missing=collection(); delete missing.bbox; assert.throws(()=>a.server.parseOfficialBoundaries(missing,STAMP,a.source,{count:1}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  const tooMany=collection(Array.from({length:501},(_,i)=>feature(String(i+1)))); assert.throws(()=>a.server.parseOfficialBoundaries(tooMany,STAMP,a.source,{count:501}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('BBox metadata must be finite ordered WGS84 but never clips, replaces or rounds independently valid coordinates', () => {
  const a=prepared();
  for(const bbox of [null,[],[8,47,9],[8,47,9,48,1],['8',47,9,48],[8,NaN,9,48],[8,47,Infinity,48],[181,47,182,48],[8,90,9,91],[9,47,8,48],[8,48,9,47]])assert.throws(()=>a.server.parseOfficialBoundaries({...collection(),bbox},STAMP,a.source,{count:1}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  const raw=collection();raw.bbox=[8.60000008,47.70000001,8.60999999,47.70999999];const before=structuredClone(raw.features[0].geometry);
  raw.features[0].bbox=[8.60000008,47.70000001,8.60999999,47.70999999];
  assert.deepEqual(a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:1}).entries[0].boundary,before);assert.deepEqual(raw.features[0].geometry,before);
});

test('Wrong feature schemas, address fields and duplicate original number or UUID identities reject the whole source', () => {
  const a=prepared(),bad=[
    value=>{delete value.features[0].properties.uuid},value=>{value.features[0].properties.uuid='bad'},value=>{value.features[0].properties.uuid=7},
    value=>{value.features[0].properties.nummer=1},value=>{value.features[0].properties.nummer='bad'},value=>{value.features[0].properties.name='\u0000bad'},
    value=>{value.features[0].properties.email='PRIVATE-ADDRESS-MUST-NOT-ESCAPE'},value=>{value.features[0].properties.strasse='PRIVATE-STREET'},
    value=>{delete value.features[0].id},value=>{value.features[0].id='other.'+uuid(1)},value=>{delete value.features[0].bbox},value=>{value.features[0].bbox=[9,47,8,48]},
    value=>{value.features.push(feature('1',uuid(2)))},value=>{value.features.push(feature('2',uuid(1)))},
    value=>{const identity='ABCDEFAB-0000-4000-8000-000000000001';value.features=[feature('1',identity),feature('2',identity.toLowerCase())]},
  ];
  for(const mutate of bad){const raw=collection();mutate(raw);assert.throws(()=>a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:raw.features.length}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Only the fixed public SH layer and hits URLs are requested together without account, coordinate or authorization fields', async () => {
  const a=prepared(),raw=collection([feature('1',uuid(1),multipart())]),io=transport({raw});
  const result=await a.server.fetchOfficialBoundaries(options(io.fetcher));assert.equal(result.fetchedAt,STAMP);assert.deepEqual(result.entries[0].boundary,raw.features[0].geometry);
  assert.deepEqual(io.calls.map(call=>call.url),[FEATURES,HITS]);for(const call of io.calls){assert.equal(call.options.redirect,'error');assert.ok(call.options.signal instanceof AbortSignal);assert.equal(call.options.headers['Accept-Encoding'],'identity');assert.equal(Object.hasOwn(call.options.headers,'Cookie'),false);assert.equal(Object.hasOwn(call.options.headers,'Authorization'),false);assert.doesNotMatch(call.url,/account|email|private|bbox|pin|position|11111111/i);}
});

test('Only the exact SH GeoJSON request gains its observed vendor JSON MIME; HTML and incompatible bodies remain rejected', async () => {
  for(const featureMime of ['application/vnd.geo+json; charset=utf-8','application/vnd.geo+json','application/json','application/geo+json; charset=utf-8'])assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({featureMime}).fetcher))).entries.length,1);
  for(const featureMime of ['text/html; charset=UTF-8','application/vnd.geo+json; charset=iso-8859-1','application/vnd.geo+json; charset=utf-8; extra=1','text/plain','application/xml'])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({featureMime}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  for(const hitsMime of ['application/vnd.geo+json','application/json','text/html'])await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({hitsMime}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({raw:'<!DOCTYPE html><html>not data</html>'}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Changed URLs, redirects, error statuses and invalid UTF-8 cannot publish a source layer', async () => {
  const bad=[{featureExtra:{redirected:true,url:FEATURES}},{featureExtra:{url:FEATURES+'&PROPERTYNAME=address'}},{featureExtra:{url:'https://example.invalid/other'}},{hitsExtra:{url:HITS+'&next=1'}},{featureExtra:{status:302}},{hitsExtra:{status:503}},{raw:new Uint8Array([123,255,125])},{xml:new Uint8Array([60,255,62])}];
  for(const value of bad)await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport(value).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Empty WFS 1.1 hit collections may use an alias prefix and ordinary escaped metadata without following schema URLs', async () => {
  const extra=' xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml" xmlns:ows="http://www.opengis.net/ows" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:qgs="http://www.qgis.org/gml" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="https://example.invalid/?a=1&amp;b=2"';
  const io=transport({xml:hits(1,extra)});assert.equal((await prepared().server.fetchOfficialBoundaries(options(io.fetcher))).entries.length,1);assert.equal(io.calls.length,2);
  const alias=hits().replaceAll('wfs:','alternate:').replace('xmlns:wfs=','xmlns:alternate=');assert.equal((await prepared().server.fetchOfficialBoundaries(options(transport({xml:alias}).fetcher))).entries.length,1);
});

test('Hit counts reject DTD, declared or numeric entities, children, unknown namespaces and WFS 2 count substitution', async () => {
  const bad=[hits().replace(WFS,WFS+'/2.0'),hits().replace('wfs:FeatureCollection','wfs:ExceptionReport'),hits(1,'','<gml:featureMember/>'),hits(1,'','not-empty'),hits(1,' next="page2"'),hits(1,'','<next>page2</next>'),hits('unknown'),hits(0),hits(501),hits('1.0'),hits('01'),hits(2),hits().replace('numberOfFeatures="1"','numberOfFeatures="&#49;"'),hits().replace('numberOfFeatures="1"','numberOfFeatures="&count;"'),hits().replace('numberOfFeatures="1"','numberMatched="1" numberReturned="0"'),hits(1,' xmlns:gml="https://example.invalid/not-gml"'),hits(1,' xmlns:other="https://example.invalid/other"'),'<!DOCTYPE wfs:FeatureCollection SYSTEM "https://example.invalid/external.dtd">'+hits(),'<!DOCTYPE wfs:FeatureCollection [<!ENTITY count "1">]>'+hits(),hits()+hits(),hits().replace('</wfs:FeatureCollection>',''),'<?other processing?>'+hits()];
  for(const xml of bad){const io=transport({xml});await assert.rejects(prepared().server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(io.calls.length,2);}
});

test('Both transport bodies share the unchanged eight-MiB budget while hits have an independent 64-KiB cap', async () => {
  const a=prepared(),raw=JSON.stringify(collection()),target=a.server.OFFICIAL_BOUNDARY_MAX_BYTES-32,body=Buffer.concat([Buffer.from(raw),Buffer.alloc(target-Buffer.byteLength(raw),32)]);
  await assert.rejects(a.server.fetchOfficialBoundaries(options(transport({raw:body}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  let read=0,cancelled=false;const fetcher=async url=>url===FEATURES?response(collection(),'application/vnd.geo+json'):{status:200,redirected:false,url:HITS,headers:new Headers({'content-type':'text/xml','content-length':String(64*1024+1)}),body:{getReader(){read++;throw Error('Oversized declared hits must not be read')},cancel(){cancelled=true;return Promise.resolve()}}};
  await assert.rejects(prepared().server.fetchOfficialBoundaries(options(fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(read,0);assert.equal(cancelled,true);
  await assert.rejects(prepared().server.fetchOfficialBoundaries(options(transport({xml:' '.repeat(64*1024)+hits()}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Actual source body overflow and false declared byte counts are rejected rather than truncated', async () => {
  const a=prepared();assert.equal(a.server.OFFICIAL_BOUNDARY_MAX_BYTES,8*1024*1024);assert.equal(a.server.OFFICIAL_BOUNDARY_TIMEOUT_MS,18000);
  await assert.rejects(a.server.fetchOfficialBoundaries(options(transport({raw:new Uint8Array(a.server.OFFICIAL_BOUNDARY_MAX_BYTES+1)}).fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  const mismatch=transport({featureExtra:{headers:{'content-length':String(Buffer.byteLength(JSON.stringify(collection()))+1)}}});await assert.rejects(prepared().server.fetchOfficialBoundaries(options(mismatch.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('The unchanged deadline aborts both abort-ignoring source requests and late results cannot replace a fresh cached catalogue', async () => {
  const a=prepared(),set=global.setTimeout,clear=global.clearTimeout,calls=[],waiters=[];let deadline;
  global.setTimeout=(callback,ms,...args)=>{if(ms===a.server.OFFICIAL_BOUNDARY_TIMEOUT_MS){deadline=callback;return{syntheticDeadline:true}}return set(callback,ms,...args)};global.clearTimeout=value=>{if(!value?.syntheticDeadline)clear(value)};
  try{const old=a.server.fetchOfficialBoundaries({...PROFILE,fetcher:(url,request)=>{calls.push({url,request});return new Promise(resolve=>waiters.push({url,resolve}))},now:()=>Date.parse(STAMP)});const rejected=assert.rejects(old,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});await tick();assert.equal(calls.length,2);deadline();await rejected;assert.ok(calls.every(call=>call.request.signal.aborted));}finally{global.setTimeout=set;global.clearTimeout=clear;}
  const io=transport({raw:collection([feature('2')])});assert.equal((await a.server.fetchOfficialBoundaries({...PROFILE,fetcher:io.fetcher,now:()=>Date.parse(STAMP)})).entries[0].id,'2');
  for(const pending of waiters)pending.resolve(pending.url===HITS?response(hits(),'text/xml'):response(collection(),'application/vnd.geo+json'));await tick();
  const cached=await a.server.fetchOfficialBoundaries({...PROFILE,now:()=>Date.parse(STAMP),fetcher(){throw Error('Fresh cache must remain intact')}});assert.equal(cached.entries[0].id,'2');
});

test('Map, list and detail requests share the same counted source and unsupported details cannot gain provenance', async () => {
  const a=prepared(),invalid=polygon();invalid.coordinates[0].splice(3,0,[...invalid.coordinates[0][1]]);const io=transport({raw:collection([feature(),feature('2',uuid(2),invalid)])}),args={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
  const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,id:null,mode:'map'},args),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},args)]),detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},args);
  assert.equal(io.calls.length,2);assert.equal(map.entries.length,2);assert.equal(Object.hasOwn(list.entries[0],'boundary'),false);assert.deepEqual(detail.entry.boundary,map.entries[0].boundary);assert.deepEqual(detail.boundarySource,map.entries[0].boundarySource);
  assert.equal(map.entries[1].boundary,null);assert.equal(map.entries[1].boundarySource,null);await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'2'},args),{code:'REVIER_BOUNDARY_UNSUPPORTED'});assert.equal(io.calls.length,2);
});

test('Oversized source geometry keeps its original object entry, never gains a partial outline and cannot be selected', async () => {
  const count=8193,points=Array.from({length:count-1},(_,i)=>[8.6+.01*Math.cos(i/(count-1)*Math.PI*2),47.7+.01*Math.sin(i/(count-1)*Math.PI*2)]);points.push([...points[0]]);
  const a=prepared(),shape={type:'Polygon',coordinates:[points]},raw=collection([feature('1',uuid(1),shape)]),before=structuredClone(raw),parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:1});
  assert.equal(parsed.entries.length,1);assert.equal(parsed.entries[0].status,'unsupported');assert.equal(parsed.entries[0].boundary,null);assert.equal(parsed.completeness.unsupported,1);assert.deepEqual(raw,before);
  await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},{...options(transport({raw}).fetcher)}),{code:'REVIER_BOUNDARY_UNSUPPORTED'});
});

test('All four existing providers retain their prior MIME gates and unknown source IDs never fetch a fallback', async () => {
  for(const region of ['ZH','LU','TG','NW']){
    const profile=region==='NW'?{country:'DE',region}:{country:'CH',region},a=prepared();let calls=0;
    const fetcher=async url=>{calls++;return response({},'application/vnd.geo+json',{url})};await assert.rejects(a.server.fetchOfficialBoundaries({...profile,fetcher,useCache:false}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.ok(calls>0);
  }
  const a=prepared(),fake={...a.source,id:'unreviewed-source'},unknown=prepared({'./revier-boundary-sources':{...a.sources,getRevierBoundarySource:()=>fake}});let calls=0;
  await assert.rejects(unknown.server.fetchOfficialBoundaries({...PROFILE,useCache:false,fetcher(){calls++;throw Error('No fallback request')}}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(calls,0);
});

test('Authenticated SH map routing checks the current synthetic account twice and never forwards that identity to a provider', async () => {
  const original=global.fetch,io=transport();let current=0;global.fetch=io.fetcher;
  const actor={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:ACCOUNT}},getAccountDatabase(){return{}},async requireCurrentAccount(){current++}};
  try{const route=createLoader({'../../../../lib/course-progress-server':actor})('app/api/revier/boundaries/route.js'),result=await route.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=SH&mode=map')),body=await result.json();
    assert.equal(result.status,200);assert.equal(current,2);assert.equal(body.accountKey,ACCOUNT);assert.equal(body.source.id,'ch-sh-jagdreviere-20261125');assert.equal(body.source.partial,true);assert.match(result.headers.get('cache-control'),/private, no-store/);assert.equal(io.calls.length,2);
    for(const call of io.calls){assert.doesNotMatch(call.url,/11111111|synthetic|email|account|address/);assert.equal(Object.hasOwn(call.options.headers,'Cookie'),false);assert.equal(Object.hasOwn(call.options.headers,'Authorization'),false);}
  }finally{global.fetch=original;}
});

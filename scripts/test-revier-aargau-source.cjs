// Isolated synthetic provider/catalogue doubles. No live endpoint, customer,
// billing, database, location, SMTP or push access is allowed in these tests.
const test = require('node:test'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const PROFILE = { country: 'CH', region: 'AG' }, STAMP = '2026-12-02T15:30:00.000Z';
const ACCOUNT = '11111111-1111-4111-8111-111111111111', SOURCE = 'ch-ag-jagdreviere-20190101';
const BASE = 'https://www.ag.ch/geoportal/rest/services/w_jagdreviere/MapServer/0/query';
const COUNT = BASE + '?where=1%3D1&returnCountOnly=true&f=json';
const IDS = BASE + '?where=1%3D1&returnIdsOnly=true&f=json';
const FEATURES = BASE + '?where=1%3D1&outFields=OBJECTID%2CNUMMER%2CNAME&outSR=4326&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=500&f=geojson';
const CATALOGUE_SHA256 = 'd14beea890b160a11b29403a01c323de10224dbcfc8ec6c9fc4fb71f6179c918';
const clone = value => structuredClone(value), tick = () => new Promise(resolve => setImmediate(resolve));
const ring = (x=8.05,y=47.4,size=.01) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const polygon = () => ({ type:'Polygon', coordinates:[ring()] });
const multipart = () => ({ type:'MultiPolygon', coordinates:[[ring(),ring(8.052,47.402,.002)],[ring(8.07,47.4,.004)]] });
function prepared() {
  const load=createLoader();
  return { load, server:load('lib/revier-boundaries-server.js'), source:load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH','AG'),
    catalogue:load('lib/revier-aargau-catalogue.js'), map:load('lib/revier-map-boundaries.js') };
}
function feature(number=1,name='Biberstein',objectId=91,geometry=polygon()) {
  return { type:'Feature', id:objectId, geometry, properties:{OBJECTID:objectId,NUMMER:number,NAME:name} };
}
const collection = features => ({ type:'FeatureCollection', features });
const fixture = () => collection([feature()]);
function full(a) { return collection(a.catalogue.AG_ORIGINAL_CATALOGUE.map((e,i)=>feature(e.number,e.name,i+1))); }
const confirmation = raw => ({count:raw.features.length,objectIdFieldName:'OBJECTID',objectIds:raw.features.map(f=>f.properties.OBJECTID)});
const parse = (a,raw,evidence=confirmation(raw)) => a.server.parseOfficialBoundaries(raw,STAMP,a.source,evidence);
function response(body,mime='application/json',extra={}) {
  const value=new Response(typeof body==='string'||body instanceof Uint8Array||body instanceof ReadableStream?body:JSON.stringify(body),
    {status:extra.status??200,headers:{'content-type':mime,...extra.headers}});
  for(const key of ['url','redirected']) if(extra[key]!==undefined) Object.defineProperty(value,key,{value:extra[key]});
  return value;
}
function transport(a,setup={}) {
  const raw=setup.raw??full(a), evidence=confirmation(raw), calls=[];
  return { calls, fetcher:async(url,request)=>{
    calls.push({url,request}); assert.ok([COUNT,IDS,FEATURES].includes(url),'Only the three pinned data-minimal AG URLs');
    if(url===COUNT) return response(setup.count??{count:evidence.count},setup.countMime??'application/json',setup.countExtra);
    if(url===IDS) return response(setup.ids??{objectIdFieldName:'OBJECTID',objectIds:evidence.objectIds},setup.idsMime??'application/json',setup.idsExtra);
    return response(setup.body??raw,setup.mime??'application/geo+json; charset=utf-8',setup.extra);
  } };
}
const options=fetcher=>({...PROFILE,fetcher,useCache:false,now:()=>Date.parse(STAMP)});

test('AG source keeps its original 2019 date, free-use terms and visible lease-period limitations',()=>{
  const a=prepared(),s=a.source; assert.ok(s); assert.equal(s.id,SOURCE);assert.equal(s.country,'CH');assert.equal(s.region,'AG');
  assert.equal(s.datasetDate,'2019-01-01');assert.ok(Object.isFrozen(s));
  assert.equal(s.licenseUrl,'https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere3');
  assert.equal(s.termsUrl,'https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1');
  assert.match(s.attribution,/Daten des Kantons Aargau/);assert.doesNotMatch(s.license,/CC0|CC BY/);
  for(const pattern of [/2019/,/2019.?2026/,/2027.?2034/,/nicht bestätigt|keine Bestätigung|bestätigt weder/]) assert.match(s.description,pattern);
  const p=a.load('lib/revier-provenance.js');assert.equal(p.getRevierBoundaryDateLabel(SOURCE),'Datenstand');
});

test('The frozen 180-pair role catalogue matches the independently read original attribute snapshot',()=>{
  const {AG_ORIGINAL_CATALOGUE:c,AG_ORIGINAL_OBJECT_COUNT:n,getAargauBoundaryKind:kind}=prepared().catalogue;
  assert.equal(n,180);assert.equal(c.length,180);assert.ok(Object.isFrozen(c));assert.ok(c.every(Object.isFrozen));
  const sorted=[...c].sort((a,b)=>a.number-b.number);assert.equal(createHash('sha256').update(JSON.stringify(sorted)).digest('hex'),CATALOGUE_SHA256);
  assert.equal(c.filter(e=>e.kind==='territory').length,178);assert.equal(c.filter(e=>e.kind==='special-area').length,2);
  assert.equal(kind(301,'Klingnauer Stausee'),'special-area');assert.equal(kind('900','Flachsee'),'special-area');assert.equal(kind(1,'Biberstein'),'territory');
  for(const e of c){assert.equal(kind(e.number,e.name),e.kind);assert.equal(kind(String(e.number),e.name),e.kind);assert.equal(kind(e.number,e.name+' '),null);}
  for(const n of [null,{},[],true,0,-1,1.5,'01','1.0','+1',' 1','1 ',NaN,Infinity])assert.equal(kind(n,'Biberstein'),null);
});

test('Original NUMMER identifies a territory separately from OBJECTID and all multipart coordinates remain unchanged',()=>{
  const a=prepared(),raw=collection([feature(2,'Buchs',20),feature(1,'Biberstein',91,multipart())]),before=clone(raw),r=parse(a,raw);
  assert.deepEqual(r.entries.map(e=>e.id),['1','2']);assert.equal(r.entries[0].name,'Biberstein');assert.deepEqual(r.entries[0].boundary,raw.features[1].geometry);
  assert.deepEqual(r.completeness,{numberMatched:2,numberReturned:2,featureCount:2,complete:true,territories:2,protectedAreas:0,ready:2,unsupported:0});assert.deepEqual(raw,before);
});

test('Complete synthetic map retains 178 territories and two exact special areas without a blanket hunting-ban claim',()=>{
  const a=prepared(),raw=full(a),r=parse(a,raw),mapped=a.map.createRevierMapBoundaryResponse(r,PROFILE);
  assert.equal(r.entries.length,180);assert.equal(r.completeness.territories,178);assert.equal(r.completeness.protectedAreas,2);assert.equal(r.completeness.ready,180);
  const normalized=a.map.normalizeRevierMapBoundaries({...mapped,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});assert.ok(normalized);assert.equal(normalized.entries.length,180);
  for(const e of r.entries.filter(e=>e.kind==='special-area')){assert.ok(['301','900'].includes(e.id));assert.match(e.message,/örtliche|Regelung/);assert.doesNotMatch(e.message,/generell verboten|pauschales Jagdverbot/);}
});

test('Unknown, renamed and misclassified ordinary or special-area number/name pairs require source review',()=>{
  const a=prepared();for(const f of [feature(1,'Biberstein neu'),feature(900,'Neues Revier'),feature(301,'Flachsee'),feature(900,'Klingnauer Stausee'),feature(999,'Unbekannt')])
    assert.throws(()=>parse(a,collection([f])),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Unsupported original geometry retains original identity and role without substituted boundary or provenance',()=>{
  const a=prepared(),bad=polygon();bad.coordinates[0].splice(3,0,[...bad.coordinates[0][1]]);
  const raw=collection([feature(),feature(2,'Buchs',92,bad),feature(900,'Flachsee',93,{type:'Point',coordinates:[8.05,47.4]})]),before=clone(raw),r=parse(a,raw);
  assert.equal(r.completeness.ready,1);assert.equal(r.completeness.unsupported,2);assert.equal(r.completeness.protectedAreas,1);
  for(const e of r.entries.filter(e=>e.status==='unsupported'))assert.equal(e.boundary,null);assert.deepEqual(raw,before);
  const m=a.map.createRevierMapBoundaryResponse(r,PROFILE);for(const e of m.entries.filter(e=>e.status==='unsupported'))assert.equal(e.boundarySource,null);
});

test('Unknown top-level, feature or attribute fields never pass through the AG source',()=>{
  const a=prepared(),mutations=[x=>x.next='page2',x=>x.crs={type:'name',properties:{name:'EPSG:2056'}},x=>x.bbox=[8,47,9,48],x=>x.features[0].extra='not-original',
    x=>x.features[0].bbox=[8,47,9,48],x=>x.features[0].properties.PAECHTER='PRIVATE',x=>x.features[0].properties.email='private@example.invalid',x=>x.features[0].properties.STATUS=1];
  for(const change of mutations){const raw=fixture();change(raw);assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Malformed, missing, disagreeing and duplicate source identities or territorial numbers fail closed',()=>{
  const a=prepared(),mutations=[x=>delete x.features[0].id,x=>x.features[0].id='91',x=>x.features[0].id=92,x=>delete x.features[0].properties.OBJECTID,
    x=>x.features[0].properties.OBJECTID='91',x=>x.features[0].properties.OBJECTID=0,x=>x.features[0].properties.NUMMER='1',x=>x.features[0].properties.NUMMER=1.5,
    x=>x.features[0].properties.NUMMER=-1,x=>x.features[0].properties.NAME=' Biberstein',x=>x.features[0].properties.NAME='Biberstein\0',x=>delete x.features[0].properties.NAME];
  for(const change of mutations){const raw=fixture();change(raw);assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
  for(const raw of [collection([feature(),feature(1,'Biberstein',92)]),collection([feature(),feature(2,'Buchs',91)])])assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Separate count and object-ID evidence must exactly agree with every returned feature',()=>{
  const a=prepared(),raw=fixture(),bad=[null,{},[],{count:1},{...confirmation(raw),count:0},{...confirmation(raw),count:'1'},{...confirmation(raw),count:2},
    {...confirmation(raw),objectIds:[92]},{...confirmation(raw),objectIds:['91']},{...confirmation(raw),objectIds:[91,91]},
    {...confirmation(raw),objectIdFieldName:'NUMMER'},{...confirmation(raw),next:'page2'}];
  for(const evidence of bad)assert.throws(()=>parse(a,raw,evidence),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('The unchanged 500-feature cap rejects excessive input without truncating the source',()=>{
  const a=prepared(),raw=collection(Array.from({length:501},(_,i)=>feature(1,'Biberstein',i+1)));
  assert.equal(a.server.OFFICIAL_BOUNDARY_MAX_BYTES,8*1024*1024);assert.equal(a.server.OFFICIAL_BOUNDARY_TIMEOUT_MS,18000);
  assert.throws(()=>parse(a,raw),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Live transport obtains only the three pinned attribute-minimal URLs and preserves all 180 rows',async()=>{
  const a=prepared(),io=transport(a),r=await a.server.fetchOfficialBoundaries(options(io.fetcher));assert.equal(r.entries.length,180);
  assert.deepEqual(io.calls.map(c=>c.url),[COUNT,IDS,FEATURES]);
  for(const c of io.calls){assert.equal(c.request.redirect,'error');assert.ok(c.request.signal instanceof AbortSignal);assert.equal(c.request.headers['Accept-Encoding'],'identity');
    assert.equal(c.request.headers.Cookie,undefined);assert.equal(c.request.headers.Authorization,undefined);assert.doesNotMatch(c.url,/paecht|pacht|email|adresse|account|11111111|position|bbox/i);}
});

test('Incomplete or changed live catalogue and renamed roles cannot be presented as full AG coverage',async()=>{
  for(const make of [a=>{const r=full(a);r.features.pop();return r;},a=>{const r=full(a);r.features[0].properties.NAME+=' neu';return r;},a=>{const r=full(a);r.features.push(feature(999,'Neu',901));return r;}]){
    const a=prepared(),io=transport(a,{raw:make(a)});await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  }
});

test('Transport rejects provider error envelopes, extra count/ID fields and transfer-limit or pagination claims',async()=>{
  const cases=[{count:{count:180,error:{message:'private'}}},{count:{count:180,exceededTransferLimit:true}},
    {count:{count:180,next:'page2'}},{ids:{objectIdFieldName:'OBJECTID',objectIds:[],error:{message:'private'}}},
    {ids:{objectIdFieldName:'OBJECTID',objectIds:[],links:[{rel:'next',href:'page2'}]}},{count:{count:179}}];
  for(const setup of cases){const a=prepared(),io=transport(a,setup);await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('Redirects, changed URLs, non-200 statuses, false declared lengths and invalid UTF-8 fail before publication',async()=>{
  const cases=[{extra:{url:FEATURES+'&outFields=*'}},{extra:{redirected:true,url:FEATURES}},{countExtra:{status:503}},{idsExtra:{status:302}},
    {idsExtra:{url:IDS+'&next=1'}},{extra:{headers:{'content-length':'99999'}}},{body:new Uint8Array([123,255,125])}];
  for(const setup of cases){const a=prepared(),io=transport(a,setup);await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});}
});

test('JSON service responses reject HTML/XML or unsupported compression rather than accepting a sign-in page',async()=>{
  for(const setup of [{mime:'text/html'},{mime:'text/plain'},{countMime:'application/xml'},{idsMime:'text/html'},{extra:{headers:{'content-encoding':'gzip'}}},
    {extra:{headers:{'content-encoding':'br'}}},{body:'<!DOCTYPE html><html>not a layer</html>'}]){
    const a=prepared(),io=transport(a,setup);await assert.rejects(a.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'},JSON.stringify(setup));
  }
});

test('The eight-MiB body limit cancels a declared overflow before reading and rejects streamed overflow',async()=>{
  const a=prepared(),ordinary=transport(a),state={reads:0,cancels:0};
  const fetcher=async(url,request)=>url!==FEATURES?ordinary.fetcher(url,request):{status:200,redirected:false,url:FEATURES,
    headers:new Headers({'content-type':'application/geo+json','content-length':String(8*1024*1024+1)}),
    body:{getReader(){state.reads++;throw Error('Must not read oversized body');},cancel(){state.cancels++;return Promise.resolve();}}};
  await assert.rejects(a.server.fetchOfficialBoundaries(options(fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});assert.equal(state.reads,0);assert.equal(state.cancels,1);
  const b=prepared(),io=transport(b,{body:new Uint8Array(8*1024*1024+1)});await assert.rejects(b.server.fetchOfficialBoundaries(options(io.fetcher)),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Map, geometry-free list and detail share one verified cached catalogue while special areas cannot be adopted',async()=>{
  const a=prepared(),io=transport(a),args={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
  const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},args),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},args)]);
  assert.equal(io.calls.length,3);assert.equal(map.entries.length,180);assert.equal(list.entries.length,180);assert.ok(list.entries.every(e=>!Object.hasOwn(e,'boundary')));
  for(const id of ['301','900'])await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id},args),{code:'REVIER_BOUNDARY_PROTECTED',status:422});
  const detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},args);assert.deepEqual(detail.entry.boundary,map.entries.find(e=>e.id==='1').boundary);assert.equal(detail.boundarySource.featureId,'1');assert.equal(io.calls.length,3);
});

test('Map DTO refuses forged roles, renamed pairs, counts, source metadata and another account',()=>{
  const a=prepared(),body={...a.map.createRevierMapBoundaryResponse(parse(a,full(a)),PROFILE),accountKey:ACCOUNT},normalize=x=>a.map.normalizeRevierMapBoundaries(x,{...PROFILE,accountKey:ACCOUNT});
  assert.ok(normalize(body));for(const change of [x=>x.entries.find(e=>e.id==='301').kind='territory',x=>x.entries.find(e=>e.id==='1').kind='special-area',
    x=>x.entries.find(e=>e.id==='900').name='Unbekannt',x=>x.completeness.protectedAreas=0,x=>x.accountKey='22222222-2222-4222-8222-222222222222',
    x=>x.source.datasetDate='2026-12-02',x=>x.entries[0].email='private@example.invalid']){const bad=clone(body);change(bad);assert.equal(normalize(bad),null);}
});

test('A source request that ignores abort cannot publish after the deadline or replace newer cached data',async()=>{
  const a=prepared(),originalSet=global.setTimeout,originalClear=global.clearTimeout,pending=[],calls=[];let deadline;
  global.setTimeout=(fn,ms,...args)=>ms===18000?(deadline=fn,{own:true}):originalSet(fn,ms,...args);global.clearTimeout=id=>id?.own?undefined:originalClear(id);
  try{const job=a.server.fetchOfficialBoundaries({...PROFILE,fetcher:(url,request)=>{calls.push(request);return new Promise(resolve=>pending.push({url,resolve}));},now:()=>Date.parse(STAMP)}),reject=assert.rejects(job,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
    await tick();assert.equal(calls.length,3);deadline();await reject;assert.ok(calls.every(c=>c.signal.aborted));
  }finally{global.setTimeout=originalSet;global.clearTimeout=originalClear;}
  const io=transport(a),fresh=await a.server.fetchOfficialBoundaries({...PROFILE,fetcher:io.fetcher,now:()=>Date.parse(STAMP)});
  const raw=full(a),evidence=confirmation(raw);for(const p of pending)p.resolve(response(p.url===COUNT?{count:180}:p.url===IDS?{objectIdFieldName:'OBJECTID',objectIds:evidence.objectIds}:raw));
  await tick();assert.equal(await a.server.fetchOfficialBoundaries({...PROFILE,now:()=>Date.parse(STAMP),fetcher(){throw Error('Use fresh cache');}}),fresh);
});

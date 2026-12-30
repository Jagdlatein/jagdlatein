// Synthetic provider/API/client fixtures only. No live source, account,
// database, browser, message, map tile or personal territory is accessed.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { createServer } = require('node:http');
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const STAMP = '2026-12-30T16:00:00.000Z';
const profile = { country: 'CH', region: 'ZH' };
const polygon = () => ({ type: 'Polygon', coordinates: [[[8,47],[8.02,47],[8.02,47.02],[8,47.02],[8,47]]] });
const hole = () => ({ type: 'Polygon', coordinates: [polygon().coordinates[0], [[8.004,47.004],[8.008,47.004],[8.008,47.008],[8.004,47.008],[8.004,47.004]]] });
const multipart = () => ({ type: 'MultiPolygon', coordinates: [hole().coordinates, [[[8.04,47],[8.05,47],[8.05,47.01],[8.04,47.01],[8.04,47]]]] });
const feature = (id, geometry = polygon()) => ({ type: 'Feature', properties: { revnr: id, reviername: `Synthetisches Revier ${id}`, jagdbeznr: 1, jagdbezirk: 'Amt' }, geometry });
const collection = features => ({ type: 'FeatureCollection', numberMatched: features.length, features });
const response = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const zhId = i => String(i < 180 ? i + 1 : i + 2); // 181 cannot be a ready object.
const zhCatalogue = (count, name = i => 'Synthetisches Revier ' + zhId(i)) => ({
  './revier-zurich-catalogue.json': Array.from({ length: count }, (_, i) => [zhId(i), name(i), 1]),
});
const ready = (count = 3, name) => { const load = createLoader(zhCatalogue(count, name)); return { load, server: load('lib/revier-boundaries-server.js'), map: load('lib/revier-map-boundaries.js'), sources: load('lib/revier-boundary-sources.js') }; };
function prepared(extra = {}) {
  const a = ready(), raw = collection([feature(1), feature(2, multipart()), feature(3, { type: 'Point', coordinates: [8,47] })]);
  const catalog = a.server.parseOfficialBoundaries(raw, STAMP);
  const body = a.map.createRevierMapBoundaryResponse(catalog, profile);
  return { ...a, catalog, body, authenticated: { ...body, accountKey: ACCOUNT }, raw, ...extra };
}
async function loopback(handler) {
  const wire=[];
  const server=createServer(async(req,res)=>{try{const response=await handler(req.url),body=Buffer.from(await response.arrayBuffer());wire.push(body.length);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(body);}catch{res.writeHead(500);res.end('Isolated handler failed');}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return{url:'http://127.0.0.1:'+server.address().port,wire,close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}

test('Map is the only new query mode; ordinary list/id shapes remain identical and conflicting inputs fail closed', () => {
  const { server } = ready();
  assert.deepEqual(server.validateBoundarySelection(new URLSearchParams('country=CH&region=ZH')), { country:'CH',region:'ZH',id:null });
  assert.deepEqual(server.validateBoundarySelection(new URLSearchParams('country=CH&region=ZH&id=2')), { country:'CH',region:'ZH',id:'2' });
  assert.deepEqual(server.validateBoundarySelection(new URLSearchParams('country=CH&region=ZH&mode=map')), { country:'CH',region:'ZH',id:null,mode:'map' });
  for (const suffix of ['mode=', 'mode=all', 'mode=map&mode=map', 'mode=map&id=1', 'mode=map&bbox=8,47,9,48', 'mode=map&url=https://evil.invalid', 'mode=map&id=', 'mode=map&country=DE']) {
    assert.throws(() => server.validateBoundarySelection(new URLSearchParams('country=CH&region=ZH&' + suffix)), { code:'INVALID_REVIER_BOUNDARY' });
  }
});

test('One complete catalog projects every exact ready shape and explicitly retains unsupported objects without a substitute', () => {
  const a = prepared();
  assert.equal(a.body.available,true); assert.equal(a.body.mode,'map'); assert.equal(a.body.entries.length,3);
  assert.deepEqual(a.body.entries.find(entry=>entry.id==='2').boundary,multipart());
  const unsupported=a.body.entries.find(entry=>entry.id==='3');
  assert.equal(unsupported.status,'unsupported'); assert.equal(unsupported.boundary,null); assert.equal(unsupported.boundarySource,null);
  assert.equal(a.body.completeness.featureCount,3); assert.equal(a.body.completeness.ready,2); assert.equal(a.body.completeness.unsupported,1);
  assert.match(a.body.message,/Keine vollständige DACH-Abdeckung/); assert.match(a.body.message,/Ohne Jagdbezirk/); assert.equal(a.body.completeness.referenceAreas,0);
  for(const entry of a.body.entries.filter(entry=>entry.status==='ready'))assert.deepEqual(entry.boundarySource,{sourceId:a.body.source.id,featureId:entry.id,datasetDate:a.body.source.datasetDate,fetchedAt:STAMP,changed:false});
});

test('The pure client validator binds exact account, jurisdiction, source and immutable geometry/provenance', () => {
  const a=prepared(), out=a.map.normalizeRevierMapBoundaries(structuredClone(a.authenticated),{...profile,accountKey:ACCOUNT});
  assert.ok(out); assert.equal(out.accountKey,ACCOUNT); assert.strictEqual(out.source,a.sources.getRevierBoundarySource('CH','ZH'));
  assert.ok(Object.isFrozen(out));assert.ok(Object.isFrozen(out.entries));assert.ok(Object.isFrozen(out.entries[0]));assert.ok(Object.isFrozen(out.entries[0].boundary.coordinates[0][0]));assert.ok(Object.isFrozen(out.entries[0].boundarySource));
  for(const context of [{...profile,accountKey:OTHER},{country:'CH',region:'LU',accountKey:ACCOUNT},{...profile,accountKey:''},{...profile},{}])assert.equal(a.map.normalizeRevierMapBoundaries(a.authenticated,context),null);
  assert.equal(a.map.normalizeRevierMapBoundaries(a.authenticated),null);
});

test('Forged map source metadata, attribution, account, completeness and entry provenance reject the complete response', () => {
  const a=prepared(), mutations=[
    b=>{b.accountKey=OTHER;},b=>{b.mode='list';},b=>{b.extra=true;},b=>{delete b.accountKey;},
    b=>{b.source.url='https://evil.invalid';},b=>{b.source.attribution='Invented';},b=>{b.source.datasetDate='2026-11-29';},b=>{b.source.extra=true;},
    b=>{b.fetchedAt='2026-02-30T16:00:00.000Z';},b=>{b.completeness.complete=false;},b=>{b.completeness.featureCount=2;},b=>{b.completeness.ready=3;},b=>{b.completeness.protectedAreas=1;},b=>{b.completeness.referenceAreas=1;},
    b=>{b.entries[1].id=b.entries[0].id;},b=>{b.entries[0].boundarySource.changed=true;},b=>{b.entries[0].boundarySource.featureId='2';},b=>{b.entries[0].boundarySource.fetchedAt='2026-12-29T16:00:00.000Z';},b=>{b.entries[0].boundarySource=null;},
    b=>{b.entries[0].name='bad\u0000name';},b=>{b.entries[0].id=1;},b=>{b.entries[0].kind='federal-ban';},b=>{b.entries[0].districtNumber='unexpected';},
    b=>{b.entries[2].boundary=polygon();},b=>{b.entries[2].boundarySource=b.entries[0].boundarySource;},
  ];
  for(const mutate of mutations){const value=structuredClone(a.authenticated);mutate(value);assert.equal(a.map.normalizeRevierMapBoundaries(value,{...profile,accountKey:ACCOUNT}),null);}
});

test('Invalid holes or an oversize ring in a claimed ready object are never clipped or downgraded silently by the client', () => {
  const a=prepared();
  const bad=structuredClone(a.authenticated);bad.entries[0].boundary.coordinates.push([[9,48],[9.01,48],[9.01,48.01],[9,48]]);
  assert.equal(a.map.normalizeRevierMapBoundaries(bad,{...profile,accountKey:ACCOUNT}),null);
  const long=structuredClone(a.authenticated);long.entries[0].boundary.coordinates=[Array.from({length:8193},()=>[8,47])];
  assert.equal(a.map.normalizeRevierMapBoundaries(long,{...profile,accountKey:ACCOUNT}),null);
  assert.deepEqual(a.body.entries[1].boundary,multipart(),'a rejected incoming payload cannot alter the valid retained catalog');
});

test('LU map retains both ban categories and their attribution while preserving the existing prohibition on territory adoption', async () => {
  const a=ready(), source=a.sources.getRevierBoundarySource('CH','LU');
  const features=['0','1','2'].map((status,index)=>({type:'Feature',properties:{OBJECTID:index+100,REV_NR:index+1,STATUS:status,REV_NAME:'Originalobjekt '+(index+1)},geometry:polygon()}));
  const confirmation={count:3,objectIdFieldName:'OBJECTID',objectIds:[100,101,102]};
  const catalog=a.server.parseOfficialBoundaries({type:'FeatureCollection',features},STAMP,source,confirmation);
  const body=a.map.createRevierMapBoundaryResponse(catalog,{country:'CH',region:'LU'}),client=a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{country:'CH',region:'LU',accountKey:ACCOUNT});
  assert.match(client.message,/Banngebiete sind keine Jagdreviere/);
  assert.ok(client);assert.deepEqual(client.entries.map(x=>x.kind),['territory','federal-ban','cantonal-ban']);assert.ok(client.entries.every(x=>x.boundary));assert.equal(client.completeness.protectedAreas,2);assert.equal(client.source.attribution,'rawi Kanton Luzern');
  const fetcher=async url=>response(url.includes('returnCountOnly')?{count:3}:url.includes('returnIdsOnly')?{objectIdFieldName:'OBJECTID',objectIds:[100,101,102]}:{type:'FeatureCollection',features});
  await assert.rejects(a.server.getOfficialBoundaryResponse({country:'CH',region:'LU',id:'2'},{fetcher,useCache:false,now:()=>Date.parse(STAMP)}),{code:'REVIER_BOUNDARY_PROTECTED'});
});

test('Wesel keeps distinct original object IDs even when district numbers match, with explicit regional partial coverage', () => {
  const a=ready(),source=a.sources.getRevierBoundarySource('DE','NW');
  const features=[1,2].map(id=>({type:'Feature',id,properties:{name_jagdbezirk:'Wesel Objekt '+id,nr_jagdbezirk:'gleich-7'},geometry:polygon()}));
  const catalog=a.server.parseOfficialBoundaries({type:'FeatureCollection',numberMatched:2,numberReturned:2,features},STAMP,source);
  const body=a.map.createRevierMapBoundaryResponse(catalog,{country:'DE',region:'NW'}),out=a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{country:'DE',region:'NW',accountKey:ACCOUNT});
  assert.ok(out);assert.deepEqual(out.entries.map(x=>x.id),['1','2']);assert.deepEqual(out.entries.map(x=>x.districtNumber),['gleich-7','gleich-7']);assert.equal(out.source.partial,true);assert.equal(out.source.area,'Kreis Wesel');assert.match(out.source.description,/Keine vollständige Abdeckung/);
});

test('One provider fetch serves the complete map plus unchanged geometry-free list and single-ID response without N+1', async () => {
  const a=ready(2),calls=[],raw=collection([feature(1),feature(2,multipart())]);
  const options={now:()=>Date.parse(STAMP),fetcher:async(url,opts)=>{calls.push([url,opts]);return response(raw);}};
  const map=await a.server.getOfficialBoundaryResponse({...profile,id:null,mode:'map'},options);
  assert.equal(map.entries.length,2);assert.ok(map.entries.every(x=>x.boundary));
  const list=await a.server.getOfficialBoundaryResponse({...profile,id:null},options),detail=await a.server.getOfficialBoundaryResponse({...profile,id:'2'},options);
  assert.equal(calls.length,1);assert.ok(list.entries.every(x=>!Object.hasOwn(x,'boundary')));assert.equal(Object.hasOwn(list,'mode'),false);assert.equal(Object.hasOwn(detail,'mode'),false);assert.deepEqual(detail.entry.boundary,multipart());
  assert.equal(new URL(calls[0][0]).origin,'https://maps.zh.ch');assert.equal(calls[0][1].redirect,'error');assert.equal(Object.hasOwn(calls[0][1].headers,'Cookie'),false);
});

test('Unsupported regions return an explicit empty unavailable map and never fetch or guess another region', async () => {
  const a=ready(),otherProfile={country:'AT',region:'OOE'};
  const body=await a.server.getOfficialBoundaryResponse({...otherProfile,id:null,mode:'map'},{fetcher(){throw Error('Must not fetch');}});
  assert.deepEqual(Object.keys(body).sort(),['available','mode','source','fetchedAt','completeness','entries','message'].sort());assert.equal(body.available,false);assert.equal(body.source,null);assert.equal(body.completeness,null);assert.deepEqual(body.entries,[]);
  assert.ok(a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...otherProfile,accountKey:ACCOUNT}));
  assert.equal(a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...profile,accountKey:ACCOUNT}),null);
});

test('Partial provider responses remain unavailable in map mode instead of becoming an apparent complete layer', async () => {
  for(const patch of [{numberMatched:2},{next:'https://maps.zh.ch/next'},{links:[{rel:'next',href:'page2'}]},{numberReturned:0}]){
    const a=ready(1);await assert.rejects(a.server.getOfficialBoundaryResponse({...profile,id:null,mode:'map'},{useCache:false,now:()=>Date.parse(STAMP),fetcher:async()=>response({...collection([feature(1)]),...patch})}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  }
});

test('Eight-MiB decoded response bound rejects a whole large catalogue rather than dropping ready geometries', () => {
  const a=ready(240,i=>'Large '+i),source=a.sources.getRevierBoundarySource('CH','ZH');
  const geometry={type:'Polygon',coordinates:[Array.from({length:999},(_,i)=>[8+Math.cos(i/999*Math.PI*2)*.02,47+Math.sin(i/999*Math.PI*2)*.02])]};geometry.coordinates[0].push(geometry.coordinates[0][0]);
  const entries=Array.from({length:240},(_,i)=>({id:zhId(i),name:'Large '+i,kind:'territory',status:'ready',message:'Vollständig',boundary:geometry}));
  const catalog={source,fetchedAt:STAMP,entries,completeness:{numberMatched:240,numberReturned:null,featureCount:240,complete:true,territories:240,protectedAreas:0,referenceAreas:0,ready:240,unsupported:0}};
  assert.ok(Buffer.byteLength(JSON.stringify(catalog))>a.map.REVIER_MAP_BOUNDARY_LIMITS.bytes);assert.equal(a.map.createRevierMapBoundaryResponse(catalog,profile),null);
  assert.equal(catalog.entries.length,240);assert.deepEqual(catalog.entries[239].boundary,geometry);
});

test('Aggregate projection limits are explicit and a budget failure rejects the complete client payload', () => {
  const a=prepared();assert.deepEqual(a.map.REVIER_MAP_BOUNDARY_LIMITS,{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});assert.ok(Object.isFrozen(a.map.REVIER_MAP_BOUNDARY_LIMITS));
  let budget;
  const geometry=a.load('lib/revier-geometry.js');
  const constrained=createLoader({...zhCatalogue(3),'./revier-geometry':{...geometry,createRevierGeometryBudget(limit){budget=limit;return geometry.createRevierGeometryBudget(limit);},revierGeometryInfo(){return{positions:250001};}}})('lib/revier-map-boundaries.js');
  assert.equal(constrained.normalizeRevierMapBoundaries(a.authenticated,{...profile,accountKey:ACCOUNT}),null);assert.equal(budget,12000000);
  const oversized=structuredClone(a.authenticated);oversized.entries=Array.from({length:501},(_,i)=>({...oversized.entries[0],id:String(i+1)}));
  assert.equal(a.map.normalizeRevierMapBoundaries(oversized,{...profile,accountKey:ACCOUNT}),null);
});

test('Real boundary API preserves current-account checks before and after the complete map and returns the exact account generation', async () => {
  const previous=global.fetch;let providerCalls=0,identityChecks=0;
  global.fetch=async()=>{providerCalls++;return response(collection([feature(1),feature(2,hole())]));};
  const session={email:'synthetic@example.invalid',accountGeneration:ACCOUNT};
  const actor={requireAccountSession(){return session;},getAccountDatabase(){return{};},async requireCurrentAccount(){identityChecks++;}};
  try{
    const route=createLoader({...zhCatalogue(2),'../../../../lib/course-progress-server':actor})('app/api/revier/boundaries/route.js');
    const result=await route.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH&mode=map')),body=await result.json();
    assert.equal(result.status,200);assert.equal(providerCalls,1);assert.equal(identityChecks,2);assert.equal(body.accountKey,ACCOUNT);assert.equal(body.entries.length,2);assert.ok(body.entries.every(x=>x.boundary));assert.match(result.headers.get('cache-control'),/private, no-store/);
    const revoked=createLoader({...zhCatalogue(2),'../../../../lib/course-progress-server':{...actor,async requireCurrentAccount(){identityChecks++;if(identityChecks===4)throw Object.assign(Error('Revoked'),{status:401});}}})('app/api/revier/boundaries/route.js');
    const denied=await revoked.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH&mode=map'));
    assert.equal(denied.status,401);assert.equal(Object.hasOwn(await denied.json(),'entries'),false);
  }finally{global.fetch=previous;}
});

test('The real API gzip-codes a complete map over three MiB and native HTTP fetch decompresses every geometry', async () => {
  const previous=global.fetch;let providerCalls=0;
  const ring=Array.from({length:999},(_,i)=>[8+Math.cos(i/999*Math.PI*2)*.02,47+Math.sin(i/999*Math.PI*2)*.02]);ring.push(ring[0]);
  const raw=collection(Array.from({length:126},(_,i)=>feature(i+1,{type:'Polygon',coordinates:[ring]})));
  const bytes=Buffer.byteLength(JSON.stringify(raw));assert.ok(bytes>3*1024*1024);assert.ok(bytes<8*1024*1024,'fixture reaches the map-output limit before the unchanged provider transport limit');
  global.fetch=async()=>{providerCalls++;return response(raw);};
  const actor={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:ACCOUNT};},getAccountDatabase(){return{};},async requireCurrentAccount(){}};
  let http;
  try{
    const route=createLoader({...zhCatalogue(126),'../../../../lib/course-progress-server':actor})('app/api/revier/boundaries/route.js');
    http=await loopback(url=>route.GET(new Request('https://jagdlatein.de'+url)));
    const result=await previous(http.url+'/api/revier/boundaries?country=CH&region=ZH&mode=map',{credentials:'omit'}),decoded=await result.text(),body=JSON.parse(decoded);
    assert.equal(result.status,200);assert.equal(result.headers.get('content-encoding'),'gzip');assert.ok(Number(result.headers.get('content-length'))<=3*1024*1024);assert.equal(Number(result.headers.get('content-length')),http.wire[0]);assert.ok(Buffer.byteLength(decoded)>3*1024*1024);assert.ok(Buffer.byteLength(decoded)<=8*1024*1024);
    assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal(result.headers.get('vary'),'Cookie');assert.equal(result.headers.get('x-content-type-options'),'nosniff');
    assert.equal(body.accountKey,ACCOUNT);assert.equal(body.entries.length,126);assert.ok(body.entries.every(x=>x.status==='ready'));assert.deepEqual(body.entries[125].boundary.coordinates[0],ring);assert.equal(providerCalls,1);
    const normal=createLoader(zhCatalogue(126))('lib/revier-map-boundaries.js').normalizeRevierMapBoundaries(body,{...profile,accountKey:ACCOUNT});assert.ok(normal);assert.equal(normal.entries.length,126);
  }finally{global.fetch=previous;await http?.close();}
});

test('Small map, list and detail responses retain ordinary JSON while uncompressible or decoded oversize maps fail whole',async()=>{
  const a=prepared(),small=a.server.officialBoundaryHttpResponse(a.authenticated);assert.equal(small.headers.get('content-encoding'),null);assert.deepEqual(await small.json(),a.authenticated);
  for(const value of [{available:true,entries:[]},{available:true,entry:{id:'1'}}]){const response=a.server.officialBoundaryHttpResponse(value);assert.equal(response.headers.get('content-encoding'),null);assert.deepEqual(await response.json(),value);}
  const noise=Buffer.alloc(3*1024*1024);let stream=0x72e8a1b3;for(let i=0;i<noise.length;i++){stream^=stream<<13;stream^=stream>>>17;stream^=stream<<5;noise[i]=stream&255;}
  assert.throws(()=>a.server.officialBoundaryHttpResponse({mode:'map',syntheticNoise:noise.toString('hex')}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  assert.throws(()=>a.server.officialBoundaryHttpResponse({mode:'map',syntheticOversize:'a'.repeat(8*1024*1024)}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
});

test('Anonymous, aborted or conflicting map API requests expose no geometries and never bypass request/account guards', async () => {
  let provider=0,current=0;const original=global.fetch;global.fetch=async()=>{provider++;return response(collection([feature(1)]));};
  try{
    const denied=createLoader({'../../../../lib/course-progress-server':{requireAccountSession(){throw Object.assign(Error('Sign in'),{status:401});},getAccountDatabase(){throw Error('No database');},requireCurrentAccount(){throw Error('No identity lookup');}}})('app/api/revier/boundaries/route.js');
    const result=await denied.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH&mode=map'));assert.equal(result.status,401);assert.equal(provider,0);
    const actor={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:ACCOUNT};},getAccountDatabase(){return{};},async requireCurrentAccount(){current++;}};
    const route=createLoader({'../../../../lib/course-progress-server':actor})('app/api/revier/boundaries/route.js');
    const bad=await route.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH&mode=map&id=1'));assert.equal(bad.status,400);assert.equal(provider,0);assert.equal(current,0);
    const controller=new AbortController();controller.abort();const aborted=await route.GET(new Request('https://jagdlatein.de/api/revier/boundaries?country=CH&region=ZH&mode=map',{signal:controller.signal}));assert.notEqual(aborted.status,200);assert.equal(Object.hasOwn(await aborted.json(),'entries'),false);assert.equal(provider,0);
  }finally{global.fetch=original;}
});

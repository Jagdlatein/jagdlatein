// Independent wrapper/map/save/export/budget checks with synthetic public
// source doubles. Never contact a provider, customer, database or map SDK.
const test=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./helpers/project-module.cjs');
const SOURCE='at-v-jagdreviere-20260420',PROFILE={country:'AT',region:'V'},STAMP='2026-12-02T16:00:00.000Z';
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const clone=value=>structuredClone(value),tick=()=>new Promise(resolve=>setImmediate(resolve));
const box=[9.5,46.9,10.2,47.7];
const ring=(x=9.8,y=47.1,size=.01,z=400)=>[[x,y,z],[x+size,y,z+1],[x+size,y+size,z+2],[x,y+size,z+3],[x,y,z]];
const polygon=()=>({type:'Polygon',coordinates:[ring(),ring(9.802,47.102,.002,410)]});
const multipart=()=>({type:'MultiPolygon',coordinates:[polygon().coordinates,[ring(9.82,47.1,.004,420)]]});
const feature=(id=1,geometry=polygon(),name='EJ Synthetisches Revier')=>({type:'Feature',id:'reviere.'+id,geometry,geometry_name:'the_geom',bbox:[...box],
 properties:{reviere_:7,reviere_id:7,art_neu:name,gemeinde:'Synthetische Gemeinde'}});
const collection=features=>({type:'FeatureCollection',features,totalFeatures:features.length,numberMatched:features.length,numberReturned:features.length,
 timeStamp:STAMP,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::4326'}},bbox:[...box]});
const full=()=>collection(Array.from({length:503},(_,i)=>feature(i+1)));
function ready(){const load=createLoader();return{load,source:load('lib/revier-boundary-sources.js').getRevierBoundarySource('AT','V'),
 server:load('lib/revier-boundaries-server.js'),adapter:load('lib/revier-vorarlberg-server.js'),map:load('lib/revier-map-boundaries.js'),
 core:load('lib/revier-core.js'),team:load('lib/revier-team-core.js'),provenance:load('lib/revier-provenance.js')};}
function prepared(raw=collection([feature(9,multipart()),feature(12)])){
 const a=ready(),before=clone(raw),parsed=a.server.parseOfficialBoundaries(raw,STAMP,a.source,{count:raw.features.length}),body=a.map.createRevierMapBoundaryResponse(parsed,PROFILE);
 assert.ok(body);const client=a.map.normalizeRevierMapBoundaries({...body,accountKey:ACCOUNT},{...PROFILE,accountKey:ACCOUNT});assert.ok(client);assert.deepEqual(raw,before);
 return{...a,raw,parsed,body,client};
}
function response(body,mime='application/json',extra={}){const r=new Response(typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body),{status:extra.status??200,headers:{'content-type':mime,...extra.headers}});
 for(const key of ['url','redirected'])if(extra[key]!==undefined)Object.defineProperty(r,key,{value:extra[key]});return r;}
const hits=(count=503,next='')=>`<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" numberMatched="${count}" numberReturned="0"${next}/>`;
function transport(a,{raw=full(),xml=hits(),extra={}}={}){const calls=[];return{calls,fetcher:async(url,request)=>{
 calls.push({url,request});assert.ok([a.adapter.VORARLBERG_BOUNDARY_URL,a.adapter.VORARLBERG_BOUNDARY_HITS_URL].includes(url));
 return url===a.adapter.VORARLBERG_BOUNDARY_HITS_URL?response(xml,'text/xml'):response(raw,'application/json;charset=UTF-8',extra);
}};}
const territory=entry=>({id:'synthetic-v',name:'Eigene Revierskizze',...PROFILE,boundary:entry.boundary,boundarySource:entry.boundarySource,facilities:[],observations:[]});

test('Registry identifies dated Vorarlberg objects, CC BY4 and partial coverage without claiming 503 unique hunting territories',()=>{
 const a=ready(),s=a.source;assert.equal(s.id,SOURCE);assert.equal(s.country,'AT');assert.equal(s.region,'V');assert.equal(s.datasetDate,'2026-04-20');assert.equal(s.dateLabel,'Datensatzrevision');assert.equal(s.partial,true);
 assert.equal(s.license,'CC BY 4.0');assert.equal(s.licenseUrl,'https://creativecommons.org/licenses/by/4.0/');assert.match(s.attribution,/Land Vorarlberg/);
 assert.match(s.description,/503 Grenzobjekten/);assert.match(s.description,/nicht zwingend 503 verschiedenen Revieren/);assert.match(s.description,/nicht repariert oder vereinfacht/);
 assert.match(s.description,/kein rechtliches Prüfdatum/);assert.match(s.description,/keine Bestätigung heutiger Rechtsgrenzen/);
 assert.equal(a.provenance.getRevierBoundaryDateLabel(SOURCE),'Datensatzrevision');assert.match(a.provenance.getRevierBoundaryDateNotice(SOURCE),/Mehrere Grenzobjekte.*selben Revier/);
});

test('Only the exact reviewed Vorarlberg source receives 503 objects and 311000 positions; all seven older sources retain their caps',()=>{
 const a=ready(),limits=a.load('lib/revier-boundary-limits.js'),sources=a.load('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES;
 assert.equal(sources.length,14);assert.deepEqual(limits.REVIER_MAP_BOUNDARY_LIMITS,{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});
 for(const s of sources.filter(s=>s.id!=='de-he-gross-gerau-jagdbezirke-20260914'&&s.id!=='de-sn-chemnitz-jagdbezirke-20260917'&&s.id!=='ch-be-wildraeume-20260101')){const value=limits.getRevierMapBoundaryLimits(s.id);assert.ok(Object.isFrozen(value));assert.equal(value.features,s.id===SOURCE?503:500);assert.equal(value.positions,s.id===SOURCE?311000:250000);assert.equal(value.bytes,8388608);assert.equal(value.operations,12000000);}
 assert.deepEqual(limits.getRevierMapBoundaryLimits('de-he-gross-gerau-jagdbezirke-20260914'),{bytes:1048576,wireBytes:1048576,features:87,positions:6000,operations:4000000});
 assert.deepEqual(limits.getRevierMapBoundaryLimits('de-sn-chemnitz-jagdbezirke-20260917'),{bytes:1048576,wireBytes:1048576,features:20,positions:10000,operations:4000000});
 assert.deepEqual(limits.getRevierMapBoundaryLimits('ch-be-wildraeume-20260101'),{bytes:2097152,wireBytes:1048576,features:17,positions:40000,operations:4000000});
 for(const id of [null,undefined,'AT:V','at-v-jagdreviere-20260421',{}])assert.equal(limits.getRevierMapBoundaryLimits(id),limits.REVIER_MAP_BOUNDARY_LIMITS);
 const geometry=a.load('lib/revier-geometry.js').REVIER_GEOMETRY_LIMITS;assert.equal(geometry.positions,8192);assert.equal(geometry.rings,64);assert.equal(geometry.polygons,32);
});

test('Fourteen-source aggregate and Google drawing budgets reserve exactly their source envelopes plus eleven own shapes',()=>{
 const a=ready(),all=a.load('hooks/useRevierMapBoundaries.js').REVIER_ALL_MAP_BOUNDARY_LIMITS,google=a.load('lib/revier-google-maps.js').REVIER_GOOGLE_BOUNDARY_LIMITS;
 assert.ok(Object.isFrozen(all));assert.equal(all.sources,14);assert.equal(all.features,5627);assert.equal(all.positions,2867000);assert.equal(all.bytes,11*8388608+4*1048576);assert.equal(all.wireBytes,11*3145728+3*1048576);assert.equal(all.operations,11*12000000+3*4000000);
 assert.deepEqual(google,{features:5638,positions:2957112});assert.ok(Object.isFrozen(google));
});

test('Shared parser dispatch retains duplicate business IDs and names separately under original feature IDs with every coordinate unchanged',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='9');assert.deepEqual(a.client.entries.map(e=>e.id),['9','12']);assert.equal(a.client.entries[0].name,a.client.entries[1].name);
 assert.deepEqual(entry.boundary,a.raw.features[0].geometry);assert.equal(entry.boundarySource.featureId,'9');assert.equal(entry.boundarySource.datasetDate,'2026-04-20');
 assert.ok(Object.isFrozen(entry.boundary));assert.ok(Object.isFrozen(entry.boundary.coordinates));assert.deepEqual(a.raw.features[0].geometry,multipart());
});

test('Shared wrapper coalesces map/list/detail into one two-request source fetch and never follows the inert hits next URL',async()=>{
 const a=ready(),next=' next="https://vogis.cnv.at/geoserver/vogis/wfs?RESULTTYPE=results&amp;REQUEST=GetFeature&amp;VERSION=2.0.0&amp;TYPENAMES=vogis%3Areviere&amp;SERVICE=WFS&amp;STARTINDEX=0"',io=transport(a,{xml:hits(503,next)}),options={fetcher:io.fetcher,now:()=>Date.parse(STAMP)};
 const [map,list]=await Promise.all([a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},options),a.server.getOfficialBoundaryResponse({...PROFILE,id:null},options)]);
 assert.equal(map.entries.length,503);assert.equal(list.entries.length,503);assert.equal(map.completeness.ready,503);assert.ok(list.entries.every(e=>!Object.hasOwn(e,'boundary')));assert.equal(io.calls.length,2);
 const detail=await a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},options);assert.deepEqual(detail.entry.boundary,map.entries.find(e=>e.id==='1').boundary);assert.equal(detail.boundarySource.featureId,'1');assert.equal(io.calls.length,2);
 for(const c of io.calls){assert.equal(c.request.redirect,'error');assert.equal(c.request.headers.Cookie,undefined);assert.equal(c.request.headers.Authorization,undefined);assert.equal(c.request.headers['Accept-Encoding'],'identity');assert.doesNotMatch(c.url,/account|private|customer|email|adresse/i);}
 const http=a.server.officialBoundaryHttpResponse({...map,accountKey:ACCOUNT});assert.equal(http.status,200);assert.match(http.headers.get('cache-control'),/no-store/);assert.deepEqual(await http.json(),{...map,accountKey:ACCOUNT});
});

test('A complete 503-object AT map normalizes without allowing a 501-object legacy ZH map or a 504-object AT map',()=>{
 const a=prepared(full());assert.equal(a.client.entries.length,503);const tooMany=clone({...a.body,accountKey:ACCOUNT}),last=clone(tooMany.entries.at(-1));last.id='504';last.boundarySource.featureId='504';tooMany.entries.push(last);
 for(const key of ['numberMatched','numberReturned','featureCount','territories','ready'])tooMany.completeness[key]=504;
 assert.equal(a.map.normalizeRevierMapBoundaries(tooMany,{...PROFILE,accountKey:ACCOUNT}),null);
 const registry=a.load('lib/revier-boundary-sources.js'),zh=registry.getRevierBoundarySource('CH','ZH'),foreign=clone({...a.body,accountKey:ACCOUNT});foreign.source=zh;foreign.entries=foreign.entries.slice(0,501);
 foreign.entries.forEach(e=>e.boundarySource={...e.boundarySource,sourceId:zh.id,datasetDate:zh.datasetDate});for(const key of ['numberMatched','numberReturned','featureCount','territories','ready'])foreign.completeness[key]=501;
 assert.equal(a.map.normalizeRevierMapBoundaries(foreign,{country:'CH',region:'ZH',accountKey:ACCOUNT}),null);
});

test('Unsupported original AT shapes remain named in the map but cannot be adopted through shared detail',async()=>{
 const a=ready(),raw=full(),bad=polygon();bad.coordinates[0].splice(3,0,[...bad.coordinates[0][1]]);raw.features[0].geometry=bad;
 const io=transport(a,{raw}),options={fetcher:io.fetcher,useCache:false,now:()=>Date.parse(STAMP)},map=await a.server.getOfficialBoundaryResponse({...PROFILE,mode:'map'},options),entry=map.entries.find(e=>e.id==='1');
 assert.equal(entry.name,'EJ Synthetisches Revier');assert.equal(entry.status,'unsupported');assert.equal(entry.boundary,null);assert.equal(entry.boundarySource,null);assert.equal(map.completeness.unsupported,1);
 await assert.rejects(a.server.getOfficialBoundaryResponse({...PROFILE,id:'1'},options),{code:'REVIER_BOUNDARY_UNSUPPORTED',status:422});assert.deepEqual(raw.features[0].geometry,bad);
});

test('Shared dispatch rejects wrong CRS, unknown fields and continuation metadata before making an AT map',()=>{
 const a=ready(),base=collection([feature()]);for(const change of [x=>x.crs.properties.name='EPSG:2056',x=>x.next='https://example.invalid/next',x=>x.features[0].properties.owner='PRIVATE',x=>x.features[0].id='wrong.1',x=>x.numberReturned=0]){
  const bad=clone(base);change(bad);assert.throws(()=>a.server.parseOfficialBoundaries(bad,STAMP,a.source,{count:1}),{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
 }
});

test('Map normalization rejects cross-country, account, changed provenance, role and count forgeries',()=>{
 const a=prepared(),body={...a.body,accountKey:ACCOUNT};for(const change of [x=>x.accountKey=OTHER,x=>x.source.country='CH',x=>x.source.region='T',x=>x.source.datasetDate='2026-12-02',
  x=>x.entries[0].boundarySource.changed=true,x=>x.entries[0].boundarySource.fetchedAt='2026-12-01T16:00:00.000Z',x=>x.entries[0].kind='special-area',x=>x.completeness.protectedAreas=1,x=>x.entries[0].email='PRIVATE']){
  const bad=clone(body);change(bad);assert.equal(a.map.normalizeRevierMapBoundaries(bad,{...PROFILE,accountKey:ACCOUNT}),null);
 }
});

test('AT personal/team settings and KML preserve multipart/hole/altitude coordinates, CC BY4, source revision and change notices',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='9');for(const changed of [false,true]){
  const own={...territory(entry),boundarySource:{...entry.boundarySource,changed}},input={version:1,territories:[own],activeId:'synthetic-v',channels:{email:false,push:false}},before=clone(input);
  for(const stored of [a.core.normalizeRevierSettings(input),a.team.sharedRevierSettings(input)]){assert.ok(stored);assert.deepEqual(stored.territories[0].boundary,entry.boundary);assert.deepEqual(stored.territories[0].boundarySource,own.boundarySource);}
  const kml=a.core.exportRevierKml(own),back=a.core.importRevierKml(kml);assert.deepEqual(back.boundary,own.boundary);assert.deepEqual(back.boundarySource,own.boundarySource);assert.deepEqual(input,before);
  assert.match(kml,/Land Vorarlberg/);assert.match(kml,/CC BY 4\.0/);assert.match(kml,/creativecommons.org\/licenses\/by\/4.0/);assert.match(kml,/Datensatzrevision 2026-04-20/);assert.match(kml,/Mehrere Grenzobjekte|mehrfache Objektkennungen|nicht zwingend 503/);
  assert.match(kml,changed?/Bearbeitete Grenzskizze/:/Übernommene Grenzskizze/);assert.doesNotMatch(kml,/503 verschiedene Reviere|rechtlich geprüft am/);
 }
});

test('Mandatory AT visible credits deduplicate without leaking business, object or account identities',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='9'),get=a.load('lib/revier-map-credits.js').getRevierMapRequiredCredits,record=entry.boundarySource;
 const credits=get([record,{...record,featureId:'12'},{...record,featureId:'13',changed:true}],new Date(STAMP));assert.equal(credits.length,1);assert.equal(credits[0].text,'© Land Vorarlberg · Jagdreviere');
 assert.equal(credits[0].license,'CC BY 4.0');assert.equal(credits[0].licenseUrl,'https://creativecommons.org/licenses/by/4.0/');assert.equal(credits[0].url,a.source.url);
 assert.ok(Object.isFrozen(credits[0]));assert.doesNotMatch(JSON.stringify(credits),/featureId|fetchedAt|2026-12-02T16|11111111|EJ Synthetisches/);
 assert.deepEqual(get([{...record,datasetDate:'2026-12-02'},{...record,url:'https://example.invalid/private'}]),[]);
});

test('Google display projection keeps every AT ring vertex in order and excludes original private labels and altitude from the SDK payload',()=>{
 const a=prepared(),entry=a.client.entries.find(e=>e.id==='9'),google=a.load('lib/revier-google-maps.js'),own=territory(entry),before=clone(own);
 const result=google.createRevierGoogleFeatures([{role:'official',key:SOURCE+':9',geometry:own.boundary}],[]),features=result.geojson.features;
 assert.equal(features.length,1);assert.deepEqual(features[0].properties,{role:'official'});const expected={type:'MultiPolygon',coordinates:own.boundary.coordinates.map(p=>p.map(r=>r.map(point=>point.slice(0,2))))};
 assert.deepEqual(features[0].geometry,expected);assert.deepEqual(own,before);assert.doesNotMatch(JSON.stringify(features),/EJ Synthetisches|featureId|boundarySource|reviere_id|11111111/);
});

test('Wrapper timeout cannot cache an abort-ignoring obsolete AT result after a newer successful catalogue',async()=>{
 const a=ready(),set=global.setTimeout,clear=global.clearTimeout,waiters=[];let deadline;
 global.setTimeout=(fn,ms,...args)=>ms===18000?(deadline=fn,{own:true}):set(fn,ms,...args);global.clearTimeout=id=>id?.own?undefined:clear(id);
 try{const job=a.server.fetchOfficialBoundaries({...PROFILE,fetcher:(url,request)=>new Promise(resolve=>waiters.push({url,request,resolve})),now:()=>Date.parse(STAMP)}),rejected=assert.rejects(job,{code:'REVIER_BOUNDARIES_UNAVAILABLE'});
  await tick();assert.equal(waiters.length,2);deadline();await rejected;assert.ok(waiters.every(w=>w.request.signal.aborted));
 }finally{global.setTimeout=set;global.clearTimeout=clear;}
 const io=transport(a),fresh=await a.server.fetchOfficialBoundaries({...PROFILE,fetcher:io.fetcher,now:()=>Date.parse(STAMP)});
 for(const w of waiters)w.resolve(w.url===a.adapter.VORARLBERG_BOUNDARY_HITS_URL?response(hits(),'text/xml'):response(full()));await tick();
 assert.equal(await a.server.fetchOfficialBoundaries({...PROFILE,now:()=>Date.parse(STAMP),fetcher(){throw Error('Use the current cache');}}),fresh);
});

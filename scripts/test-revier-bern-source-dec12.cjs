// Exact public Bern original and isolated account/HTTP doubles only.
// No provider, database, real account, weather, GPS, save or notifications.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{gunzipSync}=require('node:zlib');
const {createLoader,root}=require('./helpers/project-module.cjs');
const load=createLoader(),adapter=load('lib/revier-bern-server.js'),catalogue=load('lib/revier-bern-catalogue.js'),registry=load('lib/revier-boundary-sources.js');
const server=load('lib/revier-boundaries-server.js'),maps=load('lib/revier-map-boundaries.js'),proof=load('lib/revier-provenance.js'),limits=load('lib/revier-boundary-limits.js'),geometry=load('lib/revier-geometry.js');
const PROFILE={country:'CH',region:'BE'},SOURCE='ch-be-wildraeume-20260101',source=registry.getRevierBoundarySource('CH','BE');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',STAMP='2026-12-12T07:35:41.543Z';
const file=path.join(root,'data/geodata/be-wildraeume-20260101.json'),bytes=fs.readFileSync(file),raw=()=>JSON.parse(bytes.toString('utf8'));
const clone=structuredClone,hash=value=>crypto.createHash('sha256').update(value).digest('hex'),unavailable={code:'REVIER_BOUNDARIES_UNAVAILABLE',status:503};
const result=adapter.parseBernBoundaries(raw(),source),body=maps.createRevierMapBoundaryResponse(result,PROFILE);
const authenticated=()=>({...clone(body),accountKey:A}),normalize=value=>maps.normalizeRevierMapBoundaries(value,{...PROFILE,accountKey:A});
const nativeFetch=global.fetch;test.before(()=>{global.fetch=()=>{throw Error('External HTTP forbidden in Bern regressions')};});test.after(()=>{global.fetch=nativeFetch;});

test('Bern adds only one dated management source while all13 complete previous source objects and budgets remain identical',()=>{
 assert.equal(registry.REVIER_BOUNDARY_SOURCES.length,14);
 const priorZH=registry.getRevierBoundarySourceById('ch-zh-jagdreviere-20240909');
 assert.equal(registry.REVIER_BOUNDARY_SOURCES[0].id,'ch-zh-jagdreviere-20261203');
 assert.deepEqual(limits.getRevierMapBoundaryLimits(registry.REVIER_BOUNDARY_SOURCES[0].id),limits.getRevierMapBoundaryLimits(priorZH.id));
 const previous=[priorZH,...registry.REVIER_BOUNDARY_SOURCES.slice(1,13)];
 assert.equal(hash(JSON.stringify({sources:previous,limits:previous.map(s=>limits.getRevierMapBoundaryLimits(s.id))})),'332a8d7034268e4bbbd6d3502da8cd89d33915a32268a3b889d932369e400b5a');
 assert.equal(source.id,SOURCE);assert.equal(source.datasetDate,'2026-01-01');assert.equal(source.dateLabel,'Datenbestand');assert.equal(source.partial,true);
 assert.equal(source.attribution,'Wildräume des Kantons Bern © Jagdinspektorat des Kantons Bern');assert.match(source.license,/Freie Nutzung mit Quellenangabe/);assert.doesNotMatch(source.license,/CC BY|Creative Commons/);
 assert.equal(source.licenseUrl,'https://geofiles.be.ch/internet/geo/geodaten/agi-dv-nutzungsbedingungen-de.pdf');assert.match(source.description,/keine privaten Pachtreviere/);assert.match(source.description,/keine Schutzgebietsregeln/);assert.match(source.description,/Überlagernde Schutzgebiete/);assert.match(source.description,/20\. Januar 2026/);
 assert.deepEqual(limits.getRevierMapBoundaryLimits(SOURCE),{bytes:2097152,wireBytes:1048576,features:17,positions:40000,operations:4000000});
 assert.deepEqual(adapter.BERN_BOUNDARY_LIMITS,limits.getRevierMapBoundaryLimits(SOURCE));
 assert.deepEqual(load('hooks/useRevierMapBoundaries.js').REVIER_ALL_MAP_BOUNDARY_LIMITS,{sources:14,bytes:96468992,wireBytes:37748736,features:5627,positions:2867000,operations:144000000});
 assert.deepEqual(load('lib/revier-google-maps.js').REVIER_GOOGLE_BOUNDARY_LIMITS,{features:5638,positions:2957112});
});

test('Original ZIP GPKG snapshot and imported full content have separately pinned hashes and truthful download receipt',()=>{
 assert.equal(bytes.length,1392940);assert.equal(hash(bytes),'13c73f4d887dbf3f6dbff6f9e9e972a777660380fc31dd234e39959a39a38584');assert.equal(adapter.BERN_SNAPSHOT_SHA256,hash(bytes));
 assert.equal(hash(JSON.stringify(raw())),'8cea0ca76ac8f79c78ae53393bbbdb28481ae4cba5aa0d7786302e31e3056d65');assert.equal(adapter.BERN_SNAPSHOT_CONTENT_SHA256,hash(JSON.stringify(raw())));
 assert.deepEqual(raw().provenance,adapter.BERN_SNAPSHOT_PROVENANCE);assert.equal(raw().provenance.archiveSha256,'3044fa94a504d0f2e47ca63b10f771ac63713851d64b9382296dcea84118d205');assert.equal(raw().provenance.gpkgSha256,'1afd10b4eb6271f6edd428a55bb9be0acb151fcdb4bd638199471891ea5e12ab');
 assert.equal(raw().provenance.fetchedAt,STAMP);assert.equal(catalogue.BERN_SNAPSHOT_FETCHED_AT,STAMP);assert.equal(raw().provenance.operation,'EPSG:1676');assert.equal(raw().provenance.operationAccuracyMetres,1);
 assert.deepEqual(Object.keys(raw().features[0].properties),['wrnr','wildrt_wrname_de','wildrt_wrname_fr']);
});

test('All17 exact Wildraumnummer and DE/FR names retain their management role and original point ring part order',()=>{
 const input=raw(),before=JSON.stringify(input);assert.equal(catalogue.BERN_CATALOGUE.length,17);assert.equal(catalogue.BERN_ORIGINAL_POSITIONS,36370);assert.equal(catalogue.BERN_ORIGINAL_RINGS,22);
 assert.ok(Object.isFrozen(catalogue.BERN_CATALOGUE)&&catalogue.BERN_CATALOGUE.every(Object.isFrozen));
 assert.deepEqual(new Set(catalogue.BERN_CATALOGUE.map(x=>x.id)),new Set(Array.from({length:17},(_,i)=>String(i+1))));
 let positions=0,rings=0,parts=0;
 for(const f of input.features){const row=catalogue.getBernBoundaryEntry(f.id,f.properties.wildrt_wrname_de);assert.ok(row);assert.equal(row.nameFr,f.properties.wildrt_wrname_fr);assert.equal(row.kind,'reference-area');assert.equal(f.properties.wrnr,Number(f.id));const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;parts+=polygons.length;rings+=polygons.reduce((n,p)=>n+p.length,0);positions+=polygons.flat().reduce((n,r)=>n+r.length,0);const entry=result.entries.find(x=>x.id===f.id);assert.equal(entry.name,row.name);assert.equal(entry.kind,'reference-area');if(f.id==='2'){assert.equal(entry.status,'unsupported');assert.equal(entry.boundary,null);}else{assert.equal(entry.status,'ready');assert.deepEqual(entry.boundary,f.geometry);assert.ok(Object.isFrozen(entry.boundary));}}
 assert.deepEqual({positions,rings,parts},{positions:36370,rings:22,parts:20});assert.equal(JSON.stringify(input),before);
 assert.deepEqual(result.completeness,{numberMatched:17,numberReturned:17,featureCount:17,complete:true,territories:0,protectedAreas:0,referenceAreas:17,ready:16,unsupported:1});
 assert.deepEqual(result.entries.filter(x=>x.status==='unsupported').map(x=>x.id),['2']);assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.entries)&&Object.isFrozen(result.completeness));
});

test('Only exact released WRNR strings and names are accepted; leading zero foreign IDs aliases and categories cannot become new boundaries',()=>{
 for(const row of catalogue.BERN_CATALOGUE){assert.equal(catalogue.getBernBoundaryEntry(row.id,row.name),row);assert.equal(catalogue.getBernBoundaryEntry(row.id,row.name+' '),null);assert.equal(proof.isRevierBoundaryFeatureId(SOURCE,row.id),true);assert.equal(catalogue.getBernBoundaryStatus(row.id),row.id==='2'?'unsupported':'ready');}
 for(const value of ['0','18','01','1 ','../1',1,null,{},'999999']){assert.equal(catalogue.getBernBoundaryEntry(value),null);assert.equal(proof.isRevierBoundaryFeatureId(SOURCE,value),false);}
 assert.equal(registry.getRevierBoundarySource('DE','BE'),null);assert.equal(catalogue.getBernBoundaryEntry('1','Jura bernois Ouest'),null);
});

test('Any missing extra renamed private or reordered original payload fails before a geometry or partial result can be published',()=>{
 const mutations=[x=>x.features.pop(),x=>x.features.push(clone(x.features[0])),x=>x.features.reverse(),x=>x.features[0].id='01',x=>x.features[0].id='2',x=>x.features[0].properties.wrnr='1',x=>x.features[0].properties.wildrt_wrname_de='False',x=>x.features[0].properties.wildrt_wrname_fr='False',x=>x.features[0].properties.email='PRIVATE',x=>x.features[0].properties.kind='territory',x=>delete x.features[0].properties.wrnr,x=>x.features[0].geometry.coordinates[0][0][0]+=0.000001,x=>x.features[0].geometry.coordinates[0].reverse(),x=>x.extra=true,x=>x.provenance.fetchedAt='2026-12-12T08:00:00.000Z',x=>x.provenance.datasetDate='2026-12-12',x=>x.provenance.gpkgSha256='0'.repeat(64),x=>x.provenance.archiveSha256='0'.repeat(64),x=>delete x.provenance.operation,x=>x.provenance.currentLegal=true];
 for(const mutate of mutations){const changed=raw();mutate(changed);assert.throws(()=>adapter.parseBernBoundaries(changed,source),unavailable);}
 for(const bad of [null,{...source,country:'DE'},{...source,region:'SG'},{...source,url:'https://example.invalid'},{...source,extra:true}])assert.throws(()=>adapter.parseBernBoundaries(raw(),bad),unavailable);
});

test('The pinned original is loaded lazily only for the exact released source and never fetches a provider or creates a fresh receipt',async()=>{
 let reads=0;const overrides={};Object.defineProperty(overrides,'../data/geodata/be-wildraeume-20260101.json',{get(){reads++;return raw();},enumerable:true});
 const isolated=createLoader(overrides),local=isolated('lib/revier-bern-server.js');assert.equal(reads,0);
 await assert.rejects(local.fetchBernBoundaries({source:{...source,region:'SG'}}),unavailable);assert.equal(reads,0);
 const fetched=await local.fetchBernBoundaries({source,fetcher(){throw Error('NO PROVIDER')},now(){throw Error('NO CLOCK')}});assert.equal(reads,1);assert.equal(fetched.fetchedAt,STAMP);assert.equal(fetched.entries.length,17);
 let calls=0;const options={country:'CH',region:'BE',useCache:false,fetcher(){calls++;throw Error('NO PROVIDER')},now:()=>Date.parse('2026-12-13T12:00:00.000Z')};
 const first=await server.fetchOfficialBoundaries(options),second=await server.fetchOfficialBoundaries({...options,useCache:true});assert.equal(calls,0);assert.equal(first.fetchedAt,STAMP);assert.equal(second.fetchedAt,STAMP);
 assert.deepEqual(server.parseOfficialBoundaries(raw(),'2026-12-13T12:00:00.000Z',source).completeness,result.completeness);
});

test('Bern map DTO fixes the17 references exact identities original unsupported state account jurisdiction and receipt',()=>{
 const value=authenticated();assert.ok(normalize(value));assert.equal(body.entries.length,17);assert.equal(body.completeness.referenceAreas,17);assert.equal(body.completeness.protectedAreas,0);
 assert.equal(maps.normalizeRevierMapBoundaries(value,{...PROFILE,accountKey:B}),null);assert.equal(maps.normalizeRevierMapBoundaries(value,{country:'CH',region:'SG',accountKey:A}),null);
 const mutations=[x=>x.entries[0].kind='territory',x=>x.entries[0].kind='special-area',x=>x.entries[0].name='False',x=>x.entries[0].id='01',x=>x.entries[0].email='PRIVATE',x=>x.entries.pop(),x=>delete x.completeness.referenceAreas,x=>x.completeness.referenceAreas=16,x=>x.completeness.territories=1,x=>x.completeness.protectedAreas=17,x=>x.source.license='CC BY 4.0',x=>x.fetchedAt='2026-12-12T08:00:00.000Z',x=>x.entries.find(e=>e.status==='ready').boundarySource.datasetDate='2026-12-12',x=>x.entries.find(e=>e.status==='ready').boundarySource.changed=true];
 for(const mutate of mutations){const changed=authenticated();mutate(changed);assert.equal(normalize(changed),null);}
 const changed=authenticated(),unsupported=changed.entries.find(e=>e.id==='2'),good=changed.entries.find(e=>e.status==='ready');unsupported.status='ready';unsupported.boundary=clone(good.boundary);unsupported.boundarySource={...good.boundarySource,featureId:'2'};changed.completeness.ready=17;changed.completeness.unsupported=0;assert.equal(normalize(changed),null);
 const hidden=authenticated(),ready=hidden.entries.find(e=>e.status==='ready');ready.status='unsupported';ready.boundary=null;ready.boundarySource=null;hidden.completeness.ready=15;hidden.completeness.unsupported=2;assert.equal(normalize(hidden),null);
});

test('Every individual Bern reference including the unsupported original returns422 rather than a private adoption detail',async()=>{
 const catalog=await server.getOfficialBoundaryResponse({...PROFILE},{useCache:true,fetcher(){throw Error('NO PROVIDER')}});assert.equal(catalog.entries.length,17);assert.ok(catalog.entries.every(e=>e.kind==='reference-area'&&!Object.hasOwn(e,'boundary')));
 for(const id of ['1','2','17'])await assert.rejects(server.getOfficialBoundaryResponse({...PROFILE,id},{useCache:true}),{code:'REVIER_BOUNDARY_REFERENCE',status:422});
 await assert.rejects(server.getOfficialBoundaryResponse({...PROFILE,id:'18'},{useCache:true}),{code:'REVIER_BOUNDARY_NOT_FOUND',status:404});assert.match(catalog.message,/keine privaten Pachtreviere/);
});

test('Authenticated API rechecks the actor after map loads and never serves Bern reference geometry as an adoption detail',async()=>{
 let checks=0,reads=0,denyAt=0;const auth={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:A}},getAccountDatabase(){return{}},async requireCurrentAccount(){checks++;if(checks===denyAt)throw Object.assign(Error('Synthetic revoked actor'),{status:401});}};
 const api=createLoader({'../../../../lib/course-progress-server':auth,'../../../../lib/revier-server':load('lib/revier-server.js'),'../../../../lib/revier-boundaries-server':{...server,async getOfficialBoundaryResponse(selection){reads++;return server.getOfficialBoundaryResponse(selection,{useCache:true});}}})('app/api/revier/boundaries/route.js');
 for(const suffix of ['','&mode=map']){const before=checks,out=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=BE'+suffix));assert.equal(out.status,200);assert.equal(checks,before+2);const bytes=Buffer.from(await out.arrayBuffer()),value=JSON.parse(out.headers.get('content-encoding')==='gzip'?gunzipSync(bytes).toString('utf8'):bytes.toString('utf8'));assert.equal(value.accountKey,A);assert.equal(value.entries.length,17);assert.equal(value.completeness.referenceAreas,17);assert.equal(value.completeness.protectedAreas,0);}
 const ref=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=BE&id=1'));assert.equal(ref.status,422);assert.equal((await ref.json()).code,'REVIER_BOUNDARY_REFERENCE');
 const before=reads;for(const suffix of ['&id=18','&id=01','&id=1&mode=map','&url=https://example.invalid']){const out=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=BE'+suffix));assert.equal(out.status,400);assert.equal((await out.json()).entries,undefined);}assert.equal(reads,before);
 for(const phase of [1,2]){checks=0;denyAt=phase;const out=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=BE&mode=map'));assert.equal(out.status,401);assert.equal((await out.json()).entries,undefined);assert.equal(checks,phase);}denyAt=0;
});

test('Legacy HTTP uses Bern1MiB wire gzip and2MiB decoded caps while negotiated streaming has exact unchanged JSON and truthful headers',async()=>{
 const value=authenticated(),encoded=Buffer.from(JSON.stringify(value));assert.ok(encoded.length>1048576&&encoded.length<2097152);
 const legacy=server.officialBoundaryHttpResponse(value),wire=Buffer.from(await legacy.arrayBuffer());assert.equal(legacy.status,200);assert.equal(legacy.headers.get('content-encoding'),'gzip');assert.ok(wire.length<=1048576);assert.equal(legacy.headers.get('content-length'),String(wire.length));assert.deepEqual(gunzipSync(wire),encoded);assert.equal(legacy.headers.get('cache-control'),'private, no-store');
 const streaming=server.officialBoundaryHttpResponse(value,{streamJSON:true});assert.equal(streaming.status,200);assert.equal(streaming.headers.get('content-encoding'),null);assert.equal(streaming.headers.get('content-length'),null);assert.equal(streaming.headers.get('X-Jagdlatein-Boundary-Transport'),'json-stream-v1');assert.match(streaming.headers.get('vary'),/X-Jagdlatein-Boundary-Transport/i);assert.deepEqual(Buffer.from(await streaming.arrayBuffer()),encoded);
 const excessive={mode:'map',source,message:'x'.repeat(2097153)};assert.throws(()=>server.officialBoundaryHttpResponse(excessive),unavailable);assert.throws(()=>server.officialBoundaryHttpResponse(excessive,{streamJSON:true}),unavailable);
});

test('Google receives only ordinal reference features and coordinates; every Bern known ID requires reference role and invalid IDs are rejected',()=>{
 const sdk=load('lib/revier-google-maps.js'),ready=body.entries.filter(e=>e.status==='ready'),input=ready.map(e=>({key:`official:${SOURCE}:${e.id}`,role:'reference',geometry:e.boundary}));
 const built=sdk.createRevierGoogleFeatures(input);assert.equal(built.geojson.features.length,16);for(const [i,f] of built.geojson.features.entries()){assert.equal(f.id,'b'+i);assert.deepEqual(f.properties,{role:'reference'});assert.deepEqual(f.geometry,input[i].geometry);}assert.doesNotMatch(JSON.stringify(built.geojson),/Berner|Wildraum|11111111|fetchedAt|archiveSha256/);
 for(const role of ['official','protected','own','active'])assert.throws(()=>sdk.createRevierGoogleFeatures([{...input[0],role}]));for(const role of ['reference','official'])assert.throws(()=>sdk.createRevierGoogleFeatures([{...input[0],key:`official:${SOURCE}:18`,role}]));assert.throws(()=>sdk.createRevierGoogleFeatures([{...input[0],key:`official:${SOURCE}:01`}]));
});

test('Source notices retain dates terms operation limits and changed marks without recategorising a Wildraum as a private hunting territory',()=>{
 const ready=body.entries.find(e=>e.status==='ready'),p=ready.boundarySource;assert.ok(proof.normalizeRevierBoundarySource(p,PROFILE));assert.equal(proof.normalizeRevierBoundarySource({...p,fetchedAt:'2026-12-12T08:00:00.000Z'},PROFILE),null);assert.equal(proof.normalizeRevierBoundarySource({...p,featureId:'18'},PROFILE),null);
 const notices=proof.getRevierBoundaryNotices(p);assert.equal(notices.attribution,source.attribution);assert.equal(notices.termsUrl,source.termsUrl);assert.match(notices.description,/EPSG:1676/);assert.match(notices.description,/Bei Weitergabe/);assert.match(proof.getRevierBoundaryDateNotice(SOURCE),/Nachführung 1\. Januar 2026/);assert.equal(proof.getRevierBoundaryDateLabel(SOURCE),'Datenbestand');assert.equal(proof.markRevierBoundaryChanged(p).changed,true);
 const credits=load('lib/revier-map-credits.js').getRevierMapRequiredCredits([p,{...p,changed:true}],new Date(STAMP));assert.equal(credits.length,1);assert.equal(credits[0].text,source.attribution);assert.equal(credits[0].url,source.url);assert.equal(credits[0].licenseUrl,source.licenseUrl);
});

test('Bern mandatory short credit stays visible through its exact metadata and terms links without exposing account or private fields',()=>{
 const p=body.entries.find(e=>e.status==='ready').boundarySource,credits=load('lib/revier-map-credits.js').getRevierMapRequiredCredits([p,{...p,changed:true}],new Date(STAMP));
 assert.equal(credits.length,1);assert.deepEqual(credits[0],{sourceId:SOURCE,text:'Wildräume des Kantons Bern © Jagdinspektorat des Kantons Bern',url:'https://www.agi.dij.be.ch/de/start/geoportal/geodaten/detail.html?code=WILDR&type=layer',license:'Freie Nutzung mit Quellenangabe · Nutzungsbedingungen Kanton Bern',licenseUrl:'https://geofiles.be.ch/internet/geo/geodaten/agi-dv-nutzungsbedingungen-de.pdf'});
 assert.ok(Object.isFrozen(credits)&&Object.isFrozen(credits[0]));assert.equal(proof.getRevierBoundaryNotices(p).termsUrl,credits[0].licenseUrl);assert.doesNotMatch(JSON.stringify(credits),/11111111|accountKey|fetchedAt|archiveSha256|Berner Jura/);
 const malformed={...p,fetchedAt:'2026-12-12T08:00:00.000Z'};assert.deepEqual(load('lib/revier-map-credits.js').getRevierMapRequiredCredits([malformed]),[]);
});

test('Existing generic KML preserves full coordinates source role conditions and original receipt on a synthetic local roundtrip',()=>{
 const entry=body.entries.find(e=>e.id==='1'),core=load('lib/revier-core.js');
 const synthetic={id:'synthetic-local-reference-export',name:'Synthetische lokale Prüfung',...PROFILE,boundary:entry.boundary,boundarySource:entry.boundarySource,facilities:[],observations:[]};
 const kml=core.exportRevierKml(synthetic);assert.match(kml,/Wildräume des Kantons Bern/);assert.match(kml,/Datenbestand 2026-01-01/);assert.match(kml,/keine privaten Pachtreviere/);assert.match(kml,/Schutzgebietsregeln/);assert.match(kml,/agi-dv-nutzungsbedingungen-de\.pdf/);assert.match(kml,/EPSG:1676/);assert.match(kml,/2026-12-12T07:35:41\.543Z/);
 const restored=core.importRevierKml(kml);assert.deepEqual(restored.boundary,entry.boundary);assert.deepEqual(restored.boundarySource,entry.boundarySource);assert.equal(restored.boundarySource.changed,false);
 // This is a pure-format fixture. No account save/adoption endpoint is called;
 // those endpoints reject every original Bern reference as tested above.
});

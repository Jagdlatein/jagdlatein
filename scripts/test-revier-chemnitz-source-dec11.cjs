// Complete licensed Chemnitz original, isolated HTTP/React doubles only.
// No real account, GIS provider, database, weather, GPS, save or email request.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const {createLoader,root}=require('./helpers/project-module.cjs');
const load=createLoader(),adapter=load('lib/revier-chemnitz-server.js'),catalogue=load('lib/revier-chemnitz-catalogue.js'),server=load('lib/revier-boundaries-server.js'),maps=load('lib/revier-map-boundaries.js');
const registry=load('lib/revier-boundary-sources.js'),proof=load('lib/revier-provenance.js'),limits=load('lib/revier-boundary-limits.js'),core=load('lib/revier-core.js');
const SOURCE=adapter.CHEMNITZ_BOUNDARY_SOURCE_ID,source=registry.getRevierBoundarySource('DE','SN'),PROFILE={country:'DE',region:'SN'},STAMP='2026-12-11T19:30:00.000Z';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',unavailable={code:'REVIER_BOUNDARIES_UNAVAILABLE'};
const fixturePath=path.join(root,'scripts/fixtures/revier-sn-chemnitz-20260917.geojson'),raw=()=>JSON.parse(fs.readFileSync(fixturePath,'utf8'));
const ids=()=>({objectIdFieldName:'OBJECTID',objectIds:Array.from({length:20},(_,i)=>i+1)});
const parse=value=>adapter.parseChemnitzBoundaries(value,STAMP,source,{count:20,...ids()});
const clone=structuredClone,tick=()=>new Promise(resolve=>setImmediate(resolve));
const nativeFetch=global.fetch;test.before(()=>{global.fetch=()=>{throw Error('No external HTTP allowed in Chemnitz regressions')};});test.after(()=>{global.fetch=nativeFetch;});
function provider(overrides={}){const calls=[];return{calls,fetcher:async(url,options)=>{calls.push({url,options});assert.ok([adapter.CHEMNITZ_BOUNDARY_URL,adapter.CHEMNITZ_COUNT_URL,adapter.CHEMNITZ_IDS_URL].includes(url));if(overrides.response)return overrides.response(url,options);const value=url===adapter.CHEMNITZ_COUNT_URL?(overrides.count??{count:20}):url===adapter.CHEMNITZ_IDS_URL?(overrides.ids??ids()):(overrides.raw??raw());return new Response(JSON.stringify(value),{headers:{'content-type':'application/json; charset=utf-8'}});}};}
const fetchSource=fetcher=>adapter.fetchChemnitzBoundaries({source,fetcher,now:()=>Date.parse(STAMP)});
function fixtureExports(name,names){const file=path.join(__dirname,name),code=fs.readFileSync(file,'utf8'),end=code.indexOf('\ntest('),m={exports:{}};assert.ok(end>0);new Function('require','module','exports',code.slice(0,end)+'\nmodule.exports={'+names+'};')(createRequire(file),m,m.exports);return m.exports;}

test('Chemnitz adds one dated city source and its own narrow limits while every complete previous source object and envelope stays unchanged',()=>{
 const baseline=JSON.parse(fs.readFileSync(path.join(root,'scripts/fixtures/revier-source-baseline-pre-chemnitz-dec11.json'),'utf8'));
 assert.equal(registry.REVIER_BOUNDARY_SOURCES.length,14);assert.equal(registry.REVIER_BOUNDARY_SOURCES[0].id,'ch-zh-jagdreviere-20261203');
 assert.deepEqual([registry.getRevierBoundarySourceById('ch-zh-jagdreviere-20240909'),...registry.REVIER_BOUNDARY_SOURCES.slice(1,12)],baseline.sources);
 for(const old of baseline.sources)assert.deepEqual(limits.getRevierMapBoundaryLimits(old.id),baseline.limitsBySource[old.id]);
 assert.equal(source.id,'de-sn-chemnitz-jagdbezirke-20260917');assert.equal(source.partial,true);assert.equal(source.area,'Stadt Chemnitz');assert.equal(source.datasetDate,'2026-09-17');assert.equal(source.dateLabel,'Metadatenstand');
 assert.equal(source.licenseUrl,'https://www.govdata.de/dl-de/by-2-0');assert.match(source.description,/Keine vollständige Sachsen-Abdeckung/);assert.match(source.description,/Referenzfläche/);assert.match(source.description,/Anbieterprojektion nach WGS84/);
 assert.deepEqual(limits.getRevierMapBoundaryLimits(SOURCE),{bytes:1048576,wireBytes:1048576,features:20,positions:10000,operations:4000000});
 assert.deepEqual(adapter.CHEMNITZ_LIMITS,{features:20,positions:10000,bytes:1048576,countBytes:8192,operations:4000000,timeoutMs:18000});
 assert.deepEqual(load('hooks/useRevierMapBoundaries.js').REVIER_ALL_MAP_BOUNDARY_LIMITS,{sources:14,bytes:96468992,wireBytes:37748736,features:5627,positions:2867000,operations:144000000});
});

test('All20 original names IDs coordinates and roles survive; four unsupported originals remain unmodified and Zentrum is a separate reference',()=>{
 assert.equal(fs.statSync(fixturePath).size,338340);assert.equal(crypto.createHash('sha256').update(fs.readFileSync(fixturePath)).digest('hex'),'9f30af6dac0d8bca6630c0eee360643aa7e460276d7282fc228384cc5e9a2ed1');
 const input=raw(),before=JSON.stringify(input),result=parse(input);assert.equal(JSON.stringify(input),before);
 assert.deepEqual(result.completeness,{numberMatched:20,numberReturned:20,featureCount:20,complete:true,territories:19,protectedAreas:0,referenceAreas:1,ready:16,unsupported:4});
 let rawPositions=0,supportedPositions=0;for(const feature of input.features){const stack=[feature.geometry.coordinates];while(stack.length){const part=stack.pop();if(typeof part[0]==='number')rawPositions++;else stack.push(...part);}}
 for(const entry of result.entries){const original=input.features.find(f=>String(f.properties.OBJECTID)===entry.id);assert.ok(original);assert.equal(entry.name,original.properties.NAME);assert.equal(entry.kind,entry.id==='15'?'reference-area':'territory');
  assert.deepEqual(Object.keys(entry).sort(),['id','name','kind','boundary','status','message'].sort());
  if(entry.status==='ready'){assert.deepEqual(entry.boundary,original.geometry);supportedPositions+=load('lib/revier-geometry.js').revierGeometryInfo(entry.boundary).positions;}else assert.equal(entry.boundary,null);
 }
 assert.equal(rawPositions,9360);assert.equal(supportedPositions,7352);assert.deepEqual(result.entries.filter(e=>e.status==='unsupported').map(e=>Number(e.id)).sort((a,b)=>a-b),[3,12,18,19]);
 assert.equal(result.entries.filter(e=>e.kind==='territory'&&e.status==='ready').length,15);assert.equal(result.entries.find(e=>e.id==='15').name,'Chemnitz Zentrum');assert.match(result.entries.find(e=>e.id==='15').message,/Keine belegte Revier- oder Schutzgebietskategorie/);
});

test('Truncation duplicate or changed identities names display names source dates and extra private fields fail before any projection',()=>{
 for(const mutate of [x=>{x.features.pop()},x=>{x.features[1]=clone(x.features[0])},x=>{x.features[0].properties.OBJECTID=21},x=>{x.features[0].id=2},x=>{x.features[0].properties.NAME='False name'},x=>{x.features[0].properties.ANZEIGE='False display'},x=>{x.features[0].properties.email='PRIVATE'},x=>{x.features[0].contact='PRIVATE'},x=>{x.exceededTransferLimit=true},x=>{x.crs.properties.name='EPSG:3857'}]){const value=raw();mutate(value);assert.throws(()=>parse(value),unavailable);}
 assert.throws(()=>adapter.parseChemnitzBoundaries(raw(),STAMP,{...source,datasetDate:'2026-12-11'},{count:20,...ids()}),unavailable);
 assert.throws(()=>adapter.parseChemnitzBoundaries(raw(),'2026-09-16T23:59:00.000Z',source,{count:20,...ids()}),unavailable);
 for(const confirmation of [{count:19,...ids()},{count:20,...ids(),objectIds:Array(20).fill(1)},{count:20,...ids(),objectIdFieldName:'wrong'}])assert.throws(()=>adapter.parseChemnitzBoundaries(raw(),STAMP,source,confirmation),unavailable);
});

test('Every raw position including unsupported originals is bounded; swapped axes projected numbers and oversized geometry are never repaired',()=>{
 for(const mutate of [x=>{x.features[0].geometry.coordinates[0][0]=[50.8,12.9]},x=>{x.features[0].geometry.coordinates[0][0]=[500000,5600000]},x=>{x.features[0].geometry.crs='EPSG:4326'},x=>{x.features[0].geometry.coordinates[0]=Array.from({length:10001},()=>[12.9,50.8])},x=>{x.features.find(f=>f.id===3).geometry.coordinates[0][0][0]=[0,0]}]){const value=raw();mutate(value);assert.throws(()=>parse(value),unavailable);}
});

test('Exactly three pinned HTTPS requests confirm20 originals with omitted credentials no redirects and public fields only',async()=>{
 const h=provider(),result=await fetchSource(h.fetcher);assert.equal(result.completeness.featureCount,20);assert.equal(h.calls.length,3);
 assert.deepEqual(new Set(h.calls.map(c=>c.url)),new Set([adapter.CHEMNITZ_BOUNDARY_URL,adapter.CHEMNITZ_COUNT_URL,adapter.CHEMNITZ_IDS_URL]));
 for(const {url,options}of h.calls){assert.equal(new URL(url).protocol,'https:');assert.equal(new URL(url).hostname,'services6.arcgis.com');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.headers['Accept-Encoding'],'identity');assert.equal(options.signal.aborted,true);assert.doesNotMatch(url,/email|contact|PRIVATE|account|bbox|geometryPrecision|maxAllowableOffset/);}
 const query=new URL(adapter.CHEMNITZ_BOUNDARY_URL).searchParams;assert.equal(query.get('outFields'),'OBJECTID,NAME,ANZEIGE');assert.equal(query.get('outSR'),'4326');assert.equal(query.get('where'),'1=1');assert.equal(query.get('returnGeometry'),'true');assert.equal(query.get('resultRecordCount'),'100');
});

test('Separately requested count and IDs plus provider errors status redirects MIME coding UTF8 and declared-length changes are rejected',async()=>{
 for(const changed of [{count:{count:19}},{count:{count:20,next:'https://example.invalid'}},{ids:{...ids(),objectIds:ids().objectIds.slice(0,19)}},{ids:{...ids(),objectIds:[...ids().objectIds.slice(0,19),21]}},{ids:{...ids(),error:{code:500}}}])await assert.rejects(fetchSource(provider(changed).fetcher),unavailable);
 for(const mode of ['status','redirect','url','mime','encoding','utf8','length','short-length','provider-error']){
  const h=provider({response(url){if(url!==adapter.CHEMNITZ_BOUNDARY_URL)return new Response(JSON.stringify(url===adapter.CHEMNITZ_COUNT_URL?{count:20}:ids()),{headers:{'content-type':'application/json'}});
   const body=mode==='utf8'?new Uint8Array([0xff]):mode==='provider-error'?JSON.stringify({error:{code:500}}):JSON.stringify(raw());
   const r=new Response(body,{status:mode==='status'?503:200,headers:{'content-type':mode==='mime'?'text/html':'application/geo+json',...(mode==='encoding'?{'content-encoding':'gzip'}:{}),...(mode==='length'?{'content-length':'1048577'}:{}),...(mode==='short-length'?{'content-length':'2'}:{})}});
   if(mode==='redirect')Object.defineProperty(r,'redirected',{value:true});if(mode==='url')Object.defineProperty(r,'url',{value:'https://example.invalid/foreign'});return r;}});await assert.rejects(fetchSource(h.fetcher),unavailable);
 }
 for(const mime of ['application/json; charset=iso-8859-1','application/json; charset=utf-8; charset=UTF-8','application/json; profile=foreign'])await assert.rejects(fetchSource(provider({response:url=>new Response(JSON.stringify(url===adapter.CHEMNITZ_COUNT_URL?{count:20}:url===adapter.CHEMNITZ_IDS_URL?ids():raw()),{headers:{'content-type':mime}})}).fetcher),unavailable);
});

test('Undeclared oversized bodies and the18s deadline cancel streams without publishing a partial source',async()=>{
 let cancelled=0;const excessive=provider({response:url=>url!==adapter.CHEMNITZ_BOUNDARY_URL?new Response(JSON.stringify(url===adapter.CHEMNITZ_COUNT_URL?{count:20}:ids()),{headers:{'content-type':'application/json'}}):new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(65536))},cancel(){cancelled++;}}),{headers:{'content-type':'application/json'}})});
 await assert.rejects(fetchSource(excessive.fetcher),unavailable);assert.ok(cancelled>0);
 const original=global.setTimeout;let expire,stopped=0;global.setTimeout=(fn,ms,...args)=>{if(ms===18000){expire=fn;return original(()=>{},60000);}return original(fn,ms,...args);};
 try{const slow=provider({response:url=>url!==adapter.CHEMNITZ_BOUNDARY_URL?new Response(JSON.stringify(url===adapter.CHEMNITZ_COUNT_URL?{count:20}:ids()),{headers:{'content-type':'application/json'}}):new Response(new ReadableStream({pull(){return new Promise(()=>{});},cancel(){stopped++;}}),{headers:{'content-type':'application/json'}})});const pending=fetchSource(slow.fetcher);await tick();assert.equal(typeof expire,'function');expire();await assert.rejects(pending,unavailable);assert.ok(stopped>0);}finally{global.setTimeout=original;}
});

test('Map responses bind all20 identities and source-only reference counts to their exact region and account',()=>{
 const body=maps.createRevierMapBoundaryResponse(parse(raw()),PROFILE);assert.ok(body);assert.equal(body.entries.length,20);assert.equal(body.completeness.referenceAreas,1);assert.equal(body.completeness.protectedAreas,0);
 const value={...body,accountKey:A};assert.ok(maps.normalizeRevierMapBoundaries(value,{...PROFILE,accountKey:A}));assert.equal(maps.normalizeRevierMapBoundaries(value,{...PROFILE,accountKey:B}),null);assert.equal(maps.normalizeRevierMapBoundaries(value,{country:'DE',region:'HE',accountKey:A}),null);
 for(const mutate of [x=>{x.entries.find(e=>e.id==='15').kind='territory'},x=>{x.entries.find(e=>e.id==='15').kind='special-area'},x=>{x.entries.find(e=>e.id==='1').kind='reference-area'},x=>{x.entries[0].name='False name'},x=>{x.entries[0].kind=null},x=>{x.entries[0].email='PRIVATE'},x=>{x.entries.pop()},x=>{delete x.completeness.referenceAreas},x=>{x.completeness.protectedAreas=1},x=>{x.source.url='https://example.invalid'}]){const changed=clone(value);mutate(changed);assert.equal(maps.normalizeRevierMapBoundaries(changed,{...PROFILE,accountKey:A})===null,true);}
 assert.equal(proof.isRevierBoundaryFeatureId(SOURCE,'20'),true);for(const id of ['0','21','01',1])assert.equal(proof.isRevierBoundaryFeatureId(SOURCE,id),false);
});

test('Authenticated API rechecks the actor for list map and private detail; reference and invalid shapes cannot become a private copy',async()=>{
 const h=provider();let checks=0,reads=0,denyAt=0;const auth={requireAccountSession(){return{email:'synthetic@example.invalid',accountGeneration:A};},getAccountDatabase(){return{};},async requireCurrentAccount(){checks++;if(checks===denyAt)throw Object.assign(Error('Synthetic revoked actor'),{status:401});}};
 const api=createLoader({'../../../../lib/course-progress-server':auth,'../../../../lib/revier-server':load('lib/revier-server.js'),'../../../../lib/revier-boundaries-server':{...server,async getOfficialBoundaryResponse(selection){reads++;return server.getOfficialBoundaryResponse(selection,{fetcher:h.fetcher,now:()=>Date.parse(STAMP),useCache:false});}}})('app/api/revier/boundaries/route.js');
 for(const suffix of ['','&mode=map','&id=1']){const before=checks,out=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=DE&region=SN'+suffix));assert.equal(out.status,200);assert.equal(checks,before+2);const body=await out.json();assert.equal(body.accountKey,A);if(suffix==='&id=1'){assert.equal(body.entry.kind,'territory');assert.equal(body.boundarySource.featureId,'1');}else{assert.equal(body.entries.length,20);assert.equal(body.entries.find(e=>e.id==='15').kind,'reference-area');}}
 const reference=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=DE&region=SN&id=15'));assert.equal(reference.status,422);const error=await reference.json();assert.equal(error.code,'REVIER_BOUNDARY_REFERENCE');assert.equal(error.entry,undefined);assert.match(error.message,/Referenzfläche/);
 await assert.rejects(server.getOfficialBoundaryResponse({...PROFILE,id:'3'},{fetcher:h.fetcher,now:()=>Date.parse(STAMP),useCache:false}),{code:'REVIER_BOUNDARY_UNSUPPORTED'});
 const oldReads=reads;for(const suffix of ['&id=21','&id=01','&region=HE','&id=1&mode=map','&url=https://example.invalid']){const out=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=DE&region=SN'+suffix));assert.equal(out.status,400);assert.equal((await out.json()).entries,undefined);}assert.equal(reads,oldReads);
 for(const phase of [1,2]){checks=0;denyAt=phase;const before=reads,revoked=await api.GET(new Request('https://example.invalid/api/revier/boundaries?country=DE&region=SN&mode=map'));assert.equal(revoked.status,401);assert.equal((await revoked.json()).entries,undefined);assert.equal(checks,phase);assert.equal(reads,before+(phase===2?1:0));}denyAt=0;
});

test('Private adoption export and import keep full coordinates metadata date source licence and explicit change notices',async()=>{
 const item=await server.getOfficialBoundaryResponse({...PROFILE,id:'1'},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false});
 const territory={id:'synthetic-sn',name:item.entry.name,...PROFILE,boundary:item.entry.boundary,boundarySource:item.boundarySource,facilities:[],observations:[]};
 const kml=core.exportRevierKml(territory);assert.match(kml,/Stadt Chemnitz/);assert.match(kml,/dl-de\/by-2-0/);assert.match(kml,/Metadatenstand 2026-09-17/);assert.match(kml,/Anbieterprojektion nach WGS84/);assert.match(kml,/Chemnitz Zentrum/);
 const restored=core.importRevierKml(kml);assert.deepEqual(restored.boundary,item.entry.boundary);assert.deepEqual(restored.boundarySource,item.boundarySource);
 const credits=load('lib/revier-map-credits.js').getRevierMapRequiredCredits([item.boundarySource,{...item.boundarySource,changed:true}],new Date(STAMP));assert.equal(credits.length,1);assert.equal(credits[0].sourceId,SOURCE);assert.equal(credits[0].url,source.url);assert.equal(credits[0].licenseUrl,source.licenseUrl);assert.match(credits[0].text,/Stadt Chemnitz.*dl-de\/by-2-0/);assert.doesNotMatch(JSON.stringify(credits),/synthetic-sn|11111111|fetchedAt/);
});

test('The actual all-source hook loads exactly14 sources including the complete Chemnitz catalogue without save storage or GPS',async t=>{
 const {fixture}=fixtureExports('test-revier-map-all-boundaries.cjs','fixture'),h=await fixture(t),jobs=h.active(),snBody={...maps.createRevierMapBoundaryResponse(parse(raw()),PROFILE),accountKey:A};
 assert.equal(jobs.length,14);assert.equal(h.requests.length,28);for(const job of jobs){const query=new URL(job.url,'https://example.invalid').searchParams;assert.deepEqual([...query.keys()],['country','region','mode']);if(h.sourceFor(job).id===SOURCE)await h.reply(job,snBody);else await h.reply(job);}
 assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,14);assert.equal(h.latest.failures.length,0);const sn=h.latest.datasets.find(x=>x.source.id===SOURCE);assert.equal(sn.entries.length,20);assert.equal(sn.completeness.referenceAreas,1);assert.equal(sn.completeness.protectedAreas,0);
});

test('The selected-region hook loads only SN and rejects late prior-region or prior-account responses and unmount callbacks',async t=>{
 const {fixture}=fixtureExports('test-revier-map-all-boundaries.cjs','fixture'),h=await fixture(t,{allAvailable:false,territory:PROFILE}),body={...maps.createRevierMapBoundaryResponse(parse(raw()),PROFILE),accountKey:A};
 assert.equal(h.active().length,1);let pending=h.active()[0];assert.match(pending.url,/country=DE&region=SN&mode=map/);await h.render({accountKey:B});assert.equal(pending.options.signal.aborted,true);await h.reply(pending,body);assert.equal(h.latest.data,null);
 pending=h.active()[0];await h.reply(pending,{...body,accountKey:B});assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,20);await h.act(()=>{void h.latest.reload();});pending=h.active()[0];await h.render({territory:{country:'CH',region:'LU'}});assert.equal(pending.options.signal.aborted,true);await h.reply(pending,{...body,accountKey:B});assert.equal(h.latest.data,null);await h.reply(h.active()[0]);assert.equal(h.latest.data.source.region,'LU');
 await h.render({territory:PROFILE});pending=h.active()[0];const old=h.latest;await h.unmount();assert.equal(pending.options.signal.aborted,true);await h.reply(pending,{...body,accountKey:B});assert.equal(h.latest,old);
});

test('Legacy picker shows all20 identities with one disabled neutral reference and adopts a valid current geometry only after explicit action',async t=>{
 const {fixture,propsOf}=fixtureExports('test-revier-boundary-lifecycle.cjs','fixture,propsOf'),h=await fixture(t,{territory:{id:'synthetic-sn',...PROFILE}}),catalog=await server.getOfficialBoundaryResponse({...PROFILE,id:null},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false});
 assert.equal(h.requests.length,0);await h.call(propsOf(h.button('Verfügbare Reviere')).onClick);await h.reply(h.requests[0],{...catalog,accountKey:A});const select=h.dom.window.document.querySelector('select');assert.equal(select.options.length,21);
 const reference=select.querySelector('option[value="15"]');assert.equal(reference.disabled,true);assert.match(reference.parentElement.label,/Referenzflächen/);assert.doesNotMatch(reference.textContent,/Bann|Schutz|Schon/);await h.call(propsOf(select).onChange,{target:{value:'15'}});assert.equal(select.value,'');assert.equal(h.requests.length,1);assert.equal(h.selected.length,0);
 await h.call(propsOf(select).onChange,{target:{value:'1'}});await h.call(propsOf(h.button('Grenze zur Vorschau')).onClick);const detail=await server.getOfficialBoundaryResponse({...PROFILE,id:'1'},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false});await h.reply(h.requests[1],{...detail,accountKey:A});assert.equal(h.selected.length,0);const apply=propsOf(h.button('Zur Importvorschau')).onClick;await h.call(()=>{apply();apply();});assert.equal(h.selected.length,1);assert.deepEqual(h.selected[0][0],detail.entry.boundary);assert.deepEqual(h.selected[0][2],detail.boundarySource);assert.equal(h.requests.length,2);
});

for(const mode of ['false-name-null-kind','missing-kind','null-kind','reference-as-territory','truncated-catalogue'])test('Legacy SN catalogue rejects '+mode+' without a detail request or adoption',async t=>{
 const {fixture,propsOf}=fixtureExports('test-revier-boundary-lifecycle.cjs','fixture,propsOf'),h=await fixture(t,{territory:{id:'synthetic-sn',...PROFILE}}),catalog=clone(await server.getOfficialBoundaryResponse({...PROFILE,id:null},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false}));
 if(mode==='false-name-null-kind'){catalog.entries[0].name='False name';catalog.entries[0].kind=null;}else if(mode==='missing-kind')delete catalog.entries[0].kind;else if(mode==='null-kind')catalog.entries[0].kind=null;else if(mode==='reference-as-territory')catalog.entries.find(e=>e.id==='15').kind='territory';else catalog.entries.pop();
 await h.call(propsOf(h.button('Verfügbare Reviere')).onClick);await h.reply(h.requests[0],{...catalog,accountKey:A});assert.match(h.dom.window.document.querySelector('[role="alert"]').textContent,/Auswahl oder Anmeldung/);assert.equal(h.dom.window.document.querySelector('select'),null);assert.equal(h.requests.length,1);assert.equal(h.selected.length,0);
});

for(const mode of ['false-name-null-kind','missing-kind','null-kind','reference-as-territory'])test('Legacy SN detail rejects '+mode+' after a genuine full catalogue without adopting or storing it',async t=>{
 const {fixture,propsOf}=fixtureExports('test-revier-boundary-lifecycle.cjs','fixture,propsOf'),h=await fixture(t,{territory:{id:'synthetic-sn',...PROFILE}}),catalog=await server.getOfficialBoundaryResponse({...PROFILE,id:null},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false});
 await h.call(propsOf(h.button('Verfügbare Reviere')).onClick);await h.reply(h.requests[0],{...catalog,accountKey:A});await h.call(propsOf(h.dom.window.document.querySelector('select')).onChange,{target:{value:'1'}});await h.call(propsOf(h.button('Grenze zur Vorschau')).onClick);
 const detail=clone(await server.getOfficialBoundaryResponse({...PROFILE,id:'1'},{fetcher:provider().fetcher,now:()=>Date.parse(STAMP),useCache:false}));if(mode==='missing-kind')delete detail.entry.kind;else if(mode==='null-kind')detail.entry.kind=null;else{detail.entry.name=mode==='reference-as-territory'?'Chemnitz Zentrum':'False name';detail.entry.kind=mode==='reference-as-territory'?'territory':null;}
 await h.reply(h.requests[1],{...detail,accountKey:A});assert.match(h.dom.window.document.querySelector('[role="alert"]').textContent,/Auswahl oder Anmeldung/);assert.equal([...h.dom.window.document.querySelectorAll('button')].some(b=>b.textContent.includes('Zur Importvorschau')),false);assert.equal(h.selected.length,0);assert.equal(h.requests.length,2);
});

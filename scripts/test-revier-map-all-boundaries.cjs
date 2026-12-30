// Actual hook, React StrictMode and strict server/client catalogue builders.
// All responses and account generations are synthetic. No provider, DB or GPS.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{createRoot}=local('react-dom/client');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROUTE='/mein-revier?revier=private-test',STAMP='2026-11-30T16:00:00.000Z';
const load=createLoader(),sources=load('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES;
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const polygon=()=>({type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]});
function dto(source,accountKey=ACCOUNT){
  const synthetic=require('./helpers/german-boundary-fixture.cjs').germanFixtureCatalog(source,polygon(),STAMP)||require('./helpers/german-boundary-fixture.cjs').stGallenFixtureCatalog(source,polygon(),STAMP)||require('./helpers/german-boundary-fixture.cjs').bernFixtureCatalog(source,polygon(),STAMP);if(synthetic){const body=load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(synthetic,{country:source.country,region:source.region});assert.ok(body);return JSON.parse(JSON.stringify({...body,accountKey}));}
  const lu=source.region==='LU',wesel=source.country==='DE'&&source.region==='NW',tg=source.region==='TG',sh=source.region==='SH',so=source.region==='SO',ag=source.region==='AG',v=source.country==='AT'&&source.region==='V',uuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',bbox=[8,47,8.01,47.01];
  // SO and ZH retain their published identities; all coordinates remain synthetic.
  const feature={type:'Feature',geometry:polygon(),...(wesel?{id:1}:ag?{id:100}:v?{id:'reviere.1',geometry_name:'the_geom',bbox}:sh?{id:'sh.administrative_einteilungen.jagdreviere.'+uuid,bbox}:so?{id:'ch.so.awjf.jagdreviere.1',bbox}:{}),properties:lu?{OBJECTID:100,REV_NR:1,STATUS:'0',REV_NAME:'Original LU'}:ag?{OBJECTID:100,NUMMER:1,NAME:'Biberstein'}:v?{reviere_:1,reviere_id:1,art_neu:'EJ Synthetic V',gemeinde:'Synthetic municipality'}:wesel?{name_jagdbezirk:'Original Wesel',nr_jagdbezirk:'7'}:tg?{ogc_fid:'9',irnummer:'1',rname:'Original TG'}:sh?{uuid,name:'Original SH',nummer:'1'}:so?{nummer:1,aname:'Grenchen-Nord'}:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'}};
  const raw=v?{type:'FeatureCollection',features:[feature],totalFeatures:1,numberMatched:1,numberReturned:1,timeStamp:STAMP,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::4326'}},bbox}:{type:'FeatureCollection',features:[feature],...(tg?{name:'jagdreviere_Layer'}:sh||so?{bbox}:{}),...(lu||ag||sh||so?{}:{numberMatched:1,...(wesel?{numberReturned:1}:{})})};
  const catalog=load('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw,source.region==='ZH'?'2026-12-03T16:00:00.000Z':STAMP,source,lu||ag?{count:1,objectIdFieldName:'OBJECTID',objectIds:[100]}:tg||sh||so||v?{count:1}:null);
  const body=load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalog,{country:source.country,region:source.region});
  assert.ok(body);return JSON.parse(JSON.stringify({...body,accountKey}));
}
async function fixture(t,extra={},overrides={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid'+ROUTE,pretendToBeVisual:true});
  const saved=new Map(),requests=[],sessions=[],errors=[],listeners=[];let guard=true,latest,disposed=false,beforeCleanup=null;
  const assign=(key,value)=>{saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})};
  for(const key of ['window','document','navigator','HTMLElement'])assign(key,dom.window[key]);assign('IS_REACT_ACT_ENVIRONMENT',true);
  const addListener=dom.window.addEventListener.bind(dom.window);
  dom.window.addEventListener=(name,callback,options)=>{if(['jagdlatein-logout','jagdlatein-account-deleted'].includes(name))listeners.push({name,callback});return addListener(name,callback,options)};
  let storage=0,gps=0;
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{configurable:true,get(){storage++;throw Error('No storage')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){gps++;throw Error('No GPS')},watchPosition(){gps++;throw Error('No GPS')}}});
  assign('fetch',(url,options={})=>{assert.ok(typeof url==='string'&&url.startsWith('/api/revier/boundaries?'));assert.ok(!options.method||options.method==='GET');const job={url,options,...deferred()};requests.push(job);return job.promise});
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  let props={territory:{id:'PRIVATE-TERRITORY',country:'CH',region:'BL',name:'PRIVATE-NAME',boundary:polygon(),facilities:[{position:[8.123456,47.654321]}]},accountKey:ACCOUNT,origin:{scope:'first'},enabled:true,allAvailable:true,
    isCurrent:()=>guard&&dom.window.location.pathname+dom.window.location.search+dom.window.location.hash===ROUTE,
    onSessionInvalid:reason=>{sessions.push(reason);guard=false},...extra};
  const useBoundaries=createLoader(overrides)('hooks/useRevierMapBoundaries.js').default;
  function Probe(){latest=useBoundaries(props);return React.createElement('output',{'data-phase':latest.phase},latest.error)}
  function Wrapper(){React.useLayoutEffect(()=>{const task=beforeCleanup;beforeCleanup=null;task?.()});return React.createElement(Probe)}
  const root=createRoot(dom.window.document.getElementById('root'));
  const act=async action=>React.act(async()=>{await action?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done))});
  const render=async(next={},task)=>{props={...props,...next};beforeCleanup=task;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))};
  const active=()=>requests.filter(job=>!job.settled&&!job.options.signal.aborted);
  const sourceFor=job=>{const query=new URL(job.url,'https://example.invalid').searchParams;return sources.find(source=>source.country===query.get('country')&&source.region===query.get('region'))};
  const respond=async(job,response)=>act(()=>{job.settled=true;job.resolve(response)});
  const reply=(job,value=dto(sourceFor(job),props.accountKey),status=200,headers={})=>respond(job,new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json',...headers}}));
  const unmount=async()=>{if(!disposed){await act(()=>root.unmount());disposed=true}};
  t.after(async()=>{try{await unmount();await act(()=>{for(const job of requests)if(!job.settled){job.settled=true;job.reject(Error('Synthetic cleanup'))}});assert.equal(storage,0);assert.equal(gps,0);assert.equal(errors.filter(x=>/not wrapped in act|unmounted component|Cannot update a component/i.test(x)).length,0)}finally{console.error=originalError;dom.window.close();for(const[key,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]}}});
  await render();return{requests,sessions,active,sourceFor,respond,reply,act,render,unmount,listener:name=>listeners.filter(value=>value.name===name).at(-1)?.callback,setGuard:value=>{guard=value},setPath:value=>dom.window.history.replaceState(null,'',value),get props(){return props},get latest(){return latest}};
}

test('All mode has explicit bounds for exactly fourteen released catalogues and preserves every per-source limit',()=>{
  const {REVIER_ALL_MAP_BOUNDARY_LIMITS:limits}=load('hooks/useRevierMapBoundaries.js');
  assert.deepEqual(limits,{sources:14,bytes:96468992,wireBytes:37748736,features:5627,positions:2867000,operations:144000000});assert.ok(Object.isFrozen(limits));assert.equal(sources.length,14);
  assert.deepEqual(load('lib/revier-map-boundaries.js').REVIER_MAP_BOUNDARY_LIMITS,{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});
  const sourceLimits=load('lib/revier-boundary-limits.js').getRevierMapBoundaryLimits;
  for(const source of sources.filter(source=>source.region!=='V'&&source.region!=='HE'&&source.region!=='SN'&&source.region!=='BE'))assert.deepEqual(sourceLimits(source.id),{bytes:8388608,wireBytes:3145728,features:500,positions:250000,operations:12000000});
  assert.deepEqual(sourceLimits('at-v-jagdreviere-20260420'),{bytes:8388608,wireBytes:3145728,features:503,positions:311000,operations:12000000});
  assert.deepEqual(sourceLimits('de-he-gross-gerau-jagdbezirke-20260914'),{bytes:1048576,wireBytes:1048576,features:87,positions:6000,operations:4000000});
  assert.deepEqual(sourceLimits('de-sn-chemnitz-jagdbezirke-20260917'),{bytes:1048576,wireBytes:1048576,features:20,positions:10000,operations:4000000});
  assert.deepEqual(sourceLimits('ch-be-wildraeume-20260101'),{bytes:2097152,wireBytes:1048576,features:17,positions:40000,operations:4000000});
});

test('All mode starts all fourteen released source requests even when the saved region is unsupported BL',async t=>{
  const h=await fixture(t),jobs=h.active();assert.equal(jobs.length,14);assert.equal(h.requests.filter(job=>job.options.signal.aborted).length,14,'StrictMode replacement cancels the entire first generation');
  assert.deepEqual(jobs.map(h.sourceFor).map(source=>source.id),sources.map(source=>source.id));
  for(const job of jobs){const source=h.sourceFor(job),query=new URL(job.url,'https://example.invalid').searchParams;assert.deepEqual([...query],[['country',source.country],['region',source.region],['mode','map']]);assert.equal(job.options.credentials,'same-origin');assert.equal(job.options.cache,'no-store');assert.doesNotMatch(job.url,/PRIVATE|8\.123456|47\.654321|11111111|bbox|GPS|url=/)}
  await h.reply(jobs[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,1);
  for(const job of jobs.slice(1))await h.reply(job);
  assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data,null);assert.equal(h.latest.failures.length,0);assert.equal(h.latest.datasets.length,14);
  assert.deepEqual(h.latest.datasets.map(value=>value.source.id),sources.map(source=>source.id));assert.deepEqual(h.latest.datasets.map(value=>value.entries[0].id),['1','1','1','1','1','1','1','1','1','1','1','KGG_KuB_JB_0001','1','1'],'equal IDs in different source catalogues are never deduplicated');assert.ok(h.latest.datasets.every(value=>Object.isFrozen(value)&&Object.isFrozen(value.entries)));assert.equal(h.active().length,0);
  assert.deepEqual(h.latest.datasets.find(data=>data.source.id==='de-he-gross-gerau-jagdbezirke-20260914').entries.map(({id,name,category,districtNumber})=>({id,name,category,districtNumber})),load('lib/revier-hessen-catalogue.js').HESSEN_GG_CATALOGUE);
  const sn=h.latest.datasets.find(data=>data.source.id==='de-sn-chemnitz-jagdbezirke-20260917');assert.deepEqual(sn.entries.map(({id,name,kind})=>({id,name,kind})),load('lib/revier-chemnitz-catalogue.js').CHEMNITZ_CATALOGUE.map(({id,name,kind})=>({id,name,kind})));assert.equal(sn.completeness.territories,19);assert.equal(sn.completeness.protectedAreas,0);assert.equal(sn.completeness.referenceAreas,1);assert.equal(sn.completeness.ready,20);
});

test('Default mode preserves the unsupported-region empty result and the existing single-region API shape',async t=>{
  const h=await fixture(t,{allAvailable:false});assert.equal(h.requests.length,0);assert.equal(h.latest.phase,'unavailable');assert.equal(h.latest.data,null);
  await h.render({territory:{...h.props.territory,region:'LU'}});assert.equal(h.active().length,1);await h.reply(h.active()[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.source.region,'LU');assert.equal(h.latest.datasets.length,1);
});

test('Default mode loads only the selected TG catalogue without expanding a single-region request',async t=>{
  const h=await fixture(t,{allAvailable:false,territory:{country:'CH',region:'TG'}}),jobs=h.active();assert.equal(jobs.length,1);assert.equal(h.requests.length,2);assert.equal(h.sourceFor(jobs[0]).id,'ch-tg-jagdreviere-20260106');
  await h.reply(jobs[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.source.region,'TG');assert.equal(h.latest.data.entries[0].id,'1');assert.equal(h.latest.data.entries[0].name,'Original TG');assert.equal(h.latest.datasets.length,1);
});

test('Default mode loads only the selected SH WFS catalogue with its original numeric identifier',async t=>{
  const h=await fixture(t,{allAvailable:false,territory:{country:'CH',region:'SH'}}),jobs=h.active();assert.equal(jobs.length,1);assert.equal(h.requests.length,2);assert.equal(h.sourceFor(jobs[0]).id,'ch-sh-jagdreviere-20261125');
  await h.reply(jobs[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.source.region,'SH');assert.equal(h.latest.data.entries[0].id,'1');assert.equal(h.latest.data.entries[0].name,'Original SH');assert.equal(h.latest.datasets.length,1);
});

test('Default mode loads only the selected SO catalogue using the exact original two-field schema',async t=>{
  const h=await fixture(t,{allAvailable:false,territory:{country:'CH',region:'SO'}}),jobs=h.active();assert.equal(jobs.length,1);assert.equal(h.requests.length,2);assert.equal(h.sourceFor(jobs[0]).id,'ch-so-jagdreviere-20230301');
  await h.reply(jobs[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.source.region,'SO');assert.equal(h.latest.data.entries[0].id,'1');assert.equal(h.latest.data.entries[0].name,'Grenchen-Nord');assert.equal(h.latest.data.entries[0].kind,'territory');assert.equal(h.latest.datasets.length,1);
});

for(const [country,region,name]of [['CH','AG','Biberstein'],['AT','V','EJ Synthetic V']])test(`Default mode loads only the selected ${region} catalogue with its exact independent provider schema`,async t=>{
  const h=await fixture(t,{allAvailable:false,territory:{country,region}}),jobs=h.active();assert.equal(jobs.length,1);assert.equal(h.requests.length,2);
  await h.reply(jobs[0]);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.source.country,country);assert.equal(h.latest.data.source.region,region);assert.equal(h.latest.data.entries[0].id,'1');assert.equal(h.latest.data.entries[0].name,name);assert.equal(h.latest.data.entries[0].kind,'territory');assert.equal(h.latest.datasets.length,1);
});

for(const failedSource of sources)test(`A ${failedSource.region} failure retains all successful sources and reload retries only that source without duplicates`,async t=>{
  const h=await fixture(t),jobs=h.active(),failed=jobs.find(job=>h.sourceFor(job).id===failedSource.id);
  for(const job of jobs)await h.reply(job,job===failed?{message:'Source unavailable'}:dto(h.sourceFor(job)),job===failed?503:200);
  assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,13);assert.deepEqual(h.latest.failures.map(value=>value.sourceId),[failedSource.id]);const retained=[...h.latest.datasets],count=h.requests.length;
  await h.act(()=>{void h.latest.reload()});assert.equal(h.requests.length,count+1);assert.equal(h.active().length,1);assert.equal(h.sourceFor(h.active()[0]).id,failedSource.id);assert.deepEqual(h.latest.datasets,retained);
  await h.reply(h.active()[0]);assert.equal(h.latest.datasets.length,14);assert.equal(new Set(h.latest.datasets.map(value=>value.source.id)).size,14);assert.equal(h.latest.failures.length,0);for(const value of retained)assert.strictEqual(h.latest.datasets.find(item=>item.source.id===value.source.id),value);
});

test('All failures produce an error and a retry restarts exactly the released sources',async t=>{
  const h=await fixture(t);for(const job of h.active())await h.reply(job,{message:'Synthetic failure'},503);
  assert.equal(h.latest.phase,'error');assert.equal(h.latest.datasets.length,0);assert.equal(h.latest.failures.length,14);const calls=h.requests.length;
  await h.act(()=>{void h.latest.reload()});assert.equal(h.requests.length,calls+14);for(const job of h.active())await h.reply(job);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,14);assert.equal(h.latest.failures.length,0);
});

for(const timedSource of sources)test(`The ${timedSource.region} timeout cannot abort or erase successful siblings and a partial retry requests failures only`,async t=>{
  const nativeSet=global.setTimeout,nativeClear=global.clearTimeout,timers=new Set();
  global.setTimeout=(callback,ms,...args)=>{if(ms!==22000)return nativeSet(callback,ms,...args);const token={callback};timers.add(token);return token};
  global.clearTimeout=token=>{if(!timers.delete(token))nativeClear(token)};
  t.after(()=>{global.setTimeout=nativeSet;global.clearTimeout=nativeClear});
  const h=await fixture(t),jobs=h.active(),timed=jobs.find(job=>h.sourceFor(job).id===timedSource.id),siblings=jobs.filter(job=>job!==timed);assert.equal(timers.size,14);
  await h.reply(siblings[0]);assert.equal(timers.size,13);const timer=[...timers][jobs.filter(job=>job!==siblings[0]).indexOf(timed)];assert.ok(timer);
  await h.act(()=>timer.callback());assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,1);assert.equal(h.latest.failures.length,1);assert.equal(h.latest.failures[0].sourceId,timedSource.id);assert.match(h.latest.failures[0].error,/dauert zu lange/);assert.equal(timed.options.signal.aborted,true);assert.ok(siblings.slice(1).every(job=>!job.options.signal.aborted));
  const calls=h.requests.length;await h.act(()=>h.latest.reload());assert.equal(h.requests.length,calls,'a pending sibling still owns its generation');await h.reply(siblings[1],{message:'Other provider failure'},503);for(const sibling of siblings.slice(2))await h.reply(sibling);
  await h.act(()=>{void h.latest.reload()});assert.equal(h.active().length,2);assert.equal(h.latest.datasets.length,12);assert.deepEqual(new Set(h.active().map(job=>h.sourceFor(job).id)),new Set([timedSource.id,h.sourceFor(siblings[1]).id]));for(const job of h.active())await h.reply(job);assert.equal(h.latest.datasets.length,14);assert.equal(h.latest.failures.length,0);
});

for(const blockedSource of sources)for(const status of [401,403,409])test(`A current ${blockedSource.region} ${status} blocks the entire generation, clears loaded sources and aborts all siblings`,async t=>{
  const h=await fixture(t),jobs=h.active(),blocked=jobs.find(job=>h.sourceFor(job).id===blockedSource.id),siblings=jobs.filter(job=>job!==blocked);await h.reply(siblings[0]);assert.equal(h.latest.datasets.length,1);await h.reply(blocked,{message:'Synthetic authentication change'},status);
  assert.equal(h.latest.phase,'blocked');assert.equal(h.latest.datasets.length,0);assert.equal(h.latest.data,null);assert.equal(h.sessions.length,1);assert.ok(jobs.every(job=>job.options.signal.aborted));
  const calls=h.requests.length;await h.act(()=>h.latest.reload());assert.equal(h.requests.length,calls);for(const job of siblings.slice(1))await h.reply(job);assert.equal(h.latest.phase,'blocked');assert.equal(h.latest.datasets.length,0);assert.equal(h.sessions.length,1);
});

test('Cross-source payloads and an oversized source fail strict validation without losing independent successes',async t=>{
  const h=await fixture(t),jobs=h.active();await h.reply(jobs[0],dto(h.sourceFor(jobs[2])));await h.reply(jobs[1]);let read=false;
  await h.respond(jobs[2],{status:200,ok:true,headers:new Headers({'content-type':'application/json','content-length':String(3*1024*1024+1)}),body:{cancel(){return Promise.resolve()}},text(){read=true;throw Error('Must not read')}});
  for(const job of jobs.slice(3))await h.reply(job);assert.equal(read,false);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.datasets.length,12);assert.deepEqual(h.latest.datasets.map(value=>value.source.id),[jobs[1],...jobs.slice(3)].map(h.sourceFor).map(source=>source.id));assert.equal(h.latest.failures.length,2);assert.ok(h.latest.failures.some(value=>/Darstellungsgrenze/.test(value.error)));
});

test('Raw route changes suppress retries, obsolete successes and obsolete authentication responses before cleanup',async t=>{
  const h=await fixture(t),jobs=h.active(),retry=h.latest.reload,calls=h.requests.length;h.setPath(ROUTE+'#other');await h.act(()=>retry());assert.equal(h.requests.length,calls);
  await h.reply(jobs[0]);await h.reply(jobs[1],{message:'Old authentication'},401);for(const job of jobs.slice(2))await h.reply(job);assert.equal(h.latest.datasets.length,0);assert.equal(h.sessions.length,0);
});

test('An account scope replacement rejects old callbacks and pending body completions even with the same origin object',async t=>{
  const h=await fixture(t),old=h.active(),text=deferred(),retry=h.latest.reload;
  await h.respond(old[0],{status:200,ok:true,headers:new Headers({'content-type':'application/json'}),body:null,text:()=>text.promise});
  const calls=h.requests.length;await h.render({accountKey:OTHER},()=>{void retry()});assert.ok(old.every(job=>job.options.signal.aborted));assert.equal(h.requests.length,calls+14);assert.equal(h.latest.datasets.length,0);
  await h.act(()=>text.resolve(JSON.stringify(dto(h.sourceFor(old[0]),ACCOUNT))));await h.reply(old[1],{message:'Old authentication'},403);for(const job of old.slice(2))await h.reply(job);assert.equal(h.sessions.length,0);assert.equal(h.latest.datasets.length,0);
  for(const job of h.active())await h.reply(job);assert.equal(h.latest.datasets.length,14);assert.ok(h.latest.datasets.every(value=>value.accountKey===OTHER));
});

test('Changing all mode without a new origin cancels old requests and prevents mixed-mode data',async t=>{
  const h=await fixture(t),old=h.active();await h.render({allAvailable:false});assert.ok(old.every(job=>job.options.signal.aborted));assert.equal(h.latest.phase,'unavailable');assert.equal(h.latest.datasets.length,0);assert.equal(h.active().length,0);
  for(const job of old)await h.reply(job);assert.equal(h.latest.phase,'unavailable');assert.equal(h.latest.data,null);await h.render({allAvailable:true});assert.equal(h.active().length,14);for(const job of h.active())await h.reply(job);assert.equal(h.latest.datasets.length,14);
});

test('Logout and unmount abort every source and prevent subsequent old callbacks from loading or publishing',async t=>{
  const h=await fixture(t),old=h.active(),retry=h.latest.reload;await h.act(()=>window.dispatchEvent(new window.Event('jagdlatein-logout')));assert.ok(old.every(job=>job.options.signal.aborted));assert.equal(h.latest.datasets.length,0);
  const calls=h.requests.length;await h.act(()=>retry());assert.equal(h.requests.length,calls);for(const job of old)await h.reply(job);assert.equal(h.latest.datasets.length,0);
  h.setGuard(true);await h.render({accountKey:OTHER});const fresh=h.active(),currentRetry=h.latest.reload;assert.equal(fresh.length,14);await h.unmount();assert.ok(fresh.every(job=>job.options.signal.aborted));await h.act(()=>currentRetry());assert.equal(h.requests.length,calls+14);for(const job of fresh)await h.reply(job);assert.equal(h.sessions.length,0);
});

test('An unreviewed twelfth catalogue cannot expand the aggregate budgets or start any requests',async t=>{
  const sourceModule=load('lib/revier-boundary-sources.js');const h=await fixture(t,{}, {'../lib/revier-boundary-sources':{...sourceModule,REVIER_BOUNDARY_SOURCES:[...sources,{...sources[0],id:'unreviewed-twelfth'}]}});
  assert.equal(h.requests.length,0);assert.equal(h.latest.phase,'error');assert.match(h.latest.error,/Darstellungsgrenze/);assert.equal(h.latest.datasets.length,0);
});

for(const allAvailable of [false,true])test(`Retained logout and account-deleted listeners cannot affect replacement owners, starting in ${allAvailable?'all':'legacy'} mode`,async t=>{
  const h=await fixture(t,{allAvailable,territory:{country:'CH',region:'ZH'}});
  for(const next of [{accountKey:OTHER},{allAvailable:!allAvailable},{origin:{scope:'raw-origin-replaced'}}]){
    const oldLogout=h.listener('jagdlatein-logout'),oldDeleted=h.listener('jagdlatein-account-deleted'),oldJobs=h.active();assert.equal(typeof oldLogout,'function');assert.equal(typeof oldDeleted,'function');
    await h.render(next);assert.ok(oldJobs.every(job=>job.options.signal.aborted));const fresh=h.active();assert.equal(fresh.length,h.props.allAvailable?14:1);const before=h.latest;
    await h.act(()=>{oldLogout();oldDeleted()});assert.strictEqual(h.latest,before,'retained listeners cannot publish any state');assert.ok(fresh.every(job=>!job.options.signal.aborted),'retained listeners cannot abort a successor source request');
    for(const job of fresh)await h.reply(job);assert.equal(h.latest.phase,'ready','retained listeners cannot set the successor signed-out ref');assert.equal(h.latest.datasets.length,h.props.allAvailable?14:1);assert.equal(h.sessions.length,0);
  }
  const retiredLogout=h.listener('jagdlatein-logout'),retiredDeleted=h.listener('jagdlatein-account-deleted');await h.act(()=>{void h.latest.reload()});const retiredJobs=h.active();assert.ok(retiredJobs.length);await h.unmount();assert.ok(retiredJobs.every(job=>job.options.signal.aborted));const calls=h.requests.length;
  await h.act(()=>{retiredLogout();retiredDeleted()});assert.equal(h.requests.length,calls);assert.equal(h.sessions.length,0);
});

for(const event of ['jagdlatein-logout','jagdlatein-account-deleted'])test(`The current ${event} owner immediately clears all loaded catalogues and aborts every pending source`,async t=>{
  const h=await fixture(t),jobs=h.active();await h.reply(jobs[0]);assert.equal(h.latest.datasets.length,1);const currentListener=h.listener(event);
  await h.act(()=>currentListener());assert.equal(h.latest.datasets.length,0);assert.equal(h.latest.data,null);assert.ok(jobs.every(job=>job.options.signal.aborted));const calls=h.requests.length;
  await h.act(()=>h.latest.reload());assert.equal(h.requests.length,calls);for(const job of jobs.slice(1))await h.reply(job);assert.equal(h.latest.datasets.length,0);assert.equal(h.sessions.length,0);
});

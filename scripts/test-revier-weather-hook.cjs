// Isolated real ReactDOM/StrictMode hook regressions. Synthetic responses only;
// no external weather, Google, account, database, storage or device access.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { createRoot } = local('react-dom/client');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const ROUTE = '/mein-revier?ansicht=karte&revier=synthetic#karte', START = Date.parse('2026-11-29T18:00:00.000Z');
const territory = () => ({ id: 'synthetic', name: 'PRIVATE-NAME', country: 'CH', region: 'LU', boundary: { type: 'Polygon', coordinates: [[[8.12,47.12],[8.121,47.12],[8.121,47.121],[8.12,47.121],[8.12,47.12]]] }, facilities: [], observations: [] });
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
function forecast(now = START, extras = {}) { return { point: { lat: 47.12, lon: 8.12 }, modelUpdatedAt: new Date(now - 3600000).toISOString(), fetchedAt: new Date(now).toISOString(), checkedAt: new Date(now).toISOString(), nextFetchAt: new Date(now + 3 * 3600000).toISOString(), deprecated: false, entries: [1,2,3].map(hour => ({ time: new Date(now + hour * 3600000).toISOString(), temperature: 4.3, windSpeed: 2.7 })), ...extras }; }
async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + ROUTE, pretendToBeVisual: true }), saved = new Map(), jobs = [], timers = [], logout = [], errors = [], invalidated = [];
  let props, current, before, mounted = true, now = START, guard = true, storage = 0, geolocation = 0, pointCalculations = 0;
  const assign = (key,value) => { saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key)); Object.defineProperty(globalThis,key,{configurable:true,writable:true,value}); };
  for (const key of ['window','document','navigator','HTMLElement']) assign(key,dom.window[key]);
  assign('IS_REACT_ACT_ENVIRONMENT',true);
  for (const name of ['localStorage','sessionStorage']) Object.defineProperty(dom.window,name,{configurable:true,get(){storage++;throw Error('No storage');}});
  Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){geolocation++;throw Error('No geolocation');},watchPosition(){geolocation++;throw Error('No geolocation');}}});
  assign('setTimeout',(fn,ms)=>{const item={fn,ms,cleared:false};timers.push(item);return item;});
  assign('clearTimeout',item=>{if(item)item.cleared=true;});
  assign('fetch',(url,options)=>{assert.equal(url,'/api/revier/weather');const item={url,options,...deferred()};jobs.push(item);return item.promise;});
  const oldNow=Date.now;Date.now=()=>now;
  const add=dom.window.addEventListener.bind(dom.window);dom.window.addEventListener=(name,fn,...rest)=>{if(name==='jagdlatein-logout')logout.push(fn);return add(name,fn,...rest);};
  const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args);};
  props={territory:territory(),accountKey:ACCOUNT,scopeKey:{},routePath:ROUTE,isCurrent:()=>guard,onSessionInvalid:message=>invalidated.push(message),...initial};
  const weather=createLoader()('lib/revier-weather.js');
  const hook=createLoader({'../lib/revier-weather':{...weather,getRevierWeatherPoint:(...args)=>{pointCalculations++;return weather.getRevierWeatherPoint(...args);}}})('hooks/useRevierWeather.js').default;
  function Probe(){current=hook(props);return React.createElement('div',{'data-phase':current.phase},current.error,React.createElement('span',null,current.data?JSON.stringify(current.data):''));}
  function Wrapper(){React.useLayoutEffect(()=>{const fn=before;before=null;fn?.();});return React.createElement(Probe);}
  const root=createRoot(dom.window.document.getElementById('root'));
  const act=async fn=>React.act(async()=>{await fn?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done));});
  const render=async(next={},early)=>{props={...props,...next};before=early;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))));};
  const start=async handler=>{let promise;await act(()=>{promise=(handler||current.load)();});return promise;};
  const begin=async handler=>{let promise;await act(()=>{promise=(handler||current.load)();});return {promise};};
  const respond=async(job,value=forecast(),status=200,headers={})=>act(()=>job.resolve(new Response(typeof value==='string'?value:JSON.stringify(value),{status,headers:{'Content-Type':'application/json',...headers}})));
  const unmount=async()=>{if(mounted){mounted=false;await act(()=>root.unmount());}};
  t.after(async()=>{try{await unmount();await act(()=>{for(const job of jobs)job.resolve(new Response('{}',{headers:{'Content-Type':'application/json'}}));});assert.equal(storage,0);assert.equal(geolocation,0);assert.equal(errors.filter(x=>/not wrapped in act|unmounted component|Cannot update a component/i.test(x)).length,0);}finally{console.error=oldError;Date.now=oldNow;dom.window.close();for(const[k,d]of saved)d?Object.defineProperty(globalThis,k,d):delete globalThis[k];}});
  if(initial.beforeFirstMount)before=()=>{void current.load();};
  await render();return{dom,jobs,timers,logout,invalidated,act,render,begin,respond,unmount,get pointCalculations(){return pointCalculations},get value(){return current},get props(){return props},setNow:value=>{now=value},setGuard:value=>{guard=value},path:value=>dom.window.history.replaceState(null,'',value)};
}

test('mount, rerender, focus and clock events never load weather; one explicit click sends only the rounded point',async t=>{
  const h=await fixture(t);assert.equal(h.value.phase,'idle');assert.equal(h.jobs.length,0);await h.render();await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));assert.equal(h.jobs.length,0);
  const pending=await h.begin();assert.equal(h.value.phase,'loading');assert.equal(h.jobs.length,1);const job=h.jobs[0];assert.deepEqual(JSON.parse(job.options.body),{lat:47.12,lon:8.12});assert.equal(job.options.headers['X-Jagdlatein-Revier-Account'],ACCOUNT);assert.equal(job.options.method,'POST');assert.equal(job.options.credentials,'same-origin');assert.equal(job.options.mode,'same-origin');assert.equal(job.options.redirect,'error');assert.equal(job.options.cache,'no-store');assert.doesNotMatch(job.url,/PRIVATE|synthetic|47|8\.12|111111/);
  await h.respond(job);assert.equal(await pending.promise,true);assert.equal(h.value.phase,'ready');assert.equal(h.value.data.entries.length,3);assert.equal(h.value.data.entries[0].temperature,4.3);
});

test('early mount, disabled, invalid account and absent boundary handlers stay offline',async t=>{
  const h=await fixture(t,{disabled:true});await h.begin();assert.equal(h.jobs.length,0);await h.render({disabled:false,accountKey:null});assert.equal(h.value.phase,'unavailable');await h.begin();assert.equal(h.jobs.length,0);await h.render({accountKey:ACCOUNT,territory:{...territory(),boundary:null}});assert.equal(h.value.point,null);await h.begin();assert.equal(h.jobs.length,0);
});

test('a retained hook handler invoked before its mount effect cannot start a request',async t=>{
  const h=await fixture(t,{beforeFirstMount:true});assert.equal(h.jobs.length,0);assert.equal(h.value.phase,'idle');
});

test('double-click and retained pending load cannot create parallel weather jobs',async t=>{
  const h=await fixture(t),load=h.value.load;let a,b;await h.act(()=>{a=load();b=load();});assert.equal(h.jobs.length,1);assert.equal(await b,false);await h.respond(h.jobs[0]);assert.equal(await a,true);assert.equal(h.value.phase,'ready');
});

test('raw URL changes block an old handler before rerender, and URL roundtrip cannot revive it',async t=>{
  const h=await fixture(t),old=h.value.load;h.path(ROUTE+'&changed=1');await h.begin(old);assert.equal(h.jobs.length,0);await h.render({routePath:ROUTE+'&changed=1'});h.path(ROUTE);await h.render({routePath:ROUTE});await h.begin(old);assert.equal(h.jobs.length,0);
});

test('same rounded point never transfers consent across boundary/country/region/territory/scope origins',async t=>{
  const h=await fixture(t);for(const change of [x=>({...x,id:'other'}),x=>({...x,country:'DE'}),x=>({...x,region:'ZH'}),x=>({...x,boundary:{type:'Polygon',coordinates:[[[8.12,47.12],[8.122,47.12],[8.122,47.121],[8.12,47.121],[8.12,47.12]]]}})]){const old=h.value.load;await h.render({territory:change(h.props.territory)},()=>{void old();});await h.begin(old);assert.equal(h.jobs.length,0);assert.equal(h.value.data,null);}const old=h.value.load;await h.render({scopeKey:{}},()=>{void old();});await h.begin(old);assert.equal(h.jobs.length,0);
});

test('origin replacement aborts pending work; late forecast and late old failure cannot modify the new origin',async t=>{
  const h=await fixture(t),old=await h.begin(),job=h.jobs[0];await h.render({territory:{...h.props.territory,id:'second'}});assert.equal(job.options.signal.aborted,true);await h.respond(job);assert.equal(await old.promise,false);assert.equal(h.value.phase,'idle');assert.equal(h.value.data,null);const fresh=await h.begin();await h.respond(h.jobs.at(-1));assert.equal(await fresh.promise,true);assert.equal(h.value.phase,'ready');
});

for(const status of [401,403,409])test(`HTTP ${status} invalidates the current parent before parsing the error body`,async t=>{
  const h=await fixture(t),pending=await h.begin();await h.respond(h.jobs[0],'<untrusted>',status,{'Content-Type':'text/html'});assert.equal(await pending.promise,false);assert.equal(h.value.phase,'blocked');assert.equal(h.value.data,null);assert.equal(h.invalidated.length,1);await h.begin();assert.equal(h.jobs.length,1);
});

test('late old-account HTTP409 cannot invalidate the new account',async t=>{
  const h=await fixture(t),old=await h.begin(),job=h.jobs[0];await h.render({accountKey:OTHER});await h.respond(job,'<bad>',409);assert.equal(await old.promise,false);assert.equal(h.invalidated.length,0);assert.equal(h.value.phase,'idle');
});

test('logout aborts, clears ready data, blocks retained actions and isolates an old listener from a later account',async t=>{
  const h=await fixture(t);let a=await h.begin();await h.respond(h.jobs[0]);await a.promise;const load=h.value.load,oldLogout=h.logout.at(-1);await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));assert.equal(h.value.phase,'blocked');assert.equal(h.value.data,null);await h.begin(load);assert.equal(h.jobs.length,1);await h.render({accountKey:OTHER});await h.act(()=>oldLogout());assert.equal(h.value.phase,'idle');a=await h.begin();await h.respond(h.jobs.at(-1));assert.equal(await a.promise,true);assert.equal(h.value.phase,'ready');
});

test('unmount cancels pending body work and retained load stays offline',async t=>{
  const h=await fixture(t),old=h.value.load,pending=await h.begin();await h.unmount();assert.equal(h.jobs[0].options.signal.aborted,true);await h.respond(h.jobs[0]);assert.equal(await pending.promise,false);await h.begin(old);assert.equal(h.jobs.length,1);
});

test('18-second deadline resolves even an uncooperative fetch and permits a fresh explicit retry',async t=>{
  const h=await fixture(t),pending=await h.begin();const timer=h.timers.find(x=>x.ms===18000&&!x.cleared);assert.ok(timer);await h.act(()=>timer.fn());assert.equal(await pending.promise,false);assert.equal(h.value.phase,'error');assert.equal(h.jobs[0].options.signal.aborted,true);const fresh=await h.begin();assert.equal(h.jobs.length,2);await h.respond(h.jobs[1]);assert.equal(await fresh.promise,true);await h.respond(h.jobs[0]);assert.equal(h.value.phase,'ready');
});

for(const [label,body,headers]of [['MIME','{}',{'Content-Type':'text/html'}],['declared bytes','{}',{'Content-Length':'65537'}],['invalid length','{}',{'Content-Length':'bad'}],['stream bytes',' '.repeat(65537),{}],['malformed JSON','{',{}]])test(`${label} is rejected without a partial forecast`,async t=>{
  const h=await fixture(t),pending=await h.begin();await h.respond(h.jobs[0],body,200,headers);assert.equal(await pending.promise,false);assert.equal(h.value.phase,'error');assert.equal(h.value.data,null);
});

test('response-time validation rejects a model that expired while the request was pending',async t=>{
  const h=await fixture(t),pending=await h.begin();h.setNow(START+25*3600000);await h.respond(h.jobs[0]);assert.equal(await pending.promise,false);assert.equal(h.value.phase,'error');assert.equal(h.value.data,null);
});

test('focus and repeated clock deadlines update cached entries and remove expiry without another request',async t=>{
  const h=await fixture(t),pending=await h.begin();await h.respond(h.jobs[0]);await pending.promise;h.setNow(START+3600000+1);await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));assert.equal(h.value.data.entries.length,2);assert.equal(h.jobs.length,1);const timer=h.timers.filter(x=>x.ms<=60000&&!x.cleared).at(-1);assert.ok(timer);h.setNow(START+4*3600000);await h.act(()=>timer.fn());assert.equal(h.value.phase,'expired');assert.equal(h.value.data,null);assert.equal(h.jobs.length,1);
});

test('old cache fields stay compatible and HTTP429 uses a bounded useful error',async t=>{
  const h=await fixture(t),a=await h.begin();await h.respond(h.jobs[0]);await a.promise;assert.equal(h.value.data.deprecated,false);assert.equal(h.value.data.checkedAt,forecast().checkedAt);assert.equal(h.value.data.nextFetchAt,forecast().nextFetchAt);const b=await h.begin();await h.respond(h.jobs[1],{message:'untrusted details'},429);assert.equal(await b.promise,false);assert.match(h.value.error,/Tageslimit/);assert.doesNotMatch(h.value.error,/untrusted/);
});

test('a failed parent lifetime guard hides ready data and blocks both old and current handlers',async t=>{
  const h=await fixture(t),a=await h.begin();await h.respond(h.jobs[0]);await a.promise;const old=h.value.load;h.setGuard(false);await h.render();assert.equal(h.value.data,null);assert.equal(h.value.phase,'idle');await h.begin(old);await h.begin();assert.equal(h.jobs.length,1);
});

test('malformed UTF8 and a redirected response URL never become current weather',async t=>{
  const h=await fixture(t);let pending=await h.begin();await h.act(()=>h.jobs.at(-1).resolve(new Response(new Uint8Array([0xff,0xfe]),{headers:{'Content-Type':'application/json'}})));assert.equal(await pending.promise,false);assert.equal(h.value.phase,'error');pending=await h.begin();const bad=new Response(JSON.stringify(forecast()),{headers:{'Content-Type':'application/json'}});Object.defineProperty(bad,'url',{value:'https://foreign.invalid/api/revier/weather'});await h.act(()=>h.jobs.at(-1).resolve(bad));assert.equal(await pending.promise,false);assert.equal(h.value.data,null);
});

test('the byte budget applies across multiple streamed chunks before JSON parsing',async t=>{
  const h=await fixture(t),pending=await h.begin();let cancelled=false;const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(40000));c.enqueue(new Uint8Array(30000));},cancel(){cancelled=true;}});await h.act(()=>h.jobs[0].resolve(new Response(stream,{headers:{'Content-Type':'application/json'}})));assert.equal(await pending.promise,false);assert.equal(h.value.phase,'error');assert.equal(cancelled,true);
});

test('camera-style rerenders reuse centroid work while in-place boundary mutation and country changes recompute it',async t=>{
  const h=await fixture(t),computed=h.pointCalculations;assert.ok(computed>0);for(let index=0;index<12;index++)await h.render({disabled:index%2===0});assert.equal(h.pointCalculations,computed,'UI and camera renders reuse the point');const boundary=h.props.territory.boundary;boundary.coordinates[0][1][0]=8.13;boundary.coordinates[0][2][0]=8.13;const old=h.value.load;await h.render({disabled:false},()=>{void old();});assert.ok(h.pointCalculations>computed,'raw in-place coordinates change the memo key');assert.equal(h.value.point.lon,8.13);assert.equal(h.jobs.length,0);const afterBoundary=h.pointCalculations;await h.render({territory:{...h.props.territory,country:'DE'}});assert.ok(h.pointCalculations>afterBoundary,'country changes recheck the allowed weather jurisdiction');
});

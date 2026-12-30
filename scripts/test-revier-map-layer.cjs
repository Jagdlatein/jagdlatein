// Real ReactDOM/StrictMode with isolated synthetic account/catalogue fixtures.
// No browser automation, external images, saved account, DB or messages.
const {openLegend}=require('./helpers/revier-legend.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const {createServer}=require('node:http'),{gzipSync}=require('node:zlib');
const nativeFetch=global.fetch;
const React=local('react'),{createRoot}=local('react-dom/client');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROUTE='/mein-revier?revier=forest',STAMP='2026-11-29T16:00:00.000Z';
const nativeProps=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const rectangle=(x=8,y=47,size=.01)=>({type:'Polygon',coordinates:[[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]]]});
const compound=()=>({type:'MultiPolygon',coordinates:[[
  [[8.001,47.001],[8.005,47.001],[8.005,47.005],[8.001,47.005],[8.001,47.001]],
  [[8.002,47.002],[8.003,47.002],[8.003,47.003],[8.002,47.003],[8.002,47.002]],
],rectangle(8.007,47.002,.001).coordinates]});
function territory(extra={}){return{id:'forest',name:'PRIVATER-TESTWALD',country:'CH',region:'LU',boundary:rectangle(),facilities:[{id:'seat',name:'PRIVATER-HOCHSITZ',type:'hochsitz',position:[8.004123,47.004321],note:'PRIVATER-KOMMENTAR'}],observations:[],...extra}}
function mapDTO({country='CH',region='LU',accountKey=ACCOUNT,large=false}={}){
  const load=createLoader(),source=load('lib/revier-boundary-sources.js').getRevierBoundarySource(country,region),server=load('lib/revier-boundaries-server.js');
  let features,confirmation=null;
  if(region==='LU'){
    if(large){
      const ring=Array.from({length:999},(_,i)=>[8+Math.cos(i/999*Math.PI*2)*.02,47+Math.sin(i/999*Math.PI*2)*.02]);ring.push(ring[0]);
      features=Array.from({length:126},(_,i)=>({type:'Feature',properties:{OBJECTID:i+100,REV_NR:i+1,STATUS:'0',REV_NAME:'GROSSES-ORIGINAL-'+i},geometry:{type:'Polygon',coordinates:[ring]}}));
    }else features=[['0','MULTI-ORIGINAL',compound()],['1','EIDGENÖSSISCHES-BANNGEBIET',rectangle(8.005,47.006,.001)],['2','FERNES-KANTONALES-BANNGEBIET',rectangle(8.25,47.02,.01)],['0','UNTERSTÜTZT-NOCH-NICHT',{type:'Point',coordinates:[8,47]}]].map(([STATUS,REV_NAME,geometry],i)=>({type:'Feature',properties:{OBJECTID:i+100,REV_NR:i+1,STATUS,REV_NAME},geometry}));
    confirmation={count:features.length,objectIdFieldName:'OBJECTID',objectIds:features.map(x=>x.properties.OBJECTID)};
  }else features=[{type:'Feature',properties:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'},geometry:compound()}];
  const raw={type:'FeatureCollection',features,...(region==='LU'?{}:{numberMatched:features.length})};
  const catalogue=server.parseOfficialBoundaries(raw,source.region==='ZH'?'2026-12-03T16:00:00.000Z':STAMP,source,confirmation);
  const data=load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalogue,{country,region});assert.ok(data,'real server builder accepts complete synthetic provider catalogue');
  return JSON.parse(JSON.stringify({...data,accountKey}));
}
async function gzipHTTP(text){
  const wire=gzipSync(Buffer.from(text));
  const server=createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'application/json','Content-Encoding':'gzip','Content-Length':wire.length,'Cache-Control':'private, no-store'});res.end(wire)});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return{wireBytes:wire.length,response:()=>nativeFetch('http://127.0.0.1:'+server.address().port+'/synthetic-map',{credentials:'omit'}),close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}};
}

async function fixture(t,{hook=false,...initial}={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid'+ROUTE,pretendToBeVisual:true});
  const saved=new Map(),requests=[],sessions=[],selected=[],created=[],errors=[],observers=[];
  let guard=true,disposed=false,latest=null,probe=null,rect={left:0,top:0,width:390,height:640};
  const assign=(key,value)=>{saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})};
  for(const key of ['window','document','navigator','HTMLElement','SVGElement'])assign(key,dom.window[key]);
  assign('IS_REACT_ACT_ENVIRONMENT',true);
  class Observer{constructor(callback){this.callback=callback;this.closed=false;observers.push(this)}observe(){}disconnect(){this.closed=true}}
  assign('ResizeObserver',Observer);
  let storage=0,geolocation=0;
  Object.defineProperty(dom.window,'sessionStorage',{configurable:true,get(){storage++;throw Error('No map storage')}});
  // This boundary-only fixture explicitly disables the current weather default.
  // Exactly one account-scoped preference key may be read; every other storage
  // access/write still increments the original forbidden-access counter.
  Object.defineProperty(dom.window,'localStorage',{configurable:true,get(){return new Proxy({
    getItem(key){if(key!=='jagdlatein:revier-weather-auto:v1:'+props.accountKey){storage++;throw Error('Unexpected preference read')}return '0'},
  },{get(target,key){if(key!=='getItem'){storage++;throw Error('No map storage')}return target.getItem},
    set(){storage++;throw Error('No map storage')},deleteProperty(){storage++;throw Error('No map storage')},
    defineProperty(){storage++;throw Error('No map storage')},setPrototypeOf(){storage++;throw Error('No map storage')},
    preventExtensions(){storage++;throw Error('No map storage')},
  })}});
  Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){geolocation++;throw Error('No geolocation')},watchPosition(){geolocation++;throw Error('No geolocation')}}});
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{...rect,right:rect.left+rect.width,bottom:rect.top+rect.height}:{left:0,top:0,width:0,height:0,right:0,bottom:0}};
  assign('fetch',(url,options={})=>{assert.ok(typeof url==='string'&&url.startsWith('/api/revier/boundaries?'),'only the own authenticated boundary API may be called');assert.ok(!options.method||options.method==='GET','no save/adoption request');const job={url,options,...deferred()};requests.push(job);return job.promise});
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  const own=territory(),near=territory({id:'near',name:'EIGENES-NACHBARREVIER',boundary:rectangle(8.012,47.002,.004),facilities:[{id:'private',name:'NICHT-ANZEIGEN-NACHBARPIN',type:'huette',position:[8.013,47.003],note:'NICHT-ANZEIGEN-KOMMENTAR'}]}),far=territory({id:'far',name:'FERNES-EIGENES-REVIER',boundary:rectangle(8.3,47.02,.01)});
  let props={territory:own,territories:[own,near,far],accountKey:ACCOUNT,scopeKey:'scope-1',routePath:ROUTE,origin:{scope:'one'},enabled:true,
    isCurrent:()=>guard&&dom.window.location.pathname+dom.window.location.search+dom.window.location.hash===props.routePath,
    onSessionInvalid:reason=>{sessions.push(reason);guard=false},onSelectTerritory:id=>selected.push(id),onCreateAt:point=>{created.push(point);return true},...initial};
  const load=createLoader(),Canvas=load('components/RevierMapCanvas.js').default,useBoundaries=load('hooks/useRevierMapBoundaries.js').default;
  function Probe(){const result=useBoundaries(props);latest=result;return React.createElement('section',{'data-phase':result.phase},result.error,React.createElement('button',{onClick:result.reload},'Retry'),...(result.data?.entries||[]).map(e=>React.createElement('span',{key:e.id},e.name)))}
  const Component=hook?Probe:Canvas,container=dom.window.document.getElementById('root'),root=createRoot(container);
  function Wrapper(){React.useLayoutEffect(()=>{const current=probe;probe=null;current?.()});return React.createElement(Component,props)}
  const act=async action=>React.act(async()=>{await action?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done))});
  const waitFor=async(predicate,label)=>{const deadline=Date.now()+5000;while(!predicate()&&Date.now()<deadline)await act(()=>new Promise(done=>setTimeout(done,5)));assert.ok(predicate(),label)};
  const render=async(next={},beforeCleanup)=>{props={...props,...next};probe=beforeCleanup;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))};
  const activeRequests=()=>requests.filter(job=>!job.settled&&!job.options.signal.aborted);
  const pending=()=>{const jobs=activeRequests();assert.equal(jobs.length,1,'exactly one active full-source request');return jobs[0]};
  const button=label=>{const found=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(found.length,1,'button '+label);return found[0]};
  const click=async label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  const respond=async(job,value)=>act(()=>{job.settled=true;job.resolve(value)});
  const reply=async(job,value=mapDTO(),status=200,headers={})=>respond(job,new Response(typeof value==='string'?value:JSON.stringify(value),{status,headers:{'content-type':'application/json',...headers}}));
  const change=async(label,value)=>{const input=[...container.querySelectorAll('label')].find(node=>node.textContent.includes(label))?.querySelector('input');assert.ok(input,'checkbox '+label);await act(()=>nativeProps(input).onChange({target:{checked:value}}))};
  const setPath=raw=>dom.window.history.replaceState(null,'',raw);
  const paths=()=>[...container.querySelectorAll('svg path[role="button"]')];
  const findPath=name=>paths().find(p=>p.getAttribute('aria-label').includes(name));
  const currentBoundary=()=>container.querySelector('path.boundary')?.getAttribute('d')||'';
  const logout=()=>act(()=>dom.window.dispatchEvent(new dom.window.Event('jagdlatein-logout')));
  const unmount=async()=>{if(!disposed){await act(()=>root.unmount());disposed=true}};
  t.after(async()=>{try{await unmount();await act(()=>{for(const job of requests)if(!job.settled){job.settled=true;job.reject(Object.assign(Error('Isolated request cleanup'),{name:'AbortError'}))}});assert.equal(storage,0);assert.equal(geolocation,0);assert.equal(errors.filter(x=>/not wrapped in act|unmounted component|Cannot update a component/i.test(x)).length,0)}finally{console.error=originalError;dom.window.close();for(const[key,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]}}});
  await render();return{container,window:dom.window,requests,activeRequests,pending,button,click,reply,respond,change,act,waitFor,render,paths,findPath,currentBoundary,setPath,logout,unmount,sessions,selected,created,
    setGuard:value=>{guard=value},get props(){return props},get latest(){return latest}};
}

// Direct SVG activation now intentionally opens a selectable territory at once.
// These two inspection/session tests use the real map legend.
async function inspectOwnNeighbour(h){
  const select=await openLegend(h);assert.ok(select,'explicit boundary inspection select');
  await h.act(()=>nativeProps(select).onChange({target:{value:'own:near'}}));
}

test('Hook automatically loads one complete own-API catalogue using only country, region and map mode',async t=>{
  const h=await fixture(t,{hook:true}),job=h.pending();
  const u=new URL(job.url,'https://example.invalid');assert.deepEqual([...u.searchParams],[['country','CH'],['region','LU'],['mode','map']]);
  assert.equal(job.options.credentials,'same-origin');assert.equal(job.options.cache,'no-store');assert.doesNotMatch(job.url,/PRIVAT|forest|8\.004|47\.004|11111111/);assert.ok(h.requests.some(x=>x.options.signal.aborted),'StrictMode cancels its replaced request');
  await h.reply(job);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,4);assert.equal(h.activeRequests().length,0);assert.equal(h.requests.length,2);assert.equal(h.sessions.length,0);
});

test('Canvas first StrictMode mount starts the catalogue and displays every visible original ring plus own neighbours',async t=>{
  const h=await fixture(t),job=h.pending();await h.reply(job);
  assert.ok(h.currentBoundary());assert.ok(h.findPath('EIGENES-NACHBARREVIER'));assert.equal(h.findPath('FERNES-EIGENES-REVIER'),undefined,'far geometry is culled as a whole before projection');
  const multi=h.findPath('MULTI-ORIGINAL');assert.ok(multi);assert.equal(multi.getAttribute('fill-rule'),'evenodd');assert.equal((multi.getAttribute('d').match(/M/g)||[]).length,3);assert.equal((multi.getAttribute('d').match(/Z/g)||[]).length,3);
  assert.ok(h.findPath('EIDGENÖSSISCHES-BANNGEBIET'));assert.equal(h.findPath('UNTERSTÜTZT-NOCH-NICHT'),undefined);assert.match(h.container.textContent,/rawi Kanton Luzern/);assert.equal(h.container.querySelectorAll('svg image').length,0);
  assert.doesNotMatch(h.container.textContent,/NICHT-ANZEIGEN-NACHBARPIN|NICHT-ANZEIGEN-KOMMENTAR/);assert.equal(h.created.length+h.selected.length,0);assert.ok(h.requests.every(x=>!x.options.method||x.options.method==='GET'));
});

test('Whole-boundary culling and fit show far originals without removing any ring or copying a boundary to the draft',async t=>{
  const h=await fixture(t);await h.reply(h.pending());const originalActive=h.currentBoundary();
  assert.equal(h.findPath('FERNES-KANTONALES-BANNGEBIET'),undefined);
  await h.click('Kartenwerkzeuge');await h.click('Alle Grenzen anzeigen');
  assert.ok(h.findPath('FERNES-KANTONALES-BANNGEBIET'));assert.ok(h.findPath('FERNES-EIGENES-REVIER'));
  assert.equal(h.paths().length,5,'three ready source geometries and two other own geometries');
  assert.equal((h.findPath('MULTI-ORIGINAL').getAttribute('d').match(/M/g)||[]).length,3);
  for(const line of h.paths()){
    const numbers=line.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);assert.ok(numbers.every(Number.isFinite));
    for(let i=0;i<numbers.length;i++)assert.ok(numbers[i]>=-0.01&&numbers[i]<=(i%2?640:390)+.01,'fit contains every projected coordinate instead of clipping it');
  }
  await h.click('Ganzes Revier anzeigen');assert.equal(h.currentBoundary(),originalActive);assert.equal(h.findPath('FERNES-EIGENES-REVIER'),undefined);
  assert.equal(h.props.territory.boundary.coordinates[0].length,5);assert.equal(h.created.length+h.selected.length,0);assert.equal(h.requests.length,2,'StrictMode replacement only; no per-feature follow-up requests');
});

test('Official ban objects are identified separately and cannot become the active personal territory',async t=>{
  const h=await fixture(t);await h.reply(h.pending());
  const ban=h.findPath('EIDGENÖSSISCHES-BANNGEBIET');assert.match(ban.getAttribute('aria-label'),/^Banngebiet:/);
  await h.act(()=>ban.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  const panel=h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');assert.ok(panel);assert.match(panel.textContent,/Banngebiet · kein Jagdrevier und keine Revierübernahme/);assert.match(panel.textContent,/rawi Kanton Luzern/);
  assert.equal([...panel.querySelectorAll('button')].some(x=>x.textContent==='Dieses Revier öffnen'),false);assert.equal(h.selected.length+h.created.length,0);
});

test('Own-neighbour information waits for explicit guarded selection and never changes the active boundary optimistically',async t=>{
  const h=await fixture(t);await h.reply(h.pending());const originalBoundary=structuredClone(h.props.territory.boundary);
  await inspectOwnNeighbour(h);const before=h.currentBoundary();
  await h.act(()=>h.findPath('EIGENES-NACHBARREVIER').dispatchEvent(new h.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})));
  assert.equal(h.selected.length,0);assert.equal(h.currentBoundary(),before);assert.match(h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]').textContent,/Weiteres eigenes Revier/);
  const oldOpen=nativeProps(h.button('Dieses Revier öffnen')).onClick;
  await h.click('Dieses Revier öffnen');assert.deepEqual(h.selected,['near']);assert.equal(h.currentBoundary(),before);
  h.setPath(ROUTE+'&changed=1');await h.act(()=>oldOpen());assert.deepEqual(h.selected,['near'],'a raw route change blocks a retained selection before another render');
  assert.deepEqual(h.props.territory.boundary,originalBoundary,'Explicit menu inspection may move the camera but never changes the active original geometry');
  assert.equal(h.created.length,0);
});

test('Closing or hiding a boundary panel makes its retained Open action inactive in the same current route',async t=>{
  const h=await fixture(t);await h.reply(h.pending());
  await inspectOwnNeighbour(h);await h.act(()=>nativeProps(h.findPath('EIGENES-NACHBARREVIER')).onClick());const open=nativeProps(h.button('Dieses Revier öffnen')).onClick;
  await h.click('Reviergrenze schliessen');await h.act(()=>open());assert.equal(h.selected.length,0,'a closed selection must not navigate through its old control');
  await inspectOwnNeighbour(h);await h.act(()=>nativeProps(h.findPath('EIGENES-NACHBARREVIER')).onClick());await h.act(()=>open());assert.equal(h.selected.length,0,'an earlier panel cannot adopt a new selection of the same ID');const second=nativeProps(h.button('Dieses Revier öffnen')).onClick;
  await h.click('Kartenwerkzeuge');await h.change('Weitere eigene Reviere',false);await h.act(()=>second());assert.equal(h.selected.length,0,'a hidden own-boundary layer must not navigate through its old control');
  await h.change('Weitere eigene Reviere',true);await h.click('Kartenwerkzeuge schliessen');await inspectOwnNeighbour(h);await h.act(()=>nativeProps(h.findPath('EIGENES-NACHBARREVIER')).onClick());await h.act(()=>second());assert.equal(h.selected.length,0,'a hidden then re-enabled layer does not revive a previous selection session');
});

test('Turning the official layer off aborts its request; a late response cannot restore it and turning it on fetches one fresh catalogue',async t=>{
  const h=await fixture(t),old=h.pending();await h.click('Kartenwerkzeuge');await h.change('Amtliche Grenzobjekte',false);
  assert.equal(old.options.signal.aborted,true);await h.reply(old);assert.equal(h.findPath('MULTI-ORIGINAL'),undefined);assert.ok(h.findPath('EIGENES-NACHBARREVIER'));
  await h.change('Amtliche Grenzobjekte',true);const fresh=h.pending();assert.notStrictEqual(fresh,old);await h.reply(fresh);assert.ok(h.findPath('MULTI-ORIGINAL'));
  await h.change('Weitere eigene Reviere',false);assert.equal(h.findPath('EIGENES-NACHBARREVIER'),undefined);assert.ok(h.currentBoundary());assert.ok(h.findPath('MULTI-ORIGINAL'));assert.equal(h.created.length+h.selected.length,0);
});

test('Hook retry after provider failure recovers without changing region, leaking coordinates or requesting individual objects',async t=>{
  const h=await fixture(t,{hook:true});await h.reply(h.pending(),{message:'Synthetic provider failure'},503);
  assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);const calls=h.requests.length;await h.act(()=>{void h.latest.reload()});
  const job=h.pending();assert.equal(h.requests.length,calls+1);assert.deepEqual([...new URL(job.url,'https://example.invalid').searchParams.keys()],['country','region','mode']);
  await h.reply(job);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.filter(x=>x.status==='ready').length,3);
});

test('Map tools lead with actions and keep technical counts in the closed map legend', async t => {
  const h = await fixture(t);
  await h.reply(h.pending());
  await h.click('Kartenwerkzeuge');
  const panel = h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
  const tools = panel.querySelector('[aria-label="Revierwerkzeuge"]');
  assert.equal(panel.querySelector('select, [role="combobox"]'), null, 'No second territory picker in map layers');
  assert.equal(h.container.querySelector('select[aria-label="Kartenobjekt ansehen"]'), null, 'The closed legend creates no options');
  assert.equal(tools.querySelector('[data-revier-map-area]').nextElementSibling, tools.querySelector('[aria-label="Grenze und Messung"]'));
  assert.equal(panel.querySelector('details, [data-revier-layer-counts]'), null);
  const counts = h.container.querySelector('footer details [data-revier-layer-counts]');
  assert.equal(counts.closest('details').open, false);
  assert.match(counts.textContent, /1 Quelle · .*1 ohne unterstützte Geometrie/);
  assert.doesNotMatch(tools.textContent, /Quellen|ohne unterstützte Geometrie/);
  assert.equal(tools.querySelectorAll('h3').length, 1);
  assert.match(tools.querySelector('[role=status]').textContent, /1 nicht darstellbar.*Teilabdeckung.*nicht bestätigt/);
  assert.ok(tools.querySelector('[aria-label="Grenze und Messung"]').compareDocumentPosition(tools.querySelector('[role=status]')) & 4);
  assert.equal(h.created.length + h.selected.length, 0);
});

test('Canvas shows a source error and retry while keeping only its real own boundaries',async t=>{
  const h=await fixture(t);await h.reply(h.pending(),'{"not":"a complete DTO"}');
  assert.equal(h.findPath('MULTI-ORIGINAL'),undefined);assert.ok(h.currentBoundary());await h.click('Kartenwerkzeuge');assert.match(h.container.textContent,/nicht vollständig geprüft/);
  await h.click('Amtliche Grenzen erneut laden');await h.reply(h.pending());assert.ok(h.findPath('MULTI-ORIGINAL'));assert.match(h.container.textContent,/1 ohne unterstützte Geometrie/);assert.equal(h.created.length+h.selected.length,0);
});

test('Forged account/source or impossible geometry never appears as an official layer',async t=>{
  const h=await fixture(t);const mutations=[x=>{x.accountKey=OTHER},x=>{x.source.license='Invented licence'},x=>{x.entries.find(e=>e.id==='1').boundary.coordinates[0][1]=[[9,48],[9.01,48],[9.01,48.01],[9,48]]}];
  for(let i=0;i<mutations.length;i++){
    const body=mapDTO();mutations[i](body);await h.reply(h.pending(),body);assert.equal(h.findPath('MULTI-ORIGINAL'),undefined);assert.ok(h.currentBoundary());
    await h.click('Kartenwerkzeuge');assert.ok(h.button('Amtliche Grenzen erneut laden'));await h.click('Amtliche Grenzen erneut laden');
    if(i<mutations.length-1)await h.click('Kartenwerkzeuge schliessen');
  }
  await h.reply(h.pending());assert.ok(h.findPath('MULTI-ORIGINAL'));
});

test('401 invalidates the parent immediately before reading an error body and hides all private boundaries',async t=>{
  const h=await fixture(t),job=h.pending();let bodyRead=0;
  await h.respond(job,{ok:false,status:401,headers:new Headers(),body:{cancel:async()=>{},getReader(){bodyRead++;throw Error('Must not parse private failure body')}},text(){bodyRead++;throw Error('Must not read failure body')}});
  assert.equal(bodyRead,0);assert.equal(h.sessions.length,1);assert.match(h.sessions[0],/Anmeldung/);assert.equal(h.container.querySelector('svg'),null);assert.equal(h.created.length+h.selected.length,0);
});

test('Raw URL drift blocks old hook retries and late results before the next render',async t=>{
  const h=await fixture(t,{hook:true}),old=h.pending(),retry=h.latest.reload,calls=h.requests.length;
  h.setPath(ROUTE+'#other');await h.act(()=>retry());assert.equal(h.requests.length,calls);await h.reply(old);assert.equal(h.latest.data,null);assert.doesNotMatch(h.container.textContent,/MULTI-ORIGINAL/);
});

test('Account and source replacement reject old callbacks before passive cleanup and ignore an old successful response',async t=>{
  const h=await fixture(t,{hook:true}),old=h.pending(),retry=h.latest.reload,calls=h.requests.length;
  await h.render({accountKey:OTHER,origin:{scope:'new-account'}},()=>{void retry()});assert.equal(old.options.signal.aborted,true);assert.equal(h.requests.length,calls+1);
  const fresh=h.pending();await h.reply(old);assert.equal(h.latest.data,null);await h.reply(fresh,mapDTO({accountKey:OTHER}));assert.equal(h.latest.data.accountKey,OTHER);
  const oldSource=h.latest.reload;await h.render({territory:territory({country:'CH',region:'ZH'}),origin:{scope:'new-source'}},()=>{void oldSource()});
  const zh=h.pending();assert.equal(new URL(zh.url,'https://example.invalid').searchParams.get('region'),'ZH');await h.reply(zh,mapDTO({country:'CH',region:'ZH',accountKey:OTHER}));assert.equal(h.latest.data.source.region,'ZH');
});

test('Late 401, 403 and 409 replies from replaced account requests cannot invalidate a current signed-in owner',async t=>{
  const h=await fixture(t,{hook:true});let account=ACCOUNT;
  for(const status of [401,403,409]){
    const old=h.pending();account=account===ACCOUNT?OTHER:ACCOUNT;await h.render({accountKey:account,origin:{scope:'owner-'+status}});const current=h.pending();
    await h.reply(old,{message:'Old owner only'},status);assert.equal(h.sessions.length,0);assert.equal(h.latest.data,null);
    await h.reply(current,mapDTO({accountKey:account}));assert.equal(h.latest.data.accountKey,account);assert.equal(h.latest.phase,'ready');
    if(status!==409)await h.act(()=>{void h.latest.reload()});
  }
});

test('Late text parsing cannot publish the previous account after the current request has changed',async t=>{
  const h=await fixture(t,{hook:true}),old=h.pending(),text=deferred();
  await h.respond(old,{ok:true,status:200,headers:new Headers({'content-type':'application/json'}),body:null,text:()=>text.promise});
  await h.render({accountKey:OTHER,origin:{scope:'replaced-while-parsing'}});assert.equal(old.options.signal.aborted,true);
  await h.act(()=>text.resolve(JSON.stringify(mapDTO())));assert.equal(h.latest.data,null);
  await h.reply(h.pending(),mapDTO({accountKey:OTHER}));assert.equal(h.latest.data.accountKey,OTHER);
});

test('Logout and real unmount stop retained retries and late fetches without adopting or retaining source data',async t=>{
  const h=await fixture(t,{hook:true}),old=h.pending(),retry=h.latest.reload;
  await h.logout();assert.equal(old.options.signal.aborted,true);const calls=h.requests.length;await h.act(()=>retry());assert.equal(h.requests.length,calls);await h.reply(old);assert.equal(h.latest.data,null);
  await h.render({accountKey:OTHER,origin:{scope:'new-login'}});const next=h.pending(),currentRetry=h.latest.reload;await h.unmount();assert.equal(next.options.signal.aborted,true);
  await h.act(()=>{void currentRetry();next.settled=true;next.resolve(new Response(JSON.stringify(mapDTO({accountKey:OTHER})),{headers:{'content-type':'application/json'}}))});assert.equal(h.requests.length,calls+1);assert.equal(h.sessions.length,0);
});

test('Known absent catalogue returns unavailable without a guessed API or provider call',async t=>{
  const h=await fixture(t,{hook:true,territory:territory({country:'AT',region:'OOE'})});assert.equal(h.requests.length,0);assert.equal(h.latest.phase,'unavailable');assert.equal(h.latest.data,null);
});

test('Declared oversize is refused before body parsing and the unused download is cancelled',async t=>{
  const h=await fixture(t,{hook:true}),job=h.pending();let cancelled=false,read=0;
  const body=new ReadableStream({cancel(){cancelled=true}});
  const response=new Response(body,{headers:{'content-type':'application/json','content-length':String(3*1024*1024+1)}});
  const original=response.body.getReader.bind(response.body);Object.defineProperty(response.body,'getReader',{value(){read++;return original()}});
  await h.respond(job,response);assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);assert.equal(read,0);assert.ok(cancelled||job.options.signal.aborted,'rejected response must not keep downloading');
});

test('Actual streamed overflow cancels immediately and never parses or shows a partial geometry',async t=>{
  const h=await fixture(t,{hook:true}),job=h.pending();let cancelled=false;
  const body=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(3*1024*1024+1))},cancel(){cancelled=true}});
  await h.respond(job,new Response(body,{headers:{'content-type':'application/json'}}));assert.equal(h.latest.phase,'error');assert.equal(h.latest.data,null);assert.equal(cancelled,true);assert.doesNotMatch(h.container.textContent,/MULTI-ORIGINAL/);
});

test('Native HTTP gzip decompression delivers a complete valid catalogue above three MiB through the actual hook',async t=>{
  const body=mapDTO({large:true}),text=JSON.stringify(body);assert.ok(Buffer.byteLength(text)>3*1024*1024);assert.ok(Buffer.byteLength(text)<8*1024*1024);
  const http=await gzipHTTP(text);assert.ok(http.wireBytes<3*1024*1024);const h=await fixture(t,{hook:true});
  try{
    const response=await http.response();assert.equal(response.headers.get('content-encoding'),'gzip');await h.respond(h.pending(),response);
    await h.waitFor(()=>h.latest.phase!=='loading','native gzip stream settles through the hook');
    assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,126);assert.deepEqual(h.latest.data.entries[125].boundary,body.entries[125].boundary);assert.equal(h.latest.data.completeness.complete,true);assert.equal(h.sessions.length,0);
  }finally{await http.close()}
});

test('Gzip wire below three MiB cannot inflate beyond eight MiB of decoded JSON in the hook',async t=>{
  const text=JSON.stringify({...mapDTO(),syntheticPadding:'x'.repeat(8*1024*1024)}),http=await gzipHTTP(text);assert.ok(http.wireBytes<3*1024*1024);const h=await fixture(t,{hook:true});
  try{await h.respond(h.pending(),await http.response());await h.waitFor(()=>h.latest.phase!=='loading','decoded inflation reaches the real bound');assert.equal(h.latest.phase,'error');assert.match(h.latest.error,/Darstellungsgrenze/);assert.equal(h.latest.data,null);assert.doesNotMatch(h.container.textContent,/MULTI-ORIGINAL/);}finally{await http.close()}
});

test('A real timeout rejects an abort-ignoring fetch; late completion cannot replace a fresh retry',async t=>{
  const native=global.setTimeout;global.setTimeout=(callback,ms,...args)=>native(callback,ms===22000?10:ms,...args);t.after(()=>{global.setTimeout=native});
  const h=await fixture(t,{hook:true});await h.act(()=>new Promise(done=>native(done,35)));global.setTimeout=native;
  assert.equal(h.latest.phase,'error');assert.match(h.latest.error,/dauert zu lange/);assert.ok(h.requests.every(job=>job.options.signal.aborted));
  const old=h.requests.at(-1);await h.act(()=>{void h.latest.reload()});const fresh=h.pending();await h.reply(old);assert.equal(h.latest.data,null);
  await h.reply(fresh);assert.equal(h.latest.phase,'ready');assert.equal(h.latest.data.entries.length,4);
});

// Region preview in real ReactDOM/StrictMode. Existing isolated Google/HTTP/
// browser doubles only; no provider, account, tile, GPS, DB or message access.
const {openLegend}=require('./helpers/revier-legend.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs'),React=local('react');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',STAMP='2026-12-06T08:00:00.000Z';
const defaultZhRecords=[['1','Synthetic target',1],['2','Synthetic second',1]];
const dataLoader=createLoader({'./revier-zurich-catalogue.json':defaultZhRecords}),sources=dataLoader('lib/revier-boundary-sources.js');
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))],wrap=fn=>({__esModule:true,default:fn});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const polygon=(x=8)=>({type:'Polygon',coordinates:[[[x,47],[x+.01,47],[x+.01,47.01],[x,47.01],[x,47]]]});
const own=(extra={})=>({id:'original',name:'Private original',country:'CH',region:'SG',boundary:polygon(8.5),facilities:[{id:'seat',name:'Private seat',type:'hochsitz',position:[8.501,47.001],note:'Private original note'}],observations:[],...extra});
const settings=(extra={})=>({version:1,activeId:'original',territories:[own()],channels:{email:false,push:false},...extra});
function catalogue({country='CH',region='ZH',accountKey=A,rows}={}){
 const source=sources.getRevierBoundarySource(country,region);assert.ok(source);
 const entries=(rows||[{id:'1',name:'Synthetic target',kind:'territory',status:'ready'},{id:'2',name:'Synthetic second',kind:'territory',status:'ready'}]).map((row,i)=>({...row,message:'Synthetic dated boundary.',boundary:row.status==='ready'?polygon(8+i*.03):null,boundarySource:row.status==='ready'?{sourceId:source.id,featureId:row.id,datasetDate:source.datasetDate,fetchedAt:STAMP,changed:false}:null}));
 return{available:true,mode:'map',accountKey,source,fetchedAt:STAMP,completeness:{numberMatched:entries.length,numberReturned:entries.length,featureCount:entries.length,complete:true,territories:entries.filter(x=>x.kind==='territory').length,protectedAreas:entries.filter(x=>x.kind!=='territory').length,...(region==='ZH'?{referenceAreas:0}:{}),ready:entries.filter(x=>x.status==='ready').length,unsupported:entries.filter(x=>x.status==='unsupported').length},entries,message:'Synthetic test source, no current legal-border confirmation.'};
}
const keyFor=(body,id='1')=>`official:${body.source.id}:${id}`;
const exact=(container,label)=>{const found=[...container.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(found.length,1,label);return found[0]};
const selection=h=>h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');
const top=h=>h.container.querySelector('select[aria-label="Revier auswählen"]');
const weatherCalls=h=>h.calls.filter(x=>x.url==='/api/revier/weather');
const puts=h=>h.calls.filter(x=>x.options.method==='PUT');
async function fixture(t,{main=false,initial={},value=settings(),body=catalogue(),automatic=false,google=true,query=null,granted=false}={}){
 const initialQuery=query??{revier:'original',q:'retain',filter:'context'},route=query=>'/mein-revier'+(Object.keys(query).length?'?'+new URLSearchParams(query):'');
 const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid'+route(initialQuery),pretendToBeVisual:true});
 const descriptors=new Map(),calls=[],googleViews=[],canvases=[],choices=[],ownChoices=[],invalid=[],navigations=[],errors=[],storageWrites=[],gps=[],timers=new Set();let account=A,disposed=false,before,guard=true,testNow=null;
 const originalNow=Date.now;Date.now=()=>testNow===null?originalNow():testNow;
 const assign=(name,v)=>{descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:v})};
 for(const name of ['window','document','navigator','HTMLElement','SVGElement','MutationObserver'])assign(name,dom.window[name]);assign('IS_REACT_ACT_ENVIRONMENT',true);
 const consentPattern=/^jagdlatein:revier-weather-auto:v1:[a-f0-9-]{36}$/;
 Object.defineProperty(dom.window,'localStorage',{configurable:true,value:{getItem(key){assert.match(key,consentPattern);return automatic?'1':'0'},setItem(){storageWrites.push(true);throw Error('No preference write expected')}}});
 Object.defineProperty(dom.window,'sessionStorage',{configurable:true,get(){throw Error('No session persistence')}});
 Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error,options){gps.push({success,error,options});if(!granted)throw Error('No GPS')},watchPosition(){throw Error('No watchPosition')}}});
 if(granted)Object.defineProperty(dom.window.navigator,'permissions',{configurable:true,value:{query:async value=>{assert.deepEqual(value,{name:'geolocation'});return{state:'granted'}}}});
 dom.window.scrollTo=()=>{};dom.window.HTMLElement.prototype.scrollIntoView=function(){};
 dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return{left:0,top:0,width:390,height:this.tagName==='FOOTER'?44:640,right:390,bottom:this.tagName==='FOOTER'?44:640}};
 assign('ResizeObserver',class{observe(){}disconnect(){}});
 const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args)};
 const originalTimeout=global.setTimeout,originalClear=global.clearTimeout;
 assign('setTimeout',(fn,ms,...args)=>{if(![18000,20000,22000].includes(ms))return originalTimeout(fn,ms,...args);const task={fn,ms,args};timers.add(task);return task});assign('clearTimeout',task=>{if(!timers.delete(task))originalClear(task)});
 assign('fetch',(url,options={})=>{
  const address=new URL(url,dom.window.location.href);assert.equal(address.origin,'https://example.invalid','No external HTTP');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
  const call={url,options,...deferred()};calls.push(call);
  if(address.pathname==='/api/revier/boundaries'){
   assert.deepEqual([...address.searchParams.keys()].sort(),['country','mode','region']);assert.equal(address.searchParams.get('mode'),'map');
   const matches=address.searchParams.get('country')===body.source.country&&address.searchParams.get('region')===body.source.region;
   return Promise.resolve(Response.json(matches?{...body,accountKey:account}:{message:'Synthetic catalogue not loaded'},{status:matches?200:503}));
  }
  if(address.pathname==='/api/revier/updates')return Promise.resolve(Response.json({accountKey:account,sources:[],checkedAt:STAMP}));
  assert.ok(address.pathname==='/api/account/revier'||address.pathname==='/api/revier/weather','Only own isolated endpoints');return call.promise;
 });
 const router={isReady:true,pathname:'/mein-revier',query:initialQuery,asPath:route(initialQuery),push(href,_as,options){const job={href,options,...deferred()};navigations.push(job);return job.promise}};
 const Empty=()=>null,Layout=({children,title})=>React.createElement('main',null,React.createElement('h1',{'data-learning-page-start':'',tabIndex:-1},title),children);
 const Link=({href,children,shallow,scroll,prefetch,...rest})=>React.createElement('a',{...rest,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query||{})},children);
 const config=dataLoader('lib/revier-google-maps.js');
 const overrides={'./revier-zurich-catalogue.json':defaultZhRecords,'next/router':{useRouter:()=>router},'next/link':wrap(Link),'./LearningToolLayout':wrap(Layout),'./AppIcon':wrap(Empty),'./RevierBoundaryPicker':wrap(Empty),'./RevierPlanning':wrap(Empty),'./RevierWeather':wrap(Empty),'./RevierTeam':wrap(Empty),'./PageMenu':wrap(({children})=>React.createElement('nav',null,children)),
  '../lib/revier-google-maps':{...config,getRevierGoogleMapsConfig:()=>google?({apiKey:'AIzaSyntheticMapChoiceKeyNotUsedForNetwork1234'}):null},
  './RevierGoogleMap':wrap(p=>{googleViews.push(p);return React.createElement('div',{'data-google-double':''})})};
 if(main){const Canvas=createLoader(overrides)('components/RevierMapCanvas.js').default;overrides['./RevierMapCanvas']=wrap(p=>{canvases.push(p);return React.createElement(Canvas,p)})}const loader=createLoader(overrides);
 const Component=loader(main?'components/MeinRevier.js':'components/RevierMapCanvas.js').default;
 let props={territory:own(),territories:[own(),own({id:'saved-two',name:'Other saved territory',boundary:polygon(8.1)})],accountKey:A,scopeKey:{},routePath:router.asPath,autoOpenConfiguredMap:true,showAllAvailableBoundaries:true,isCurrent:()=>guard,
  onChooseTerritory:data=>{choices.push(data);return true},onSelectTerritory:id=>{ownChoices.push(id);return true},onSessionInvalid:message=>invalid.push(message),...initial};
 const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
 function Wrapper(){React.useLayoutEffect(()=>{const callback=before;before=null;callback?.()});return React.createElement(Component,main?{}:props)}
 const act=async fn=>React.act(async()=>{await fn?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done))});
 const render=async(next={},early)=>{props={...props,...next};before=early;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))};
 const click=label=>act(()=>exact(container,label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 const unmount=async()=>{if(!disposed){await act(()=>root.unmount());disposed=true}};
 t.after(async()=>{try{await unmount();await act(()=>calls.forEach(c=>c.resolve(Response.json({}))));assert.equal(storageWrites.length,0);if(!granted)assert.equal(gps.length,0);assert.equal(errors.filter(s=>/not wrapped in act|unmounted component|Cannot update a component/i.test(s)).length,0)}finally{Date.now=originalNow;console.error=oldError;dom.window.close();for(const[name,d]of descriptors)d?Object.defineProperty(globalThis,name,d):delete globalThis[name]}});
 await render();
 const h={dom,container,calls,googleViews,canvases,choices,ownChoices,invalid,navigations,gps,setNow(value){testNow=value},act,render,click,unmount,router,body,core:loader('lib/revier-core.js'),get props(){return props},get google(){return googleViews.at(-1)},setGuard(v){guard=v},path(raw){dom.window.history.replaceState({},'',raw)},async respond(call,data,status=200){assert.ok(call);await act(()=>call.resolve(Response.json(data,{status})))},async route(query,early){router.query=query;router.asPath=route(query);dom.window.history.replaceState({},'',router.asPath);await render({},early)},async tap(key=keyFor(body)){const select=await openLegend(h);assert.ok(select,'Explicit inspection in the legend is available');await act(()=>propsOf(select).onChange({target:{value:key}}))}};
 if(main){const call=calls.filter(x=>x.url==='/api/account/revier'&&!x.options.method).at(-1);await h.respond(call,{settings:value,accountKey:A,revision:3,deliveryReady:false,delivery:{message:'No delivery in tests'}})}
 if(google)assert.ok(h.google);return h;
}
async function commit(h,job){assert.ok(job);await h.act(()=>job.resolve(true));await h.route(job.href.query)}
function forecast(call,temperature=7){const point=JSON.parse(call.options.body),now=Date.now();return{point,modelUpdatedAt:new Date(now-60000).toISOString(),fetchedAt:new Date(now).toISOString(),checkedAt:new Date(now).toISOString(),nextFetchAt:new Date(now+1800000).toISOString(),deprecated:false,entries:[{time:new Date(Math.ceil((now+1000)/3600000)*3600000).toISOString(),temperature,windSpeed:5,windDirection:90}]}}

const previewTerritory=body=>({id:':region:'+body.source.id,name:body.source.region,country:body.source.country,region:body.source.region,boundary:null,facilities:[],observations:[]});
const external=(origin,data,phase=data?'ready':'loading')=>({origin,data,datasets:data?[data]:[],phase,error:'',reload:()=>true});
async function preview(t,{body=catalogue(),origin={},phase='ready',data=body,...extra}={}){
 return fixture(t,{body,...extra,initial:{territory:previewTerritory(body),territories:[],boundaryCatalogueOrigin:origin,boundaryCatalogue:external(origin,data,phase),selectionPreview:true,autoLocateGranted:true,...extra.initial}});
}
const boundaryCalls=h=>h.calls.filter(c=>c.url.startsWith('/api/revier/boundaries?'));

test('Region preview draws every supported boundary from the exact validated catalogue with no second request, weather or GPS',async t=>{
 const h=await preview(t),view=h.google.view,math=dataLoader('lib/revier-map-view.js');
 assert.equal(boundaryCalls(h).length,0);assert.equal(weatherCalls(h).length,0);assert.equal(h.gps.length,0);
 assert.equal(h.google.boundaries.length,2);assert.equal(h.google.markers.length,0);
 for(const e of h.body.entries){assert.deepEqual(h.google.boundaries.find(v=>v.key===keyFor(h.body,e.id)).geometry,e.boundary);assert(math.revierMapBoundsVisible(h.core.getRevierBounds(e.boundary),view,{width:390,height:640}));}
 assert.equal(h.container.querySelector('[aria-label="Wind & Wetter"]'),null);assert.equal(h.container.querySelector('[aria-label="Mein Standort anzeigen"]'),null);assert.equal(h.container.querySelector('[aria-label="Neuen Eintrag auf der Karte anlegen"]'),null);
 await h.click('Kartenwerkzeuge');assert.equal(h.container.querySelector('[aria-label="Reviergrenze verwalten"]'),null);assert.equal(h.container.querySelector('[aria-label="Eigene Grenze zeichnen"]'),null);
 assert.equal(puts(h).length,0);
});

test('One direct regional map tap passes the current complete catalogue once, without an extra adoption window or saving',async t=>{
 const h=await preview(t);const tap=h.google.onBoundary;await h.act(()=>{tap(keyFor(h.body));tap(keyFor(h.body));});
 assert.equal(h.choices.length,1);assert.equal(selection(h),null);assert.equal(puts(h).length,0);
 const chosen=h.choices[0];assert.equal(chosen.country,'CH');assert.equal(chosen.region,'ZH');assert.equal(chosen.entry.id,'1');assert.equal(chosen.dataset.accountKey,A);assert.ok(chosen.dataset.entries.includes(chosen.entry));assert.deepEqual(chosen.entry.boundary,h.body.entries[0].boundary);assert.deepEqual(chosen.entry.boundarySource,h.body.entries[0].boundarySource);assert.ok(Object.isFrozen(chosen.entry));
});

for(const bad of ['account','region','owner'])test(`An external catalogue with a mismatching ${bad} is rejected without falling back to own HTTP`,async t=>{
 const body=catalogue(),origin={},incoming=structuredClone(body);if(bad==='account')incoming.accountKey=B;if(bad==='region')incoming.source=sources.getRevierBoundarySource('CH','LU');
 const h=await preview(t,{body,origin,data:incoming,initial:bad==='owner'?{boundaryCatalogue:external({},incoming)}:{}});
 assert.equal(h.google.boundaries.length,0);assert.equal(boundaryCalls(h).length,0);assert.equal(h.choices.length,0);
 await h.click('Kartenwerkzeuge');assert.match(h.container.textContent,/nicht vollständig geprüft/);
});

test('A late first catalogue fits the chosen region automatically and a manual camera is retained through catalogue reload',async t=>{
 const body=catalogue(),origin={},h=await preview(t,{body,origin,phase:'loading',data:null}),before=structuredClone(h.google.view);
 await h.render({boundaryCatalogue:external(origin,body)});assert.notDeepEqual(h.google.view,before);assert.equal(h.google.boundaries.length,2);
 const manual={center:[8.7,47.5],zoom:12};await h.act(()=>h.google.onViewChange(manual));const camera=structuredClone(h.google.view);assert.equal(camera.zoom,manual.zoom);assert(camera.center.every((v,i)=>Math.abs(v-manual.center[i])<1e-8));
 await h.render({boundaryCatalogue:external(origin,structuredClone(body))});assert.deepEqual(h.google.view,camera);assert.equal(boundaryCalls(h).length,0);
 await h.click('Region anzeigen');assert.notDeepEqual(h.google.view,manual);assert.equal(h.google.boundaries.length,2);
});

test('A manual camera selected before the first catalogue is not replaced by late boundary data',async t=>{
 const body=catalogue(),origin={},h=await preview(t,{body,origin,phase:'loading',data:null});const manual={center:[7,46],zoom:11};
 await h.act(()=>h.google.onViewChange(manual));const camera=structuredClone(h.google.view);assert.equal(camera.zoom,manual.zoom);assert(camera.center.every((v,i)=>Math.abs(v-manual.center[i])<1e-8));await h.render({boundaryCatalogue:external(origin,body)});assert.deepEqual(h.google.view,camera);assert.equal(h.choices.length,0);
 await h.click('Region anzeigen');assert.notDeepEqual(h.google.view,manual);assert.equal(h.google.boundaries.length,2);
});

test('Changing the chosen region frames only the new regional catalogue and retires old map taps and camera callbacks',async t=>{
 const h=await preview(t),tap=h.google.onBoundary,move=h.google.onViewChange,body=catalogue({country:'DE',region:'NI'}),origin={};
 await h.render({territory:previewTerritory(body),boundaryCatalogueOrigin:origin,boundaryCatalogue:external(origin,body)});
 const currentView=structuredClone(h.google.view);await h.act(()=>{tap(keyFor(h.body));move({center:[6,45],zoom:15});});assert.equal(h.choices.length,0);assert.deepEqual(h.google.view,currentView);
 assert(h.google.boundaries.every(v=>v.key.includes(body.source.id)));await h.act(()=>h.google.onBoundary(keyFor(body)));assert.equal(h.choices.length,1);assert.equal(h.choices[0].country,'DE');assert.equal(h.choices[0].region,'NI');assert.equal(boundaryCalls(h).length,0);
});

test('Protected areas stay visible and unsupported original objects stay absent without territory adoption',async t=>{
 const body=catalogue({region:'LU',rows:[{id:'11',name:'Synthetic protected area',kind:'federal-ban',status:'ready'},{id:'12',name:'Synthetic unsupported original',kind:'territory',status:'unsupported'}]}),h=await preview(t,{body});
 assert.equal(h.google.boundaries.length,1);assert.equal(h.google.boundaries[0].role,'protected');await h.act(()=>h.google.onBoundary(keyFor(body,'11')));assert.equal(h.choices.length,0);assert.match(selection(h).textContent,/kein Jagdrevier|keine Revierübernahme/);assert.equal([...selection(h).querySelectorAll('button')].some(n=>n.textContent==='Dieses Revier öffnen'),false);
});

for(const reason of ['raw-url','disabled','account','logout','unmount'])test(`An old regional map tap is inert after ${reason}`,async t=>{
 const h=await preview(t),tap=h.google.onBoundary;
 if(reason==='raw-url')h.path(h.router.asPath+'#changed');else if(reason==='disabled')await h.render({disabled:true});else if(reason==='account')await h.render({accountKey:B});else if(reason==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();
 await h.act(()=>tap(keyFor(h.body)));assert.equal(h.choices.length,0);assert.equal(puts(h).length,0);assert.equal(weatherCalls(h).length,0);
});

test('The embedded preview reserves only its measured container height',async t=>{
 const h=await preview(t);h.container.getBoundingClientRect=()=>({left:0,top:110,width:390,height:410,right:390,bottom:520});
 await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('resize')));
 assert.equal(h.container.querySelector('[data-revier-map]').style.getPropertyValue('--revier-map-height'),'410px');
});

test('Ordinary own-territory maps retain their weather, location, adding and boundary-management controls',async t=>{
 const h=await fixture(t);assert(boundaryCalls(h).length>0);assert.ok(exact(h.container,'Wind & Wetter'));assert.ok(exact(h.container,'Mein Standort anzeigen'));assert.ok(exact(h.container,'Neuen Eintrag auf der Karte anlegen'));await h.click('Kartenwerkzeuge');assert.ok(exact(h.container,'Reviergrenze verwalten'));assert.equal(h.container.querySelector('[data-revier-map]').getAttribute('data-map-selection-preview'),'false');
});

test('A private territory ID cannot display a public catalogue even with a matching region and account',async t=>{
 const body=catalogue(),h=await preview(t,{body,initial:{territory:own({country:'CH',region:'ZH'}),territories:[own({id:'private-two'})]}});
 assert.equal(h.google.boundaries.length,0);assert.equal(h.google.markers.length,0);
 assert.equal(weatherCalls(h).length,0);assert.equal(boundaryCalls(h).length,0);
});

test('A preview never exposes a supplied own boundary, markers or edit controls to the map renderer',async t=>{
 const body=catalogue(),h=await preview(t,{body,initial:{territory:own({id:previewTerritory(body).id,country:'CH',region:'ZH'}),territories:[own({id:'private-two'})],onCreateAt(){throw Error('No preview editing')},onSketchBoundary(){throw Error('No preview drawing')}}});
 assert.equal(h.google.markers.length,0);assert(h.google.boundaries.every(item=>item.role==='official'));assert.equal(h.google.boundaries.length,2);await h.click('Kartenwerkzeuge');assert.equal(h.container.querySelector('[aria-label="Eigene Grenze zeichnen"]'),null);assert.equal(h.container.querySelector('[aria-label="Reviergrenze verwalten"]'),null);assert.equal(weatherCalls(h).length,0);assert.equal(boundaryCalls(h).length,0);
});

test('A blocked external catalogue clears regional geometry even when a caller retains old data',async t=>{
 const body=catalogue(),origin={},h=await preview(t,{body,origin});await h.render({boundaryCatalogue:external(origin,body,'blocked')});assert.equal(h.container.querySelector('[data-google-double]'),null);assert.match(h.container.textContent,/Anmeldung hat sich geändert/);assert.equal(h.choices.length,0);
});

function stGallenCatalogue(){
 const records=dataLoader('lib/revier-stgallen-catalogue.js').ST_GALLEN_ORIGINAL_CATALOGUE;
 // Original public identifiers/names/categories; polygons remain deliberately
 // synthetic isolated doubles, never a statement about their real location.
 const rows=['56','117','214'].map(id=>{const record=records.find(value=>value.id===id);assert.ok(record);return{id:record.id,name:record.name,category:record.category,kind:record.kind,status:'ready'};});
 return catalogue({region:'SG',rows});
}

test('St.Gallen preview retains exact Valens/archive identity, all supported region objects and protected-area separation',async t=>{
 const body=stGallenCatalogue(),h=await preview(t,{body}),math=dataLoader('lib/revier-map-view.js');
 assert.equal(h.google.boundaries.length,3);assert.equal(h.google.boundaries.filter(item=>item.role==='protected').length,1);
 for(const entry of body.entries)assert(math.revierMapBoundsVisible(h.core.getRevierBounds(entry.boundary),h.google.view,{width:390,height:640}));
 await h.act(()=>h.google.onBoundary(keyFor(body,'56')));assert.equal(h.choices.length,1);assert.equal(h.choices[0].entry.name,'Valens');assert.equal(h.choices[0].entry.category,'Jagdgebiet');assert.equal(h.choices[0].entry.boundarySource.datasetDate,'2024-08-19');assert.equal(h.choices[0].dataset.source.id,'ch-sg-jagdreviere-20240819');assert.equal(boundaryCalls(h).length,0);assert.equal(weatherCalls(h).length,0);
});

for(const field of ['name','category'])test(`St.Gallen ${field} forgery rejects the entire external dataset without relaxing its original catalogue check`,async t=>{
 const body=stGallenCatalogue(),incoming=structuredClone(body);incoming.entries.find(entry=>entry.id==='56')[field]='Invented value';const h=await preview(t,{body,data:incoming});assert.equal(h.google.boundaries.length,0);assert.equal(boundaryCalls(h).length,0);assert.equal(h.choices.length,0);
});

test('A region without a released source has no invented geometry or automatic source request',async t=>{
 const h=await preview(t,{data:null,phase:'unavailable',initial:{territory:{id:':region:CH:UR',name:'Uri',country:'CH',region:'UR',boundary:null,facilities:[],observations:[]}}});
 assert.equal(h.google.boundaries.length,0);assert.equal(boundaryCalls(h).length,0);assert.equal(weatherCalls(h).length,0);await h.click('Kartenwerkzeuge');const layers=h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
 assert.equal(layers.querySelector('select'),null);
 assert.match(layers.querySelector('[role="status"]').textContent,/^Für diese Region fehlen amtliche Grenzdaten\. Teilabdeckung/); assert.equal(h.choices.length,0);
});

test('A preview with no supplied catalogue remains empty rather than starting its own all-region requests',async t=>{
 const h=await fixture(t,{initial:{selectionPreview:true,boundaryCatalogue:null,boundaryCatalogueOrigin:null,territory:previewTerritory(catalogue()),territories:[],autoLocateGranted:true}});
 assert.equal(boundaryCalls(h).length,0);assert.equal(weatherCalls(h).length,0);assert.equal(h.gps.length,0);assert.equal(h.google.boundaries.length,0);
});

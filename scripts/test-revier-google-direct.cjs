// Real Main/Canvas/Google adapter + effects and synthetic SDK only. JSDOM does
// not load resources; account/catalogue responses are isolated own-API doubles.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',KEY='AIza'+'D'.repeat(35),ROUTE='/mein-revier?ansicht=karte';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const wrap=component=>({__esModule:true,default:component});
const territory=(extra={})=>({id:'synthetic',name:'Privates synthetisches Revier',country:'CH',region:'SG',boundary:{type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]},facilities:[],observations:[],...extra});
function sdkDouble(document){
  const maps=[],layers=[],listeners=[];
  class Events{constructor(){this.listeners=[]}addListener(name,handler){const item={name,handler,removed:false,remove(){this.removed=true}};this.listeners.push(item);listeners.push(item);return item}}
  class MapDouble extends Events{constructor(host,options){super();this.options={...options};this.center=options.center;this.zoom=options.zoom;maps.push(this);const node=document.createElement('span');node.dataset.syntheticGoogle='';host.append(node)}getCenter(){return{lng:()=>this.center.lng,lat:()=>this.center.lat}}getZoom(){return this.zoom}setCenter(value){this.center=value}setZoom(value){this.zoom=value}setOptions(value){Object.assign(this.options,value)}}
  class DataDouble extends Events{constructor({map}){super();this.map=map;this.features=new Map();layers.push(this)}forEach(fn){for(const item of [...this.features.values()])fn(item)}remove(item){this.features.delete(item.getId())}setMap(value){this.map=value}setStyle(fn){this.style=fn}addGeoJson(value){for(const raw of value.features){const item=structuredClone(raw);this.features.set(item.id,{getId:()=>item.id,getProperty:key=>item.properties[key],data:item})}}getFeatureById(id){return this.features.get(id)}}
  return{namespace:{Map:MapDouble,Data:DataDouble,SymbolPath:{CIRCLE:'CIRCLE'}},maps,layers,listeners};
}
async function fixture(t,{main=false,configuration={enabled:'true',apiKey:KEY},initial={},ready=true,beforeEffects}={}){
  const dom=new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>',{url:`https://example.invalid${ROUTE}`,pretendToBeVisual:true});
  const descriptors=new Map(),external=[],requests=[],storage=[],location=[],created=[],errors=[],timers=new Set(),sdk=sdkDouble(dom.window.document);
  let disposed=false,probe=beforeEffects;
  const router={isReady:ready,pathname:'/mein-revier',asPath:ROUTE,query:{ansicht:'karte'},push(){throw Error('No automatic navigation')}};
  dom.window.scrollTo=()=>{};
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{left:0,top:0,width:390,height:640,right:390,bottom:640}:{left:0,top:0,width:0,height:0,right:0,bottom:0}};
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{get(){storage.push(name);throw Error('No persistent map choice')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(){location.push(true);throw Error('No automatic GPS')},watchPosition(){location.push(true);throw Error('No tracking')}}});
  dom.window.setTimeout=(callback,delay)=>{const job={callback,delay};timers.add(job);return job};dom.window.clearTimeout=job=>timers.delete(job);
  const fetcher=(url,options={})=>{
    if(url==='/api/account/revier'){assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.ok(!options.method||options.method==='GET');const job={url,options,...deferred()};requests.push(job);options.signal?.addEventListener('abort',()=>job.reject(Object.assign(Error('Synthetic abort'),{name:'AbortError'})),{once:true});return job.promise}
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){requests.push({url,options});const query=new URL(url,'https://example.invalid').searchParams;assert.deepEqual([...query.keys()],['country','region','mode']);return Promise.resolve(Response.json({message:'Synthetic unavailable catalogue'},{status:503}))}
    if(typeof url==='string'&&url.startsWith('/api/revier/updates?')){requests.push({url,options});return Promise.resolve(Response.json({accountKey:ACCOUNT,sources:[],checkedAt:new Date().toISOString()}))}
    external.push([url,options]);throw Error('No provider or billable request is permitted');
  };
  class ResizeDouble{observe(){}disconnect(){}}
  const nativeTimeout=global.setTimeout,nativeClear=global.clearTimeout,localTimers=new Set();
  const timeout=(callback,delay,...args)=>{if(![18000,20000].includes(delay))return nativeTimeout(callback,delay,...args);const job={callback,delay};localTimers.add(job);return job};
  const clear=job=>{if(!localTimers.delete(job))nativeClear(job)};
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,MutationObserver:dom.window.MutationObserver,ResizeObserver:ResizeDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:fetcher,setTimeout:timeout,clearTimeout:clear})){descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value})}
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  const google=createLoader()('lib/revier-google-maps.js'),Child=()=>null;
  const loader=createLoader({'../lib/revier-google-maps':{...google,getRevierGoogleMapsConfig:()=>google.getRevierGoogleMapsConfig(configuration)},'next/router':{useRouter:()=>router},'next/link':wrap(({href,children})=>React.createElement('a',{href:typeof href==='string'?href:href.pathname},children)),'./LearningToolLayout':wrap(({children})=>React.createElement('main',null,children)),'./RevierTeam':wrap(Child),'./RevierPlanning':wrap(Child),'./RevierBoundaryPicker':wrap(Child)});
  const Component=loader(main?'components/MeinRevier.js':'components/RevierMapCanvas.js').default;
  let values={territory:territory(),accountKey:ACCOUNT,scopeKey:'direct',routePath:ROUTE,autoOpenConfiguredMap:true,isCurrent:()=>true,onCreateAt:point=>{created.push(point);return true},...initial};
  const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
  function Wrapper(){React.useLayoutEffect(()=>{const action=probe;probe=null;action?.(dom.window)});return React.createElement(Component,main?{}:values)}
  async function act(fn){await React.act(async()=>{fn?.();await tick()})}
  async function render(next={},early){values={...values,...next};probe=early;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))}
  const scripts=()=>[...dom.window.document.querySelectorAll('script[data-jagdlatein-google-maps]')],images=()=>[...container.querySelectorAll('svg image')];
  const button=label=>{const items=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(items.length,1,label);return items[0]};
  const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true})));
  async function finish(script=scripts().at(-1)){assert.ok(script);const callback=dom.window[new URL(script.src).searchParams.get('callback')];assert.equal(typeof callback,'function');dom.window.google={maps:sdk.namespace};await act(callback)}
  async function unmount(){if(!disposed){await act(()=>root.unmount());disposed=true}}
  async function account(status=200){const job=requests.filter(item=>item.url==='/api/account/revier'&&!item.options.signal.aborted).at(-1);assert.ok(job);await act(()=>job.resolve(Response.json(status===200?{accountKey:ACCOUNT,revision:3,settings:{version:1,territories:[territory()],activeId:'synthetic',channels:{email:false,push:false}},deliveryReady:false,delivery:{message:'Synthetic delivery disabled'}}:{message:'Anmeldung erforderlich'},{status})))}
  t.after(async()=>{try{await unmount();assert.equal(external.length,0);assert.equal(storage.length,0);assert.equal(location.length,0);assert.equal(created.length,0);assert.ok(sdk.listeners.every(item=>item.removed));assert.equal(requests.filter(item=>item.options?.method&&item.options.method!=='GET').length,0);assert.equal(errors.filter(value=>/unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length,0)}finally{console.error=originalError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render({},beforeEffects);return{container,window:dom.window,sdk,router,requests,external,created,scripts,images,button,click,act,render,finish,unmount,account,get props(){return values}};
}

test('Configured direct Canvas opens one SDK session in StrictMode without a consent window, GPS, raster tiles or persistence',async t=>{
  const h=await fixture(t);assert.equal(h.scripts().length,1);assert.equal(h.sdk.maps.length,0);assert.equal(h.images().length,0);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);const url=new URL(h.scripts()[0].src);assert.equal(url.origin,'https://maps.googleapis.com');assert.equal(url.searchParams.get('key'),KEY);assert.doesNotMatch(url.href,/synthetic|Privat|11111111|8\.01|47\.01/);await h.finish();assert.equal(h.sdk.maps.length,1);assert.equal(h.sdk.maps[0].options.mapTypeId,'hybrid');await h.render();await h.render();assert.equal(h.sdk.maps.length,1);assert.equal(h.scripts().length,1);assert.match(h.container.querySelector('footer').textContent,/Google Maps/);
});

test('The default Canvas embedding stays manual even when valid Google configuration exists',async t=>{
  const h=await fixture(t,{initial:{autoOpenConfiguredMap:undefined}});assert.equal(h.scripts().length,0);assert.ok(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'));await h.click('Google Maps · Satellit laden');assert.equal(h.scripts().length,1);await h.finish();assert.equal(h.sdk.maps.length,1);
});

for(const configuration of [{enabled:'false',apiKey:KEY},{enabled:'true',apiKey:'invalid'},{enabled:'TRUE',apiKey:KEY},{enabled:'true',apiKey:''}])test(`Invalid Google configuration remains entirely manual (${configuration.enabled}/${configuration.apiKey.length})`,async t=>{
  const h=await fixture(t,{configuration});assert.equal(h.scripts().length,0);assert.equal(h.images().length,0);assert.equal(h.sdk.maps.length,0);assert.ok(h.button('Kartenhintergrund laden'));await h.render();assert.equal(h.images().length,0);await h.click('Kartenhintergrund laden');assert.ok(h.images().length);assert.ok(h.images().every(node=>new URL(node.getAttribute('href')).origin==='https://wmts.geo.admin.ch'));assert.equal(h.scripts().length,0);
});

for(const flag of ['disabled','externalPanelOpen'])test(`Direct Google start waits until the initial ${flag} blocker is released`,async t=>{
  const h=await fixture(t,{initial:{[flag]:true}});assert.equal(h.scripts().length,0);assert.equal(h.images().length,0);await h.render({[flag]:false});assert.equal(h.scripts().length,1);await h.finish();assert.equal(h.sdk.maps.length,1);await h.render({[flag]:true});await h.render({[flag]:false});assert.equal(h.sdk.maps.length,1);
});

test('Invalid account and a current-parent refusal cannot start Google; a later valid owner can',async t=>{
  const h=await fixture(t,{initial:{accountKey:'',isCurrent:()=>false}});assert.equal(h.container.textContent,'');assert.equal(h.scripts().length,0);await h.render({accountKey:ACCOUNT});assert.equal(h.scripts().length,0);await h.render({isCurrent:()=>true});assert.equal(h.scripts().length,1);await h.finish();assert.equal(h.sdk.maps.length,1);
});

test('Raw browser URL drift before owner effects prevents initial SDK loading until a matching route is committed',async t=>{
  const raw=ROUTE+'&context=other#changed';const h=await fixture(t,{beforeEffects:win=>win.history.replaceState(null,'',raw)});assert.equal(h.scripts().length,0);assert.equal(h.images().length,0);await h.render({routePath:raw,scopeKey:'committed-other'});assert.equal(h.scripts().length,1);await h.finish();assert.equal(h.sdk.maps.length,1);
});

test('Switching a direct Google map off never reopens it or a consent card, while a later explicit provider choice works',async t=>{
  const h=await fixture(t);await h.finish();await h.click('Kartenebenen');await h.click('Kartenhintergrund ausschalten');assert.equal(h.container.querySelector('[data-revier-google-map]'),null);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);await h.render();await h.render({territory:{...h.props.territory,boundary:structuredClone(h.props.territory.boundary)}});assert.equal(h.sdk.maps.length,1);assert.equal(h.images().length,0);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);await h.click('Kartenebenen');await h.click('Luftbild Schweiz laden');assert.ok(h.images().length);await h.render();assert.equal(h.container.querySelector('[data-revier-google-map]'),null);assert.equal(h.sdk.maps.length,1);
});

test('Account replacement while the shared SDK is pending builds only the successor map and logout stays closed',async t=>{
  const h=await fixture(t),script=h.scripts()[0];await h.render({accountKey:OTHER});await h.finish(script);assert.equal(h.sdk.maps.length,1);await h.act(()=>h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));assert.equal(h.container.textContent,'');await h.render({scopeKey:'same-logged-out-account'});assert.equal(h.container.textContent,'');assert.equal(h.sdk.maps.length,1);
});

test('Actual unmount before the direct SDK resolves constructs no map or layer',async t=>{
  const h=await fixture(t),script=h.scripts()[0];await h.unmount();await h.finish(script);assert.equal(h.sdk.maps.length,0);assert.equal(h.sdk.layers.length,0);
});

test('A successor account opens its configured map even if the old owner left an unfinished placement',async t=>{
  const task=deferred();let prepared=0;const h=await fixture(t,{initial:{onCreateAt:()=>{prepared++;return task.promise}}});await h.finish();await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(prepared,1);assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,true);await h.render({accountKey:OTHER});assert.equal(h.sdk.maps.length,2);assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,false);await h.act(()=>task.resolve(true));assert.equal(h.sdk.maps.length,2);assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,false);assert.equal(h.scripts().length,1);
});

test('Real Main starts direct Google only after the authenticated account response and current ready map route',async t=>{
  const h=await fixture(t,{main:true,ready:false});assert.equal(h.scripts().length,0);await h.account();assert.equal(h.scripts().length,0);h.router.isReady=true;await h.render();assert.equal(h.scripts().length,1);assert.equal(h.images().length,0);await h.finish();assert.equal(h.sdk.maps.length,1);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);assert.equal(h.requests.filter(item=>item.url==='/api/account/revier').length,2);
});

test('Real Main with a rejected account does not load Google or any raster background',async t=>{
  const h=await fixture(t,{main:true});await h.account(401);assert.equal(h.scripts().length,0);assert.equal(h.images().length,0);assert.equal(h.sdk.maps.length,0);assert.match(h.container.textContent,/Anmeldung/);
});

test('Real Main without configured Google retains manual aerial loading and never starts a replacement provider automatically',async t=>{
  const h=await fixture(t,{main:true,configuration:{enabled:'false',apiKey:KEY}});await h.account();assert.equal(h.scripts().length,0);assert.equal(h.images().length,0);assert.ok(h.button('Kartenhintergrund laden'));await h.render();assert.equal(h.images().length,0);await h.click('Kartenhintergrund laden');assert.ok(h.images().length);assert.equal(h.sdk.maps.length,0);
});

test('Real Main overview does not start Google and entering the ready map starts the configured provider only',async t=>{
  const h=await fixture(t,{main:true,ready:false});h.router.query={ansicht:'uebersicht'};h.router.asPath='/mein-revier?ansicht=uebersicht';h.window.history.replaceState(null,'',h.router.asPath);h.router.isReady=true;await h.account();await h.render();assert.equal(h.scripts().length,0);h.router.query={ansicht:'karte'};h.router.asPath=ROUTE;h.window.history.replaceState(null,'',ROUTE);await h.render();assert.equal(h.scripts().length,1);await h.finish();assert.equal(h.sdk.maps.length,1);assert.equal(h.images().length,0);
});

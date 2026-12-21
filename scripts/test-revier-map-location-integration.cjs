// Actual Canvas and LocationHook in isolated ReactDOM/StrictMode DOMs.
// Synthetic native callbacks only: no real device location, maps SDK, tiles or saves.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react');
const {JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
function territory(extra={}){return{id:'synthetic-forest',name:'Synthetischer Testwald',country:'CH',region:'ZH',boundary:{type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]},facilities:[
  {id:'one',name:'Synthetische Hütte',type:'huette',position:[8.005,47.005],note:'Privater Kommentar Hütte'},
  {id:'two',name:'Synthetischer Sitz',type:'hochsitz',position:[8.005,47.005],note:'Privater Kommentar Sitz'},
],observations:[{id:'three',species:'Reh',count:2,observedAt:'2026-11-29T07:00:00.000Z',position:[8.005,47.005],note:'Private Testbeobachtung'}],...extra}}
async function fixture(t,initial={},options={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:(options.production?'https://jagdlatein.de':'https://example.invalid')+'/mein-revier?ansicht=karte',pretendToBeVisual:true});
  const descriptors=new Map(),requests=[],apiRequests=[],created=[],information=[],boundaries=[],observers=[],storage=[],geolocation=[],errors=[];let watchCalls=0;
  let rect={left:0,top:0,width:390,height:640},disposed=false,probe;
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{...rect,right:rect.left+rect.width,bottom:rect.top+rect.height}:{left:0,top:0,width:0,height:0,right:0,bottom:0}};
  const consentReads=[],consentWrites=[],consentKey=/^jagdlatein:revier-weather-auto:v1:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const denyStorage=operation=>{storage.push(operation);throw Error('No map storage expected')};
  // Only the account-scoped Boolean lookup is allowed; this fixture explicitly keeps weather off.
  const consentStorage=new Proxy({getItem(key){if(typeof key!=='string'||!consentKey.test(key))return denyStorage('localStorage.getItem');const value='0';consentReads.push({key,value});return value}},{get(target,method){if(method==='getItem')return target.getItem;if(['setItem','removeItem','clear'].includes(method))return(...args)=>{consentWrites.push([method,...args]);return denyStorage('localStorage.'+method)};return denyStorage('localStorage.'+String(method))},set(_target,key){consentWrites.push(['set',key]);return denyStorage('localStorage.set')},defineProperty(_target,key){consentWrites.push(['defineProperty',key]);return denyStorage('localStorage.defineProperty')},deleteProperty(_target,key){consentWrites.push(['deleteProperty',key]);return denyStorage('localStorage.deleteProperty')}});
  Object.defineProperty(dom.window,'localStorage',{configurable:true,get(){return consentStorage}});
  Object.defineProperty(dom.window,'sessionStorage',{configurable:true,get(){return denyStorage('sessionStorage')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error,options){geolocation.push({success,error,options})},watchPosition(){watchCalls++;throw Error('No location tracking')}}});
  class ResizeObserverDouble{constructor(callback){this.callback=callback;this.disconnected=false;this.elements=[];observers.push(this)}observe(element){this.elements.push(element)}disconnect(){this.disconnected=true}}
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,ResizeObserver:ResizeObserverDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:(...args)=>{if(typeof args[0]==='string'&&args[0].startsWith('/api/revier/boundaries?')){const url=new URL(args[0],'https://example.invalid');assert.deepEqual([...url.searchParams.keys()],['country','region','mode']);assert.equal(url.searchParams.get('mode'),'map');assert.equal(args[1].credentials,'same-origin');apiRequests.push(args);return Promise.resolve(Response.json({message:'Synthetic unavailable catalogue'},{status:503}));}requests.push(args);throw Error('No external network in map tests')}})){
    descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
  }
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  const googleProps=[],overrides={};
  if(options.google){
    const google=createLoader()('lib/revier-google-maps.js');
    overrides['../lib/revier-google-maps']={...google,getRevierGoogleMapsConfig:()=>({apiKey:'AIza'+'S'.repeat(35)})};
    overrides['./RevierGoogleMap']=props=>{googleProps.push(props);return React.createElement('div',{'data-synthetic-google-camera':''})};
  }
  const Component=createLoader(overrides)('components/RevierMapCanvas.js').default;
  let properties={territory:territory(),accountKey:ACCOUNT,scopeKey:'/mein-revier?ansicht=karte',isCurrent:()=>true,onCreateAt:position=>{created.push(position);return true},onInfo:()=>information.push(true),onBoundary:()=>boundaries.push(true),...initial};
  const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
  function Wrapper(){React.useLayoutEffect(()=>{const action=probe;probe=null;action?.()});return React.createElement(Component,properties)}
  async function render(next={},beforeCleanup){properties={...properties,...next};probe=beforeCleanup;await React.act(async()=>{root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper)));await new Promise(done=>setImmediate(done))})}
  const button=label=>{const items=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(items.length,1,`Button ${label}`);return items[0]};
  async function call(handler,event){await React.act(async()=>{handler?.(event);await new Promise(done=>setImmediate(done))})}
  const click=label=>call(propsOf(button(label)).onClick);
  const images=()=>[...container.querySelectorAll('svg image')];
  const hrefs=()=>images().map(node=>node.getAttribute('href'));
  const surface=()=>container.querySelector('svg[role="img"]');
  const canvas=()=>container.querySelector('[aria-label^="Revierkarte verschieben"]');
  const boundaryPath=()=>container.querySelector('path.boundary')?.getAttribute('d')||'';
  const logout=()=>call(()=>dom.window.dispatchEvent(new dom.window.Event('jagdlatein-logout')));
  async function unmount(){if(!disposed){await React.act(async()=>root.unmount());disposed=true}}
  async function resize(width,height){rect={...rect,width,height};await call(()=>{for(const observer of observers)if(!observer.disconnected)observer.callback()})}
  t.after(async()=>{try{await unmount();assert.equal(requests.length,0,'No network requests were made');assert.equal(storage.length,0);assert.ok(consentReads.every(item=>consentKey.test(item.key)&&item.value==='0'));assert.equal(consentWrites.length,0);assert.equal(apiRequests.filter(([url])=>url==='/api/revier/weather').length,0);assert.equal(watchCalls,0);assert.equal(errors.filter(message=>/unmounted component|not wrapped in act|Cannot update a component/i.test(message)).length,0)}finally{console.error=originalError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render();assert.equal(requests.filter(([url])=>url==='/api/revier/weather').length,0,'An explicit off preference never starts automatic weather');return{container,window:dom.window,requests,apiRequests,created,information,boundaries,observers,storage,consentReads,consentWrites,geolocation,errors,googleProps,render,button,click,call,images,hrefs,surface,canvas,boundaryPath,logout,unmount,resize,get props(){return properties}};
}

const locationSample=()=>({coords:{longitude:8.004321,latitude:47.004567,accuracy:7.5},timestamp:Date.now()-2000});
const dot=h=>h.container.querySelector('[aria-label^="Dein einmalig bestimmter Standort"]');
const locate='Mein Standort anzeigen',plus='Neuen Eintrag auf der Karte anlegen';

test('Actual Canvas never locates or loads a map SDK/background on mount, resize or ordinary render',async t=>{
  const h=await fixture(t);await h.render();await h.resize(420,700);
  assert.ok(h.consentReads.length>0);assert.ok(h.consentReads.every(item=>item.value==='0'));assert.equal(h.consentWrites.length,0);
  assert.equal(h.geolocation.length,0);assert.equal(h.images().length,0);assert.equal(h.created.length,0);assert.equal(dot(h),null);
  assert.equal(h.container.querySelectorAll('script[src],iframe,link[rel="preconnect"]').length,0);
  await h.click(locate);assert.equal(h.geolocation.length,1);assert.deepEqual(h.geolocation[0].options,{enableHighAccuracy:true,timeout:12000,maximumAge:30000});assert.equal(h.button(locate).disabled,true);
});

test('A synthetic one-shot position centres the actual coordinate plane and displays reported accuracy and native time',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');const initial=h.boundaryPath();await h.click(locate);const value=locationSample();await h.call(()=>h.geolocation[0].success(value));
  const point=dot(h);assert.ok(point);assert.match(point.className,/locationPoint/);assert.match(point.getAttribute('aria-label'),/gemeldete Genauigkeit 8 Meter/);
  assert.ok(Math.abs(parseFloat(point.style.left)-50)<1e-6);assert.ok(Math.abs(parseFloat(point.style.top)-50)<1e-6);assert.notEqual(h.boundaryPath(),initial);
  const status=h.container.querySelector('.locationStatus');assert.ok(status);assert.match(status.textContent,/±8 m/);assert.ok(status.textContent.includes(new Date(value.timestamp).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'})));
  assert.equal(h.created.length,0);assert.equal(h.images().length,0);assert.equal(h.button(locate).disabled,false);
});

test('Locating and locating again do not add entries; only Plus then explicit Standort wählen prepares its exact point',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const value=locationSample();await h.call(()=>h.geolocation[0].success(value));
  assert.equal(h.created.length,0);assert.equal([...h.container.querySelectorAll('button')].some(node=>node.textContent==='Standort wählen'),false);
  await h.click(plus);assert.equal(h.created.length,0);assert.ok(h.button('Standort wählen'));await h.click('Standort wählen');
  assert.deepEqual(h.created,[[value.coords.longitude,value.coords.latitude]]);assert.equal(h.requests.length,0);
  assert.ok(h.apiRequests.every(([url,options])=>url.startsWith('/api/revier/boundaries?')&&(!options.method||options.method==='GET')),'Only pre-existing synthetic read-only boundary transport');
});

test('Opening layers invalidates a native result synchronously and closing layers leaves a working retry',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const native=h.geolocation[0],open=propsOf(h.button('Kartenebenen')).onClick;
  await h.call(()=>{open();native.success(locationSample())});assert.equal(dot(h),null);assert.equal(h.created.length,0);
  await h.click('Kartenebenen schliessen');assert.equal(h.button(locate).disabled,false,'No locating status stuck after choice cancellation');await h.click(locate);assert.equal(h.geolocation.length,2);
  await h.call(()=>native.success(locationSample()));assert.equal(dot(h),null);await h.call(()=>h.geolocation[1].success(locationSample()));assert.ok(dot(h));
});

test('Weather, legend and Plus choice transitions cancel pending location without resurrecting it',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');
  await h.click(locate);let previous=h.geolocation.at(-1);await h.click('Wind & Wetter');await h.call(()=>previous.success(locationSample()));assert.equal(dot(h),null);await h.click('Kartenwetter schliessen');assert.equal(h.button(locate).disabled,false);
  await h.click(locate);previous=h.geolocation.at(-1);const summary=h.container.querySelector('footer details>summary');await h.call(propsOf(summary).onClick,{preventDefault(){}});await h.call(()=>previous.success(locationSample()));assert.equal(dot(h),null);await h.click('Kartenlegende schliessen');assert.equal(h.button(locate).disabled,false);
  await h.click(locate);previous=h.geolocation.at(-1);await h.click(plus);await h.call(()=>previous.success(locationSample()));assert.equal(dot(h),null);assert.equal(h.created.length,0);await h.click('Abbrechen');assert.equal(h.button(locate).disabled,false);
  await h.click(locate);await h.call(()=>h.geolocation.at(-1).success(locationSample()));assert.ok(dot(h));
});

test('An external boundary or entry panel cancels locating before effects and allows a fresh request after closing',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const native=h.geolocation[0],oldLocate=propsOf(h.button(locate)).onClick;
  await h.render({externalPanelOpen:true},()=>{native.success(locationSample());oldLocate()});assert.equal(dot(h),null);assert.equal(h.geolocation.length,1);assert.equal(h.button(locate).disabled,true);
  await h.render({externalPanelOpen:false});assert.equal(h.button(locate).disabled,false);await h.click(locate);assert.equal(h.geolocation.length,2);await h.call(()=>native.error({code:1}));assert.equal(dot(h),null);
  await h.call(()=>h.geolocation[1].success(locationSample()));assert.ok(dot(h));assert.equal(h.created.length,0);
});

for(const[name,change]of[
  ['Revier',old=>({territory:{...old.territory,id:'synthetic-other'}})],
  ['account',()=>({accountKey:OTHER})],
  ['raw scope',()=>({scopeKey:{synthetic:'next scope'}})],
])test(`A ${name} replacement blocks native and retained UI actions before passive cleanup`,async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const native=h.geolocation[0],oldLocate=propsOf(h.button(locate)).onClick;
  await h.render(change(h.props),()=>{native.success(locationSample());native.error({code:1});oldLocate()});assert.equal(dot(h),null);assert.equal(h.geolocation.length,1);assert.equal(h.created.length,0);
  await h.click('Nur Grenzen anzeigen');assert.equal(h.button(locate).disabled,false);await h.click(locate);await h.call(()=>h.geolocation[1].success(locationSample()));assert.ok(dot(h));
});

test('Native raw URL and hash changes block a position before React routing catches up',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const native=h.geolocation[0],old=propsOf(h.button(locate)).onClick;
  const raw='/mein-revier?ansicht=karte&revier=other#position';h.window.history.pushState(null,'',raw);await h.call(()=>{native.success(locationSample());native.error({code:1});old()});assert.equal(dot(h),null);assert.equal(h.created.length,0);assert.equal(h.geolocation.length,1);
  await h.render({routePath:raw,scopeKey:raw});await h.click('Nur Grenzen anzeigen');await h.click(locate);assert.equal(h.geolocation.length,2);await h.call(()=>h.geolocation[1].success(locationSample()));assert.ok(dot(h));
});

test('Logout and actual unmount make retained native callbacks inert and never prepare an entry',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);const native=h.geolocation[0],old=propsOf(h.button(locate)).onClick;
  await h.logout();await h.call(()=>{native.success(locationSample());native.error({code:1});old()});assert.equal(h.container.textContent,'');assert.equal(h.created.length,0);assert.equal(h.geolocation.length,1);
  await h.render({accountKey:OTHER});await h.click('Nur Grenzen anzeigen');await h.click(locate);const second=h.geolocation[1];await h.unmount();await h.call(()=>{second.success(locationSample());second.error({code:3});old()});assert.equal(h.container.textContent,'');assert.equal(h.created.length,0);assert.ok(h.observers.every(item=>item.disconnected));
});

test('Native denial, cancellation and retry are visible on the same map without an entry or background load',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.click(locate);assert.match(h.container.querySelector('.locationStatus').textContent,/Standort wird bestimmt/);await h.click('Abbrechen');assert.equal(h.button(locate).disabled,false);
  await h.call(()=>h.geolocation[0].success(locationSample()));assert.equal(dot(h),null);await h.click(locate);await h.call(()=>h.geolocation[1].error({code:1,message:'Private provider detail'}));assert.match(h.container.querySelector('.locationStatus').textContent,/Standortzugriff wurde abgelehnt/);assert.doesNotMatch(h.container.textContent,/Private provider detail/);assert.equal(h.button(locate).disabled,false);assert.equal(h.created.length,0);assert.equal(h.images().length,0);
});

test('Existing native app shells show their web fallback without entering device location or loading a provider',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');
  for(const platform of ['ios','android']){
    h.window.Capacitor={getPlatform:()=>platform,isNativePlatform:()=>true};await h.click(locate);
    assert.equal(h.geolocation.length,0);assert.equal(dot(h),null);assert.equal(h.created.length,0);assert.equal(h.images().length,0);
    assert.match(h.container.querySelector('.locationStatus').textContent,/Diese App-Version.*Standort im Webbrowser.*Ort auf der Karte/);
    assert.equal(h.button(locate).disabled,false);
  }
});

test('Legacy Android does not probe for automatic GPS and offers a dismissible place search at the edge of the map', async t => {
  const h = await fixture(t, { autoLocateGranted:true }, { google:true });
  h.window.Capacitor = { getPlatform:()=> 'android', isNativePlatform:()=>true };
  let probes = 0;
  Object.defineProperty(h.window.navigator, 'permissions', { value:{ query(){ probes++; return Promise.resolve({ state:'granted' }); } } });
  const notice = () => h.container.querySelector('[data-revier-gps-notice]');
  await h.click('Google Maps · Satellit laden');
  assert.equal(probes, 0);
  assert.equal(notice(), null);
  const before = structuredClone(h.googleProps.at(-1).view);
  await h.click(locate);
  assert.ok(notice().closest('footer'));
  assert.match(notice().querySelector('[role=status]').textContent, /GPS in dieser App-Version nicht verfügbar/);
  const staleSearch = propsOf(h.button('Ort eingeben')).onClick;
  const staleClose = propsOf(h.button('Standorthinweis schliessen')).onClick;
  await h.click('Standorthinweis schliessen');
  assert.equal(notice(), null);
  await h.click(locate);
  await h.call(() => { staleClose(); staleSearch(); });
  assert.ok(notice());
  assert.equal(h.container.querySelector('aside[aria-label="Ortssuche"]'), null);
  await h.click('Ort eingeben');
  assert.equal(notice(), null);
  assert.ok(h.container.querySelector('aside[aria-label="Ortssuche"]'));
  assert.equal(h.window.document.activeElement.tagName, 'INPUT');
  await h.click('Ortssuche schliessen');
  assert.equal(notice(), null);
  assert.deepEqual(h.googleProps.at(-1).view, before);
  assert.equal(h.geolocation.length + h.created.length + probes, 0);
});

test('A dismissed error action cannot reopen search after a temporary disabled state', async t => {
  const h = await fixture(t, {}, { google:true });
  await h.click('Google Maps · Satellit laden');
  await h.click(locate);
  await h.call(() => h.geolocation[0].error({ code:1 }));
  const old = propsOf(h.button('Ort eingeben')).onClick;
  await h.render({ disabled:true });
  await h.render({ disabled:false });
  assert.equal(h.container.querySelector('[data-revier-gps-notice]'), null);
  await h.call(old);
  assert.equal(h.container.querySelector('aside[aria-label="Ortssuche"]'), null);
  await h.click(locate);
  assert.equal(h.geolocation.length, 2);
  const result = locationSample();
  await h.call(() => h.geolocation[1].success(result));
  const {center, zoom} = h.googleProps.at(-1).view;
  assert.equal(zoom, 16);
  assert.ok(Math.abs(center[0] - result.coords.longitude) < 1e-9 && Math.abs(center[1] - result.coords.latitude) < 1e-9);
});

for (const google of [true, false]) test('An explicit legacy Android GPS request offers the fixed browser map without private state, Google=' + google, async t => {
  const h = await fixture(t, {}, { google, production:true });
  h.window.Capacitor = { getPlatform:()=> 'android', isNativePlatform:()=>true };
  const link = () => h.container.querySelector('[data-revier-gps-notice] a');
  await h.click(google ? 'Google Maps · Satellit laden' : 'Nur Grenzen anzeigen');
  assert.equal(link(), null);
  await h.click(locate);
  const action = link();
  assert.match(h.container.querySelector('[data-revier-gps-notice] [role=status]').textContent,/keinen Standort anfragen/);
  assert.equal(action.href, 'https://www.jagdlatein.de/mein-revier');
  assert.equal(action.getAttribute('referrerpolicy'), 'no-referrer');
  assert.match(action.rel, /noreferrer/);
  assert.match(action.textContent, /GPS im Browser/);
  assert.equal(action.target, '');
  assert.equal(h.geolocation.length, 0);
  const old = propsOf(action).onClick;
  const invoke = async (callback, currentTarget) => {
    let blocked = false;
    await h.call(callback, {currentTarget, preventDefault(){ blocked=true; }});
    return blocked;
  };
  assert.equal(await invoke(old,action), false);
  await h.render();
  assert.equal(link() === action, true);
  assert.equal(await invoke(old,action), false, 'A layout render preserves the same live GPS notice');
  await h.click('Standorthinweis schliessen');
  assert.equal(link(), null);
  await h.click(locate);
  assert.equal(await invoke(old,link()), true, 'a previous notice cannot navigate');
  const current = link(), go = propsOf(current).onClick;
  await h.logout();
  assert.equal(await invoke(go,current), true);
  assert.equal(h.created.length + h.geolocation.length, 0);
});

test('Legacy iPhone points to the browser without reopening its own WebView or requesting a position', async t => {
  const h = await fixture(t, {}, {google:true, production:true});
  h.window.jagdlateinPhotoCapture = true;
  await h.click('Google Maps · Satellit laden');
  await h.click(locate);
  const notice = h.container.querySelector('[data-revier-gps-notice]');
  assert.match(notice.textContent, /jagdlatein\.de\/mein-revier im Browser/);
  assert.equal(notice.querySelector('a'),null);
  assert.equal(h.geolocation.length,0);
});

test('GPS-capable iPhone receives a fresh map centre after denial and retry without saving a pin', async t => {
  const h = await fixture(t, {}, {google:true, production:true});
  h.window.jagdlateinPhotoCapture = true;
  Object.defineProperty(h.window,'jagdlateinMapLocationV1',{value:true});
  await h.click('Google Maps · Satellit laden');
  assert.equal(h.geolocation.length,0);
  await h.click(locate);
  await h.call(()=>h.geolocation[0].error({code:1}));
  assert.match(h.container.querySelector('[data-revier-gps-notice]').textContent,/Ortungsdienste/);
  await h.click(locate);
  const sample=locationSample();
  await h.call(()=>h.geolocation[1].success(sample));
  const {center}=h.googleProps.at(-1).view;
  assert.ok(Math.abs(center[0]-sample.coords.longitude)<1e-8 && Math.abs(center[1]-sample.coords.latitude)<1e-8);
  assert.equal(h.container.querySelector('[data-revier-gps-notice]'),null);
  assert.equal(h.created.length,0);
});

for (const precision of [6, 1800]) test('GPS-capable native Android centres the real canvas at the returned precision of ' + precision + ' m', async t => {
  const h = await fixture(t, {}, {google:true, production:true});
  h.window.Capacitor = { getPlatform:()=> 'android', isNativePlatform:()=>true };
  Object.defineProperty(h.window.navigator, 'userAgent', {value:'Mozilla/5.0 (Linux; Android 14; wv) Chrome/133.0 Mobile Safari/537.36 JagdlateinMapLocationV1'});
  await h.click('Google Maps · Satellit laden');
  assert.equal(h.geolocation.length,0);
  await h.click(locate);
  assert.equal(h.geolocation.length,1);
  assert.equal(h.geolocation[0].options.enableHighAccuracy,true);
  await h.call(()=>h.geolocation[0].error({ code:1 }));
  assert.equal(h.container.querySelector('[data-browser-gps]'),null);
  assert.match(h.container.querySelector('[data-revier-gps-notice]').textContent,/abgelehnt/);
  assert.match(h.container.querySelector('[data-revier-gps-notice]').textContent,/Berechtigungen/);
  await h.click(locate);
  const sample=locationSample();
  sample.coords.accuracy=precision;
  await h.call(()=>h.geolocation[1].success(sample));
  const {center,zoom}=h.googleProps.at(-1).view;
  assert.equal(zoom,16);
  assert.ok(Math.abs(center[0]-sample.coords.longitude)<1e-8 && Math.abs(center[1]-sample.coords.latitude)<1e-8);
  assert.ok(h.container.textContent.includes('±'+precision+' m'));
  assert.equal(h.container.querySelector('[data-revier-gps-notice]'),null);
  assert.equal(h.created.length,0);
});

test('An older permission result does not trigger a GPS error after a native shell is detected', async t => {
  const h = await fixture(t, { autoLocateGranted:true }, { google:true });
  const pending = deferred(); let probes = 0;
  Object.defineProperty(h.window.navigator, 'permissions', { value:{ query(){ probes++; return pending.promise; } } });
  await h.click('Google Maps · Satellit laden');
  assert.equal(probes, 1);
  h.window.Capacitor = { getPlatform:()=> 'android', isNativePlatform:()=>true };
  await h.call(() => pending.resolve({ state:'granted' }));
  assert.equal(h.container.querySelector('[data-revier-gps-notice]'), null);
  assert.equal(h.geolocation.length + h.created.length, 0);
});

test('A menu change retires a GPS notice, and its stale actions cannot affect a different territory', async t => {
  const h = await fixture(t, {}, { google:true });
  await h.click('Google Maps · Satellit laden');
  await h.click(locate);
  await h.call(() => h.geolocation[0].error({ code:1 }));
  const old = propsOf(h.button('Ort eingeben')).onClick;
  await h.click('Kartenebenen');
  await h.click('Kartenebenen schliessen');
  assert.equal(h.container.querySelector('[data-revier-gps-notice]'), null);
  await h.call(old);
  assert.equal(h.container.querySelector('aside[aria-label="Ortssuche"]'), null);
  await h.render({ territory:territory({id:'another-area'}) }, old);
  assert.equal(h.container.querySelector('aside[aria-label="Ortssuche"]'), null);
  assert.equal(h.geolocation.length, 1);
  assert.equal(h.created.length, 0);
});

test('Newer zoom, keyboard pan and fit intents supersede a pending location before passive cleanup',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');
  for(const intent of ['zoom','pan','fit']){
    await h.click(locate);const native=h.geolocation.at(-1),before=h.boundaryPath();
    await h.call(()=>{
      if(intent==='pan'){const canvas=h.canvas();propsOf(canvas).onKeyDown({key:'ArrowRight',target:canvas,currentTarget:canvas,preventDefault(){}})}
      else propsOf(h.button(intent==='zoom'?'Karte vergrössern':'Ganzes Revier anzeigen')).onClick();
      native.success(locationSample());
    });
    assert.equal(dot(h),null,`${intent} is newer than the old location intent`);assert.notEqual(h.boundaryPath(),before);assert.equal(h.button(locate).disabled,false);
  }
  await h.click(locate);await h.call(()=>h.geolocation.at(-1).success(locationSample()));assert.ok(dot(h));assert.equal(h.created.length,0);
});

test('A newer synthetic Google camera callback wins over a pending position without a real SDK load',async t=>{
  const h=await fixture(t,{}, {google:true});assert.equal(h.googleProps.length,0);await h.click('Google Maps · Satellit laden');assert.ok(h.googleProps.length);
  await h.click(locate);const native=h.geolocation.at(-1),camera=h.googleProps.at(-1);
  await h.call(()=>{camera.onViewChange({center:[8.02,47.02],zoom:14});native.success(locationSample())});
  assert.equal(dot(h),null);assert.ok(h.googleProps.at(-1).view.center.every((value,index)=>Math.abs(value-[8.02,47.02][index])<1e-9));assert.equal(h.button(locate).disabled,false);assert.equal(h.created.length,0);assert.equal(h.container.querySelectorAll('script[src],iframe,img').length,0);
  await h.click(locate);const value=locationSample();await h.call(()=>h.geolocation.at(-1).success(value));assert.ok(dot(h));assert.ok(h.googleProps.at(-1).view.center.every((coordinate,index)=>Math.abs(coordinate-[value.coords.longitude,value.coords.latitude][index])<1e-9));
});

test('The initial permission card carries native location errors in one current status rather than hiding them behind a second panel',async t=>{
  const h=await fixture(t);h.window.jagdlateinNativePush=Object.freeze({status(){throw Error('Never call the push bridge for location')},enable(){},disable(){}});await h.click(locate);
  const consent=h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),status=consent.querySelector('[role="status"]');assert.ok(status);assert.match(status.textContent,/Diese App-Version.*Standort im Webbrowser/);
  assert.equal(h.container.querySelectorAll('[role="status"]').length,1);assert.equal(h.container.querySelector('.locationStatus'),null);assert.equal(h.geolocation.length,0);assert.equal(h.created.length,0);
  await h.click('Nur Grenzen anzeigen');assert.equal(h.container.querySelectorAll('[role="status"]').length,1);assert.match(h.container.querySelector('.locationStatus').textContent,/Diese App-Version/);
});

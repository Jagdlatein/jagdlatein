// Actual ReactDOM/StrictMode in isolated DOMs. Image hrefs are inspected only:
// no real OSM tiles, browser automation, accounts, providers or storage writes.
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
async function fixture(t,initial={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier?ansicht=karte',pretendToBeVisual:true});
  const descriptors=new Map(),requests=[],apiRequests=[],created=[],information=[],boundaries=[],observers=[],storage=[],geolocation=[],errors=[];
  const preferenceKeys=new Set([ACCOUNT,OTHER].map(id=>`jagdlatein:revier-weather-auto:v1:${id}`)),preferenceReads=[];
  const denyStorage=()=>{storage.push('Forbidden storage access');throw Error('Only isolated opted-out weather preference reads are allowed')};
  const weatherStorage=new Proxy({getItem(key){if(!preferenceKeys.has(key))return denyStorage();const value='0';preferenceReads.push({key,value});return value}},
    {get(target,key){return key==='getItem'?target.getItem:denyStorage()},set:denyStorage,deleteProperty:denyStorage,defineProperty:denyStorage,has:denyStorage,ownKeys:denyStorage,getOwnPropertyDescriptor:denyStorage,getPrototypeOf:denyStorage,setPrototypeOf:denyStorage,isExtensible:denyStorage,preventExtensions:denyStorage});
  let rect={left:0,top:0,width:390,height:640},disposed=false,probe;
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{...rect,right:rect.left+rect.width,bottom:rect.top+rect.height}:{left:0,top:0,width:0,height:0,right:0,bottom:0}};
  Object.defineProperty(dom.window,'localStorage',{configurable:true,get:()=>weatherStorage,set:denyStorage});
  Object.defineProperty(dom.window,'sessionStorage',{configurable:true,get:denyStorage,set:denyStorage});
  Object.defineProperty(dom.window.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){geolocation.push(true);throw Error('No automatic geolocation')},watchPosition(){geolocation.push(true);throw Error('No automatic geolocation')}}});
  class ResizeObserverDouble{constructor(callback){this.callback=callback;this.disconnected=false;this.elements=[];observers.push(this)}observe(element){this.elements.push(element)}disconnect(){this.disconnected=true}}
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,ResizeObserver:ResizeObserverDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:(...args)=>{if(typeof args[0]==='string'&&args[0].startsWith('/api/revier/boundaries?')){const url=new URL(args[0],'https://example.invalid');assert.deepEqual([...url.searchParams.keys()],['country','region','mode']);assert.equal(url.searchParams.get('mode'),'map');assert.equal(args[1].credentials,'same-origin');apiRequests.push(args);return Promise.resolve(Response.json({message:'Synthetic unavailable catalogue'},{status:503}));}requests.push(args);throw Error('No external network in map tests')}})){
    descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
  }
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  const Component=createLoader()('components/RevierMapCanvas.js').default;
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
  t.after(async()=>{try{await unmount();assert.equal(requests.length,0,'No network requests were made');assert.equal(storage.length,0);assert.ok(preferenceReads.every(read=>preferenceKeys.has(read.key)&&read.value==='0'));assert.equal(geolocation.length,0);assert.equal(errors.filter(message=>/unmounted component|not wrapped in act|Cannot update a component/i.test(message)).length,0)}finally{console.error=originalError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render();return{container,window:dom.window,requests,apiRequests,created,information,boundaries,observers,storage,preferenceReads,geolocation,errors,render,button,click,call,images,hrefs,surface,canvas,boundaryPath,logout,unmount,resize,get props(){return properties}};
}

test('StrictMode starts with local boundaries and opted-out weather reads only, without provider, storage writes or geolocation',async t=>{
  const h=await fixture(t);assert.equal(h.images().length,0);assert.ok(h.boundaryPath());assert.match(h.container.textContent,/Grenzkarte · kein Luftbild/);assert.equal(h.created.length,0);
  assert.equal(h.preferenceReads.length,2);assert.ok(h.preferenceReads.every(read=>read.key===`jagdlatein:revier-weather-auto:v1:${ACCOUNT}`&&read.value==='0'));
  assert.equal(h.container.querySelectorAll('iframe,script[src],link[rel="preload"],link[rel="prefetch"]').length,0);
  assert.equal(h.observers.filter(x=>!x.disconnected).length,1);assert.ok(h.observers.some(x=>x.disconnected),'StrictMode cleaned up its first observer');
});
test('Explicit permission creates bounded Swiss aerial XYZ hrefs with visible credit and no cache buster',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');const images=h.images();assert.ok(images.length>0&&images.length<=32);
  for(const image of images){const url=new URL(image.getAttribute('href'));assert.equal(url.origin,'https://wmts.geo.admin.ch');assert.match(url.pathname,/^\/1\.0\.0\/ch\.swisstopo\.swissimage-product\/default\/current\/3857\/(?:[3-9]|1[0-8])\/\d+\/\d+\.jpeg$/);assert.equal(url.search,'');assert.equal(url.hash,'');assert.equal(image.getAttribute('width'),'256');assert.equal(image.getAttribute('height'),'256');assert.equal(image.getAttribute('crossorigin'),'anonymous');assert.doesNotMatch(url.href,/Testwald|Hütte|Kommentar|11111111|synthetic/i)}
  const copyright=h.container.querySelector('a[href="https://www.swisstopo.admin.ch/de/orthobilder-swissimage-10-cm"]');assert.ok(copyright);assert.match(copyright.textContent,/swisstopo/);assert.match(h.container.textContent,/Luftbild Schweiz/);
  assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);assert.equal(h.requests.length,0);
  await h.click('Kartenebenen');await h.click('Kartenhintergrund ausschalten');assert.equal(h.images().length,0);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);await h.click('Kartenebenen');assert.ok(h.button('Luftbild Schweiz laden'));
});

test('Explicit background changes preserve every boundary ring and use only the newly selected credited provider',async t=>{
  const h=await fixture(t),original=h.boundaryPath();
  await h.click('Kartenebenen');await h.click('Strassenkarte laden');
  assert.ok(h.hrefs().length);assert.ok(h.hrefs().every(value=>new URL(value).origin==='https://tile.openstreetmap.org'));
  assert.match(h.container.querySelector('footer').textContent,/OpenStreetMap contributors/);assert.equal(h.boundaryPath(),original);
  const obsolete=propsOf(h.images()[0]).onError;
  await h.click('Kartenebenen');await h.click('Satellitenbild Europa · 2021 laden');
  assert.ok(h.hrefs().length);for(const value of h.hrefs()){const url=new URL(value);assert.equal(url.origin,'https://sgx.geodatenzentrum.de');assert.equal(url.searchParams.get('TIME'),'2021-01-01');assert.equal(url.searchParams.get('CRS'),'EPSG:3857');assert.equal(url.searchParams.get('WIDTH'),'256');assert.doesNotMatch(value,/Testwald|Kommentar|11111111|synthetic/i)}
  assert.equal(h.boundaryPath(),original);assert.match(h.container.querySelector('footer').textContent,/10 m.*Mosaik 2021/);
  await h.call(obsolete);assert.doesNotMatch(h.container.textContent,/Kartenbilder teilweise nicht verfügbar/);
  const oldViewError=propsOf(h.images()[0]).onError;await h.click('Karte vergrössern');await h.call(oldViewError);assert.doesNotMatch(h.container.textContent,/Kartenbilder teilweise nicht verfügbar/);
});

test('A previous consent card cannot start image requests after dismissal or after a background session was replaced',async t=>{
  const h=await fixture(t),oldConsent=propsOf(h.button('Kartenhintergrund laden')).onClick;
  await h.click('Nur Grenzen anzeigen');assert.equal(h.images().length,0);
  await h.call(oldConsent);assert.equal(h.images().length,0);
  await h.click('Kartenebenen');const firstChoice=propsOf(h.button('Luftbild Schweiz laden')).onClick;
  await h.click('Kartenebenen schliessen');await h.click('Kartenebenen');
  await h.call(firstChoice);assert.equal(h.images().length,0);
  await h.click('Luftbild Schweiz laden');assert.ok(h.images().length);
  const firstImage=h.images()[0],obsoleteError=propsOf(firstImage).onError;
  await h.click('Kartenebenen');await h.click('Kartenhintergrund ausschalten');
  await h.call(oldConsent);assert.equal(h.images().length,0);
  assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);await h.click('Kartenebenen');await h.click('Luftbild Schweiz laden');assert.ok(h.images().length);assert.notEqual(h.images()[0],firstImage);
  await h.call(obsoleteError);assert.doesNotMatch(h.container.textContent,/Kartenbilder teilweise nicht verfügbar/);
});
for(const[name,change]of[
  ['territory',old=>({territory:{...old.territory,id:'synthetic-other',name:'Anderes synthetisches Revier'}})],
  ['account',old=>({accountKey:OTHER})],
  ['raw URL/query/hash scope',old=>({scopeKey:'/mein-revier?ansicht=karte&revier=synthetic-forest#other'})],
  ['boundary replacement',old=>({territory:{...old.territory,boundary:{type:'Polygon',coordinates:old.territory.boundary.coordinates.map(ring=>ring.map(([lon,lat])=>[lon+0.02,lat]))}}})],
])test(`A ${name} change immediately resets tile permission and retained handlers before passive cleanup`,async t=>{
  const h=await fixture(t),oldLoad=propsOf(h.button('Kartenhintergrund laden')).onClick,oldInfo=propsOf(h.button('Wind & Wetter')).onClick;
  await h.click('Kartenhintergrund laden');assert.ok(h.images().length);const oldZoom=propsOf(h.button('Karte vergrössern')).onClick;
  await h.click('Kartenwerkzeuge');const oldBoundary=propsOf(h.button('Reviergrenze verwalten')).onClick;
  await h.render(change(h.props),()=>{oldLoad();oldZoom();oldInfo();oldBoundary()});
  assert.equal(h.images().length,0);assert.ok(h.button('Kartenhintergrund laden'));assert.equal(h.information.length,0);assert.equal(h.boundaries.length,0);assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);
  await h.call(()=>{oldLoad();oldZoom();oldInfo();oldBoundary()});assert.equal(h.images().length,0);
  await h.click('Kartenhintergrund laden');assert.ok(h.images().length);
});
test('An equivalent normalized boundary copy preserves the accepted background while an actual changed ring resets it',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');const images=h.images(),hrefs=h.hrefs();
  await h.render({territory:{...h.props.territory,boundary:structuredClone(h.props.territory.boundary)}});
  assert.deepEqual(h.images(),images);assert.deepEqual(h.hrefs(),hrefs);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);
  const boundary=structuredClone(h.props.territory.boundary);boundary.coordinates[0][1][0]+=0.001;
  await h.render({territory:{...h.props.territory,boundary}});assert.equal(h.images().length,0);assert.ok(h.button('Kartenhintergrund laden'));assert.equal(h.requests.length,0);assert.equal(h.created.length,0);
});

test('Parent invalidation or disabled state synchronously blocks retained permission, info, boundary and create actions',async t=>{
  let current=true;const h=await fixture(t,{isCurrent:()=>current}),load=propsOf(h.button('Kartenhintergrund laden')).onClick,info=propsOf(h.button('Wind & Wetter')).onClick,add=propsOf(h.button('Neuen Eintrag auf der Karte anlegen')).onClick;
  await h.click('Nur Grenzen anzeigen');await h.click('Kartenwerkzeuge');const boundary=propsOf(h.button('Reviergrenze verwalten')).onClick;
  current=false;await h.call(()=>{load();info();boundary();add()});assert.equal(h.images().length,0);assert.equal(h.created.length+h.information.length+h.boundaries.length,0);
  current=true;await h.render({disabled:true},()=>{load();info();boundary();add()});assert.equal(h.images().length,0);assert.equal(h.created.length+h.information.length+h.boundaries.length,0);
  await h.render({disabled:false});await h.click('Kartenwerkzeuge schliessen');await h.click('Kartenebenen');await h.click('Luftbild Schweiz laden');assert.ok(h.images().length);
});
test('A native raw URL/query/hash change blocks old controls before props or effects catch up',async t=>{
  const h=await fixture(t),load=propsOf(h.button('Kartenhintergrund laden')).onClick,info=propsOf(h.button('Wind & Wetter')).onClick,add=propsOf(h.button('Neuen Eintrag auf der Karte anlegen')).onClick;
  await h.click('Nur Grenzen anzeigen');await h.click('Kartenwerkzeuge');const boundary=propsOf(h.button('Reviergrenze verwalten')).onClick;
  const raw='/mein-revier?ansicht=karte&revier=synthetic-forest&context=other#changed';h.window.history.pushState(null,'',raw);
  await h.call(()=>{load();info();boundary();add()});assert.equal(h.images().length,0);assert.equal(h.created.length+h.information.length+h.boundaries.length,0);
  await h.render({routePath:raw,scopeKey:raw});assert.ok(h.button('Kartenhintergrund laden'));assert.equal(h.images().length,0);
  await h.call(load);assert.equal(h.images().length,0);await h.click('Kartenhintergrund laden');assert.ok(h.images().length);
});
test('Invalid account or parent render state hides private boundary and entries before cleanup',async t=>{
  const h=await fixture(t);await h.click('3 Einträge an diesem Ort anzeigen');assert.match(h.container.textContent,/Privater Kommentar/);
  await h.render({accountKey:''});assert.equal(h.container.textContent,'');assert.equal(h.images().length,0);assert.equal(h.surface(),null);
  await h.render({accountKey:OTHER,isCurrent:()=>false});assert.equal(h.container.textContent,'');
  await h.render({isCurrent:()=>{throw Error('Closed parent')}});assert.equal(h.container.textContent,'');
});
test('Logout remains latched across the same old account scope and requires a new account lifetime',async t=>{
  const h=await fixture(t),load=propsOf(h.button('Kartenhintergrund laden')).onClick;await h.click('Kartenhintergrund laden');await h.logout();assert.equal(h.container.textContent,'');
  await h.call(load);await h.render({territory:{...h.props.territory,id:'replacement'}});await h.render({scopeKey:'another-raw-scope'});await h.render();
  assert.equal(h.container.textContent,'');assert.equal(h.images().length,0);
  await h.render({accountKey:OTHER});await h.render();assert.ok(h.button('Kartenhintergrund laden'));assert.equal(h.images().length,0);
});
test('Actual unmount blocks all retained actions, drag handlers, observer callbacks and pending completions',async t=>{
  const task=deferred(),created=[];const h=await fixture(t,{onCreateAt:point=>{created.push(point);return task.promise}}),load=propsOf(h.button('Kartenhintergrund laden')).onClick,info=propsOf(h.button('Wind & Wetter')).onClick,zoom=propsOf(h.button('Karte vergrössern')).onClick;
  const drag={...propsOf(h.surface())};await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(created.length,1);
  await h.unmount();await h.call(()=>{load();info();zoom();drag.onPointerDown({clientX:100,clientY:100,pointerId:1,button:0,currentTarget:{}});drag.onPointerMove({clientX:150,clientY:150,pointerId:1,currentTarget:{}});drag.onPointerUp({clientX:150,clientY:150,pointerId:1,currentTarget:{}});for(const observer of h.observers)observer.callback();task.resolve(false)});
  assert.equal(created.length,1);assert.equal(h.information.length,0);assert.equal(h.container.textContent,'');assert.ok(h.observers.every(observer=>observer.disconnected));
});
test('Zoom, keyboard pan, pointer drag and fit manipulate one coordinate plane without any provider request',async t=>{
  const h=await fixture(t),original=h.boundaryPath();await h.click('Karte vergrössern');assert.notEqual(h.boundaryPath(),original);
  await h.click('Ganzes Revier anzeigen');assert.equal(h.boundaryPath(),original);
  const canvas=h.canvas();let prevented=0;await h.call(propsOf(canvas).onKeyDown,{key:'ArrowRight',target:canvas,currentTarget:canvas,preventDefault(){prevented++}});assert.notEqual(h.boundaryPath(),original);assert.equal(prevented,1);
  await h.click('Ganzes Revier anzeigen');const svg=h.surface();await h.call(propsOf(svg).onPointerDown,{clientX:120,clientY:240,pointerId:3,button:0,isPrimary:true,currentTarget:svg});await h.call(propsOf(h.surface()).onPointerMove,{clientX:180,clientY:270,pointerId:3,currentTarget:h.surface()});await h.call(propsOf(h.surface()).onPointerUp,{clientX:180,clientY:270,pointerId:3,currentTarget:h.surface()});assert.notEqual(h.boundaryPath(),original);
  await h.click('Ganzes Revier anzeigen');assert.equal(h.boundaryPath(),original);assert.equal(h.images().length,0);assert.equal(h.created.length,0);
});
test('Nearby records cluster once and layer switches reveal current entries without duplicate labels',async t=>{
  const h=await fixture(t);assert.equal(h.container.querySelectorAll('button.marker').length,1);await h.click('3 Einträge an diesem Ort anzeigen');
  const selected=h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');assert.equal(selected.querySelectorAll('article').length,3);assert.match(selected.textContent,/Synthetische Hütte/);assert.match(selected.textContent,/Synthetischer Sitz/);assert.match(selected.textContent,/Reh · 2/);assert.match(selected.textContent,/Private Testbeobachtung/);
  await h.click('Kartenwerkzeuge');
  const field=(label,count)=>{
    const matches=[...h.container.querySelectorAll('aside[aria-label="Kartenwerkzeuge"] label span[data-revier-layer-label]')].filter(node=>node.textContent.trim()===label);
    assert.equal(matches.length,1,label);
    const row=matches[0].closest('label');
    assert.equal(row.querySelector('[data-revier-layer-count]').textContent.trim(),String(count));
    return row.querySelector(':scope > input[type="checkbox"]');
  };
  assert.equal(h.container.querySelectorAll('aside[aria-label="Kartenwerkzeuge"] input[type="checkbox"]').length,4);
  await h.call(propsOf(field('Einrichtungen',2)).onChange,{target:{checked:false}});assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null);assert.equal(h.container.querySelectorAll('button.marker').length,1);assert.ok(h.button('Reh anzeigen'));
  await h.call(propsOf(field('Sichtungen',1)).onChange,{target:{checked:false}});assert.equal(h.container.querySelectorAll('button.marker').length,0);
});
test('Compound boundaries retain all parts and holes on the same tile projection with source credit',async t=>{
  const boundary={type:'MultiPolygon',coordinates:[[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]],[[8.002,47.002],[8.004,47.002],[8.004,47.004],[8.002,47.004],[8.002,47.002]]],[[[8.02,47],[8.03,47],[8.03,47.01],[8.02,47.01],[8.02,47]]]]};
  const source={sourceId:'ch-lu-jagdrevx-20241003',featureId:'12',datasetDate:'2024-10-03',fetchedAt:'2026-11-28T12:00:00.000Z',changed:false};
  const h=await fixture(t,{territory:territory({country:'CH',region:'LU',boundary,boundarySource:source})});
  assert.equal((h.boundaryPath().match(/M/g)||[]).length,3);assert.equal((h.boundaryPath().match(/Z/g)||[]).length,3);assert.equal(h.container.querySelector('path.boundary').getAttribute('fill-rule'),'evenodd');
  assert.match(h.container.querySelector('footer').textContent,/rawi Kanton Luzern/);await h.click('Kartenhintergrund laden');assert.match(h.container.querySelector('footer').textContent,/swisstopo.*rawi Kanton Luzern/);assert.equal((h.boundaryPath().match(/M/g)||[]).length,3);
});
test('Without a boundary existing entries frame their real location while the UI still reports no territory line',async t=>{
  const h=await fixture(t,{territory:territory({boundary:null})});assert.equal(h.boundaryPath(),'');assert.match(h.container.textContent,/Noch keine Reviergrenze/);assert.equal(h.images().length,0);assert.ok(h.button('3 Einträge an diesem Ort anzeigen'));
  await h.click('Kartenhintergrund laden');assert.ok(h.images().length);assert.ok(h.hrefs().every(url=>new URL(url).pathname.includes('/3857/15/')));
  await h.click('Karte vergrössern');assert.ok(h.hrefs().every(url=>new URL(url).pathname.includes('/3857/16/')));await h.click('Ganzes Revier anzeigen');assert.ok(h.hrefs().every(url=>new URL(url).pathname.includes('/3857/15/')));assert.equal(h.created.length,0);
});
test('An obsolete tile error cannot contaminate a replacement scope or cause retry requests',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');const oldError=propsOf(h.images()[0]).onError;
  await h.render({scopeKey:'replacement'});await h.click('Kartenhintergrund laden');const current=h.hrefs();await h.call(oldError);assert.doesNotMatch(h.container.textContent,/teilweise nicht verfügbar/);assert.deepEqual(h.hrefs(),current);
  await h.call(propsOf(h.images()[0]).onError);assert.match(h.container.textContent,/teilweise nicht verfügbar/);assert.deepEqual(h.hrefs(),current);assert.equal(h.requests.length,0);
});
test('A late tile error after explicitly disabling the background cannot label the local boundary as failed',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');const oldError=propsOf(h.images()[0]).onError;
  await h.click('Kartenebenen');await h.click('Kartenhintergrund ausschalten');await h.call(oldError);
  assert.equal(h.images().length,0);assert.match(h.container.textContent,/Grenzkarte · kein Luftbild/);assert.doesNotMatch(h.container.textContent,/teilweise nicht verfügbar/);
});
test('Plus only enters placement; an explicit chosen point prepares one form and never saves or locates',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');assert.equal(h.created.length,0);assert.match(h.container.textContent,/Ort auf der Karte wählen/);await h.click('Mittelpunkt wählen');assert.equal(h.created.length,1);assert.equal(h.created[0].length,2);assert.ok(h.created[0].every(Number.isFinite));assert.equal(h.container.querySelector('[role="status"]'),null);assert.equal(h.requests.length,0);assert.equal(h.geolocation.length,0);
});
test('An explicit map tap prepares its inverse-projected point; dragging and cancelled pointers never create entries',async t=>{
  const h=await fixture(t);await h.click('Neuen Eintrag auf der Karte anlegen');const svg=h.surface(),send=(type,event)=>h.call(propsOf(h.surface())[type],{clientX:100,clientY:200,pointerId:4,button:0,isPrimary:true,currentTarget:h.surface(),...event});
  await send('onPointerDown',{isPrimary:false});await send('onPointerUp');assert.equal(h.created.length,0);
  await send('onPointerDown');await send('onPointerMove',{clientX:180,clientY:260});await send('onPointerUp',{clientX:180,clientY:260});assert.equal(h.created.length,0);
  await send('onPointerDown');await send('onPointerCancel');await send('onPointerUp');assert.equal(h.created.length,0);
  await h.click('Ganzes Revier anzeigen');await send('onPointerDown');await send('onPointerUp');assert.equal(h.created.length,1);
  const math=createLoader()('lib/revier-map-view.js'),view=math.fitRevierMapView(h.props.territory.boundary,{width:390,height:640},72),expected=math.revierMapViewportToPoint(view,{width:390,height:640},[100,200]);
  assert.ok(Math.abs(h.created[0][0]-expected[0])<1e-9);assert.ok(Math.abs(h.created[0][1]-expected[1])<1e-9);assert.equal(h.requests.length,0);assert.equal(h.geolocation.length,0);assert.ok(svg);
});
test('Pending placement is single-flight; a refused or failed navigation stays explicit and can be retried',async t=>{
  const task=deferred(),positions=[];let reply=task.promise;const h=await fixture(t,{onCreateAt:point=>{positions.push(point);return reply}});await h.click('Neuen Eintrag auf der Karte anlegen');const choose=propsOf(h.button('Mittelpunkt wählen')).onClick;
  await h.call(()=>{choose();choose()});assert.equal(positions.length,1);assert.equal(h.button('Mittelpunkt wählen').disabled,true);assert.match(h.container.textContent,/wird vorbereitet/);
  await h.call(()=>task.resolve(false));assert.match(h.container.textContent,/konnte nicht geöffnet werden/);assert.equal(h.button('Mittelpunkt wählen').disabled,false);
  reply=Promise.reject(new Error('Synthetic failed navigation'));await h.click('Mittelpunkt wählen');assert.equal(positions.length,2);assert.match(h.container.textContent,/konnte nicht geöffnet werden/);
  reply=true;await h.click('Mittelpunkt wählen');assert.equal(positions.length,3);assert.equal(h.container.querySelector('[role="status"]'),null);
});
test('A late failed placement cannot change the successor account or reopen its local permission',async t=>{
  const task=deferred();const h=await fixture(t,{onCreateAt:()=>task.promise});await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');await h.render({accountKey:OTHER,scopeKey:'new-scope'});await h.call(()=>task.reject(new Error('Old operation')));assert.equal(h.images().length,0);assert.ok(h.button('Kartenhintergrund laden'));assert.doesNotMatch(h.container.textContent,/konnte nicht geöffnet werden|wird vorbereitet/);
});
test('Resize observation is cleaned up and never restores previous tile permission after a scope change',async t=>{
  const h=await fixture(t);await h.resize(800,900);assert.equal(h.surface().getAttribute('viewBox'),'0 0 800 900');await h.click('Kartenhintergrund laden');assert.ok(h.images().length<=32);
  const old=h.observers.filter(item=>!item.disconnected)[0];await h.render({scopeKey:'changed-hash'});assert.equal(old.disconnected,true);await h.call(()=>old.callback());assert.equal(h.images().length,0);assert.ok(h.button('Kartenhintergrund laden'));await h.unmount();assert.ok(h.observers.every(observer=>observer.disconnected));
});

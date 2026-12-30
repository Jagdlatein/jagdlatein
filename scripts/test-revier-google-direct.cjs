// Real Main/Canvas/Google adapter + effects and synthetic SDK only. JSDOM does
// not load resources; account/catalogue responses are isolated own-API doubles.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',KEY='AIza'+'D'.repeat(35),ROUTE='/mein-revier?ansicht=karte';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const wrap=component=>({__esModule:true,default:component});
const territory=(extra={})=>({id:'synthetic',name:'Privates synthetisches Revier',country:'CH',region:'SG',boundary:{type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]},facilities:[],observations:[],...extra});
function sdkDouble(document){
  const maps=[],layers=[],listeners=[],geocodes=[];
  class Events{constructor(){this.listeners=[]}addListener(name,handler){const item={name,handler,removed:false,remove(){this.removed=true}};this.listeners.push(item);listeners.push(item);return item}}
  class MapDouble extends Events{constructor(host,options){super();this.options={...options};this.center=options.center;this.zoom=options.zoom;maps.push(this);const node=document.createElement('span');node.dataset.syntheticGoogle='';host.append(node)}getCenter(){return{lng:()=>this.center.lng,lat:()=>this.center.lat}}getZoom(){return this.zoom}setCenter(value){this.center=value}setZoom(value){this.zoom=value}setOptions(value){Object.assign(this.options,value)}}
  class DataDouble extends Events{constructor({map}){super();this.map=map;this.features=new Map();this.addCalls=0;layers.push(this)}forEach(fn){for(const item of [...this.features.values()])fn(item)}remove(item){this.features.delete(item.getId())}setMap(value){this.map=value}setStyle(fn){this.style=fn}addGeoJson(value){this.addCalls++;for(const raw of value.features){const item=structuredClone(raw);this.features.set(item.id,{getId:()=>item.id,getProperty:key=>item.properties[key],data:item})}}getFeatureById(id){return this.features.get(id)}}
  class GeocoderDouble{geocode(request){const job={request,...deferred()};geocodes.push(job);return job.promise}}
  return{namespace:{Map:MapDouble,Data:DataDouble,Geocoder:GeocoderDouble,SymbolPath:{CIRCLE:'CIRCLE'}},maps,layers,listeners,geocodes};
}
async function fixture(t,{main=false,configuration={enabled:'true',apiKey:KEY},initial={},ready=true,beforeEffects,permission,expectedLocationRequests=0,catalogues=false,boundaryWait=null}={}){
  const dom=new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>',{url:`https://example.invalid${ROUTE}`,pretendToBeVisual:true});
  const descriptors=new Map(),external=[],requests=[],storage=[],location=[],created=[],errors=[],timers=new Set(),sdk=sdkDouble(dom.window.document);
  let disposed=false,probe=beforeEffects;
  const router={isReady:ready,pathname:'/mein-revier',asPath:ROUTE,query:{ansicht:'karte'},push(){throw Error('No automatic navigation')}};
  dom.window.scrollTo=()=>{};
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){return this.classList.contains('canvas')?{left:0,top:0,width:390,height:640,right:390,bottom:640}:{left:0,top:0,width:0,height:0,right:0,bottom:0}};
  const consentReads=[],consentWrites=[],consentKey=/^jagdlatein:revier-weather-auto:v1:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const denyStorage=operation=>{storage.push(operation);throw Error('No persistent map choice')};
  // Only the account-scoped Boolean lookup is allowed; this fixture explicitly keeps weather off.
  const consentStorage=new Proxy({getItem(key){if(typeof key!=='string'||!consentKey.test(key))return denyStorage('localStorage.getItem');const value='0';consentReads.push({key,value});return value}},{get(target,method){if(method==='getItem')return target.getItem;if(['setItem','removeItem','clear'].includes(method))return(...args)=>{consentWrites.push([method,...args]);return denyStorage('localStorage.'+method)};return denyStorage('localStorage.'+String(method))},set(_target,key){consentWrites.push(['set',key]);return denyStorage('localStorage.set')},defineProperty(_target,key){consentWrites.push(['defineProperty',key]);return denyStorage('localStorage.defineProperty')},deleteProperty(_target,key){consentWrites.push(['deleteProperty',key]);return denyStorage('localStorage.deleteProperty')}});
  Object.defineProperty(dom.window,'localStorage',{get(){return consentStorage}});
  Object.defineProperty(dom.window,'sessionStorage',{get(){return denyStorage('sessionStorage')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(success,error,options){location.push({success,error,options});if(!expectedLocationRequests)throw Error('No automatic GPS')},watchPosition(){throw Error('No tracking')}}});
  if(permission)Object.defineProperty(dom.window.navigator,'permissions',{value:{query:permission}});
  dom.window.setTimeout=(callback,delay)=>{const job={callback,delay};timers.add(job);return job};dom.window.clearTimeout=job=>timers.delete(job);
  const fetcher=(url,options={})=>{
    if(url==='/api/account/revier'){assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.ok(!options.method||options.method==='GET');const job={url,options,...deferred()};requests.push(job);options.signal?.addEventListener('abort',()=>job.reject(Object.assign(Error('Synthetic abort'),{name:'AbortError'})),{once:true});return job.promise}
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){
      requests.push({url,options});const query=new URL(url,'https://example.invalid').searchParams;assert.deepEqual([...query.keys()],['country','region','mode']);
      if(catalogues){
        const catalogLoad=createLoader(),source=catalogLoad('lib/revier-boundary-sources.js').getRevierBoundarySource(query.get('country'),query.get('region'));assert.ok(source);
        const lu=source.region==='LU',tg=source.region==='TG',sh=source.region==='SH',so=source.region==='SO',ag=source.region==='AG',v=source.country==='AT'&&source.region==='V',wesel=source.country==='DE'&&source.region==='NW',[x,y]=source.region==='ZH'?[8.5,47.3]:lu?[8.2,47.05]:tg?[9.1,47.55]:sh?[8.55,47.7]:so?[7.6,47.2]:ag?[8.1,47.4]:v?[9.7,47.2]:source.region==='BE'?[7.4,46.9]:[6.6,51.6],stamp=source.region==='ZH'?'2026-12-03T16:00:00.000Z':'2026-11-30T00:00:00.000Z',uuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',bbox=[x,y,x+.01,y+.01];
        // SO and ZH use published identities with synthetic coordinates only.
        const feature={type:'Feature',...(wesel?{id:1}:ag?{id:100}:v?{id:'reviere.1',geometry_name:'the_geom',bbox}:sh?{id:'sh.administrative_einteilungen.jagdreviere.'+uuid,bbox}:so?{id:'ch.so.awjf.jagdreviere.1',bbox}:{}),geometry:{type:'Polygon',coordinates:[[[x,y],[x+.01,y],[x+.01,y+.01],[x,y+.01],[x,y]]]},properties:lu?{OBJECTID:100,REV_NR:1,STATUS:'0',REV_NAME:'Synthetic LU'}:ag?{OBJECTID:100,NUMMER:1,NAME:'Biberstein'}:v?{reviere_:1,reviere_id:1,art_neu:'EJ Synthetic V',gemeinde:'Synthetic municipality'}:tg?{ogc_fid:'100',irnummer:'1',rname:'Synthetic TG'}:sh?{uuid,name:'Synthetic SH',nummer:'1'}:so?{nummer:1,aname:'Grenchen-Nord'}:wesel?{name_jagdbezirk:'Synthetic NW',nr_jagdbezirk:'S1'}:{revnr:1,reviername:'Aesch',jagdbeznr:1,jagdbezirk:'Amt'}};
        const raw=v?{type:'FeatureCollection',features:[feature],totalFeatures:1,numberMatched:1,numberReturned:1,timeStamp:stamp,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::4326'}},bbox}:{type:'FeatureCollection',features:[feature],...(tg?{name:'jagdreviere_Layer'}:sh||so?{bbox}:{}),...(lu||ag||sh||so?{}:{numberMatched:1,...(wesel?{numberReturned:1}:{})})};
        const synthetic=require('./helpers/german-boundary-fixture.cjs').germanFixtureCatalog(source,feature.geometry,stamp)||require('./helpers/german-boundary-fixture.cjs').stGallenFixtureCatalog(source,feature.geometry,stamp)||require('./helpers/german-boundary-fixture.cjs').bernFixtureCatalog(source,feature.geometry,stamp);const catalog=synthetic||catalogLoad('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw,stamp,source,lu||ag?{count:1,objectIdFieldName:'OBJECTID',objectIds:[100]}:tg||sh||so||v?{count:1}:null),body=catalogLoad('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalog,{country:source.country,region:source.region});assert.ok(body);
        const response=()=>Response.json({...body,accountKey:ACCOUNT});return boundaryWait?boundaryWait.promise.then(response):Promise.resolve(response());
      }
      return Promise.resolve(Response.json({message:'Synthetic unavailable catalogue'},{status:503}));
    }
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
  t.after(async()=>{try{await unmount();assert.equal(external.length,0);assert.equal(storage.length,0);assert.ok(consentReads.every(item=>consentKey.test(item.key)&&item.value==='0'));assert.equal(consentWrites.length,0);assert.equal(requests.filter(item=>item.url==='/api/revier/weather').length,0);assert.equal(location.length,expectedLocationRequests);assert.equal(created.length,0);assert.ok(sdk.listeners.every(item=>item.removed));assert.equal(requests.filter(item=>item.options?.method&&item.options.method!=='GET').length,0);assert.equal(errors.filter(value=>/unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length,0)}finally{console.error=originalError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render({},beforeEffects);assert.equal(requests.filter(item=>item.url==='/api/revier/weather').length,0,'An explicit off preference never starts automatic weather');return{container,window:dom.window,sdk,router,requests,external,created,location,consentReads,consentWrites,scripts,images,button,click,act,render,finish,unmount,account,get props(){return values}};
}

const placeResult=(label='Berlin, Deutschland',country='DE',lon=13.405,lat=52.52)=>({formatted_address:label,address_components:[{types:['country','political'],short_name:country}],geometry:{location:{lng:()=>lon,lat:()=>lat}}});
const {openLegend,legendPicker}=require('./helpers/revier-legend.cjs');
const typePlace=(h,value)=>h.act(()=>propsOf(h.container.querySelector('#revier-place-query')).onChange({target:{value}}));
const submitPlace=h=>h.act(()=>h.container.querySelector('[aria-label="Ortssuche"] form').dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true})));

test('Town search sends nothing while typing and only explicit selection centres the existing Google map',async t=>{
  const h=await fixture(t);assert.ok(h.consentReads.length>0);assert.ok(h.consentReads.every(item=>item.value==='0'));assert.equal(h.consentWrites.length,0);await h.finish();const before={...h.sdk.maps[0].center},original=structuredClone(h.props.territory);await h.click('Ort suchen');
  assert.equal(h.window.document.activeElement,h.container.querySelector('#revier-place-query'));await typePlace(h,'Berlin');assert.equal(h.sdk.geocodes.length,0);await submitPlace(h);assert.equal(h.sdk.geocodes.length,1);
  assert.equal(h.sdk.geocodes[0].request.address,'Berlin');assert.equal(h.sdk.geocodes[0].request.region,'ch');assert.equal(h.sdk.geocodes[0].request.componentRestrictions,undefined);
  await h.act(()=>h.sdk.geocodes[0].resolve({results:[placeResult()]}));assert.deepEqual(h.sdk.maps[0].center,before);assert.ok(h.container.querySelector('[aria-label="Gefundene Orte"]'));assert.match(h.container.querySelector('[aria-label="Ortssuche"]').textContent,/Google Maps/);
  await h.click('Berlin, Deutschland');assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'),null);assert.ok(Math.abs(h.sdk.maps[0].center.lng-13.405)<1e-10);assert.ok(Math.abs(h.sdk.maps[0].center.lat-52.52)<1e-10);assert.equal(h.sdk.maps[0].zoom,13);assert.deepEqual(h.props.territory,original);assert.equal(h.window.location.search,'?ansicht=karte');assert.equal(h.window.document.activeElement,h.button('Ort suchen'));
});

test('All released catalogues load from an SG map without adoption and same feature IDs stay independent',async t=>{
  const h=await fixture(t,{catalogues:true,initial:{territory:territory({boundary:null}),showAllAvailableBoundaries:true}});await h.finish();for(let index=0;index<4;index++)await h.act();const calls=h.requests.filter(item=>item.url.startsWith('/api/revier/boundaries?'));assert.equal(calls.length,28,'StrictMode mounts, cleans up and remounts each of the fourteen catalogue requests');const regions=calls.map(item=>new URL(item.url,'https://example.invalid').searchParams.get('region'));assert.deepEqual(new Set(regions),new Set(['ZH','LU','NW','TG','SH','SO','AG','V','NI','RP','SG','HE','SN','BE']));for(const region of ['ZH','LU','NW','TG','SH','SO','AG','V','NI','RP','SG','HE','SN','BE'])assert.equal(regions.filter(value=>value===region).length,2);assert.ok(calls.slice(0,11).every(item=>item.options.signal.aborted),'The first StrictMode owner releases its requests');assert.equal(calls[11].options.signal.aborted,true,'The added HE request belongs to the same retired first owner');assert.equal(calls[12].options.signal.aborted,true,'The added SN request belongs to the same retired first owner');assert.equal(calls[13].options.signal.aborted,true,'The added Bern request belongs to the same retired first owner');await h.render();assert.equal(h.requests.filter(item=>item.url.startsWith('/api/revier/boundaries?')).length,28,'An unchanged owner must retain its completed catalogues');
  assert.equal(h.props.territory.boundary,null);const select=await openLegend(h);assert.equal(select.options.length,135);assert.equal(new Set([...select.options].slice(1).map(item=>item.value)).size,134);assert.match(h.container.querySelector('footer').textContent,/14 Quellen/);assert.match(h.container.textContent,/Keine vollständige DACH-Abdeckung/);
  for(const source of createLoader()('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES.filter(source=>source.region!=='HE'))assert.ok([...select.options].some(option=>option.value===`official:${source.id}:1`),'Source ID namespaces preserve identical feature IDs');
  assert.deepEqual([...select.options].map(option=>option.value).filter(value=>value.startsWith('official:de-he-gross-gerau-jagdbezirke-20260914:')),createLoader()('lib/revier-hessen-catalogue.js').HESSEN_GG_CATALOGUE.map(entry=>'official:de-he-gross-gerau-jagdbezirke-20260914:'+entry.id));
  assert.deepEqual([...select.options].map(option=>option.value).filter(value=>value.startsWith('official:de-sn-chemnitz-jagdbezirke-20260917:')),createLoader()('lib/revier-chemnitz-catalogue.js').CHEMNITZ_CATALOGUE.toSorted((a,b)=>(a.kind==='territory'?0:1)-(b.kind==='territory'?0:1)).map(entry=>'official:de-sn-chemnitz-jagdbezirke-20260917:'+entry.id));
  await h.click('Kartenlegende schliessen');await h.click('Kartenwerkzeuge');
  assert.equal(h.container.querySelector('aside[aria-label="Kartenwerkzeuge"] select'),null);assert.equal(legendPicker(h),null);assert.equal(select.isConnected,false);
  await h.click('Alle Grenzen anzeigen');await h.act();const layer=h.sdk.layers[0];assert.equal([...layer.features.values()].filter(item=>item.data.properties.role==='official').length,117);assert.equal([...layer.features.values()].filter(item=>item.data.properties.role==='reference').length,17);const count=layer.addCalls;await h.click('Kartenwerkzeuge');await h.act(()=>{h.sdk.maps[0].center={lng:h.sdk.maps[0].center.lng+.000001,lat:h.sdk.maps[0].center.lat};h.sdk.maps[0].listeners.find(item=>item.name==='idle').handler()});assert.equal(layer.addCalls,count,'Panning inside the same visible feature set must not rebuild hundreds of complete polygon rings');assert.equal(h.props.territory.boundary,null);
});

test('Choosing the TG layer keeps its metadata date and unconfirmed boundary-period warning visible before closed source details',async t=>{
  const h=await fixture(t,{catalogues:true,initial:{territory:territory({boundary:null}),showAllAvailableBoundaries:true}});await h.finish();for(let index=0;index<4;index++)await h.act();
  const original=structuredClone(h.props.territory),calls=h.requests.length;assert.match(h.container.querySelector('footer').textContent,/Kanton Thurgau[^.]*Metadatenstand 2026-01-06/);
  const select=await openLegend(h),value='official:ch-tg-jagdreviere-20260106:1';assert.ok([...select.options].some(option=>option.value===value));await h.act(()=>propsOf(select).onChange({target:{value}}));
  const panel=h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');assert.ok(panel);assert.match(panel.textContent,/Synthetic TG/);assert.match(panel.textContent,/Kanton Thurgau, Jagd- und Fischereiverwaltung/);
  const warning=[...panel.querySelectorAll('p')].find(node=>node.textContent.includes('Das Datum betrifft die Katalogangaben.')),details=panel.querySelector('details');assert.ok(warning);assert.match(warning.textContent,/Stand der Grenzlinien und die Geltung für die aktuelle Pachtperiode sind nicht bestätigt/);assert.equal(warning.closest('details'),null);assert.ok(details);assert.equal(details.open,false);assert.ok(warning.compareDocumentPosition(details)&h.window.Node.DOCUMENT_POSITION_FOLLOWING,'The material date limitation appears before the collapsed supplementary sources');assert.match(details.textContent,/Metadatenstand 2026-01-06/);
  assert.deepEqual(h.props.territory,original);assert.equal(h.requests.length,calls,'Viewing a source object does not fetch or save a territory');assert.equal(h.window.location.pathname+h.window.location.search,ROUTE);assert.equal(legendPicker(h),null);assert.equal(select.isConnected,false);
});

test('A competing weather panel retires the old town request and reopening starts a clean form',async t=>{
  const h=await fixture(t);await h.finish();await h.click('Ort suchen');await typePlace(h,'Berlin');await submitPlace(h);const old=h.sdk.geocodes[0];await h.click('Wind & Wetter');assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'),null);assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));
  await h.click('Ort suchen');assert.equal(h.container.querySelector('#revier-place-query').value,'');assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);await h.act(()=>old.resolve({results:[placeResult()]}));assert.equal(h.container.querySelector('[aria-label="Gefundene Orte"]'),null);await typePlace(h,'Innsbruck');await submitPlace(h);assert.equal(h.sdk.geocodes.length,2);
});

test('Catalogue reads finish during an external entry form and remain visible after it closes',async t=>{
  const wait=deferred(),h=await fixture(t,{catalogues:true,boundaryWait:wait,initial:{showAllAvailableBoundaries:true}});await h.finish();assert.equal(h.requests.filter(item=>item.url.startsWith('/api/revier/boundaries?')).length,28);
  await h.render({externalPanelOpen:true});await h.act(()=>wait.resolve());for(let index=0;index<3;index++)await h.act();assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapPanelOpen,'true');
  await h.render({externalPanelOpen:false});const select=await openLegend(h);assert.equal(select.options.length,135);assert.match(h.container.querySelector('footer').textContent,/14 Quellen/);
  await h.click('Kartenlegende schliessen');await h.click('Kartenwerkzeuge');assert.doesNotMatch(h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]').textContent,/Amtliche Grenzen werden geladen/);assert.equal(h.requests.filter(item=>item.url.startsWith('/api/revier/boundaries?')).length,28,'Finishing the allowed read needs no additional request');
});

test('Retained town open/close actions cannot replace a newer panel or edited query',async t=>{
  const h=await fixture(t);await h.finish();const oldOpen=propsOf(h.button('Ort suchen')).onClick;await h.click('Wind & Wetter');await h.act(oldOpen);assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'),null);assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));
  await h.click('Ort suchen');const oldClose=propsOf(h.button('Ortssuche schliessen')).onClick;await typePlace(h,'Valens');await h.act(oldClose);assert.equal(h.container.querySelector('#revier-place-query').value,'Valens');await h.click('Ortssuche schliessen');assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'),null);
});

test('Ready town choices cannot move the camera after another map panel is opened',async t=>{
  const h=await fixture(t);await h.finish();await h.click('Ort suchen');await typePlace(h,'Berlin');await submitPlace(h);await h.act(()=>h.sdk.geocodes[0].resolve({results:[placeResult()]}));const oldChoose=propsOf(h.button('Berlin, Deutschland')).onClick,before={...h.sdk.maps[0].center};await h.click('Kartenebenen');await h.act(oldChoose);assert.deepEqual(h.sdk.maps[0].center,before);assert.ok(h.container.querySelector('[aria-label="Kartenebenen"]'));assert.equal(h.container.querySelector('[aria-label="Ortssuche"]'),null);
});

test('Immediate old Google events cannot replace the town form before child props catch up',async t=>{
  const h=await fixture(t,{initial:{territory:territory({facilities:[{id:'seat',type:'hochsitz',name:'Synthetic seat',note:'',position:[8.005,47.005]}]})}});await h.finish();const before={...h.sdk.maps[0].center},map=h.sdk.maps[0],layer=h.sdk.layers[0],feature=layer.getFeatureById('p0'),oldClick=layer.listeners.find(item=>item.name==='click').handler,oldIdle=map.listeners.find(item=>item.name==='idle').handler;
  assert.ok(feature);const open=propsOf(h.button('Ort suchen')).onClick;await h.act(()=>{open();oldClick({feature,stop(){}});map.center={lng:9,lat:48};oldIdle()});assert.ok(h.container.querySelector('[aria-label="Ortssuche"]'));assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null);await h.click('Ortssuche schliessen');assert.deepEqual(map.center,before);
});

for(const clustered of [false,true])test(`Replacing a ${clustered?'cluster member':'single entry'} at the same coordinates retires its old Google feature`,async t=>{
  const seat=id=>({id,type:'hochsitz',name:`Synthetic ${id}`,note:'',position:[8.005,47.005]});
  const h=await fixture(t,{initial:{territory:territory({facilities:[seat('old-seat'),...(clustered?[seat('retained-seat')]:[])]})}});await h.finish();
  const layer=h.sdk.layers[0],oldFeature=layer.getFeatureById('p0'),click=layer.listeners.find(item=>item.name==='click').handler,count=layer.addCalls;assert.ok(oldFeature);
  await h.render({territory:{...h.props.territory,facilities:[seat('new-seat'),...(clustered?[seat('retained-seat')]:[])]}},()=>click({feature:oldFeature,stop(){}}));
  assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null,'Old feature is blocked before passive drawing');assert.ok(layer.addCalls>count);assert.notEqual(layer.getFeatureById('p0'),oldFeature);
  await h.act(()=>click({feature:oldFeature,stop(){}}));assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null);
  await h.act(()=>click({feature:layer.getFeatureById('p0'),stop(){}}));const panel=h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');assert.ok(panel);assert.match(panel.textContent,/Synthetic new-seat/);assert.doesNotMatch(panel.textContent,/Synthetic old-seat/);assert.equal(JSON.stringify([...layer.features.values()].map(item=>item.data)).includes('new-seat'),false,'Private membership never enters SDK GeoJSON');
});

test('Existing granted location permission allows one initial foreground position in StrictMode',async t=>{
  let checks=0;const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>{checks++;return Promise.resolve({state:'granted'})},expectedLocationRequests:1});await h.finish();assert.ok(checks>=1);assert.equal(h.location.length,1);assert.deepEqual(h.location[0].options,{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
  await h.act(()=>h.location[0].success({coords:{longitude:8.5,latitude:47.2,accuracy:15},timestamp:Date.now()}));assert.deepEqual(h.sdk.maps[0].center,{lng:8.5,lat:47.2});assert.equal(h.sdk.maps[0].zoom,16);assert.ok(h.container.querySelector('[aria-label^="Dein einmalig bestimmter Standort"]'));await h.render();assert.equal(h.location.length,1);
});

for(const state of ['prompt','denied'])test(`Initial location permission ${state} never starts GPS or requests a new permission`,async t=>{
  const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>Promise.resolve({state})});await h.finish();await h.render();assert.equal(h.location.length,0);assert.equal(h.container.querySelector('[aria-label^="Dein einmalig bestimmter Standort"]'),null);
});

test('An explicit failed GPS action consumes an older permission probe instead of retrying automatically',async t=>{
  const pending=deferred();const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>pending.promise,expectedLocationRequests:1});await h.finish();await h.click('Mein Standort anzeigen');assert.equal(h.location.length,1);await h.act(()=>h.location[0].error({code:1}));await h.act(()=>pending.resolve({state:'granted'}));assert.equal(h.location.length,1);assert.match(h.container.textContent,/Standortzugriff wurde abgelehnt/);
});

for(const blocker of ['externalPanelOpen','disabled'])test(`Closing a newer ${blocker} never restarts an unfinished initial location probe`,async t=>{
  let checks=0;const pending=deferred();const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>{checks++;return pending.promise}});await h.finish();assert.equal(checks,1);
  await h.render({[blocker]:true});await h.render({[blocker]:false});assert.equal(checks,1,'A newer interaction consumes the initial probe, even while it is unresolved');await h.act(()=>pending.resolve({state:'granted'}));assert.equal(h.location.length,0);assert.equal(checks,1);await h.render();assert.equal(checks,1);
});

test('A late initial permission probe never overrides a newer town-search intent',async t=>{
  const pending=deferred();const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>pending.promise});await h.finish();await h.click('Ort suchen');await h.act(()=>pending.resolve({state:'granted'}));assert.equal(h.location.length,0);assert.ok(h.container.querySelector('[aria-label="Ortssuche"]'));
});

test('A late granted-location callback cannot undo a newer manual camera movement',async t=>{
  const h=await fixture(t,{initial:{autoLocateGranted:true},permission:()=>Promise.resolve({state:'granted'}),expectedLocationRequests:1});await h.finish();await h.click('Karte vergrössern');const before={...h.sdk.maps[0].center},zoom=h.sdk.maps[0].zoom;await h.act(()=>h.location[0].success({coords:{longitude:8.5,latitude:47.2,accuracy:15},timestamp:Date.now()}));assert.deepEqual(h.sdk.maps[0].center,before);assert.equal(h.sdk.maps[0].zoom,zoom);
});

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

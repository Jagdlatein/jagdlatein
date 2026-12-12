// Real Main/Canvas/Google adapter + effects and synthetic SDK only. JSDOM does
// not load resources; account/catalogue responses are isolated own-API doubles.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./project-module.cjs');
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
async function fixture(t,{main=false,componentName='components/RevierMapCanvas.js',componentFactory=null,configuration={enabled:'true',apiKey:KEY},initial={},ready=true,beforeEffects,permission,expectedLocationRequests=0,catalogues=false,boundaryWait=null}={}){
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
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries/kaernten?')){const job={url,options,...deferred()};requests.push(job);return job.promise;}
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){const k=new URL(url,'https://example.invalid').searchParams;if(k.get('country')==='AT'&&k.get('region')==='K'){const job={url,options,...deferred()};requests.push(job);return job.promise;}
      requests.push({url,options});const query=new URL(url,'https://example.invalid').searchParams;assert.deepEqual([...query.keys()],['country','region','mode']);
      if(catalogues){
        const catalogLoad=createLoader(),source=catalogLoad('lib/revier-boundary-sources.js').getRevierBoundarySource(query.get('country'),query.get('region'));assert.ok(source);
        const lu=source.region==='LU',tg=source.region==='TG',sh=source.region==='SH',so=source.region==='SO',ag=source.region==='AG',v=source.country==='AT'&&source.region==='V',wesel=source.country==='DE'&&source.region==='NW',[x,y]=source.region==='ZH'?[8.5,47.3]:lu?[8.2,47.05]:tg?[9.1,47.55]:sh?[8.55,47.7]:so?[7.6,47.2]:ag?[8.1,47.4]:v?[9.7,47.2]:source.region==='BE'?[7.4,46.9]:[6.6,51.6],stamp='2026-11-30T00:00:00.000Z',uuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',bbox=[x,y,x+.01,y+.01];
        // SO uses the published number/name pair with synthetic coordinates only.
        const feature={type:'Feature',...(wesel?{id:1}:ag?{id:100}:v?{id:'reviere.1',geometry_name:'the_geom',bbox}:sh?{id:'sh.administrative_einteilungen.jagdreviere.'+uuid,bbox}:so?{id:'ch.so.awjf.jagdreviere.1',bbox}:{}),geometry:{type:'Polygon',coordinates:[[[x,y],[x+.01,y],[x+.01,y+.01],[x,y+.01],[x,y]]]},properties:lu?{OBJECTID:100,REV_NR:1,STATUS:'0',REV_NAME:'Synthetic LU'}:ag?{OBJECTID:100,NUMMER:1,NAME:'Biberstein'}:v?{reviere_:1,reviere_id:1,art_neu:'EJ Synthetic V',gemeinde:'Synthetic municipality'}:tg?{ogc_fid:'100',irnummer:'1',rname:'Synthetic TG'}:sh?{uuid,name:'Synthetic SH',nummer:'1'}:so?{nummer:1,aname:'Grenchen-Nord'}:wesel?{name_jagdbezirk:'Synthetic NW',nr_jagdbezirk:'S1'}:{revnr:1,reviername:'Synthetic ZH'}};
        const raw=v?{type:'FeatureCollection',features:[feature],totalFeatures:1,numberMatched:1,numberReturned:1,timeStamp:stamp,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::4326'}},bbox}:{type:'FeatureCollection',features:[feature],...(tg?{name:'jagdreviere_Layer'}:sh||so?{bbox}:{}),...(lu||ag||sh||so?{}:{numberMatched:1,...(wesel?{numberReturned:1}:{})})};
        const synthetic=require('./german-boundary-fixture.cjs').germanFixtureCatalog(source,feature.geometry,stamp)||require('./german-boundary-fixture.cjs').stGallenFixtureCatalog(source,feature.geometry,stamp)||require('./german-boundary-fixture.cjs').bernFixtureCatalog(source,feature.geometry,stamp);const catalog=synthetic||catalogLoad('lib/revier-boundaries-server.js').parseOfficialBoundaries(raw,stamp,source,lu||ag?{count:1,objectIdFieldName:'OBJECTID',objectIds:[100]}:tg||sh||so||v?{count:1}:null),body=catalogLoad('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(catalog,{country:source.country,region:source.region});assert.ok(body);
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
  const Component=componentFactory?componentFactory(loader):loader(main?'components/MeinRevier.js':componentName).default;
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
  await render({},beforeEffects);assert.equal(requests.filter(item=>item.url==='/api/revier/weather').length,0,'An explicit off preference never starts automatic weather');return{loader,container,window:dom.window,sdk,router,requests,external,created,location,consentReads,consentWrites,scripts,images,button,click,act,render,finish,unmount,account,get props(){return values}};
}

module.exports={fixture,propsOf};

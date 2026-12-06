// Independent real ReactDOM/StrictMode cleanup regressions. Images are inspected
// as DOM attributes only. Google is a presentation double: no SDK/key or tiles.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROUTE='/mein-revier?ansicht=karte',KEY='AIzaSyntheticIsolatedCleanupKey123456789';
const propsOf=node=>node?.[Object.keys(node).find(key=>key.startsWith('__reactProps$'))];
const rectangle=(height=.014)=>({type:'Polygon',coordinates:[[[8,47],[8.005,47],[8.005,47+height],[8,47+height],[8,47]]]});
const territory=(extra={})=>({id:'synthetic',name:'Synthetic private forest',country:'CH',region:'ZH',boundary:rectangle(),facilities:[{id:'one',name:'Synthetic private seat',type:'hochsitz',position:[8.0025,47.007],note:'Private synthetic note'}],observations:[],...extra});
async function fixture(t,{initial={},google=false,width=360,height=640,footerHeight=40,dock=false,weatherResponse=false}={}){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:`https://example.invalid${ROUTE}`,pretendToBeVisual:true});
  const descriptors=new Map(),external=[],api=[],created=[],boundaryActions=[],information=[],selections=[],observers=[],googleViews=[],errors=[],storage=[],locations=[];
  let rect={left:0,top:0,width,height},footerSize=footerHeight,disposed=false,probe;
  dom.window.HTMLElement.prototype.getBoundingClientRect=function(){const measured=this.classList.contains('canvas')?rect:this.hasAttribute('data-revier-navigation')?{left:0,top:rect.height+footerSize,width:rect.width,height:96}:this.hasAttribute('data-revier-map')?{left:0,top:0,width:rect.width,height:rect.height+footerSize}:this.tagName==='FOOTER'?{left:0,top:rect.height,width:rect.width,height:footerSize}:{left:0,top:0,width:0,height:0};return{...measured,right:measured.left+measured.width,bottom:measured.top+measured.height}};
  if(dock){const node=dom.window.document.createElement('nav');node.setAttribute('data-revier-navigation','');dom.window.document.body.append(node);Object.defineProperty(dom.window,'innerHeight',{configurable:true,get:()=>rect.height+footerSize+96});const visual=new dom.window.EventTarget();visual.scale=1;Object.defineProperty(dom.window,'visualViewport',{configurable:true,value:visual});}
  const consentReads=[],consentWrites=[],consentKey=/^jagdlatein:revier-weather-auto:v1:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const denyStorage=operation=>{storage.push(operation);throw Error('Cleanup UI must not persist map state')};
  // Only the account-scoped Boolean lookup is allowed; this fixture explicitly keeps weather off.
  const consentStorage=new Proxy({getItem(key){if(typeof key!=='string'||!consentKey.test(key))return denyStorage('localStorage.getItem');const value='0';consentReads.push({key,value});return value}},{get(target,method){if(method==='getItem')return target.getItem;if(['setItem','removeItem','clear'].includes(method))return(...args)=>{consentWrites.push([method,...args]);return denyStorage('localStorage.'+method)};return denyStorage('localStorage.'+String(method))},set(_target,key){consentWrites.push(['set',key]);return denyStorage('localStorage.set')},defineProperty(_target,key){consentWrites.push(['defineProperty',key]);return denyStorage('localStorage.defineProperty')},deleteProperty(_target,key){consentWrites.push(['deleteProperty',key]);return denyStorage('localStorage.deleteProperty')}});
  Object.defineProperty(dom.window,'localStorage',{get(){return consentStorage}});
  Object.defineProperty(dom.window,'sessionStorage',{get(){return denyStorage('sessionStorage')}});
  Object.defineProperty(dom.window.navigator,'geolocation',{value:{getCurrentPosition(){locations.push(true);throw Error('No automatic location request')},watchPosition(){locations.push(true);throw Error('No automatic location request')}}});
  class ResizeDouble{constructor(callback){this.callback=callback;this.disconnected=false;this.elements=[];observers.push(this)}observe(element){this.elements.push(element)}disconnect(){this.disconnected=true}}
  for(const[name,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,SVGElement:dom.window.SVGElement,ResizeObserver:ResizeDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:(url,options)=>{
    if(typeof url==='string'&&url.startsWith('/api/revier/boundaries?')){api.push([url,options]);const query=new URL(url,'https://example.invalid').searchParams;assert.deepEqual([...query.keys()],['country','region','mode']);assert.equal(query.get('mode'),'map');return Promise.resolve(Response.json({message:'Synthetic catalogue unavailable'},{status:503}));}
    if(weatherResponse&&url==='/api/revier/weather'){
      const point=JSON.parse(options.body),now=Date.now();assert.deepEqual(Object.keys(point).sort(),['lat','lon']);assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');api.push([url,options]);
      return Promise.resolve(Response.json({point,modelUpdatedAt:new Date(now-60000).toISOString(),fetchedAt:new Date(now).toISOString(),checkedAt:new Date(now).toISOString(),nextFetchAt:new Date(now+1800000).toISOString(),deprecated:false,entries:[{time:new Date(Math.ceil((now+1000)/3600000)*3600000).toISOString(),temperature:8,windSpeed:5,windDirection:0}]}));
    }
    external.push([url,options]);throw Error('No external request or weather load expected');
  }})){descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});}
  const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
  const GoogleDouble=props=>{googleViews.push(props);return React.createElement('div',{'data-cleanup-google-double':''})};
  const configuration={getRevierGoogleMapsConfig:()=>google?{apiKey:KEY}:null};
  const Component=createLoader({'./RevierGoogleMap':{__esModule:true,default:GoogleDouble},'../lib/revier-google-maps':configuration})('components/RevierMapCanvas.js').default;
  let values={territory:territory(),accountKey:ACCOUNT,scopeKey:'cleanup',routePath:ROUTE,isCurrent:()=>true,onCreateAt:point=>{created.push(point);return true},onBoundary:()=>boundaryActions.push(true),onInfo:()=>information.push(true),onSelectTerritory:id=>{selections.push(id);return true},...initial};
  const container=dom.window.document.getElementById('root'),root=local('react-dom/client').createRoot(container);
  function Wrapper(){React.useLayoutEffect(()=>{const callback=probe;probe=null;callback?.()});return React.createElement(Component,values)}
  async function act(callback){await React.act(async()=>{callback?.();await new Promise(done=>setImmediate(done))})}
  async function render(next={},beforeCleanup){values={...values,...next};probe=beforeCleanup;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))}
  const button=label=>{const found=[...container.querySelectorAll('button')].filter(node=>node.getAttribute('aria-label')===label||node.textContent.trim()===label);assert.equal(found.length,1,label);return found[0]};
  const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true})));
  const surface=()=>container.querySelector('svg[role="img"]');
  const legend=()=>container.querySelector('footer .creditLine > details');
  const summary=()=>legend()?.querySelector('summary');
  const toggleLegend=()=>act(()=>summary().dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  const boundary=()=>container.querySelector('path.boundary')?.getAttribute('d')||'';
  const images=()=>[...container.querySelectorAll('svg image')];
  async function resize(nextWidth,nextHeight,nextFooter=footerSize){rect={...rect,width:nextWidth,height:nextHeight};footerSize=nextFooter;await act(()=>observers.filter(item=>!item.disconnected).forEach(item=>item.callback()))}
  async function unmount(){if(!disposed){await act(()=>root.unmount());disposed=true}}
  t.after(async()=>{try{await unmount();assert.equal(external.length,0);assert.equal(storage.length,0);assert.ok(consentReads.every(item=>consentKey.test(item.key)&&item.value==='0'));assert.equal(consentWrites.length,0);if(!weatherResponse)assert.equal(api.filter(([url])=>url==='/api/revier/weather').length,0);assert.equal(locations.length,0);assert.ok(observers.every(item=>item.disconnected));assert.equal(errors.filter(value=>/unmounted component|not wrapped in act|Cannot update a component/i.test(value)).length,0)}finally{console.error=originalError;dom.window.close();for(const[name,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}}});
  await render();assert.equal(api.filter(([url])=>url==='/api/revier/weather').length,0,'An explicit off preference never starts automatic weather');return{container,window:dom.window,api,external,created,boundaryActions,information,selections,observers,googleViews,consentReads,consentWrites,render,act,button,click,surface,legend,summary,toggleLegend,boundary,images,resize,unmount,get props(){return values},get google(){return googleViews.at(-1)}};
}

test('The compact approval uses complete short visible words and full accessible labels without starting any provider',async t=>{
  const h=await fixture(t,{width:320,height:504}),consent=h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),load=h.button('Kartenhintergrund laden'),later=h.button('Nur Grenzen anzeigen');
  assert.ok(h.consentReads.length>0);assert.ok(h.consentReads.every(item=>item.value==='0'));assert.equal(h.consentWrites.length,0);
  assert.ok(consent);assert.equal(load.textContent.trim(),'Karte laden');assert.equal(later.textContent.trim(),'Später');assert.equal(load.getAttribute('aria-label'),'Kartenhintergrund laden');assert.equal(later.getAttribute('aria-label'),'Nur Grenzen anzeigen');
  assert.match(consent.querySelector(':scope > p').textContent,/swisstopo.*IP-Adresse und Kartenausschnitt/);const details=consent.querySelector('details');assert.equal(details.open,false);assert.equal(details.querySelector('summary').textContent,'Datenschutz & Bildstand');assert.match(details.textContent,/Namen, Kommentare und genaue Grenzlinien werden nicht mitgesendet/);assert.match(details.textContent,/kein Livebild/);
  assert.equal(h.images().length,0);assert.equal(h.googleViews.length,0);assert.equal(h.created.length,0);await h.click('Nur Grenzen anzeigen');assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);assert.equal(h.images().length,0);assert.equal(h.created.length,0);
});

test('The configured Google choice discloses its distinct coordinate processing before the explicit short load button',async t=>{
  const h=await fixture(t,{google:true}),consent=h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),load=h.button('Google Maps · Satellit laden');assert.equal(load.textContent.trim(),'Karte laden');assert.match(consent.querySelector(':scope > p').textContent,/Google.*IP-Adresse.*Kartenausschnitt.*Koordinaten/);assert.match(consent.querySelector('details').textContent,/genauen angezeigten Grenz- und Eintragskoordinaten/);assert.equal(h.googleViews.length,0);assert.equal(h.container.querySelectorAll('iframe,script[src],link[rel="preconnect"]').length,0);
  await h.click('Google Maps · Satellit laden');assert.ok(h.google);assert.equal(h.images().length,0);assert.equal(h.created.length,0);
});

test('Legend and sources start closed and opening is controlled, exclusive and does not load imagery',async t=>{
  const h=await fixture(t);assert.ok(h.legend());assert.equal(h.legend().open,false);assert.equal(h.summary().textContent,'Legende & Quellen');await h.toggleLegend();assert.equal(h.legend().open,true);assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapPanelOpen,'true');assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapToolsOpen,'true');assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);assert.equal(h.images().length,0);
  assert.match(h.legend().querySelector('.infoBody').textContent,/Gelb: ausgewähltes Revier/);assert.match(h.legend().textContent,/keine Live-Messung|kein Luftbild/);assert.match(h.legend().textContent,/keine.*recht|Rechtsbestätigung/);
  await h.click('Kartenlegende schliessen');assert.equal(h.legend().open,false);assert.equal(h.images().length,0);assert.equal(h.created.length,0);
});

test('Opening weather, layers or an entry replaces the legend instead of stacking map panels',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.toggleLegend();assert.equal(h.legend().open,true);await h.click('Wind & Wetter');assert.equal(h.legend().open,false);assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));await h.toggleLegend();assert.equal(h.legend().open,true);assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);
  await h.click('Kartenebenen');assert.equal(h.legend().open,false);assert.ok(h.container.querySelector('[aria-label="Kartenebenen"].panel'));await h.toggleLegend();assert.equal(h.legend().open,true);assert.equal(h.container.querySelector('[aria-label="Kartenebenen"].panel'),null);
  const marker=h.container.querySelector('button.marker');assert.ok(marker);await h.act(()=>marker.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true})));assert.equal(h.legend().open,false);assert.ok(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'));await h.toggleLegend();assert.equal(h.legend().open,true);assert.equal(h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]'),null);assert.equal(h.created.length+h.selections.length,0);
});

test('Retained legend open and close actions cannot affect another current panel or successor account',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');const oldOpen=propsOf(h.summary()).onClick;await h.toggleLegend();const oldClose=propsOf(h.button('Kartenlegende schliessen')).onClick;await h.click('Wind & Wetter');let prevented=0;
  await h.act(()=>{oldOpen({preventDefault(){prevented++}});oldClose()});assert.equal(prevented,1);assert.equal(h.legend().open,false);assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));
  await h.render({accountKey:OTHER},()=>oldOpen({preventDefault(){prevented++}}));await h.act(()=>{oldOpen({preventDefault(){prevented++}});oldClose()});assert.equal(h.legend().open,false);assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);assert.equal(h.images().length,0);
});

test('Native raw query/hash replacement and actual unmount reject retained legend clicks and toggle callbacks',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');const details=h.legend(),open=propsOf(h.summary()).onClick,toggle=propsOf(details).onToggle;const path='/mein-revier?ansicht=karte&wechsel=1#teil';h.window.history.pushState(null,'',path);
  await h.act(()=>{open({preventDefault(){}});toggle({target:details,currentTarget:details})});assert.equal(details.open,false);await h.render({routePath:path,scopeKey:'new-raw'});assert.equal(h.legend().open,false);await h.unmount();await h.act(()=>{open({preventDefault(){}});toggle({target:details,currentTarget:details})});assert.equal(h.container.innerHTML,'');assert.equal(h.images().length,0);assert.equal(h.created.length,0);
});

test('An external boundary panel closes a current legend and old summary actions cannot revive it after returning',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');await h.toggleLegend();const oldOpen=propsOf(h.summary()).onClick,oldClose=propsOf(h.button('Kartenlegende schliessen')).onClick,hrefs=h.images().map(node=>node.getAttribute('href'));
  await h.render({externalPanelOpen:true});assert.equal(h.legend().open,false);await h.act(()=>{oldOpen({preventDefault(){}});oldClose()});assert.equal(h.legend().open,false);await h.render({externalPanelOpen:false});await h.act(()=>oldOpen({preventDefault(){}}));assert.equal(h.legend().open,false);assert.deepEqual(h.images().map(node=>node.getAttribute('href')),hrefs);await h.toggleLegend();assert.equal(h.legend().open,true);
});

test('Google fits exactly the measured free frame and does not subtract the separately measured footer twice',async t=>{
  const h=await fixture(t,{google:true,width:360,height:640,footerHeight:40});await h.click('Google Maps · Satellit laden');assert.ok(h.google);assert.equal(h.google.view.zoom,15,'The known0.014degree height fits zoom15 in640px, not in the erroneous600px frame');
  const before=structuredClone(h.google.view);await h.resize(360,640,120);assert.deepEqual(h.google.view,before,'Changing footer measurement cannot shrink an already free640px frame');
  const math=createLoader()('lib/revier-map-view.js');for(const point of h.props.territory.boundary.coordinates[0]){const projected=math.revierPointToMapViewport(h.google.view,{width:360,height:640},point);assert.ok(projected[0]>=72-1e-6&&projected[0]<=288+1e-6);assert.ok(projected[1]>=72-1e-6&&projected[1]<=568+1e-6)}
  assert.equal(h.images().length,0);assert.equal(h.created.length+h.selections.length,0);
});

test('An external boundary panel blocks retained map controls while preserving the existing imagery consent',async t=>{
  const h=await fixture(t);await h.click('Kartenhintergrund laden');const hrefs=h.images().map(node=>node.getAttribute('href')),before=h.boundary(),zoom=propsOf(h.button('Karte vergrössern')).onClick,add=propsOf(h.button('Neuen Eintrag auf der Karte anlegen')).onClick;
  await h.render({externalPanelOpen:true});await h.act(()=>{zoom();add()});assert.equal(h.boundary(),before);assert.equal(h.container.querySelector('[data-revier-map]').dataset.mapPanelOpen,'true');assert.equal(h.container.querySelector('.placingHint'),null);assert.equal(h.created.length,0);
  await h.render({externalPanelOpen:false});assert.deepEqual(h.images().map(node=>node.getAttribute('href')),hrefs);assert.equal(h.container.querySelector('[aria-label="Optionaler Kartenhintergrund"]'),null);await h.click('Karte vergrössern');assert.notEqual(h.boundary(),before);
});

test('An account replacement blocks a retained imagery approval before passive cleanup and requires current consent again',async t=>{
  const h=await fixture(t),load=propsOf(h.button('Kartenhintergrund laden')).onClick;await h.render({accountKey:OTHER},load);assert.equal(h.images().length,0);await h.act(load);assert.equal(h.images().length,0);await h.click('Kartenhintergrund laden');assert.ok(h.images().length);assert.equal(h.created.length,0);
});

test('Actual unmount rejects retained provider, zoom and add controls without any late image or map creation',async t=>{
  const h=await fixture(t),load=propsOf(h.button('Kartenhintergrund laden')).onClick,zoom=propsOf(h.button('Karte vergrössern')).onClick,add=propsOf(h.button('Neuen Eintrag auf der Karte anlegen')).onClick;await h.unmount();await h.act(()=>{load();zoom();add()});assert.equal(h.container.innerHTML,'');assert.equal(h.googleViews.length,0);assert.equal(h.created.length+h.selections.length,0);
});

test('An unlocated SG territory shows a country overview independent of its private name and never invents a Valens boundary',async t=>{
  const valens=territory({id:'unlocated',name:'Valens',country:'CH',region:'SG',boundary:null,facilities:[],observations:[]}),h=await fixture(t,{google:true,initial:{territory:valens}});assert.equal(h.boundary(),'');assert.equal(h.container.querySelectorAll('path.officialBoundary,path.otherBoundary,button.marker').length,0);
  await h.click('Google Maps · Satellit laden');const view=structuredClone(h.google.view);assert.ok(view.zoom>=3&&view.zoom<=7,'Overview remains regional/country-scale rather than pretending to know the named village');assert.deepEqual(h.google.boundaries,[]);assert.deepEqual(h.google.markers,[]);
  await h.render({territory:{...valens,name:'Unrelated invented private name'}});assert.deepEqual(h.google.view,view);assert.deepEqual(h.google.boundaries,[]);assert.equal(h.api.some(([url])=>/Valens|Unrelated|private|lat=|lon=/i.test(url)),false);
});

test('Available map height follows the actual dock at360x780 and320x640 without moving during page pinch zoom',async t=>{
  const h=await fixture(t,{width:360,height:644,footerHeight:40,dock:true}),workspace=h.container.querySelector('[data-revier-map]');assert.equal(h.window.innerHeight,780);assert.equal(workspace.style.getPropertyValue('--revier-map-height'),'684px');assert.equal(h.surface().getAttribute('viewBox'),'0 0 360 644');assert.ok(h.observers.some(item=>item.elements.some(element=>element.hasAttribute('data-revier-navigation'))));
  await h.resize(320,504,40);assert.equal(h.window.innerHeight,640);assert.equal(workspace.style.getPropertyValue('--revier-map-height'),'544px');assert.equal(h.surface().getAttribute('viewBox'),'0 0 320 504');
  h.window.visualViewport.scale=2;await h.resize(320,300,40);assert.equal(workspace.style.getPropertyValue('--revier-map-height'),'544px');assert.equal(h.surface().getAttribute('viewBox'),'0 0 320 504','Page magnification must not be interpreted as a new map coordinate frame');assert.equal(h.created.length,0);
});

test('Required saved LU geometry credit remains outside the closed explanatory legend',async t=>{
  const source={sourceId:'ch-lu-jagdrevx-20241003',featureId:'12',datasetDate:'2024-10-03',fetchedAt:'2026-11-28T12:00:00.000Z',changed:false},h=await fixture(t,{initial:{territory:territory({country:'CH',region:'LU',boundarySource:source})}});assert.equal(h.legend().open,false);
  const visibleCredit=h.container.querySelector('footer').cloneNode(true);visibleCredit.querySelectorAll('details').forEach(node=>node.remove());assert.match(visibleCredit.textContent,/rawi Kanton Luzern/,'Saved source attribution must survive explanatory text being collapsed');assert.ok(h.boundary());assert.equal(h.created.length,0);
});

test('A displayed neighboring own LU boundary retains its source credit even when the active boundary has none',async t=>{
  const active=territory(),neighbor=territory({id:'neighbor',name:'Synthetic neighbor',country:'CH',region:'LU',boundary:rectangle(.01),boundarySource:{sourceId:'ch-lu-jagdrevx-20241003',featureId:'13',datasetDate:'2024-10-03',fetchedAt:'2026-11-28T12:00:00.000Z',changed:false}}),h=await fixture(t,{initial:{territory:active,territories:[active,neighbor]}});assert.ok(h.container.querySelector('path.otherBoundary'));assert.equal(h.legend().open,false);
  const visibleCredit=h.container.querySelector('footer').cloneNode(true);visibleCredit.querySelectorAll('details').forEach(node=>node.remove());assert.match(visibleCredit.textContent,/rawi Kanton Luzern/);assert.equal(h.selections.length,0);
});

test('Cleanup CSS reserves one measured footer and keeps Google legend content above its native branding area',()=>{
  const css=fs.readFileSync(path.join(__dirname,'../styles/RevierMapCanvas.module.css'),'utf8'),canvas=css.match(/\.canvas\{([^}]+)\}/)[1],google=css.match(/\.googleCanvas\{([^}]+)\}/)[1],consent=css.match(/\.permissionActions\{([^}]+)\}/)[1],googleLegend=css.match(/\.workspace\[data-map-google=true\] \.infoBody\{([^}]+)\}/)?.[1];
  assert.match(canvas,/inset:0 0 var\(--map-attribution-height,44px\)/);assert.match(google,/inset:0(?:;|$)/);assert.doesNotMatch(google,/map-attribution-height/,'Footer is already excluded by the outer free frame');assert.match(consent,/display:grid/);assert.doesNotMatch(consent,/repeat\(2/);assert.match(css,/\.permissionActions button[^}]*min-height:44px/);assert.match(css,/overflow-wrap:anywhere/);
  assert.ok(googleLegend);const bottom=Number(googleLegend.match(/bottom:calc\(100% \+ (\d+)px\)/)?.[1]),heightInset=Number(googleLegend.match(/map-canvas-height,\d+px\) - (\d+)px/)?.[1]);assert.ok(Number.isFinite(bottom)&&bottom>=64);assert.ok(Number.isFinite(heightInset)&&heightInset>bottom);
  for(const freeHeight of [376,500,644]){const maxHeight=freeHeight-heightInset,lowerEdge=freeHeight-bottom,upperEdge=lowerEdge-maxHeight;assert.ok(maxHeight>0);assert.ok(lowerEdge<=freeHeight-64);assert.ok(upperEdge>=0)}
  // Source/box-budget checks complement the actual DOM cases; no phone layout
  // or screenshot rendering is claimed by this isolated test environment.
});

test('Legend opening focuses its real heading and Escape consumes the key and restores the current summary without scrolling',async t=>{
  const h=await fixture(t),focusCalls=[],prototype=h.window.HTMLElement.prototype,originalFocus=prototype.focus;prototype.focus=function(options){focusCalls.push({element:this,options});return originalFocus.call(this,options)};
  await h.click('Nur Grenzen anzeigen');await h.act(()=>h.summary().focus());await h.toggleLegend();const heading=h.legend().querySelector('.infoBody [tabindex="-1"]');assert.ok(heading,'Legend provides its own programmatically focusable heading');assert.match(heading.textContent,/Legende & Quellen/);assert.equal(h.window.document.activeElement,heading);assert.ok(focusCalls.some(item=>item.element===heading&&item.options?.preventScroll===true));
  const close=h.button('Kartenlegende schliessen');await h.act(()=>close.focus());const escape=new h.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});let escapedOutside=0;h.window.document.addEventListener('keydown',()=>escapedOutside++);await h.act(()=>close.dispatchEvent(escape));assert.equal(h.legend().open,false);assert.equal(escape.defaultPrevented,true);assert.equal(escapedOutside,0);assert.equal(h.window.document.activeElement,h.summary());assert.ok(focusCalls.some(item=>item.element===h.summary()&&item.options?.preventScroll===true));assert.equal(h.created.length,0);
});

test('Closing the legend for weather or an external form never restores focus over the competing current tool',async t=>{
  const h=await fixture(t);await h.click('Nur Grenzen anzeigen');await h.toggleLegend();const body=h.legend().querySelector('.infoBody'),oldEscape=propsOf(body)?.onKeyDown||propsOf(h.legend())?.onKeyDown;assert.equal(typeof oldEscape,'function');
  await h.click('Wind & Wetter');const heading=h.container.querySelector('[aria-label="Wind und Temperatur"] h2');assert.equal(h.window.document.activeElement,heading);await h.act(()=>oldEscape({key:'Escape',preventDefault(){},stopPropagation(){}}));assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));assert.equal(h.window.document.activeElement,heading);
  await h.toggleLegend();const outside=h.window.document.createElement('button');outside.textContent='Synthetic external form';h.window.document.body.append(outside);await h.act(()=>outside.focus());await h.render({externalPanelOpen:true});assert.equal(h.legend().open,false);assert.equal(h.window.document.activeElement,outside);await h.render({externalPanelOpen:false});assert.equal(h.window.document.activeElement,outside);assert.equal(h.created.length,0);
});

test('Actual short map frames activate compact controls even inside a tall browser viewport',async t=>{
  const h=await fixture(t,{height:376,footerHeight:44});Object.defineProperty(h.window,'innerHeight',{configurable:true,value:900});await h.render();const workspace=h.container.querySelector('[data-revier-map]');assert.equal(workspace.dataset.mapCompact,'true','420px actual workspace is compact despite a900px browser viewport');
  await h.resize(360,600,44);assert.equal(workspace.dataset.mapCompact,'false');await h.resize(320,276,44);assert.equal(workspace.dataset.mapCompact,'true');assert.equal(h.surface().getAttribute('viewBox'),'0 0 320 276');assert.equal(h.created.length,0);
  // Boundary management moved into the panel, leaving two header buttons.
  // Match the standalone placement rule, not the shared button-style group.
  const css=fs.readFileSync(path.join(__dirname,'../styles/RevierMapCanvas.module.css'),'utf8');assert.match(css,/\.workspace\[data-map-compact=true\][^}]*Karte vergrössern[^}]*display:none/);const locate=css.match(/(?:^|})\s*\.locate\{([^}]+)\}/)?.[1];assert.ok(locate);assert.match(locate,/top:12px/);assert.match(locate,/right:64px/);assert.doesNotMatch(locate,/bottom:(?!auto)[^;}]*/,'Location is kept in its own header slot rather than colliding with the vertical toolbar');
});

test('A deliberately loaded synthetic model keeps METcredit visible after closing the weather and explanation panels',async t=>{
  const h=await fixture(t,{weatherResponse:true});assert.equal(h.api.filter(([url])=>url==='/api/revier/weather').length,0);await h.click('Wind & Wetter');await h.click('Prognose laden');assert.equal(h.api.filter(([url])=>url==='/api/revier/weather').length,1);await h.click('Kartenwetter schliessen');assert.equal(h.legend().open,false);
  const visibleCredit=h.container.querySelector('footer').cloneNode(true);visibleCredit.querySelectorAll('details').forEach(node=>node.remove());const met=visibleCredit.querySelector('a[href="https://api.met.no/"]');assert.ok(met);assert.match(met.textContent,/Wetter: MET Norway/);assert.match(visibleCredit.textContent,/MET Norway/);assert.equal(h.created.length,0);assert.equal(h.external.length,0);
});

for(const google of [false,true])test(`Very short actual frames separate the remaining tools from Add for ${google?'Google':'local/raster'} rendering`,async t=>{
  const h=await fixture(t,{google,height:180,footerHeight:44,width:320}),workspace=h.container.querySelector('[data-revier-map]');if(google)await h.click('Google Maps · Satellit laden');assert.equal(workspace.dataset.mapShort,'true');assert.equal(workspace.dataset.mapCompact,'true');
  const css=fs.readFileSync(path.join(__dirname,'../styles/RevierMapCanvas.module.css'),'utf8');assert.match(css,/\.workspace\[data-map-short=true\] \.tools\{right:76px\}/,'Short-frame horizontal separation applies to every renderer, not only Google');assert.match(css,/\.workspace\[data-map-short=true\] \.tools button\[aria-label="Ganzes Revier anzeigen"\]\{display:none\}/);
  const layerRight=320-76,addLeft=320-12-60;assert.ok(layerRight<=addLeft,'Layer and Add remain horizontally separate even if their vertical ranges intersect');assert.equal(h.created.length,0);
});

for(const blocker of ['externalPanelOpen','disabled'])test(`Finishing the current placement releases its pending flag during ${blocker} without reopening controls early`,async t=>{
  let complete,calls=0;const first=new Promise(resolve=>{complete=resolve});
  const h=await fixture(t,{initial:{onCreateAt:()=>++calls===1?first:true}});await h.click('Nur Grenzen anzeigen');await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(calls,1);assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,true);
  await h.render({[blocker]:true});await h.act(()=>complete(true));assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,true,'Parent form or disabled state still blocks actions after cleanup');await h.click('Neuen Eintrag auf der Karte anlegen');assert.equal(calls,1);
  await h.render({[blocker]:false});assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,false,'Current completed job must not leave Canvas stuck pending');
  if(![...h.container.querySelectorAll('button')].some(node=>node.textContent==='Mittelpunkt wählen'))await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(calls,2,'A new explicit preparation is possible after the parent form closes');assert.equal(h.created.length,0);assert.equal(h.external.length,0);
});

for(const replacement of ['account','scope'])test(`A late previous ${replacement} placement cannot clear the successor pending job`,async t=>{
  let oldComplete,currentComplete,calls=0;const oldJob=new Promise(resolve=>{oldComplete=resolve}),currentJob=new Promise(resolve=>{currentComplete=resolve});
  const h=await fixture(t,{initial:{onCreateAt:()=>++calls===1?oldJob:currentJob}});await h.click('Nur Grenzen anzeigen');await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');
  await h.render(replacement==='account'?{accountKey:OTHER}:{scopeKey:'cleanup-successor'});await h.click('Nur Grenzen anzeigen');await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(calls,2);assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,true);
  await h.act(()=>oldComplete(true));assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,true,'Old cleanup must leave the exact successor job pending');assert.match(h.container.textContent,/Eintrag wird vorbereitet/);
  await h.act(()=>currentComplete(true));assert.equal(h.button('Neuen Eintrag auf der Karte anlegen').disabled,false);assert.doesNotMatch(h.container.textContent,/Eintrag wird vorbereitet/);assert.equal(h.created.length,0);assert.equal(h.external.length,0);
});

test('A placement finishing after actual unmount performs no late UI update or external action',async t=>{
  let complete,calls=0;const pending=new Promise(resolve=>{complete=resolve});const h=await fixture(t,{initial:{onCreateAt:()=>{calls++;return pending}}});await h.click('Nur Grenzen anzeigen');await h.click('Neuen Eintrag auf der Karte anlegen');await h.click('Mittelpunkt wählen');assert.equal(calls,1);await h.unmount();await h.act(()=>complete(true));assert.equal(h.container.textContent,'');assert.equal(calls,1);assert.equal(h.created.length,0);assert.equal(h.external.length,0);
});

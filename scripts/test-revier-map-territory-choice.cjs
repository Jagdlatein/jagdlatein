// Real Main/Canvas/boundary/weather lifetimes in ReactDOM/StrictMode. Only the
// Google presentation surface, own HTTP, clocks and browser services are doubles.
// No real account, provider, SDK, tile, GPS, database, message or storage write.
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
// Preserve exact released SG identities/categories while using small synthetic
// geometries for component lifecycles; these squares are not teaching GIS data.
function stGallenCatalogue(){
 const rows=dataLoader('lib/revier-stgallen-catalogue.js').ST_GALLEN_ORIGINAL_CATALOGUE.filter(item=>['56','64'].includes(item.id)).map(({id,name,kind,category})=>({id,name,kind,category,status:'ready'}));
 const value=catalogue({region:'SG',rows});
 value.entries=value.entries.map((entry,index)=>({...entry,boundary:polygon(entry.id==='56'?9.45:9.4+index*.0001)}));
 return value;
}
const keyFor=(body,id=body.entries[0]?.id||'1')=>`official:${body.source.id}:${id}`;
const exact=(container,label)=>{const found=[...container.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(found.length,1,label);return found[0]};
const selection=h=>h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');
const top=h=>h.container.querySelector('select[aria-label="Revier auswählen"]');
const weatherCalls=h=>h.calls.filter(x=>x.url==='/api/revier/weather');
const puts=h=>h.calls.filter(x=>x.options.method==='PUT');
async function fixture(t,{main=false,initial={},value,body=catalogue(),catalogues=[],zhRecords=defaultZhRecords,automatic=false,google=true,query=null,granted=false}={}){
 if(value===undefined)value=main?settings({territories:[own({country:body.source.country,region:body.source.region})]}):settings();
 const releasedBodies=[body,...catalogues];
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
   const matched=releasedBodies.find(value=>address.searchParams.get('country')===value.source.country&&address.searchParams.get('region')===value.source.region);
   return Promise.resolve(Response.json(matched?{...matched,accountKey:account}:{message:'Synthetic catalogue not loaded'},{status:matched?200:503}));
  }
  if(address.pathname==='/api/revier/updates')return Promise.resolve(Response.json({accountKey:account,sources:[],checkedAt:STAMP}));
  assert.ok(address.pathname==='/api/account/revier'||address.pathname==='/api/revier/weather','Only own isolated endpoints');return call.promise;
 });
 const router={isReady:true,pathname:'/mein-revier',query:initialQuery,asPath:route(initialQuery),push(href,_as,options){const job={href,options,...deferred()};navigations.push(job);return job.promise}};
 const Empty=()=>null,Layout=({children,title})=>React.createElement('main',null,React.createElement('h1',{'data-learning-page-start':'',tabIndex:-1},title),children);
 const Link=({href,children,shallow,scroll,prefetch,...rest})=>React.createElement('a',{...rest,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query||{})},children);
 const zhFixture={'./revier-zurich-catalogue.json':zhRecords};
 const config=(zhRecords===defaultZhRecords?dataLoader:createLoader(zhFixture))('lib/revier-google-maps.js');
 const overrides={...zhFixture,'next/router':{useRouter:()=>router},'next/link':wrap(Link),'./LearningToolLayout':wrap(Layout),'./AppIcon':wrap(Empty),'./RevierBoundaryPicker':wrap(Empty),'./RevierPlanning':wrap(Empty),'./RevierWeather':wrap(Empty),'./RevierTeam':wrap(Empty),'./PageMenu':wrap(({children})=>React.createElement('nav',null,children)),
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

async function chooseRegion(h,country,region){
 const before=h.navigations.length,select=top(h);assert.ok(select);
 await h.act(()=>{propsOf(select).onChange({target:{value:':choose'}})});assert.equal(h.navigations.length,before+1);
 const job=h.navigations.at(-1);assert.equal(job.href.query.ansicht,'auswahl');await commit(h,job);
 assert.ok(h.container.querySelector('[data-revier-region-choice-map]'));
 const choice=h.container.querySelector('select[aria-label="Region wählen"]'),source=sources.getRevierBoundarySource(country,region);assert.ok(choice);assert.ok(source);
 if(choice.value!==source.id)await h.act(()=>propsOf(choice).onChange({target:{value:source.id}}));
 assert.equal(choice.value,source.id);assert.equal(puts(h).length,0);
}

test('Opening map tools keeps the single map selector, with no second choice or account change', async t => {
 const h = await fixture(t, { main: true });
 const selector = top(h);
 assert.equal(selector.value, 'original');
 await h.click('Kartenwerkzeuge');
 const panel = h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
 assert.ok(panel.querySelector('[aria-label="Grenze und Messung"]'));
 assert.equal(panel.querySelector('select, [role="combobox"]'), null);
 assert.deepEqual([...h.container.querySelectorAll('select')], [selector]);
 await h.click('Kartenwerkzeuge schliessen');
 assert.equal(top(h), selector);
 assert.equal(selector.value, 'original');
 assert.equal(h.navigations.length, 0);
 assert.equal(puts(h).length, 0);
 await chooseRegion(h, 'CH', 'ZH');
 await h.click('Kartenwerkzeuge');
 const preview = h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]');
 assert.ok(preview);
 assert.equal(preview.querySelector('select, [role="combobox"]'), null);
 assert.ok(h.container.querySelector('select[aria-label="Region wählen"]'));
 assert.equal(h.navigations.length, 1);
 assert.equal(puts(h).length, 0);
});

test('A Google boundary inspected in the legend opens one named choice, then passes its exact validated catalogue entry once',async t=>{
 const task=deferred(),chosen=[],h=await fixture(t,{initial:{onChooseTerritory:p=>{chosen.push(p);return task.promise}}});await h.tap();assert.match(selection(h).textContent,/Synthetic target/);assert.equal(chosen.length,0);const held=propsOf(exact(h.container,'Dieses Revier öffnen')).onClick;await h.act(()=>{held();held()});assert.equal(chosen.length,1);const p=chosen[0];assert.equal(p.country,'CH');assert.equal(p.region,'ZH');assert.equal(p.entry.id,'1');assert.equal(p.dataset.accountKey,A);assert.ok(p.dataset.entries.includes(p.entry));assert.ok(Object.isFrozen(p.entry));assert.deepEqual(p.entry.boundary,h.body.entries[0].boundary);assert.deepEqual(p.entry.boundarySource,h.body.entries[0].boundarySource);await h.act(()=>task.resolve(true));assert.equal(puts(h).length,0);
});

test('The SVG renderer selects a map boundary directly without loading imagery or requiring a second action',async t=>{
 const h=await fixture(t,{google:false});await h.click('Nur Grenzen anzeigen');
 // Fit the remote source with the accessible selector, then use a real SVG click.
 const select=await openLegend(h);assert.ok(select,JSON.stringify([...h.container.querySelectorAll('select')].map(n=>n.outerHTML))+' '+h.container.textContent);await h.act(()=>propsOf(select).onChange({target:{value:keyFor(h.body)}}));assert.ok(selection(h));await h.click('Reviergrenze schliessen');const line=h.container.querySelector('path[aria-label="Amtliches Grenzobjekt: Synthetic target"]');assert.ok(line);await h.act(()=>line.dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true})));assert.equal(selection(h),null,'A map tap has no extra selection window');assert.equal(h.choices.length,1);assert.equal(h.container.querySelectorAll('svg image').length,0);
});

test('An own saved boundary retains its existing selector callback and never copies official geometry',async t=>{const h=await fixture(t);await h.tap('own:saved-two');await h.click('Dieses Revier öffnen');assert.deepEqual(h.ownChoices,['saved-two']);assert.equal(h.choices.length,0);assert.equal(puts(h).length,0)});

test('Protected and unsupported objects never offer territory adoption',async t=>{
 const body=catalogue({region:'LU',rows:[{id:'11',name:'Synthetic ban',kind:'federal-ban',status:'ready'},{id:'12',name:'Synthetic unsupported',kind:'territory',status:'unsupported'}]}),h=await fixture(t,{body});await h.tap(keyFor(body,'11'));assert.match(selection(h).textContent,/keine Revierübernahme|kein Jagdrevier/);assert.equal([...selection(h).querySelectorAll('button')].some(n=>n.textContent.trim()==='Dieses Revier öffnen'),false);assert.equal(h.google.boundaries.some(n=>n.key===keyFor(body,'12')),false);assert.equal(h.choices.length,0);
});

for(const result of ['false','throw'])test(`A ${result} choice restores a visible retry without changing selected source or saving`,async t=>{const seen=[],h=await fixture(t,{initial:{onChooseTerritory:p=>{seen.push(p);if(result==='throw')throw Error('Synthetic denied');return false}}});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(seen.length,1);assert.ok(selection(h).querySelector('[role="alert"]'));assert.equal(exact(h.container,'Dieses Revier öffnen').disabled,false);await h.click('Dieses Revier öffnen');assert.equal(seen.length,2);assert.equal(puts(h).length,0)});

for(const state of ['raw-url','account','scope','disabled','external-panel','logout','unmount'])test(`A retained map adoption is inert after ${state}`,async t=>{
 const h=await fixture(t);await h.tap();const held=propsOf(exact(h.container,'Dieses Revier öffnen')).onClick;
 if(state==='raw-url')h.path(h.router.asPath+'#changed');else if(state==='account')await h.render({accountKey:B},held);else if(state==='scope')await h.render({scopeKey:{}},held);else if(state==='disabled')await h.render({disabled:true},held);else if(state==='external-panel')await h.render({externalPanelOpen:true},held);else if(state==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();
 await h.act(()=>held());assert.equal(h.choices.length+h.ownChoices.length,0);assert.equal(puts(h).length,0);
});

test('Selecting another boundary or hiding its layer retires the earlier adoption action',async t=>{const h=await fixture(t);await h.tap();const held=propsOf(exact(h.container,'Dieses Revier öffnen')).onClick;await h.click('Reviergrenze schliessen');await h.tap(keyFor(h.body,'2'));await h.act(()=>held());assert.equal(h.choices.length,0);assert.match(selection(h).textContent,/Synthetic second/);await h.click('Reviergrenze schliessen');await h.click('Kartenwerkzeuge');const input=[...h.container.querySelectorAll('label')].find(n=>n.textContent.includes('Amtliche Grenzobjekte'))?.querySelector('input');assert.ok(input);await h.act(()=>propsOf(input).onChange({target:{checked:false}}));await h.act(()=>held());assert.equal(h.choices.length,0)});

test('Placing and an open external editor block retained Google boundary taps',async t=>{const h=await fixture(t),tap=h.google.onBoundary;await h.click('Neuen Eintrag auf der Karte anlegen');await h.act(()=>tap(keyFor(h.body)));assert.equal(selection(h),null);assert.equal(h.choices.length,0);await h.render({externalPanelOpen:true});await h.act(()=>h.google.onBoundary(keyFor(h.body)));assert.equal(selection(h),null);assert.equal(h.choices.length,0)});

test('An obsolete pending failure cannot modify the next scope or lock its current choice',async t=>{const task=deferred(),chosen=[],h=await fixture(t,{initial:{onChooseTerritory:p=>{chosen.push(p);return chosen.length===1?task.promise:true}}});await h.tap();await h.click('Dieses Revier öffnen');await h.render({scopeKey:{}});await h.tap(keyFor(h.body,'2'));assert.equal(exact(h.container,'Dieses Revier öffnen').disabled,false);await h.click('Dieses Revier öffnen');assert.equal(chosen.length,2);await h.act(()=>task.reject(Error('Obsolete failure')));assert.equal(h.container.textContent.includes('Obsolete failure'),false);assert.equal(selection(h)?.querySelector('[role="alert"]')||null,null)});

test('Actual Main commits the tapped source to the map only after router success, then loads the matching weather point',async t=>{
 const value=settings(),before=structuredClone(value),h=await fixture(t,{main:true,value,catalogues:[stGallenCatalogue()],automatic:true}),initialWeather=weatherCalls(h).at(-1);assert.ok(initialWeather);await h.respond(initialWeather,forecast(initialWeather,3));await chooseRegion(h,'CH','ZH');await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.navigations.length,2);const job=h.navigations[1],target=job.href.query.revier;assert.notEqual(target,'original');assert.equal(top(h).value,'original');assert.equal(job.href.query.q,'retain');assert.equal(job.href.query.filter,'context');assert.equal(puts(h).length,0);assert.ok(weatherCalls(h).every(c=>JSON.stringify(JSON.parse(c.options.body))===JSON.stringify(JSON.parse(initialWeather.options.body))),'Uncommitted choice must not load the target weather');await commit(h,job);assert.equal(top(h).value,target);const active=h.google.boundaries.find(n=>n.role==='active');assert.ok(active);assert.deepEqual(active.geometry,h.body.entries[0].boundary);const request=weatherCalls(h).at(-1);assert.ok(request);assert.deepEqual(JSON.parse(request.options.body),{lat:47.01,lon:8});await h.respond(request,forecast(request,12));assert.match(exact(h.container,'Wind & Wetter').title,/12 Grad/);assert.equal(puts(h).length,0);await h.click('Im Konto speichern');assert.equal(puts(h).length,1);const sent=JSON.parse(puts(h)[0].options.body);assert.equal(sent.activeId,target);assert.deepEqual(sent.territories.filter(n=>n.id!==target),h.core.normalizeRevierSettings(before).territories);assert.equal(sent.territories.find(n=>n.id===target).region,'ZH');assert.deepEqual(value,before);
});

test('A refused map push preserves the former map/default and retries the same single new draft',async t=>{const h=await fixture(t,{main:true});await h.tap();await h.click('Dieses Revier öffnen');const first=h.navigations[0],target=first.href.query.revier;await h.act(()=>first.resolve(false));assert.equal(top(h).value,'original');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,own().boundary);assert.equal(puts(h).length,0);await h.tap();await h.click('Dieses Revier öffnen');const retry=h.navigations[1];assert.equal(retry.href.query.revier,target);await commit(h,retry);assert.equal(top(h).value,target);assert.equal([...top(h).options].filter(n=>n.value===target).length,1);assert.equal(puts(h).length,0)});

test('An already owned changed feature opens its exact saved territory without replacing private geometry or records',async t=>{const body=catalogue(),copy=own({id:'existing',name:'My custom target',country:'CH',region:'ZH',boundary:polygon(8.2),boundarySource:{...body.entries[0].boundarySource,changed:true}}),value=settings({territories:[own({region:'ZH'}),copy]}),h=await fixture(t,{main:true,value,body});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.navigations[0].href.query.revier,'existing');await commit(h,h.navigations[0]);assert.equal(top(h).value,'existing');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,copy.boundary);assert.equal([...top(h).options].filter(n=>n.value&&!n.value.startsWith(':')).length,2);assert.equal(puts(h).length,0)});

test('Ambiguous saved source copies keep the current territory and offer a clear error instead of guessing',async t=>{const proof=catalogue().entries[0].boundarySource,value=settings({territories:[own({region:'ZH'}),own({id:'copy1',country:'CH',region:'ZH',boundarySource:proof}),own({id:'copy2',country:'CH',region:'ZH',boundarySource:proof})]}),h=await fixture(t,{main:true,value});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.match(h.container.textContent,/mehrere eigene Kopien/);assert.equal(puts(h).length,0)});

test('An obsolete old weather response cannot appear on the newly committed territory',async t=>{const h=await fixture(t,{main:true,value:settings(),catalogues:[stGallenCatalogue()],automatic:true}),old=weatherCalls(h).at(-1);assert.ok(old);await chooseRegion(h,'CH','ZH');await h.tap();await h.click('Dieses Revier öffnen');await commit(h,h.navigations[1]);const current=weatherCalls(h).at(-1);assert.notEqual(current,old);assert.equal(old.options.signal.aborted,true);await h.respond(old,forecast(old,-12));assert.doesNotMatch(exact(h.container,'Wind & Wetter').title,/-12 Grad/);await h.respond(current,forecast(current,14));assert.match(exact(h.container,'Wind & Wetter').title,/14 Grad/);assert.equal(puts(h).length,0)});

test('Replacing the current callback retires its previously captured adoption action',async t=>{const h=await fixture(t);await h.tap();const held=propsOf(exact(h.container,'Dieses Revier öffnen')).onClick,second=[];await h.render({onChooseTerritory:data=>{second.push(data);return true}},held);await h.act(()=>held());assert.equal(h.choices.length+second.length,0);await h.click('Dieses Revier öffnen');assert.equal(second.length,1)});

test('A long official name stays exact and requires an explicit short account name in the same panel',async t=>{
 const name='Synthetic official long name '.repeat(4).trim(),body=catalogue({rows:[{id:'1',name,kind:'territory',status:'ready'}]}),h=await fixture(t,{zhRecords:[['1',name,1]],body});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.choices.length,0);let form=selection(h).querySelector('form'),input=form?.querySelector('input');assert.ok(input);assert.equal(input.maxLength,80);assert.equal(h.container.querySelectorAll('[aria-label="Ausgewählte Reviergrenze"]').length,1);await h.act(()=>propsOf(input).onChange({target:{value:'My short account name'}}));form=selection(h).querySelector('form');await h.act(()=>propsOf(form).onSubmit({preventDefault(){}}));assert.equal(h.choices.length,1);assert.equal(h.choices[0].name,'My short account name');assert.equal(h.choices[0].entry.name,name);assert.equal(h.choices[0].dataset.entries.includes(h.choices[0].entry),true);
});

test('A hidden long-name form cannot read old events or submit into a new selected record',async t=>{
 const name='Synthetic official long name '.repeat(4).trim(),body=catalogue({rows:[{id:'1',name,kind:'territory',status:'ready'},{id:'2',name:'Next short territory',kind:'territory',status:'ready'}]}),h=await fixture(t,{zhRecords:[['1',name,1],['2','Next short territory',1]],body});await h.tap();await h.click('Dieses Revier öffnen');const form=selection(h).querySelector('form'),change=propsOf(form.querySelector('input')).onChange,submit=propsOf(form).onSubmit;await h.click('Zur Reviergrenze');await h.click('Reviergrenze schliessen');await h.tap(keyFor(body,'2'));let reads=0;await h.act(()=>{change({get target(){reads++;throw Error('Stale form must not read')}});submit({preventDefault(){reads++}})});assert.equal(reads,0);assert.equal(h.choices.length,0);await h.click('Dieses Revier öffnen');assert.equal(h.choices.length,1);assert.equal(h.choices[0].entry.id,'2');assert.equal(h.choices[0].name,undefined);
});

test('A current official feature already active on the map is a no-op without a route or dirty save',async t=>{const body=catalogue(),value=settings({territories:[own({country:'CH',region:'ZH',boundary:body.entries[0].boundary,boundarySource:body.entries[0].boundarySource})]}),h=await fixture(t,{main:true,body,value});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.equal(puts(h).length,0);assert.equal([...h.container.querySelectorAll('button')].some(n=>n.getAttribute('aria-label')==='Im Konto speichern'),false)});

test('At ten own territories a new map copy is refused while the old active boundary stays intact',async t=>{const value=settings({territories:Array.from({length:10},(_,i)=>own({id:i?'own-'+i:'original',region:'ZH'}))}),h=await fixture(t,{main:true,value});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.navigations.length,0);assert.equal(top(h).value,'original');assert.match(h.container.textContent,/bereits zehn eigene Reviere/);assert.equal(puts(h).length,0)});

test('A saved source match with a long official name opens without requiring or truncating a new name',async t=>{const name='Synthetic official long name '.repeat(4).trim(),body=catalogue({rows:[{id:'1',name,kind:'territory',status:'ready'}]}),existing=own({id:'existing',country:'CH',region:'ZH',name:'Private name',boundarySource:{...body.entries[0].boundarySource,changed:true}}),h=await fixture(t,{zhRecords:[['1',name,1]],main:true,body,value:settings({territories:[own({region:'ZH'}),existing]})});await h.tap();await h.click('Dieses Revier öffnen');assert.equal(h.container.querySelector('form input[aria-label="Name im Revierkonto"]'),null);assert.equal(h.navigations.length,1);assert.equal(h.navigations[0].href.query.revier,'existing');assert.equal(puts(h).length,0)});

test('A bare map may use an already granted one-shot position, but a chosen URL fits the territory without another GPS recenter',async t=>{
 const h=await fixture(t,{main:true,query:{},granted:true});assert.equal(h.canvases.at(-1).autoLocateGranted,true);assert.equal(h.gps.length,1);const position=h.gps[0];await h.act(()=>position.success({coords:{latitude:47.1,longitude:8.3,accuracy:10},timestamp:Date.now()}));await h.tap();await h.click('Dieses Revier öffnen');await commit(h,h.navigations[0]);assert.equal(h.canvases.at(-1).autoLocateGranted,false);assert.equal(h.gps.length,1);assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,h.body.entries[0].boundary);assert.equal(puts(h).length,0);
});

test('Opening an explicit saved map does not automatically recenter to even an already granted position',async t=>{const h=await fixture(t,{main:true,granted:true});assert.equal(h.canvases.at(-1).autoLocateGranted,false);assert.equal(h.gps.length,0);await h.click('Mein Standort anzeigen');assert.equal(h.gps.length,1,'The manual location control remains available');assert.equal(puts(h).length,0)});

test('A territory tapped from a different released country commits its source country and region together',async t=>{const body=catalogue({country:'AT',region:'V'}),h=await fixture(t,{main:true,value:settings(),body,catalogues:[stGallenCatalogue()]});await chooseRegion(h,'AT','V');await h.tap();await h.click('Dieses Revier öffnen');const job=h.navigations[1];assert.ok(job);assert.equal(top(h).value,'original');await commit(h,job);const selected=h.canvases.at(-1).territory;assert.equal(selected.country,'AT');assert.equal(selected.region,'V');assert.equal(selected.boundarySource.sourceId,body.source.id);assert.deepEqual(selected.boundary,body.entries[0].boundary);assert.equal(puts(h).length,0)});

test('An own map boundary commits the saved territory and default without adding a copy or silently saving',async t=>{const saved=own({id:'saved-two',name:'Other saved territory',boundary:polygon(8.1)}),h=await fixture(t,{main:true,body:stGallenCatalogue(),value:settings({territories:[own(),saved]})});await h.tap('own:saved-two');await h.click('Dieses Revier öffnen');const job=h.navigations[0];assert.equal(job.href.query.revier,'saved-two');assert.equal(top(h).value,'original');await commit(h,job);assert.equal(top(h).value,'saved-two');assert.deepEqual(h.google.boundaries.find(n=>n.role==='active').geometry,saved.boundary);assert.equal(puts(h).length,0);await h.click('Im Konto speichern');const request=puts(h)[0];assert.ok(request);const sent=JSON.parse(request.options.body);assert.equal(sent.activeId,'saved-two');assert.equal(sent.territories.length,2);assert.deepEqual(sent.territories,h.core.normalizeRevierSettings(settings({territories:[own(),saved]})).territories)});

const hourSelect=h=>h.container.querySelector('select[aria-label="Prognosestunde auf der Revierkarte"]');
function hourlyForecast(call,base=7){const result=forecast(call,base),first=Date.parse(result.entries[0].time);return{...result,entries:[0,1,2].map(i=>({...result.entries[0],time:new Date(first+i*3600000).toISOString(),temperature:base+i}))}}
async function manualHours(t){const h=await fixture(t);h.setNow(Date.parse(STAMP));await h.click('Wind & Wetter');await h.click('Prognose laden');const call=weatherCalls(h).at(-1);assert.ok(call);const body=hourlyForecast(call);await h.respond(call,body);assert.equal(hourSelect(h).options.length,3);return{h,body}}

test('Google map receives real entries but no default weather marker, and clears requested markers on pan or timeout', async t => {
  const { h, body } = await manualHours(t);
  const w = h.dom.window, schedule = w.setTimeout, cancel = w.clearTimeout, timers = [];
  w.setTimeout = (fn, ms, ...args) => {
    if (ms !== 6000) return schedule.call(w, fn, ms, ...args);
    const timer = { run: () => fn(...args), cleared: false };
    timers.push(timer);
    return timer;
  };
  w.clearTimeout = timer => {
    if (timers.includes(timer)) timer.cleared = true;
    else cancel.call(w, timer);
  };
  const seat = () => h.google.markers.find(item => item.role === 'facility');
  assert.equal(h.google.weather, null);
  assert.deepEqual(seat().position, [8.501, 47.001]);
  await h.click('Kartenwetter schliessen');
  assert.equal(h.google.weather, null);
  assert.match(exact(h.container, 'Wind & Wetter').title, /7 Grad/);
  await h.click('Wind & Wetter');
  await h.click('Prognosepunkt auf der Karte zeigen');
  assert.deepEqual(h.google.weather.point, [body.point.lon, body.point.lat]);
  assert.equal(timers.length, 1);
  const next = { ...h.google.view, center: [h.google.view.center[0] + .001, h.google.view.center[1]] };
  await h.act(() => h.google.onViewChange(next));
  assert.ok(Math.abs(h.google.view.center[0] - next.center[0]) < 1e-8);
  assert.equal(h.google.weather, null);
  assert.equal(timers[0].cleared, true);
  await h.click('Wind & Wetter');
  await h.click('Prognosepunkt auf der Karte zeigen');
  assert.equal(timers.length, 2);
  await h.act(timers[0].run);
  assert.deepEqual(h.google.weather.point, [body.point.lon, body.point.lat]);
  h.setNow(Date.parse(STAMP) + 6000);
  await h.act(timers[1].run);
  assert.equal(h.google.weather, null);
  assert.deepEqual(seat().position, [8.501, 47.001]);
  assert.match(exact(h.container, 'Wind & Wetter').title, /7 Grad/);
  assert.equal(weatherCalls(h).length, 1);
  assert.equal(h.choices.length + puts(h).length, 0);
});

test('Presentation-only forecast renders keep current hour and model-point actions usable without another request',async t=>{
 const{h,body}=await manualHours(t),change=propsOf(hourSelect(h)).onChange,before=weatherCalls(h).length;await h.render();await h.act(()=>change({target:{value:body.entries[1].time}}));assert.equal(hourSelect(h).value,body.entries[1].time);assert.match(h.container.querySelector('[aria-label="Wind und Temperatur"]').textContent,/8\s*°C/);
 const fit=propsOf(exact(h.container,'Prognosepunkt auf der Karte zeigen')).onClick;await h.render();await h.act(()=>fit());assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);assert.ok(Math.abs(h.google.view.center[0]-body.point.lon)<1e-9);assert.ok(Math.abs(h.google.view.center[1]-body.point.lat)<1e-9);assert.equal(weatherCalls(h).length,before);assert.equal(h.choices.length+puts(h).length,0);
});

test('A replacement raw forecast retires old hour and fit actions even when the hours are identical',async t=>{
 const{h,body}=await manualHours(t),change=propsOf(hourSelect(h)).onChange,fit=propsOf(exact(h.container,'Prognosepunkt auf der Karte zeigen')).onClick;await h.click('Prognose laden');assert.equal(weatherCalls(h).length,2);const replacement=hourlyForecast(weatherCalls(h).at(-1),20);await h.respond(weatherCalls(h).at(-1),replacement);await h.act(()=>{change({target:{value:body.entries[1].time}});fit()});assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));assert.equal(hourSelect(h).value,replacement.entries[0].time);assert.match(h.container.querySelector('[aria-label="Wind und Temperatur"]').textContent,/20\s*°C/);await h.act(()=>propsOf(hourSelect(h)).onChange({target:{value:replacement.entries[1].time}}));assert.equal(hourSelect(h).value,replacement.entries[1].time);assert.equal(weatherCalls(h).length,2);assert.equal(puts(h).length,0);
});

test('Expiry removes current hours and blocks retained hour and fit actions without any new forecast request',async t=>{
 const{h,body}=await manualHours(t),change=propsOf(hourSelect(h)).onChange,fit=propsOf(exact(h.container,'Prognosepunkt auf der Karte zeigen')).onClick;h.setNow(Date.parse(STAMP)+8*3600000);await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));assert.equal(hourSelect(h),null);await h.act(()=>{change({target:{value:body.entries[1].time}});fit()});assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));assert.equal(hourSelect(h),null);assert.match(h.container.querySelector('[aria-label="Wind und Temperatur"]').textContent,/abgelaufen/);assert.equal(weatherCalls(h).length,1);assert.equal(puts(h).length,0);
});

for(const changeScope of ['raw-url','scope'])test(`Retained forecast hour and fit actions cannot cross ${changeScope}`,async t=>{const{h,body}=await manualHours(t),change=propsOf(hourSelect(h)).onChange,fit=propsOf(exact(h.container,'Prognosepunkt auf der Karte zeigen')).onClick,oldView=structuredClone(h.google.view);const invoke=()=>{change({target:{value:body.entries[1].time}});fit()};if(changeScope==='raw-url'){h.path(h.router.asPath+'#retired');await h.act(invoke);assert.deepEqual(h.google.view,oldView)}else{await h.render({scopeKey:{}},invoke);assert.equal(h.container.querySelector('[aria-label="Wind und Temperatur"]'),null);await h.click('Wind & Wetter');await h.act(invoke);assert.ok(h.container.querySelector('[aria-label="Wind und Temperatur"]'));assert.equal(hourSelect(h),null)}assert.equal(weatherCalls(h).length,1);assert.equal(puts(h).length,0)});

// Setup suggestions share the real page, router and isolated account fixture above.
const setup = h => h.container.querySelector('input[placeholder="Zum Beispiel Waldrevier"]');
const form = h => {
  const name = setup(h);
  assert.ok(name);
  const [country, region] = name.form.querySelectorAll('select');
  return { name, country, region };
};
function values(h, name, country, region) {
  const fields = form(h);
  assert.deepEqual([fields.name.value, fields.country.value, fields.region.value], [name, country, region]);
  assert.equal(fields.region.disabled, !country);
  assert.equal(puts(h).length, 0);
  assert.equal(weatherCalls(h).length, 0);
}
function createButton(h, caption = 'Eigenes Revier einrichten') {
  const buttons = [...h.container.querySelectorAll('button')].filter(button => button.textContent.trim() === caption);
  assert.equal(buttons.length, 1);
  return buttons[0];
}
const change = (node, value) => propsOf(node).onChange({ target: { value } });
const choose = (h, country, region) => h.act(() => {
  const select = h.container.querySelector('select[aria-label="Region wählen"]');
  const value = sources.getRevierBoundarySource(country, region)?.id || 'region:' + country + ':' + region;
  assert.ok([...select.options].some(option => option.value === value));
  change(select, value);
});
async function create(h) {
  const before = h.navigations.length;
  await h.act(() => createButton(h).click());
  assert.equal(h.navigations.length, before + 1);
  const job = h.navigations.at(-1);
  assert.deepEqual({ ...job.href.query }, { ...h.router.query, ansicht: 'einrichten' });
  assert.equal(setup(h), null);
  return job;
}
const empty = t => fixture(t, { main: true, google: false, query: { ansicht: 'auswahl', q: 'keep' },
  value: settings({ activeId: null, territories: [] }) });

test('The only setup action precedes the results, keeps the selected territory and transfers just its region after commit', async t => {
  const value = settings(), before = structuredClone(value);
  const h = await fixture(t, { main: true, value, body: stGallenCatalogue() });
  await chooseRegion(h, 'CH', 'SG');
  const list = h.container.querySelector('ul[aria-label="Verfügbare Reviere"]');
  assert.ok(list?.children.length);
  const panel = list.closest('details');
  await h.act(() => panel.querySelector('summary').click());
  assert.ok(panel.open);
  const button = createButton(h);
  assert.ok(panel.contains(button));
  assert.ok(button.compareDocumentPosition(list) & h.dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  const job = await create(h);
  await h.act(() => job.resolve(true));
  assert.equal(setup(h), null);
  assert.ok(h.container.querySelector('select[aria-label="Region wählen"]').disabled);
  await h.act(() => propsOf(button).onClick());
  assert.equal(h.navigations.at(-1), job);
  await h.route(job.href.query);
  values(h, '', 'CH', 'SG');
  assert.deepEqual(value, before);
  await h.act(() => change(form(h).country, 'AT'));
  values(h, '', 'AT', '');
});

test('First territory accepts a different region without a catalogue or saved account data, even when the URL commits first', async t => {
  const h = await empty(t);
  await choose(h, 'DE', 'BY');
  const oldClick = propsOf(createButton(h)).onClick;
  await choose(h, 'AT', 'T');
  await h.act(oldClick);
  assert.equal(h.navigations.length, 0);
  const job = await create(h);
  await h.route(job.href.query);
  values(h, '', 'AT', 'T');
  await h.act(() => job.resolve(true));
  values(h, '', 'AT', 'T');
});

test('Back allows an untouched suggestion to follow the new region, but preserves an intentionally cleared field', async t => {
  const h = await empty(t), origin = h.router.query;
  await choose(h, 'DE', 'BY');
  await commit(h, await create(h));
  values(h, '', 'DE', 'BY');
  await h.route(origin);
  await choose(h, 'AT', 'T');
  await commit(h, await create(h));
  values(h, '', 'AT', 'T');
  await h.act(() => change(form(h).country, ''));
  await h.route(origin);
  await choose(h, 'CH', 'UR');
  await commit(h, await create(h));
  values(h, '', '', '');
});

test('An empty choice leaves the form blank and text in a local draft survives another region choice', async t => {
  const h = await empty(t), origin = h.router.query;
  await commit(h, await create(h));
  values(h, '', '', '');
  await h.act(() => change(form(h).name, 'Eigener Entwurf'));
  await h.route(origin);
  await choose(h, 'CH', 'UR');
  await commit(h, await create(h));
  values(h, 'Eigener Entwurf', '', '');
});

test('A region-only draft survives a new choice, including user input before the commit effect', async t => {
  const h = await empty(t), origin = h.router.query;
  await choose(h, 'DE', 'BY');
  const job = await create(h);
  await h.route(job.href.query, () => change(form(h).country, 'AT'));
  await h.act(() => job.resolve(true));
  values(h, '', 'AT', '');
  await h.route(origin);
  await choose(h, 'CH', 'UR');
  await commit(h, await create(h));
  values(h, '', 'AT', '');
});

for (const mode of ['false', 'reject', 'unrelated commit']) {
  test('No stale region after ' + mode + ' and later manual navigation', async t => {
    const h = await empty(t);
    await choose(h, 'DE', 'BY');
    const job = await create(h);
    if (mode === 'unrelated commit') {
      await h.route({ ...job.href.query, q: 'other' });
      values(h, '', '', '');
      await h.act(() => job.resolve(true));
    } else {
      await h.act(() => mode === 'false' ? job.resolve(false) : job.reject(Error('cancelled')));
      assert.ok(h.container.querySelector('[role="alert"]'));
    }
    await h.route(job.href.query);
    values(h, '', '', '');
  });
}

test('The ten-territory limit blocks both the button and its retained callback', async t => {
  const territories = Array.from({ length: 10 }, (_, i) => own({ id: 'r' + i, facilities: [] }));
  const h = await fixture(t, { main: true, google: false, value: settings({ activeId: 'r0', territories }),
    query: { ansicht: 'auswahl', revier: 'r0' }, body: stGallenCatalogue() });
  const button = createButton(h, 'Zehn Reviere vorhanden');
  assert.ok(button.disabled);
  await h.act(() => { button.click(); propsOf(button).onClick(); });
  assert.equal(h.navigations.length, 0);
  assert.equal(puts(h).length, 0);
});

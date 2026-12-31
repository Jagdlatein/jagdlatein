// Actual Main/ReactDOM lifetimes with synthetic settings/update endpoints.
// Router/link/layout and map/picker/other child tools are explicit UI doubles;
// this tests ownership/focus/import integration, not real maps or provider data.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{createRoot}=local('react-dom/client'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const wrap=fn=>({__esModule:true,default:fn}),propsOf=n=>n?.[Object.keys(n).find(k=>k.startsWith('__reactProps$'))];
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return{promise,resolve}};
const rectangle={type:'Polygon',coordinates:[[[8.12,47.12],[8.13,47.12],[8.13,47.13],[8.12,47.13],[8.12,47.12]]]};
const settings=()=>({version:1,activeId:'one',territories:['one','two'].map(id=>({id,name:'SYNTHETIC-'+id,country:'CH',region:'SG',boundary:null,facilities:[],observations:[]})),channels:{email:false,push:false}});
async function fixture(t,query={},initial=settings()){
 const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier',pretendToBeVisual:true}),saved=new Map(),calls=[],maps=[],pickers=[],pushes=[],scrolls=[],errors=[],frames=[],downloads=[];let disposed=false,before;
 const assign=(k,v)=>{saved.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v})};
 for(const k of ['window','document','navigator','HTMLElement'])assign(k,dom.window[k]);assign('IS_REACT_ACT_ENVIRONMENT',true);
 dom.window.scrollTo=options=>scrolls.push(['window',options]);dom.window.HTMLElement.prototype.scrollIntoView=function(options){scrolls.push(['element',options])};
 dom.window.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};dom.window.cancelAnimationFrame=()=>{};
 const router={isReady:true,pathname:'/mein-revier',query:{},asPath:'',push(href,_as,options){const job={href,options,...deferred()};pushes.push(job);return job.promise}};
 function route(next,hash=''){router.query=next;router.asPath='/mein-revier'+(Object.keys(next).length?'?'+new URLSearchParams(next):'')+hash;dom.window.history.replaceState({},'',router.asPath)}route(query);
 assign('fetch',(url,options={})=>{assert.ok(url==='/api/account/revier'||url.startsWith('/api/revier/updates?'));const call={url,options,...deferred()};calls.push(call);if(url.startsWith('/api/revier/updates?'))return Promise.resolve(Response.json({accountKey:account,sources:[],checkedAt:'2026-11-29T17:00:00.000Z'}));return call.promise});
 let account=A;
 const oldError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));oldError(...args)};
 const Empty=()=>null,Layout=({children,title})=>React.createElement('main',null,React.createElement('h1',{'data-learning-page-start':'',tabIndex:-1},title),children);
 const Link=({children,href,shallow,scroll,prefetch,...rest})=>React.createElement('a',{...rest,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query||{})},children);
 const Canvas=props=>{maps.push(props);return React.createElement('section',{'data-map-double':'','data-revier-map':'','data-map-tools-open':'false','data-map-sketch-open':'false','data-panel-open':String(props.externalPanelOpen)},React.createElement('button',{onClick:props.onBoundary},'Test Grenze öffnen'))};
 const Picker=props=>{pickers.push(props);return React.createElement('section',{'data-picker-double':'','data-territory':props.territory.id})};
 const client=createLoader()('lib/revier-client.js');
 const Component=createLoader({'next/router':{useRouter:()=>router},'next/link':wrap(Link),'./LearningToolLayout':wrap(Layout),'./AppIcon':wrap(Empty),'./RevierMapCanvas':wrap(Canvas),'./RevierBoundaryPicker':wrap(Picker),'./RevierPlanning':wrap(Empty),'./RevierWeather':wrap(Empty),'./RevierTeam':wrap(Empty),'../lib/revier-client':{...client,downloadRevierFile:(content,name)=>downloads.push({content,name})},'./PageMenu':wrap(({children})=>React.createElement('nav',null,children))})('components/MeinRevier.js').default;
 function Wrapper(){React.useLayoutEffect(()=>{const fn=before;before=null;fn?.()});return React.createElement(Component)}
 const container=dom.window.document.getElementById('root'),root=createRoot(container);
 const act=async fn=>React.act(async()=>{await fn?.();await new Promise(done=>setImmediate(done));await new Promise(done=>setImmediate(done))});
 const render=async early=>{before=early;await act(()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Wrapper))))};
 const ready=async(key=A)=>{account=key;const call=calls.filter(x=>x.url==='/api/account/revier'&&!x.options.method).at(-1);assert.ok(call);await act(()=>call.resolve(Response.json({accountKey:key,revision:2,settings:initial,deliveryReady:false,delivery:{message:'Synthetic delivery disabled'}})));await act(()=>frames.splice(0).forEach(fn=>fn()));scrolls.length=0};
 const button=label=>{const found=[...container.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(found.length,1,label);return found[0]};
 const click=label=>act(()=>button(label).dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 const details=()=>container.querySelector('details.boundaryTools');
 const unmount=async()=>{if(!disposed){disposed=true;await act(()=>root.unmount())}};
 t.after(async()=>{try{await unmount();await act(()=>calls.forEach(c=>c.resolve(Response.json({}))));assert.equal(errors.filter(s=>/not wrapped in act|unmounted component|Cannot update a component/i.test(s)).length,0);}finally{console.error=oldError;dom.window.close();for(const[k,d]of saved)d?Object.defineProperty(globalThis,k,d):delete globalThis[k]}});
 await render();await ready();return{dom,container,calls,maps,pickers,pushes,scrolls,downloads,act,ready,button,click,details,unmount,get map(){return maps.at(-1)},async route(next,early,hash=''){route(next,hash);await render(early)},path:raw=>dom.window.history.replaceState({},'',raw)};
}

test('map boundary opens one controlled overlay, focuses its heading without scrolling and preserves the map owner',async t=>{
 const h=await fixture(t);assert.equal(h.details().open,false);assert.equal(h.map.externalPanelOpen,false);const scope=h.map.scopeKey,territories=h.map.territories,calls=h.calls.length;await h.click('Test Grenze öffnen');assert.equal(h.details().open,true);assert.equal(h.map.externalPanelOpen,true);assert.equal(h.map.scopeKey,scope);assert.equal(h.map.territories,territories);assert.equal(h.dom.window.document.activeElement.textContent,'Reviergrenze verwalten');assert.equal(h.scrolls.length,0);assert.equal(h.calls.length,calls);assert.equal(h.pushes.length,0);await h.click('Grenzverwaltung schliessen');assert.equal(h.details().open,false);assert.equal(h.map.externalPanelOpen,false);assert.equal(h.scrolls.length,0);
});

test('native close synchronizes Main and old close/toggle callbacks cannot close a newly opened ticket',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const node=h.details(),oldClose=propsOf(h.button('Grenzverwaltung schliessen')).onClick,oldToggle=propsOf(node).onToggle;await h.act(()=>{node.open=false;oldToggle({currentTarget:node,target:node})});assert.equal(h.map.externalPanelOpen,false);await h.click('Test Grenze öffnen');await h.act(()=>{oldClose();oldToggle({currentTarget:node,target:node})});assert.equal(h.details().open,true);assert.equal(h.map.externalPanelOpen,true);await h.click('Grenzverwaltung schliessen');assert.equal(h.map.externalPanelOpen,false);
});

test('raw URL changes block an old open before router render; a new territory clears open state before cleanup',async t=>{
 const h=await fixture(t);const oldOpen=h.map.onBoundary;h.path('/mein-revier#changed');await h.act(()=>oldOpen());assert.equal(h.details().open,false);h.path('/mein-revier');await h.click('Test Grenze öffnen');const node=h.details(),oldClose=propsOf(h.button('Grenzverwaltung schliessen')).onClick,oldToggle=propsOf(node).onToggle;await h.route({revier:'two'},()=>{oldOpen();oldClose();oldToggle({currentTarget:node,target:node})});assert.equal(h.details().open,false);assert.equal(h.map.externalPanelOpen,false);assert.match(h.container.textContent,/SYNTHETIC-two/);await h.click('Test Grenze öffnen');assert.equal(h.map.externalPanelOpen,true);await h.act(()=>oldClose());assert.equal(h.map.externalPanelOpen,true);
});

test('account invalidation, new generation and unmount reject old overlay actions',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const oldOpen=h.map.onBoundary,node=h.details(),oldClose=propsOf(h.button('Grenzverwaltung schliessen')).onClick,oldToggle=propsOf(node).onToggle,invalid=h.map.onSessionInvalid;await h.act(()=>invalid('Synthetic account changed'));assert.equal(Boolean(h.details()),false);await h.act(()=>{oldOpen();oldClose();oldToggle({currentTarget:node,target:node})});await h.click('Erneut laden');await h.ready(B);assert.equal(h.details().open,false);await h.click('Test Grenze öffnen');await h.act(()=>{oldOpen();oldClose();oldToggle({currentTarget:node,target:node})});assert.equal(h.details().open,true);await h.unmount();await h.act(()=>{oldOpen();oldClose();oldToggle({currentTarget:node,target:node})});assert.equal(h.container.innerHTML,'');
});

test('logout closes the overlay and retained native callbacks cannot restore linked open state',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const node=h.details(),oldOpen=h.map.onBoundary,oldClose=propsOf(h.button('Grenzverwaltung schliessen')).onClick,oldToggle=propsOf(node).onToggle;await h.act(()=>{h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout'));oldOpen();oldClose();oldToggle({currentTarget:node,target:node})});assert.equal(Boolean(h.details()),false);assert.equal(Boolean(h.container.querySelector('[data-map-double]')),false);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('original file preview and explicit import adoption remain intact and only mark a local draft',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const input=h.details().querySelector('input[type=file]'),source=JSON.stringify(rectangle);await h.act(()=>propsOf(input).onChange({target:{value:'synthetic',files:[{name:'boundary.geojson',size:source.length,text:async()=>source}]}}));assert.ok(h.details().querySelector('[aria-label="Importvorschau"]'));assert.match(h.details().textContent,/Grenze aus der Datei.*neuen Grenzentwurf/);await h.click('Import übernehmen · vorhandene Einträge behalten');assert.equal(h.details().open,false);assert.equal(h.map.externalPanelOpen,false);assert.deepEqual(h.map.territory.boundary,rectangle);assert.match(h.container.textContent,/Ungespeicherter Entwurf/);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);assert.equal(h.pushes.length,0);
});

test('all source notes remain once at the overlay end in map mode and at page end in another view',async t=>{
 const h=await fixture(t);let notes=[...h.container.querySelectorAll('details')].filter(n=>n.querySelector('summary')?.textContent==='Quellen und Grenzen');assert.equal(notes.length,1);assert.equal(notes[0].parentElement,h.details());assert.equal(h.details().lastElementChild,notes[0]);assert.equal(notes[0].open,false);assert.match(notes[0].textContent,/Google-Earth-Bilder sind keine Livebilder/);assert.equal(h.details().querySelector('a[href="https://earth.google.com/web/"]').rel,'noopener noreferrer');await h.route({ansicht:'wissen'});notes=[...h.container.querySelectorAll('details')].filter(n=>n.querySelector('summary')?.textContent==='Quellen und Grenzen');assert.equal(notes.length,1);assert.equal(Boolean(h.details()),false);assert.equal(notes[0].open,false);
});

function entryField(h,label){const panel=h.container.querySelector('[data-map-entry-panel]');assert.ok(panel,'Map entry panel exists');const node=[...panel.querySelectorAll('label')].find(n=>n.textContent.startsWith(label));assert.ok(node,label);return node.querySelector('input,select,textarea');}
async function field(h,label,value){await h.act(()=>propsOf(entryField(h,label)).onChange({target:{value}}));}
async function openEntry(h,position=[8.12345678,47.12345678]){let accepted;await h.act(async()=>{accepted=await h.map.onCreateAt(position)});return accepted;}
async function submitEntry(h){const form=h.container.querySelector('[data-map-entry-panel] form');assert.ok(form);await h.act(()=>propsOf(form).onSubmit({preventDefault(){}}));}

const dateError=/gültiges Datum mit Uhrzeit/i,invalidDraft=/Bitte prüfe die Angaben/i;
const mapEntry=h=>h.container.querySelector('[data-map-entry-panel]');
const writes=h=>h.calls.filter(call=>call.options.method==='PUT');
async function invalidDate(h,date=''){
 await field(h,'Eintrag','observation');
 await field(h,'Wildart / Beobachtung','Testart');
 await field(h,'Beobachtete Anzahl','2');
 // Invoke the actual submit callback even when the native required field would block a click.
 await field(h,'Beobachtet am',date);await submitEntry(h);
 const complaints=[...h.container.querySelectorAll('[role=alert]')].filter(node=>dateError.test(node.textContent));
 assert.equal(complaints.length,1);assert.ok(mapEntry(h).contains(complaints[0]));
 assert.equal(h.map.territory.observations.length,0);
}

test('A sighting date error belongs only to its entry type. An old submit cannot poison a facility at the same point',async t=>{
 const h=await fixture(t);await openEntry(h);await invalidDate(h);
 const stale=propsOf(mapEntry(h).querySelector('form')).onSubmit;
 await field(h,'Eintrag','facility');
 assert.equal(entryField(h,'Eintrag').value,'facility');
 await h.act(()=>stale({preventDefault(){}}));
 assert.doesNotMatch(h.container.textContent,dateError);
 assert.equal(h.map.territory.facilities.length,0);
 await field(h,'Bezeichnung','Teststand');await submitEntry(h);
 assert.deepEqual(h.map.territory.facilities[0].position,[8.123457,47.123457]);
 assert.equal(h.map.territory.observations.length,0);
 assert.equal(writes(h).length,0);assert.equal(h.pushes.length,0);
});

test('Cancelling an invalid sighting removes its alert from the map, boundary tools and next point',async t=>{
 const h=await fixture(t);await openEntry(h);await invalidDate(h,'2026-02-30T12:30');
 const old=propsOf(entryField(h,'Beobachtet am')).onChange;
 await h.click('Abbrechen');
 assert.ok(!mapEntry(h));assert.doesNotMatch(h.container.textContent,dateError);
 await h.click('Test Grenze öffnen');assert.doesNotMatch(h.details().textContent,dateError);
 await h.click('Grenzverwaltung schliessen');await openEntry(h,[8.24,47.32]);
 await h.act(()=>old({target:{value:''}}));
 assert.doesNotMatch(h.container.textContent,dateError);
 await submitEntry(h);
 assert.deepEqual(h.map.territory.facilities[0].position,[8.24,47.32]);
 assert.equal(h.map.territory.observations.length,0);assert.equal(writes(h).length,0);
});

test('Correcting a rejected date keeps the sighting data and commits the selected point only once',async t=>{
 const h=await fixture(t);await openEntry(h);await invalidDate(h,'2026-04-31T10:15');
 assert.equal(entryField(h,'Wildart / Beobachtung').value,'Testart');
 await field(h,'Beobachtet am','2026-04-30T10:15');
 assert.doesNotMatch(h.container.textContent,dateError);
 assert.equal(h.map.territory.observations.length,0);
 await submitEntry(h);
 assert.ok(!mapEntry(h));assert.equal(h.map.territory.observations.length,1);
 const sighting=h.map.territory.observations[0];
 assert.equal(sighting.species,'Testart');assert.equal(sighting.count,2);
 assert.equal(sighting.observedAt,new Date('2026-04-30T10:15').toISOString());
 assert.deepEqual(sighting.position,[8.123457,47.123457]);assert.equal(writes(h).length,0);
});

test('Rejected map settings stay local to the invalid form and do not follow type changes or close',async t=>{
 const h=await fixture(t);await openEntry(h);
 await field(h,'Kommentar','x'.repeat(281));await submitEntry(h);
 assert.match(mapEntry(h).textContent,invalidDraft);
 assert.equal(h.map.territory.facilities.length,0);
 await field(h,'Eintrag','observation');assert.doesNotMatch(h.container.textContent,invalidDraft);
 await field(h,'Wildart / Beobachtung','Testart');await field(h,'Beobachtet am','2026-05-03T17:30');
 await field(h,'Beobachtete Anzahl','10001');await submitEntry(h);
 assert.match(mapEntry(h).textContent,invalidDraft);
 await h.click('Karteneintrag schliessen');
 assert.doesNotMatch(h.container.textContent,invalidDraft);
 assert.equal(h.map.territory.observations.length,0);assert.equal(writes(h).length,0);
});

test('A failed account save and its unsaved marker survive an unrelated map validation error and cancellation',async t=>{
 const h=await fixture(t),warning='Synthetischer Speicherfehler';
 await openEntry(h);await submitEntry(h);await h.click('Im Konto speichern');
 assert.equal(writes(h).length,1);
 await h.act(()=>writes(h)[0].resolve(Response.json({message:warning},{status:503})));
 const saveFailed=()=>assert.ok([...h.container.querySelectorAll('[role=alert]')].some(node=>
   !node.closest('[data-map-entry-panel]')&&node.textContent===warning));
 saveFailed();
 await openEntry(h,[8.35,47.41]);await invalidDate(h);
 saveFailed();assert.ok(mapEntry(h).textContent.includes(warning));
 await field(h,'Eintrag','facility');
 await field(h,'Bezeichnung','');await submitEntry(h);assert.match(mapEntry(h).textContent,invalidDraft);
 await h.click('Abbrechen');
 saveFailed();
 assert.doesNotMatch(h.container.textContent,invalidDraft);assert.doesNotMatch(h.container.textContent,dateError);
 assert.match(h.container.textContent,/Ungespeicherter Entwurf/);
 assert.equal(h.map.territory.facilities.length,1);assert.equal(writes(h).length,1);
 assert.equal(h.button('Im Konto speichern').disabled,false);assert.equal(h.pushes.length,0);
 await h.click('Im Konto speichern');
 const retry=writes(h)[1];
 assert.deepEqual(JSON.parse(retry.options.body),JSON.parse(writes(h)[0].options.body));
 await h.act(()=>retry.resolve(Response.json({accountKey:A,revision:3,settings:JSON.parse(retry.options.body)})));
 assert.ok(!h.container.textContent.includes(warning));
 assert.doesNotMatch(h.container.textContent,/Ungespeicherter Entwurf/);
 assert.match(h.container.textContent,/Dein Revier ist im Konto gespeichert/);
});

test('a map point opens the shared local form and explicit Add shows a draft marker without navigating or autosaving',async t=>{
 const h=await fixture(t),scope=h.map.scopeKey,metadata=h.map.territories,path=h.dom.window.location.href;assert.equal(await openEntry(h),true);assert.equal(h.map.externalPanelOpen,true);const panel=h.container.querySelector('[data-map-entry-panel]'),extra=panel.querySelector('details');assert.equal(extra.querySelector('summary').textContent,'Weitere Angaben');assert.equal(extra.open,false);assert.equal(entryField(h,'Kommentar').closest('details'),extra);assert.doesNotMatch(panel.textContent,/Breitengrad|Längengrad|Koordinaten/);assert.equal(h.dom.window.document.activeElement.textContent,'Einrichtung setzen');assert.equal(h.pushes.length,0);assert.equal(h.map.territory.facilities.length,0);await field(h,'Bezeichnung','Kanzel');await field(h,'Symbol','hochsitz');await field(h,'Kommentar','Nur eigener Kommentar');await submitEntry(h);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(h.map.externalPanelOpen,false);assert.equal(h.map.territory.facilities.length,1);assert.equal(h.map.territory.facilities[0].name,'Kanzel');assert.deepEqual(h.map.territory.facilities[0].position,[8.123457,47.123457]);assert.equal(h.map.territory.facilities[0].note,'Nur eigener Kommentar');assert.equal(h.map.scopeKey,scope);assert.equal(h.map.territories,metadata,'Pin changes do not replace boundary-only map metadata');assert.equal(h.dom.window.location.href,path);assert.match(h.container.textContent,/Ungespeicherter Entwurf/);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('switching to sighting keeps the chosen point and uses the same validated Add logic',async t=>{
 const h=await fixture(t);await openEntry(h);await field(h,'Eintrag','observation');assert.equal(entryField(h,'Eintrag').value,'observation');await field(h,'Wildart / Beobachtung','Reh');await field(h,'Beobachtete Anzahl','2');await field(h,'Beobachtet am','2026-11-29T18:05');await field(h,'Kommentar','Eigene Beobachtung');await submitEntry(h);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(h.map.territory.facilities.length,0);assert.equal(h.map.territory.observations.length,1);assert.equal(h.map.territory.observations[0].species,'Reh');assert.equal(h.map.territory.observations[0].count,2);assert.deepEqual(h.map.territory.observations[0].position,[8.123457,47.123457]);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);assert.equal(h.pushes.length,0);
});

test('cancel, superseded position, retained form and old close cannot write or close the next map form',async t=>{
 const h=await fixture(t),oldPrepare=h.map.onCreateAt;assert.equal(await openEntry(h),true);let second;await h.act(async()=>{second=await oldPrepare([8.3,47.3])});assert.equal(second,false);await field(h,'Bezeichnung','Discard');const oldForm=propsOf(h.container.querySelector('[data-map-entry-panel] form')).onSubmit,oldClose=propsOf(h.button('Karteneintrag schliessen')).onClick,oldChange=propsOf(entryField(h,'Bezeichnung')).onChange;await h.click('Abbrechen');assert.equal(h.map.territory.facilities.length,0);assert.equal(await openEntry(h,[8.2,47.2]),true);await h.act(()=>{oldChange({target:{value:'Stale'}});oldForm({preventDefault(){}});oldClose()});assert.ok(h.container.querySelector('[data-map-entry-panel]'));assert.equal(entryField(h,'Bezeichnung').value,'Hochsitz');assert.equal(h.map.territory.facilities.length,0);await submitEntry(h);assert.deepEqual(h.map.territory.facilities[0].position,[8.2,47.2]);await openEntry(h);await h.click('Karteneintrag schliessen');assert.equal(h.map.territory.facilities.length,1);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('raw URL, territory switch and unmount block retained map-form changes and submission before cleanup',async t=>{
 const h=await fixture(t);await openEntry(h);await field(h,'Bezeichnung','Stale form');const oldForm=propsOf(h.container.querySelector('[data-map-entry-panel] form')).onSubmit,oldChange=propsOf(entryField(h,'Bezeichnung')).onChange,oldClose=propsOf(h.button('Karteneintrag schliessen')).onClick;h.path('/mein-revier#changed');await h.act(()=>{oldChange({target:{value:'Not accepted'}});oldForm({preventDefault(){}});oldClose()});assert.equal(h.map.territory.facilities.length,0);await h.route({revier:'two'},()=>{oldChange({target:{value:'Not accepted'}});oldForm({preventDefault(){}});oldClose()});assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(h.map.territory.id,'two');assert.equal(h.map.territory.facilities.length,0);await h.unmount();await h.act(()=>{oldChange({target:{value:'After unmount'}});oldForm({preventDefault(){}});oldClose()});assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('invalid map fields remain in the local form; adding never bypasses the existing field limits',async t=>{
 const h=await fixture(t);assert.equal(await openEntry(h,[181,47]),false);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);await openEntry(h);await field(h,'Bezeichnung','');await submitEntry(h);assert.ok(h.container.querySelector('[data-map-entry-panel]'));assert.equal(h.map.territory.facilities.length,0);assert.match(h.container.querySelector('[data-map-entry-panel] [role=alert]').textContent,/Bitte prüfe die Angaben/);await field(h,'Bezeichnung','Valid');await field(h,'Kommentar','x'.repeat(281));await submitEntry(h);assert.equal(h.map.territory.facilities.length,0);assert.ok(h.container.querySelector('[data-map-entry-panel]'));assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('map Add handlers cannot cross immediate logout or a renewed account generation',async t=>{
 const h=await fixture(t);await openEntry(h);await field(h,'Bezeichnung','Old account');const oldForm=propsOf(h.container.querySelector('[data-map-entry-panel] form')).onSubmit,oldChange=propsOf(entryField(h,'Bezeichnung')).onChange,oldClose=propsOf(h.button('Karteneintrag schliessen')).onClick,oldPrepare=h.map.onCreateAt;await h.act(()=>{h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout'));oldChange({target:{value:'Too late'}});oldForm({preventDefault(){}});oldClose()});assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);assert.equal(Boolean(h.container.querySelector('[data-map-double]')),false);await h.click('Erneut laden');await h.ready(B);await openEntry(h,[8.4,47.4]);await h.act(async()=>{oldChange({target:{value:'Wrong account'}});oldForm({preventDefault(){}});oldClose();assert.equal(await oldPrepare([8.5,47.5]),false)});assert.equal(h.map.accountKey,B);assert.equal(entryField(h,'Bezeichnung').value,'Hochsitz');assert.equal(h.map.territory.facilities.length,0);await submitEntry(h);assert.deepEqual(h.map.territory.facilities[0].position,[8.4,47.4]);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('boundary and entry panels are mutually exclusive even for retained direct callbacks',async t=>{
 const h=await fixture(t),prepare=h.map.onCreateAt,openBoundary=h.map.onBoundary;await h.click('Test Grenze öffnen');let accepted;await h.act(async()=>{accepted=await prepare([8.1,47.1])});assert.equal(accepted,false);assert.equal(h.details().open,true);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),false);await h.click('Grenzverwaltung schliessen');assert.equal(await openEntry(h),true);await h.act(()=>openBoundary());assert.equal(h.details().open,false);assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')),true);assert.equal(h.map.externalPanelOpen,true);assert.equal(h.pushes.length,0);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('a retained file selection from a closed boundary panel cannot even start reading',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const oldRead=propsOf(h.details().querySelector('input[type=file]')).onChange;await h.click('Grenzverwaltung schliessen');let reads=0;await h.act(()=>oldRead({target:{value:'synthetic',files:[{name:'boundary.geojson',size:10,text:async()=>{reads++;return JSON.stringify(rectangle)}}]}}));assert.equal(reads,0);assert.equal(Boolean(h.details().querySelector('[aria-label="Importvorschau"]')),false);assert.equal(h.map.territory.boundary,null);
});

test('closing and reopening the boundary panel rejects a pending file and retained official selection',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const oldSelect=h.pickers.at(-1).onSelect,pending=deferred(),source=JSON.stringify(rectangle);await h.act(()=>{propsOf(h.details().querySelector('input[type=file]')).onChange({target:{value:'synthetic',files:[{name:'boundary.geojson',size:source.length,text:()=>pending.promise}]}})});await h.click('Grenzverwaltung schliessen');await h.click('Test Grenze öffnen');await h.act(()=>{pending.resolve(source);oldSelect(rectangle,'Synthetic official source',undefined)});assert.equal(Boolean(h.details().querySelector('[aria-label="Importvorschau"]')),false);assert.equal(h.map.territory.boundary,null);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('closing boundary management cancels its preview and retained Apply cannot change a later map draft',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const source=JSON.stringify(rectangle);await h.act(()=>propsOf(h.details().querySelector('input[type=file]')).onChange({target:{value:'synthetic',files:[{name:'boundary.geojson',size:source.length,text:async()=>source}]}}));assert.ok(h.details().querySelector('[aria-label="Importvorschau"]'));const oldApply=propsOf(h.button('Import übernehmen · vorhandene Einträge behalten')).onClick;await h.click('Grenzverwaltung schliessen');await h.act(()=>oldApply());assert.equal(h.map.territory.boundary,null);assert.doesNotMatch(h.container.textContent,/Ungespeicherter Entwurf/);await h.click('Test Grenze öffnen');assert.equal(Boolean(h.details().querySelector('[aria-label="Importvorschau"]')),false);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

test('only the current open boundary export can download the unchanged KML; closed and unmounted exports are inert',async t=>{
 const h=await fixture(t);await h.click('Test Grenze öffnen');const source=JSON.stringify(rectangle);await h.act(()=>propsOf(h.details().querySelector('input[type=file]')).onChange({target:{value:'synthetic',files:[{name:'boundary.geojson',size:source.length,text:async()=>source}]}}));await h.click('Import übernehmen · vorhandene Einträge behalten');await h.click('Test Grenze öffnen');const oldExport=propsOf(h.button('Für Google Earth exportieren')).onClick;await h.click('Für Google Earth exportieren');assert.equal(h.downloads.length,1);assert.equal(h.downloads[0].name,'jagdlatein-mein-revier.kml');assert.match(h.downloads[0].content,/<Polygon>/);assert.match(h.downloads[0].content,/8\.12,47\.12/);await h.click('Grenzverwaltung schliessen');await h.act(()=>oldExport());assert.equal(h.downloads.length,1);await h.unmount();await h.act(()=>oldExport());assert.equal(h.downloads.length,1);assert.equal(h.calls.filter(c=>c.options.method==='PUT').length,0);
});

const { file, square, zip, wgs } = require('./helpers/revier-shape-fixture.cjs');
const shapeSettings = region => {
  const initial = settings();
  Object.assign(initial.territories[0], { country: 'DE', region });
  return initial;
};
const shapeUpload = read => ({target: {value: 'local', files: [{ name: 'Grenze.ZIP', size: 800, arrayBuffer: read }]}});
for (const region of ['BW', 'BY']) test(region + ' previews only the polygon of a local archive and requires explicit adoption', async t => {
  const h = await fixture(t, {}, shapeSettings(region));
  await h.click('Test Grenze öffnen');
  const input = h.details().querySelector('input[type=file]');
  assert.match(input.accept, /\.zip/);
  assert.equal(!!h.details().querySelector('a[href*="wildtierportal-bw.de"]'), region === 'BW');
  const ring = square(region === 'BY' ? 12 : 8.2, 48.1);
  const packet = zip([{ name: 'test.shp', content: file([ring]) }, { name: 'test.prj', content: wgs },
    { name: 'test.dbf', content: 'Never-display-personal-fields' }]);
  const calls = h.calls.length;
  await h.act(() => propsOf(input).onChange(shapeUpload(async () => packet)));
  assert.ok(h.details().querySelector('[aria-label="Importvorschau"] svg path'), h.details().textContent.slice(0, 220));
  assert.doesNotMatch(h.details().textContent, /Never-display/);
  assert.equal(h.map.territory.boundary, null);
  assert.equal(h.calls.length, calls);
  await h.click('Import übernehmen · vorhandene Einträge behalten');
  assert.deepEqual(h.map.territory.boundary, { type: 'Polygon', coordinates: [ring] });
  assert.ok(!h.map.territory.boundarySource);
  assert.match(h.container.textContent, /Ungespeicherter Entwurf/);
  assert.equal(h.calls.filter(c => c.options.method === 'PUT').length, 0);
});
test('A closed shape import cannot report a stale error and Swiss file selection stays unchanged', async t => {
  const h = await fixture(t, {}, shapeSettings('BW'));
  await h.click('Test Grenze öffnen');
  const wait = deferred(), handler = propsOf(h.details().querySelector('input[type=file]')).onChange;
  let pending;
  await h.act(() => { pending = handler(shapeUpload(() => wait.promise)); });
  await h.click('Grenzverwaltung schliessen');
  await h.click('Test Grenze öffnen');
  await h.act(async () => { wait.resolve(new Uint8Array(4)); await pending; });
  assert.equal(h.map.territory.boundary, null);
  assert.ok(!h.details().querySelector('[aria-label="Importvorschau"]'));
  assert.doesNotMatch(h.container.textContent, /ZIP ist beschädigt/);
  await h.route({revier: 'two'});
  assert.equal(h.map.territory.region, 'SG');
  assert.equal(h.details().querySelector('input[type=file]').accept, '.kml,.geojson,.json');
});

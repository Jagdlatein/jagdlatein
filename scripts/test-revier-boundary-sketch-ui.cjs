// Actual Main/Canvas/Google components and React effects. All accounts, map
// points, SDK events and HTTP responses are isolated synthetic doubles.
// No official geometry, browser automation, storage, provider, GPS or save.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {createLoader}=require('./helpers/project-module.cjs');
const fixturePath=path.join(__dirname,'test-revier-google-direct.cjs');
const fixtureText=fs.readFileSync(fixturePath,'utf8'),fixtureEnd=fixtureText.indexOf('\nconst placeResult=');
assert.ok(fixtureEnd>0&&!fixtureText.slice(0,fixtureEnd).includes('\ntest('));
const fixtureModule={exports:{}};
new Function('require','module','exports',fixtureText.slice(0,fixtureEnd)+'\nmodule.exports={fixture,territory,propsOf};')(createRequire(fixturePath),fixtureModule,fixtureModule.exports);
const {fixture,territory,propsOf}=fixtureModule.exports;
const ACCOUNT='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROUTE='/mein-revier?ansicht=karte',math=createLoader()('lib/revier-map-view.js');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
// Keep drawing-only no-request assertions independent of newly added sources.
// SG source lifecycles and its external-map link are tested explicitly below.
const privateTerritory=(extra={})=>territory({region:'BL',boundary:null,facilities:[{id:'synthetic-seat',name:'PRIVATE_SEAT',type:'hochsitz',note:'PRIVATE_FACILITY_NOTE',position:[8,47]}],observations:[{id:'synthetic-sighting',species:'Reh',count:2,observedAt:'2026-12-01T08:00:00.000Z',note:'PRIVATE_SIGHTING_NOTE',position:[8,47]}],...extra});
const originalPolygon={type:'Polygon',coordinates:[[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]]};
const originalSource={sourceId:'ch-lu-jagdrevx-20241003',featureId:'12',datasetDate:'2024-10-03',fetchedAt:'2026-11-28T12:00:00.000Z',changed:false};
const buttons=h=>[...h.container.querySelectorAll('button')];
const surface=h=>h.container.querySelector('svg.surface');
async function googlePoint(h,point){const host=h.container.querySelector('[data-revier-google-map]'),listener=h.sdk.maps.at(-1).listeners.find(item=>item.name==='click'&&!item.removed);assert.ok(host);assert.ok(listener,'Current synthetic Google map click handler');const event={pointerId:1,button:0};await h.act(()=>{propsOf(host).onPointerDownCapture(event);propsOf(host).onPointerUpCapture(event);listener.handler({latLng:{lng:()=>point[0],lat:()=>point[1]}})});}
async function pointer(h,type,{x=100,y=200,id=1,touch=false,primary=true,...extra}={}){const node=surface(h);assert.ok(node);await h.act(()=>propsOf(node)[type]({clientX:x,clientY:y,pointerId:id,pointerType:touch?'touch':'mouse',button:0,isPrimary:primary,currentTarget:node,preventDefault(){},...extra}));}
async function tap(h,x,y,id=1){await pointer(h,'onPointerDown',{x,y,id});await pointer(h,'onPointerUp',{x,y,id});}
function noSideEffects(h,calls){assert.equal(h.requests.length,calls);assert.equal(h.external.length,0);assert.equal(h.location.length,0);assert.equal(h.created.length,0);assert.equal(h.sdk.geocodes.length,0);assert.equal(h.requests.filter(item=>item.options?.method&&item.options.method!=='GET').length,0);}
const sketchPanel=h=>h.container.querySelector('[aria-label="Eigene Grenze zeichnen"]:not(button)');
const sketchOverlay=h=>h.container.querySelector('svg.sketchOverlay');
const count=h=>sketchOverlay(h)?.querySelectorAll('circle').length||0;
const TRIANGLE=[[8.001,47.001],[8.006,47.001],[8.006,47.006]];
const closed=points=>({type:'Polygon',coordinates:[[...points.map(point=>[...point]),[...points[0]]]]});
async function ready(t,{renderer='google',initial={},onSketchBoundary=()=>true}={}){
  const h=await fixture(t,{configuration:renderer==='google'?undefined:{enabled:'false',apiKey:''},initial:{territory:privateTerritory(),onSketchBoundary,...initial}});
  if(renderer==='google')await h.finish();else await h.click('Nur Grenzen anzeigen');
  return h;
}
async function tools(h){if(!h.container.querySelector('aside[aria-label="Kartenebenen"]'))await h.click('Kartenebenen');}
async function start(h){await tools(h);await h.click('Eigene Grenze zeichnen');assert.ok(sketchPanel(h));assert.equal(count(h),0);assert.match(sketchPanel(h).textContent,/Eigene Skizze, keine amtliche Grenze/);}
async function triangle(h){for(const point of TRIANGLE)await googlePoint(h,point);assert.equal(count(h),3);}

test('Three explicit Google map points preview an exact closed own polygon without changing any private data or saving',async t=>{
  const previews=[],h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await start(h);assert.equal(h.button('Grenze zur Vorschau').disabled,true);await triangle(h);assert.equal(previews.length,0);
  const overlay=sketchOverlay(h);assert.equal(overlay.querySelectorAll('polyline').length,1);assert.equal(overlay.querySelectorAll('path').length,1);assert.equal(h.button('Grenze zur Vorschau').disabled,false);
  await h.click('Grenze zur Vorschau');assert.deepEqual(previews,[closed(TRIANGLE)]);assert.equal(sketchPanel(h),null);assert.deepEqual(h.props.territory,before);noSideEffects(h,calls);
});

test('Centre point, Undo and Cancel operate only on the current sketch and retain the original licensed source',async t=>{
  const previews=[],h=await ready(t,{initial:{territory:privateTerritory({region:'LU',boundary:originalPolygon,boundarySource:originalSource})},onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await start(h);assert.match(sketchPanel(h).textContent,/bestehende Grenze.*Übernahme ersetzt/);await h.click('Punkt in Kartenmitte');assert.equal(count(h),1);
  const oldUndo=propsOf(h.button('Rückgängig')).onClick;await googlePoint(h,TRIANGLE[0]);assert.equal(count(h),2);await h.act(()=>oldUndo());assert.equal(count(h),2,'A handler for the previous point revision cannot edit the current sketch');
  await h.click('Rückgängig');assert.equal(count(h),1);await h.click('Abbrechen');assert.equal(sketchPanel(h),null);assert.equal(previews.length,0);assert.deepEqual(h.props.territory,before);
  await start(h);assert.equal(count(h),0);assert.deepEqual(h.props.territory.boundarySource,originalSource);noSideEffects(h,calls);
});

test('Collinear points fail closed at preview and correcting the current sketch succeeds without a repaired polygon',async t=>{
  const previews=[],h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await start(h);for(const point of [[8,47],[8.01,47],[8.02,47]])await googlePoint(h,point);await h.click('Grenze zur Vorschau');
  assert.equal(previews.length,0);assert.equal(count(h),3);assert.ok(sketchPanel(h).querySelector('[role="alert"]'));assert.equal(h.button('Grenze zur Vorschau').disabled,false);
  await h.click('Rückgängig');await googlePoint(h,[8.01,47.01]);await h.click('Grenze zur Vorschau');assert.deepEqual(previews,[closed([[8,47],[8.01,47],[8.01,47.01]])]);assert.deepEqual(h.props.territory,before);noSideEffects(h,calls);
});

test('Pending preview is single-flight; false, rejection and a thrown callback stay editable before a successful explicit retry',async t=>{
  const pending=deferred(),previews=[];let reply=()=>pending.promise;
  const h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return reply()}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await start(h);await triangle(h);const submit=propsOf(h.button('Grenze zur Vorschau')).onClick,undo=propsOf(h.button('Rückgängig')).onClick,cancel=propsOf(h.button('Abbrechen')).onClick,add=propsOf(h.button('Punkt in Kartenmitte')).onClick;
  await h.act(()=>{submit();submit();undo();cancel();add()});assert.equal(previews.length,1);assert.equal(count(h),3);assert.equal(h.button('Vorschau wird vorbereitet …').disabled,true);
  await h.act(()=>pending.resolve(false));assert.match(sketchPanel(h).textContent,/Vorschau konnte nicht geöffnet/);assert.equal(count(h),3);
  reply=()=>Promise.reject(Error('Synthetic rejected preview'));await h.click('Grenze zur Vorschau');assert.equal(previews.length,2);assert.match(sketchPanel(h).textContent,/Vorschau konnte nicht geöffnet/);
  reply=()=>{throw Error('Synthetic thrown preview')};await h.click('Grenze zur Vorschau');assert.equal(previews.length,3);assert.match(sketchPanel(h).textContent,/Vorschau konnte nicht geöffnet/);
  reply=()=>true;await h.click('Grenze zur Vorschau');assert.equal(previews.length,4);assert.ok(previews.every(boundary=>JSON.stringify(boundary)===JSON.stringify(closed(TRIANGLE))));assert.equal(sketchPanel(h),null);assert.deepEqual(h.props.territory,before);noSideEffects(h,calls);
});

test('SVG taps use actual inverse-projected coordinates and the same closed polygon validation without loading imagery',async t=>{
  const previews=[],h=await ready(t,{renderer:'svg',onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await start(h);const pixels=[[120,200],[250,200],[250,350]],view=math.fitRevierMapPoints([[8,47],[8,47]],{width:390,height:640},72),expected=pixels.map(point=>[...math.revierMapViewportToPoint(view,{width:390,height:640},point)]);
  for(let index=0;index<pixels.length;index++)await tap(h,...pixels[index],index+1);assert.equal(count(h),3);await h.click('Grenze zur Vorschau');assert.deepEqual(previews,[closed(expected)]);assert.deepEqual(h.props.territory,before);assert.equal(h.images().length,0);noSideEffects(h,calls);
});

test('SVG drag, two-finger pinch and cancelled contacts never add sketch vertices, while later taps remain usable',async t=>{
  const h=await ready(t,{renderer:'svg'}),before=structuredClone(h.props.territory),calls=h.requests.length;await start(h);
  await pointer(h,'onPointerDown',{x:120,y:200,id:1});await pointer(h,'onPointerMove',{x:180,y:250,id:1});await pointer(h,'onPointerUp',{x:180,y:250,id:1});assert.equal(count(h),0);
  await pointer(h,'onPointerDown',{x:120,y:220,id:2,touch:true});await pointer(h,'onPointerDown',{x:240,y:220,id:3,touch:true,primary:false});await pointer(h,'onPointerMove',{x:270,y:240,id:3,touch:true,primary:false});await pointer(h,'onPointerUp',{x:270,y:240,id:3,touch:true,primary:false});await pointer(h,'onPointerUp',{x:120,y:220,id:2,touch:true});assert.equal(count(h),0);
  await pointer(h,'onPointerDown',{x:120,y:200,id:4});await pointer(h,'onPointerCancel',{x:120,y:200,id:4});await pointer(h,'onPointerUp',{x:120,y:200,id:4});assert.equal(count(h),0);
  for(const[x,y]of[[120,200],[250,200],[250,350]])await tap(h,x,y,5);assert.equal(count(h),3);assert.deepEqual(h.props.territory,before);assert.equal(h.images().length,0);noSideEffects(h,calls);
});

const retainedControls=h=>Object.fromEntries(['Punkt in Kartenmitte','Rückgängig','Grenze zur Vorschau','Abbrechen'].map(label=>[label,propsOf(h.button(label)).onClick]));
const invokeControls=controls=>{for(const handler of Object.values(controls))handler()};
for(const transition of ['account','territory','external panel','disabled','parent invalidation','logout','unmount'])
test(`Retained sketch controls cannot cross ${transition} or affect a successor sketch`,async t=>{
  const previews=[],h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;
  await tools(h);const oldStart=propsOf(h.button('Eigene Grenze zeichnen')).onClick;await start(h);await triangle(h);const old=retainedControls(h);
  const early=()=>{oldStart();invokeControls(old)};
  if(transition==='unmount'){await h.unmount();await h.act(early);}
  else if(transition==='logout'){await h.act(()=>{h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'));early()});}
  else{
    const next=transition==='account'?{accountKey:OTHER}:transition==='territory'?{territory:privateTerritory({id:'successor'})}:transition==='external panel'?{externalPanelOpen:true}:transition==='disabled'?{disabled:true}:{isCurrent:()=>false};
    await h.render(next,early);await h.act(early);
    if(transition==='external panel'||transition==='disabled'){
      await h.render({externalPanelOpen:false,disabled:false});assert.equal(sketchPanel(h),null,'Returning to the same parent cannot restore an expired sketch');await start(h);await h.act(()=>invokeControls(old));assert.equal(count(h),0);assert.ok(sketchPanel(h));
    }
  }
  assert.equal(previews.length,0);assert.deepEqual(before.facilities,h.props.territory.facilities);assert.deepEqual(before.observations,h.props.territory.observations);noSideEffects(h,calls);
});

test('A raw browser URL change blocks old drawing actions before router render and before passive cleanup',async t=>{
  const previews=[],h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return true}}),before=structuredClone(h.props.territory),calls=h.requests.length;await start(h);await triangle(h);const old=retainedControls(h);
  h.window.history.replaceState({},'',ROUTE+'#changed');await h.act(()=>invokeControls(old));assert.equal(previews.length,0);assert.equal(count(h),3);
  await h.render({scopeKey:'raw-address-successor',routePath:ROUTE+'#changed'},()=>invokeControls(old));assert.equal(sketchPanel(h),null);assert.deepEqual(h.props.territory,before);noSideEffects(h,calls);
});

for(const transition of ['account','unmount'])test(`A pending preview completion cannot report an error or clear a successor after ${transition}`,async t=>{
  const pending=deferred(),previews=[],h=await ready(t,{onSketchBoundary:boundary=>{previews.push(boundary);return pending.promise}}),calls=h.requests.length;await start(h);await triangle(h);await h.click('Grenze zur Vorschau');assert.equal(previews.length,1);
  if(transition==='account')await h.render({accountKey:OTHER,scopeKey:'next-account'});else await h.unmount();
  await h.act(()=>pending.reject(Error('Synthetic old preview failure')));assert.equal(sketchPanel(h),null);assert.doesNotMatch(h.container.textContent,/Vorschau konnte nicht geöffnet/);assert.equal(previews.length,1);noSideEffects(h,calls);
});

async function mainReady(t,area){
  const h=await fixture(t,{main:true});
  const request=h.requests.filter(item=>item.url==='/api/account/revier'&&!item.options.signal.aborted).at(-1);assert.ok(request);
  await h.act(()=>request.resolve(Response.json({accountKey:ACCOUNT,revision:3,settings:{version:1,territories:[area],activeId:area.id,channels:{email:false,push:false}},deliveryReady:false,delivery:{message:'Synthetic delivery disabled'}})));
  await h.finish();for(let turn=0;turn<3;turn++)await h.act();return h;
}
test('Actual Main receives a sketch only as a topmost import preview; explicit adoption keeps private entries and does not save',async t=>{
  const area=privateTerritory(),before=structuredClone(area),h=await mainReady(t,area),calls=h.requests.length;await start(h);await triangle(h);await h.click('Grenze zur Vorschau');
  const preview=h.container.querySelector('[aria-label="Importvorschau"]');assert.ok(preview);assert.equal(preview.querySelector('h3').textContent,'Grenzskizze prüfen');assert.equal(h.window.document.activeElement,preview.querySelector('h3'));assert.match(preview.textContent,/Eigene Grenzskizze/);
  assert.doesNotMatch(h.container.textContent,/Ungespeicherter Entwurf/);const detail=h.container.querySelector('details.boundaryTools');assert.equal(detail.open,true);assert.equal(detail.scrollTop,0);
  const input=detail.querySelector('input[type="file"]');assert.ok(preview.compareDocumentPosition(input)&h.window.Node.DOCUMENT_POSITION_FOLLOWING,'Preview precedes additional import controls');
  noSideEffects(h,calls);
  await h.click('Import übernehmen · vorhandene Einträge behalten');assert.equal(detail.open,false);assert.equal(h.container.querySelector('[aria-label="Importvorschau"]'),null);assert.match(h.container.textContent,/Ungespeicherter Entwurf/);
  const active=h.sdk.layers.at(-1).features.get('b0');assert.ok(active);assert.deepEqual(active.data.geometry,closed(TRIANGLE));assert.deepEqual(area,before,'Original account response is not mutated');
  // Explicit adoption replaces the existing map owner, just as a file import
  // does. Only its eleven already configured same-origin catalogue GETs may recur.
  const refresh=h.requests.slice(calls),sources=createLoader()('lib/revier-boundary-sources.js').REVIER_BOUNDARY_SOURCES;assert.equal(refresh.length,11);
  assert.deepEqual(refresh.map(item=>{const url=new URL(item.url,'https://example.invalid');assert.equal(url.origin,'https://example.invalid');assert.equal(url.pathname,'/api/revier/boundaries');assert.deepEqual([...url.searchParams.keys()],['country','region','mode']);assert.equal(url.searchParams.get('mode'),'map');assert.ok(!item.options.method||item.options.method==='GET');assert.equal(item.options.credentials,'same-origin');assert.equal(item.options.cache,'no-store');assert.equal(item.options.body,undefined);return[url.searchParams.get('country'),url.searchParams.get('region')]}),sources.map(source=>[source.country,source.region]));
  const layer=h.sdk.layers.at(-1),cluster=layer.features.get('p0');assert.equal(cluster.getProperty('role'),'cluster');const click=layer.listeners.find(item=>item.name==='click'&&!item.removed);assert.ok(click);await h.act(()=>click.handler({feature:cluster}));const selected=h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');assert.match(selected.textContent,/PRIVATE_FACILITY_NOTE/);assert.match(selected.textContent,/PRIVATE_SIGHTING_NOTE/);noSideEffects(h,calls+11);
});

test('Actual Main cancels a sketch preview without replacing the original boundary or attribution',async t=>{
  const area=privateTerritory({region:'LU',boundary:originalPolygon,boundarySource:originalSource}),before=structuredClone(area),h=await mainReady(t,area),calls=h.requests.length;
  await start(h);await triangle(h);await h.click('Grenze zur Vorschau');const oldApply=propsOf(h.button('Import übernehmen · vorhandene Einträge behalten')).onClick;await h.click('Grenzverwaltung schliessen');await h.act(()=>oldApply());
  assert.doesNotMatch(h.container.textContent,/Ungespeicherter Entwurf/);assert.equal(sketchPanel(h),null);assert.deepEqual(h.sdk.layers.at(-1).features.get('b0').data.geometry,originalPolygon);assert.deepEqual(area,before);assert.match(h.container.querySelector('footer').textContent,/rawi Kanton Luzern/);noSideEffects(h,calls);
});

const SG_MAP='https://www.geoportal.ch/ktsg/map/537?y=2741051.60&x=1255906.40&scale=10000&rotation=0';
test('The SG official map link uses only the reviewed public address and hides during own drawing without fetching or locating',async t=>{
  const h=await ready(t,{initial:{territory:privateTerritory({region:'SG'})}}),calls=h.requests.length,before=structuredClone(h.props.territory),link=h.container.querySelector('a.officialMapLink');assert.ok(link);assert.equal(link.href,SG_MAP);assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');assert.doesNotMatch(link.href,/PRIVATE|synthetic|Valens/);
  const click=propsOf(link).onClick;let prevented=0;await h.act(()=>click({preventDefault(){prevented++}}));assert.equal(prevented,0);assert.equal(h.window.location.pathname+h.window.location.search,ROUTE);
  await start(h);assert.equal(h.container.querySelector('a.officialMapLink'),null);await h.act(()=>click({preventDefault(){prevented++}}));assert.equal(prevented,1);assert.deepEqual(h.props.territory,before);noSideEffects(h,calls);
});
test('An old SG official map click is blocked after territory replacement and actual unmount',async t=>{
  const h=await ready(t,{initial:{territory:privateTerritory({region:'SG'})}}),calls=h.requests.length,link=h.container.querySelector('a.officialMapLink'),old=propsOf(link).onClick;let prevented=0;
  await h.render({territory:privateTerritory({id:'new-canton',region:'BE'})},()=>old({preventDefault(){prevented++}}));assert.equal(prevented,1);assert.equal(h.container.querySelector('a.officialMapLink'),null);await h.unmount();await h.act(()=>old({preventDefault(){prevented++}}));assert.equal(prevented,2);noSideEffects(h,calls);
});

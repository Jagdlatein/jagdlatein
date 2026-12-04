// Native DOM touch/pointer delivery through a real ReactDOM host. The SDK double
// deliberately never implements native panning: actual camera changes must come
// from the adapter. No SDK/tile/GPS/storage/customer or billable request is made.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {local}=require('./helpers/project-module.cjs');
const file=path.join(__dirname,'test-revier-google-touch.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),fixture={exports:{}};
assert.ok(end>0);
new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={ready,point,pair,snapshot};')(createRequire(file),fixture,fixture.exports,__dirname);
const {ready,point,pair,snapshot}=fixture.exports;
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<=e,`${a} differs from ${b} by at most ${e}`);
const rect=Object.freeze({left:17,top:31,width:390,height:640,right:407,bottom:671,x:17,y:31});
const one=(x=195,y=320,id=10)=>[point(id,x,y)];
function expectedPan(view,heading,dx,dy){
  const size=256*2**view.zoom,radians=heading*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians),lat=view.center[1]*Math.PI/180;
  const world=[(view.center[0]+180)/360*size,(1-Math.log(Math.tan(lat)+1/Math.cos(lat))/Math.PI)/2*size];
  const x=Math.max(0,Math.min(size,world[0]-(dx*c-dy*s))),y=Math.max(0,Math.min(size,world[1]-(dx*s+dy*c)));
  return {center:[x/size*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/size)))*180/Math.PI],zoom:view.zoom};
}
function cameraNear(h,expected,heading=h.props.heading||0){near(h.map.center.lng,expected.center[0]);near(h.map.center.lat,expected.center[1]);near(h.map.zoom,expected.zoom);near(h.map.getHeading(),heading);}
async function drag(h,dx=80,dy=0,start=[195,320],id=10){await h.touch('touchstart',one(...start,id));return h.touch('touchmove',one(start[0]+dx,start[1]+dy,id));}
function sdkPoint(h){return{latLng:h.sdk.coordinate({lng:8.25,lat:47.25})};}
async function clickBoth(h){await h.act(()=>{h.map.fire('click',sdkPoint(h));h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});h.layer.fire('click',{feature:h.layer.getFeatureById('b1')});});}
async function pointer(h,name,{id=71,type='mouse',x=195,y=320,button=0,buttons=/up|cancel/.test(name)?0:1,target=h.host().firstChild}={}){
 const event=new h.window.Event(name,{bubbles:true,cancelable:true,composed:true});Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:type},clientX:{value:x+rect.left},clientY:{value:y+rect.top},button:{value:button},buttons:{value:buttons},isPrimary:{value:true}});await h.act(()=>target.dispatchEvent(event));return event;
}

for(const heading of[0,90,180,270])for(const[direction,dx,dy]of[['right',80,0],['left',-80,0],['down',0,70],['up',0,-70]])test(`One finger really pans ${direction} at actual SDK heading ${heading} without requiring native SDK drag`,async t=>{
 const h=await ready(t,{initial:{heading}}),view=structuredClone(h.props.view),before=snapshot(h),imports=h.layer.imports.length;
 const moved=await drag(h,dx,dy);assert.equal(moved.defaultPrevented,true,'The owned move cannot race a native SDK drag');assert.notDeepEqual(snapshot(h),before);
 cameraNear(h,expectedPan(view,heading,dx,dy),heading);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.layer.imports.length,imports);
 await h.touch('touchend',[],one(195+dx,320+dy));assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);
 near(h.orientations[0].view.center[0],h.map.center.lng);near(h.orientations[0].view.center[1],h.map.center.lat);near(h.orientations[0].heading,heading);
 assert.equal(h.sdk.maps.length,1);assert.equal(h.sdk.layers.length,1);assert.equal(h.layer.imports.length,imports);
});

test('Pan uses actual uncommitted SDK position, zoom and orientation instead of the older parent camera',async t=>{
 const h=await ready(t);h.map.center={lng:9.4,lat:48.2};h.map.zoom=13.5;h.map.options.heading=90;
 await drag(h,60,-25);cameraNear(h,expectedPan({center:[9.4,48.2],zoom:13.5},90,60,-25),90);assert.equal(h.views.length,0);await h.touch('touchend',[]);
 near(h.orientations[0].heading,90);near(h.views[0].zoom,13.5);
});

test('The six-pixel threshold keeps stationary taps and smaller jitter free of camera setters',async t=>{
 const h=await ready(t),before=snapshot(h);let starts=0,moves=0;h.host().firstChild.addEventListener('touchstart',()=>starts++);h.host().firstChild.addEventListener('touchmove',()=>moves++);
 const start=await h.touch('touchstart',one());const small=await h.touch('touchmove',one(200.99,320));
 assert.equal(start.defaultPrevented,false);assert.equal(small.defaultPrevented,false);assert.equal(starts,1);assert.equal(moves,1);assert.deepEqual(snapshot(h),before);assert.equal(h.map.moves.length,0);
 await h.touch('touchend',[]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);await clickBoth(h);assert.equal(h.selectedMarkers.length,1);assert.equal(h.selectedBoundaries.length,1);
 const valid=await drag(h,6,0);assert.equal(valid.defaultPrevented,true);cameraNear(h,expectedPan(h.props.view,0,6,0));
});

test('A plain one-finger tap still selects its native SDK feature synchronously during SDK touchend dispatch',async t=>{
 const h=await ready(t),before=snapshot(h);h.host().firstChild.addEventListener('touchend',()=>h.layer.fire('click',{feature:h.layer.getFeatureById('p0')}));
 await h.touch('touchstart',one());await h.touch('touchend',[]);assert.deepEqual(snapshot(h),before);assert.equal(h.selectedMarkers.length,1);assert.equal(h.views.length,0);
});

test('A plain placement tap remains a single geographic SDK choice during native touchend',async t=>{
 const h=await ready(t,{initial:{placing:true}});h.host().firstChild.addEventListener('touchend',()=>h.map.fire('click',sdkPoint(h)));
 await h.touch('touchstart',one());await h.touch('touchend',[]);assert.deepEqual(h.placed,[[8.25,47.25]]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
});

test('An unmoved native pointerup may synchronously select its SDK feature before the following touchend',async t=>{
 const h=await ready(t),before=snapshot(h);h.host().firstChild.addEventListener('pointerup',()=>h.layer.fire('click',{feature:h.layer.getFeatureById('p0')}));
 await pointer(h,'pointerdown',{type:'touch',id:10});await h.touch('touchstart',one());await pointer(h,'pointerup',{type:'touch',id:10});assert.equal(h.selectedMarkers.length,1);assert.deepEqual(snapshot(h),before);await h.touch('touchend',[]);assert.equal(h.selectedMarkers.length,1);assert.equal(h.views.length,0);
});

test('An unmoved native pointerup may synchronously place one geographic point before touchend',async t=>{
 const h=await ready(t,{initial:{placing:true}});h.host().firstChild.addEventListener('pointerup',()=>h.map.fire('click',sdkPoint(h)));
 await pointer(h,'pointerdown',{type:'touch',id:10});await h.touch('touchstart',one());await pointer(h,'pointerup',{type:'touch',id:10});assert.deepEqual(h.placed,[[8.25,47.25]]);await h.touch('touchend',[]);assert.deepEqual(h.placed,[[8.25,47.25]]);assert.equal(h.views.length,0);
});

test('Queued SDK clicks cannot act while a finger is still down and only the matching touch release admits its tap',async t=>{
 const h=await ready(t);h.host().firstChild.addEventListener('pointerup',()=>{if(h.props.placing)h.map.fire('click',sdkPoint(h));else h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});});
 await pointer(h,'pointerdown',{type:'touch',id:10});await h.touch('touchstart',one());await clickBoth(h);assert.equal(h.selectedMarkers.length,0);assert.equal(h.selectedBoundaries.length,0);assert.equal(h.placed.length,0);
 await pointer(h,'pointerup',{type:'touch',id:11});assert.equal(h.selectedMarkers.length,0);await pointer(h,'pointerup',{type:'pen',id:10});assert.equal(h.selectedMarkers.length,0);
 await pointer(h,'pointerup',{type:'touch',id:10});assert.equal(h.selectedMarkers.length,1);await h.touch('touchend',[]);assert.equal(h.selectedMarkers.length,1);
 await h.render({placing:true});await pointer(h,'pointerdown',{type:'touch',id:20});await h.touch('touchstart',one(195,320,30));await clickBoth(h);assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,1);assert.equal(h.selectedBoundaries.length,0);
 await pointer(h,'pointerup',{type:'touch',id:21});assert.equal(h.placed.length,0);await pointer(h,'pointerup',{type:'pen',id:20});assert.equal(h.placed.length,0);
 await pointer(h,'pointerup',{type:'touch',id:20});assert.deepEqual(h.placed,[[8.25,47.25]]);await h.touch('touchend',[]);assert.deepEqual(h.placed,[[8.25,47.25]]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
});

test('A real single-finger drag cannot place or select a feature, including a synchronous SDK touchend click',async t=>{
 const h=await ready(t,{initial:{placing:true}});h.host().firstChild.addEventListener('touchend',()=>{h.map.fire('click',sdkPoint(h));h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});});
 await drag(h);await h.touch('touchend',[]);await clickBoth(h);assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,0);assert.equal(h.selectedBoundaries.length,0);
 await h.touch('touchstart',one());await h.touch('touchend',[]);assert.deepEqual(h.placed,[[8.25,47.25]]);
});

test('SDK receives a balanced single-contact start/end while the adapter restores greedy only after end dispatch',async t=>{
 const h=await ready(t),contacts=new Set(),ends=[];
 h.host().firstChild.addEventListener('touchstart',event=>{for(const touch of event.changedTouches)contacts.add(touch.identifier);});
 h.host().firstChild.addEventListener('touchend',event=>{ends.push(h.map.options.gestureHandling);for(const touch of event.changedTouches)contacts.delete(touch.identifier);});
 await h.touch('touchstart',one());assert.deepEqual([...contacts],[10]);await h.touch('touchmove',one(275,320));await h.touch('touchend',[],one(275,320));
 assert.deepEqual([...contacts],[]);assert.deepEqual(ends,['none']);assert.equal(h.map.options.gestureHandling,'greedy');
});

test('SDK receives every started pinch contact end under none and cannot keep a hidden dangling finger',async t=>{
 const h=await ready(t),contacts=new Set(),ends=[];
 h.host().firstChild.addEventListener('touchstart',event=>{for(const touch of event.changedTouches)contacts.add(touch.identifier);});
 for(const type of['touchend','touchcancel'])h.host().firstChild.addEventListener(type,event=>{ends.push(h.map.options.gestureHandling);for(const touch of event.changedTouches)contacts.delete(touch.identifier);});
 await h.touch('touchstart',one(145,320));await h.touch('touchstart',pair(),[point(20,245,320)]);await h.touch('touchmove',pair([95,320],[295,320]));
 await h.touch('touchend',[point(10,95,320)],[point(20,295,320)]);assert.equal(h.map.options.gestureHandling,'none');
 await h.touch('touchend',[],[point(10,95,320)]);assert.deepEqual([...contacts],[]);assert.ok(ends.length>=1);assert.ok(ends.every(value=>value==='none'));assert.equal(h.map.options.gestureHandling,'greedy');
});

test('Upgrading an active pan to a pinch starts at the measured current camera without jumping',async t=>{
 const h=await ready(t);await h.touch('touchstart',one(145,320));await h.touch('touchmove',one(185,320));const panned=snapshot(h);assert.notEqual(panned.center.lng,8);
 await h.touch('touchstart',[point(10,185,320),point(20,285,320)],[point(20,285,320)]);assert.deepEqual(snapshot(h),panned);
 await h.touch('touchmove',[point(10,135,320),point(20,335,320)]);near(h.map.zoom,panned.zoom+1);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.touch('touchend',[point(10,135,320)],[point(20,335,320)]);const continued=snapshot(h);await h.touch('touchmove',[point(10,215,320)]);cameraNear(h,expectedPan({center:[continued.center.lng,continued.center.lat],zoom:continued.zoom},continued.heading,80,0),continued.heading);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.map.options.gestureHandling,'none');
 await h.touch('touchend',[],[point(10,215,320)]);assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);assert.equal(h.map.options.gestureHandling,'greedy');
});

test('Only the captured single-finger identifier can move its pan baseline',async t=>{
 const h=await ready(t),before=snapshot(h);await h.touch('touchstart',one());await h.touch('touchmove',one(275,320,20));assert.deepEqual(snapshot(h),before);await h.touch('touchend',[]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
});

test('An owned contact may move outside the CSS rectangle without losing a valid captured pan',async t=>{
 const h=await ready(t);const target=h.host().firstChild;await h.touch('touchstart',[{...point(10,195,320),target}]);await h.touch('touchmove',[{...point(10,-60,700),target}]);cameraNear(h,expectedPan(h.props.view,0,-255,380));await h.touch('touchend',[]);assert.equal(h.views.length,1);
});

test('A pan-originating touch from outside the host cannot become a map camera instruction',async t=>{
 const h=await ready(t),before=snapshot(h),outside=h.document.createElement('button');h.document.body.append(outside);
 await h.touch('touchstart',[{...point(10,195,320),target:outside}]);await h.touch('touchmove',[{...point(10,275,320),target:outside}]);await h.touch('touchend',[]);assert.deepEqual(snapshot(h),before);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
});

test('Unknown actual heading delegates single-finger input without inventing an orientation or taking over camera',async t=>{
 const h=await ready(t,{headingKnown:false}),before=snapshot(h);let forwarded=0;h.host().firstChild.addEventListener('touchmove',()=>forwarded++);
 const start=await h.touch('touchstart',one()),move=await h.touch('touchmove',one(275,320));assert.equal(start.defaultPrevented,false);assert.equal(move.defaultPrevented,false);assert.equal(forwarded,1);assert.equal(h.map.options.gestureHandling,'greedy');assert.deepEqual(snapshot(h),before);await h.touch('touchend',[]);assert.equal(h.map.headingChanges.length,0);
});

for(const type of['mouse','pen','touch'])test(`Pointer-only ${type} input still reaches the native SDK without app camera competition`,async t=>{
 const h=await ready(t),received=[],before=snapshot(h);for(const name of['pointerdown','pointermove','pointerup'])h.host().firstChild.addEventListener(name,event=>received.push([name,event.defaultPrevented]));
 await pointer(h,'pointerdown',{type});await pointer(h,'pointermove',{type,x:275});await pointer(h,'pointerup',{type,x:275});
 assert.deepEqual(received,[['pointerdown',false],['pointermove',false],['pointerup',false]]);assert.deepEqual(snapshot(h),before);assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,0);
});

test('A paired pointer-plus-touch browser sequence produces one camera result, not a double pan',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{type:'touch',id:10});await h.touch('touchstart',one());await pointer(h,'pointermove',{type:'touch',id:10,x:275});await h.touch('touchmove',one(275,320));cameraNear(h,expectedPan(h.props.view,0,80,0));
 await pointer(h,'pointerup',{type:'touch',id:10,x:275});await h.touch('touchend',[],one(275,320));assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);
});

test('An older deferred end cannot unlock or publish a newer pan begun during SDK end dispatch',async t=>{
 const h=await ready(t),original=structuredClone(h.props.view),child=h.host().firstChild;let renewed=false;
 child.addEventListener('touchend',()=>{if(renewed)return;renewed=true;child.dispatchEvent(h.makeEvent('touchstart',one(100,320,11)));child.dispatchEvent(h.makeEvent('touchmove',one(150,320,11)));});
 await drag(h,80,0);await h.touch('touchend',[],one(275,320));cameraNear(h,expectedPan(original,0,130,0));assert.equal(h.map.options.gestureHandling,'none');assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.act(()=>{h.map.fire('idle');h.map.fire('heading_changed');});assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.touch('touchend',[],one(150,320,11));assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);cameraNear(h,expectedPan(original,0,130,0));
});

test('Outside third-contact completion cannot leave greedy disabled or consume the next independent pan',async t=>{
 const h=await ready(t),outside=h.document.createElement('button');h.document.body.append(outside);const outsider={...point(30,20,20),target:outside};
 await h.touch('touchstart',pair());await h.touch('touchmove',pair([95,320],[295,320]));
 const outsideStart=await h.touch('touchstart',[...pair([95,320],[295,320]).map(value=>({...value,target:h.host().firstChild})),outsider],[outsider],outside);assert.equal(outsideStart.defaultPrevented,false);
 await h.touch('touchmove',[...pair([95,320],[295,320]).map(value=>({...value,target:h.host().firstChild})),outsider]);
 await h.touch('touchend',[point(10,95,320),outsider],[point(20,295,320)]);await h.touch('touchend',[outsider],[point(10,95,320)]);
 const end=await h.touch('touchend',[],[outsider],outside);assert.equal(end.defaultPrevented,false);assert.equal(h.map.options.gestureHandling,'greedy');h.clearReports();
 const before={center:[h.map.center.lng,h.map.center.lat],zoom:h.map.zoom};await drag(h,65,0);cameraNear(h,expectedPan(before,h.map.getHeading(),65,0));await h.touch('touchend',[]);assert.equal(h.views.length,1);
});

test('Cancelling a partial one-finger pan restores the authoritative camera and never publishes abandoned motion',async t=>{
 const h=await ready(t,{initial:{heading:30}});await drag(h,90,30);assert.notEqual(h.map.center.lng,8);await h.touch('touchcancel',[],one(285,350));cameraNear(h,h.props.view,30);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.map.options.gestureHandling,'greedy');
 await h.act(()=>{h.map.fire('idle');h.map.fire('heading_changed');h.map.fire('tilesloaded');});cameraNear(h,h.props.view,30);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
});

test('The cancelled native contact end reaches SDK before greedy is re-enabled',async t=>{
 const h=await ready(t),seen=[];h.host().firstChild.addEventListener('touchcancel',()=>seen.push(h.map.options.gestureHandling));await drag(h);await h.touch('touchcancel',[],one(275,320));assert.deepEqual(seen,['none']);assert.equal(h.map.options.gestureHandling,'greedy');
});

for(const reason of['disabled','intent','same-intent','account','path','guard','logout','unmount'])test(`A ${reason} change retires earlier one-finger native pan handlers`,async t=>{
 let live=true;const h=await ready(t,{initial:{isCurrent:()=>live}});await drag(h,40,0);assert.notEqual(h.map.center.lng,8);const oldMap=h.map,bindings=h.touches.filter(item=>!item.removed);
 if(reason==='disabled')await h.render({disabled:true});if(reason==='intent')await h.render({cameraIntent:{},view:{center:[9,48],zoom:10}});if(reason==='same-intent')await h.render({cameraIntent:{}});if(reason==='account')await h.render({session:{}});if(reason==='path')h.window.history.pushState({},'','/mein-revier?ansicht=gruppe#changed');if(reason==='guard')live=false;if(reason==='logout')await h.act(()=>h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));if(reason==='unmount')await h.unmount();
 const before={center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()};h.clearReports();await h.act(()=>{for(const item of bindings)if(item.name==='touchmove')item.handler(h.makeEvent('touchmove',one(340,320)));for(const item of bindings)if(item.name==='touchend')item.handler(h.makeEvent('touchend',[]));});
 assert.deepEqual({center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()},before);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.placed.length,0);
});

for(const dimension of['left','top','width','height'])test(`Changed host ${dimension} invalidates the single-finger pixel baseline`,async t=>{
 const h=await ready(t),before=snapshot(h);await h.touch('touchstart',one());h.host().getBoundingClientRect=()=>({...rect,[dimension]:rect[dimension]+20});await h.touch('touchmove',one(275,320));await h.touch('touchend',[]);cameraNear(h,h.props.view,0);assert.deepEqual(snapshot(h),before);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.map.options.gestureHandling,'greedy');
});

for(const[reason,patch]of[['disabled',{disabled:true}],['intent',{cameraIntent:{},view:{center:[9,48],zoom:10}}],['same-valued intent',{cameraIntent:{}}],['account',{session:{}}]])test(`A queued single pan is blocked already during ${reason} render before passive cleanup`,async t=>{
 const h=await ready(t);await drag(h,40,0);assert.notEqual(h.map.center.lng,8);const bindings=h.touches.filter(item=>!item.removed),oldMap=h.map,before={center:{...h.map.center},zoom:h.map.zoom,heading:h.map.getHeading()};let immediate;h.clearReports();
 assert.equal(bindings.filter(item=>item.name==='touchmove').length,1);
 await h.render(patch,()=>{for(const item of bindings)if(item.name==='touchmove')item.handler(h.makeEvent('touchmove',one(350,320)));for(const item of bindings)if(item.name==='touchend')item.handler(h.makeEvent('touchend',[]));immediate={camera:{center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()},views:h.views.length,orientations:h.orientations.length};});
 assert.deepEqual(immediate,{camera:before,views:0,orientations:0});
});

test('A concurrent Data catalogue replacement waits for the last one-finger contact',async t=>{
 const h=await ready(t),imports=h.layer.imports.length,oldFeature=h.layer.getFeatureById('p0'),updated=h.props.markers.map(value=>({...value,position:[value.position[0]+.001,value.position[1]]}));
 await drag(h);await h.render({markers:updated,boundaries:[...h.props.boundaries]});assert.equal(h.layer.imports.length,imports);assert.equal(h.layer.getFeatureById('p0'),oldFeature);assert.equal(h.views.length,0);
 await h.touch('touchend',[]);assert.equal(h.layer.imports.length,imports+1);assert.notEqual(h.layer.getFeatureById('p0'),oldFeature);assert.equal(h.views.length,1);assert.equal(h.sdk.maps.length,1);
});

test('Fresh touch pan after document-level outside completion has no stale feature or placement action',async t=>{
 const h=await ready(t,{initial:{placing:true}}),outside=h.document.createElement('button');h.document.body.append(outside);await drag(h);await h.touch('touchcancel',[],one(275,320),outside);assert.equal(h.map.options.gestureHandling,'greedy');await clickBoth(h);assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,0);await h.touch('touchstart',one());await h.touch('touchend',[]);await h.act(()=>h.map.fire('click',sdkPoint(h)));assert.deepEqual(h.placed,[[8.25,47.25]]);
});

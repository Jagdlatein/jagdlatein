// Independent native DOM contact transitions through a real ReactDOM host.
// The SDK double has no native drag implementation. No provider/GPS/customer calls.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-google-touch.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),fixture={exports:{}};
assert.ok(end>0);
new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={ready,point,pair,snapshot};')(createRequire(file),fixture,fixture.exports,__dirname);
const {ready,point,pair,snapshot}=fixture.exports;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<=1e-8,`${actual} differs from expected ${expected}`);
const viewOf=h=>({center:[h.map.center.lng,h.map.center.lat],zoom:h.map.zoom});
const one=(id=10,x=95,y=320)=>[point(id,x,y)];
function expectedPan(view,heading,dx,dy){
 const size=256*2**view.zoom,r=heading*Math.PI/180,c=Math.cos(r),s=Math.sin(r),lat=view.center[1]*Math.PI/180;
 const world=[(view.center[0]+180)/360*size,(1-Math.log(Math.tan(lat)+1/Math.cos(lat))/Math.PI)/2*size];
 const x=Math.max(0,Math.min(size,world[0]-(dx*c-dy*s))),y=Math.max(0,Math.min(size,world[1]-(dx*s+dy*c)));
 return{center:[x/size*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/size)))*180/Math.PI],zoom:view.zoom};
}
function cameraNear(h,view,heading){near(h.map.center.lng,view.center[0]);near(h.map.center.lat,view.center[1]);near(h.map.zoom,view.zoom);near(h.map.getHeading(),heading);}
async function pinch(h){await h.touch('touchstart',pair());await h.touch('touchmove',pair([95,320],[295,320]));near(h.map.zoom,13);}
async function releaseRight(h){const before=snapshot(h);await h.touch('touchend',one(),[point(20,295,320)]);assert.deepEqual(snapshot(h),before,'Lifting one finger alone cannot jump the camera');assert.equal(h.map.options.gestureHandling,'none');assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);}
async function clicks(h){await h.act(()=>{h.map.fire('click',{latLng:h.sdk.coordinate({lng:8.25,lat:47.25})});h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});h.layer.fire('click',{feature:h.layer.getFeatureById('b1')});});}
async function pointer(h,name,id=71,x=95,y=320){const event=new h.window.Event(name,{bubbles:true,cancelable:true,composed:true});Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:'touch'},clientX:{value:x+17},clientY:{value:y+31},button:{value:0},buttons:{value:name==='pointerup'?0:1},isPrimary:{value:true}});await h.act(()=>h.host().firstChild.dispatchEvent(event));return event;}

for(const heading of[0,90,270])for(const[direction,dx]of[['right',80],['left',-80]])test(`After pinch the selected surviving finger immediately pans ${direction} at actual heading ${heading}`,async t=>{
 const h=await ready(t,{initial:{heading}}),original=structuredClone([h.props.boundaries,h.props.markers]),imports=h.layer.imports.length;
 await pinch(h);const base=viewOf(h);await releaseRight(h);await h.touch('touchmove',one(10,95+dx,320));
 cameraNear(h,expectedPan(base,heading,dx,0),heading);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.layer.imports.length,imports);
 await h.touch('touchend',[],one(10,95+dx,320));assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);assert.equal(h.map.options.gestureHandling,'greedy');
 near(h.views[0].center[0],h.map.center.lng);near(h.orientations[0].view.center[1],h.map.center.lat);near(h.orientations[0].heading,heading);
 assert.deepEqual([h.props.boundaries,h.props.markers],original);assert.equal(h.layer.imports.length,imports);assert.equal(h.sdk.maps.length,1);
});

test('A continued gesture moves on its first one-pixel step and can also move vertically without a new tap threshold',async t=>{
 const h=await ready(t);await pinch(h);const base=viewOf(h);await releaseRight(h);await h.touch('touchmove',one(10,96,320));cameraNear(h,expectedPan(base,0,1,0),0);
 await h.touch('touchmove',one(10,96,395));cameraNear(h,expectedPan(base,0,1,75),0);assert.equal(h.views.length,0);await h.touch('touchend',[]);assert.equal(h.views.length,1);
});

test('The continuation baseline uses actual accepted zoom and rotation, with no lift jump',async t=>{
 const h=await ready(t,{acceptHeading:value=>Math.round(value/15)*15});await h.touch('touchstart',pair());await h.touch('touchmove',pair([195,220],[212,418]));
 const base=viewOf(h),heading=h.map.getHeading(),before=snapshot(h);assert.notEqual(heading,0);assert.notEqual(base.zoom,12);
 await h.touch('touchend',one(10,195,220),[point(20,212,418)]);assert.deepEqual(snapshot(h),before);
 await h.touch('touchmove',one(10,235,195));cameraNear(h,expectedPan(base,heading,40,-25),heading);assert.equal(h.orientations.length,0);
 await h.touch('touchend',[]);near(h.orientations[0].heading,heading);near(h.views[0].zoom,base.zoom);
});

test('A pan-pinch-pan-pinch sequence rebases every phase on the actual camera and publishes once',async t=>{
 const h=await ready(t);await h.touch('touchstart',one(10,145,320));await h.touch('touchmove',one(10,185,320));const first=snapshot(h);
 await h.touch('touchstart',[point(10,185,320),point(20,285,320)],[point(20,285,320)]);assert.deepEqual(snapshot(h),first);
 await h.touch('touchmove',[point(10,135,320),point(20,335,320)]);near(h.map.zoom,13);const middle=viewOf(h);
 await h.touch('touchend',one(10,135,320),[point(20,335,320)]);await h.touch('touchmove',one(10,175,350));cameraNear(h,expectedPan(middle,0,40,30),0);const continued=snapshot(h);
 await h.touch('touchstart',[point(10,175,350),point(77,275,350)],[point(77,275,350)]);assert.deepEqual(snapshot(h),continued);
 await h.touch('touchmove',[point(10,125,350),point(77,325,350)]);near(h.map.zoom,14);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.touch('touchend',[],[point(10,125,350),point(77,325,350)]);assert.equal(h.views.length,1);assert.equal(h.orientations.length,1);near(h.views[0].zoom,14);
});

test('Either originally selected contact may remain; a new identifier cannot silently replace it',async t=>{
 const h=await ready(t);await pinch(h);const base=viewOf(h);await h.touch('touchend',one(20,295,320),[point(10,95,320)]);
 await h.touch('touchmove',one(20,250,300));cameraNear(h,expectedPan(base,0,-45,-20),0);const current=snapshot(h);
 await h.touch('touchmove',one(99,330,300));assert.deepEqual(snapshot(h),current);await h.touch('touchend',[]);assert.equal(h.views.length,1);
});

for(const placing of[false,true])test(`Continued multi-touch never becomes a ${placing?'placement':'feature'} tap at either native release phase`,async t=>{
 const h=await ready(t,{initial:{placing}});h.host().firstChild.addEventListener('pointerup',()=>{h.map.fire('click',{latLng:h.sdk.coordinate({lng:8.25,lat:47.25})});h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});});
 h.host().firstChild.addEventListener('touchend',()=>{h.map.fire('click',{latLng:h.sdk.coordinate({lng:8.25,lat:47.25})});h.layer.fire('click',{feature:h.layer.getFeatureById('p0')});});
 await pointer(h,'pointerdown',71,145,320);await h.touch('touchstart',one(10,145,320));await pointer(h,'pointerdown',91,245,320);await h.touch('touchstart',pair(),[point(20,245,320)]);
 await h.touch('touchmove',pair([95,320],[295,320]));const base=viewOf(h);await pointer(h,'pointerup',91,295,320);await h.touch('touchend',one(),[point(20,295,320)]);
 await h.touch('touchmove',one(10,165,320));cameraNear(h,expectedPan(base,0,70,0),0);await clicks(h);await pointer(h,'pointerup',71,165,320);await h.touch('touchend',[],one(10,165,320));await clicks(h);
 assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,0);assert.equal(h.selectedBoundaries.length,0);assert.equal(h.views.length,1);
});

test('Balanced SDK start/end delivery survives repeated continuation phases until the final native release',async t=>{
 const h=await ready(t),contacts=new Set(),ends=[];
 h.host().firstChild.addEventListener('touchstart',event=>{for(const value of event.changedTouches)contacts.add(value.identifier);});
 for(const name of['touchend','touchcancel'])h.host().firstChild.addEventListener(name,event=>{ends.push({type:name,mode:h.map.options.gestureHandling,prevented:event.defaultPrevented});for(const value of event.changedTouches)contacts.delete(value.identifier);});
 await h.touch('touchstart',one(10,145,320));await h.touch('touchstart',pair(),[point(20,245,320)]);await h.touch('touchmove',pair([95,320],[295,320]));
 const base=viewOf(h);await h.touch('touchend',one(),[point(20,295,320)]);assert.deepEqual([...contacts],[10]);
 await h.touch('touchmove',one(10,130,320));cameraNear(h,expectedPan(base,0,35,0),0);
 await h.touch('touchstart',[point(10,130,320),point(52,230,320)],[point(52,230,320)]);assert.deepEqual([...contacts],[10,52]);
 await h.touch('touchmove',[point(10,80,320),point(52,280,320)]);await h.touch('touchend',one(52,280,320),[point(10,80,320)]);
 const again=viewOf(h);await h.touch('touchmove',one(52,250,330));cameraNear(h,expectedPan(again,0,-30,10),0);assert.equal(h.views.length,0);
 await h.touch('touchend',[],one(52,250,330));assert.deepEqual([...contacts],[]);assert.equal(ends.length,3);assert.ok(ends.every(value=>value.mode==='none'&&!value.prevented));assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,1);
});

test('A third contact suspends the original pair and cannot later revive a one-finger continuation',async t=>{
 const h=await ready(t);await pinch(h);const before=snapshot(h);
 await h.touch('touchstart',[point(10,95,320),point(20,295,320),point(30,200,500)],[point(30,200,500)]);
 await h.touch('touchend',[point(10,95,320),point(20,295,320)],[point(30,200,500)]);await h.touch('touchend',one(),[point(20,295,320)]);
 await h.touch('touchmove',one(10,175,320));assert.deepEqual(snapshot(h),before);assert.equal(h.views.length,0);assert.equal(h.map.options.gestureHandling,'none');
 await h.touch('touchend',[]);assert.equal(h.map.options.gestureHandling,'greedy');await clicks(h);assert.equal(h.selectedMarkers.length,0);assert.equal(h.placed.length,0);
});

test('An unselected replacement identifier on the lift cannot become the continued pan contact',async t=>{
 const h=await ready(t);await pinch(h);const before=snapshot(h);await h.touch('touchend',one(77,95,320),[point(20,295,320)]);
 await h.touch('touchmove',one(77,175,320));assert.deepEqual(snapshot(h),before);assert.equal(h.views.length,0);await h.touch('touchend',[]);assert.equal(h.map.options.gestureHandling,'greedy');
});

test('A replacement pair cannot replace the selected surviving finger in a two-one-two contact list',async t=>{
 const h=await ready(t);await pinch(h);const base=viewOf(h);await releaseRight(h);await h.touch('touchmove',one(10,135,320));cameraNear(h,expectedPan(base,0,40,0),0);const before=snapshot(h),moves=h.map.moves.length;
 await h.touch('touchstart',[point(77,135,320),point(88,235,320)],[point(88,235,320)]);await h.touch('touchmove',[point(77,85,320),point(88,285,320)]);
 assert.deepEqual(snapshot(h),before);assert.equal(h.map.moves.length,moves);assert.equal(h.views.length,0);assert.equal(h.map.options.gestureHandling,'none');
 await h.touch('touchend',one(77,85,320),[point(88,285,320)]);await h.touch('touchmove',one(77,175,320));assert.deepEqual(snapshot(h),before);await clicks(h);assert.equal(h.selectedMarkers.length,0);assert.equal(h.placed.length,0);
 await h.touch('touchend',[]);assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,1);
});

test('A stationary two-finger start still continues immediately with one finger and never becomes a tap',async t=>{
 const h=await ready(t,{initial:{placing:true}}),base=viewOf(h);await h.touch('touchstart',pair());await h.touch('touchend',one(10,145,320),[point(20,245,320)]);
 await h.touch('touchmove',one(10,146,320));cameraNear(h,expectedPan(base,0,1,0),0);assert.equal(h.views.length,0);await clicks(h);assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,0);
 await h.touch('touchend',[],one(10,146,320));assert.equal(h.views.length,1);await clicks(h);assert.equal(h.placed.length,0);
});

for(const loss of['unknown heading','raster fallback'])test(`Losing ${loss} before the selected lift rejects continuation without inventing orientation`,async t=>{
 const h=await ready(t,{initial:{heading:90}});await pinch(h);const before=snapshot(h),moves=h.map.moves.length;
 if(loss==='unknown heading')h.map.headingKnown=false;else h.map.renderer='RASTER';
 await h.touch('touchend',one(),[point(20,295,320)]);await h.touch('touchmove',one(10,175,320));assert.deepEqual(snapshot(h),{...before,heading:loss==='unknown heading'?undefined:before.heading});assert.equal(h.map.moves.length,moves);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.touch('touchend',[]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.map.options.gestureHandling,'greedy');await clicks(h);assert.equal(h.selectedMarkers.length,0);
});

test('An outside contact remains unrelated to geometry and its final release only cleans up the cancelled gesture',async t=>{
 const h=await ready(t),outside=h.document.createElement('button');h.document.body.append(outside);await pinch(h);const outsider={...point(91,40,40),target:outside},ownTarget=h.host().firstChild;
 await h.touch('touchstart',[...pair([95,320],[295,320]).map(value=>({...value,target:ownTarget})),outsider],[outsider],outside);
 await h.touch('touchmove',[...pair([95,320],[295,320]).map(value=>({...value,target:ownTarget})),outsider]);const before=snapshot(h);
 await h.touch('touchend',[point(10,95,320),outsider],[point(20,295,320)]);await h.touch('touchmove',[point(10,175,320),outsider]);assert.deepEqual(snapshot(h),before);
 await h.touch('touchend',[outsider],[point(10,175,320)]);const event=await h.touch('touchend',[],[outsider],outside);assert.equal(event.defaultPrevented,false);assert.equal(h.map.options.gestureHandling,'greedy');assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);await clicks(h);assert.equal(h.selectedMarkers.length,0);
});

test('A cancelled continued movement restores the controlled camera and never turns into a tap or delayed publication',async t=>{
 const h=await ready(t,{initial:{heading:30,placing:true}});await pinch(h);const base=viewOf(h);await releaseRight(h);await h.touch('touchmove',one(10,155,345));cameraNear(h,expectedPan(base,30,60,25),30);
 await h.touch('touchcancel',[],one(10,155,345));cameraNear(h,h.props.view,30);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);
 await h.act(()=>{h.map.fire('idle');h.map.fire('heading_changed');h.map.fire('tilesloaded');});await clicks(h);cameraNear(h,h.props.view,30);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.placed.length,0);
});

test('A malformed continued contact fails closed instead of issuing a new camera request',async t=>{
 const h=await ready(t);await pinch(h);await releaseRight(h);const before=snapshot(h),moves=h.map.moves.length;
 await h.touch('touchmove',[{...point(10,150,320),clientX:NaN}]);assert.deepEqual(snapshot(h),before);assert.equal(h.map.moves.length,moves);await h.touch('touchend',[]);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);await clicks(h);assert.equal(h.selectedMarkers.length,0);
});

for(const dimension of['left','top','width','height'])test(`Host ${dimension} replacement before the single lift invalidates that continuation baseline`,async t=>{
 const h=await ready(t);await pinch(h);const before=snapshot(h),rect=h.host().getBoundingClientRect();h.host().getBoundingClientRect=()=>({...rect,[dimension]:rect[dimension]+20});
 await h.touch('touchend',one(),[point(20,295,320)]);await h.touch('touchmove',one(10,175,320));assert.deepEqual(snapshot(h),before);assert.equal(h.views.length,0);
 await h.touch('touchend',[]);cameraNear(h,h.props.view,0);assert.equal(h.views.length,0);assert.equal(h.map.options.gestureHandling,'greedy');
});

for(const reason of['disabled','intent','same-intent','account','path','guard','logout','unmount'])test(`A ${reason} change retires continued one-finger actions and their older queued callbacks`,async t=>{
 let live=true;const h=await ready(t,{initial:{isCurrent:()=>live}});await pinch(h);const base=viewOf(h);await releaseRight(h);await h.touch('touchmove',one(10,130,320));cameraNear(h,expectedPan(base,0,35,0),0);
 const oldMap=h.map,bindings=h.touches.filter(item=>!item.removed);
 if(reason==='disabled')await h.render({disabled:true});if(reason==='intent')await h.render({cameraIntent:{},view:{center:[9,48],zoom:10}});if(reason==='same-intent')await h.render({cameraIntent:{}});if(reason==='account')await h.render({session:{}});if(reason==='path')h.window.history.pushState({},'','/mein-revier?ansicht=gruppe#changed');if(reason==='guard')live=false;if(reason==='logout')await h.act(()=>h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));if(reason==='unmount')await h.unmount();
 const before={center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()};h.clearReports();await h.act(()=>{for(const item of bindings)if(item.name==='touchmove')item.handler(h.makeEvent('touchmove',one(10,250,320)));for(const item of bindings)if(item.name==='touchend')item.handler(h.makeEvent('touchend',[]));});
 assert.deepEqual({center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()},before);assert.equal(h.views.length,0);assert.equal(h.orientations.length,0);assert.equal(h.placed.length,0);assert.equal(h.selectedMarkers.length,0);
});

for(const[reason,patch]of[['disabled',{disabled:true}],['new intent',{cameraIntent:{},view:{center:[9,48],zoom:10}}],['same-valued intent',{cameraIntent:{}}],['account',{session:{}}]])test(`A continued camera callback is blocked already during ${reason} render before passive cleanup`,async t=>{
 const h=await ready(t);await pinch(h);await releaseRight(h);await h.touch('touchmove',one(10,145,320));const bindings=h.touches.filter(item=>!item.removed),oldMap=h.map,before={center:{...h.map.center},zoom:h.map.zoom,heading:h.map.getHeading()};let immediate;h.clearReports();
 await h.render(patch,()=>{for(const item of bindings)if(item.name==='touchmove')item.handler(h.makeEvent('touchmove',one(10,280,320)));for(const item of bindings)if(item.name==='touchend')item.handler(h.makeEvent('touchend',[]));immediate={camera:{center:{...oldMap.center},zoom:oldMap.zoom,heading:oldMap.getHeading()},views:h.views.length,orientations:h.orientations.length};});
 assert.deepEqual(immediate,{camera:before,views:0,orientations:0});
});

test('Data replacement remains deferred across the single continuation until every finger lifts',async t=>{
 const h=await ready(t),imports=h.layer.imports.length,oldFeature=h.layer.getFeatureById('p0'),original=structuredClone(h.props.markers);await pinch(h);const base=viewOf(h);await releaseRight(h);
 const updated=h.props.markers.map(value=>({...value,position:[value.position[0]+.001,value.position[1]]}));await h.render({markers:updated,boundaries:[...h.props.boundaries]});assert.equal(h.layer.imports.length,imports);assert.equal(h.layer.getFeatureById('p0'),oldFeature);
 await h.touch('touchmove',one(10,165,340));cameraNear(h,expectedPan(base,0,70,20),0);assert.equal(h.layer.imports.length,imports);assert.equal(h.views.length,0);
 await h.touch('touchend',[]);assert.equal(h.layer.imports.length,imports+1);assert.notEqual(h.layer.getFeatureById('p0'),oldFeature);assert.equal(h.views.length,1);assert.notDeepEqual(h.props.markers,original);assert.equal(h.sdk.maps.length,1);
});

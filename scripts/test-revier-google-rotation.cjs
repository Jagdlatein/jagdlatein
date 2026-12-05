// Real component with an isolated hook/effect renderer and SDK double. No DOM
// resources, Google script, geolocation, customer storage or provider call.
const test=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./helpers/project-module.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const jsx=(type,props)=>({type,props:props||{}}),Fragment=Symbol('fragment');
const expectOrientation=(h,heading,supported,view={center:[8,47],zoom:12},known=true)=>assert.deepEqual(h.orientations.at(-1),{heading,supported,known,...(view?{view}: {})});
function renderer(){const slots=[],pending=new Map();let cursor=0,component,props,tree,dirty=false,closed=false,lateWrites=0;const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((value,i)=>Object.is(value,b[i]));
 const hooks={useRef(value){const i=cursor++;return slots[i]||(slots[i]={current:value})},useState(value){const i=cursor++;if(!slots[i])slots[i]={value:typeof value==='function'?value():value};return[slots[i].value,next=>{if(closed){lateWrites++;return}slots[i].value=typeof next==='function'?next(slots[i].value):next;dirty=true}]},useEffect(fn,deps){const i=cursor++,slot=slots[i]||(slots[i]={});if(!equal(slot.deps,deps))pending.set(i,{fn,deps});else pending.delete(i)}};
 const host=Object.assign(new EventTarget(),{clears:0,replaceChildren(){this.clears++},getBoundingClientRect(){return{left:0,top:0,width:390,height:640}},contains(node){return node===this}}),find=value=>{if(!value||typeof value!=='object')return null;if(value.props&&Object.hasOwn(value.props,'data-revier-google-map'))return value;for(const child of Array.isArray(value.props?.children)?value.props.children:[value.props?.children]){const got=find(child);if(got)return got}return null};
 function render(next=props){props=next;cursor=0;dirty=false;tree=component(props);const node=find(tree);if(node?.props.ref)node.props.ref.current=host;return tree}
 function flush(){let rounds=0;do{if(++rounds>15)throw Error('Effect renderer did not settle');const work=[...pending];pending.clear();for(const[i,job]of work){slots[i].cleanup?.();slots[i].deps=job.deps;slots[i].cleanup=job.fn()}if(dirty)render()}while(pending.size||dirty)}
 return{hooks,host,setComponent(value){component=value},render,flush,node:()=>find(tree),tree:()=>tree,unmount(){closed=true;pending.clear();for(const slot of slots)slot?.cleanup?.()},get lateWrites(){return lateWrites}};
}
function sdkDouble({rendering='VECTOR',quantize=null,headingReady=true,rasterReset='apply'}={}){const maps=[],layers=[],listeners=[];
 class Events{constructor(){this.listeners=[]}addListener(name,handler){const item={name,handler,removed:false,remove(){this.removed=true}};this.listeners.push(item);listeners.push(item);return item}emit(name,arg){for(const item of [...this.listeners])if(item.name===name&&!item.removed)item.handler(arg)}active(name){return this.listeners.filter(x=>x.name===name&&!x.removed).at(-1)?.handler}}
 class Map extends Events{constructor(host,options){super();this.options={...options};this.center={...options.center};this.zoom=options.zoom;this.heading=options.heading;this.rendering=rendering;this.headingReady=headingReady;this.setHeadings=[];this.setCenters=[];this.setZooms=[];maps.push(this)}getCenter(){return{lng:()=>this.center.lng,lat:()=>this.center.lat}}getZoom(){return this.zoom}setCenter(value){this.setCenters.push(value);this.center={...value}}setZoom(value){this.setZooms.push(value);this.zoom=value;this.emit('zoom_changed')}getHeading(){return this.headingReady?this.heading:undefined}getRenderingType(){return this.rendering}setHeading(value){this.setHeadings.push(value);if(this.rendering==='RASTER'&&rasterReset==='ignore')return;if(this.rendering==='RASTER'&&rasterReset==='throw')throw Error('Heading reset unsupported');this.heading=quantize?quantize(value):value;this.emit('heading_changed')}setOptions(value){Object.assign(this.options,value)}}
 class Data extends Events{constructor({map}){super();this.map=map;this.features=new global.Map();this.styles=0;layers.push(this)}forEach(fn){for(const feature of [...this.features.values()])fn(feature)}remove(value){this.features.delete(value.getId())}setMap(value){this.map=value}setStyle(fn){this.style=fn;this.styles++}addGeoJson(value){for(const raw of value.features){const data=structuredClone(raw);this.features.set(data.id,{getId:()=>data.id,getProperty:key=>data.properties[key],data})}}getFeatureById(id){return this.features.get(id)}}
 return{namespace:{Map,Data,RenderingType:{VECTOR:'VECTOR',RASTER:'RASTER'},SymbolPath:{CIRCLE:'CIRCLE'}},maps,layers,listeners};
}
async function fixture(t,{initial={},delayed=false,sdkOptions={}}={}){const previous=Object.getOwnPropertyDescriptor(global,'window'),events=new global.Map(),win={location:{pathname:'/mein-revier',search:'?ansicht=karte',hash:''},addEventListener(name,fn){if(!events.has(name))events.set(name,new Set());events.get(name).add(fn)},removeEventListener(name,fn){events.get(name)?.delete(fn)},emit(name){for(const fn of [...events.get(name)||[]])fn()}};Object.defineProperty(global,'window',{value:win,configurable:true,writable:true});const r=renderer(),sdk=sdkDouble(sdkOptions),loads=[],watchers=[],views=[],orientations=[],boundaries=[],places=[],markers=[],constants={boundaries:[],markers:[]};let live=true,done=false;
 const features=(_boundaries,_markers,weather)=>({geojson:{type:'FeatureCollection',features:[{type:'Feature',id:'b0',properties:{role:'official'},geometry:{type:'Polygon',coordinates:[]}},...(weather?[{type:'Feature',id:'weather',properties:{role:'weather',flowBearing:weather.flowBearing},geometry:{type:'Point',coordinates:[8,47]}}]:[]),{type:'Feature',id:'p0',properties:{role:'facility'},geometry:{type:'Point',coordinates:[8,47]}}]},lookup:new global.Map([['b0',{kind:'boundary',key:'official:synthetic:1'}],['p0',{kind:'marker',key:'synthetic-seat'}]])});
 const load=createLoader({react:r.hooks,'react/jsx-runtime':{jsx,jsxs:jsx,Fragment},'../lib/revier-google-maps':{createRevierGoogleFeatures:features,loadRevierGoogleMaps:apiKey=>{const job={apiKey,...deferred()};loads.push(job);if(!delayed)job.resolve(sdk.namespace);return job.promise},watchRevierGoogleMapsFailure:callback=>{const value={callback,removed:false};watchers.push(value);return()=>{value.removed=true}}}});r.setComponent(load('components/RevierGoogleMap.js').default);let props={apiKey:'AIza'+'R'.repeat(35),session:'own-session',isCurrent:()=>live,view:{center:[8,47],zoom:12},heading:0,boundaries:constants.boundaries,markers:constants.markers,onViewChange:value=>views.push(value),onOrientationChange:value=>orientations.push(value),onBoundary:value=>boundaries.push(value),onPlace:value=>places.push(value),onMarker:value=>markers.push(value),...initial};
 function render(patch={},effects=true){props={...props,...patch};r.render(props);if(effects)r.flush()}
 async function settle(){await tick();r.flush();await tick();r.flush()}
 const close=()=>{if(done)return;done=true;r.unmount();if(previous)Object.defineProperty(global,'window',previous);else delete global.window};t.after(close);render();await settle();return{r,sdk,loads,watchers,views,orientations,boundaries,places,markers,win,render,settle,close,flush:()=>r.flush(),setLive:value=>{live=value},get props(){return props},get map(){return sdk.maps.at(-1)},get layer(){return sdk.layers.at(-1)}};
}

test('Google VECTOR is explicitly requested without a mapID and enables heading while keeping tilt zero',async t=>{
 const h=await fixture(t,{initial:{heading:90}});assert.equal(h.map.options.renderingType,'VECTOR');assert.equal(h.map.options.headingInteractionEnabled,true);assert.equal(h.map.options.tiltInteractionEnabled,false);assert.equal(h.map.options.tilt,0);assert.equal(Object.hasOwn(h.map.options,'mapId'),false);assert.deepEqual(h.map.setHeadings,[90]);expectOrientation(h,90,true);assert.equal(h.loads.length,1);
});

test('Prop controls cover full360degrees and normalize wraparound without changing center or zoom',async t=>{
 const h=await fixture(t);for(const heading of [90,180,270,359,360,-1,721]){h.render({heading});assert.equal(h.map.heading,((heading%360)+360)%360);expectOrientation(h,((heading%360)+360)%360,true)}assert.deepEqual(h.map.center,{lng:8,lat:47});assert.deepEqual(h.map.setCenters,[]);assert.deepEqual(h.map.setZooms,[]);assert.equal(h.sdk.maps.length,1);
});

test('Reported orientation is actual SDK heading instead of an optimistic requested value',async t=>{
 const h=await fixture(t,{initial:{heading:50},sdkOptions:{quantize:value=>Math.round(value/15)*15}});assert.deepEqual(h.map.setHeadings,[50]);expectOrientation(h,45,true);
});

test('RASTER never applies requested rotation and reports a retained native angle without claiming rotation support',async t=>{
 const h=await fixture(t,{initial:{heading:135},sdkOptions:{rendering:'RASTER'}});assert.deepEqual(h.map.setHeadings,[]);expectOrientation(h,0,false);h.render({heading:270});h.map.heading=77;h.map.emit('heading_changed');h.map.emit('idle');assert.deepEqual(h.map.setHeadings,[]);expectOrientation(h,77,false);
});

test('Uninitialized renderer waits for actual vector support and tile completion never resets a native gesture',async t=>{
 const h=await fixture(t,{initial:{heading:270},sdkOptions:{rendering:'UNINITIALIZED',headingReady:false}});expectOrientation(h,0,false,{center:[8,47],zoom:12},false);assert.deepEqual(h.map.setHeadings,[]);h.map.rendering='VECTOR';h.map.headingReady=true;h.map.emit('renderingtype_changed');assert.deepEqual(h.map.setHeadings,[270]);expectOrientation(h,270,true);h.map.heading=36;h.map.emit('heading_changed');expectOrientation(h,36,true);h.map.emit('tilesloaded');assert.equal(h.map.heading,36);assert.deepEqual(h.map.setHeadings,[270]);
});

test('VECTOR to RASTER attempts a north reset and reports zero only after the SDK confirms it',async t=>{
 const h=await fixture(t,{initial:{heading:90}});h.map.rendering='RASTER';h.map.emit('renderingtype_changed');assert.equal(h.map.heading,0);assert.deepEqual(h.map.setHeadings,[90,0]);expectOrientation(h,0,false);h.map.emit('tilesloaded');assert.deepEqual(h.map.setHeadings,[90,0]);
});

test('An ignored raster reset remains a known actual angle and is attempted only once per fallback camera',async t=>{
 const h=await fixture(t,{initial:{heading:90,weather:{flowBearing:90}},sdkOptions:{rasterReset:'ignore'}});h.map.rendering='RASTER';h.map.emit('renderingtype_changed');assert.equal(h.map.heading,90);expectOrientation(h,90,false);assert.equal(h.layer.style(h.layer.getFeatureById('weather')).icon.rotation,0);for(let i=0;i<5;i++){h.map.emit('tilesloaded');h.map.emit('renderingtype_changed')}assert.deepEqual(h.map.setHeadings,[90,0]);h.map.rendering='VECTOR';h.map.emit('renderingtype_changed');expectOrientation(h,90,true);h.map.rendering='RASTER';h.map.emit('renderingtype_changed');assert.deepEqual(h.map.setHeadings,[90,0,0]);expectOrientation(h,90,false);
});

test('A rejected raster north reset preserves the map and reports its actual orientation',async t=>{
 const h=await fixture(t,{initial:{heading:90},sdkOptions:{rasterReset:'throw'}});h.map.rendering='RASTER';h.map.emit('renderingtype_changed');assert.equal(h.layer.map,h.map);assert.equal(h.map.heading,90);expectOrientation(h,90,false);h.map.emit('tilesloaded');assert.deepEqual(h.map.setHeadings,[90,0]);
});

test('A missing or throwing raster heading getter reports unknown instead of claiming north-up',async t=>{
 const h=await fixture(t,{initial:{heading:90}});h.map.rendering='RASTER';h.map.headingReady=false;h.map.emit('renderingtype_changed');expectOrientation(h,0,false,{center:[8,47],zoom:12},false);assert.deepEqual(h.map.setHeadings,[90]);h.map.getHeading=()=>{throw Error('Heading unavailable')};h.map.emit('tilesloaded');expectOrientation(h,0,false,{center:[8,47],zoom:12},false);assert.equal(h.layer.map,h.map);assert.deepEqual(h.map.setHeadings,[90]);
});

test('Native heading and idle events report geographic orientation and preserve actual lon/lat',async t=>{
 const h=await fixture(t);h.map.heading=123;h.map.emit('heading_changed');expectOrientation(h,123,true);h.render({heading:123});h.map.center={lng:9.2,lat:47.4};h.map.zoom=13.5;h.map.heading=124;h.map.emit('idle');expectOrientation(h,124,true,{center:[9.2,47.4],zoom:13.5});assert.deepEqual(h.views.at(-1),{center:[9.2,47.4],zoom:13.5});
});

test('A combined native pan, zoom and rotation is reported atomically and parent adoption never snaps back',async t=>{
 const h=await fixture(t),received=[];h.render({onOrientationChange:value=>{received.push(value);if(value.view&&(h.props.heading!==value.heading||JSON.stringify(h.props.view)!==JSON.stringify(value.view)))h.render({heading:value.heading,view:value.view})}});h.map.center={lng:9.8,lat:46.9};h.map.zoom=14.25;h.map.heading=213;h.map.emit('heading_changed');assert.deepEqual(received[0],{heading:213,supported:true,known:true,view:{center:[9.8,46.9],zoom:14.25}});assert.deepEqual(h.props.view,{center:[9.8,46.9],zoom:14.25});assert.equal(h.props.heading,213);assert.deepEqual(h.map.center,{lng:9.8,lat:46.9});assert.equal(h.map.zoom,14.25);assert.deepEqual(h.map.setCenters,[]);assert.deepEqual(h.map.setZooms,[]);assert.deepEqual(h.map.setHeadings,[]);h.map.emit('idle');assert.deepEqual(h.views.at(-1),{center:[9.8,46.9],zoom:14.25});
});

test('A heading-only prop control leaves an uncommitted native position intact while explicit position intent still applies',async t=>{
 const h=await fixture(t);h.map.center={lng:10.2,lat:47.6};h.map.zoom=15.5;h.render({heading:270});assert.deepEqual(h.map.center,{lng:10.2,lat:47.6});assert.equal(h.map.zoom,15.5);assert.deepEqual(h.map.setCenters,[]);assert.deepEqual(h.map.setZooms,[]);expectOrientation(h,270,true,{center:[10.2,47.6],zoom:15.5});h.render({view:{center:[7.7,46.8],zoom:13},heading:90});assert.deepEqual(h.map.setCenters,[{lng:7.7,lat:46.8}]);assert.deepEqual(h.map.setZooms,[13]);assert.deepEqual(h.map.center,{lng:7.7,lat:46.8});assert.equal(h.map.zoom,13);expectOrientation(h,90,true,{center:[7.7,46.8],zoom:13});
});

test('An explicit camera intent reapplies an unchanged fit before native idle and retires earlier gesture callbacks',async t=>{
 const h=await fixture(t),old=h.map.active('idle');h.map.center={lng:10,lat:49};h.map.zoom=15;h.map.emit('dragstart');h.map.emit('zoom_changed');const before={orientations:h.orientations.length,views:h.views.length},intent={};h.render({cameraIntent:intent},false);old();assert.deepEqual({orientations:h.orientations.length,views:h.views.length},before);h.flush();assert.deepEqual(h.map.center,{lng:8,lat:47});assert.equal(h.map.zoom,12);assert.deepEqual(h.map.setCenters,[{lng:8,lat:47}]);assert.deepEqual(h.map.setZooms,[12]);const after=h.views.length;old();assert.equal(h.views.length,after);h.map.center={lng:9.5,lat:47.5};h.map.zoom=14;h.render({cameraIntent:intent,heading:90});assert.deepEqual(h.map.center,{lng:9.5,lat:47.5});assert.equal(h.map.zoom,14);assert.equal(h.map.setCenters.length,1);h.render({cameraIntent:{}});assert.deepEqual(h.map.center,{lng:8,lat:47});assert.equal(h.map.zoom,12);assert.equal(h.map.setCenters.length,2);assert.equal(h.map.setZooms.length,2);
});

test('Actual view changes are reported even at the same heading and invalid SDK coordinates are omitted',async t=>{
 const h=await fixture(t),before=h.orientations.length;h.map.center={lng:9,lat:48};h.map.zoom=13;h.map.emit('idle');assert.equal(h.orientations.length,before+1);expectOrientation(h,0,true,{center:[9,48],zoom:13});h.map.center={lng:NaN,lat:48};h.map.heading=31;h.map.emit('heading_changed');expectOrientation(h,31,true,null);const views=h.views.length;h.map.emit('idle');assert.equal(h.views.length,views);assert.deepEqual(h.map.setCenters,[]);assert.deepEqual(h.map.setZooms,[]);
});

test('Old SDK camera/feature callbacks are blocked before the heading effect and remain retired after commit',async t=>{
 const h=await fixture(t),oldHeading=h.map.active('heading_changed'),oldIdle=h.map.active('idle'),oldFeature=h.layer.active('click'),feature=h.layer.getFeatureById('b0');const before={o:h.orientations.length,v:h.views.length,b:h.boundaries.length};h.render({heading:180},false);h.map.heading=22;oldHeading();oldIdle();oldFeature({feature,stop(){}});assert.deepEqual({o:h.orientations.length,v:h.views.length,b:h.boundaries.length},before);h.flush();assert.equal(h.map.heading,180);const after={o:h.orientations.length,v:h.views.length,b:h.boundaries.length};h.map.heading=33;oldHeading();oldIdle();oldFeature({feature,stop(){}});assert.deepEqual({o:h.orientations.length,v:h.views.length,b:h.boundaries.length},after);h.map.emit('heading_changed');expectOrientation(h,33,true);
});

test('Returning to the same camera numbers never resurrects callbacks from an earlier heading generation',async t=>{
 const h=await fixture(t),old=h.map.active('idle');h.render({heading:90});h.render({heading:0});const before=h.views.length;old();assert.equal(h.views.length,before);h.map.emit('idle');assert.equal(h.views.length,before+1);
});

test('Delayed SDK creation uses the latest heading and cannot resurrect after origin replacement or unmount',async t=>{
 const h=await fixture(t,{delayed:true,initial:{heading:10}});h.render({heading:240,view:{center:[9,48],zoom:14}});h.loads[0].resolve(h.sdk.namespace);await h.settle();assert.equal(h.map.heading,240);assert.deepEqual(h.map.center,{lng:9,lat:48});const oldMap=h.map,old=h.map.active('heading_changed');h.render({session:'successor'});const before=h.orientations.length;oldMap.heading=18;old();assert.equal(h.orientations.length,before);h.close();h.loads.at(-1).resolve(h.sdk.namespace);await tick();assert.equal(h.sdk.maps.length,1);assert.equal(h.r.lateWrites,0);
});

test('Disabled, logout, invalid-current and route changes prevent orientation and coordinate callbacks',async t=>{
 const h=await fixture(t),old=h.map.active('idle');h.render({disabled:true});const before=h.views.length;old();assert.equal(h.views.length,before);assert.equal(h.map.options.headingInteractionEnabled,false);h.render({disabled:false});old();assert.equal(h.views.length,before,'A disabled binding stays retired after enabling');assert.equal(h.map.options.headingInteractionEnabled,true);h.setLive(false);h.map.emit('idle');assert.equal(h.views.length,before);h.setLive(true);h.win.location.hash='#changed-origin';h.map.emit('idle');assert.equal(h.views.length,before);h.win.location.hash='';h.win.emit('jagdlatein-logout');assert.equal(h.layer.map,null);const o=h.orientations.length;for(const listener of h.sdk.listeners)listener.handler({});assert.equal(h.orientations.length,o);assert.equal(h.r.lateWrites,0);
});

test('Resuming after a disabled panel restores the parent camera and old bindings stay blocked before effects',async t=>{
 const h=await fixture(t),old=h.map.active('idle');h.render({disabled:true});h.map.center={lng:9.6,lat:48.1};h.map.zoom=16;const before={views:h.views.length,orientations:h.orientations.length};old();h.render({disabled:false},false);old();assert.deepEqual({views:h.views.length,orientations:h.orientations.length},before);h.flush();assert.deepEqual(h.map.center,{lng:8,lat:47});assert.equal(h.map.zoom,12);assert.deepEqual(h.map.setCenters,[{lng:8,lat:47}]);assert.deepEqual(h.map.setZooms,[12]);const resumed=h.views.length;old();assert.equal(h.views.length,resumed);h.map.emit('idle');assert.equal(h.views.length,resumed+1);h.map.center={lng:10,lat:49};h.map.zoom=15;h.render({heading:90});assert.deepEqual(h.map.center,{lng:10,lat:49});assert.equal(h.map.zoom,15);assert.equal(h.map.setCenters.length,1);assert.equal(h.map.setZooms.length,1);
});

test('A disabled render followed by resume before passive effects also restores the parent camera',async t=>{
 const h=await fixture(t),old=h.map.active('idle');h.render({disabled:true},false);h.map.center={lng:10,lat:48};h.map.zoom=14;h.render({disabled:false},false);const before=h.views.length;old();assert.equal(h.views.length,before);h.flush();assert.deepEqual(h.map.center,{lng:8,lat:47});assert.equal(h.map.zoom,12);assert.deepEqual(h.map.setCenters,[{lng:8,lat:47}]);assert.deepEqual(h.map.setZooms,[12]);
});

test('Actual heading is published without a zoom tier change while the model point and facility symbols remain neutral',async t=>{
 const h=await fixture(t,{initial:{weather:{flowBearing:90}}}),weather=h.layer.getFeatureById('weather'),facility=h.layer.getFeatureById('p0'),before=h.layer.styles;assert.equal(h.layer.style(weather).icon.path,'CIRCLE');assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,0,true);assert.equal(h.layer.style(facility).icon.rotation,undefined);h.map.heading=90;h.map.emit('heading_changed');assert.ok(h.layer.styles>before);assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,90,true);assert.equal(h.layer.style(facility).icon.rotation,undefined);h.render({heading:90});h.map.heading=180;h.map.emit('idle');assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,180,true);h.map.rendering='RASTER';h.map.emit('renderingtype_changed');assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,0,false);assert.equal(weather.getProperty('flowBearing'),90);
});

test('An unknown orientation uses a neutral weather point and restyles when heading knowledge changes',async t=>{
 const h=await fixture(t,{initial:{weather:{flowBearing:90}}}),weather=h.layer.getFeatureById('weather'),before=h.layer.styles;assert.equal(h.layer.style(weather).icon.path,'CIRCLE');expectOrientation(h,0,true);h.map.headingReady=false;h.map.emit('heading_changed');assert.equal(h.layer.style(weather).icon.path,'CIRCLE');assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,0,false,{center:[8,47],zoom:12},false);assert.ok(h.layer.styles>before,'Known0 to unknown0 still invalidates the SDK style cache');const unknown=h.layer.styles;h.map.headingReady=true;h.map.emit('heading_changed');assert.equal(h.layer.style(weather).icon.path,'CIRCLE');assert.equal(h.layer.style(weather).icon.rotation,0);expectOrientation(h,0,true);assert.ok(h.layer.styles>unknown);h.map.rendering='RASTER';h.map.headingReady=false;h.map.emit('renderingtype_changed');assert.equal(h.layer.style(weather).icon.path,'CIRCLE');expectOrientation(h,0,false,{center:[8,47],zoom:12},false);
});

test('Pointer placement remains lon/lat based and a rotation gesture cannot accidentally place an entry',async t=>{
 const h=await fixture(t,{initial:{placing:true,heading:90}}),point={latLng:{lng:()=>8.5,lat:()=>47.2}};h.r.node().props.onPointerDownCapture({button:0,pointerId:1});h.map.emit('click',point);assert.deepEqual(h.places,[[8.5,47.2]]);h.map.heading=100;h.map.emit('heading_changed');h.map.emit('click',point);assert.equal(h.places.length,1);h.r.node().props.onPointerUpCapture({pointerId:1});h.r.node().props.onPointerDownCapture({button:0,pointerId:2});h.map.emit('click',point);assert.equal(h.places.length,2);
});

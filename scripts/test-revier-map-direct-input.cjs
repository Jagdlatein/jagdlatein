// Real Google renderer and DOM pointer/touch delivery; SDK namespace is synthetic.
// No real provider, map tile, account, GPS, storage or database operation occurs.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-google-touch.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),fixture={exports:{}};
assert.ok(end>0&&!source.slice(0,end).includes('\ntest('));
new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={ready,point,pair};')(createRequire(file),fixture,fixture.exports,__dirname);
const{ready,point,pair}=fixture.exports,one=(x=195,y=320,id=10)=>[point(id,x,y)],rect={left:17,top:31};
const boundaryKey='public-catalogue/key';
async function pointer(h,name,{id=71,type='mouse',x=195,y=320,button=0,target=h.host().firstChild}={}){
 const event=new h.window.Event(name,{bubbles:true,cancelable:true,composed:true});Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:type},clientX:{value:x+rect.left},clientY:{value:y+rect.top},button:{value:button},buttons:{value:/up|cancel/.test(name)?0:1},isPrimary:{value:true}});await h.act(()=>target.dispatchEvent(event));return event;
}
const boundary=h=>h.layer.fire('click',{feature:h.layer.getFeatureById('b1')});
async function mouseTap(h,id=71){await pointer(h,'pointerdown',{id});await pointer(h,'pointerup',{id});await h.act(()=>boundary(h));}
async function touchTap(h,id=10){await h.touch('touchstart',one(195,320,id));await h.touch('touchend',[],one(195,320,id));await h.act(()=>boundary(h));}

test('A fresh mouse boundary tap reaches exactly one current territory callback',async t=>{
 const h=await ready(t);await mouseTap(h);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);assert.equal(h.selectedMarkers.length+h.placed.length,0);
});
test('An initial accessible SDK boundary activation stays valid without a synthetic pointer requirement',async t=>{
 const h=await ready(t);await h.act(()=>boundary(h));assert.deepEqual(h.selectedBoundaries,[boundaryKey]);await mouseTap(h);assert.deepEqual(h.selectedBoundaries,[boundaryKey,boundaryKey]);
});
test('A stationary touch may select its boundary synchronously inside native touchend',async t=>{
 const h=await ready(t);h.host().firstChild.addEventListener('touchend',()=>boundary(h),{once:true});await h.touch('touchstart',one());await h.touch('touchend',[],one());assert.deepEqual(h.selectedBoundaries,[boundaryKey]);assert.equal(h.views.length,0);
});
test('An unmoved touch pointerup may select before the matching touchend arrives',async t=>{
 const h=await ready(t);h.host().firstChild.addEventListener('pointerup',()=>boundary(h),{once:true});await pointer(h,'pointerdown',{id:10,type:'touch'});await h.touch('touchstart',one());await pointer(h,'pointerup',{id:10,type:'touch'});assert.deepEqual(h.selectedBoundaries,[boundaryKey]);await h.touch('touchend',[],one());assert.equal(h.selectedBoundaries.length,1);
});
for(const eventName of ['pointercancel','lostpointercapture'])test(`A ${eventName} suppresses its queued boundary click and a fresh press recovers`,async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10});await pointer(h,eventName,{id:10});await h.act(()=>boundary(h));assert.equal(h.selectedBoundaries.length,0);await mouseTap(h,20);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('Mouse drag followed by idle cannot switch territory through a delayed Data click',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10});await h.act(()=>h.map.fire('dragstart'));await pointer(h,'pointerup',{id:10});await h.act(()=>{h.map.fire('idle');boundary(h)});assert.equal(h.selectedBoundaries.length,0);await mouseTap(h,20);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('A heading gesture suppresses only the boundary choice until the next deliberate press',async t=>{
 const h=await ready(t);await mouseTap(h);assert.equal(h.selectedBoundaries.length,1);await h.act(()=>{h.map.fire('heading_changed');boundary(h)});assert.equal(h.selectedBoundaries.length,1);await mouseTap(h,20);assert.equal(h.selectedBoundaries.length,2);
});
test('Two pointer contacts suppress the compatibility boundary click after both lift',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10,type:'touch'});await pointer(h,'pointerdown',{id:20,type:'touch'});await pointer(h,'pointerup',{id:20,type:'touch'});await pointer(h,'pointerup',{id:10,type:'touch'});await h.act(()=>boundary(h));assert.equal(h.selectedBoundaries.length,0);await mouseTap(h,30);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('Single-finger panning suppresses synchronous and later SDK boundary clicks',async t=>{
 const h=await ready(t);h.host().firstChild.addEventListener('touchend',()=>boundary(h),{once:true});await h.touch('touchstart',one());await h.touch('touchmove',one(275,320));await h.touch('touchend',[],one(275,320));await h.act(()=>{h.map.fire('idle');boundary(h)});assert.equal(h.selectedBoundaries.length,0);await touchTap(h,30);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('Pinch release and delayed idle do not choose a territory; a new touch still can',async t=>{
 const h=await ready(t);await h.touch('touchstart',pair());await h.touch('touchmove',pair([95,320],[295,320]));await h.act(()=>boundary(h));await h.touch('touchend',[],pair([95,320],[295,320]));await h.act(()=>{h.map.fire('idle');boundary(h)});assert.equal(h.selectedBoundaries.length,0);await touchTap(h,30);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('A cancelled touch gesture leaves no territory choice behind',async t=>{
 const h=await ready(t);await h.touch('touchstart',one());await h.touch('touchmove',one(275,320));await h.touch('touchcancel',[],one(275,320));await h.act(()=>{h.map.fire('idle');boundary(h)});assert.equal(h.selectedBoundaries.length,0);await touchTap(h,30);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('A retained feature handler cannot cross a requested camera even before cleanup',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10});const held=h.layer.handler('click'),oldFeature=h.layer.getFeatureById('b1');await h.render({view:{center:[8.04,47.02],zoom:13}},()=>held({feature:oldFeature}));assert.equal(h.selectedBoundaries.length,0);await mouseTap(h,20);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('A retained feature and pointer cannot choose for a successor session',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10});const old=h.layer.handler('click'),feature=h.layer.getFeatureById('b1');await h.render({session:{}},()=>old({feature}));assert.equal(h.selectedBoundaries.length,0);await h.finish();await h.act(()=>old({feature}));assert.equal(h.selectedBoundaries.length,0);await mouseTap(h,20);assert.deepEqual(h.selectedBoundaries,[boundaryKey]);
});
test('After actual unmount retained Data and pointer callbacks cannot choose or call the SDK',async t=>{
 const h=await ready(t);await pointer(h,'pointerdown',{id:10});const old=h.layer.handler('click'),feature=h.layer.getFeatureById('b1');await h.unmount();await h.act(()=>old({feature}));assert.equal(h.selectedBoundaries.length,0);assert.ok(h.sdk.listeners.every(item=>item.removed));
});

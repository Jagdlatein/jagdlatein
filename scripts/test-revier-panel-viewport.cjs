// Independent ReactDOM viewport transitions. Geometry is synthetic and no
// browser-layout, physical-phone or provider verification is claimed.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createLoader,local}=require('./helpers/project-module.cjs');
const React=local('react'),{JSDOM}=require(process.env.JAGDLATEIN_TEST_DOM||path.join(process.env.TEMP||'','jagdlatein-page-menu-dom/node_modules/jsdom'));
const Hook=createLoader()('hooks/useRevierPanelViewport.js').default;
const expected=(top,bottom,height)=>({'--revier-panel-top':`${top}px`,'--revier-panel-bottom':`${bottom}px`,'--revier-panel-height':`${height}px`});
async function fixture(t,{visual=true,dock=true,enabled=true,raf=true,strict=false,manageInputs=false}={}){
 const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier',pretendToBeVisual:true}),descriptors=new Map(),events=[],observers=[],frames=new Map(),retiredFrames=[],reads=[];
 let inner=800,rect={top:704,height:96},frameId=0,disposed=false,probe,nonce=0,currentEnabled=enabled;
 Object.defineProperty(dom.window,'innerHeight',{configurable:true,get:()=>inner});
 const viewport=new dom.window.EventTarget();Object.assign(viewport,{height:800,offsetTop:0,scale:1});
 Object.defineProperty(dom.window,'visualViewport',{configurable:true,value:visual?viewport:undefined});
 for(const target of [dom.window,viewport])for(const name of ['addEventListener','removeEventListener']){
  const original=target[name].bind(target);target[name]=(type,callback,options)=>{if(['resize','scroll'].includes(type))events.push({target,type,callback,removed:name==='removeEventListener'});return original(type,callback,options);};
 }
 if(raf){dom.window.requestAnimationFrame=callback=>{const id=++frameId;frames.set(id,callback);return id;};dom.window.cancelAnimationFrame=id=>{if(frames.has(id))retiredFrames.push(frames.get(id));frames.delete(id);};}
 else {dom.window.requestAnimationFrame=undefined;dom.window.cancelAnimationFrame=undefined;}
 for(const name of ['localStorage','sessionStorage'])Object.defineProperty(dom.window,name,{get(){reads.push(name);throw Error('No storage access allowed');}});
 class ResizeDouble{constructor(callback){this.callback=callback;this.elements=[];this.disconnected=false;observers.push(this)}observe(element){this.disconnected=false;this.elements.push(element)}disconnect(){this.disconnected=true}}
 for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,ResizeObserver:ResizeDouble,IS_REACT_ACT_ENVIRONMENT:true,fetch:()=>{reads.push('fetch');throw Error('No provider call allowed')}})){descriptors.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
 let nav=null;function addDock(){nav=dom.window.document.createElement('nav');nav.setAttribute('data-revier-navigation','');nav.getBoundingClientRect=()=>({...rect,bottom:rect.top+rect.height});dom.window.document.body.append(nav);return nav;}if(dock)addDock();
 const root=local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
 function Component(){const style=Hook(currentEnabled,manageInputs);React.useLayoutEffect(()=>{const callback=probe;probe=null;callback?.();},[nonce]);return React.createElement('section',{'data-panel-probe':'',style});}
 const act=async callback=>React.act(async()=>{callback?.();await new Promise(done=>setImmediate(done));});
 async function render(next=currentEnabled,beforePassive){currentEnabled=next;nonce++;probe=beforePassive;await act(()=>root.render(React.createElement(strict?React.StrictMode:React.Fragment,null,React.createElement(Component))));}
 const style=()=>{const value=dom.window.document.querySelector('[data-panel-probe]').style;return Object.fromEntries(Array.from({length:value.length},(_,index)=>value[index]).map(key=>[key,value.getPropertyValue(key)]));};
 async function fire(type='resize',target=viewport){await act(()=>target.dispatchEvent(new dom.window.Event(type)));}
 async function flush(){const callbacks=[...frames.values()];frames.clear();await act(()=>callbacks.forEach(callback=>callback(0)));}
 async function unmount(){if(!disposed){await act(()=>root.unmount());disposed=true;}}
 t.after(async()=>{try{await unmount();assert.ok(observers.every(item=>item.disconnected));assert.equal(frames.size,0);assert.equal(reads.length,0);for(const item of events.filter(item=>!item.removed))assert.ok(events.some(other=>other.removed&&other.target===item.target&&other.type===item.type&&other.callback===item.callback));}finally{dom.window.close();for(const[key,value]of descriptors){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}}});
 await render();return{window:dom.window,document:dom.window.document,viewport,frames,retiredFrames,events,observers,style,act,render,fire,flush,unmount,addDock,get dock(){return nav},setInner:value=>{inner=value},setDock:values=>{rect={...rect,...values}}};
}

function form(h) {
  const panel=h.document.createElement('aside');
  panel.setAttribute('data-revier-editor','');
  panel.innerHTML='<header data-revier-editor-title></header><input><textarea></textarea><button>OK</button>';
  h.document.body.append(panel);
  const [title,name,note,action]=panel.children;
  const compact=()=>panel.hasAttribute('data-revier-keyboard');
  const box=(top,height)=>({top,height,bottom:top+height});
  const headerSpace=()=>panel.getAttribute('data-revier-keyboard')==='short'?0:compact()?56:100;
  const start=()=>parseInt(h.style()['--revier-panel-top'])+headerSpace();
  panel.getBoundingClientRect=()=>box(start(),parseInt(h.style()['--revier-panel-height'])-headerSpace());
  title.style.position='sticky';
  title.getBoundingClientRect=()=>box(start(),compact()?0:72);
  name.getBoundingClientRect=()=>box(start()+190-panel.scrollTop,48);
  note.getBoundingClientRect=()=>box(start()+660-panel.scrollTop,85);
  return {panel,name,note,action,compact};
}

test('A keyboard resize keeps the active value, caret and field above the navigation without moving the page',async t=>{
  const h=await fixture(t,{manageInputs:true}),{panel,name,note,action,compact}=form(h);
  name.value='Testrevier';name.focus();name.setSelectionRange(3,3);await h.flush();
  assert.equal(compact(),false);assert.equal(panel.scrollTop,0);
  h.viewport.height=265;await h.fire();await h.flush();
  assert.equal(compact(),true);assert.equal(name.getBoundingClientRect().bottom,161);
  assert.equal(h.document.activeElement,name);assert.equal(name.value,'Testrevier');assert.equal(name.selectionStart,3);
  note.focus();await h.flush();assert.equal(note.getBoundingClientRect().bottom,161);
  const scrolled=panel.scrollTop;await h.fire('scroll');await h.flush();assert.equal(panel.scrollTop,scrolled);
  assert.equal(h.window.scrollY,0);assert.equal(h.document.body.scrollTop,0);
  action.focus();await h.flush();assert.equal(compact(),true);assert.equal(panel.scrollTop,scrolled);
  h.viewport.height=800;await h.fire();await h.flush();assert.equal(compact(),false);
});

test('A 54px landscape strip keeps a full field alongside the selector and switches back on rotation',async t=>{
  const h=await fixture(t,{manageInputs:true}),{panel,name}=form(h);
  h.viewport.height=150;name.focus();await h.fire();await h.flush();
  assert.equal(panel.getAttribute('data-revier-keyboard'),'short');
  assert.deepEqual(name.getBoundingClientRect(),{top:3,height:48,bottom:51});
  h.viewport.height=280;await h.fire();await h.flush();
  assert.equal(panel.getAttribute('data-revier-keyboard'),'compact');
  assert.equal(name.getBoundingClientRect().top,64);
  name.blur();await h.flush();assert.equal(panel.hasAttribute('data-revier-keyboard'),false);
});

test('Android window resize without visualViewport and closing keyboard restore the sticky title clearance',async t=>{
  const h=await fixture(t,{manageInputs:true,visual:false}),{panel,name,note,compact}=form(h);
  h.setInner(300);h.setDock({top:204});note.focus();await h.fire('resize',h.window);await h.flush();
  assert.equal(compact(),true);assert.equal(note.getBoundingClientRect().bottom,196);
  h.setInner(800);h.setDock({top:704});await h.fire('resize',h.window);await h.flush();
  assert.equal(compact(),false);name.focus();await h.flush();
  assert.equal(name.getBoundingClientRect().top,panel.getBoundingClientRect().top+80);
});

test('A moving visual viewport ignores the former dock above it and follows the new editor only',async t=>{
  const h=await fixture(t,{manageInputs:true}),a=form(h),b=form(h);
  Object.assign(h.viewport,{offsetTop:180,height:300});h.setDock({top:5});
  a.name.focus();await h.fire('scroll');await h.flush();
  assert.deepEqual(h.style(),expected(180,416,204));assert.equal(a.name.getBoundingClientRect().bottom,376);
  const before=a.panel.scrollTop;
  b.note.focus();await h.flush();assert.equal(a.compact(),false);assert.equal(b.compact(),true);
  b.panel.scrollTop=0;const observer=h.observers.find(o=>o.elements.at(-1)===b.panel);
  observer.callback();await h.flush();
  assert.equal(b.note.getBoundingClientRect().bottom,376);assert.equal(a.panel.scrollTop,before);
  await h.unmount();observer.callback();assert.equal(h.frames.size,0);assert.equal(b.compact(),false);
});

test('Dock overlapping the top cannot collapse an editor, and late position-only changes are measured',async t=>{
  const h=await fixture(t,{manageInputs:true}),{name}=form(h);
  Object.assign(h.viewport,{offsetTop:320,height:380});h.setDock({top:284});name.focus();
  await h.fire('scroll');await h.flush();assert.deepEqual(h.style(),expected(320,196,284));
  h.setDock({top:430});await h.fire();await h.flush();assert.deepEqual(h.style(),expected(320,370,110));
  h.setDock({top:604});await h.act(()=>h.dock.style.setProperty('--navigation-bottom-inset','100px'));
  await h.flush();assert.deepEqual(h.style(),expected(320,196,284));
  assert.equal(h.document.activeElement,name);
});

test('Closing the search disclosure releases its compact state even when its summary retains focus',async t=>{
  const h=await fixture(t,{manageInputs:true}),panel=h.document.createElement('details');
  panel.open=true;panel.setAttribute('data-revier-editor','');
  panel.innerHTML='<summary>Revier suchen</summary><input>';
  h.document.body.append(panel);panel.lastChild.focus();h.viewport.height=260;await h.fire();await h.flush();
  assert.ok(panel.hasAttribute('data-revier-keyboard'));
  panel.firstChild.focus();await h.flush();panel.open=false;await h.fire('toggle',panel);await h.flush();
  assert.equal(panel.hasAttribute('data-revier-keyboard'),false);
});

test('Zoom and unrelated inputs do not take control of an editor',async t=>{
  const h=await fixture(t,{manageInputs:true,strict:true}),{panel,name,compact}=form(h);
  Object.assign(h.viewport,{height:270,scale:2});name.focus();await h.fire();await h.flush();
  assert.equal(compact(),false);assert.equal(panel.scrollTop,0);
  h.viewport.scale=1;await h.fire();await h.flush();assert.equal(compact(),true);
  const outside=h.document.createElement('input');h.document.body.append(outside);outside.focus();await h.flush();
  assert.equal(compact(),false);assert.equal(h.document.activeElement,outside);
  await h.render(false);name.focus();assert.equal(h.frames.size,0);
});

test('A passive canvas viewport measures but does not scroll the parent form',async t=>{
  const h=await fixture(t),{panel,note,compact}=form(h);
  h.viewport.height=240;note.focus();await h.fire();await h.flush();
  assert.equal(compact(),false);assert.equal(panel.scrollTop,0);assert.equal(h.observers.length,1);
});

test('SSR exposes no fabricated viewport and renders without browser access',()=>{const html=local('react-dom/server').renderToStaticMarkup(React.createElement(()=>React.createElement('div',{style:Hook(true)})));assert.equal(html,'<div></div>');});

test('Initial bounds reserve exactly the actual dock without reading map-footer or user data',async t=>{const h=await fixture(t);assert.deepEqual(h.style(),expected(0,96,704));assert.equal(h.frames.size,1);assert.equal(h.observers[0].elements[0],h.dock);await h.flush();assert.deepEqual(h.style(),expected(0,96,704));});

test('Opening keyboard already respects its projected dock edge while the old nav position is stale',async t=>{const h=await fixture(t);await h.flush();Object.assign(h.viewport,{height:480});await h.fire();assert.deepEqual(h.style(),expected(0,416,384));assert.equal(h.frames.size,1);h.setDock({top:384});await h.flush();assert.deepEqual(h.style(),expected(0,416,384));});

test('Closing keyboard remeasures after the separate nav commit and restores the full tool page',async t=>{const h=await fixture(t);h.setDock({top:384});Object.assign(h.viewport,{height:480});await h.fire();await h.flush();assert.deepEqual(h.style(),expected(0,416,384));h.viewport.height=800;await h.fire();assert.deepEqual(h.style(),expected(0,416,384));h.setDock({top:704});await h.flush();assert.deepEqual(h.style(),expected(0,96,704));});

test('Visual-viewport scrolling moves the panel top and keeps it above the current dock without a resize',async t=>{const h=await fixture(t);await h.flush();Object.assign(h.viewport,{offsetTop:100,height:380});h.setDock({top:384});await h.fire('scroll');assert.deepEqual(h.style(),expected(100,416,284));});

test('Dock resize changes available height even when the visual viewport is unchanged',async t=>{const h=await fixture(t);await h.flush();h.setDock({top:680,height:120});await h.act(()=>h.observers[0].callback());assert.deepEqual(h.style(),expected(0,120,680));});

test('Several viewport events coalesce the post-commit frame but update current bounds immediately',async t=>{const h=await fixture(t);await h.flush();h.viewport.height=600;await h.fire();h.viewport.height=520;await h.fire('scroll');h.viewport.height=500;await h.fire();assert.equal(h.frames.size,1);assert.deepEqual(h.style(),expected(0,396,404));h.setDock({top:404});await h.flush();assert.equal(h.frames.size,0);assert.deepEqual(h.style(),expected(0,396,404));});

for(const scale of [2,.5,NaN,Infinity])test(`Page magnification or invalid scale ${scale} preserves the last valid tool bounds`,async t=>{const h=await fixture(t);await h.flush();const before=h.style();Object.assign(h.viewport,{height:200,offsetTop:150,scale});h.setDock({top:254});await h.fire();await h.flush();assert.deepEqual(h.style(),before);Object.assign(h.viewport,{height:480,offsetTop:0,scale:1});h.setDock({top:384});await h.fire();assert.deepEqual(h.style(),expected(0,416,384));});

for(const patch of [{height:NaN},{height:0},{height:-5},{offsetTop:NaN},{offsetTop:-1}])test(`Invalid visual viewport ${JSON.stringify(patch)} cannot replace valid bounds`,async t=>{const h=await fixture(t);await h.flush();const before=h.style();Object.assign(h.viewport,patch);await h.fire();await h.flush();assert.deepEqual(h.style(),before);});

test('Fractional and oversized valid metrics remain finite, nonnegative and inside the visible page',async t=>{const h=await fixture(t);Object.assign(h.viewport,{offsetTop:10.3,height:500.6});h.setDock({top:415.8});await h.fire('scroll');assert.deepEqual(h.style(),expected(11,386,403));Object.assign(h.viewport,{offsetTop:900,height:100});await h.fire();assert.deepEqual(h.style(),expected(800,0,0));Object.assign(h.viewport,{offsetTop:0,height:30});h.setDock({top:0,height:96});await h.fire();assert.deepEqual(h.style(),expected(0,800,0));});

test('Absent visual viewport still follows normal window resize',async t=>{const h=await fixture(t,{visual:false});assert.deepEqual(h.style(),expected(0,96,704));h.setInner(600);h.setDock({top:504});await h.fire('resize',h.window);assert.deepEqual(h.style(),expected(0,96,504));});

test('No dock means the visible page is available without an unused observer; later insertion is observed',async t=>{const h=await fixture(t,{dock:false});assert.deepEqual(h.style(),expected(0,0,800));assert.equal(h.observers.length,0);await h.flush();assert.equal(h.observers.length,0);h.addDock();await h.fire('resize',h.window);assert.deepEqual(h.style(),expected(0,96,704));assert.equal(h.observers.length,1);assert.equal(h.observers[0].elements.at(-1),h.dock);});

test('Replacing the dock rebinds its resize observation without keeping the removed element active',async t=>{const h=await fixture(t),old=h.dock;old.remove();h.setDock({top:680,height:120});h.addDock();await h.fire('resize',h.window);assert.notEqual(h.observers[0].elements.at(-1),old);assert.deepEqual(h.style(),expected(0,120,680));});

test('Disabled rendering retires older events and frames before passive cleanup and a later reenable has a new owner',async t=>{const h=await fixture(t);const oldEvents=h.events.filter(e=>!e.removed).map(e=>e.callback),oldFrames=[...h.frames.values()];h.viewport.height=400;await h.render(false,()=>{oldEvents.forEach(callback=>callback());oldFrames.forEach(callback=>callback(0));});assert.deepEqual(h.style(),{});assert.equal(h.frames.size,0);await h.render(true);assert.deepEqual(h.style(),expected(0,496,304));h.viewport.height=300;await h.act(()=>{oldEvents.forEach(callback=>callback());oldFrames.forEach(callback=>callback(0));});assert.deepEqual(h.style(),expected(0,496,304));await h.fire();assert.deepEqual(h.style(),expected(0,596,204));});

test('True unmount cancels the scheduled frame and retained callbacks cannot affect a later consumer',async t=>{const h=await fixture(t),callbacks=h.events.filter(e=>!e.removed).map(e=>e.callback),frames=[...h.frames.values()];await h.unmount();assert.equal(h.frames.size,0);h.viewport.height=200;await h.act(()=>{callbacks.forEach(callback=>callback());frames.forEach(callback=>callback(0));});assert.equal(h.document.querySelector('[data-panel-probe]'),null);});

test('The timeout fallback is cancelled on disable when animation frames are unavailable',async t=>{const h=await fixture(t,{raf:false});assert.deepEqual(h.style(),expected(0,96,704));await h.render(false);assert.deepEqual(h.style(),{});});

test('StrictMode effect replay retires its first resources and leaves one current frame and observer',async t=>{const h=await fixture(t,{strict:true});assert.deepEqual(h.style(),expected(0,96,704));assert.equal(h.frames.size,1);assert.equal(h.observers.filter(item=>!item.disconnected).length,1);const oldEvents=h.events.filter(e=>e.removed).map(e=>e.callback),oldFrames=[...h.retiredFrames];h.viewport.height=400;await h.act(()=>{oldEvents.forEach(callback=>callback());oldFrames.forEach(callback=>callback(0));});assert.deepEqual(h.style(),expected(0,96,704));await h.fire();assert.deepEqual(h.style(),expected(0,496,304));});

test('Invalid inner-height samples preserve valid bounds and an inactive hook has no observers or frame',async t=>{const h=await fixture(t,{enabled:false});assert.deepEqual(h.style(),{});assert.equal(h.observers.length,0);assert.equal(h.frames.size,0);await h.render(true);const before=h.style();h.setInner(NaN);await h.fire('resize',h.window);await h.flush();assert.deepEqual(h.style(),before);h.setInner(600);h.viewport.height=600;h.setDock({top:504});await h.fire('resize',h.window);assert.deepEqual(h.style(),expected(0,96,504));});

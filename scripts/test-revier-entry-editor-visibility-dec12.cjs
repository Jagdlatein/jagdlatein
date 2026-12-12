// Actual MeinRevier/Canvas/ReactDOM Edit events and isolated own HTTP only.
// JSDOM has no layout: the viewport below is explicitly modelled, without a
// native device or screenshot claim. No provider, account, GPS or DB writes.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-facility-actions.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),moduleOnly={exports:{}};
assert.ok(end>0&&!source.slice(0,end).includes('\ntest('));
new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={mainFixture,readyMain,sampleSettings,nativeProps,findField,fill,submit,click,openCluster,editor,puts};')(
 createRequire(file),moduleOnly,moduleOnly.exports,__dirname);
const{mainFixture,readyMain,sampleSettings,nativeProps,findField,fill,submit,click,openCluster,editor,puts}=moduleOnly.exports;
function values(){const value=sampleSettings();value.territories[0].facilities.push({id:'camera',name:'Synthetic trail camera',type:'wildkamera',position:[8.006,47.006],note:'Private camera note'});return value;}
function row(h,label){const found=[...h.container.querySelectorAll('li')].filter(node=>node.querySelector('.itemTitle')?.textContent.trim()===label);assert.equal(found.length,1,label);return found[0];}
function editButton(h,label){const found=[...row(h,label).querySelectorAll('button')].filter(node=>node.textContent==='Bearbeiten');assert.equal(found.length,1);return found[0];}
async function ready(t,{accountPending=false}={}){
 const h=await mainFixture(t,{query:{ansicht:'einrichtungen',revier:'wald'}});h.original=values();await h.ready(h.original);if(!accountPending)await h.sources();return h;
}
function viewport(h){
 const document=h.dom.window.document,target=document.getElementById('revier-pin-title');assert.ok(target);
 // An actual pointer action cancels the earlier category-start animation frame.
 document.dispatchEvent(new h.dom.window.Event('pointerdown',{bubbles:true}));
 let pageY=1600;const calls=[],height=640,targetY=300,nativeFocus=target.focus.bind(target);let afterFocus=null;
 target.focus=options=>{calls.push({kind:'focus',options});nativeFocus(options);if(options?.preventScroll!==true)pageY=targetY;afterFocus?.();};
 target.scrollIntoView=options=>{calls.push({kind:'element-scroll',options});pageY=targetY;};
 h.dom.window.scrollTo=options=>{calls.push({kind:'window-scroll',options});pageY=typeof options==='object'?options.top:0;};
 target.getBoundingClientRect=()=>({top:targetY-pageY,bottom:targetY-pageY+30,height:30,width:300,left:0,right:300});
 return{target,calls,get pageY(){return pageY;},setPageY(value){pageY=value;},onFocus(callback){afterFocus=callback;},visible(){const r=target.getBoundingClientRect();return r.top>=0&&r.bottom<=height;}};
}

for(const[label,kind,type]of[['Synthetic seat','facility','hochsitz'],['Synthetic trail camera','facility','wildkamera'],['Synthetic roe · 2','observation',null]])test(`Explicit list Edit brings the existing ${type||kind} editor into view without another window or changing records`,async t=>{
 const h=await ready(t),before=structuredClone(h.original),view=viewport(h),form=h.container.querySelector('form');assert.equal(view.visible(),false);
 await h.act(()=>editButton(h,label).dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 assert.equal(view.visible(),true,'The existing inline editor must be visible after Edit from a lower list row');assert.equal(h.dom.window.document.activeElement,view.target);
 assert.equal(h.container.querySelector('form')===form,true);assert.equal(h.container.querySelectorAll('form').length,1);assert.equal(h.container.querySelectorAll('[role="dialog"],dialog').length,0);
 assert.equal(findField(h.container,'Eintrag').value,kind);assert.equal(findField(h.container,'Eintrag').disabled,true);
 if(type)assert.equal(findField(h.container,'Symbol').value,type);else assert.equal(findField(h.container,'Wildart / Beobachtung').value,'Synthetic roe');
 assert.equal(puts(h).length,0);assert.equal(h.navigations.length,0);assert.deepEqual(h.original,before);
 view.calls.length=0;view.setPageY(500);await fill(h,'Kommentar','Only local input, no further viewport movement');
 assert.equal(view.pageY,500);assert.equal(view.calls.length,0,'Typing must never move focus or scroll again');assert.equal(puts(h).length,0);
});

test('A row retained before an accepted replacement cannot focus, scroll or reopen its old same-ID editor',async t=>{
 const h=await ready(t),view=viewport(h),held=nativeProps(editButton(h,'Synthetic seat')).onClick;
 await h.act(held);await fill(h,'Bezeichnung','Replacement seat');await fill(h,'Kommentar','Accepted replacement');
 await h.act(()=>nativeProps(h.container.querySelector('form')).onSubmit({preventDefault(){}}));assert.ok(row(h,'Replacement seat'));
 view.calls.length=0;view.setPageY(1600);await h.act(held);
 assert.equal(view.pageY,1600);assert.equal(view.calls.length,0);assert.equal(findField(h.container,'Bezeichnung').value,'');assert.ok(row(h,'Replacement seat'));assert.equal(puts(h).length,0);
});

for(const transition of ['raw-url','account','unmount'])test(`A retained list Edit cannot move the viewport after ${transition}`,async t=>{
 const h=await ready(t,{accountPending:transition==='account'}),view=viewport(h),held=nativeProps(editButton(h,'Synthetic trail camera')).onClick;
 if(transition==='raw-url')h.dom.window.history.replaceState({},'',h.router.asPath+'#changed');
 else if(transition==='account')await h.sources(403);
 else await h.unmount();
 view.calls.length=0;view.setPageY(1600);await h.act(held);assert.equal(view.calls.length,0);assert.equal(view.pageY,1600);assert.equal(puts(h).length,0);assert.equal(h.navigations.length,0);
});

test('A synchronous URL change during focus prevents the subsequent old-editor scroll',async t=>{
 const h=await ready(t),view=viewport(h);view.onFocus(()=>h.dom.window.history.replaceState({},'',h.router.asPath+'#changed-during-focus'));
 await h.act(()=>editButton(h,'Synthetic trail camera').dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
 assert.equal(view.calls.filter(call=>call.kind==='focus').length,1);assert.equal(view.calls.filter(call=>call.kind!=='focus').length,0);assert.equal(view.pageY,1600);assert.equal(puts(h).length,0);
});

test('Map editing retains its existing single overlay and camera without scrolling the document',async t=>{
 const value=sampleSettings();for(const territory of value.territories)territory.region='UR';
 const h=await readyMain(t,{revier:'wald'},value);h.dom.window.document.dispatchEvent(new h.dom.window.Event('pointerdown',{bubbles:true}));
 const before=h.container.querySelector('path.boundary')?.getAttribute('d'),scrolls=[];
 h.dom.window.scrollTo=options=>scrolls.push(options);h.dom.window.HTMLElement.prototype.scrollIntoView=function(options){scrolls.push({target:this.id,options});};
 await openCluster(h);await click(h,'Einrichtung Synthetic seat bearbeiten');assert.ok(editor(h));assert.equal(h.container.querySelectorAll('[data-map-entry-panel]').length,1);
 assert.equal(h.container.querySelector('path.boundary')?.getAttribute('d'),before);assert.equal(scrolls.length,0);assert.equal(findField(editor(h),'Bezeichnung').value,'Synthetic seat');assert.equal(puts(h).length,0);assert.equal(h.navigations.length,0);
});

// Real Main/Canvas/ReactDOM with isolated own HTTP and Google presentation.
// No live SDK, providers, real accounts, GPS, database or messages.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-map-entry-types.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),moduleOnly={exports:{}};
assert(end>0&&!source.slice(0,end).includes('\ntest('));
new Function('require','module','exports','__dirname',source.slice(0,end)+'\nmodule.exports={ready,start,place,editor,field,fill,submit,button,click,puts,propsOf};\n')(createRequire(file),moduleOnly,moduleOnly.exports,__dirname);
const{ready,start,place,editor,field,fill,submit,button,click,puts,propsOf}=moduleOnly.exports;
const plus=h=>button(h,'Neuen Eintrag auf der Karte anlegen');
const cancel=h=>button(h,'Abbrechen',editor(h));
async function open(t,mode='Einrichtung'){const h=await ready(t);await start(h,mode);await place(h);assert.equal(h.container.querySelectorAll('[data-map-entry-panel]').length,1);assert.equal(h.container.querySelectorAll('[role="dialog"]').length,0);return h;}
async function escape(h,options={}){const input=field(editor(h),'Eintrag');await h.act(()=>input.focus());const event=new h.dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,...options});if(options.prevented)event.preventDefault();await h.act(()=>input.dispatchEvent(event));return event;}
function guardEvent(){let reads=0;return{event:{get key(){reads++;throw Error('Retired key handler must not read its event');}},reads:()=>reads};}

for(const mode of ['Einrichtung','Sichtung','Wildkamera'])test(`Escape, Abbrechen and close return focus to the current map add control for ${mode}`,async t=>{
  const h=await open(t,mode);assert.equal(h.dom.window.document.activeElement?.id,'revier-pin-title');const target=plus(h),event=await escape(h);assert.equal(event.defaultPrevented,true);assert.equal(Boolean(editor(h)),false);assert.equal(h.dom.window.document.activeElement===target,true);
  await start(h,mode);await place(h);await h.act(()=>cancel(h).focus());await click(h,'Abbrechen',editor(h));assert.equal(Boolean(editor(h)),false);assert.equal(h.dom.window.document.activeElement===plus(h),true);
  await start(h,mode);await place(h);await h.act(()=>button(h,'Karteneintrag schliessen',editor(h)).focus());await click(h,'Karteneintrag schliessen',editor(h));assert.equal(Boolean(editor(h)),false);assert.equal(h.dom.window.document.activeElement===plus(h),true);assert.equal(puts(h).length,0);assert.equal(h.navigations.length,0);
});

for(const option of ['composing','prevented'])test(`Escape already owned by ${option} leaves the current editor and its input intact`,async t=>{
  const h=await open(t,'Sichtung');await fill(h,'Kommentar','Keep this unaccepted note');const event=await escape(h,option==='composing'?{isComposing:true}:{prevented:true});assert.equal(Boolean(editor(h)),true);assert.equal(field(editor(h),'Kommentar').value,'Keep this unaccepted note');if(option==='composing')assert.equal(event.isComposing,true);assert.equal(puts(h).length,0);await escape(h);assert.equal(Boolean(editor(h)),false);assert.equal(h.dom.window.document.activeElement===plus(h),true);
});

test('Retained cancel and Escape cannot close a newer form at the same URL or read the retired key event',async t=>{
  const h=await open(t),oldCancel=propsOf(cancel(h)).onClick,oldEscape=propsOf(editor(h)).onKeyDown;await click(h,'Abbrechen',editor(h));await start(h,'Wildkamera');await place(h);await fill(h,'Kommentar','New camera draft');const probe=guardEvent();await h.act(()=>{oldCancel();oldEscape(probe.event);});assert.equal(probe.reads(),0);assert.equal(Boolean(editor(h)),true);assert.equal(field(editor(h),'Kommentar').value,'New camera draft');assert.equal(field(editor(h),'Symbol').value,'wildkamera');assert.equal(puts(h).length,0);
});

for(const transition of ['raw-url','logout','unmount'])test(`Retained form close actions are inert after ${transition}`,async t=>{
  const h=await open(t),oldCancel=propsOf(cancel(h)).onClick,oldEscape=propsOf(editor(h)).onKeyDown,target=plus(h);let focusCalls=0;target.focus=()=>{focusCalls++;};
  if(transition==='raw-url')h.path(h.router.asPath+'#retired');else if(transition==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();
  const probe=guardEvent();await h.act(()=>{oldCancel();oldEscape(probe.event);});assert.equal(probe.reads(),0);assert.equal(focusCalls,0);assert.equal(puts(h).length,0);
});

test('A current cancel cannot close the editor while the confirmed territory navigation is pending',async t=>{
  const h=await open(t),heldCancel=propsOf(cancel(h)).onClick,heldEscape=propsOf(editor(h)).onKeyDown,selector=h.container.querySelector('select[aria-label="Revier auswählen"]');await h.act(()=>propsOf(selector).onChange({target:{value:':choose'}}));await click(h,'Offene Eingaben verwerfen und wechseln');assert.equal(h.navigations.length,1);assert.equal(cancel(h).disabled,true);const probe=guardEvent();await h.act(()=>{heldCancel();heldEscape(probe.event);});assert.equal(probe.reads(),0);assert.equal(Boolean(editor(h)),true);await h.act(()=>h.navigations[0].resolve(false));await click(h,'Hier bleiben');await click(h,'Abbrechen',editor(h));assert.equal(Boolean(editor(h)),false);assert.equal(h.dom.window.document.activeElement===plus(h),true);assert.equal(puts(h).length,0);
});

test('A raw address change between explicit cancel and its focus effect cannot focus the old map control',async t=>{
  const h=await open(t),held=propsOf(cancel(h)).onClick,target=plus(h);let focusCalls=0;target.focus=()=>{focusCalls++;};await h.act(()=>{held();h.path(h.router.asPath+'#changed-before-focus');});assert.equal(Boolean(editor(h)),false);assert.equal(focusCalls,0);assert.equal(puts(h).length,0);
});

test('Cancel focus restoration does not steal focus from a newly focused control or a visible modal',async t=>{
  const h=await open(t),held=propsOf(cancel(h)).onClick,target=plus(h),other=h.dom.window.document.createElement('button');other.textContent='Synthetic next control';h.dom.window.document.body.append(other);let focusCalls=0;target.focus=()=>{focusCalls++;};await h.act(()=>{held();other.focus();});assert.equal(h.dom.window.document.activeElement===other,true);assert.equal(focusCalls,0);
  await start(h);await place(h);const dialog=h.dom.window.document.createElement('dialog');dialog.open=true;h.dom.window.document.body.append(dialog);await click(h,'Abbrechen',editor(h));assert.equal(focusCalls,0);assert.equal(Boolean(editor(h)),false);assert.equal(puts(h).length,0);
});

test('Applying an entry keeps the explicit-save contract and does not run the cancel-only focus return',async t=>{
  const h=await open(t),target=plus(h);let focusCalls=0;target.focus=()=>{focusCalls++;};await fill(h,'Bezeichnung','Deliberate new facility');await submit(h);assert.equal(Boolean(editor(h)),false);assert.equal(focusCalls,0);assert.equal(puts(h).length,0);assert.equal(h.canvases.at(-1).territory.facilities.some(item=>item.name==='Deliberate new facility'),true);
});

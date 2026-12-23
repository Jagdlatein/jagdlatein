// Actual React form, StrictMode and file selection using synthetic data.
// HTTP, persistent storage, real photos, maps and location APIs are not used.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const profile = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const point = [8.501,47.123];
const day = '2026-12-22';
const row = id => ({ id, label:'Fund ' + id, day, position:point, photo:null, note:'Eigene Notiz ' + id });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((done,fail)=>{resolve=done;reject=fail});
  return { resolve, reject, promise };
};
const props = el => el[Object.keys(el).find(k=>k.startsWith('__reactProps$'))];

async function fixture(t,initial={}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/mein-revier'});
  const { window } = dom, { document } = window;
  const originals = new Map();
  const forbidden = () => assert.fail('No transfer, tracking or real storage permitted');
  for(const key of ['localStorage','sessionStorage','indexedDB']) Object.defineProperty(window,key,{get:forbidden});
  for(const [key,value] of Object.entries({window,document,navigator:window.navigator,HTMLElement:window.HTMLElement,fetch:forbidden,IS_REACT_ACT_ENVIRONMENT:true})) {
    originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  }
  const photos=[], writes=[], shown=[], cleared=[], choices=[], urls=[], revoked=[];
  t.mock.method(URL,'createObjectURL',()=>{const url='blob:local-'+urls.length;urls.push(url);return url});
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url));
  // Keep actual FormData behaviour for every text/date field. A jsdom input
  // cannot receive a native FileList, so use the file picked in the fixture.
  const BrowserFormData=window.FormData;
  window.FormData=class extends BrowserFormData {
    constructor(form) {
      super(form);
      const file=form.elements.photo.files[0];
      if(file) this.set('photo',file);
    }
  };
  const fileJob=deferred();
  let current=true, destroyed=false;
  let records=[row('a'),row('b')];
  const loader=createLoader({
    '../lib/revier-photo-storage': {
      prepareRevierPhoto(file) { photos.push(file);return fileJob.promise },
      getRevierPhotoErrorMessage() { return 'Foto nicht lesbar' },
    },
    '../lib/revier-tracks': {
      async localTracks(account,territory,valid,operation,value) {
        assert.ok(valid());
        if(operation==='read') return records.slice();
        writes.push({account,territory,operation,value});
        records=operation==='add' ? [...records,value] : records.filter(x=>x.id!==value.id);
        return records.slice();
      }
    }
  });
  const Book=loader('components/RevierTracks.js').default;
  const rootNode=document.getElementById('root');
  const root=local('react-dom/client').createRoot(rootNode);
  let config={accountKey:profile,territoryId:'berg',point:null,day,active:true,isCurrent:()=>current,
    onChoose:()=>choices.push(true),onShow:coords=>shown.push(coords),onClear:()=>cleared.push(true),...initial};
  const act=fn=>React.act(async()=>{fn();await new Promise(resolve=>setImmediate(resolve))});
  const render=delta=>act(()=>{
    config={...config,...delta};
    root.render(React.createElement(React.StrictMode,null,React.createElement(Book,config)));
  });
  const close=async()=>{if(!destroyed){destroyed=true;await act(()=>root.unmount())}};
  t.after(async()=>{
    await close();dom.window.close();
    for(const [key,desc] of originals) desc?Object.defineProperty(globalThis,key,desc):delete globalThis[key];
  });
  const form=()=>rootNode.querySelector('form');
  const button=(text,index=0)=>[...rootNode.querySelectorAll('button')].filter(b=>b.textContent===text)[index];
  const held=(...args)=>props(button(...args)).onClick;
  const click=(...args)=>act(()=>button(...args).click());
  const fill=(label=' Reh ')=>{form().elements.label.value=label;form().elements.note.value=' Am Bach '};
  function file(bytes='test') {
    const selected=new window.File([bytes],'privat.jpg',{type:'image/jpeg'});
    const input=form().elements.photo;
    Object.defineProperty(input,'files',{configurable:true,value:[selected]});
    input.dispatchEvent(new window.Event('change',{bubbles:true}));
    return selected;
  }
  const submit=()=>act(()=>form().dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  await render({});
  return {rootNode,act,render,close,form,button,held,click,submit,fill,file,fileJob,photos,writes,shown,cleared,
    choices,urls,revoked,expire:()=>{current=false}};
}

test('Only the current confirmation removes a find, even after cancellation, switching rows, and rapid clicks',async t=>{
  const h=await fixture(t);
  await h.click('Entfernen');
  const first=h.held('Endgültig löschen'), keep=h.held('Behalten');
  await h.click('Behalten');
  await h.act(first);
  assert.equal(h.writes.length,0);
  await h.click('Entfernen');
  await h.act(()=>{first();keep()});
  assert.ok(h.button('Endgültig löschen'));
  const secondAttempt=h.held('Endgültig löschen');
  await h.click('Entfernen');
  await h.act(secondAttempt);
  assert.equal(h.writes.length,0);
  const approved=h.held('Endgültig löschen');
  await h.act(()=>{approved();approved()});
  assert.deepEqual(h.writes.map(w=>[w.operation,w.value.id]),[['remove','b']]);
  assert.match(h.rootNode.textContent,/Fund a/);
  assert.doesNotMatch(h.rootNode.textContent,/Fund b/);
  await h.act(approved);
  assert.equal(h.writes.length,1);
});

test('Showing a point cancels its pending deletion and requires a new confirmation',async t=>{
  const h=await fixture(t);
  await h.click('Entfernen');
  const first=h.held('Endgültig löschen');
  await h.click('Auf Karte');
  assert.deepEqual(h.shown,[point]);
  await h.act(first);
  assert.equal(h.writes.length,0);
  assert.equal(h.button('Endgültig löschen'),undefined);
});

test('A selected file is prepared only after submit, once. Only its locally prepared image is retained',async t=>{
  const h=await fixture(t,{point});
  h.fill();
  const original=h.file();
  assert.equal(h.photos.length,0);assert.equal(h.writes.length,0);
  await h.submit();await h.submit();
  assert.equal(h.photos.length,1);
  assert.equal(h.photos[0].name,original.name);
  assert.equal(h.form().elements.photo.disabled,true);
  const prepared=new Blob(['resized'],{type:'image/jpeg'});
  await h.act(()=>h.fileJob.resolve({blob:prepared}));
  assert.equal(h.writes.length,1);
  const {operation,account,territory,value}=h.writes[0];
  assert.equal(operation,'add');assert.equal(account,profile);assert.equal(territory,'berg');
  assert.equal(value.photo,prepared);assert.notEqual(value.photo,original);
  assert.deepEqual(value.position,point);assert.notEqual(value.position,point);
  assert.equal(value.label,'Reh');assert.equal(value.day,day);assert.equal(value.note,'Am Bach');
  assert.equal(h.cleared.length,1);
  await h.render({point:null});
  assert.ok(h.rootNode.querySelector('img[alt="Eigenes Foto des Funds"]'));
  await h.close();assert.deepEqual(h.urls.slice().sort(),h.revoked.slice().sort());
});

test('An optional blank file is different from an explicitly selected but unreadable file',async t=>{
  const h=await fixture(t,{point});
  h.fill();await h.submit();
  assert.equal(h.photos.length,0);assert.equal(h.writes[0].value.photo,null);
  await h.render({point:[8.4,47]});
  h.fill();h.file('');
  await h.submit();
  await h.act(()=>h.fileJob.reject(Error('synthetic')));
  assert.equal(h.writes.length,1);
  assert.match(h.rootNode.querySelector('[role=alert]').textContent,/Foto nicht lesbar/);
  assert.equal(h.form().elements.note.value,' Am Bach ');
});

for(const state of ['collapse','point','territory','account','origin','unmount'])test('Late photo work cannot save after '+state,async t=>{
  const h=await fixture(t,{point});
  h.fill();h.file();
  const oldForm=h.form(), oldSubmit=props(oldForm).onSubmit, cancel=h.held('Abbrechen');
  await h.submit();
  if(state==='collapse'){
    await h.render({active:false});
    await h.render({active:true});
    assert.equal(h.form(),oldForm);assert.equal(h.form().elements.note.value,' Am Bach ');
  } else if(state==='unmount') await h.close();
  else if(state==='origin') h.expire();
  else {
    await h.render(state==='point'?{point:[8.8,47]}:state==='territory'?{territoryId:'other'}:{accountKey:second});
    assert.notEqual(h.form(),oldForm);
    assert.equal(h.form().elements.label.value,'');
    await h.render({accountKey:profile,territoryId:'berg',point});
  }
  await h.act(()=>{oldSubmit({preventDefault(){},currentTarget:oldForm});cancel()});
  await h.act(()=>h.fileJob.resolve({blob:new Blob(['local'],{type:'image/jpeg'})}));
  assert.equal(h.writes.length,0);assert.equal(h.cleared.length,0);assert.equal(h.photos.length,1);
});

test('Old records and map actions cannot cross an account change or return to an old territory',async t=>{
  const h=await fixture(t);
  const open=h.held('Fundort auf Karte wählen'),show=h.held('Auf Karte'),request=h.held('Entfernen');
  await h.click('Entfernen');const approved=h.held('Endgültig löschen');
  await h.render({accountKey:second});
  await h.render({accountKey:profile});
  await h.act(()=>{open();show();request();approved()});
  assert.equal(h.writes.length,0);assert.equal(h.shown.length,0);assert.equal(h.choices.length,0);
  assert.equal(h.button('Endgültig löschen'),undefined);
});

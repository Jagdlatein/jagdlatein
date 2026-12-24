const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-map-provider-dom/node_modules/jsdom'));
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { act } = React;
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const base = createLoader()('lib/revier-planning.js');
const plan = { ...base.createRevierPlan('a', id(1)), title:'Testtag', startsAt:'2027-01-22T08:00', meeting:'Treff' };
const area = {id:'a',name:'Beispielwald',region:'SG',country:'CH',facilities:[
  {id:'a',name:'A',position:[9.33,47.004]}, {id:'b',name:'B',position:[9.39,47.012]},
], boundary:{type:'Polygon',coordinates:[[[9.30,47],[9.40,47],[9.4,47.1],[9.30,47.1],[9.30,47]]]}};
const row = (number, name, point=null) => ({ id:id(number+10), name, point, number, label:'' });
const placed = { ...plan, stands:[row(2,'Anna',area.facilities[0].position),row(7,'Berta',area.facilities[1].position)] };
const native = el => el[Object.keys(el).find(k=>k.startsWith('__reactProps$'))];

async function setup(t, initial = plan, extras = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url:'https://example.invalid/mein-revier?ansicht=planung' });
  const w = dom.window, host = w.document.getElementById('root');
  const restore = new Map(), copied = [], saves = [], calls = [], downloaded = [];
  Object.defineProperty(w.navigator, 'clipboard', { value:{writeText: async url => copied.push(url)} });
  w.HTMLAnchorElement.prototype.click = function () { downloaded.push(this.download); };
  for (const [key,value] of Object.entries({IS_REACT_ACT_ENVIRONMENT:true, window:w, document:w.document, navigator:w.navigator, HTMLElement:w.HTMLElement,
    fetch:()=>assert.fail('Unexpected HTTP request')})) {
    restore.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  }
  const root=local('react-dom/client').createRoot(host);
  const Planning=createLoader(extras)('components/RevierPlanning.js').default;
  let props={territory:area, accountKey:id(91), savedPlans:[initial, {...plan,id:id(2),title:'Termin zwei'}],
    onSavePlan:p=>{saves.push(p);calls.push('draft');return true}, onSaveAccount:()=>calls.push('account')};
  const render=async patch=>{props={...props,...patch};await act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Planning,props))))};
  let gone=false;
  const unmount=async()=>{if(!gone)await act(async()=>root.unmount());gone=true};
  t.after(async()=>{await unmount();for(const [k,v]of restore)v?Object.defineProperty(globalThis,k,v):delete globalThis[k];w.close()});
  await render({});
  const el=query=>host.querySelector(query);
  const by=text=>[...host.querySelectorAll('button')].find(n=>n.textContent===text||n.getAttribute('aria-label')===text);
  const click=async text=>{const node=by(text);assert.ok(node,text);await act(async()=>{node.click()})};
  const set=async(query,value)=>act(async()=>native(el(query)).onChange({target:{value}}));
  const facility=value=>set('[aria-label="Einrichtung als Stand"]',value);
  function tap(x,y) {
    const svg=el('svg[role=group]');
    svg.getBoundingClientRect=()=>({left:0,top:0,width:340,height:300});
    for(const type of ['pointerdown','pointerup']){
      const e=new w.Event(type,{bubbles:true,cancelable:true});
      Object.assign(e,{clientX:x,clientY:y,pointerId:1,button:0});svg.dispatchEvent(e);
    }
  }
  return {w,el,by,host,click,copied,calls,saves,render,set,unmount,downloaded,facility,tap};
}

test('Bulk paste → facility → map tap → save in one explicit action, no silent API or messages',async t=>{
  const s=await setup(t);
  await s.set('[aria-label="Namen oder Kürzel"]',' Anna \n \nBea\r\nClaudia');
  await s.click('Zur Liste hinzufügen');
  assert.match(s.host.textContent,/0 von 3 gesetzt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.facility('a'); assert.match(s.host.textContent,/0 von 3 gesetzt/);
  await s.click('Stand bestätigen'); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  await s.click('Nächster offener Stand');
  await s.facility('a');assert.match(s.el('[role=alert]').textContent,/schon belegt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.click('Stand bestätigen'); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  await act(async()=>s.tap(180,90)); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  await s.click('Stand bestätigen');
  assert.ok(s.by('Stand 2 auswählen'));assert.match(s.host.textContent,/2 von 3 gesetzt/);
  assert.deepEqual(s.calls,[]); assert.deepEqual(s.copied,[]);
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.calls,['draft','account']);
  const stands=s.saves[0].stands;
  assert.deepEqual(stands.map(r=>r.name),['Anna','Bea','Claudia']);
  assert.deepEqual(stands[0].point,[9.33,47.004]);assert.equal(stands[2].point,null);
  assert.ok(stands[1].point[0]>9.3 && stands[1].point[0]<9.4 && stands[1].point[1]>47);
  assert.deepEqual(base.parseRevierPlan(base.serializeRevierPlan(s.saves[0],'a'),'a'),s.saves[0]);
});

test('Switching plans protects unsaved assignments, including after a cancelled switch',async t=>{
  const s=await setup(t,placed);
  await s.click('Person entfernen');
  const change=()=>s.set('[aria-label="Reviertermin auswählen"]',id(2));
  await change();
  const stale=native(s.by('Verwerfen und wechseln')).onClick;
  await s.click('Hier bleiben'); await act(async()=>stale());
  assert.ok(s.by('Stand 7 auswählen'));
  await change(); await act(async()=>stale());
  assert.ok(s.by('Stand 7 auswählen'));
  await s.click('Verwerfen und wechseln');
  assert.equal(s.el('#revier-plan-title').value,'Termin zwei');
  assert.equal(s.by('Stand 7 auswählen'),undefined);
  assert.deepEqual(s.calls,[]);
});

test('Number stays stable after removal, undo and moving a marker, stale controls do nothing',async t=>{
  const s=await setup(t,placed);
  const old=native(s.by('Person entfernen')).onClick;
  await s.click('Person entfernen'); assert.ok(s.by('Stand 7 auswählen'));
  await act(async()=>old()); assert.ok(s.by('Stand 7 auswählen'));
  await s.click('↶ Rückgängig');assert.ok(s.by('Stand 2 auswählen'));
  await s.click('Stand 7 auswählen');await s.click('Verschieben');
  await act(async()=>s.tap(90,100)); await s.click('Stand bestätigen'); await s.click('Plan im Konto speichern');
  assert.notDeepEqual(s.saves[0].stands[1].point,placed.stands[1].point);
  assert.deepEqual(s.saves[0].stands[0],placed.stands[0]);
  await s.click('↶ Rückgängig');await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[1],placed);
});

test('Only the last preview can be confirmed. Saving, sharing and stale actions stay blocked before confirmation', async t=>{
  const s=await setup(t,{...plan,stands:[row(1,'Bea'),row(2,'Sandra')]});
  const save=native(s.by('Plan im Konto speichern')).onClick;
  const share=native(s.by('Gesamt-PDF für die Jagdleitung')).onClick;
  await s.click('Stand setzen');
  await s.facility('a');
  const first=native(s.by('Stand bestätigen')).onClick;
  assert.equal(s.by('Plan im Konto speichern').disabled,true);
  assert.equal(s.by('Plan herunterladen').disabled,true);
  assert.equal(s.by('Termin zum Revierentwurf übernehmen').disabled,true);
  assert.equal(s.by('Gesamt-PDF für die Jagdleitung'),undefined);
  assert.equal(s.by('Link erstellen'),undefined);
  assert.equal(s.el('[aria-label="Teilnehmende"] button:nth-child(2)').disabled,true);
  await s.facility('b');
  await act(async()=>{first();save();await share()});
  assert.match(s.host.textContent,/0 von 2 gesetzt/);
  assert.deepEqual(s.calls,[]);assert.deepEqual(s.downloaded,[]);
  const confirm=native(s.by('Stand bestätigen')).onClick;
  await act(async()=>{confirm();confirm()});
  assert.match(s.host.textContent,/1 von 2 gesetzt/);
  assert.ok(s.by('Einzel-PDF'));
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.saves[0].stands[0].point,area.facilities[1].position);
  await s.click('↶ Rückgängig');
  assert.match(s.host.textContent,/0 von 2 gesetzt/);
});

test('Cancelling a move retains the original position and a cancelled new stand stays open',async t=>{
  for (const original of [null,area.facilities[0].position]) {
    const before={...plan,stands:[row(1,'Max',original)]};
    const s=await setup(t,before);
    await s.click(original?'Verschieben':'Stand setzen');
    if(original) assert.ok(s.by('Vorschlag Stand 1 verschieben'));
    await act(async()=>s.tap(177,123));
    assert.ok(s.by('Vorschlag Stand 1 verschieben'));
    const confirm=native(s.by('Stand bestätigen')).onClick;
    await s.click('Abbrechen'); await act(async()=>confirm());
    assert.equal(s.by('Vorschlag Stand 1 verschieben'),undefined);
    assert.equal(s.by('↶ Rückgängig'),undefined);
    await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0],before);
    await s.unmount();
  }
});

test('Dragging the preview changes only the proposed location until confirmation',async t=>{
  const s=await setup(t,placed);
  await s.click('Verschieben');
  const pin=s.by('Vorschlag Stand 2 verschieben');
  assert.ok(pin);
  const box={left:0,top:0,width:340,height:300};
  s.el('svg[role=group]').parentElement.getBoundingClientRect=()=>box;
  const event=(type,x,y)=>act(async()=>{
    const ev=new s.w.Event('pointer'+type,{bubbles:true,cancelable:true});
    Object.assign(ev,{clientX:x,clientY:y,pointerId:5,button:0,pointerType:'touch',isPrimary:true});
    pin.dispatchEvent(ev);
  });
  const x=parseFloat(pin.style.left)*3.4,y=parseFloat(pin.style.top)*3;
  await event('down',x,y);await event('move',x+38,y-32);await event('up',x+38,y-32);
  const moved=s.by('Vorschlag Stand 2 verschieben');
  assert.ok(Math.abs(parseFloat(moved.style.left)*3.4-x-38)<0.1);
  assert.equal(s.by('Plan im Konto speichern').disabled,true);
  assert.deepEqual(s.calls,[]);
  await s.click('Stand bestätigen');await s.click('Plan im Konto speichern');
  const [lng,lat]=s.saves[0].stands[0].point;
  assert.ok(lng>placed.stands[0].point[0]&&lat>placed.stands[0].point[1]);
  assert.deepEqual(s.saves[0].stands[1],placed.stands[1]);
});

test('Unconfirmed moves warn before switching and cannot affect a replacement term',async t=>{
  const s=await setup(t,placed);
  await s.click('Verschieben');await act(async()=>s.tap(150,100));
  const old=native(s.by('Stand bestätigen')).onClick;
  await s.set('[aria-label="Reviertermin auswählen"]',id(2));
  await s.click('Hier bleiben');assert.ok(s.by('Vorschlag Stand 2 verschieben'));
  await s.set('[aria-label="Reviertermin auswählen"]',id(2));
  await s.click('Verwerfen und wechseln');await act(async()=>old());
  assert.equal(s.by('Stand bestätigen'),undefined);
  await s.click('Plan im Konto speichern');assert.equal(s.saves[0].id,id(2));
  assert.equal(s.saves[0].stands,undefined);
});

test('Individual PDF never falls back to full PDF. PDF and link are not sent without a second action', async t=>{
  const jobs=[];
  const s=await setup(t,placed,{'../lib/revier-stand-pdf':{createStandPdf:async args=>{jobs.push(args.standId);return new Blob(['test'])}}});
  await s.click('Einzel-PDF'); assert.deepEqual(jobs,[placed.stands[0].id]); assert.deepEqual(s.downloaded,[]);
  t.mock.timers.enable({apis:['setTimeout']});
  await s.click('PDF speichern');assert.deepEqual(s.downloaded,['Jagdlatein-Stand-2.pdf']);
  await s.click('Gesamt-PDF für die Jagdleitung');assert.deepEqual(jobs,[placed.stands[0].id,null]);
  await s.click('PDF speichern');assert.equal(s.downloaded.at(-1),'Jagdlatein-Standliste.pdf');
  t.mock.timers.tick(60001); t.mock.timers.reset();
  const stale=native(s.by('PDF speichern')).onClick;
  await s.click('Stand 7 auswählen'); await act(async()=>stale()); assert.equal(s.downloaded.length,2);
  await act(async()=>native(s.by('Link erstellen')).onClick());
  const link=s.el('[aria-label="Persönlicher Standlink"]').value;
  assert.ok(link.startsWith('https://jagdlatein.de/standkarte.html#s1-'));
  assert.deepEqual(s.copied,[]);
  await s.click('Link kopieren');assert.deepEqual(s.copied,[link]);
  const held=native(s.by('Link kopieren')).onClick;
  await s.set('#revier-plan-meeting','Wald');await act(async()=>held());
  assert.equal(s.by('Link kopieren'),undefined);assert.deepEqual(s.copied,[link]);
});

for(const mode of ['term','selection','account','unmount','disabled'])test('A delayed document cannot outlive its recipient or session: '+mode,async t=>{
  let resolve, job, current;
  const s=await setup(t,placed,{'../lib/revier-stand-pdf':{createStandPdf:({isCurrent})=>{current=isCurrent;return new Promise(r=>resolve=r)}}});
  await act(async()=>{job=native(s.by('Einzel-PDF')).onClick()});assert.equal(current(),true);
  if(mode==='term')await s.set('[aria-label="Reviertermin auswählen"]',id(2));
  if(mode==='selection')await s.click('Stand 7 auswählen');
  if(mode==='account')await s.render({accountKey:id(55),savedPlans:[plan]});
  if(mode==='unmount')await s.unmount();
  if(mode==='disabled')await s.render({disabled:true});
  assert.equal(current(),false);
  await act(async()=>{resolve(new Blob(['late']));await job});
  assert.equal(s.by('PDF speichern'),undefined);assert.deepEqual(s.downloaded,[]);
  if(mode==='disabled'){await s.render({disabled:false});assert.equal(s.by('Einzel-PDF').disabled,false)}
});

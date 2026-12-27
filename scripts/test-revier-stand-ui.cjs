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
  const active=()=>Number(el('[aria-label="Teilnehmende"] button[aria-pressed="true"] b').textContent);
  function pointer(type,x,y) {
    const svg=el('svg[role=group]');
    svg.getBoundingClientRect=()=>({left:0,top:0,width:340,height:300});
    const e=new w.Event(type,{bubbles:true,cancelable:true});
    Object.assign(e,{clientX:x,clientY:y,pointerId:1,button:0});svg.dispatchEvent(e);
  }
  function tap(x,y) { pointer('pointerdown',x,y); pointer('pointerup',x,y); }
  return {w,el,by,host,click,copied,calls,saves,render,set,unmount,downloaded,facility,tap,active,pointer};
}

test('Bulk paste → facility → map tap → save in one explicit action, no silent API or messages',async t=>{
  const s=await setup(t);
  await s.set('[aria-label="Namen oder Kürzel"]',' Anna \n \nBea\r\nClaudia');
  await s.click('Zur Liste hinzufügen');
  assert.match(s.host.textContent,/0 von 3 gesetzt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.facility('a'); assert.match(s.host.textContent,/0 von 3 gesetzt/);
  await s.click('Stand bestätigen'); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  assert.equal(s.active(),2);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  assert.equal(s.by('Nächster offener Stand'),undefined);
  await s.facility('a');assert.match(s.el('[role=alert]').textContent,/schon belegt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.click('Stand bestätigen'); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  assert.equal(s.active(),2);
  await act(async()=>s.tap(180,90)); assert.match(s.host.textContent,/1 von 3 gesetzt/);
  await s.click('Stand bestätigen');
  assert.ok(s.by('Stand 2 auswählen'));assert.match(s.host.textContent,/2 von 3 gesetzt/);
  assert.equal(s.active(),3);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  assert.deepEqual(s.calls,[]); assert.deepEqual(s.copied,[]);
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.calls,['draft','account']);
  const stands=s.saves[0].stands;
  assert.deepEqual(stands.map(r=>r.name),['Anna','Bea','Claudia']);
  assert.deepEqual(stands[0].point,[9.33,47.004]);assert.equal(stands[2].point,null);
  assert.ok(stands[1].point[0]>9.3 && stands[1].point[0]<9.4 && stands[1].point[1]>47);
  assert.deepEqual(base.parseRevierPlan(base.serializeRevierPlan(s.saves[0],'a'),'a'),s.saves[0]);
});

test('Automatic selection uses roster order, skips assigned stands and wraps to the first open person, even after filtering', async t=>{
  const stands=[
    row(91,'Lena'), row(8,'Alt A',[9.31,47.01]), row(20,'Start'),
    row(14,'Alt B',[9.32,47.02]), row(70,'Lena'), row(2,'Alt C',[9.33,47.03]), row(5,'Alt D',[9.34,47.04]),
  ];
  const jobs=[];
  const s=await setup(t,{...plan,stands},{'../lib/revier-stand-pdf':{createStandPdf:async ({standId})=>{jobs.push(standId);return new Blob(['test'])}}});
  const filter='[aria-label="Standliste filtern"]';
  await s.set(filter,'Start');
  await act(async()=>s.el('[aria-label="Teilnehmende"] button').click());
  assert.equal(s.active(),20);
  await s.facility('a');
  assert.equal(s.el(filter).value,'Start');
  assert.equal(s.active(),20);
  await s.click('Stand bestätigen');
  assert.equal(s.el(filter).value,'');
  assert.equal(s.active(),70);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  assert.match(s.host.textContent,/5 von 7 gesetzt/);
  assert.equal(s.by('Link erstellen'),undefined);
  await s.facility('b');
  const lastConfirm=native(s.by('Stand bestätigen')).onClick;
  await act(async()=>s.pointer('pointerdown',112,84));
  await s.click('Stand bestätigen');
  assert.equal(s.active(),91);
  await act(async()=>s.pointer('pointerup',112,84));
  assert.equal(s.by('Vorschlag Stand 91 verschieben'),undefined);
  assert.match(s.host.textContent,/6 von 7 gesetzt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await act(async()=>s.tap(178,120));
  await act(async()=>lastConfirm());
  assert.equal(s.active(),91);
  assert.match(s.host.textContent,/6 von 7 gesetzt/);
  assert.ok(s.by('Vorschlag Stand 91 verschieben'));
  assert.equal(s.by('Einzel-PDF'),undefined);
  await s.click('Stand bestätigen');
  assert.equal(s.active(),91);
  assert.match(s.host.textContent,/7 von 7 gesetzt/);
  assert.equal(s.by('Stand bestätigen'),undefined);
  assert.equal(s.by('Nächster offener Stand'),undefined);
  assert.ok(s.by('Link erstellen'));
  await s.click('Einzel-PDF');
  assert.deepEqual(jobs,[stands[0].id]);
  assert.deepEqual(s.calls,[]);assert.deepEqual(s.copied,[]);assert.deepEqual(s.downloaded,[]);
  await s.click('Plan im Konto speichern');
  const saved=s.saves[0].stands;
  assert.deepEqual(saved.map(r=>r.number),[91,8,20,14,70,2,5]);
  assert.deepEqual(saved[2].point,area.facilities[0].position);
  assert.deepEqual(saved[4].point,area.facilities[1].position);
  assert.ok(saved[0].point);
  for(const index of [1,3,5,6])assert.deepEqual(saved[index],stands[index]);
});

test('Undo during consecutive placements restores only the last person, invalidates old map actions and keeps stand numbers',async t=>{
  const before={...plan,stands:[row(8,'Person A'),row(26,'Person B'),row(13,'Person C')]};
  const s=await setup(t,before);
  await s.click('Stand setzen');
  await s.facility('a');await s.click('Stand bestätigen');
  assert.equal(s.active(),26);
  await s.facility('b');
  const staleConfirm=native(s.by('Stand bestätigen')).onClick;
  await s.click('Stand bestätigen');
  assert.equal(s.active(),13);
  const staleFacility=native(s.el('[aria-label="Einrichtung als Stand"]')).onChange;
  await s.click('↶ Rückgängig');
  await act(async()=>{staleConfirm();staleFacility({target:{value:'b'}})});
  assert.equal(s.active(),26);
  assert.match(s.host.textContent,/1 von 3 gesetzt/);
  assert.equal(s.by('Vorschlag Stand 13 verschieben'),undefined);
  assert.equal(s.by('Vorschlag Stand 26 verschieben'),undefined);
  assert.deepEqual(s.calls,[]);
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.saves[0].stands,[row(8,'Person A',area.facilities[0].position),...before.stands.slice(1)]);
});

test('Manual next stays available outside placement. Cancelling, unchanged points and occupied positions never advance',async t=>{
  const before={...placed,stands:[...placed.stands,row(38,'Chris'),row(16,'Dora')]};
  const s=await setup(t,before);
  await s.click('Verschieben');await s.click('Stand bestätigen');
  assert.equal(s.active(),2);
  assert.equal(s.by('↶ Rückgängig'),undefined);
  await s.click('Nächster offener Stand');
  assert.equal(s.active(),38);
  await s.facility('a');
  assert.match(s.el('[role=alert]').textContent,/schon belegt/);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.click('Stand bestätigen');
  assert.equal(s.active(),38);
  await act(async()=>s.tap(170,128));
  const stale=native(s.by('Stand bestätigen')).onClick;
  await s.click('Abbrechen');
  await act(async()=>stale());
  assert.equal(s.active(),38);
  assert.match(s.host.textContent,/2 von 4 gesetzt/);
  assert.equal(s.by('Stand bestätigen'),undefined);
  assert.ok(s.by('Nächster offener Stand'));
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.saves[0],before);
  await s.click('Stand 7 auswählen');
  await s.click('Verschieben');
  await act(async()=>s.tap(154,134));
  await s.click('Stand bestätigen');
  assert.equal(s.active(),38);
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await s.click('Plan im Konto speichern');
  assert.notDeepEqual(s.saves[1].stands[1].point,before.stands[1].point);
  assert.deepEqual(s.saves[1].stands.slice(2),before.stands.slice(2));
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
  assert.equal(s.active(),2);
  assert.equal(s.by('Einzel-PDF'),undefined);
  await s.click('Abbrechen');
  assert.equal(s.active(),2);
  await s.click('Stand 1 auswählen');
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

test('Unadded names prevent incomplete account saves, exports and replacement even before the render', async t=>{
  const s=await setup(t,placed);
  await s.click('＋ Personen hinzufügen');
  const field='[aria-label="Namen oder Kürzel"]';
  const actions=['Plan im Konto speichern','Termin zum Revierentwurf übernehmen','Plan herunterladen','In den Kalender'];
  const held=actions.map(label=>native(s.by(label)).onClick);
  const input=native(s.el(field)).onChange;
  const warning=()=>{
    const ev=new s.w.Event('beforeunload',{cancelable:true});
    s.w.dispatchEvent(ev);return ev.defaultPrevented;
  };
  await s.set(field,' \n ');
  assert.equal(warning(),false);
  assert.equal(s.by('Plan im Konto speichern').disabled,false);
  const edit=native(s.el(field)).onChange;
  await act(async()=>{
    edit({target:{value:'Clara\nDora'}});
    for(const action of held) action();
  });
  for(const label of actions) assert.equal(s.by(label).disabled,true,label);
  assert.equal(warning(),true);
  assert.equal(s.el('[aria-label="Planungsdatei öffnen"]').disabled,true);
  assert.match(s.host.textContent,/Diese Namen fehlen noch/);
  for (const label of ['Gesamt-PDF für die Jagdleitung','Einzel-PDF','Link erstellen']) assert.equal(s.by(label),undefined);
  await act(async()=>{for(const action of held) action();input({target:{value:'Veraltet'}})});
  assert.deepEqual(s.calls,[]);assert.deepEqual(s.downloaded,[]);assert.deepEqual(s.copied,[]);
  assert.equal(s.el(field).value,'Clara\nDora');
  await s.click('Zur Liste hinzufügen');
  assert.equal(s.by('Plan im Konto speichern').disabled,false);
  assert.equal(warning(),true,'Added people still need to be saved');
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.calls,['draft','account']);assert.equal(warning(),false);
  assert.deepEqual(s.saves[0].stands.map(p=>p.name),['Anna','Berta','Clara','Dora']);
});

test('Unsaved names survive staying, expire on switch, and can be cancelled on an empty roster', async t=>{
  const s=await setup(t);
  const field='[aria-label="Namen oder Kürzel"]', select='[aria-label="Reviertermin auswählen"]';
  await s.set(field,'Erste Eingabe');
  assert.ok(s.by('Eingabe abbrechen'));
  await s.set(select,id(2));
  assert.ok(s.el('[role=alert]'));
  await s.click('Hier bleiben');
  assert.equal(s.el(field).value,'Erste Eingabe');
  await s.set(select,id(2));
  const discard=native(s.by('Verwerfen und wechseln')).onClick;
  await s.set(field,'Neue Eingabe');
  await act(async()=>discard());
  assert.equal(s.el(select).value,id(1));
  const oldAdd=native(s.by('Zur Liste hinzufügen')).onClick;
  await s.set(select,id(2));
  await s.click('Verwerfen und wechseln');await act(async()=>oldAdd());
  assert.equal(s.el(select).value,id(2));assert.equal(s.el(field).value,'');
  assert.equal(s.el('[aria-label="Teilnehmende"]'),null);
  await s.set(field,'Eigene Eingabe');
  await s.click('Eingabe abbrechen');
  assert.equal(s.el(field).value,'');assert.equal(s.by('Plan im Konto speichern').disabled,false);
  await s.set(select,id(1));
  assert.equal(s.el(select).value,id(1));assert.equal(s.el(field).value,'');
  assert.deepEqual(s.calls,[]);
});

test('A pending roster edit retires prepared share actions and pending PDFs, including after cancellation',async t=>{
  let resolve,job;
  const s=await setup(t,placed,{'../lib/revier-stand-pdf':{createStandPdf:()=>new Promise(done=>{resolve=done})}});
  await s.click('＋ Personen hinzufügen');
  await act(async()=>native(s.by('Link erstellen')).onClick());
  const copy=native(s.by('Link kopieren')).onClick;
  await act(async()=>{job=native(s.by('Gesamt-PDF für die Jagdleitung')).onClick()});
  await s.set('[aria-label="Namen oder Kürzel"]','Noch offen');
  await s.click('Eingabe abbrechen');
  await act(async()=>{await copy();resolve(new Blob(['test']));await job});
  assert.deepEqual(s.copied,[]);assert.equal(s.by('PDF speichern'),undefined);
  assert.ok(s.by('Link erstellen'));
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

const searchField='[aria-label="Standliste filtern"]';
const rosterField='[aria-label="Teilnehmende"]';
const searchPlan={...plan,stands:[
  row(2,'Anna',[9.342,47.05]),
  {...row(7,'Berta',[9.356,47.05]),label:'Nordwald'},
  {...row(19,'Clara',[9.366,47.04]),label:'Nordhang'},
  row(24,'Dora'),row(36,'Eva'),row(48,'Fritz'),row(60,'Gabi'),row(71,'Heidi'),
]};
const visibleNumbers=s=>[...s.el(rosterField).querySelectorAll('button b')].map(n=>Number(n.textContent));
const filterBy=(s,text)=>s.set(searchField,text);
function noRecipient(s) {
  assert.ok(s.el('svg[role=group]'),'The stand map remains usable');
  assert.ok(!s.el(rosterField).querySelector('[aria-pressed="true"]'));
  assert.ok(!s.el('[aria-label="Stände auf der Karte"] [aria-pressed="true"]'));
  assert.ok(!s.el('#stand-list-title').closest('section').querySelector('details input[maxlength="60"]'));
  for(const label of ['Person entfernen','Punkt lösen','Verschieben','Stand setzen','Stand bestätigen',
    'Link erstellen','Link kopieren','Einzel-PDF','PDF speichern','Gesamt-PDF für die Jagdleitung']) assert.ok(!s.by(label),label);
  assert.ok(!s.el('[aria-label="Persönlicher Standlink"]'));
}

test('Filtering by name, label or number selects one person without moving a point or starting placement',async t=>{
  const jobs=[];
  const s=await setup(t,searchPlan,{
    '../lib/revier-stand-link':{createStandLink:async (plan,area,standId)=>{jobs.push(['link',standId]);return 'synthetic-only'}},
    '../lib/revier-stand-pdf':{createStandPdf:async ({standId})=>{jobs.push(['pdf',standId]);return new Blob(['test'])}},
  });
  assert.equal(s.active(),2);
  await filterBy(s,'  bErTa ');
  assert.deepEqual(visibleNumbers(s),[7]);
  assert.equal(s.active(),7);
  assert.equal(s.by('Stand 7 auswählen').getAttribute('aria-pressed'),'true');
  await s.click('Link erstellen');await s.click('Einzel-PDF');
  assert.deepEqual(jobs,[['link',searchPlan.stands[1].id],['pdf',searchPlan.stands[1].id]]);
  await filterBy(s,'Nordhang');assert.equal(s.active(),19);
  await filterBy(s,'24');assert.equal(s.active(),24);
  assert.ok(s.by('Stand setzen'));assert.ok(!s.by('Stand bestätigen'));
  assert.ok(!s.by('Link erstellen'));assert.ok(!s.by('Einzel-PDF'));
  assert.deepEqual(s.calls,[]);assert.deepEqual(s.copied,[]);assert.deepEqual(s.downloaded,[]);
  await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0].stands,searchPlan.stands);
});

test('Ambiguous or empty results hide personal actions, offer inline guidance and retain explicit map and list selection',async t=>{
  const s=await setup(t,searchPlan);
  const remove=native(s.by('Person entfernen')).onClick;
  await filterBy(s,'nord');
  assert.deepEqual(visibleNumbers(s),[7,19]);
  noRecipient(s);
  assert.match(s.el('#stand-list-title').closest('section').textContent,/wähle|antippen|tippe|auswählen/i);
  await act(async()=>{remove();s.el(rosterField).querySelector('button:nth-child(2)').click()});
  assert.equal(s.active(),19);
  await filterBy(s,'nordh');assert.equal(s.active(),19);
  await filterBy(s,'nord');assert.equal(s.active(),19);
  await s.click('Stand 2 auswählen');
  assert.equal(s.active(),2);assert.equal(s.el(searchField).value,'');
  await filterBy(s,'keine-nummer');
  assert.deepEqual(visibleNumbers(s),[]);noRecipient(s);
  assert.match(s.host.textContent,/kein.*(?:passend|Treffer|gefunden)/i);
  await s.click('Stand 7 auswählen');
  assert.equal(s.active(),7);assert.equal(s.el(searchField).value,'');
  await filterBy(s,'kein-treffer');
  await s.click('Alle anzeigen');
  assert.equal(s.el(searchField).value,'');
  assert.deepEqual(visibleNumbers(s),searchPlan.stands.map(row=>row.number));
  await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0].stands,searchPlan.stands);
});

for(const release of ['retained','current'])test('A '+release+' pointer release cannot mark the same person after narrowing the search',async t=>{
  const s=await setup(t,searchPlan);
  await act(async()=>s.el(rosterField).querySelector('button:nth-child(4)').click());
  await s.click('Abbrechen');assert.equal(s.active(),24);
  await s.click('Stand setzen');
  const svg=s.el('svg[role=group]'), up=native(svg).onPointerUp;
  await act(async()=>s.pointer('pointerdown',152,116));
  await filterBy(s,'Dora');
  assert.equal(s.active(),24);
  if(release==='retained')await act(async()=>up({pointerId:1,clientX:152,clientY:116,currentTarget:svg}));
  else await act(async()=>s.pointer('pointerup',152,116));
  assert.ok(!s.by('Vorschlag Stand 24 verschieben'));
  assert.equal(s.el(searchField).disabled,false);
  if(s.by('Stand setzen'))await s.click('Stand setzen');
  assert.equal(s.by('Stand bestätigen').disabled,true);
  await act(async()=>s.tap(144,105));
  assert.ok(s.by('Vorschlag Stand 24 verschieben'));
  await s.click('Abbrechen');
  await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0].stands,searchPlan.stands);
});

test('Name and stand label editing clear the search without reassigning the current person during typing',async t=>{
  const s=await setup(t,searchPlan);
  await s.click('Stand 7 auswählen');
  for(const [filter,index,value] of [['Berta',0,'Bettina'],['Nordwald',1,'Westhang']]){
    await filterBy(s,filter);
    const inputs=()=>[...s.el('#stand-list-title').closest('section').querySelectorAll('details input[maxlength="60"]')];
    const field=inputs()[index];
    field.closest('details').open=true;field.focus();
    await act(async()=>native(field).onChange({target:{value:''}}));
    assert.equal(s.el(searchField).value,'');assert.equal(s.active(),7);
    assert.ok(inputs()[index]===field && document.activeElement===field,'Input retains focus during edits');
    await act(async()=>native(field).onChange({target:{value}}));
    assert.equal(s.active(),7);
  }
  await s.click('Plan im Konto speichern');
  assert.deepEqual(s.saves[0].stands,searchPlan.stands.map(item=>item.number===7?{...item,name:'Bettina',label:'Westhang'}:item));
});

test('Placement locks filtering during preview. Undo and unfinished names remain usable with no matching recipient',async t=>{
  const s=await setup(t,searchPlan);
  await filterBy(s,'Anna');
  const filter=native(s.el(searchField)).onChange;
  await s.click('Verschieben');
  assert.equal(s.el(searchField).disabled,true);
  await act(async()=>filter({target:{value:'Berta'}}));
  assert.equal(s.el(searchField).value,'Anna');assert.equal(s.active(),2);
  assert.ok(s.by('Vorschlag Stand 2 verschieben'));
  await s.click('Abbrechen');
  assert.equal(s.el(searchField).disabled,false);
  await s.click('Person entfernen');
  await s.click('＋ Personen hinzufügen');
  const field='[aria-label="Namen oder Kürzel"]';
  await s.set(field,'Neuer Entwurf');
  await filterBy(s,'kein-treffer');noRecipient(s);
  await s.click('↶ Rückgängig');
  assert.equal(s.el(searchField).value,'');assert.equal(s.active(),2);
  assert.equal(s.el(field).value,'Neuer Entwurf');assert.equal(s.by('Plan im Konto speichern').disabled,true);
  await s.click('Eingabe abbrechen');
  await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0].stands,searchPlan.stands);
});

for(const kind of ['link','pdf'])test('Prepared and pending '+kind+' output cannot outlive a filter change, including an Anna–Berta–Anna return',async t=>{
  const jobs=[];
  function prepare(standId,current){
    return new Promise(resolve=>jobs.push({standId,current,resolve}));
  }
  const s=await setup(t,searchPlan,{
    '../lib/revier-stand-link':{createStandLink:(_,area,standId)=>prepare(standId)},
    '../lib/revier-stand-pdf':{createStandPdf:({standId,isCurrent})=>prepare(standId,isCurrent)},
  });
  const create=kind==='link'?'Link erstellen':'Einzel-PDF';
  const deliver=kind==='link'?'Link kopieren':'PDF speichern';
  const finish=async i=>act(async()=>jobs[i].resolve(kind==='link'?'synthetic-'+i:new Blob(['test'])));
  const empty=()=>{
    assert.ok(!s.by(deliver));
    assert.ok(!s.el('[aria-label="Persönlicher Standlink"]'));
    assert.doesNotMatch(s.host.textContent,/Wird vorbereitet/);
    assert.deepEqual(s.downloaded,[]);assert.deepEqual(s.copied,[]);assert.deepEqual(s.calls,[]);
  };
  const oldPrepare=native(s.by(create)).onClick;
  await s.click(create);await finish(0);
  const oldDeliver=native(s.by(deliver)).onClick;
  await filterBy(s,'Anna');assert.equal(s.active(),2);
  empty();
  await act(async()=>{oldPrepare();oldDeliver()});
  assert.equal(jobs.length,1);
  await s.click(create);
  if(kind==='pdf')assert.equal(jobs[1].current(),true);
  await filterBy(s,'Berta');assert.equal(s.active(),7);
  if(kind==='pdf')assert.equal(jobs[1].current(),false);
  empty();
  await s.click(create);await finish(2);
  const bertaDeliver=native(s.by(deliver)).onClick;
  await filterBy(s,'Anna');assert.equal(s.active(),2);
  empty();
  await finish(1);
  await act(async()=>{oldPrepare();oldDeliver();bertaDeliver()});
  empty();
  assert.deepEqual(jobs.map(j=>j.standId),[id(12),id(12),id(17)]);
  await s.click(create);await finish(3);
  assert.ok(s.by(deliver));
  if(kind==='link')assert.equal(s.el('[aria-label="Persönlicher Standlink"]').value,'synthetic-3');
});

test('A filter edit retires previous copy and edit actions before React commits the next recipient',async t=>{
  const s=await setup(t,searchPlan,{'../lib/revier-stand-link':{createStandLink:async ()=>'synthetic-only'}});
  await s.click('Link erstellen');
  const copy=native(s.by('Link kopieren')).onClick;
  const remove=native(s.by('Person entfernen')).onClick;
  const change=native(s.el(searchField)).onChange;
  await act(async()=>{change({target:{value:'Berta'}});copy();remove()});
  assert.deepEqual(s.copied,[]);
  assert.equal(s.active(),7);
  await s.click('Plan im Konto speichern');assert.deepEqual(s.saves[0].stands,searchPlan.stands);
});

test('100 consecutive placements: stable scale and centre, selected row revealed and a single explicit save',async t=>{
  const s=await setup(t,{...plan,stands:Array.from({length:100},(_,i)=>row(i+1,'Name '+(i+1)))});
  let pageScrolls=0;
  s.w.HTMLElement.prototype.scrollIntoView=()=>pageScrolls++;
  const roster=s.el('[aria-label="Teilnehmende"]');
  roster.getBoundingClientRect=()=>({top:0,bottom:172});
  [...roster.querySelectorAll('button')].forEach((row,index)=>{row.getBoundingClientRect=()=>({top:54*index-roster.scrollTop,bottom:54*index+49-roster.scrollTop})});
  await s.click('Stand setzen');
  const path=s.el('svg[role=group] path').getAttribute('d');
  for(let n=0;n<100;n++){
    assert.equal(s.active(),n+1);
    const rect=roster.querySelector('button[aria-pressed=true]').getBoundingClientRect();
    assert.ok(rect.top>=0&&rect.bottom<=172);
    await act(async()=>s.tap(75+n%10*20,50+Math.floor(n/10)*20));
    assert.equal(s.by('Stand bestätigen').disabled,false);
    await s.click('Stand bestätigen');
    assert.equal(s.el('svg[role=group] path').getAttribute('d'),path);
  }
  assert.equal(s.active(),100);
  assert.equal(s.by('Stand bestätigen'),undefined);
  assert.equal(s.by('Nächster offener Stand'),undefined);
  assert.equal(pageScrolls,0);
  assert.equal(s.saves.length,0);
  await s.click('Plan im Konto speichern');
  assert.equal(s.saves.length,1);
  assert.equal(new Set(s.saves[0].stands.map(x=>JSON.stringify(x.point))).size,100);
});

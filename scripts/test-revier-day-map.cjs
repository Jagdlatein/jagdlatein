// Exercise real Main, Canvas and Day lifetimes in StrictMode. The underlying
// fixture uses synthetic account and weather responses, GPS and map doubles.
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), { createRequire }=require('node:module');
const file=path.join(__dirname,'test-revier-map-territory-choice.cjs');
const source=fs.readFileSync(file,'utf8'), end=source.indexOf('\ntest(');
assert.ok(end>0);
const { fixture, own, settings, propsOf, puts, A, B, commit, weatherCalls, forecast }=new Function('require',source.slice(0,end)+
  '\nreturn { fixture, own, settings, propsOf, puts, A, B, commit, weatherCalls, forecast };')(createRequire(file));
const load=require('./helpers/project-module.cjs').createLoader();
const {createRevierPlan}=load('lib/revier-planning.js');
const now=Date.parse('2026-12-23T11:05:00Z');
const point=[8.506,47.006];
const camera={id:'camera',name:'Kamera Süd',type:'wildkamera',position:point,note:'Eigener Kamerakommentar'};
const observation=(id,species,count,observedAt)=>({id,species,count,observedAt,position:point,note:'Vertrauliche Tiernotiz'});
const area=extra=>own({
  facilities:[...own().facilities,camera],
  observations:[
    observation('camera','Reh',2,'2026-12-22T23:15:00.000Z'),
    observation('s2','reh',3,'2026-05-01T11:45:00.000Z'),
    observation('s3','Hase',4,'2025-12-12T12:00:00.000Z')
  ],
  plans:[
    {...createRevierPlan('original'),title:'Jahrespflege',startsAt:'2026-12-23T11:00',endsAt:'2026-12-23T14:00',meeting:'Treffpunkt A',contact:'Nicht für Dritte'},
    {...createRevierPlan('original'),title:'Alter Termin',startsAt:'2026-12-21T07:00'},
    {...createRevierPlan('original'),title:'Neuer Termin',startsAt:'2026-12-31T15:00'}
  ],
  ...extra
});
const data=extra=>settings({territories:[area(extra),own({
  id:'other',name:'Zweites Gebiet',facilities:[{...camera,name:'Kamera Ost'}],
  observations:[observation('camera','Gämse',9,'2026-12-23T10:00:00.000Z')]
})]});
const active=h=>h.canvases.at(-1).territory;
const day=h=>h.container.querySelector('[data-revier-today]');
const tool=(h,id)=>h.container.querySelector('[data-field-tool="'+id+'"]');
const form=h=>tool(h,'checks').querySelector('form');
const trigger=(h,id)=>tool(h,id).querySelector(':scope > button');
const open=h=>h.click('Tagesüberblick öffnen');
const close=h=>h.click('Tagesüberblick schliessen');
const show=(h,id)=>h.act(()=>trigger(h,id).click());
const button=(root,text)=>[...root.querySelectorAll('button')].find(item=>item.textContent.trim()===text);
const choose=(h,name)=>h.act(()=>{
  const item=[...tool(h,'checks').querySelectorAll('button')].find(el=>el.querySelector('strong')?.textContent===name);
  assert.ok(item,name);item.click();
});
const field=(h,name)=>form(h).elements.namedItem(name);
const change=(h,name,value)=>h.act(()=>{
  const node=field(h,name); assert.ok(node,name);
  node.value=value; node.dispatchEvent(new h.dom.window.Event('change',{bubbles:true}));
});
async function ready(t,extra,options={}) {
  const h=await fixture(t,{main:true,value:data(extra),...options});
  h.setNow(now);
  await h.act(()=>{h.dom.window.dispatchEvent(new h.dom.window.Event('pageshow'))});
  return h;
}
async function edit(h,name=camera.name) {
  await open(h);
  await show(h,'checks');
  await choose(h,name);
  assert.ok(form(h));
}
async function save(h){
  assert.equal(puts(h).length,0);
  await h.click('Im Konto speichern');
  assert.equal(puts(h).length,1);
  const call=puts(h)[0],sent=JSON.parse(call.options.body);
  assert.equal(call.options.headers['X-Jagdlatein-Revier-Account'],A);
  assert.equal(call.options.headers['X-Jagdlatein-Revier-Revision'],'3');
  assert.deepEqual(h.core.normalizeRevierSettings(sent),sent);
  await h.respond(call,{settings:sent,accountKey:A,revision:4,deliveryReady:false,delivery:{message:'Synthetic receipt'}});
  return sent;
}

test('One compact day panel, single inline section, no additional network, navigation or device position',async t=>{
  const h=await ready(t), calls=h.calls.length;
  assert.match(day(h).textContent,/Heute.*Jetzt/);
  assert.equal(h.container.querySelectorAll('[data-field-tool]').length,0);
  await open(h);
  assert.equal(h.container.querySelectorAll('[data-field-tool]').length,6);
  assert.match(trigger(h,'stats').textContent,/1 heute.*3 insgesamt/);
  assert.match(trigger(h,'sky').textContent,/↑ \d\d:\d\d.*↓ \d\d:\d\d.*Mond \d+ %/);
  assert.match(trigger(h,'plans').textContent,/Jetzt.*Jahrespflege/);
  for(const id of ['sky','checks','stats','plans','offline']){
    await show(h,id);
    assert.equal(h.container.querySelectorAll('[data-field-tool] > button[aria-expanded=true]').length,1);
    assert.equal(trigger(h,id).getAttribute('aria-expanded'),'true');
  }
  await close(h);
  assert.ok(day(h));
  assert.equal(tool(h,'stats'),null);
  assert.equal(h.calls.length,calls);
  assert.equal(h.navigations.length,0);
  assert.equal(h.gps.length,0);
});

test('No boundary means no invented sunrise or lunar times',async t=>{
  const h=await ready(t,{boundary:null});
  await open(h);
  assert.match(trigger(h,'sky').textContent,/Reviergrenze erforderlich/);
  await show(h,'sky');
  assert.match(tool(h,'sky').textContent,/Grenze/);
  assert.doesNotMatch(tool(h,'sky').textContent,/\d\d:\d\d/);
});

const checkRows=h=>[...tool(h,'checks').querySelectorAll('button[data-due]')];
const checkRow=(h,name)=>checkRows(h).find(row=>row.querySelector('strong').textContent===name);
const receipt=h=>tool(h,'checks').querySelector('[data-inspection-result]');

test('Checks show the recorded day separately from the next visit, including open and repair states',async t=>{
  const add=(name,values)=>({...camera,id:name.replace('ü','ue'),name,inspection:{
    checked:'2026-12-04',due:'',status:'checked',battery:null,note:'Nur im Formular',...values
  }});
  const h=await ready(t,{facilities:[
    add('Nord',{due:'2026-12-22'}),add('Ost',{status:'open',due:'2026-12-23'}),
    add('Süd',{status:'repair',checked:'2026-12-22',due:'2027-01-01'}),
    add('West',{checked:'',status:'open',battery:0}),add('Alt',{checked:'2027-01-01'}),
    add('Neu',{checked:'',status:'repair'}),camera
  ]});
  const before=structuredClone(active(h)),calls=h.calls.length;
  await open(h);
  await show(h,'checks');
  const row=name=>checkRow(h,name);
  assert.match(row('Nord').textContent,/Kontrolliert am 04.12.2026.*Fällig seit 22.12.2026/);
  assert.equal(row('Nord').querySelector('time[data-last-inspection]').dateTime,'2026-12-04');
  assert.equal(row('Nord').querySelector('time[data-next-inspection]').dateTime,'2026-12-22');
  assert.match(row('Ost').textContent,/Offen · Letzte Kontrolle 04.12.2026.*Heute fällig · 23.12.2026/);
  assert.match(row('Süd').textContent,/Reparatur nötig · Letzte Kontrolle 22.12.2026.*Termin 01.01.2027/);
  assert.match(row('West').textContent,/Offen.*0 % Batterie \(abgelesen\)/);
  assert.match(row('Alt').textContent,/Kontrolldatum prüfen/);
  assert.match(row('Neu').textContent,/Reparatur nötig/);
  assert.match(row(camera.name).textContent,/Kontrolle eintragen/);
  for(const name of ['West','Neu','Alt',camera.name]){
    assert.equal(row(name).querySelector('time'),null);
    assert.doesNotMatch(row(name).textContent,/Kontrolliert am|Letzte Kontrolle/);
  }
  assert.deepEqual(checkRows(h).map(el=>el.dataset.due),['true','true','true','true','true','false','false']);
  assert.doesNotMatch(tool(h,'checks').innerHTML,/Nur im Formular|Eigener Kamerakommentar/);
  assert.equal(receipt(h),null);
  assert.deepEqual(active(h),before);
  assert.equal(h.calls.length,calls);
  assert.equal(h.gps.length+h.navigations.length+puts(h).length,0);
});

test('Unapplied edits do not replace recorded dates or reveal private notes in the folded row',async t=>{
  const inspection={checked:'2026-12-05',due:'2026-12-21',status:'checked',battery:39,note:'Alttext'};
  const h=await ready(t,{facilities:[{...camera,inspection}]});
  await edit(h);
  await h.click('Heute kontrolliert');
  await fillInspection(h,{due:'2027-01-15',battery:'51',note:'Neuer Vermerk'});
  await choose(h,camera.name);
  const row=checkRow(h,camera.name);
  assert.match(row.textContent,/05.12.2026.*21.12.2026.*39 %.*Eingabe offen/);
  assert.doesNotMatch(row.outerHTML,/23.12.2026|15.01.2027|51 %|Alttext|Neuer Vermerk/);
  assert.equal(receipt(h),null);
  await choose(h,camera.name);
  await h.click('Kontrolle übernehmen');
  assert.match(row.textContent,/23.12.2026.*15.01.2027.*51 %/);
  assert.doesNotMatch(row.outerHTML,/Eingabe offen|Alttext|Neuer Vermerk/);
  assert.equal(puts(h).length,0);
});

test('Applying a check follows the exact reordered row, even with duplicate names, inside the small day panel only',async t=>{
  const inspection={checked:'2026-12-04',due:'2026-12-22',status:'checked',battery:null,note:''};
  const others=Array.from({length:12},(_,i)=>({...camera,id:'camera-'+i,inspection}));
  const h=await ready(t,{facilities:[...others,{...camera,inspection:{...inspection,due:'2026-12-21'}}]});
  const doc=h.dom.window.document, calls=h.calls.length;
  await edit(h);
  const panel=doc.querySelector('[data-revier-day]'),row=checkRows(h)[0];
  assert.equal(row.dataset.due,'true');
  assert.equal(field(h,'due').value,'2026-12-21');
  const rect=(top,height)=>({top,bottom:top+height,height});
  panel.getBoundingClientRect=()=>rect(0,360);
  panel.querySelector('[data-revier-editor-title]').getBoundingClientRect=()=>rect(0,65);
  panel.scrollTop=300;
  const top=()=>65+checkRows(h).indexOf(row)*78-panel.scrollTop;
  row.getBoundingClientRect=()=>rect(top(),76);
  row.parentElement.getBoundingClientRect=()=>rect(top(),140);
  await h.click('Heute kontrolliert');
  const submit=button(form(h),'Kontrolle übernehmen');
  await h.act(()=>{ submit.focus();submit.click(); });
  assert.ok(!form(h) && !submit.isConnected);
  assert.ok(checkRows(h).at(-1)===row && doc.activeElement===row);
  assert.equal(row.dataset.due,'false');
  assert.ok(row.parentElement.contains(receipt(h)));
  assert.equal(receipt(h).getAttribute('role'),'status');
  assert.match(receipt(h).textContent,/Im Entwurf übernommen.*Speichern/);
  assert.ok(top()>65 && top()+140<360);
  assert.equal(active(h).facilities.at(-1).inspection.checked,'2026-12-23');
  assert.deepEqual(active(h).facilities.slice(0,-1),others);
  const position=panel.scrollTop;
  await h.act(()=>row.click());
  assert.equal(receipt(h),null);
  await h.click('Kontrollvermerk löschen');
  const remove=button(form(h),'Vermerk entfernen');
  await h.act(()=>{ remove.focus(); remove.click(); });
  assert.ok(doc.activeElement===row && row.parentElement.contains(receipt(h)));
  assert.equal(panel.scrollTop,position,'An already visible check stays in place');
  assert.equal(row.querySelector('time'),null);
  assert.equal(active(h).facilities.at(-1).inspection,undefined);
  assert.equal(h.calls.length,calls);
  assert.equal(h.gps.length+h.navigations.length+puts(h).length,0);
});

test('A checked camera stores a manual zero reading and private note only on explicit save and reopens with exact values',async t=>{
  const h=await ready(t), before=structuredClone(active(h)), calls=h.calls.length;
  await edit(h);
  await h.click('Heute kontrolliert');
  assert.equal(field(h,'checked').value,'2026-12-23');
  assert.equal(field(h,'status').value,'checked');
  await change(h,'due','2027-01-02');
  await change(h,'battery','0');
  await change(h,'note','Batterie tauschen am Quellweg');
  await h.click('Kontrolle übernehmen');
  const check={checked:'2026-12-23',due:'2027-01-02',status:'checked',note:'Batterie tauschen am Quellweg',battery:0};
  assert.deepEqual(active(h),{...before,facilities:[before.facilities[0],{...camera,inspection:check}]});
  assert.equal(h.calls.length,calls);
  assert.equal(h.navigations.length,0);
  assert.doesNotMatch(h.router.asPath,/Quellweg|inspection|battery/);
  assert.doesNotMatch(JSON.stringify(h.google.markers),/Batterie|Quellweg|inspection|Kamera Süd/);
  assert.match(tool(h,'checks').textContent,/0 % Batterie/);
  await close(h);
  assert.match(day(h).textContent,/1 offen/);
  const sent=await save(h);
  assert.deepEqual(sent.territories[0].facilities[1].inspection,check);
  assert.equal(sent.territories[1].facilities[0].inspection,undefined);
  assert.doesNotMatch(h.core.exportRevierKml(sent.territories[0]),/Quellweg|inspection/);
  await edit(h);
  assert.equal(field(h,'note').value,check.note);
  assert.equal(field(h,'battery').value,'0');
  assert.equal(field(h,'due').value,check.due);
});

test('Stand inspection does not allow battery input. Invalid due date is refused, a valid repair is saved separately',async t=>{
  const h=await ready(t);
  await edit(h,'Private seat');
  assert.equal(field(h,'battery'),null);
  await change(h,'checked','2026-12-22');
  await change(h,'due','2026-12-21');
  await change(h,'status','repair');
  await change(h,'note','Leiter');
  await h.click('Kontrolle übernehmen');
  assert.ok(form(h).querySelector('[role=alert]'));
  assert.equal(active(h).facilities[0].inspection,undefined);
  await change(h,'due','2027-01-02');
  await h.click('Kontrolle übernehmen');
  await close(h);
  const sent=await save(h);
  assert.deepEqual(sent.territories[0].facilities[0].inspection,{checked:'2026-12-22',due:'2027-01-02',status:'repair',note:'Leiter',battery:null});
  assert.deepEqual(sent.territories[0].facilities[1],camera);
});

const inspectionValues=h=>Object.fromEntries(new h.dom.window.FormData(form(h)));
async function fillInspection(h,values) {
  for(const [name,value] of Object.entries(values)) {
    await h.act(()=>{
      const node=field(h,name);
      assert.ok(node,name);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),'value').set.call(node,value);
      for(const type of ['input','change']) node.dispatchEvent(new h.dom.window.Event(type,{bubbles:true}));
    });
  }
}

test('Inspection: folding the camera or briefly checking plans and sightings keeps the full unsaved check until Today closes',async t=>{
  const h=await ready(t), before=structuredClone(active(h)), calls=h.calls.length;
  await edit(h);
  await fillInspection(h,{battery:'0',note:'Batterie am Waldrand tauschen',due:'2027-01-14'});
  await h.click('Heute kontrolliert');
  const expected={status:'checked',checked:'2026-12-23',battery:'0',note:'Batterie am Waldrand tauschen',due:'2027-01-14'};
  assert.deepEqual(inspectionValues(h),expected);
  await choose(h,camera.name);
  assert.equal(form(h),null);
  await choose(h,camera.name);
  assert.deepEqual(inspectionValues(h),expected);
  for(const id of ['plans','stats']){
    await show(h,id);
    assert.equal(form(h),null);
    await show(h,'checks');
    assert.equal(tool(h,'checks').querySelectorAll('form').length,1);
    assert.deepEqual(inspectionValues(h),expected);
  }
  await close(h);
  await edit(h);
  assert.deepEqual(inspectionValues(h),{status:'open',checked:'',battery:'',note:'',due:''});
  assert.deepEqual(active(h),before);
  assert.equal(h.calls.length,calls);
  assert.equal(puts(h).length,0);
  assert.equal(h.navigations.length,0);
  assert.doesNotMatch(JSON.stringify([h.google.markers,h.router.asPath,h.calls]),/Waldrand/);
});

test('Inspection: applying a stand check keeps an independent camera draft and commits only the chosen stand',async t=>{
  const h=await ready(t);
  await edit(h);
  const draft={status:'repair',checked:'2026-12-10',due:'2027-02-05',battery:'27',note:'Dichtung prüfen'};
  await fillInspection(h,draft);
  await choose(h,'Private seat');
  assert.deepEqual(inspectionValues(h),{status:'open',checked:'',due:'',note:''});
  const seat={status:'checked',checked:'2026-12-22',due:'2027-01-02',note:'  Leiter geprüft  '};
  await fillInspection(h,seat);
  await choose(h,camera.name);
  assert.deepEqual(inspectionValues(h),draft);
  await choose(h,'Private seat');
  assert.deepEqual(inspectionValues(h),seat);
  await h.click('Kontrolle übernehmen');
  const stored={...seat,note:seat.note.trim()};
  assert.deepEqual(active(h).facilities[0].inspection,{...stored,battery:null});
  assert.deepEqual(active(h).facilities[1],camera);
  await choose(h,'Private seat');
  assert.deepEqual(inspectionValues(h),stored);
  await choose(h,camera.name);
  assert.deepEqual(inspectionValues(h),draft);
  assert.equal(puts(h).length,0);
  await close(h);
  const sent=await save(h);
  assert.deepEqual(sent.territories[0].facilities[1],camera);
  assert.doesNotMatch(JSON.stringify(sent),/Dichtung/);
});

test('Inspection: deliberately cleared fields stay blank and Heute kontrolliert clears an overdue date across folding',async t=>{
  const inspection={status:'checked',checked:'2026-12-10',due:'2026-12-22',battery:61,note:'Erste Kontrolle'};
  const h=await ready(t,{facilities:[{...camera,inspection}]});
  await edit(h);
  await fillInspection(h,{checked:'',battery:'',note:'',status:'repair'});
  await choose(h,camera.name);
  await choose(h,camera.name);
  assert.deepEqual(inspectionValues(h),{checked:'',battery:'',note:'',status:'repair',due:inspection.due});
  await h.click('Heute kontrolliert');
  await show(h,'checks');
  await show(h,'checks');
  assert.deepEqual(inspectionValues(h),{status:'checked',checked:'2026-12-23',battery:'',note:'',due:''});
  assert.deepEqual(active(h).facilities[0].inspection,inspection);
  await h.click('Kontrolle übernehmen');
  assert.deepEqual(active(h).facilities[0].inspection,{status:'checked',checked:'2026-12-23',battery:null,note:'',due:''});
  assert.equal(puts(h).length,0);
});

test('Inspection: an invalid camera date survives switching for correction without errors or values leaking to the stand',async t=>{
  const h=await ready(t), before=structuredClone(active(h));
  await edit(h);
  await h.click('Heute kontrolliert');
  await fillInspection(h,{due:'2026-12-01',battery:'0',note:'Kabel prüfen'});
  const invalid=inspectionValues(h);
  await h.click('Kontrolle übernehmen');
  assert.ok(form(h).querySelector('[role=alert]'));
  await choose(h,'Private seat');
  assert.equal(form(h).querySelector('[role=alert]'),null);
  assert.equal(field(h,'note').value,'');
  await choose(h,camera.name);
  assert.deepEqual(inspectionValues(h),invalid);
  await h.click('Kontrolle übernehmen');
  assert.ok(form(h).querySelector('[role=alert]'));
  assert.deepEqual(active(h),before);
  await fillInspection(h,{due:'2027-01-01'});
  await h.click('Kontrolle übernehmen');
  assert.deepEqual(active(h).facilities[1].inspection,{...invalid,battery:0,due:'2027-01-01'});
  assert.equal(puts(h).length,0);
});

test('Inspection: removal requires fresh confirmation, drops only its own draft and leaves other edits untouched',async t=>{
  const inspection={status:'repair',checked:'2026-12-10',due:'2026-12-22',battery:null,note:'Ersatzteile'};
  const seat=own().facilities[0];
  const h=await ready(t,{facilities:[{...seat,inspection},{...camera,inspection:{...inspection,battery:32}}]});
  await edit(h);
  await fillInspection(h,{note:'Linse reinigen',battery:'9'});
  const draft=inspectionValues(h);
  await h.click('Kontrollvermerk löschen');
  assert.ok(button(form(h),'Vermerk entfernen'));
  await choose(h,seat.name);
  assert.ok(!button(form(h),'Vermerk entfernen'));
  await fillInspection(h,{note:'Leiter wechseln'});
  await h.click('Kontrollvermerk löschen');
  await show(h,'plans');
  await show(h,'checks');
  assert.ok(form(h),'The last inspected stand reopens when returning from the plan');
  assert.equal(field(h,'note').value,'Leiter wechseln');
  assert.ok(!button(form(h),'Vermerk entfernen'));
  await h.click('Kontrollvermerk löschen');
  await h.click('Vermerk entfernen');
  assert.deepEqual(active(h).facilities[0],seat);
  await choose(h,seat.name);
  assert.deepEqual(inspectionValues(h),{status:'open',checked:'',note:'',due:''});
  await choose(h,camera.name);
  assert.ok(!button(form(h),'Vermerk entfernen'));
  assert.deepEqual(inspectionValues(h),draft);
  assert.deepEqual(active(h).facilities[1].inspection,{...inspection,battery:32});
  assert.equal(puts(h).length,0);
});

test('Statistics count sightings separately from animals, by local year and season within one territory',async t=>{
  const h=await ready(t);
  await open(h);
  await show(h,'stats');
  const stats=tool(h,'stats');
  assert.match(stats.textContent,/Heute · Reh × 2/);
  assert.match(stats.textContent,/2× · 5 Tiere/);
  assert.doesNotMatch(stats.textContent,/Gämse|Vertrauliche Tiernotiz/);
  const select=(name,value)=>h.act(()=>{
    const control=stats.querySelector('select[aria-label="'+name+'"]');
    control.value=value;
    control.dispatchEvent(new h.dom.window.Event('change',{bubbles:true}));
  });
  await select('Kalenderjahr','2026');
  assert.doesNotMatch(stats.textContent,/Hase/);
  await select('Jahreszeit','Winter');
  assert.match(stats.textContent,/1 Eintrag.*1× · 2 Tiere/);
  assert.match(stats.textContent,/Januar, Februar und Dezember/);
  await select('Jahreszeit','Frühling');
  assert.match(stats.textContent,/1 Eintrag.*1× · 3 Tiere/);
  await select('Jahreszeit','Sommer');
  assert.match(stats.textContent,/Keine Sichtungen/);
  assert.equal(puts(h).length,0);
  assert.equal(h.navigations.length,0);
});

const statsFilter = (h, name) => tool(h, 'stats').querySelector('select[aria-label="' + name + '"]');
const resetStats = h => button(tool(h, 'stats'), 'Filter zurücksetzen');
const selectStats = (h, name, value) => h.act(() => {
  const control = statsFilter(h, name);
  control.value = value;
  assert.equal(control.value, value);
  control.dispatchEvent(new h.dom.window.Event('change', { bubbles: true }));
});
function expectStats(h, year, season) {
  assert.equal(statsFilter(h, 'Kalenderjahr').value, year);
  assert.equal(statsFilter(h, 'Jahreszeit').value, season);
  const title = trigger(h, 'stats').textContent;
  if (year || season) {
    assert.ok(title.includes([season, year].filter(Boolean).join(' ')), title);
    assert.ok(resetStats(h));
    assert.doesNotMatch(tool(h, 'stats').textContent, /Heute · Reh/);
  } else {
    assert.match(title, /1 heute.*3 insgesamt/);
    assert.equal(resetStats(h), undefined);
    assert.match(tool(h, 'stats').textContent, /Heute · Reh × 2/);
  }
}

test('Statistics filters survive folding, planning and a private camera check in the same day panel', async t => {
  const h = await ready(t), calls = h.calls.length, before = structuredClone(active(h));
  await open(h);
  await show(h, 'stats');
  await selectStats(h, 'Kalenderjahr', '2026');
  await selectStats(h, 'Jahreszeit', 'Frühling');
  for (const section of ['stats', 'plans', 'checks']) {
    await show(h, section);
    assert.equal(trigger(h, 'stats').getAttribute('aria-expanded'), 'false');
    assert.match(trigger(h, 'stats').textContent, /Frühling 2026/);
    if (section === 'checks') {
      await choose(h, camera.name);
      await fillInspection(h, { note: 'Nur im offenen Kontrollentwurf', battery: '27' });
    }
    await show(h, 'stats');
    expectStats(h, '2026', 'Frühling');
    assert.match(tool(h, 'stats').textContent, /1 Eintrag.*1× · 3 Tiere/);
    assert.doesNotMatch(tool(h, 'stats').textContent, /Heute · Reh|Hase|Kontrollentwurf/);
  }
  await show(h, 'checks');
  assert.equal(field(h, 'note').value, 'Nur im offenen Kontrollentwurf');
  assert.equal(field(h, 'battery').value, '27');
  assert.deepEqual(active(h), before);
  await h.click('Kontrolle übernehmen');
  await show(h, 'stats');
  expectStats(h, '2026', 'Frühling');
  assert.deepEqual(active(h).observations, before.observations);
  assert.equal(h.calls.length, calls);
  assert.equal(puts(h).length + h.navigations.length + h.gps.length, 0);
});

test('Statistics filters keep an empty period empty, hide unrelated sightings and reset both controls', async t => {
  const h = await ready(t), calls = h.calls.length, before = structuredClone(active(h));
  await open(h);
  await show(h, 'stats');
  expectStats(h, '', '');
  await selectStats(h, 'Jahreszeit', 'Sommer');
  expectStats(h, '', 'Sommer');
  await selectStats(h, 'Kalenderjahr', '2025');
  await show(h, 'plans');
  await show(h, 'stats');
  expectStats(h, '2025', 'Sommer');
  assert.match(tool(h, 'stats').querySelector('[role="status"]').textContent, /Keine Sichtungen/);
  assert.doesNotMatch(tool(h, 'stats').textContent, /Hase/);
  await selectStats(h, 'Jahreszeit', '');
  expectStats(h, '2025', '');
  assert.match(tool(h, 'stats').textContent, /Hase.*1× · 4 Tiere/);
  await selectStats(h, 'Jahreszeit', 'Winter');
  await h.act(() => resetStats(h).click());
  expectStats(h, '', '');
  assert.ok(h.dom.window.document.activeElement === statsFilter(h, 'Kalenderjahr'));
  const today = [...tool(h, 'stats').querySelectorAll('p')].find(p => p.textContent.includes('Heute · Reh'));
  assert.ok(today);
  for (const name of ['Kalenderjahr', 'Jahreszeit']) {
    assert.ok(statsFilter(h, name).compareDocumentPosition(today) & h.dom.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'The returning daily summary must stay below the filter controls');
  }
  assert.match(tool(h, 'stats').textContent, /3 Einträge.*2× · 5 Tiere/);
  assert.deepEqual(active(h), before);
  assert.equal(h.calls.length, calls);
  assert.equal(puts(h).length + h.navigations.length + h.gps.length, 0);
});

test('Statistics filters reject old callbacks after a section change and a fresh Today starts unfiltered', async t => {
  const h = await ready(t), calls = h.calls.length;
  await open(h);
  await show(h, 'stats');
  await selectStats(h, 'Kalenderjahr', '2026');
  await selectStats(h, 'Jahreszeit', 'Frühling');
  const year = propsOf(statsFilter(h, 'Kalenderjahr')).onChange;
  const season = propsOf(statsFilter(h, 'Jahreszeit')).onChange;
  const reset = propsOf(resetStats(h)).onClick;
  const staleFilters = () => {
    year({ target: { value: '2025' }, currentTarget: { value: '2025' } });
    season({ target: { value: 'Winter' }, currentTarget: { value: 'Winter' } });
  };
  await show(h, 'plans');
  await h.act(staleFilters);
  await show(h, 'stats');
  expectStats(h, '2026', 'Frühling');
  await h.act(() => reset());
  expectStats(h, '2026', 'Frühling');
  const lastYear = propsOf(statsFilter(h, 'Kalenderjahr')).onChange;
  await close(h);
  await open(h);
  await show(h, 'stats');
  expectStats(h, '', '');
  await h.act(() => lastYear({ target: { value: '2025' }, currentTarget: { value: '2025' } }));
  expectStats(h, '', '');
  assert.equal(h.calls.length, calls);
  assert.equal(puts(h).length + h.navigations.length, 0);
});

test('Statistics filters stay local to the territory and account even when the available years match', async t => {
  const h = await ready(t, {}, { main: false, initial: {
    territory: area(), showAllAvailableBoundaries: false, onDayView: assert.fail,
  } });
  await open(h);
  await show(h, 'stats');
  for (const next of [{ territory: area({ id: 'other', name: 'Zweites Gebiet' }) }, { accountKey: B }]) {
    await selectStats(h, 'Kalenderjahr', '2025');
    await selectStats(h, 'Jahreszeit', 'Winter');
    expectStats(h, '2025', 'Winter');
    await h.render(next);
    assert.equal(tool(h, 'stats'), null);
    await open(h);
    await show(h, 'stats');
    expectStats(h, '', '');
  }
  assert.equal(puts(h).length + h.navigations.length + h.gps.length, 0);
});

for (const [view,section,label] of [['planung','plans','Mein Plan'],['gruppe','plans','Zur Gruppe'],['einrichtungen','stats','Zum Reviertagebuch']]) {
  test('Day navigation to '+view+' commits as a single step, preserving the territory and search context',async t=>{
    const h=await ready(t);
    await open(h);
    await show(h,section);
    if(section==='plans'){
      assert.match(tool(h,section).textContent,/Läuft jetzt.*Treffpunkt A.*Neuer Termin/);
      assert.doesNotMatch(tool(h,section).textContent,/Alter Termin|Nicht für Dritte/);
    }
    const go=propsOf(button(tool(h,section),label)).onClick;
    await h.act(()=>{go();go()});
    assert.equal(h.navigations.length,1);
    const job=h.navigations[0];
    assert.deepEqual(job.href,{pathname:'/mein-revier',query:{revier:'original',q:'retain',filter:'context',ansicht:view}});
    assert.deepEqual(job.options,{shallow:true,scroll:false});
    await commit(h,job);
    assert.equal(tool(h,section),null);
    await h.act(()=>{go()});
    assert.equal(h.navigations.length,1);
    assert.equal(puts(h).length,0);
  });
}

test('Collapsed statistics do not leave a usable hidden navigation handler',async t=>{
  const h=await ready(t);
  await open(h);
  await show(h,'stats');
  const go=propsOf(button(tool(h,'stats'),'Zum Reviertagebuch')).onClick;
  await show(h,'checks');
  await h.act(()=>{go()});
  assert.equal(h.navigations.length,0);
  await show(h,'stats');
  await h.act(()=>{go()});
  assert.equal(h.navigations.length,0);
});

test('Switching territories while the panel is open clears its selection and keeps overlapping facility ids separate',async t=>{
  const h=await ready(t);
  await edit(h);
  const held=form(h), submit=propsOf(held).onSubmit;
  const keep=()=>submit({preventDefault(){},currentTarget:held});
  await change(h,'note','Vertrauliche Fremdnotiz');
  await h.route({revier:'other'},keep);
  await h.act(()=>{keep()});
  assert.equal(active(h).name,'Zweites Gebiet');
  assert.deepEqual(active(h).facilities,data().territories[1].facilities);
  assert.equal(tool(h,'checks'),null);
  await edit(h,'Kamera Ost');
  assert.equal(field(h,'note').value,'');
  assert.doesNotMatch(h.container.textContent,/Kamera Süd|Fremdnotiz|Jahrespflege/);
  await show(h,'stats');
  assert.match(tool(h,'stats').textContent,/Gämse/);
  assert.doesNotMatch(tool(h,'stats').textContent,/Reh|Hase/);
  assert.equal(puts(h).length,0);
});

test('A retired camera form cannot submit after selecting another stand or run a retained quick-date action',async t=>{
  const h=await ready(t);
  await edit(h);
  const old=form(h),submit=propsOf(old).onSubmit;
  const quick=propsOf(button(old,'Heute kontrolliert')).onClick;
  await change(h,'note','Nur an der Kamera');
  await choose(h,'Private seat');
  assert.equal(old.isConnected,false);
  await h.act(()=>{quick();submit({preventDefault(){},currentTarget:old})});
  assert.equal(field(h,'checked').value,'');
  assert.equal(field(h,'note').value,'');
  assert.equal(active(h).facilities[1].inspection,undefined);
  assert.equal(puts(h).length,0);
});

test('Inspection removal requires its own current confirmation and does not remove the facility',async t=>{
  const inspection={checked:'2026-12-10',due:'2026-12-23',status:'repair',battery:37,note:'Ersatzteile'};
  const h=await ready(t,{facilities:[{...camera,inspection}]});
  assert.match(day(h).textContent,/1 offen/);
  await edit(h);
  await h.click('Kontrollvermerk löschen');
  const remove=propsOf(button(form(h),'Vermerk entfernen')).onClick;
  await h.click('Behalten');
  await h.click('Kontrollvermerk löschen');
  await h.act(()=>remove());
  assert.deepEqual(active(h).facilities[0].inspection,inspection);
  await h.click('Vermerk entfernen');
  assert.deepEqual(active(h).facilities,[camera]);
  await close(h);
  const sent=await save(h);
  assert.deepEqual(sent.territories[0].facilities,[camera]);
});

test('An eligible marker opens the matching camera check directly, keeping GPS and map markers private',async t=>{
  const h=await ready(t,{facilities:[camera],observations:[]});
  const marker=h.google.markers.find(x=>x.role==='camera');
  assert.ok(marker);
  await h.act(()=>h.google.onMarker(marker.key));
  const action=button(h.container.querySelector('[data-revier-pin-card]'),'Batterie & Kontrolle');
  assert.ok(action);
  await h.act(()=>action.click());
  assert.equal(h.container.querySelector('[data-revier-pin-card]'),null);
  assert.equal(trigger(h,'checks').getAttribute('aria-expanded'),'true');
  assert.ok(field(h,'battery'));
  assert.equal(h.gps.length,0);
  assert.equal(h.navigations.length,0);
  assert.equal(puts(h).length,0);
});

test('The existing forecast is reused in the day panel and no extra point is submitted',async t=>{
  const h=await ready(t,{}, {automatic:true});
  const call=weatherCalls(h).at(-1);
  assert.ok(call);
  await h.respond(call,forecast(call,13));
  const before=weatherCalls(h).length;
  await open(h);
  const panel=h.container.querySelector('[aria-label="Tagesüberblick"]');
  assert.ok(panel);
  assert.match(panel.textContent,/13 °C.*18 km\/h/);
  await show(h,'checks');
  await show(h,'stats');
  await close(h);
  assert.equal(weatherCalls(h).length,before);
  assert.equal(h.gps.length,0);
});

for(const scope of ['raw-url','unmount'])test('An inspection cannot change its original draft after '+scope,async t=>{
  const h=await ready(t);
  await edit(h);
  const held=form(h), submit=propsOf(held).onSubmit, previous=h.canvases.at(-1);
  const record=previous.territory.facilities[1];
  const value={checked:'2026-12-20',due:'2027-01-10',status:'repair',battery:80,note:'Privat'};
  await change(h,'note',value.note);
  if(scope==='raw-url')h.path(h.router.asPath+'#elsewhere');
  else await h.unmount();
  await h.act(()=>{
    submit({preventDefault(){},currentTarget:held});
    assert.equal(previous.onInspectFacility(record,value),false);
  });
  assert.equal(active(h).facilities[1].inspection,undefined);
  assert.equal(puts(h).length,0);
  assert.equal(h.navigations.length,0);
});

test('A camera move preserves the check and rejects both an old editor and a copied record with the same id',async t=>{
  const inspection={checked:'2026-12-20',due:'2027-01-10',status:'repair',battery:80,note:'Privat'};
  const h=await ready(t,{facilities:[{...camera,inspection}]});
  const old=h.canvases.at(-1), record=old.territory.facilities[0], position=[8.502,47.002];
  await h.act(()=>{assert.equal(old.onMoveEntry('facility',record,position),true)});
  const current=h.canvases.at(-1);
  await h.act(()=>{
    assert.equal(old.onInspectFacility(record,null),false);
    assert.equal(current.onInspectFacility({...current.territory.facilities[0]},null),false);
  });
  const sent=await save(h);
  assert.deepEqual(sent.territories[0].facilities,[{...camera,position,inspection}]);
});

// Reuse the existing compound-key database double. The real track store and
// form still run, including their asynchronous read after a successful add.
async function trackBook(t){
  const h=await ready(t);
  const file=path.join(__dirname,'test-revier-local-tracks.cjs');
  const source=fs.readFileSync(file,'utf8'), end=source.indexOf('\ntest(');
  assert.ok(end>0);
  const {indexedDB,IDBKeyRange,state}=new Function('require',source.slice(0,end)+
    '\nreturn memoryDB({});')(createRequire(file));
  const original=Object.getOwnPropertyDescriptor(globalThis,'IDBKeyRange');
  Object.defineProperty(h.dom.window,'indexedDB',{value:indexedDB,configurable:true});
  Object.defineProperty(globalThis,'IDBKeyRange',{value:IDBKeyRange,configurable:true});
  t.after(()=>original?Object.defineProperty(globalThis,'IDBKeyRange',original):delete globalThis.IDBKeyRange);
  await open(h);
  await show(h,'tracks');
  assert.ok(state.reads>0);
  return {h,state};
}
const book=h=>h.container.querySelector('[data-track-book]');
const placement=h=>h.container.querySelector('[data-revier-placement-mode="track"]');
const found=h=>h.container.querySelector('[aria-label="Fundort der Fährte"]');
async function pickTrack(h){
  await h.click('Fundort auf Karte wählen');
  assert.equal(book(h),null);
  assert.equal(h.google.placing,true);
  assert.ok(placement(h));
  assert.equal(h.container.querySelector('[aria-label="Eintrag wählen"]'),null);
  return h.google.onPlace;
}

test('Pick a track on the map, save it locally, reopen its exact point without creating an account entry',async t=>{
  const {h,state}=await trackBook(t), calls=h.calls.length;
  const before=structuredClone(active(h)), point=[8.50342,47.00813];
  const place=await pickTrack(h);
  await h.act(()=>place([NaN,47]));
  assert.ok(placement(h));
  await h.act(()=>{place(point);place([8.5,47.0])});
  assert.equal(placement(h),null);
  assert.equal(h.google.placing,false);
  assert.equal(trigger(h,'tracks').getAttribute('aria-expanded'),'true');
  const form=book(h).querySelector('form');
  assert.ok(form);
  form.elements.label.value='Hirschspur am Bach';
  form.elements.note.value='Abdruck im Feinsand';
  assert.equal(form.elements.day.value,'2026-12-23');
  assert.equal(state.writes,0);
  await show(h,'sky');
  assert.ok(form.closest('[hidden]'));
  await show(h,'tracks');
  assert.equal(book(h).querySelector('form'),form);
  await h.click('Auf diesem Gerät speichern');
  assert.equal(state.writes,1);
  assert.equal(state.records.size,1);
  const [row]=state.records.values();
  assert.deepEqual(row,{account:A,territory:'original',id:row.id,position:point,day:'2026-12-23',
    label:'Hirschspur am Bach',note:'Abdruck im Feinsand',photo:null});
  assert.equal(book(h).querySelector('form'),null);
  assert.match(book(h).textContent,/Hirschspur am Bach.*Abdruck im Feinsand/);
  await h.click('Auf Karte');
  assert.equal(book(h),null);
  assert.ok(found(h));
  assert.ok(h.google.view.zoom>=16);
  assert.ok(h.google.view.center.every((value,i)=>Math.abs(value-point[i])<1e-7));
  assert.doesNotMatch(JSON.stringify(h.google.markers),/Hirschspur|Feinsand/);
  assert.deepEqual(active(h),before);
  assert.equal(h.calls.length,calls);
  await h.route({revier:'other'});
  assert.equal(found(h),null);
  await h.route({revier:'original'});
  assert.equal(found(h),null);
  assert.equal(h.navigations.length,0);
  assert.equal(h.gps.length,0);
  assert.equal(puts(h).length,0);
});

test('A territory change retires its track placement, form, marker and local remove actions',async t=>{
  const {h,state}=await trackBook(t);
  const pick=await pickTrack(h);
  await h.act(()=>pick([8.501,47.003]));
  const form=book(h).querySelector('form'),submit=propsOf(form).onSubmit;
  form.elements.label.value='Fund am Steg';
  await h.click('Auf diesem Gerät speichern');
  await h.click('Entfernen');
  const held=text=>propsOf(button(book(h),text)).onClick;
  const remove=held('Endgültig löschen'),showPoint=held('Auf Karte'),choosePoint=held('Fundort auf Karte wählen');
  const pending=await pickTrack(h);
  const stale=()=>{
    pending([8.503,47.004]);choosePoint();showPoint();remove();
    submit({currentTarget:form,preventDefault(){}});
  };
  await h.route({revier:'other'},stale);
  assert.equal(active(h).id,'other');
  assert.equal(placement(h),null);
  assert.equal(book(h),null);
  await open(h);
  await show(h,'tracks');
  const reads=state.reads;
  await h.act(stale);
  assert.equal(state.reads,reads);
  assert.equal(found(h),null);
  assert.doesNotMatch(book(h).textContent,/Fund am Steg/);
  const current=await pickTrack(h);
  await h.act(stale);
  assert.ok(placement(h));
  await h.act(()=>current([8.504,47.007]));
  const next=book(h).querySelector('form');
  assert.equal(next.elements.label.value,'');
  await h.act(stale);
  assert.equal(book(h).querySelector('form'),next);
  assert.equal(state.writes,1);
  await h.click('Abbrechen');
  assert.equal(book(h).querySelector('form'),null);
  const last=await pickTrack(h);
  await h.act(()=>last([8.505,47.006]));
  const unfinished=book(h).querySelector('form');
  unfinished.elements.label.value='Anderes Revier';
  const saveOther=propsOf(unfinished).onSubmit;
  const retry=()=>saveOther({currentTarget:unfinished,preventDefault(){}});
  await h.route({revier:'original'},retry);
  await open(h);
  await show(h,'tracks');
  await h.act(()=>{retry();stale()});
  assert.doesNotMatch(book(h).textContent,/Anderes Revier/);
  assert.match(book(h).textContent,/Fund am Steg/);
  assert.equal(state.writes,1);
  assert.equal(puts(h).length,0);
  assert.equal(h.navigations.length,0);
});

test('The bottom dock aligns with the measured credits and keeps GPS feedback separate from the old raised compass',async t=>{
  const h=await ready(t,{}, {granted:true});
  const root=h.dom.window.document.documentElement;
  const frame=h.container.querySelector('[data-revier-map]');
  assert.equal(frame.dataset.fieldDock,'true');
  assert.equal(root.style.getPropertyValue('--field-bottom'),'76px');
  assert.equal(h.gps.length,0);
  await h.click('Mein Standort anzeigen');
  assert.equal(h.gps.length,1);
  await h.act(()=>h.gps[0].success({coords:{latitude:47.005,longitude:8.505,accuracy:20},timestamp:Date.now()}));
  const status=frame.querySelector('[data-field-gps=true]');
  assert.match(status.textContent,/Standort .*±20 m/);
  assert.equal(status.classList.contains('locationRaised'),false);
  assert.ok(frame.querySelector('[aria-label^="Dein einmalig bestimmter Standort"]'));
  await open(h);
  assert.equal(frame.hasAttribute('data-field-dock'),false);
  assert.equal(frame.querySelector('[data-field-gps]'),null);
  await close(h);
  assert.equal(frame.dataset.fieldDock,'true');
  assert.match(frame.querySelector('[data-field-gps]').textContent,/±20 m/);
  assert.equal(h.gps.length,1);
  await h.unmount();
  assert.equal(root.style.getPropertyValue('--field-bottom'),'');
});

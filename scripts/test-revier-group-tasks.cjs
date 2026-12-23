// Real group component, React DOM, strict effects and isolated synthetic HTTP.
// No real account, database, permission change, storage or invitation.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const file = path.join(__dirname,'test-revier-team-origin-dec12.cjs');
const source = fs.readFileSync(file,'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, area, detail, G, T, propsOf, BASE } = new Function('require', source.slice(0,end) +
  '\nreturn { fixture,area,detail,G,T,propsOf,BASE };')(createRequire(file));
const load = createLoader();
const { createRevierPlan } = load('lib/revier-planning.js');
const { normalizeRevierTeamOperation } = load('lib/revier-team-core.js');
const { withGroupTerm, groupTaskLines, toggleGroupTask } = load('lib/revier-group-tasks.js');
const id = '55dd6666-dd66-44dd-bbbb-110011001100';
const buildPlan = (territoryId='forest', extra={}) => ({
  ...createRevierPlan(territoryId, id), title:'Pflege', startsAt:'2026-12-30T17:30',
  endsAt:'2026-12-30T18:45', tasks:'Anna – Werkzeug\nBen – Batterien',
  participants:'Ansprechperson', notes:'Zusatznotiz', documents:'Unterlage', meeting:'Treffpunkt 1', contact:'Büro', ...extra
});
const settings = territories => ({ version:1, channels:{ email:false,push:false }, territories, activeId:territories[0]?.id || null });
const group = (role='owner', plans=[buildPlan()]) => ({ ...detail(role), settings:settings([
  { ...area(), plans }, { ...area('grove'), facilities:[], observations:[] }
]) });
const personal = () => settings([{
  ...area('private-id'), name:'Privatwald', plans:[buildPlan('private-id',{title:'Privater Termin', tasks:'Private Aufgabe'})],
  facilities:[{...area().facilities[0], inspection:{checked:'2026-12-20',due:'2027-01-10',status:'repair',note:'Privatkontrolle',battery:null}}]
}]);
async function ready(t, team=group(), personalSettings=personal()) {
  const h=await fixture(t, { main:false, listOnly:true });
  await h.render({ personalSettings });
  await h.change('Gruppe',T);
  await h.respond(h.active('/api/revier/teams?team='+T),{accountKey:G, team});
  const box=()=>h.host.querySelector('[data-group-tasks]');
  const button=text=>[...box().querySelectorAll('button')].find(el=>el.textContent.trim()===text);
  const click=text=>h.act(()=>{assert.ok(button(text),text);button(text).click()});
  const check=()=>[...box().querySelectorAll('input[type=checkbox]')];
  const template=()=>box().querySelector('select');
  const copy=()=>h.act(()=>propsOf(template()).onChange({target:{value:'0'}}));
  const payload=()=>{
    const job=h.writes().at(-1);
    assert.equal(job.options.headers['X-Jagdlatein-Team-Account'],G);
    const body=JSON.parse(job.options.body);
    assert.deepEqual(normalizeRevierTeamOperation(body),body);
    assert.equal(body.action,'save_settings');
    assert.equal(body.teamId,T);
    return body;
  };
  const confirm=async()=>{
    const body=payload();
    await h.respond(h.writes().at(-1),{accountKey:G,team:{...team,revision:body.revision+1,settings:body.settings}});
  };
  return Object.assign(h,{box,taskButton:button,taskClick:click,check,template,copy,payload,confirm});
}

test('Repeated task text, CRLF and hidden rows keep their exact order, calendar identity and all other fields',()=>{
  const plan=buildPlan('forest',{tasks:'Prüfen\r\n\r\nPrüfen\r\n[x] Fegen'});
  const toggled=toggleGroupTask(plan,2);
  assert.deepEqual(toggled,{...plan,tasks:'Prüfen\r\n\r\n[x] Prüfen\r\n[x] Fegen'});
  assert.deepEqual(toggleGroupTask(toggled,2),plan);
  assert.deepEqual(groupTaskLines(toggled.tasks).map(t=>[t.index,t.done]),[[0,false],[2,true],[3,true]]);
  assert.throws(()=>toggleGroupTask(plan,1));
  assert.throws(()=>toggleGroupTask(plan,10));
});

test('Invalid references, wrong role, cross-revier plans and an eleventh plan are rejected before write',()=>{
  const team=group(), [here,there]=team.settings.territories;
  assert.throws(()=>withGroupTerm(team,here,{...here.plans[0]},null));
  assert.throws(()=>withGroupTerm(team,there,null,here.plans[0]));
  assert.throws(()=>withGroupTerm(team,here,null,here.plans[0]));
  assert.throws(()=>withGroupTerm({...team,role:'viewer'},here,here.plans[0],null));
  const full=group('owner',Array.from({length:10},()=>createRevierPlan('forest')));
  assert.throws(()=>withGroupTerm(full,full.settings.territories[0],null,buildPlan()),/zehn/);
});

test('One explicit editor click saves just the selected task and revision. Pending and retired clicks cannot repeat it',async t=>{
  const team=group('editor'), h=await ready(t,team);
  assert.equal(h.writes().length,0);
  assert.match(h.box().textContent,/2 offen/);
  const old=propsOf(h.check()[1]).onChange;
  await h.act(()=>{old();old()});
  assert.equal(h.writes().length,1);
  const body=h.payload();
  assert.equal(body.revision,1);
  assert.deepEqual(body.settings,group('editor',[buildPlan('forest',{tasks:'Anna – Werkzeug\n[x] Ben – Batterien'})]).settings);
  assert.equal(h.check()[1].checked,false);
  await h.confirm();
  assert.equal(h.check()[1].checked,true);
  assert.match(h.box().textContent,/1 offen/);
  await h.act(()=>old());
  assert.equal(h.writes().length,1);
  await h.act(()=>h.check()[1].click());
  assert.equal(h.payload().revision,2);
  assert.deepEqual(h.payload().settings,team.settings);
});

test('Readers see the group plan but cannot check, edit, add, copy or delete',async t=>{
  const h=await ready(t,group('viewer'));
  assert.match(h.box().textContent,/Batterien/);
  assert.equal(h.box().querySelectorAll('button,select').length,0);
  assert.equal(h.check()[0].disabled,true);
  await h.act(()=>propsOf(h.check()[0]).onChange());
  assert.equal(h.writes().length,0);
});

test('A template is a private preview until confirmation and copies only title and time with a new id',async t=>{
  const h=await ready(t);
  await h.copy();
  assert.equal(h.writes().length,0);
  assert.equal(h.control('Titel').value,'Privater Termin');
  assert.equal(h.control('Aufgaben').value,'');
  assert.equal(h.control('Treffpunkt').value,'');
  await h.change('Aufgaben','Aufräumen');
  await h.taskClick('Für Gruppe speichern');
  const body=h.payload();
  const plans=body.settings.territories[0].plans;
  assert.equal(plans.length,2);
  assert.deepEqual(plans[0],buildPlan());
  assert.notEqual(plans[1].id,id);
  assert.deepEqual(plans[1],{...createRevierPlan('forest',plans[1].id),title:'Privater Termin',tasks:'Aufräumen',startsAt:'2026-12-30T17:30',endsAt:'2026-12-30T18:45'});
  assert.doesNotMatch(JSON.stringify(body),/private-id|Privatwald|Private Aufgabe|Privatkontrolle/);
  await h.confirm();
  assert.match(h.box().textContent,/Aufräumen/);
});

test('An undated task can be created, server failure retains the form, retry requires user action',async t=>{
  const h=await ready(t);
  await h.taskClick('+ Termin oder Aufgabe');
  await h.change('Titel','Arbeitstag');
  await h.taskClick('Für Gruppe speichern');
  assert.equal(h.writes().length,0);
  await h.change('Aufgaben','Neue Aufgabe');
  await h.taskClick('Für Gruppe speichern');
  assert.equal(h.writes().length,1);
  await h.respond(h.writes()[0],{message:'Noch nicht gespeichert'},503);
  assert.equal(h.control('Aufgaben').value,'Neue Aufgabe');
  await h.taskClick('Für Gruppe speichern');
  assert.equal(h.writes().length,2);
  assert.deepEqual(JSON.parse(h.writes()[0].options.body),h.payload());
  await h.confirm();
  assert.match(h.box().textContent,/Neue Aufgabe/);
});

test('A changed plan keeps all extra fields and rejects the DST gap before submission',async t=>{
  const h=await ready(t);
  await h.taskClick('Termin bearbeiten');
  await h.change('Beginn','2026-03-29T02:25');
  await h.taskClick('Für Gruppe speichern');
  assert.equal(h.writes().length,0);
  assert.match(h.box().textContent,/Zeitumstellung/);
  await h.change('Beginn','2026-12-30T17:30');
  await h.change('Treffpunkt','Hütte');
  await h.taskClick('Für Gruppe speichern');
  assert.deepEqual(h.payload().settings,group('owner',[buildPlan('forest',{meeting:'Hütte'})]).settings);
});

test('Group removal requires a separate active confirmation. A cancelled confirmation cannot remove a new form',async t=>{
  const h=await ready(t);
  await h.taskClick('Termin bearbeiten');
  await h.taskClick('Entfernen');
  const old=propsOf(h.taskButton('Für alle löschen')).onClick;
  await h.taskClick('Behalten');
  await h.act(()=>old());
  assert.equal(h.writes().length,0);
  await h.taskClick('Entfernen');
  await h.taskClick('Für alle löschen');
  assert.deepEqual(h.payload().settings.territories,[area(),{...area('grove'),facilities:[],observations:[]}]);
});

test('Share a stripped group shell, including no original id, coordinates, notes or plans',async t=>{
  const h=await ready(t,{...detail(),settings:settings([])});
  await h.change('Privates Revier zum Teilen','private-id');
  assert.equal(h.writes().length,0);
  await h.click('Nur Name und Region teilen');
  const { settings:shared }=h.payload();
  assert.notEqual(shared.activeId,'private-id');
  assert.deepEqual(shared,settings([{id:shared.activeId,name:'Privatwald',country:'CH',region:'ZH',boundary:null,facilities:[],observations:[]}]));
});

test('Full opt-in includes plans but strips private inspection data and keeps facility notes',async t=>{
  const h=await ready(t);
  await h.change('Privates Revier zum Teilen','private-id');
  const consent=h.control('Das ausgewählte Revier');
  await h.act(()=>consent.click());
  await h.click('Ausgewähltes Revier teilen');
  const shared=h.payload().settings.territories.at(-1);
  assert.deepEqual(shared.facilities,area().facilities);
  assert.deepEqual(shared.plans,personal().territories[0].plans);
  assert.doesNotMatch(JSON.stringify(shared),/inspection|Privatkontrolle/);
});

for(const change of ['query','unmount','logout','account','private replacement','cancel'])test('Retired template cannot write after '+change,async t=>{
  const h=await ready(t);
  await h.copy();
  const submit=propsOf(h.taskButton('Für Gruppe speichern').closest('form')).onSubmit;
  const invoke=()=>submit({preventDefault(){}});
  if(change==='query') h.path(BASE+'&revier=other');
  if(change==='unmount') await h.unmount();
  if(change==='logout') await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  if(change==='account') await h.render({accountKey:'22221111-1111-4111-8111-111111111111'},invoke);
  if(change==='private replacement') await h.render({personalSettings:personal()},invoke);
  if(change==='cancel') await h.taskClick('Abbrechen');
  await h.act(invoke);
  assert.equal(h.writes().length,0);
  assert.equal(h.blobs.length,0);
});

test('Changing an identically labelled private record clears full-share consent and retires old actions',async t=>{
  const h=await ready(t);
  await h.change('Privates Revier zum Teilen','private-id');
  await h.act(()=>h.control('Das ausgewählte Revier').click());
  const share=propsOf(h.button('Ausgewähltes Revier teilen')).onClick;
  const replacement=personal();
  replacement.territories[0].observations[0].note='Neuer privater Eintrag';
  await h.render({personalSettings:replacement},share);
  await h.act(share);
  assert.equal(h.button('Ausgewähltes Revier teilen').disabled,true);
  assert.equal(h.control('Das ausgewählte Revier').checked,false);
  assert.equal(h.writes().length,0);
});

test('A plan editor blocks a different group editor and a held task before paint, and re-enables them on cancel',async t=>{
  const h=await ready(t);
  const oldTask=propsOf(h.check()[0]).onChange;
  const other=h.host.querySelectorAll('[data-group-tasks]')[1].querySelector('button');
  const oldButton=propsOf(other).onClick;
  await h.act(()=>{
    h.taskButton('Termin bearbeiten').click();
    oldTask();
    oldButton();
  });
  assert.equal(h.writes().length,0);
  assert.equal(h.host.querySelectorAll('[data-group-tasks] form').length,1);
  assert.equal(other.disabled,true);
  assert.equal(h.button('Einrichtung bearbeiten').disabled,true);
  await h.taskClick('Abbrechen');
  assert.equal(other.disabled,false);
  assert.equal(h.button('Einrichtung bearbeiten').disabled,false);
  await h.act(()=>other.click());
  assert.ok(h.host.querySelectorAll('[data-group-tasks]')[1].querySelector('form'));
  assert.equal(h.writes().length,0);
});

test('A newer member revision cannot be overwritten by the old form after a conflict',async t=>{
  const h=await ready(t);
  await h.taskClick('Termin bearbeiten');
  await h.change('Aufgaben','Lokale Änderung');
  const old=propsOf(h.taskButton('Für Gruppe speichern').closest('form')).onSubmit;
  await h.taskClick('Für Gruppe speichern');
  await h.respond(h.writes()[0],{message:'Zwischenzeitlich geändert'},409);
  assert.match(h.host.textContent,/Zwischenzeitlich geändert/);
  assert.equal(h.control('Aufgaben').value,'Lokale Änderung');
  await h.taskClick('Abbrechen');
  const selector=[...h.host.querySelectorAll('select')].find(node=>node.value===T);
  await h.act(()=>propsOf(selector).onChange({target:{value:T}}));
  await h.respond(h.active('/api/revier/teams?team='+T),{accountKey:G,team:{...group('owner',[buildPlan('forest',{tasks:'Neue Fassung'})]), revision:4}});
  await h.act(()=>old({preventDefault(){}}));
  assert.equal(h.writes().length,1);
  assert.match(h.box().textContent,/Neue Fassung/);
});

test('Cancelling a shell share by changing the private selection never sends either record',async t=>{
  const h=await ready(t);
  await h.change('Privates Revier zum Teilen','private-id');
  const old=propsOf(h.button('Nur Name und Region teilen')).onClick;
  await h.act(()=>{
    propsOf(h.control('Privates Revier zum Teilen')).onChange({target:{value:''}});
    old();
  });
  assert.equal(h.writes().length,0);
});

test('Newly added camera and stand inspections remain private even when a complete re-share is confirmed',async t=>{
  const source=personal();
  const selected=source.territories[0];
  selected.facilities[0].type='hochsitz';
  selected.facilities.push({ ...selected.facilities[0],id:'camera-id',type:'wildkamera',inspection:{...selected.facilities[0].inspection,battery:22} });
  const valid=load('lib/revier-core.js').normalizeRevierSettings(source);
  assert.ok(valid);
  const h=await ready(t,{...detail(),settings:settings([{...area('private-id'),plans:[buildPlan('private-id')]}])},valid);
  await h.change('Privates Revier zum Teilen','private-id');
  assert.match(h.host.textContent,/Beim vollständigen Teilen ersetzt du/);
  assert.equal(h.writes().length,0);
  await h.act(()=>h.control('Das ausgewählte Revier').click());
  await h.click('Ausgewähltes Revier teilen');
  const shared=h.payload().settings.territories[0];
  assert.deepEqual(shared.facilities,selected.facilities.map(({inspection,...item})=>item));
  assert.doesNotMatch(JSON.stringify(shared),/inspection|battery|Privatkontrolle/);
  assert.equal(valid.territories[0].facilities[1].inspection.battery,22);
});

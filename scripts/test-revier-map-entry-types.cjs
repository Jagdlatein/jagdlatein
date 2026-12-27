// Real Main/Canvas forms, own-client normalizers and KML round trips. Only
// own HTTP/browser services and the Google presentation surface are doubles.
// No provider, SDK, GPS, real account, database or notification is used.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const file=path.join(__dirname,'test-revier-map-territory-choice.cjs'),source=fs.readFileSync(file,'utf8'),end=source.indexOf('\ntest('),moduleOnly={exports:{}};
assert(end>0&&!source.slice(0,end).includes('\ntest('));
new Function('require','module','exports',source.slice(0,end)+'\nmodule.exports={fixture,own,settings,polygon,propsOf,puts,A,B};\n')(createRequire(file),moduleOnly,moduleOnly.exports);
const{fixture,own,settings,polygon,propsOf,puts,A,B}=moduleOnly.exports;
const point=[8.507654321,47.007654321],rounded=[8.507654,47.007654];
const originalSighting={id:'seat',species:'Existing private sighting',count:2,observedAt:'2026-11-25T14:35:00.000Z',position:[8.505,47.005],note:'Keep sighting separate from same-ID seat'};
function value(){return settings({territories:[own({observations:[originalSighting]}),own({id:'other',name:'Other private territory',facilities:[{id:'seat',name:'Other private seat',type:'huette',position:[8.52,47],note:'Other territory stays unchanged'}]})]})}
const editor=h=>h.container.querySelector('[data-map-entry-panel]'),hint=h=>h.container.querySelector('.placingHint'),selected=h=>h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');
const button=(h,label,scope=h.container)=>{const nodes=[...scope.querySelectorAll('button')].filter(n=>n.getAttribute('aria-label')===label||n.textContent.trim()===label);assert.equal(nodes.length,1,label);return nodes[0]};
const click=(h,label,scope=h.container)=>h.act(()=>button(h,label,scope).dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
const field=(scope,label)=>{const nodes=[...scope.querySelectorAll('label')].filter(n=>n.textContent.trim().startsWith(label));assert.equal(nodes.length,1,label);const node=nodes[0].querySelector('input,select,textarea');assert(node);return node};
const fill=(h,label,value)=>h.act(()=>propsOf(field(editor(h),label)).onChange({target:{value}}));
const submit=h=>h.act(()=>propsOf(editor(h).querySelector('form')).onSubmit({preventDefault(){}}));
async function ready(t,options={}){return fixture(t,{main:true,value:value(),...options})}
async function start(h,mode){await click(h,'Neuen Eintrag auf der Karte anlegen');assert(hint(h));assert.equal(editor(h),null);assert.equal(h.container.querySelectorAll('[role="dialog"]').length,0);for(const label of ['Einrichtung einzeichnen','Sichtung einzeichnen','Wildkamera einzeichnen'])assert(button(h,label,hint(h)));if(mode)await click(h,mode+' einzeichnen',hint(h));assert.equal(editor(h),null,'The type choice stays in the same placement strip')}
async function place(h,at=point){assert.equal(h.google.placing,true);await h.act(()=>h.google.onPlace(at));assert(editor(h));assert.equal(h.container.querySelectorAll('[data-map-entry-panel]').length,1);assert.equal(hint(h),null);assert.doesNotMatch(editor(h).textContent,/Breitengrad|Längengrad|Koordinaten/);assert.equal(editor(h).querySelector('details').open,false);assert.equal(editor(h).querySelector('input[maxlength="80"]').closest('details'),null);assert.equal(puts(h).length,0)}
async function save(h,revision=3){const before=puts(h).length;await click(h,'Im Konto speichern');assert.equal(puts(h).length,before+1);const call=puts(h).at(-1);assert.equal(call.options.headers['X-Jagdlatein-Revier-Account'],A);assert.equal(call.options.headers['X-Jagdlatein-Revier-Revision'],String(revision));const sent=JSON.parse(call.options.body);assert(h.core.normalizeRevierSettings(sent));await h.respond(call,{settings:sent,accountKey:A,revision:revision+1,deliveryReady:false,delivery:{message:'No delivery in synthetic tests'}});return sent}
function active(h){return h.canvases.at(-1).territory}
async function openMarker(h,position){const marker=h.google.markers.find(n=>n.position[0]===position[0]&&n.position[1]===position[1]);assert(marker,'The placed record has its own drawn marker');await h.act(()=>h.google.onMarker(marker.key));assert(selected(h));return marker}
function assertOld(h,sent,before){const old=h.core.normalizeRevierSettings(before);assert.deepEqual(sent.territories[1],old.territories[1]);assert.deepEqual(sent.territories[0].facilities.filter(n=>old.territories[0].facilities.some(o=>o.id===n.id)),old.territories[0].facilities);assert.deepEqual(sent.territories[0].observations.filter(n=>old.territories[0].observations.some(o=>o.id===n.id)),old.territories[0].observations)}

test('Plus keeps the legacy facility default and the three concise modes share one placement strip and form',async t=>{const h=await ready(t);await start(h);assert.equal(button(h,'Einrichtung einzeichnen',hint(h)).getAttribute('aria-pressed'),'true');await place(h);assert.equal(field(editor(h),'Eintrag').value,'facility');assert.equal(field(editor(h),'Symbol').value,'hochsitz');assert.equal(field(editor(h),'Bezeichnung').value,'Hochsitz');assert.equal(field(editor(h),'Kommentar').value,'');assert.equal(editor(h).querySelectorAll('form').length,1);assert.equal(field(editor(h),'Eintrag').options.length,2);assert.equal(h.navigations.length,0);assert.equal(puts(h).length,0)});

test('The camera mode opens a preselected camera form only after the chosen point, then saves and restores its exact type',async t=>{const before=value(),h=await ready(t,{value:before});await start(h,'Wildkamera');assert.equal(button(h,'Wildkamera einzeichnen',hint(h)).getAttribute('aria-pressed'),'true');await place(h);assert.equal(field(editor(h),'Eintrag').value,'facility');assert.equal(field(editor(h),'Symbol').value,'wildkamera');assert.equal(field(editor(h),'Bezeichnung').value,'Wildkamera');await fill(h,'Bezeichnung','Private trail camera');await fill(h,'Kommentar','Camera-only private note');await submit(h);assert.equal(editor(h),null);assert.equal(puts(h).length,0);const record=active(h).facilities.find(n=>n.name==='Private trail camera');assert(record);assert.equal(record.type,'wildkamera');assert.deepEqual(record.position,rounded);assert.equal(record.note,'Camera-only private note');const marker=h.google.markers.find(n=>n.position[0]===rounded[0]&&n.position[1]===rounded[1]);assert(marker);assert.equal(marker.role,'camera');assert.deepEqual(Object.keys(marker).sort(),['key','position','role']);assert.doesNotMatch(JSON.stringify(marker),/Private trail camera|Camera-only private note/);const sent=await save(h);assert.equal(sent.version,1);assertOld(h,sent,before);const restored=h.core.normalizeRevierSettings(JSON.parse(JSON.stringify(sent)));assert.deepEqual(restored,h.core.normalizeRevierSettings(sent))});

test('A sighting starts with the actual local minute, count one and no invented species, then persists the chosen values only',async t=>{const before=value(),h=await ready(t,{value:before});await start(h,'Sichtung');const earliest=Date.now();await place(h);const latest=Date.now(),date=field(editor(h),'Beobachtet am').value;assert.equal(field(editor(h),'Eintrag').value,'observation');assert.equal(field(editor(h),'Wildart / Beobachtung').value,'');assert.equal(field(editor(h),'Beobachtete Anzahl').value,'1');assert.match(date,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);const instant=new Date(date).getTime();assert(instant>=earliest-60000&&instant<=latest,'The default is the actual device minute, not a fixed sample');await fill(h,'Wildart / Beobachtung','Reh');await fill(h,'Beobachtete Anzahl','3');await fill(h,'Kommentar','Own deliberate sighting');await submit(h);const record=active(h).observations.find(n=>n.note==='Own deliberate sighting');assert(record);assert.equal(record.species,'Reh');assert.equal(record.count,3);assert.equal(record.observedAt,new Date(date).toISOString());assert.deepEqual(record.position,rounded);assert.equal(puts(h).length,0);const sent=await save(h);assertOld(h,sent,before);assert.deepEqual(sent.territories[0].facilities,h.core.normalizeRevierSettings(before).territories[0].facilities);assert.equal(h.navigations.length,0)});

test('Switching a fresh point form to sighting preserves the location and uses a current empty-species draft',async t=>{const h=await ready(t);await start(h);await place(h);const at=Date.now();await fill(h,'Eintrag','observation');assert.equal(field(editor(h),'Eintrag').value,'observation');assert.doesNotMatch(editor(h).textContent,/Breitengrad|Längengrad/);assert.equal(field(editor(h),'Wildart / Beobachtung').value,'');assert.equal(field(editor(h),'Beobachtete Anzahl').value,'1');assert(new Date(field(editor(h),'Beobachtet am').value).getTime()>=at-60000);await fill(h,'Wildart / Beobachtung','Reh');await submit(h);assert.deepEqual(active(h).observations.at(-1).position,rounded);assert.equal(puts(h).length,0)});

test('Camera records survive the existing typed KML export/import with exact coordinates, notes and old entries',async t=>{const h=await ready(t);await start(h,'Wildkamera');await place(h);await fill(h,'Bezeichnung','Camera <north> & edge');await fill(h,'Kommentar','Private camera note & exact text');await submit(h);const territory=active(h),xml=h.core.exportRevierKml(territory);assert.match(xml,/<Data name="type"><value>wildkamera<\/value><\/Data>/);const imported=h.core.importRevierKml(xml);assert.deepEqual(imported.boundary,territory.boundary);assert.deepEqual(imported.facilities,territory.facilities);assert.deepEqual(imported.observations,territory.observations);assert.equal(puts(h).length,0)});

test('A camera uses the existing per-facility edit and inline removal actions without changing other entries',async t=>{const before=value(),h=await ready(t,{value:before});await start(h,'Wildkamera');await place(h);await fill(h,'Bezeichnung','Camera to edit');await submit(h);await save(h);await openMarker(h,rounded);assert.match(selected(h).textContent,/Wildkamera/);await click(h,'Einrichtung Camera to edit bearbeiten',selected(h));assert(editor(h));assert.equal(field(editor(h),'Symbol').value,'wildkamera');assert.equal(field(editor(h),'Eintrag').disabled,true);await fill(h,'Bezeichnung','Renamed camera');await fill(h,'Kommentar','Edited camera only');await submit(h);const edited=await save(h,4);assert.equal(edited.territories[0].facilities.find(n=>n.position[0]===rounded[0]).note,'Edited camera only');assertOld(h,edited,before);await openMarker(h,rounded);await click(h,'Einrichtung Renamed camera entfernen',selected(h));assert.match(selected(h).textContent,/Diese Einrichtung entfernen/);await click(h,'Behalten',selected(h));assert.equal(active(h).facilities.some(n=>n.name==='Renamed camera'),true);await click(h,'Einrichtung Renamed camera entfernen',selected(h));await click(h,'Entfernen bestätigen',selected(h));assert.equal(active(h).facilities.some(n=>n.name==='Renamed camera'),false);assert.equal(puts(h).length,2);const removed=await save(h,5);assert.deepEqual(removed.territories,h.core.normalizeRevierSettings(before).territories)});

test('The old map-entry callback still accepts a position without an intent and rejects invalid explicit intents without opening a form',async t=>{const h=await ready(t),create=h.canvases.at(-1).onCreateAt;for(const bad of [{kind:'unknown'},{kind:'observation',type:'wildkamera'},{kind:'facility',type:'camera'},{kind:'facility',extra:true},['facility'],null]){let answer;await h.act(async()=>{answer=await create(point,bad)});assert.equal(answer,false);assert.equal(editor(h),null)}let accepted;await h.act(async()=>{accepted=await create(point)});assert.equal(accepted,true);assert.equal(field(editor(h),'Eintrag').value,'facility');assert.equal(field(editor(h),'Symbol').value,'hochsitz');assert.equal(puts(h).length,0)});

test('Cancelling and reopening placement gives new mode actions ownership of the next point',async t=>{const h=await ready(t);await start(h);const oldCamera=propsOf(button(h,'Wildkamera einzeichnen',hint(h))).onClick;await click(h,'Abbrechen',hint(h));await start(h);await h.act(()=>oldCamera());assert.equal(button(h,'Einrichtung einzeichnen',hint(h)).getAttribute('aria-pressed'),'true');await place(h);assert.equal(field(editor(h),'Symbol').value,'hochsitz');assert.equal(field(editor(h),'Bezeichnung').value,'Hochsitz');assert.equal(puts(h).length,0)});

test('Changing mode retires an old point action; the current point opens only the selected sighting form',async t=>{const h=await ready(t);await start(h,'Wildkamera');const oldPoint=h.google.onPlace;await click(h,'Sichtung einzeichnen',hint(h));await h.act(()=>oldPoint(point));assert.equal(editor(h),null);assert(hint(h));await place(h);assert.equal(field(editor(h),'Eintrag').value,'observation');assert.equal(field(editor(h),'Wildart / Beobachtung').value,'');assert.equal(puts(h).length,0)});

test('An old submitted or cancelled editor cannot change the successor form or add a second record',async t=>{const h=await ready(t);await start(h,'Wildkamera');await place(h);const oldForm=editor(h).querySelector('form'),oldChange=propsOf(field(editor(h),'Bezeichnung')).onChange,oldComment=propsOf(field(editor(h),'Kommentar')).onChange,oldSubmit=propsOf(oldForm).onSubmit;await click(h,'Abbrechen',editor(h));await start(h,'Sichtung');await place(h);const current=editor(h);let reads=0,prevented=0;await h.act(()=>{oldChange({get target(){reads++;throw Error('Old draft must not read input')}});oldComment({target:{value:'Do not copy old camera comment'}});oldSubmit({preventDefault(){prevented++}})});assert.equal(editor(h),current);assert.equal(field(editor(h),'Eintrag').value,'observation');assert.equal(active(h).facilities.length,1);assert.equal(active(h).observations.length,1);assert.equal(puts(h).length,0);assert.equal(reads,0);assert.equal(field(editor(h),'Kommentar').value,'');assert.equal(editor(h).querySelector('[role="alert"]'),null);assert(prevented<=1,'Only harmless default prevention may occur before the old submit guard')});

for(const transition of ['raw-url','logout','unmount'])test(`Retained mode and point actions cannot open a form after ${transition}`,async t=>{const h=await ready(t);await start(h);const mode=propsOf(button(h,'Wildkamera einzeichnen',hint(h))).onClick,pointAction=h.google.onPlace,prepare=h.canvases.at(-1).onCreateAt;if(transition==='raw-url')h.path(h.router.asPath+'#retired');else if(transition==='logout')await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));else await h.unmount();let reads=0;await h.act(async()=>{mode();pointAction(point);await prepare(point,{get kind(){reads++;throw Error('Retired intent must not be read')}})});assert.equal(reads,0);assert.equal(editor(h),null);assert.equal(puts(h).length,0)});

test('A point callback is single-flight and duplicate activation cannot replace its current editor draft',async t=>{const h=await ready(t);await start(h,'Wildkamera');const placeAction=h.google.onPlace;await h.act(()=>{placeAction(point);placeAction([8.508,47.008])});assert(editor(h));assert.doesNotMatch(editor(h).textContent,/Breitengrad|Längengrad/);await fill(h,'Bezeichnung','Keep this camera draft');await h.act(()=>placeAction([8.509,47.009]));assert.equal(field(editor(h),'Bezeichnung').value,'Keep this camera draft');await submit(h);assert.deepEqual(active(h).facilities.at(-1).position,rounded);assert.equal(puts(h).length,0)});

test('The camera enum is additive and does not admit arbitrary facility types or change schema limits',async t=>{const h=await ready(t),before=h.core.normalizeRevierSettings(value()),camera={id:'camera-1',name:'Typed camera',type:'wildkamera',position:rounded,note:''},good=structuredClone(before);good.territories[0].facilities.push(camera);const accepted=h.core.normalizeRevierSettings(good);assert(accepted);assert.equal(accepted.version,1);assert.deepEqual(accepted.territories[0].facilities.slice(0,-1),before.territories[0].facilities);for(const type of ['camera','wild-camera','wildkamera-secret']){const invalid=structuredClone(good);invalid.territories[0].facilities.at(-1).type=type;assert.equal(h.core.normalizeRevierSettings(invalid),null)}const limit=structuredClone(before);limit.territories[0].facilities=Array.from({length:50},(_,i)=>({...camera,id:'camera-'+i}));assert(h.core.normalizeRevierSettings(limit));limit.territories[0].facilities.push({...camera,id:'camera-over-limit'});assert.equal(h.core.normalizeRevierSettings(limit),null);assert.equal(puts(h).length,0)});


test('A serialized camera restores through the normal account response with its dedicated marker and no write',async t=>{const saved=value();saved.territories[0].facilities.push({id:'saved-camera',name:'Saved camera',type:'wildkamera',position:rounded,note:'Persisted private note'});const h=await ready(t,{value:JSON.parse(JSON.stringify(saved))});assert.deepEqual(active(h),h.core.normalizeRevierSettings(saved).territories[0]);assert.equal(h.google.markers.find(n=>n.position[0]===rounded[0]&&n.position[1]===rounded[1]).role,'camera');assert.equal(puts(h).length,0)});

test('Map facilities need no typing, and a custom name survives subsequent symbol changes', async t => {
  const h = await ready(t);
  await start(h); await place(h);
  await fill(h, 'Symbol', 'huette');
  assert.equal(field(editor(h), 'Bezeichnung').value, 'Hütte');
  assert.equal(editor(h).querySelector('details').open, false);
  await click(h, 'Hinzufügen', editor(h));
  assert.deepEqual(active(h).facilities.at(-1), {
    id: active(h).facilities.at(-1).id, type: 'huette', name: 'Hütte', position: rounded, note: '',
  });
  await start(h, 'Wildkamera'); await place(h, [8.506,47.002]);
  await fill(h, 'Bezeichnung', 'My own facility'); await fill(h, 'Symbol', 'wildkammer');
  assert.equal(field(editor(h), 'Bezeichnung').value, 'My own facility');
  await h.act(() => editor(h).querySelector('summary').click());
  assert.equal(editor(h).querySelector('details').open, true);
  await fill(h, 'Kommentar', 'My description'); await click(h, 'Hinzufügen', editor(h));
  assert.equal(active(h).facilities.at(-1).note, 'My description');
  assert.equal(puts(h).length, 0);
});

// Exercise the actual controlled fields, including their browser input/change events.
async function enterValue(h, label, value) {
  const node = field(editor(h), label);
  const details = node.closest('details');
  if (details && !details.open) await h.act(() => details.querySelector('summary').click());
  assert.equal(node.disabled, false, label);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set;
  await h.act(() => {
    setter.call(node, value);
    node.dispatchEvent(new h.dom.window.Event(node.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  assert.equal(field(editor(h), label).value, value);
}

const draftFields = {
  facility: ['Bezeichnung', 'Symbol', 'Kommentar'],
  observation: ['Wildart / Beobachtung', 'Beobachtete Anzahl', 'Beobachtet am', 'Kommentar'],
};
const typed = {
  facility: ['Kamera Nord', 'wildkamera', 'Notiz zur Kamera'],
  observation: ['Reh', '3', '2026-11-06T11:21', 'Notiz zur Sichtung'],
};
const freshMinute = '2026-12-17T13:49';
function readDraft(h, kind) {
  assert.equal(field(editor(h), 'Eintrag').value, kind);
  return draftFields[kind].map(label => field(editor(h), label).value);
}
async function enterDraft(h, kind) {
  for (const [index, label] of draftFields[kind].entries()) await enterValue(h, label, typed[kind][index]);
  assert.deepEqual(readDraft(h, kind), typed[kind]);
}
function assertFresh(h, kind, camera = false) {
  const values = readDraft(h, kind);
  if (kind === 'facility') {
    assert.deepEqual(values, camera ? ['Wildkamera', 'wildkamera', ''] : ['Hochsitz', 'hochsitz', '']);
  } else {
    assert.deepEqual(values, ['', '1', freshMinute, '']);
  }
}

for (const mode of ['Wildkamera', 'Sichtung', 'Einrichtung']) {
  test('Point editor from ' + mode + ' keeps separate drafts across switches and adds only the visible one', async t => {
    const h = await ready(t), initial = structuredClone(active(h));
    h.setNow(new Date(freshMinute).getTime());
    const first = mode === 'Sichtung' ? 'observation' : 'facility';
    const other = first === 'facility' ? 'observation' : 'facility';
    const switchTo = kind => enterValue(h, 'Eintrag', kind);
    await start(h, mode); await place(h);
    assertFresh(h, first, mode === 'Wildkamera');
    await enterDraft(h, first);
    const staleNote = propsOf(field(editor(h), 'Kommentar')).onChange;
    const staleSwitch = propsOf(field(editor(h), 'Eintrag')).onChange;
    const staleSubmit = propsOf(editor(h).querySelector('form')).onSubmit;
    const staleCancel = propsOf(button(h, 'Abbrechen', editor(h))).onClick;
    await switchTo(other);
    assertFresh(h, other);
    await enterDraft(h, other);
    await switchTo(first);
    assert.deepEqual(readDraft(h, first), typed[first]);
    await h.act(() => {
      const retired = { get target() { throw Error('Retired form read an event'); } };
      staleNote(retired); staleSwitch(retired); staleSubmit({ preventDefault() {} }); staleCancel();
    });
    assert.deepEqual(readDraft(h, first), typed[first]);
    await switchTo(other);
    assert.deepEqual(readDraft(h, other), typed[other]);
    await switchTo(first);
    assert.deepEqual(readDraft(h, first), typed[first]);
    assert.deepEqual(active(h), initial);
    assert.equal(puts(h).length, 0);
    await click(h, 'Hinzufügen', editor(h));
    assert.equal(editor(h), null);
    const expected = structuredClone(initial);
    if (first === 'facility') {
      expected.facilities.push({ id: active(h).facilities.at(-1).id, position: rounded,
        type: 'wildkamera', name: typed.facility[0], note: typed.facility[2] });
    } else {
      expected.observations.push({ id: active(h).observations.at(-1).id, position: rounded,
        species: typed.observation[0], count: 3, observedAt: new Date(typed.observation[2]).toISOString(), note: typed.observation[3] });
    }
    assert.deepEqual(active(h), expected);
    await start(h, mode); await place(h, [8.508, 47.008]);
    assertFresh(h, first, mode === 'Wildkamera');
    await switchTo(other);
    assertFresh(h, other);
    await click(h, 'Abbrechen', editor(h));
    assert.equal(puts(h).length, 0);
    assert.deepEqual((await save(h)).territories[0], expected);
  });
}

test('A proposed camera name keeps following symbol changes after restoring, a typed name stays fixed', async t => {
  const h = await ready(t);
  await start(h, 'Wildkamera'); await place(h);
  await enterValue(h, 'Kommentar', 'Notiz zur Kamera');
  await enterValue(h, 'Eintrag', 'observation');
  await enterValue(h, 'Eintrag', 'facility');
  assert.deepEqual(readDraft(h, 'facility'), ['Wildkamera', 'wildkamera', 'Notiz zur Kamera']);
  await enterValue(h, 'Symbol', 'huette');
  assert.deepEqual(readDraft(h, 'facility'), ['Hütte', 'huette', 'Notiz zur Kamera']);
  await enterValue(h, 'Bezeichnung', 'Mein Standort');
  await enterValue(h, 'Eintrag', 'observation');
  await enterValue(h, 'Eintrag', 'facility');
  await enterValue(h, 'Symbol', 'hochsitz');
  assert.deepEqual(readDraft(h, 'facility'), ['Mein Standort', 'hochsitz', 'Notiz zur Kamera']);
  assert.equal(puts(h).length, 0);
});

test('Cancelling at a point discards both drafts even if the exact same point is selected again', async t => {
  const h = await ready(t), initial = structuredClone(active(h));
  h.setNow(new Date(freshMinute).getTime());
  await start(h, 'Wildkamera'); await place(h);
  await enterDraft(h, 'facility');
  await enterValue(h, 'Eintrag', 'observation');
  await enterDraft(h, 'observation');
  await click(h, 'Abbrechen', editor(h));
  await start(h, 'Einrichtung'); await place(h);
  assertFresh(h, 'facility');
  await enterValue(h, 'Eintrag', 'observation');
  assertFresh(h, 'observation');
  assert.deepEqual(active(h), initial);
  assert.equal(puts(h).length, 0);
});

test('An incomplete date reopens the optional sighting fields on submit', async t => {
  const h = await ready(t);
  await start(h,'Sichtung'); await place(h); await fill(h, 'Wildart / Beobachtung','Reh');
  const details = editor(h).querySelector('details');
  await h.act(() => details.querySelector('summary').click());
  await fill(h,'Beobachtet am','');
  await h.act(() => details.querySelector('summary').click());
  assert.equal(details.open,false);
  await click(h,'Hinzufügen', editor(h));
  assert.equal(details.open,true); assert.equal(active(h).observations.length,1); assert.equal(puts(h).length,0);
});

const moveAction = h => h.canvases.at(-1).onMoveEntry;
for (const [kind, list] of [['facility', 'facilities'], ['observation', 'observations']]) {
  test('Moving a ' + kind + ' changes only the exact point and waits for explicit save', async t => {
    const input = value();
    input.territories[0].facilities[0].type = 'wildkamera';
    input.territories[0].observations[0].observedAt = '2026-11-25T14:35:59.876Z';
    const h = await ready(t, {value:input}), entry = active(h)[list][0], move = moveAction(h);
    const expected = structuredClone(h.core.normalizeRevierSettings(input));
    expected.territories[0][list][0].position = rounded;
    await h.act(() => {
      assert.equal(move(kind, entry, point), true);
      assert.equal(move(kind, entry, [8,47]), false, 'The original record is already retired');
    });
    assert.deepEqual(active(h), expected.territories[0]);
    assert.equal(editor(h), null); assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0);
    const undo = propsOf(button(h, 'Rückgängig')).onClick, fresh = moveAction(h), replacement = active(h)[list][0];
    const saveNow = propsOf(button(h, 'Im Konto speichern')).onClick;
    await h.act(() => { saveNow(); undo(); assert.equal(fresh(kind, replacement, [8,47]), false); });
    assert.equal(puts(h).length, 1);
    const request = puts(h)[0], sent = JSON.parse(request.options.body);
    assert.deepEqual(sent, expected);
    await h.respond(request, {settings:sent,accountKey:A,revision:4,deliveryReady:false,delivery:{message:'Synthetic delivery'}});
    await h.act(undo);
    assert.deepEqual(active(h), expected.territories[0]); assert.equal(puts(h).length, 1);
  });
}

test('Undo restores full precision and keeps any unrelated draft, without reactivating old records', async t => {
  const input = value(); input.territories[0].facilities[0].position = [8.501000123,47.001000456];
  const h = await ready(t, {value:input}), before = active(h), entry = before.facilities[0];
  await h.act(() => assert.equal(moveAction(h)('facility',entry,point),true));
  const oldUndo = propsOf(button(h,'Rückgängig')).onClick;
  await h.act(oldUndo);
  assert.deepEqual(active(h),before); assert.equal(h.container.querySelector('.mapSave'),null);
  assert.equal(moveAction(h)('facility',entry,point),false);
  await start(h,'Wildkamera'); await place(h); await submit(h);
  const priorDraft = active(h);
  await h.act(() => assert.equal(moveAction(h)('observation',priorDraft.observations[0],[8.503,47.008]),true));
  await h.act(oldUndo);
  assert.deepEqual(active(h).observations[0].position,[8.503,47.008]);
  await click(h,'Rückgängig');
  assert.deepEqual(active(h),priorDraft); assert.equal(puts(h).length,0);
  assert.deepEqual((await save(h)).territories[0],priorDraft);
});

test('The map rejects invalid move targets, stale identities, other kinds and an active editor', async t => {
  const h = await ready(t), move = moveAction(h), initial = active(h), entry = initial.facilities[0];
  for (const target of [null, [], Array(2), [0,0,0], [181,47], [8,-91], [Infinity,0], [8,NaN], ['8',47]]) {
    assert.equal(move('facility',entry,target),false);
  }
  assert.equal(move('observation',entry,point),false); assert.equal(move('facility',{...entry},point),false);
  assert.equal(move('facility',entry,entry.position),true); assert.equal(h.container.querySelector('.mapSave'),null);
  await start(h); await place(h);
  assert.equal(moveAction(h)('facility',entry,point),false); assert.equal(active(h),initial);
  assert.equal(puts(h).length,0);
});

for (const transition of ['raw-url','route','logout','unmount']) {
  test('Map move and undo callbacks retire on ' + transition, async t => {
    const h = await ready(t);
    await h.act(() => assert.equal(moveAction(h)('facility',active(h).facilities[0],point),true));
    const move = moveAction(h), moved = active(h), undo = propsOf(button(h,'Rückgängig')).onClick;
    if (transition === 'raw-url') h.path(h.router.asPath+'#retired');
    else if (transition === 'route') await h.route({revier:'other'});
    else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
    else await h.unmount();
    const before = active(h);
    await h.act(() => {
      undo();
      assert.equal(move('facility',moved.facilities[0],Object.defineProperty([8,47],0,{get(){ throw Error('Retired point read'); }})),false);
    });
    assert.equal(active(h),before); assert.equal(puts(h).length,0);
  });
}

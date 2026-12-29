// Exercise real React DOM, StrictMode, account changes and grouped pins with
// isolated HTTP, map, timers, GPS, navigation and storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createRequire } = require('node:module');
const filename = path.join(__dirname, 'test-revier-map-territory-choice.cjs');
const source = fs.readFileSync(filename, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const mount = 'React.createElement(Component,main?{}:props)';
assert.equal(source.slice(0, end).split(mount).length, 2);
const realPage = source.slice(0, end).replace(mount, 'React.createElement(Component,main?{observationSpecies:props.observationSpecies}:props)');
const observationSpecies = require('./helpers/project-module.cjs').createLoader()('lib/revier-observation-species-server.js').revierObservationSpecies;
const { fixture, own, settings, propsOf, puts, top, commit } = new Function('require', realPage +
  '\nreturn { fixture, own, settings, propsOf, puts, top, commit };')(createRequire(filename));

const p = [8.501, 47.001];
const hit = (id, species, date, offset=0) => ({
  id, species, count: 2, position: [p[0], p[1]+offset], observedAt: date, note: 'Am südlichen Waldrand'
});
const seat = own().facilities[0];
const camera = { ...seat, type: 'wildkamera', id: 'camera', name: 'Kamera Süd' };
const area = () => own({ facilities: [seat, camera], observations: [
  hit('old', 'Fuchs', '2026-10-01T15:15:00.000Z', .0019),
  hit('camera', 'Reh', '2026-10-25T22:59:00.000Z'),
  hit('middle', 'Dachs', '2026-10-20T17:00:00.000Z', .0015),
  hit('first', 'Hase', '2026-10-18T22:00:00.000Z', .0016),
  hit('far', 'Gämse', '2026-10-01T16:00:00.000Z', .006),
] });
const other = () => own({ id:'other', name:'Zweites Revier', facilities:[], observations:[
  hit('camera', 'Zweite Sichtung', '2026-10-25T22:59:10.000Z')
] });
const query = { ansicht:'einrichtungen', revier:'original', q:'keep' };
const ready = t => fixture(t,{main:true,google:false,initial:{observationSpecies},query:{...query},value:settings({territories:[area(),other()]})});
const filters = h => h.container.querySelector('[data-journal-filters]');
const search = h => filters(h).querySelector('input[type=search]');
const rows = h => [...h.container.querySelectorAll('ul[aria-label="Einrichtungen und Sichtungen"] > li')];
const change = (h, input, value) => h.act(() => { propsOf(input).onChange({target:{value}}); });
const editor = h => h.container.querySelector('#revier-pin-title').closest('details');
const note = h => editor(h).querySelector('textarea');
const named = (root, name) => [...root.querySelectorAll('button')].find(b=>b.textContent.trim()===name);

test('Journal filters type and multi-word search locally, keeps CSV scope explicit and restores all rows', async t => {
  const h = await ready(t), before = h.calls.length;
  assert.equal(editor(h).open,false);
  assert.equal(rows(h).length,7);
  assert.match(rows(h)[2].textContent,/Reh/);
  assert.match(h.container.textContent,/alle Sichtungen dieses Reviers, auch ausgeblendete/);
  await h.click('Einrichtungen');
  assert.equal(rows(h).length,2);
  await change(h,filters(h).querySelector('select'),'wildkamera');
  assert.equal(rows(h).length,1);
  assert.match(rows(h)[0].textContent,/Kamera Süd/);
  await change(h,search(h),'suED kamera');
  assert.equal(rows(h).length,1);
  await change(h,search(h),'geheim');
  assert.equal(rows(h).length,0);
  assert.match(filters(h).textContent,/Keine Treffer/);
  await h.click('Alle anzeigen');
  assert.equal(rows(h).length,7);
  assert.equal(search(h).value,'');
  await change(h,search(h),'Gaemse Waldrand');
  assert.equal(rows(h).length,1);
  assert.match(rows(h)[0].textContent,/Gämse/);
  assert.equal(h.calls.length,before);
  assert.deepEqual(h.router.query,query);
  assert.equal(h.navigations.length,0);
  assert.equal(puts(h).length,0);
});

const inspection = note => ({ checked:'2026-12-10',due:'2027-01-01',battery:0,status:'repair',note });
const checkedArea = () => ({...area(),facilities:[
  {...seat,inspection:{...inspection(''),battery:null}},
  {...camera,note:'Bachufer',inspection:inspection('Dichtung am Gehäuse gerissen')}
]});
function visibleInspection(h,label,text) {
  assert.equal(rows(h).length,1);
  const [row]=rows(h);
  assert.match(row.textContent,label);
  const notes=row.querySelectorAll('[data-journal-inspection]');
  assert.equal(notes.length,1);
  assert.ok(notes[0].hasAttribute('data-usage-private'));
  assert.equal(notes[0].querySelector('bdi').textContent,text);
  assert.equal(notes[0].closest('details,[hidden],[aria-hidden="true"]'),null);
  assert.match(notes[0].textContent,/Kontrollnotiz/);
  assert.ok(notes[0].textContent.includes(text));
}

test('Journal inspection search matches the camera name, comment and repair together and respects both filters',async t=>{
  const h=await fixture(t,{main:true,google:false,query:{...query},value:settings({territories:[checkedArea()]})});
  const before=h.calls.length, url=h.dom.window.location.href;
  assert.equal(rows(h).length,7);
  assert.equal(rows(h)[0].querySelector('[data-journal-inspection]'),null,'An empty inspection note has no label');
  assert.equal(rows(h)[2].querySelector('[data-journal-inspection]'),null,'A sighting can have the same ID');
  for(const term of ['Dichtung','Gehäuse','geHAEuse suEd bachufer gerissen']){
    await change(h,search(h),term);
    visibleInspection(h,/Kamera Süd/,'Dichtung am Gehäuse gerissen');
    assert.match(rows(h)[0].textContent,/Bachufer/);
  }
  await h.click('Sichtungen');
  assert.equal(rows(h).length,0);
  await change(h,search(h),'Dichtung');
  assert.equal(rows(h).length,0);
  await h.click('Einrichtungen');
  await change(h,filters(h).querySelector('select'),'hochsitz');
  assert.equal(rows(h).length,0);
  await change(h,filters(h).querySelector('select'),'wildkamera');
  visibleInspection(h,/Kamera Süd/,'Dichtung am Gehäuse gerissen');
  const date=rows(h)[0].querySelector('[data-journal-inspection] time');
  assert.equal(date.dateTime,'2026-12-10');
  assert.equal(date.textContent,'10.12.2026');
  await h.click('Alle anzeigen');
  assert.equal(rows(h).length,7);
  assert.equal(h.calls.length,before);
  assert.equal(puts(h).length,0);
  assert.equal(h.navigations.length,0);
  assert.deepEqual(h.router.query,query);
  assert.equal(h.dom.window.location.href,url);
  assert.doesNotMatch(h.core.exportRevierKml(checkedArea()),/Dichtung|Gehäuse/);
});

test('Journal inspection search keeps identical camera IDs in two territories separate',async t=>{
  const second={...other(),facilities:[{...camera,name:'Kamera West',inspection:{...inspection('Kabel erneuern'),checked:''}}]};
  const h=await fixture(t,{main:true,google:false,query:{...query},value:settings({territories:[checkedArea(),second]})});
  const before=h.calls.length;
  await change(h,search(h),'Kabel');
  assert.equal(rows(h).length,0);
  await change(h,search(h),'Dichtung');
  visibleInspection(h,/Kamera Süd/,'Dichtung am Gehäuse gerissen');
  const retired=propsOf(search(h)).onChange;
  assert.equal(h.calls.length,before);
  // Opening another territory refreshes its regional notices. Searching does not.
  const updates=()=>h.calls.slice(before).map(call=>[call.url,call.options?.method || 'GET']);
  const regional=['/api/revier/updates?country=CH&region=SG','GET'];
  await h.route({...query,revier:'other'});
  assert.deepEqual(updates(),[regional]);
  await h.act(()=>retired({target:{value:'Dichtung'}}));
  assert.equal(search(h).value,'');
  assert.doesNotMatch(h.container.textContent,/Dichtung|Gehäuse/);
  await change(h,search(h),'Dichtung');
  assert.equal(rows(h).length,0);
  await change(h,search(h),'West Kabel');
  visibleInspection(h,/Kamera West/,'Kabel erneuern');
  assert.ok(!rows(h)[0].querySelector('[data-journal-inspection] time'));
  assert.deepEqual(updates(),[regional]);
  await h.route(query);
  assert.doesNotMatch(h.container.textContent,/Kabel erneuern/);
  assert.deepEqual(updates(),[regional,regional]);
  assert.doesNotMatch(JSON.stringify([h.calls,h.router.asPath]),/Dichtung|Gehäuse|Kabel|erneuern/);
  assert.equal(h.navigations.length,0);
  assert.deepEqual(h.router.query,query);
  assert.equal(puts(h).length,0);
});

test('Today to journal: only an applied inspection is searchable, and removing it leaves the ordinary camera comment',async t=>{
  const mapQuery={revier:'original',q:'keep'};
  const h=await fixture(t,{main:true,query:{...mapQuery},value:settings({territories:[area()]})});
  h.setNow(Date.parse('2026-12-23T11:05:00Z'));
  const section=id=>h.container.querySelector('[data-field-tool="'+id+'"]');
  const openTool=id=>h.act(()=>section(id).querySelector(':scope > button').click());
  const inspect=async()=>{
    await h.click('Tagesüberblick öffnen');
    await openTool('checks');
    await h.act(()=>[...section('checks').querySelectorAll('button')].find(b=>b.querySelector('strong')?.textContent===camera.name).click());
    return section('checks').querySelector('form');
  };
  const toJournal=async()=>{
    const calls=h.calls.length, count=h.navigations.length;
    await openTool('stats');
    await h.act(()=>named(section('stats'),'Zum Reviertagebuch').click());
    assert.equal(h.navigations.length,count+1);
    const job=h.navigations.at(-1);
    assert.deepEqual(job.href,{pathname:'/mein-revier',query});
    await commit(h,job);
    assert.equal(h.calls.length,calls);
    assert.equal(puts(h).length,0);
  };
  const first=await inspect();
  await h.click('Heute kontrolliert');
  const setNote=(form,value)=>h.act(()=>{
    const input=form.elements.namedItem('note');
    input.value=value;
    input.dispatchEvent(new h.dom.window.Event('input',{bubbles:true}));
  });
  await setNote(first,'Scharnier prüfen');
  await h.click('Kontrolle übernehmen');
  await toJournal();
  await change(h,search(h),'Scharnier');
  visibleInspection(h,/Kamera Süd/,'Scharnier prüfen');
  await h.route({...mapQuery});
  const reopened=await inspect();
  assert.equal(reopened.elements.namedItem('note').value,'Scharnier prüfen');
  await setNote(reopened,'Entwurfsnotiz');
  await toJournal();
  await change(h,search(h),'Entwurfsnotiz');
  assert.equal(rows(h).length,0);
  await change(h,search(h),'Scharnier');
  visibleInspection(h,/Kamera Süd/,'Scharnier prüfen');
  await h.route({...mapQuery});
  await inspect();
  await h.click('Kontrollvermerk löschen');
  await h.click('Vermerk entfernen');
  await toJournal();
  const before=h.calls.length;
  await change(h,search(h),'Scharnier');
  assert.equal(rows(h).length,0);
  await change(h,search(h),'Kamera Süd');
  assert.equal(rows(h).length,1);
  assert.ok(rows(h)[0].textContent.includes(camera.note));
  assert.equal(rows(h)[0].querySelector('[data-journal-inspection]'),null);
  assert.equal(h.calls.length,before);
  assert.equal(puts(h).length,0);
  assert.doesNotMatch(JSON.stringify([h.router.asPath,h.dom.window.location.href,h.googleViews.map(v=>v.markers),h.calls,h.navigations]),/Scharnier|Entwurfsnotiz/);
});

test('Period filters refresh on resume across local midnight and do not restrict facilities', async t => {
  const h = await ready(t);
  h.setNow(Date.parse('2026-10-25T22:59:50Z'));
  await h.click('Sichtungen');
  await h.click('7 Tage');
  assert.equal(rows(h).length,3);
  await h.click('Heute');
  assert.equal(rows(h).length,1);
  assert.match(rows(h)[0].textContent,/Reh/);
  h.setNow(Date.parse('2026-10-25T23:01:00Z'));
  await h.act(()=>h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));
  assert.equal(rows(h).length,0);
  await h.click('Einrichtungen');
  assert.equal(rows(h).length,2);
  await h.click('Sichtungen');
  assert.equal(rows(h).length,5);
  assert.equal(named(filters(h),'Immer').getAttribute('aria-pressed'),'true');
});

test('Retapping the selected journal tab preserves period, facility type and query until an explicit reset', async t => {
  const h = await ready(t), calls = h.calls.length;
  h.setNow(Date.parse('2026-10-25T22:59:50Z'));
  await h.click('Sichtungen');
  await h.click('7 Tage');
  assert.equal(rows(h).length, 3);
  await h.click('Sichtungen');
  assert.equal(named(filters(h), '7 Tage').getAttribute('aria-pressed'), 'true');
  assert.equal(rows(h).length, 3);
  await change(h, search(h), 'Waldrand');
  await h.click('Sichtungen');
  assert.equal(search(h).value, 'Waldrand');
  assert.equal(rows(h).length, 3);
  await h.click('Einrichtungen');
  assert.equal(search(h).value, 'Waldrand');
  await change(h, search(h), '');
  const picker = filters(h).querySelector('select');
  await change(h, picker, 'wildkamera');
  await h.click('Einrichtungen');
  assert.equal(picker.value, 'wildkamera');
  assert.equal(rows(h).length, 1);
  assert.match(rows(h)[0].textContent, /Kamera Süd/);
  await h.click('Alle anzeigen');
  assert.equal(rows(h).length, 7);
  assert.equal(h.calls.length, calls);
  assert.equal(h.navigations.length, 0);
});

test('Journal combines period, type and search within a render without reviving hidden filters', async t => {
  const h = await ready(t), calls = h.calls.length;
  h.setNow(Date.parse('2026-10-25T22:59:50Z'));
  await h.click('Sichtungen');
  const press = name => propsOf(named(filters(h), name)).onClick;
  const find = value => propsOf(search(h)).onChange({ target: { value } });
  await h.act(() => { press('7 Tage')(); find('Reh'); });
  assert.equal(search(h).value, 'Reh');
  assert.equal(named(filters(h), '7 Tage').getAttribute('aria-pressed'), 'true');
  await h.act(() => { find('Hase'); press('7 Tage')(); });
  assert.equal(search(h).value, 'Hase');
  assert.match(rows(h)[0].textContent, /Hase/);
  await h.act(() => { press('Heute')(); press('Sichtungen')(); });
  assert.equal(named(filters(h), 'Heute').getAttribute('aria-pressed'), 'true');
  assert.equal(rows(h).length, 0);
  const period = press('Heute');
  await h.act(() => { press('Einrichtungen')(); period(); find(''); });
  const type = value => propsOf(filters(h).querySelector('select')).onChange({ target: { value } });
  await h.act(() => { type('wildkamera'); find('Kamera'); });
  assert.equal(search(h).value, 'Kamera');
  assert.equal(filters(h).querySelector('select').value, 'wildkamera');
  assert.equal(rows(h).length, 1);
  await h.act(() => { press('Alle')(); type('wildkamera'); find(''); });
  assert.equal(rows(h).length, 7);
  assert.equal(h.calls.length, calls);
  assert.equal(h.navigations.length, 0);
});

const clearQuery = h => filters(h).querySelector('button[aria-label="Suchtext löschen"]');
for (const kind of ['Einrichtungen', 'Sichtungen']) test('Clearing a journal search keeps the active filter and restores typing in ' + kind, async t => {
  const h = await ready(t), calls = h.calls.length, address = h.dom.window.location.href;
  h.setNow(Date.parse('2026-10-25T22:59:50Z'));
  await h.click(kind);
  if (kind === 'Sichtungen') await h.click('Heute');
  else await change(h, filters(h).querySelector('select'), 'wildkamera');
  const input = search(h);
  assert.equal(clearQuery(h), null);
  const set = Object.getOwnPropertyDescriptor(h.dom.window.HTMLInputElement.prototype, 'value').set;
  await h.act(() => {
    set.call(input, 'Kein Treffer');
    input.dispatchEvent(new h.dom.window.Event('input', { bubbles: true }));
  });
  assert.equal(rows(h).length, 0);
  const clear = clearQuery(h);
  assert.ok(clear);
  assert.equal(clear.type, 'button');
  assert.equal(clear.closest('label'), null);
  clear.focus();
  await h.act(() => clear.click());
  assert.ok(h.dom.window.document.activeElement === input);
  assert.equal(input.value, '');
  assert.equal(clearQuery(h), null);
  assert.equal(rows(h).length, 1);
  assert.match(rows(h)[0].textContent, kind === 'Sichtungen' ? /Reh/ : /Kamera Süd/);
  assert.equal(named(filters(h), kind).getAttribute('aria-pressed'), 'true');
  if (kind === 'Sichtungen') assert.equal(named(filters(h), 'Heute').getAttribute('aria-pressed'), 'true');
  else assert.equal(filters(h).querySelector('select').value, 'wildkamera');
  await h.click('Alle anzeigen');
  assert.equal(rows(h).length, 7);
  assert.equal(h.dom.window.location.href, address);
  assert.equal(h.calls.length, calls);
  assert.equal(h.navigations.length, 0);
  assert.equal(puts(h).length, 0);
});

test('A held journal clear button cannot erase a later search, steal focus or cross territories', async t => {
  const h = await ready(t);
  await change(h, search(h), 'Reh');
  const oldClear = propsOf(clearQuery(h)).onClick;
  await change(h, search(h), 'Fuchs');
  const all = named(filters(h), 'Alle');
  all.focus();
  await h.act(oldClear);
  assert.equal(search(h).value, 'Fuchs');
  assert.ok(h.dom.window.document.activeElement === all);
  const beforeSwitch = propsOf(clearQuery(h)).onClick;
  await h.route({ ...query, revier: 'other' }, beforeSwitch);
  assert.equal(search(h).value, '');
  await change(h, search(h), 'Fuchs');
  const nextTab = named(filters(h), 'Sichtungen');
  nextTab.focus();
  await h.act(beforeSwitch);
  assert.ok(h.dom.window.document.activeElement === nextTab);
  assert.equal(search(h).value, 'Fuchs');
  assert.equal(rows(h).length, 0);
  await change(h, search(h), 'Zweite');
  await h.act(oldClear);
  assert.equal(search(h).value, 'Zweite');
  assert.equal(rows(h).length, 1);
  const after = propsOf(clearQuery(h)).onClick;
  await h.unmount();
  await h.act(after);
  assert.equal(puts(h).length, 0);
});

test('Filtered-out records cannot be edited or removed by held handlers, even after restoring all rows', async t => {
  const h=await ready(t), row=rows(h)[0];
  const edit=propsOf(named(row,'Bearbeiten')).onClick;
  const remove=propsOf(named(row,'Aus Entwurf entfernen')).onClick;
  await h.click('Sichtungen');
  await h.act(()=>{edit();remove()});
  await h.click('Alle anzeigen');
  await h.act(()=>{edit();remove()});
  assert.equal(editor(h).open,false);
  assert.equal(rows(h).length,7);
  assert.doesNotMatch(h.container.textContent,/aus dem Entwurf entfernt/);
  assert.equal(puts(h).length,0);
});

test('Editing keeps its own draft during filtering. Replacing, switching or leaving cannot silently discard a changed note', async t => {
  const h=await ready(t);
  await h.click('Kamera Süd bearbeiten');
  assert.equal(editor(h).open,true);
  await change(h,note(h),'Neue private Notiz');
  editor(h).open=false;
  await h.click('Sichtungen');
  await h.click('Reh bearbeiten');
  assert.equal(editor(h).open,true);
  const article = rows(h)[0].querySelector('a[href^="/wildkunde/"]');
  assert.ok(article);
  const click = el => el.dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  assert.equal(click(article),false);
  const dock = h.dom.window.document.createElement('nav');
  dock.setAttribute('data-revier-navigation','');
  dock.innerHTML = '<a href="/mein-revier?ansicht=planung">Plan</a>';
  h.dom.window.document.body.append(dock);
  const navigating = () => h.dom.window.dispatchEvent(new h.dom.window.Event('beforeunload',{cancelable:true}));
  assert.equal(navigating(),false);
  editor(h).open=false;
  assert.equal(click(dock.firstChild),false);
  assert.equal(editor(h).open,true);
  assert.equal(note(h).value,'Neue private Notiz');
  editor(h).open=false;
  const link=h.container.querySelector('section[aria-labelledby="journal-title"] a');
  assert.equal(link.dispatchEvent(new h.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})),false);
  assert.equal(editor(h).open,true);
  editor(h).open=false;
  await change(h,top(h),'other');
  assert.ok(h.container.querySelector('[data-revier-switch-confirm]'));
  assert.equal(h.navigations.length,0);
  await h.click('Hier bleiben');
  assert.equal(note(h).value,'Neue private Notiz');
  await change(h,top(h),'other');
  await h.click('Offene Eingaben verwerfen und wechseln');
  assert.equal(h.navigations.length,1);
  await h.act(()=>h.navigations[0].resolve(false));
  assert.equal(note(h).value,'Neue private Notiz');
  await h.click('Hier bleiben');
  await h.click('Abbrechen');
  assert.equal(navigating(),true);
  let blocked;
  dock.addEventListener('click',e=>{blocked=e.defaultPrevented;e.preventDefault()});
  click(dock.firstChild);
  assert.equal(blocked,false);
  assert.equal(note(h).value,'');
  assert.equal(editor(h).open,false);
  assert.equal(puts(h).length,0);
});

test('A new manual entry has an explicit cancel action. After cancel the dropdown switches normally',async t=>{
  const h=await ready(t);
  editor(h).open=true;
  await change(h,note(h),'Nur Entwurf');
  await h.click('Abbrechen');
  assert.equal(note(h).value,'');
  await change(h,top(h),'other');
  assert.equal(h.navigations.length,1);
  assert.equal(h.navigations[0].href.query.revier,'other');
  assert.equal(h.container.querySelector('[data-revier-switch-confirm]'),null);
  await h.act(()=>h.navigations[0].resolve(true));
});

// Use local wall-clock times across midnight. No dependency on the test host's timezone.
const firstMinute = '2026-11-06T23:58', nextMinute = '2026-11-07T06:17';
const atMinute = (h, value) => h.setNow(new Date(value + ':42').getTime());
const observed = h => editor(h).querySelector('input[type="datetime-local"]');
const entryRow = (h, label) => rows(h).find(row => row.querySelector('button[aria-label="' + label + ' bearbeiten"]'));
async function toggleDetails(h, details = editor(h)) {
  await h.act(async () => {
    const toggled = new Promise(resolve => details.addEventListener('toggle', resolve, { once: true }));
    const open = details.open;
    details.querySelector('summary').click();
    assert.equal(details.open, !open);
    await toggled;
  });
}
async function beginSighting(h) {
  atMinute(h, firstMinute);
  await toggleDetails(h);
  await change(h, editor(h).querySelector('select'), 'observation');
  assert.equal(observed(h).value, firstMinute);
}
async function recordSighting(h, label) {
  const form = editor(h).querySelector('form');
  const input = name => [...form.querySelectorAll('label')].find(el => el.textContent.trim().startsWith(name)).querySelector('input');
  await change(h, input('Wildart'), label);
  await change(h, input('Breitengrad'), '47.04');
  await change(h, input('Längengrad'), '8.55');
  assert.equal(form.checkValidity(), true);
  await h.act(() => form.querySelector('button[type=submit]').click());
  assert.equal(editor(h).open, false);
  return entryRow(h, label).querySelector('time').dateTime;
}
async function removeEntry(h, label) {
  const row = entryRow(h, label);
  await toggleDetails(h, row.querySelector('details'));
  await h.act(() => named(row, 'Aus Entwurf entfernen').click());
  assert.equal(entryRow(h, label), undefined);
}

for (const action of ['submit', 'cancel', 'close untouched']) {
  test('The next manual sighting starts at the new opening minute after ' + action, async t => {
    const h = await ready(t);
    await beginSighting(h);
    if (action === 'submit') {
      assert.equal(await recordSighting(h, 'Erste Sichtung'), new Date(firstMinute).toISOString());
    } else if (action === 'cancel') {
      await change(h, note(h), 'Verwerfen');
      await h.click('Abbrechen');
    } else await toggleDetails(h);
    assert.equal(editor(h).open, false);
    atMinute(h, nextMinute);
    await toggleDetails(h);
    assert.equal(observed(h).value, nextMinute);
    assert.equal(note(h).value, '');
    assert.equal(await recordSighting(h, 'Zweite Sichtung'), new Date(nextMinute).toISOString());
    assert.equal(puts(h).length, 0);
  });
}

test('A quick first note keeps both the opening minute and the input before the native toggle', async t => {
  const h = await ready(t);
  await beginSighting(h);
  await change(h, note(h), 'Verwerfen');
  await h.click('Abbrechen');
  atMinute(h, nextMinute);
  const details = editor(h);
  await h.act(async () => {
    const toggled = new Promise(resolve => details.addEventListener('toggle', resolve, { once: true }));
    details.querySelector('summary').click();
    atMinute(h, '2026-11-07T06:18');
    propsOf(note(h)).onChange({ target: { value: 'Erster Eintrag' } });
    await toggled;
  });
  assert.equal(note(h).value, 'Erster Eintrag');
  assert.equal(observed(h).value, nextMinute);
  assert.equal(puts(h).length, 0);
});

test('Native opening supplies a time once and a delayed toggle does not refresh it', async t => {
  const h = await ready(t);
  await beginSighting(h);
  await toggleDetails(h);
  atMinute(h, nextMinute);
  const details = editor(h);
  await h.act(async () => {
    const toggled = new Promise(resolve => details.addEventListener('toggle', resolve, { once: true }));
    details.open = true;
    await toggled;
  });
  assert.equal(observed(h).value, nextMinute);
  atMinute(h, '2026-11-07T06:20');
  await h.act(() => details.dispatchEvent(new h.dom.window.Event('toggle')));
  assert.equal(observed(h).value, nextMinute);
  assert.equal(puts(h).length, 0);
});

for (const status of [200, 503]) {
  test('Saving blocks opening a blank sighting until the isolated PUT finishes with ' + status, async t => {
    const h = await ready(t);
    await beginSighting(h);
    await recordSighting(h, 'Erste Sichtung');
    await h.click('Im Konto speichern');
    const [call] = puts(h);
    assert.ok(call);
    await h.act(() => editor(h).querySelector('summary').click());
    assert.equal(editor(h).open, false);
    await h.respond(call, status === 200 ? {
      settings: JSON.parse(call.options.body), revision: 4, accountKey: call.options.headers['X-Jagdlatein-Revier-Account'],
      deliveryReady: false, delivery: { message: 'No delivery in tests' },
    } : { message: 'Speichern fehlgeschlagen' }, status);
    assert.match(h.container.textContent, status === 200 ? /Dein Revier ist im Konto gespeichert/ : /Speichern fehlgeschlagen/);
    atMinute(h, nextMinute);
    await toggleDetails(h);
    assert.equal(observed(h).value, nextMinute);
    assert.equal(puts(h).length, 1);
  });
}

test('A new route in the same territory closes an untouched sighting and retires the previous toggle', async t => {
  const h = await ready(t);
  await beginSighting(h);
  const previousToggle = propsOf(editor(h)).onToggle;
  await h.route({ ...query, q: 'other-context' });
  assert.equal(editor(h).open, false);
  atMinute(h, nextMinute);
  await toggleDetails(h);
  assert.equal(observed(h).value, nextMinute);
  atMinute(h, '2026-11-07T06:42');
  const current = editor(h);
  await h.act(() => previousToggle({ currentTarget: current, target: current }));
  assert.equal(current.open, true);
  assert.equal(observed(h).value, nextMinute);
  assert.equal(puts(h).length, 0);
});

test('Reopening an edit preserves the original instant including milliseconds, then the next observation starts fresh', async t => {
  const original = area(), local = '2026-11-04T11:36';
  const instant = new Date(local + ':45.123').toISOString();
  original.observations.find(row => row.species === 'Reh').observedAt = instant;
  const h = await fixture(t, { main: true, google: false, initial: { observationSpecies },
    query: { ...query }, value: settings({ territories: [original, other()] }) });
  atMinute(h, firstMinute);
  await h.click('Reh bearbeiten');
  await toggleDetails(h);
  await toggleDetails(h);
  assert.equal(observed(h).value, local);
  await change(h, note(h), 'Nur Kommentar geändert');
  await h.click('Änderung übernehmen');
  assert.equal(editor(h).open, false);
  assert.equal(entryRow(h, 'Reh').querySelector('time').dateTime, instant);
  assert.match(entryRow(h, 'Reh').textContent, /Nur Kommentar geändert/);
  atMinute(h, nextMinute);
  await toggleDetails(h);
  assert.equal(observed(h).value, nextMinute);
  assert.equal(puts(h).length, 0);
});

test('Only removal of the edited record closes the editor, even with an identical facility ID', async t => {
  const h = await ready(t);
  atMinute(h, firstMinute);
  await h.click('Reh bearbeiten');
  const before = observed(h).value;
  await removeEntry(h, 'Kamera Süd');
  assert.equal(editor(h).open, true);
  assert.equal(observed(h).value, before);
  await removeEntry(h, 'Reh');
  assert.equal(editor(h).open, false);
  atMinute(h, nextMinute);
  await toggleDetails(h);
  assert.equal(observed(h).value, nextMinute);
  assert.equal(note(h).value, '');
  assert.equal(puts(h).length, 0);
});

test('Resuming a started sighting preserves its initial, manually chosen and deliberately cleared time', async t => {
  const h = await ready(t);
  await beginSighting(h);
  await change(h, note(h), 'Weiterschreiben');
  for (const value of [firstMinute, '2026-11-02T15:19', '']) {
    if (value !== firstMinute) await change(h, observed(h), value);
    await toggleDetails(h);
    atMinute(h, nextMinute);
    if (value === '') {
      await removeEntry(h, 'Fuchs');
      assert.equal(editor(h).open, false);
    }
    await toggleDetails(h);
    assert.equal(observed(h).value, value);
    assert.equal(note(h).value, 'Weiterschreiben');
  }
  assert.equal(observed(h).validity.valueMissing, true);
  assert.equal(puts(h).length, 0);
});

test('A record remains editable after search, with facility and observation sharing an id',async t=>{
  const h=await ready(t);
  await change(h,search(h),'Reh');
  await h.click('Reh bearbeiten');
  await change(h,note(h),'Anderer Kommentar');
  await h.act(()=>editor(h).querySelector('form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(editor(h).open,false);
  assert.match(rows(h)[0].textContent,/Anderer Kommentar/);
  await h.click('Alle anzeigen');
  assert.doesNotMatch(rows(h)[1].textContent,/Anderer Kommentar/);
  assert.equal(puts(h).length,0);
});

test('Switching territory resets the query and blocks previous filter and edit callbacks, including after unmount',async t=>{
  const h=await ready(t);
  await change(h,search(h),'sued');
  const oldInput=propsOf(search(h)).onChange;
  const edit=propsOf(named(rows(h)[0],'Bearbeiten')).onClick;
  const invoke=()=>{oldInput({target:{value:'geheim'}});edit()};
  await h.route({...query,revier:'other'},invoke);
  assert.equal(search(h).value,'');
  assert.equal(editor(h).open,false);
  assert.equal(rows(h).length,1);
  assert.match(rows(h)[0].textContent,/Zweite Sichtung/);
  await h.route(query);
  await h.act(invoke);
  assert.equal(search(h).value,'');
  assert.equal(rows(h).length,7);
  await h.unmount();
  await h.act(invoke);
  assert.equal(puts(h).length,0);
});

test('Two grouped facilities each have a local radius with three most recent sightings and no other territory data', async t=>{
  const h=await fixture(t,{main:true,value:settings({territories:[area(),other()]})}), calls=h.calls.length;
  const group=h.google.markers.find(x=>x.role==='cluster');
  assert.ok(group);
  await h.act(()=>h.google.onMarker(group.key));
  const panels=[...h.container.querySelectorAll('[data-nearby-sightings]')];
  assert.equal(panels.length,2);
  const panel=panels[1];
  await h.act(()=>{panel.open=true;panel.dispatchEvent(new h.dom.window.Event('toggle'))});
  assert.equal(panel.querySelectorAll('time').length,3);
  assert.match(panel.textContent,/4 Sichtungen · Luftlinie · letzte 3/);
  assert.match(panel.textContent,/Reh.*Am gleichen Punkt.*Dachs.*Hase/);
  assert.doesNotMatch(panel.textContent,/Zweite Sichtung|Gämse|Fuchs/);
  assert.equal(panels[0].querySelector('time'),null);
  await h.act(()=>named(panel,'100 m').click());
  assert.equal(panel.querySelectorAll('time').length,1);
  await h.act(()=>named(panel,'1 km').click());
  assert.match(panel.textContent,/5 Sichtungen/);
  assert.equal(h.calls.length,calls);
  assert.equal(h.navigations.length,0);
  assert.equal(puts(h).length,0);
});

test('The map does not reveal sightings for a hidden layer or a territory without observations', async t=>{
  const h=await fixture(t,{main:true,value:settings({territories:[area(),own({id:'empty',name:'Wiese'})]})});
  await h.click('Kartenwerkzeuge');
  const toggle=h.container.querySelector('[data-revier-layer="observations"] input');
  assert.equal(toggle.checked,true);
  await h.act(()=>toggle.click());
  assert.equal(toggle.checked,false);
  await h.click('Kartenwerkzeuge schliessen');
  const select = () => h.act(()=>h.google.onMarker(h.google.markers.find(x=>x.role==='cluster'||x.role==='facility').key));
  await select();
  assert.ok(h.container.querySelector('[data-revier-sighting-here]'));
  assert.equal(h.container.querySelector('[data-nearby-sightings]'),null);
  await h.route({revier:'empty'});
  await select();
  assert.ok(h.container.querySelector('[data-revier-sighting-here]'));
  assert.equal(h.container.querySelector('[data-nearby-sightings]'),null);
  assert.equal(puts(h).length,0);
});

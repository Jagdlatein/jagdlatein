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
const { fixture, own, settings, propsOf, puts, top } = new Function('require', realPage +
  '\nreturn { fixture, own, settings, propsOf, puts, top };')(createRequire(filename));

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

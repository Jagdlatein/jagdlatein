// Real, checked public archive. React, GPS, network, account and map provider
// run against isolated doubles. No device, live API or location access.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = createLoader();
const { SG_ARCHIVE, stGallenMunicipalities } = load('lib/revier-stgallen-municipalities.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { parseOfficialBoundaries } = load('lib/revier-boundaries-server.js');
const { createRevierMapBoundaryResponse } = load('lib/revier-map-boundaries.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const source = getRevierBoundarySource('CH', 'SG');
const archive = load('data/geodata/sg-jagdreviere-20240819.json');
const original = parseOfficialBoundaries(archive, '2026-12-30T11:00:00.000Z', source);
const body = createRevierMapBoundaryResponse(original, { country:'CH', region:'SG' });
const rows = territorySearchRows(original, []);
const find = (query, haystack = rows) => matchRevierTerritories(haystack, query);
const ids = hits => hits.map(row => Number(row.entry.id)).sort((a,b) => a-b);
const valens = body.entries.find(item => item.id === '56');

test('Each SG archive identity carries its original municipality attribute, independent of order', () => {
  assert.equal(source.id, SG_ARCHIVE);
  assert.equal(original.entries.length, 188);
  assert.equal(rows.length, 144);
  const fields = {}, towns = new Set();
  for (const entry of original.entries.slice().reverse()) {
    const names = stGallenMunicipalities(source.id, entry);
    if (entry.kind !== 'territory') { assert.equal(names, null); continue; }
    fields[entry.id] = names.join(', ');
    for (const name of names) towns.add(name);
    assert.equal(stGallenMunicipalities('unrelated', entry), null);
    assert.equal(stGallenMunicipalities(source.id, { ...entry, name: entry.name+'?' }), null);
    assert.equal(stGallenMunicipalities(source.id, { ...entry, kind: 'special-area' }), null);
    assert.ok(find(entry.name).some(row => row.entry === entry), entry.name);
    assert.deepEqual(ids(find('Nr. ' + entry.id)), [Number(entry.id)]);
  }
  // Independent pyshp extraction of R_NR → GEMEINDE from JR_REVIER_F.dbf.
  assert.equal(createHash('sha256').update(JSON.stringify(fields)).digest('hex'), '752d5eb4181f22461be05e17c8830c92b8304380eb1a331b9be00dac03533830');
  assert.equal(towns.size, 74);
  assert.equal(rows.flatMap(row => row.municipalities).length, 150);
  for (const town of towns) {
    const expected = ids(rows.filter(row => row.municipalities.includes(town)));
    assert.deepEqual(ids(find(town)), expected, town);
    assert.deepEqual(ids(find('Gemeinde ' + town)), expected, town);
    for (const id of expected) assert.deepEqual(ids(find(town + ' Nr. ' + id)), [id], town);
  }
});

test('Exact SG municipalities stay separate from partial names, stored aliases and protected areas', () => {
  const extra = { country:'CH', region:'SG', name:'Wil', boundarySource:{ sourceId:source.id, featureId:'56' } };
  assert.deepEqual(ids(find('Wil', territorySearchRows(original,[extra]))), [138,139]);
  for (const q of ['St. Gallen','StGallen','Sankt Gallen']) assert.deepEqual(ids(find(q)), [1,2,3]);
  assert.deepEqual(ids(find('Berg')), [9]);
  assert.deepEqual(ids(find('Steinach')), [7,9]);
  assert.deepEqual(ids(find('Au')), [16]);
  for (const term of ['41 Au', 'Au 41', 'St. Gallen 98', 'Wil 5', 'Au 41 Alvier', 'Alvier Au Nr. 41']) assert.deepEqual(ids(find(term)), [], term);
  assert.deepEqual(ids(find('Pfaefers 56')), [56]);
  assert.deepEqual(ids(find('Wartau 41 Alvier')), [41]);
  assert.deepEqual(ids(find('Wildhaus-Alt Sankt Johann')), [99,100,101,102]);
  assert.equal(find('Waldkirch')[0].entry.name, 'Waldkirch');
  assert.deepEqual(ids(find('St. Gallenkappel')), [98]);
  assert.deepEqual(ids(find('Pfaefers')), [50,51,52,53,54,55,56,57,58,59,60]);
  assert.deepEqual(ids(find('Wartau Nr. 41')), [41]);
  assert.deepEqual(ids(find('Nr. 41 Pfäfers')), []);
  assert.deepEqual(ids(find('Pfäfers Valens')), [56]);
  assert.deepEqual(ids(find('Nr. 204')), []);
  assert.deepEqual(ids(find('Gamsberg-Nord')), []);
  assert.deepEqual(ids(find('Nr. 41')), [41]);
  assert.ok(ids(find('41')).includes(141), 'unqualified partial number still searchable');
});

async function setup(t, google = false, territories = []) {
  const chosen = [], reads = [];
  const h = await fixture(t, {
    componentName:'components/RevierTerritoryChoice.js',
    ...(google ? {} : { configuration:{enabled:'false'} }),
    initial:{ territory:null, territories, onChoose(value) { chosen.push(value); return true; } }
  });
  globalThis.fetch = async (raw, options) => {
    const url = new URL(raw, 'https://example.invalid');
    assert.equal(url.origin + url.pathname, 'https://example.invalid/api/revier/boundaries');
    assert.equal(options.method || 'GET', 'GET');
    assert.deepEqual(Object.fromEntries(url.searchParams), { country:'CH', region:'SG', mode:'map' });
    reads.push(raw);
    const header='X-Jagdlatein-Boundary-Transport';
    assert.equal(new Headers(options.headers).get(header), 'json-stream-v1');
    const bytes=Buffer.from(JSON.stringify({ ...body, accountKey:h.props.accountKey }));
    const stream=new ReadableStream({start(controller) {
      for(let i=0;i<bytes.length;i+=65536) controller.enqueue(bytes.subarray(i,i+65536));
      controller.close();
    }});
    return new Response(stream, { headers:{ 'Content-Type':'application/json', [header]:'json-stream-v1' } });
  };
  const one = selector => h.container.querySelector(selector);
  const selector = one('[aria-label="Region wählen"]');
  const select = value => h.act(() => { selector.value = value; selector.dispatchEvent(new h.window.Event('change',{bubbles:true})); });
  await select(SG_ARCHIVE);
  const input = one('input[aria-label="Revier suchen"]'), panel = input.closest('details');
  if (google) await h.finish();
  const open = async () => {
    if (!panel.open) await h.act(() => panel.querySelector('summary').click());
    assert.ok(panel.open);
  };
  const type = value => h.act(() => propsOf(input).onChange({target:{value}}));
  const pins = () => [...h.container.querySelectorAll('[data-revier-search-hit=true]')].map(n=>n.querySelector('title').textContent).sort();
  const results = () => [...panel.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li')];
  const preview = name => results().find(n=>n.querySelector('strong').textContent===name)?.querySelector('[data-revier-preview-one]');
  await open();
  const end = performance.now() + 15000;
  while (!results().length && !one('[role=alert]') && performance.now() < end) await h.act();
  assert.equal(results().length,144, panel.textContent.slice(0,420) + ' / ' + one('[role=alert]')?.textContent + ' / ' + reads.length);
  return {h,input,panel,select,selector,type,open,pins,results,preview,chosen,reads};
}

test('SG shortcuts show all official municipalities including joint entries and filter without using aliases', async t => {
  const { municipalityMapChoices } = load('lib/revier-territory-search.js');
  const choices = municipalityMapChoices(rows, '');
  assert.equal(choices.length, 74);
  for (const { town, entries } of choices) {
    assert.deepEqual(entries.map(e => e.id).sort(), find(town).filter(row => row.entry.status === 'ready').map(r => r.entry.id).sort(), town);
  }
  const copy = { country:'CH', region:'SG', name:'Zuzwil', boundarySource:{ sourceId:source.id, featureId:'138' } };
  assert.deepEqual(ids(find('Wil, Zuzwil', territorySearchRows(original, [copy]))), [139]);
  assert.deepEqual(ids(find('Zuzwil/Wil', territorySearchRows(original, [copy]))), [139]);
  const { h, input, type, panel, open, pins, chosen, reads } = await setup(t, false, [copy]);
  const buttons = () => [...panel.querySelectorAll('[data-revier-town-strip] button')];
  assert.equal(buttons().length, 74);
  const au = buttons().find(button => button.querySelector('span').textContent === 'Au');
  assert.equal(au.getAttribute('aria-label'), 'Au · 1 Umriss auf Karte zeigen');
  const old = propsOf(au).onClick;
  await type('Pfae');
  assert.deepEqual(buttons().map(b => b.querySelector('span').textContent), ['Pfäfers']);
  await h.act(old);
  assert.ok(panel.open);
  await h.act(() => buttons()[0].click());
  assert.equal(input.value, 'Pfäfers');
  assert.deepEqual(pins(), find('Pfäfers').map(row => row.entry.name).sort());
  await open();
  assert.equal(buttons().length,0);
  await type('');
  await h.act(() => buttons().find(b => b.querySelector('span').textContent === 'Wil').click());
  assert.deepEqual(pins(), find('Wil').map(r => r.entry.name).sort());
  assert.equal(chosen.length + h.location.length + h.requests.length, 0);
  assert.equal(reads.length, 1);
});

test('SG number lookup keeps a personal alias visible without highlighting a different district', async t => {
  const copy = { country:'CH', region:'SG', name:'41', boundarySource:{ sourceId:source.id, featureId:'56' } };
  const { h, type, panel, pins, results, chosen, open } = await setup(t, false, [copy]);
  for (const text of ['Nr. 41', '«Nr. 41»', 'Nr. 41.']) {
    await open();
    await type(text);
    assert.deepEqual(results().map(r => r.querySelector('strong').textContent), ['Alvier', 'Valens']);
    const show = panel.querySelector('[data-revier-search-map]');
    assert.match(show.textContent, /1 Treffer/);
    await h.act(() => show.click());
    assert.deepEqual(pins(), ['Alvier']);
  }
  await open();
  await type('41');
  assert.ok(results().length > 2, 'Partial hits and the private alias stay in the list');
  await h.act(() => panel.querySelector('[data-revier-search-map]').click());
  assert.deepEqual(pins(), ['Alvier']);
  assert.equal(chosen.length, 0);
});

test('SG Enter shows the eleven outlines, an individual preview frames Valens without creating a copy', async t => {
  const {h,input,panel,type,open,pins,results,preview,chosen,reads} = await setup(t);
  assert.match(input.placeholder,/Gemeinde/);
  assert.match(panel.textContent,/Kanton St.Gallen/);
  assert.match(panel.textContent,/CC BY 4.0/);
  await type('Pfaefers');
  assert.equal(results().length,11);
  assert.match(preview('Valens').parentElement.textContent,/Nr. 56 · Pfäfers/);
  await h.act(() => input.dispatchEvent(new h.window.KeyboardEvent('keydown',{bubbles:true,key:'Enter'})));
  assert.equal(panel.open,false);
  assert.deepEqual(pins(),find('Pfäfers').map(row=>row.entry.name).sort());
  await open();
  const action=propsOf(preview('Valens')).onClick;
  await h.act(() => { action(); action(); });
  assert.equal(panel.open,false);
  assert.deepEqual(pins(),['Valens']);
  await open();
  assert.equal(input.value,'Pfaefers');
  await h.act(action);
  assert.ok(panel.open);
  assert.equal(chosen.length,0);
  await h.click('Revier Valens öffnen');
  assert.equal(chosen.length,1);
  assert.equal(chosen[0].entry.id,'56');
  assert.equal(reads.length,1);
  assert.equal(h.location.length + h.requests.length,0);
});

test('A private copy cannot leak its name or custom boundary into an official Google preview', async t => {
  const edited = {type:'Polygon',coordinates:[[[9.11,47.12],[9.12,47.12],[9.12,47.13],[9.11,47.12]]]};
  const copies = ['A','B'].map(id => ({ id, name:'Lokal '+id, country:'CH',region:'SG',
    boundary: edited, boundarySource:{...valens.boundarySource,changed:true} }));
  const {h,panel,type,open,preview,chosen,reads} = await setup(t,true,copies);
  await type('Pfäfers');
  const button=preview('Valens');
  assert.ok(button.parentElement.querySelector('button').disabled);
  assert.equal(button.disabled,false);
  await h.act(()=>button.click());
  const layer=h.sdk.layers.at(-1);
  const selected=()=>[...layer.features.values()].filter(item=>layer.style(item).strokeColor==='#ffd45d');
  assert.equal(selected().length,1);
  // At detail zoom the camera culls distant outlines. Neighbours remain selectable.
  assert.ok(layer.features.size > 1 && layer.features.size < 188);
  assert.notDeepEqual(selected()[0].data.geometry.coordinates,edited.coordinates);
  assert.deepEqual(selected()[0].data.geometry.coordinates,valens.boundary.coordinates);
  for(const item of layer.features.values()) assert.doesNotMatch(JSON.stringify(item.data.properties),/Valens|Pfäfers|Lokal|GEMEINDE/i);
  await h.click('Region anzeigen');
  assert.equal(selected().length,0);
  assert.equal(layer.features.size,188);
  await open();
  await type('Steinach');
  await h.act(()=>panel.querySelector('[data-revier-search-map]').click());
  assert.equal(selected().length,2);
  assert.equal(reads.length,1);
  assert.equal(chosen.length+h.location.length,0);
});

test('No Enter during composition, repeat or empty searches and no replay of stale preview actions', async t => {
  const {h,panel,input,select,selector,type,open,pins,preview,chosen}=await setup(t);
  function enter(options = {}) {
    const e=new h.window.KeyboardEvent('keydown',{bubbles:true,key:'Enter',...options});
    input.dispatchEvent(e);
  }
  await h.act(()=>enter());
  await type('Nr. 204');
  await h.act(()=>enter());
  await type('41');
  await h.act(()=>{enter({repeat:true});enter({isComposing:true});});
  assert.ok(panel.open);
  const old=propsOf(preview('Alvier')).onClick, key=propsOf(input).onKeyDown;
  const stale=()=>{ old(); key({key:'Enter',currentTarget:input,preventDefault(){}}); };
  await h.act(()=>{ propsOf(input).onChange({target:{value:'Pfaefers'}});stale(); });
  assert.ok(panel.open);
  const current=propsOf(preview('Valens')).onClick;
  await h.act(()=>panel.querySelector('summary').click());
  await open();
  await h.act(current);
  assert.ok(panel.open);
  const regionAction=propsOf(preview('Valens')).onClick;
  const unsupported=[...selector.options].find(o=>o.value && o.textContent.includes('Hamburg'));
  await select(unsupported.value);
  await h.act(()=>{stale();current();regionAction();});
  assert.equal(pins().length+chosen.length,0);
  await h.unmount();
  await h.act(()=>{stale();current();regionAction();});
  assert.equal(chosen.length,0);
});

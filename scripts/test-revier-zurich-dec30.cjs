// Real ZH 84.1 identity register with small synthetic polygons. No external traffic or GPS.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = require('./helpers/project-module.cjs').createLoader();
const rows = require('../lib/revier-zurich-catalogue.json');
const { ZURICH, ZURICH_DISTRICTS, matchesZurichEntry } = load('lib/revier-zurich-catalogue.js');
const api = load('lib/revier-boundaries-server.js');
const map = load('lib/revier-map-boundaries.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { territorySearchRows, matchRevierTerritories, zurichMapChoices } = load('lib/revier-territory-search.js');
const ch = { country: 'CH', region: 'ZH' };
const accountKey = '11111111-1111-4111-8111-111111111111';
const stamp = '2026-12-30T09:00:00.000Z';
const codes = ['','Amt','Pfannenstiel','Oberland','Weinland','Unterland'];
const counts = [25,19,36,38,42];
const referenceIds = ['259','911','913','914','915','916','917','919','920','941','946'];

function collection() {
  const features = rows.map(([id,name,code], i) => {
    const x = 8.3 + (i % 20) * 0.018, y = 47.2 + Math.floor(i / 20) * 0.02;
    const geometry = { type: 'Polygon', coordinates: [[[x,y],[x+0.014,y],[x+0.014,y+0.015],[x,y+0.015],[x,y]]] };
    return { type: 'Feature', properties: { revnr: Number(id), reviername: name, jagdbeznr: code, jagdbezirk: codes[code] },
      geometry: id === '181' ? { type: 'Point', coordinates: [x,y] } : geometry };
  });
  return { type:'FeatureCollection', numberMatched: features.length, features };
}
const parsed = api.parseOfficialBoundaries(collection(), stamp);
const body = map.createRevierMapBoundaryResponse(parsed, ch);
const project = data => map.normalizeRevierMapBoundaries({ ...data, accountKey }, { ...ch, accountKey });
const dataset = project(body);
const options = data => ({ useCache: false, now: () => Date.parse(stamp), fetcher: async url => {
  const u = new URL(url);
  assert.equal(u.origin + u.pathname,'https://maps.zh.ch/wfs/OGDZHWFS');
  assert.equal(u.searchParams.get('PROPERTYNAME'),'revnr,reviername,jagdbeznr,jagdbezirk,geometry');
  return Response.json(data);
} });

test('ZH 84.1 uses the checked identity set and all five districts, with eleven separate reference outlines', () => {
  assert.equal(ZURICH, 'ch-zh-jagdreviere-20261203');
  assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'), '76e6807e6d3a08b76d87863e6955a0e7a3beb3935a3e9d8c51be54a0901b566f');
  assert.deepEqual(ZURICH_DISTRICTS,codes.slice(1));
  assert.equal(dataset.source.datasetDate,'2026-12-03');
  assert.equal(dataset.entries.length,172);
  assert.deepEqual(dataset.entries.filter(entry => entry.kind === 'reference-area').map(e => e.id).sort(),referenceIds);
  assert.deepEqual(dataset.entries.filter(entry => entry.status === 'unsupported').map(e => e.id),['181']);
  assert.equal(dataset.completeness.territories,161);
  assert.equal(dataset.completeness.protectedAreas,0);
  assert.equal(dataset.completeness.referenceAreas,11);
  assert.equal(dataset.completeness.ready,171);
  assert.doesNotMatch(dataset.message,/Banngebiet/);
  assert.equal(matchesZurichEntry({id:'212121',name:'x'}),false);
});

test('ZH provider drift, wrong grouping, partial response or unexpected repair cannot silently change membership', async () => {
  for (const field of [{revnr:'1'}, {reviername:'Aesch '}, {jagdbeznr:2}, {jagdbezirk:'Unterland'}, {other:0}]) {
    const raw = collection();
    Object.assign(raw.features[0].properties,field);
    assert.throws(() => api.parseOfficialBoundaries(raw,stamp));
  }
  const raw = collection();
  raw.features.find(f => f.properties.revnr === 181).geometry = raw.features[0].geometry;
  assert.throws(() => api.parseOfficialBoundaries(raw,stamp));
  const short = collection();
  short.features.pop(); short.numberMatched--;
  await assert.rejects(api.fetchOfficialBoundaries(options(short)));
  assert.equal((await api.getOfficialBoundaryResponse({...ch,id:'1'},options(collection()))).entry.name,'Aesch');
  for (const id of ['181', ...referenceIds]) await assert.rejects(api.getOfficialBoundaryResponse({...ch,id},options(collection())),
    e => e.status === 422 && e.code === (id === '181' ? 'REVIER_BOUNDARY_UNSUPPORTED' : 'REVIER_BOUNDARY_REFERENCE'));
});

test('ZH client and Google overlay reject changed roles, spoofed names and disabled outline 181', () => {
  for (const [id,kind] of [['259','territory'],['1','reference-area']]) {
    const altered = structuredClone(body);
    const item = altered.entries.find(entry => entry.id === id);
    item.kind = kind;
    const delta = kind === 'territory' ? 1 : -1;
    altered.completeness.territories += delta; altered.completeness.referenceAreas -= delta;
    assert.equal(project(altered),null);
    const shape = { key:'official:' + ZURICH + ':' + id, geometry:item.boundary };
    assert.throws(() => createRevierGoogleFeatures([{...shape,role:delta === 1 ? 'official' : 'reference'}]));
    assert.doesNotThrow(() => createRevierGoogleFeatures([{...shape,role:delta === 1 ? 'reference' : 'official'}]));
    assert.throws(() => createRevierGoogleFeatures([{...shape,key:'official:' + ZURICH + ':181',role:'official'}]));
  }
  const spoof = structuredClone(body);
  spoof.entries[0].name = 'Erfunden'; assert.equal(project(spoof),null);
});

test('ZH exact revnr, Jagdbezirk and saved aliases stay distinct, including reserved areas and non-drawable hits', () => {
  const search = territorySearchRows(dataset, [{...ch,name:'Flughafen',boundarySource:{sourceId:ZURICH,featureId:'2'}}]);
  const ids = value => matchRevierTerritories(search, value).map(row => row.entry.id);
  assert.equal(search.length,161);
  const groups = zurichMapChoices(search,'');
  assert.deepEqual(groups.map(o => o.entries.length),counts);
  assert.deepEqual(groups.map(o => o.title),codes.slice(1));
  assert.equal(new Set(groups.flatMap(o => o.entries.map(e => e.id))).size,160);
  for (const [id,name,code] of rows) {
    assert.deepEqual(ids(id),code ? [id] : []);
    if (!code) assert.deepEqual(ids(name),[]);
  }
  const privateRows = territorySearchRows(dataset, [{...ch,name:'Mein Wald 7',boundarySource:{sourceId:ZURICH,featureId:'2'}}]);
  assert.deepEqual(matchRevierTerritories(privateRows,'Mein Wald 7').map(row => row.entry.id),['2']);
  const cabin = territorySearchRows(dataset,[{...ch,name:'Talhütte',boundarySource:{sourceId:ZURICH,featureId:'1'}}]);
  assert.deepEqual(matchRevierTerritories(cabin,'talhuette 1').map(row => row.entry.id),['1']);
  assert.deepEqual(matchRevierTerritories(cabin,'talhuette 2'),[]);
  assert.deepEqual(ids('Flughafen 2'),[]);
  assert.deepEqual(ids('Aesch · Nr. 2'),[]);
  const conflict = territorySearchRows(dataset,[{...ch,name:'Aesch',boundarySource:{sourceId:ZURICH,featureId:'2'}}]);
  assert.deepEqual(matchRevierTerritories(conflict,'Aesch · Nr. 2'),[]);
  assert.deepEqual(matchRevierTerritories(conflict,'Aesch 1').map(row => row.entry.id),['1']);
  for (const term of ['1','Nr. 1','Nummer 1','Revier 1','Aesch','Aesch · Nr. 1']) assert.deepEqual(ids(term),['1']);
  for (const term of ['.1','-1','+1','01','1.0','1 7','Bezirk 0','Jagdbezirk 6','Nr. 919','99999']) assert.deepEqual(ids(term),[]);
  for (const [i,group] of groups.entries()) {
    const valid = rows.filter(r => r[2] === i+1).map(r => r[0]).sort();
    for (const q of [group.title,group.town,'Bezirk '+(i+1)]) assert.deepEqual(ids(q).sort(),valid);
    assert.deepEqual(group.entries.map(e => e.id).sort(),valid.filter(id => id !== '181'));
  }
});

test('ZH mobile chooser highlights each group in one tap and retains 171 outlines without saving or requesting location', async t => {
  const chosen = [], attempts = [];
  const h = await fixture(t,{componentName:'components/RevierTerritoryChoice.js',
    initial:{territory:null,territories:[],onChoose(value){chosen.push(value);return true;}}});
  globalThis.fetch = async raw => {
    const url = new URL(raw,'https://example.invalid');
    attempts.push(url.pathname);
    assert.equal(url.searchParams.get('region'),'ZH');
    assert.equal(url.searchParams.get('mode'),'map');
    return Response.json({...body,accountKey:h.props.accountKey});
  };
  const find = selector => h.container.querySelector(selector);
  const select = find('[aria-label="Region wählen"]');
  await h.act(() => { select.value = ZURICH; select.dispatchEvent(new h.window.Event('change',{bubbles:true})); });
  await h.finish();
  const input = find('input[aria-label="Revier suchen"]');
  assert.ok(input,h.container.textContent.slice(-420));
  const panel = input.closest('details'), layer = h.sdk.layers.at(-1);
  const type = async value => {
    if (!panel.open) await h.act(() => panel.querySelector('summary').click());
    await h.act(() => propsOf(input).onChange({target:{value}}));
  };
  const buttons = () => [...panel.querySelectorAll('[data-revier-zh-districts] button')];
  const highlighted = () => [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  assert.equal(layer.features.size,171);
  for (const [i,n] of counts.entries()) {
    await type('');
    assert.equal(buttons().length,5);
    assert.equal(buttons()[i].getAttribute('aria-label'),'Jagdbezirk '+codes[i+1]+' · '+n+' Umrisse auf Karte zeigen');
    await h.act(() => buttons()[i].click());
    assert.equal(panel.open,false);
    assert.equal(input.value,'Jagdbezirk '+codes[i+1]);
    assert.equal(find('[data-revier-hit-count]').textContent,n+' Treffer');
    assert.deepEqual(highlighted().map(f=>f.data.geometry),dataset.entries.filter(e=>e.boundary && rows.some(r=>r[0]===e.id && r[2]===i+1)).map(e=>e.boundary));
    await h.click('Region anzeigen');
    assert.equal(highlighted().length,0);
  }
  await type('181');
  assert.equal(find('[data-revier-search-map]'),null);
  await type('Flughafen');
  assert.equal(panel.querySelector('li'),null);
  await type('Nr. 1');
  assert.match(panel.querySelector('li').textContent,/Aesch.*Nr. 1 · Jagdbezirk Amt/);
  await h.act(() => find('[data-revier-search-map]').click());
  assert.equal(highlighted().length,1);
  assert.deepEqual(attempts,['/api/revier/boundaries']);
  assert.equal(chosen.length + h.location.length + h.requests.length,0);
});

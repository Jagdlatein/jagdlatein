// Original public identities, synthetic polygons, isolated map and account doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = createLoader();
const { AMMERLAND_BOUNDARY_SOURCE_ID: id, AMMERLAND_TOWNS: towns, ammerlandTown } = load('lib/revier-ammerland.js');
const { parseOfficialBoundaries } = load('lib/revier-boundaries-server.js');
const { createRevierMapBoundaryResponse } = load('lib/revier-map-boundaries.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { WETTERAUKREIS } = load('lib/revier-regional-sources.js');
const roster = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-revier-german-boundary-integration.cjs'), 'utf8')
  .match(/const NI_IDENTITIES = (\[[\s\S]*?\]);/)[1]);
const profile = { country: 'DE', region: 'NI' };
const stamp = '2026-12-30T10:00:00.000Z';
const source = getRevierBoundarySource('DE', 'NI');
const counts = [11, 23, 16, 23, 34, 21];
const ready = [11, 21, 16, 23, 34, 21];
function catalogue() {
  const features = roster.map(([key, name, town, ring], i) => {
    const x = 7.8 + towns.indexOf(town) * 0.06 + i % 6 * .003;
    const y = 53.1 + Math.floor(i / 6) * .003;
    const coordinates = [[[x, y], [x+.001, y], [x+.001, y+.001], [x, y+.001], [x, y]]];
    return { type: 'Feature', id: key, properties: { Gemeinde: town, Jagdbezirk: name, Hegering: ring, Hektar: 1, Flaeche_qm: 10000 },
      geometry: { type: 'Polygon', coordinates: ['JAGDBEZIRKE_22','JAGDBEZIRKE_121'].includes(key) ? [] : coordinates } };
  });
  return parseOfficialBoundaries({ type: 'FeatureCollection', features: features.reverse() }, stamp, source, { count: 128 });
}
const parsed = catalogue();
const body = createRevierMapBoundaryResponse(parsed, profile);
const copy = (name, featureId, sourceId = id, region = 'NI') => ({ name, country: 'DE', region, boundarySource: { sourceId, featureId } });
const rows = territorySearchRows(parsed, [copy('Apen', '105'), copy('Waldhaus', '0')]);
const ids = query => matchRevierTerritories(rows, query).map(row => row.entry.id).sort();

test('Ammerland uses every reviewed municipality and original technical ID regardless of service order', () => {
  assert.equal(id, source.id);
  assert.equal(roster.length, 128);
  assert.equal(new Set(roster.map(entry => entry[0])).size, 128);
  assert.equal(body.completeness.ready, 126);
  assert.deepEqual(towns, ['Apen','Bad Zwischenahn','Edewecht','Rastede','Westerstede','Wiefelstede']);
  for (const [key,name,town] of roster) {
    const value = key.replace('JAGDBEZIRKE_', '');
    assert.equal(ammerlandTown(id, value), town);
    assert.deepEqual(ids('Objekt ' + value), [value]);
    assert.deepEqual(ids(town + ' · Objekt ' + value), [value]);
    assert.deepEqual(ids(key), [value]);
    assert.ok(ids(name).includes(value), 'Originalname ' + name + ' · Objekt ' + value);
  }
  for (const wrong of ['00','-1','128','__proto__','',0,null]) assert.equal(ammerlandTown(id, wrong), null);
  assert.equal(ammerlandTown('other', '0'), null);
  assert.deepEqual(ids('Objekt 01'), []);
  assert.deepEqual(ids('Objekt 128'), []);
  assert.equal(rows.find(row => row.entry.id === '105').entry.kind, 'territory');
});

test('Each town returns only its own IDs. Printed numbers, aliases and technical IDs stay distinct', () => {
  towns.forEach((town, i) => {
    const values = roster.filter(([, , value]) => value === town).map(([key]) => key.slice('JAGDBEZIRKE_'.length)).sort();
    assert.equal(values.length, counts[i]);
    assert.deepEqual(ids(town), values);
  });
  assert.deepEqual(ids('Nr. 1 Apen'), ['117', '2']);
  assert.deepEqual(ids('Wiefelstede Nummer 1a'), ['78']);
  assert.deepEqual(ids('Nr. 1'), ['104','117','123','2','53','7','80','85']);
  assert.deepEqual(ids('Objekt 1'), ['1']);
  assert.deepEqual(ids('Nr. 10/11 Rastede'), ['87']);
  assert.deepEqual(ids('Nr. 10/1'), []);
  assert.deepEqual(ids('Nr. 10/12'), []);
  assert.deepEqual(ids('Apen Objekt 105'), []);
  assert.deepEqual(ids('Waldhaus'), ['0']);
  assert.deepEqual(ids('Apen Godensholt'), ['0','1']);
  assert.deepEqual(ids('Apen Westerstede'), []);
});

test('Wetterau exact municipality labels and withheld numbers outrank a private alias for another district', () => {
  const source = { id: WETTERAUKREIS, country: 'DE', region: 'HE' };
  const entries = [{ id:'10_08', name:'10_08 · Gedern', kind:'territory', status:'unsupported' },
    { id:'08_10', name:'08_10 · Echzell', kind:'territory', status:'ready' }];
  const items = territorySearchRows({ entries, source }, [copy(entries[0].name, '08_10', source.id, 'HE')]);
  for (const q of ['10_08', '10_08 · Gedern', '10 08 gedern', 'Nr. 10_08 Gedern']) {
    assert.deepEqual(matchRevierTerritories(items, q).map(row => row.entry.id), ['10_08']);
  }
});

async function chooser(t, google = false) {
  const chosen = [], requests = [];
  const h = await fixture(t, {
    componentName: 'components/RevierTerritoryChoice.js',
    ...(google ? {} : { configuration: { enabled:'false' } }),
    initial: { territory: null, territories: [], onChoose(value) { chosen.push(value); return true; } }
  });
  const find = selector => h.container.querySelector(selector);
  globalThis.fetch = async (raw, options) => {
    const url = new URL(raw, 'https://example.invalid');
    assert.equal(url.origin + url.pathname, 'https://example.invalid/api/revier/boundaries');
    assert.deepEqual(Object.fromEntries(url.searchParams), { country: 'DE', region: 'NI', mode: 'map' });
    assert.equal(options.method || 'GET', 'GET');
    requests.push(raw);
    return Response.json({ ...body, accountKey: h.props.accountKey });
  };
  const region = find('[aria-label="Region wählen"]');
  const select = value => h.act(() => { region.value = value; region.dispatchEvent(new h.window.Event('change', { bubbles:true })); });
  await select(id);
  const panel = find('input[aria-label="Revier suchen"]').closest('details');
  const open = async () => {
    if (!panel.open) await h.act(() => panel.querySelector('summary').click());
    assert.ok(panel.open);
  };
  await open();
  if (google) await h.finish();
  const options = () => [...h.container.querySelectorAll('[data-revier-municipalities] button')];
  const end = performance.now() + 5000;
  while (!options().length && !find('[role=alert]') && performance.now() < end) await h.act();
  assert.equal(options().length, 6, h.container.textContent.slice(-480));
  return { h, panel, options, open, find, select, requests, chosen };
}

test('Six single taps frame the six sets of ready SVG outlines and keep the list in sync without adoption', async t => {
  const { h, panel, options, open, find, requests, chosen } = await chooser(t);
  for (const [i,town] of towns.entries()) {
    await open();
    if (i) await h.click('Suche leeren');
    const button = options()[i];
    assert.equal(button.getAttribute('aria-label'), town + ' · ' + ready[i] + ' Umrisse auf Karte zeigen');
    const action = propsOf(button).onClick;
    await h.act(() => { action(); action(); });
    assert.equal(panel.open, false);
    assert.equal(find('input[aria-label="Revier suchen"]').value, town);
    const hits = [...h.container.querySelectorAll('[data-revier-search-hit=true]')].map(node => node.querySelector('title').textContent).sort();
    assert.deepEqual(hits, rows.filter(row => row.town === town && row.entry.status === 'ready').map(row => row.entry.name).sort());
    await open();
    assert.equal(panel.querySelectorAll('li').length, counts[i]);
    assert.equal(panel.querySelectorAll('li button[aria-label^="Revier "]:enabled').length, ready[i]);
    assert.equal(panel.querySelectorAll('li button[data-revier-preview-one]:enabled').length, ready[i]);
    assert.equal(panel.querySelectorAll('li button:enabled').length, 2 * ready[i]);
    assert.equal(options().length, 0);
    await h.act(action);
    assert.ok(panel.open);
    if (town === 'Westerstede') assert.match(panel.textContent, /NSG im Namen/);
    if (town === 'Apen') assert.ok([...panel.querySelectorAll('li span')].some(node => node.textContent === 'Apen · Objekt 0'));
  }
  assert.equal(requests.length, 1);
  assert.equal(chosen.length + h.location.length + h.requests.length, 0);
  assert.equal(h.scripts().length, 0);
});

test('Google double shows only mappable Bad Zwischenahn hits, with original selection by name afterwards', async t => {
  const { h, panel, options, open, requests, chosen } = await chooser(t, true);
  await h.act(() => options()[1].click());
  assert.equal(panel.open, false);
  const layer = h.sdk.layers.at(-1);
  const hits = [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  assert.equal(hits.length, 21);
  for (const feature of hits) assert.doesNotMatch(JSON.stringify(feature.data.properties), /Zwischenahn|JAGDBEZIRKE|Gemeinde/);
  await open();
  const target = rows.find(row => row.town === 'Bad Zwischenahn' && row.entry.status === 'ready').entry;
  await h.click('Revier ' + target.name + ' öffnen');
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].entry.name, target.name);
  assert.equal(chosen[0].entry.id, target.id);
  assert.equal(chosen[0].entry.boundarySource.sourceId, id);
  assert.equal(requests.length, 1);
});

test('Typing, closing search, changing region and unmount all retire a retained town action', async t => {
  const { h, panel, options, open, select, chosen } = await chooser(t);
  const former = propsOf(options()[0]).onClick;
  await h.act(() => { propsOf(panel.querySelector('input[type=search]')).onChange({ target:{ value:'Westerstede' } }); former(); });
  assert.equal(panel.querySelector('input[type=search]').value, 'Westerstede');
  assert.ok(panel.open);
  await h.click('Suche leeren');
  const oldPanel = propsOf(options()[1]).onClick;
  await h.act(() => panel.querySelector('summary').click());
  await open();
  await h.act(oldPanel);
  assert.ok(panel.open);
  const oldSource = propsOf(options()[2]).onClick;
  const next = [...h.container.querySelector('[aria-label="Region wählen"]').options].find(i => i.textContent.includes('Hamburg'));
  await select(next.value);
  await h.act(oldSource);
  assert.equal(panel.isConnected, false);
  assert.equal(h.container.querySelectorAll('[data-revier-search-hit=true]').length, 0);
  assert.equal(options().length, 0);
  await h.unmount();
  await h.act(oldSource);
  assert.equal(chosen.length, 0);
});

test('The separate import selector groups the single existing Ammerland source without losing zero or withholding a valid outline', async t => {
  const imported = [];
  const h = await fixture(t, {
    componentName: 'components/RevierBoundaryPicker.js', configuration: { enabled:'false' },
    initial: { territory: { ...profile, id:'synthetic', name:'Test', facilities:[], observations:[], boundary:null },
      onSelect: (...args) => imported.push(args) }
  });
  const calls = [];
  globalThis.fetch = async (raw, options) => {
    const url = new URL(raw, 'https://example.invalid');
    assert.equal(url.origin + url.pathname, 'https://example.invalid/api/revier/boundaries');
    assert.equal(options.method || 'GET', 'GET');
    const key = url.searchParams.get('id');
    calls.push(key);
    const base = { source, accountKey:h.props.accountKey, available:true, fetchedAt:stamp, completeness:parsed.completeness };
    if (key === null) return Response.json({ ...base, entries:parsed.entries.map(({boundary, ...entry}) => entry), message:'Test' });
    assert.equal(key, '0');
    const entry = parsed.entries.find(item => item.id === key);
    return Response.json({ ...base, entry, boundarySource: { sourceId:id, featureId:key, fetchedAt:stamp, datasetDate:source.datasetDate, changed:false } });
  };
  const sources = h.container.querySelector('select[aria-label="Grenzdatensatz wählen"]');
  assert.equal(sources.options.length, 4);
  assert.deepEqual([...sources.options].map(option => option.textContent).sort(), [
    'Landkreis Ammerland', 'Landkreis Diepholz', 'Landkreis Nienburg/Weser', 'Landkreis Osterholz',
  ]);
  assert.equal(sources.value, id);
  await h.click('Verfügbare Reviere abrufen');
  const district = h.container.querySelector('select:not([aria-label="Grenzdatensatz wählen"])');
  assert.ok(district);
  const groups = [...district.querySelectorAll('optgroup')];
  assert.deepEqual(groups.map(g => g.label), towns);
  assert.deepEqual(groups.map(g => g.children.length), counts);
  assert.equal(district.options.length, 129);
  assert.deepEqual([...district.options].filter(item => item.disabled).map(item => item.value).sort(), ['121','22']);
  await h.act(() => propsOf(district).onChange({ target: { value: '0' } }));
  await h.click('Grenze zur Vorschau laden');
  assert.deepEqual(calls, [null,'0']);
  assert.equal(imported.length, 0);
  const apply = propsOf(h.button('Zur Importvorschau übernehmen')).onClick;
  await h.act(() => { apply(); apply(); });
  assert.equal(imported.length, 1);
  assert.equal(imported[0][2].featureId, '0');
  assert.equal(imported[0][1], parsed.entries.find(item => item.id === '0').name);
});

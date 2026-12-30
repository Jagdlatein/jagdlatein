'use strict';
// Genuine ReactDOM/StrictMode + Canvas/Google-adapter fixtures. All HTTP, SDK,
// accounts and geometries are synthetic; no provider or user data is accessed.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { openLegend } = require('./helpers/revier-legend.cjs');

function prefixFixture(filename, marker, names) {
  const file = path.join(__dirname, filename), source = fs.readFileSync(file, 'utf8'), end = source.indexOf(marker);
  assert.ok(end > 0 && !source.slice(0, end).includes('\ntest('), 'Reuse only the established isolated fixture prefix');
  const module = { exports: {} };
  new Function('require', 'module', 'exports', source.slice(0, end) + `\nmodule.exports = { ${names} };\n`)(createRequire(file), module, module.exports);
  return module.exports;
}
const picker = prefixFixture('test-revier-boundary-lifecycle.cjs', '\ntest(', 'fixture, propsOf');
const google = prefixFixture('test-revier-google-direct.cjs', '\nconst placeResult=', 'fixture, propsOf, territory');
const ACCOUNT = '11111111-1111-4111-8111-111111111111', STAMP = '2026-12-01T09:30:00.000Z';
const soName = 'Schongebiet Stadt Grenchen';
const ring = (x = 8, y = 47, size = .01) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const shape = (x = 8, y = 47) => ({ type: 'MultiPolygon', coordinates: [[ring(x,y)]] });
const soFeature = (nummer, aname, id, geometry = shape()) => ({ type: 'Feature', id: `ch.so.awjf.jagdreviere.${id}`, bbox: [7,46,9,48], properties: { nummer, aname }, geometry });
const rawSO = () => ({ type: 'FeatureCollection', bbox: [7,46,9,48], features: [soFeature(59, 'Seewen', 347), soFeature(90, soName, 287, shape(8.02))] });

function prepared(region = 'SO', raw = rawSO(), overrides = {}) {
  const load = createLoader(overrides), server = load('lib/revier-boundaries-server.js'), map = load('lib/revier-map-boundaries.js');
  const source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', region), profile = { country: 'CH', region };
  const confirmation = region === 'LU' ? { count: raw.features.length, objectIdFieldName: 'OBJECTID', objectIds: raw.features.map(item => item.properties.OBJECTID) } : region === 'SO' ? { count: raw.features.length } : null;
  const fetchedAt = region === 'ZH' ? '2026-12-03T16:00:00.000Z' : STAMP;
  const parsed = server.parseOfficialBoundaries(raw, fetchedAt, source, confirmation);
  const mapDTO = map.createRevierMapBoundaryResponse(parsed, profile);
  assert.ok(mapDTO);
  const authenticatedMap = { ...mapDTO, accountKey: ACCOUNT };
  assert.ok(map.normalizeRevierMapBoundaries(authenticatedMap, { ...profile, accountKey: ACCOUNT }));
  const catalogue = { accountKey: ACCOUNT, available: true, source, fetchedAt, completeness: parsed.completeness,
    entries: parsed.entries.map(({ boundary, ...entry }) => entry), message: mapDTO.message };
  const entry = parsed.entries.find(item => item.kind === 'territory');
  const detail = entry && { accountKey: ACCOUNT, available: true, source, fetchedAt, completeness: parsed.completeness,
    entry, boundarySource: { sourceId: source.id, featureId: entry.id, datasetDate: source.datasetDate, fetchedAt, changed: false } };
  return { load, server, source, map, profile, parsed, raw, mapDTO, authenticatedMap, catalogue, detail };
}

test('SO parser, map DTO and full KML retain exact multipart geometry, original number and free-use proof', () => {
  const original = rawSO();
  original.features[0].geometry = { type: 'MultiPolygon', coordinates: [[ring(), ring(8.002,47.002,.002)], [ring(8.04,47,.004)]] };
  const before = structuredClone(original), a = prepared('SO', original), entry = a.mapDTO.entries.find(item => item.id === '59');
  assert.deepEqual(original, before); assert.equal(entry.name, 'Seewen'); assert.equal(entry.kind, 'territory');
  assert.equal(entry.boundarySource.featureId, '59'); assert.deepEqual(entry.boundary, original.features[0].geometry);
  const core = a.load('lib/revier-core.js'), model = { id: 'synthetic-so', name: 'Synthetic SO', country: 'CH', region: 'SO', boundary: entry.boundary, boundarySource: entry.boundarySource, facilities: [], observations: [] };
  const kml = core.exportRevierKml(model), copy = core.importRevierKml(kml);
  assert.deepEqual(copy.boundary, original.features[0].geometry); assert.deepEqual(copy.boundarySource, entry.boundarySource);
  assert.match(kml, /Metadatenstand 2023-03-01/);
  assert.match(kml, /Nutzungsnachweis: https:\/\/opendata\.swiss\/terms-of-use#terms_open/);
  assert.match(kml, /Freie Nutzung/); assert.doesNotMatch(kml, /CC0|CC BY 4\.0/);
});

test('An original-named SO Schongebiet is a special area, and detail access rejects it despite supported geometry', async () => {
  const a = prepared(), special = a.mapDTO.entries.find(item => item.id === '90');
  assert.equal(special.kind, 'special-area'); assert.equal(special.name, soName); assert.equal(special.status, 'ready');
  assert.match(special.message, /genaue örtliche Regelung/); assert.doesNotMatch(special.message, /Banngebiet|Jagdverbot/);
  // Transport now requires the whole reviewed original catalogue. The small
  // parser fixtures above still isolate geometry and UI behaviour independently.
  const originalPairs = a.load('lib/revier-solothurn-catalogue.js').SO_ORIGINAL_CATALOGUE;
  assert.equal(originalPairs.length, 72);
  const transportRaw = { type: 'FeatureCollection', bbox: [7,46,9,48], features: originalPairs.map((item, index) => soFeature(item.number, item.name, index + 1000)) };
  const calls = [], fetcher = async (url, options) => {
    calls.push({ url, options });
    assert.ok(url.startsWith('https://geo.so.ch/api/wfs?'));
    return url.includes('RESULTTYPE=hits') ? new Response('<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs" numberOfFeatures="72"/>', { headers: { 'content-type': 'text/xml' } }) : Response.json(transportRaw, { headers: { 'content-type': 'application/vnd.geo+json' } });
  };
  await assert.rejects(a.server.getOfficialBoundaryResponse({ ...a.profile, id: '90' }, { fetcher, useCache: false, now: () => Date.parse(STAMP) }), { code: 'REVIER_BOUNDARY_PROTECTED', status: 422 });
  assert.equal(calls.length, 2); assert.ok(calls.every(item => item.options.redirect === 'error'));
});

test('Picker keeps the exact SO name in a separate disabled protection group and rejects direct protected events', async t => {
  const a = prepared(), h = await picker.fixture(t, { territory: { id: 'synthetic-so', country: 'CH', region: 'SO' } });
  Object.assign(h.catalog, a.catalogue); Object.assign(h.detail, a.detail);
  await h.catalogue();
  const select = h.dom.window.document.querySelector('select'), groups = [...select.querySelectorAll('optgroup')];
  assert.equal(groups.length, 2); assert.equal(groups[0].label, 'Reviere'); assert.equal(groups[1].label, 'Schutzflächen · keine Revierübernahme');
  const special = groups[1].querySelector('option[value="90"]'); assert.ok(special);
  assert.equal(special.disabled, true); assert.equal(special.textContent, `${soName} · Schongebiet laut Quelle`);
  assert.doesNotMatch(groups[1].textContent, /Banngebiet/);
  const change = picker.propsOf(select).onChange;
  await h.call(change, { target: { value: '90' } });
  assert.equal(select.value, ''); assert.equal(h.requests.length, 1); assert.equal(h.selected.length, 0);
  assert.equal([...h.dom.window.document.querySelectorAll('button')].some(node => node.textContent.includes('Grenze zur Vorschau')), false);
  await h.call(change, { target: { value: '59' } });
  const retainedLoad = picker.propsOf(h.button('Grenze zur Vorschau')).onClick;
  await h.call(change, { target: { value: '90' } });
  await h.call(retainedLoad); assert.equal(h.requests.length, 2);
  assert.equal(new URL(h.requests[1].url, 'https://example.invalid').searchParams.get('id'), '59');
  await h.reply(h.requests[1], h.detail);
  const staleApply = picker.propsOf(h.button('Zur Importvorschau')).onClick;
  await h.call(picker.propsOf(select).onChange, { target: { value: '' } });
  await h.call(change, { target: { value: '90' } }); await h.call(staleApply);
  assert.equal(h.selected.length, 0); assert.equal(h.requests.length, 2);
});

test('A forged protected detail cannot be previewed or applied after requesting a genuine SO territory', async t => {
  const a = prepared(), h = await picker.fixture(t, { territory: { id: 'synthetic-so', country: 'CH', region: 'SO' } });
  Object.assign(h.catalog, a.catalogue); await h.catalogue();
  await h.call(picker.propsOf(h.dom.window.document.querySelector('select')).onChange, { target: { value: '59' } });
  await h.call(picker.propsOf(h.button('Grenze zur Vorschau')).onClick);
  await h.reply(h.requests[1], { ...a.detail, entry: a.parsed.entries.find(item => item.id === '90') });
  assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
  assert.equal(h.dom.window.document.querySelector('.status h4'), null); assert.equal(h.selected.length, 0);
});

function zurichPickerCatalogue() {
  const load = createLoader(), source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'ZH');
  const entries = load('lib/revier-zurich-catalogue.json').map(([id, name, code]) => ({
    id, name, kind: code === 0 ? 'reference-area' : 'territory',
    status: id === '181' ? 'unsupported' : 'ready', message: 'Synthetischer Listeneintrag.',
  }));
  return { accountKey: ACCOUNT, available: true, source, fetchedAt: '2026-12-03T16:00:00.000Z', entries,
    message: 'Synthetische Prüfliste mit veröffentlichten Identitäten.',
    completeness: { numberMatched: 172, numberReturned: 172, featureCount: 172, complete: true,
      territories: 161, protectedAreas: 0, referenceAreas: 11, ready: 171, unsupported: 1 } };
}

test('The genuine ZH picker accepts the complete control catalogue before the role forgery', async t => {
  const h = await picker.fixture(t, { territory: { id: 'synthetic-ZH', country: 'CH', region: 'ZH' } });
  const catalogue = zurichPickerCatalogue();
  Object.assign(h.catalog, catalogue);
  await h.catalogue();
  const doc = h.dom.window.document;
  assert.equal(doc.querySelector('[role="alert"]'), null);
  const options = [...doc.querySelectorAll('select optgroup option')];
  assert.equal(options.length, 172);
  assert.equal(options.filter(option => !option.disabled).length, 160);
  assert.match(doc.querySelector('option[value="1"]').textContent, /Aesch/);
  assert.equal(doc.querySelector('option[value="1"]').disabled, false);
  assert.equal(doc.querySelector('option[value="181"]').disabled, true);
  const references = catalogue.entries.filter(entry => entry.kind === 'reference-area');
  assert.equal(references.length, 11);
  for (const entry of references) assert.equal(doc.querySelector('option[value="' + entry.id + '"]').disabled, true);
  assert.equal(h.requests.length, 1); assert.equal(h.selected.length, 0);
});

for (const region of ['ZH', 'LU']) test(`A special-area value is rejected by both ${region} map validation and genuine picker DOM`, async t => {
  const geometry = shape(), feature = region === 'ZH' ? { type: 'Feature', properties: { revnr: 1, reviername: 'Schongebiet synthetisch', jagdbeznr: 1, jagdbezirk: 'Amt' }, geometry } :
    { type: 'Feature', properties: { OBJECTID: 100, REV_NR: 1, STATUS: '0', REV_NAME: 'Schongebiet synthetisch' }, geometry };
  const raw = { type: 'FeatureCollection', features: [feature], ...(region === 'ZH' ? { numberMatched: 1 } : {}) };
  const a = prepared(region, raw, region === 'ZH' ? { './revier-zurich-catalogue.json': [['1', 'Schongebiet synthetisch', 1]] } : {});
  assert.equal(a.parsed.entries[0].kind, 'territory', 'The SO name-prefix classifier must not spill into another source');
  const forged = structuredClone(a.authenticatedMap); forged.entries[0].kind = 'special-area'; forged.completeness.territories = 0; forged.completeness.protectedAreas = 1;
  assert.equal(a.map.normalizeRevierMapBoundaries(forged, { ...a.profile, accountKey: ACCOUNT }), null);
  const h = await picker.fixture(t, { territory: { id: `synthetic-${region}`, country: 'CH', region } });
  // The genuine picker loads the published ZH catalogue. Forge only the role of a matching entry.
  const catalogue = region === 'ZH' ? zurichPickerCatalogue() : a.catalogue;
  Object.assign(h.catalog, catalogue, { entries: catalogue.entries.map(entry => entry.id === '1' ? { ...entry, kind: 'special-area' } : entry) });
  await h.catalogue(); assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
  assert.equal(h.dom.window.document.querySelector('optgroup'), null); assert.equal(h.requests.length, 1); assert.equal(h.selected.length, 0);
});

async function readyCanvas(t) {
  const overview = { type: 'Polygon', coordinates: [[[5,46],[10,46],[10,54],[5,54],[5,46]]] };
  const h = await google.fixture(t, { catalogues: true, initial: { disabled: true, showAllAvailableBoundaries: true, territory: google.territory({ region: 'SO', boundary: overview }) } });
  const a = prepared(), baseFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (typeof url === 'string' && url.startsWith('/api/revier/boundaries?') && new URL(url, 'https://example.invalid').searchParams.get('region') === 'SO') {
      h.requests.push({ url, options }); return Response.json(a.authenticatedMap);
    }
    return baseFetch(url, options);
  };
  await h.render({ disabled: false }); await h.finish(); for (let turn = 0; turn < 4; turn++) await h.act();
  return { h, a };
}

test('Actual Canvas and Google adapter draw SO special geometry as protected and open precise local-rule guidance', async t => {
  const { h, a } = await readyCanvas(t), original = structuredClone(h.props.territory);
  const layer = h.sdk.layers.at(-1), protectedFeatures = [...layer.features.values()].filter(item => item.getProperty('role') === 'protected');
  assert.equal(protectedFeatures.length, 1);
  const feature = protectedFeatures[0];
  assert.ok(feature); assert.equal(feature.getProperty('role'), 'protected');
  assert.deepEqual(feature.data.geometry, a.raw.features[1].geometry);
  const click = layer.listeners.find(item => !item.removed && item.name === 'click'); assert.ok(click);
  await h.act(() => click.handler({ feature }));
  const panel = h.container.querySelector('aside[aria-label="Ausgewählte Reviergrenze"]'); assert.ok(panel);
  assert.equal(panel.querySelector('strong').textContent, soName);
  const message = panel.querySelector('p').textContent;
  assert.match(message, /^Schongebiet laut Quelldatensatz · keine Revierübernahme/);
  assert.match(message, /örtlichen Regeln sind damit nicht bestätigt/); assert.doesNotMatch(message, /Banngebiet/);
  assert.equal([...panel.querySelectorAll('button')].some(node => /übernehmen|Dieses Revier öffnen|Importvorschau/i.test(node.textContent)), false);
  assert.deepEqual(h.props.territory, original); assert.equal(h.created.length, 0); assert.equal(h.external.length, 0);
});

for (const [label, patch] of [
  ['forged federal-ban', entries => entries.map(entry => entry.id === '90' ? { ...entry, kind: 'federal-ban' } : entry)],
  ['forged cantonal-ban', entries => entries.map(entry => entry.id === '90' ? { ...entry, kind: 'cantonal-ban' } : entry)],
  ['wrong original name', entries => entries.map(entry => entry.id === '59' ? { ...entry, name: 'Erfundener Reviername' } : entry)],
]) test(`SO catalogue validation rejects ${label} before displaying any adoption controls`, async t => {
  const a = prepared(), h = await picker.fixture(t, { territory: { id: 'synthetic-so', country: 'CH', region: 'SO' } });
  Object.assign(h.catalog, a.catalogue, { entries: patch(a.catalogue.entries) });
  await h.catalogue();
  assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
  assert.equal(h.dom.window.document.querySelector('optgroup'), null);
  assert.equal(h.requests.length, 1); assert.equal(h.selected.length, 0);
});

test('The actual Google-map legend names the SO special area correctly without offering adoption', async t => {
  const { h } = await readyCanvas(t);
  const select = await openLegend(h); assert.ok(select);
  const option = [...select.options].find(item => item.value.endsWith(':90')); assert.ok(option);
  assert.equal(option.textContent, `${soName} · Objekt 90 · Schongebiet`); assert.doesNotMatch(option.textContent, /Banngebiet/);
  await h.act(() => google.propsOf(select).onChange({ target: { value: option.value } }));
  const panel = h.container.querySelector('aside[aria-label="Ausgewählte Reviergrenze"]'); assert.ok(panel);
  assert.match(panel.querySelector('p').textContent, /Schongebiet laut Quelldatensatz/);
  assert.equal([...panel.querySelectorAll('button')].length, 1, 'Only the close action remains');
});

for (const region of ['BE', 'GE']) test(`${region} empty-boundary DOM offers a Gebiets-sketch and official maps instead of a missing leased territory`, async t => {
  const boundaryActions = [];
  const h = await google.fixture(t, { initial: { territory: google.territory({ region, boundary: null }), onBoundary: () => boundaryActions.push(true) } });
  await h.finish();
  const hint = h.button('Gebietsskizze · amtliche Karten'); assert.ok(hint);
  assert.equal([...h.container.querySelectorAll('button')].some(node => node.textContent.includes('Reviergrenze fehlt')), false);
  await h.click('Gebietsskizze · amtliche Karten'); assert.equal(boundaryActions.length, 1);
  assert.equal(h.props.territory.boundary, null); assert.equal(h.created.length, 0); assert.equal(h.external.length, 0);
});

for (const region of ['BE', 'GE']) test(region === 'BE' ? 'BE picker shows its current Wildraum reference role without automatic lease loading or adoption' : `${region} picker shows its correct hunting system and local sketch import without fetching a lease catalogue`, async t => {
  const h = await picker.fixture(t, { territory: { id: `synthetic-${region}`, country: 'CH', region } });
  const text = h.dom.window.document.body.textContent;
  assert.match(text, region === 'GE' ? /Regiejagd/ : /Patentjagd/);
  if (region === 'BE') {
    // Bern now has a management reference layer. The separate native empty-
    // boundary cases above still prove that the local sketch tools can open.
    assert.match(text, /Wildräume Bern/);
    assert.match(text, /keine privaten Pachtreviere/);
    assert.equal(h.button('Wildräume abrufen').disabled, false);
    const buttons = [...h.dom.window.document.querySelectorAll('button')];
    assert.equal(buttons.some(node => node.textContent === 'Verfügbare Reviere abrufen'), false);
    assert.equal(buttons.some(node => /Grenze zur Vorschau|Zur Importvorschau/.test(node.textContent)), false);
  } else assert.match(text, /Gebietsskizze.*importieren/);
  assert.doesNotMatch(text, /Reviergrenze zuweisen|Amtliches Revier auswählen/);
  assert.equal(h.requests.length, 0); assert.equal(h.selected.length, 0);
});

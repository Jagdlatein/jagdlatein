// Full pinned Bern snapshot -> real parser/normalizer -> Canvas/Google/SVG.
// Existing ReactDOM/StrictMode, HTTP, account, browser and SDK doubles only;
// no provider network, account writes, GPS, map tiles or notifications.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { createRequire } = require('node:module');
const dependencies = require('./helpers/project-module.cjs'), load = dependencies.createLoader();
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
function prefix(file, marker, exports) {
  const filename = path.join(__dirname, file), text = fs.readFileSync(filename, 'utf8'), end = text.indexOf(marker);
  assert.ok(end > 0 && !text.slice(0, end).includes('\ntest('));
  const module = { exports: {} };
  new Function('require', 'module', 'exports', '__dirname', text.slice(0, end) + '\nmodule.exports={' + exports + '};')(
    createRequire(filename), module, module.exports, __dirname);
  return module.exports;
}
const { fixture: direct, propsOf, territory } = prefix('test-revier-google-direct.cjs', '\nconst placeResult=', 'fixture,propsOf,territory');
const quick = prefix('test-revier-quick-choice.cjs', '\ntest(', 'fixture,nativeProps,own,sources');
const source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'BE');
assert.equal(source?.id, 'ch-be-wildraeume-20260101');
const snapshotPath = path.join(dependencies.root, 'data/geodata/be-wildraeume-20260101.json');
const originalBytes = fs.readFileSync(snapshotPath);
assert.equal(hash(originalBytes), '13c73f4d887dbf3f6dbff6f9e9e972a777660380fc31dd234e39959a39a38584');
const original = JSON.parse(originalBytes), stamp = original.provenance.fetchedAt;
const parsed = load('lib/revier-boundaries-server.js').parseOfficialBoundaries(original, stamp, source);
const maps = load('lib/revier-map-boundaries.js');
const projected = maps.createRevierMapBoundaryResponse(parsed, { country: 'CH', region: 'BE' });
assert.ok(projected);
const body = { ...projected, accountKey: A }, originalBodyHash = hash(JSON.stringify(body));
assert.deepEqual(body.completeness, { numberMatched: 17, numberReturned: 17, featureCount: 17, complete: true,
  territories: 0, protectedAreas: 0, referenceAreas: 17, ready: 16, unsupported: 1 });
assert.ok(body.entries.every(entry => entry.kind === 'reference-area'));
assert.deepEqual(body.entries.filter(entry => entry.status === 'unsupported').map(entry => entry.id), ['2']);
const catalogue = (origin, data = body) => ({ origin, data, datasets: data ? [data] : [], phase: data ? 'ready' : 'unavailable', error: '', reload: () => true });
const referenceFeatures = h => [...h.sdk.layers.at(-1).features.values()].filter(feature => feature.data.properties.role === 'reference');
async function ready(t, svg = false) {
  const origin = {}, adopted = [];
  const preview = territory({ id: ':region:' + body.source.id, name: 'Bern', country: 'CH', region: 'BE', boundary: null, facilities: [], observations: [] });
  const h = await direct(t, { ...(svg ? { configuration: { enabled: 'false', apiKey: '' } } : {}), initial: {
    territory: preview, territories: [], selectionPreview: true, boundaryCatalogueOrigin: origin,
    boundaryCatalogue: catalogue(origin), showAllAvailableBoundaries: false,
    onChooseTerritory: value => { adopted.push(value); return true; },
  } });
  if (svg) await h.click('Nur Grenzen anzeigen'); else await h.finish();
  await h.click('Region anzeigen'); return { ...h, origin, adopted };
}
async function openLegend(h) {
  const info = h.container.querySelector('footer .creditLine>details'); assert.ok(info);
  await h.act(() => { info.open = true; propsOf(info).onToggle({ target: info, currentTarget: info }); });
  assert.ok(info.open);
  return info.querySelector('.infoBody>span[data-revier-boundary-legend]');
}

for (const svg of [false, true]) test(`${svg ? 'SVG' : 'Google'} shows all16 original Bern Wildräume as neutral non-adoptable references with one unsupported original retained`, async t => {
  const h = await ready(t, svg), readyEntries = body.entries.filter(entry => entry.status === 'ready'), target = readyEntries[0];
  let targetNode;
  if (svg) {
    const shapes = [...h.container.querySelectorAll('path.referenceBoundary')]; assert.equal(shapes.length, 16);
    assert.equal(h.container.querySelectorAll('path.officialBoundary,path.protectedBoundary,path.boundary').length, 0);
    assert.deepEqual(shapes.map(node => node.getAttribute('aria-label')).sort(), readyEntries.map(entry => 'Wildraum: ' + entry.name).sort());
    targetNode = shapes.find(node => node.getAttribute('aria-label') === 'Wildraum: ' + target.name); assert.ok(targetNode);
    await h.act(() => targetNode.dispatchEvent(new h.window.MouseEvent('click', { bubbles: true })));
  } else {
    const layer = h.sdk.layers.at(-1), features = [...layer.features.values()]; assert.equal(features.length, 16);
    assert.equal(referenceFeatures(h).length, 16); assert.ok(features.every(feature => feature.data.properties.role === 'reference'));
    assert.deepEqual(features.map(feature => hash(JSON.stringify(feature.data.geometry))).sort(), readyEntries.map(entry => hash(JSON.stringify(entry.boundary))).sort(), 'Every complete original ready geometry reaches Google without reduction');
    for (const feature of features) {
      assert.equal(layer.style(feature).strokeColor, '#b5c2cc'); assert.equal(layer.style(feature).fillColor, '#b5c2cc');
      assert.deepEqual(Object.keys(feature.data.properties), ['role']);
    }
    assert.doesNotMatch(JSON.stringify(features.map(feature => feature.data)), /WRNR|sourceId|accountKey|boundarySource|Jura|Bern|Seeland/);
    targetNode = features.find(feature => hash(JSON.stringify(feature.data.geometry)) === hash(JSON.stringify(target.boundary))); assert.ok(targetNode);
    await h.act(() => layer.listeners.find(listener => listener.name === 'click' && !listener.removed).handler({ feature: targetNode, stop() {} }));
  }
  const panel = h.container.querySelector('aside[aria-label="Ausgewählte Reviergrenze"]'); assert.ok(panel);
  assert.match(panel.querySelector(':scope>p').textContent, /Wildraum.*kein Pachtrevier/);
  assert.match(panel.querySelector(':scope>p').textContent, /Diese Ebene weist keine Schutzgebietsregeln aus/);
  assert.doesNotMatch(panel.querySelector(':scope>p').textContent, /Banngebiet|Schongebiet|kein Schutzgebiet/);
  assert.equal([...panel.querySelectorAll('button')].some(button => /Revier öffnen/.test(button.textContent)), false);
  assert.equal(h.adopted.length, 0);
  await h.click('Reviergrenze schliessen'); await h.click('Kartenwerkzeuge');
  const layers = h.container.querySelector('aside[aria-label="Kartenwerkzeuge"]'); assert.ok(layers);
  const counts = h.container.querySelector('footer details [data-revier-layer-counts]');
  assert.match(counts.textContent, /17 Wildräume/); assert.match(counts.textContent, /1 ohne unterstützte Geometrie/);
  const labels = [...layers.querySelectorAll('label')].map(node => node.textContent);
  assert.ok(labels.includes('Wildräume · keine Pachtreviere'));
  assert.ok(labels.every(text => !/Banngebiete|Schongebiete|gesonderte Schutzflächen/.test(text)));
  await h.click('Kartenwerkzeuge schliessen'); const legend = await openLegend(h); assert.ok(legend);
  assert.match(legend.textContent, /^Nur zur Orientierung · Blaugrau:/);
  assert.doesNotMatch(legend.textContent, /Gelb:|Goldgelb:|Weiss:|Türkis:/);
  assert.match(legend.textContent, /Blaugrau: Wildräume · keine Pachtreviere oder Schutzgebietsausweisung/);
  assert.doesNotMatch(legend.textContent, /Rot:|Bann- und Schongebiete/);
  assert.match(h.container.querySelector('[aria-label="Grenzabdeckung"]').textContent, /1 Grenzobjekt nicht darstellbar/);
  assert.equal(h.adopted.length, 0); assert.equal(hash(JSON.stringify(body)), originalBodyHash);
  assert.equal(hash(fs.readFileSync(snapshotPath)), hash(originalBytes));
});

test('A Bern role forgery cannot turn a Wildraum into an adoptable territory or a protected area', async t => {
  for (const kind of ['territory', 'special-area', 'federal-ban', 'cantonal-ban']) {
    const forged = structuredClone(body), entry = forged.entries.find(value => value.status === 'ready');
    entry.kind = kind; forged.completeness.referenceAreas--;
    if (kind === 'territory') forged.completeness.territories++; else forged.completeness.protectedAreas++;
    assert.equal(maps.normalizeRevierMapBoundaries(forged, { country: 'CH', region: 'BE', accountKey: A }), null);
  }
  const h = await ready(t), forged = structuredClone(body); forged.entries[0].kind = 'territory';
  forged.completeness.referenceAreas--; forged.completeness.territories++;
  await h.render({ boundaryCatalogue: catalogue(h.origin, forged) });
  assert.equal(referenceFeatures(h).length, 0); assert.equal(h.adopted.length, 0);
  await h.click('Kartenwerkzeuge'); assert.match(h.container.textContent, /nicht vollständig geprüft/);
});

async function choice(t, initial = {}) {
  const h = await quick.fixture(t, { territory: quick.own({ country: 'CH', region: 'BE' }), ...initial });
  // The complete decoded Bern map is larger than its compressed wire cap.
  // Mirror the actually negotiated API stream acknowledgement rather than
  // pretending this is an unacknowledged legacy identity response.
  await h.act(() => h.requests.at(-1).resolve(Response.json(body, { headers: { 'X-Jagdlatein-Boundary-Transport': 'json-stream-v1' } }))); return h;
}
function createButton(h) {
  const found = [...h.container.querySelectorAll('button')].filter(node => node.textContent === 'Eigenes Revier einrichten');
  assert.equal(found.length, 1); return found[0];
}
test('Choosing Bern shows Wildräume directly, no misleading Revier search, and one own-Revier creation action', async t => {
  const h = await choice(t), region = h.container.querySelector('select[aria-label="Region wählen"]'); assert.ok(region);
  assert.equal(region.selectedOptions[0].textContent, 'Bern · Wildräume');
  assert.equal(h.container.querySelector('h2').textContent, 'Wildräume Bern');
  assert.equal(h.container.querySelector('input[aria-label="Revier suchen"]'), null);
  assert.equal([...h.container.querySelectorAll('summary')].some(node => /Revier suchen/.test(node.textContent)), false);
  assert.equal(h.container.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li').length, 0);
  assert.equal(h.container.querySelectorAll('path.referenceBoundary').length, 16);
  const requests = h.requests.length, held = quick.nativeProps(createButton(h)).onClick;
  await h.act(() => { held(); held(); });
  assert.equal(h.created.length, 1); assert.equal(h.chosen.length, 0); assert.equal(h.requests.length, requests);
});
for (const transition of ['account', 'region', 'raw-url', 'unmount']) test(`The single Bern creation action is inert after ${transition}`, async t => {
  const h = await choice(t), held = quick.nativeProps(createButton(h)).onClick;
  if (transition === 'account') await h.render({ accountKey: B });
  else if (transition === 'region') {
    const select = h.container.querySelector('select[aria-label="Region wählen"]');
    await h.act(() => quick.nativeProps(select).onChange({ target: { value: quick.sources.getRevierBoundarySource('CH', 'ZH').id } }));
  } else if (transition === 'raw-url') h.dom.window.history.replaceState({}, '', h.dom.window.location.pathname + h.dom.window.location.search + '#changed');
  else await h.unmount();
  const requests = h.requests.length; await h.act(held);
  assert.equal(h.created.length + h.chosen.length + h.cancelled.length, 0); assert.equal(h.requests.length, requests);
});

// Exercise the map, profile and consent boundaries without using remote services.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createLoader, root } = require('./helpers/project-module.cjs');
const { fixture } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = createLoader();
const { examCountries } = load('lib/exam-profile.js');
const { getRevierRegionView } = load('lib/revier-region-views.js');
const { CZECH_VIEWS } = load('lib/revier-czech-map.js');

test('All 51 DACH frames stay inside their country envelopes and cannot become imported boundaries', () => {
  const envelopes = { CH: [5, 45, 11, 48], DE: [5, 47, 16, 56], AT: [9, 46, 18, 50] };
  const ids = new Set();
  for (const { code, regions } of examCountries) {
    const [left, bottom, right, top] = envelopes[code];
    for (const region of regions) {
      const area = getRevierRegionView(code, region.code);
      assert.ok(area, code + ':' + region.code);
      assert.ok(Object.isFrozen(area));
      assert.deepEqual(Object.keys(area), ['west', 'south', 'east', 'north']);
      assert.ok(left <= area.west && area.west < area.east && area.east <= right);
      assert.ok(bottom <= area.south && area.south < area.north && area.north <= top);
      ids.add(JSON.stringify(area));
    }
  }
  assert.equal(ids.size, 51);
  for (const key of [['CZ','CZ080'],['CH','NW '],['ch','sg'], ['DE',['BW']],['AT','toString']]) {
    assert.equal(getRevierRegionView(...key), null);
  }
});

test('All 33 DACH previews without a local layer open the right camera and a scoped public link, then all Czech cameras', async t => {
  const h = await fixture(t, { componentName: 'components/RevierTerritoryChoice.js', initial: {
    territory: null, territories: [], onCreate: assert.fail, onChoose: assert.fail,
  }});
  const selector = () => h.container.querySelector('select[aria-label="Region wählen"]');
  const choices = [...selector().options].map(o => o.value).filter(v => v.startsWith('region:'));
  const counts = { CH: 0, AT: 0, DE: 0, CZ: 0 };
  let started = false;
  for (const key of choices) {
    const [, country, region] = key.split(':');
    counts[country]++;
    await h.act(() => {
      selector().value = key;
      selector().dispatchEvent(new h.window.Event('change', { bubbles: true }));
    });
    if (!started) { started = true; await h.finish(); }
    await h.act();
    const map = h.sdk.maps.at(-1);
    const bounds = country === 'CZ' ? CZECH_VIEWS.find(item => item.code === region).bounds : getRevierRegionView(country, region);
    assert.ok(map, key);
    assert.ok(bounds.west <= map.center.lng && map.center.lng <= bounds.east, key + ' longitude ' + map.center.lng);
    assert.ok(bounds.south <= map.center.lat && map.center.lat <= bounds.north, key + ' latitude ' + map.center.lat);
    const links = [...h.container.querySelectorAll('p.limit a')];
    assert.ok(links.length >= 2, key);
    for (const link of links) {
      assert.match(link.href, /^https:\/\//);
      assert.equal(link.rel, 'noopener noreferrer');
      assert.ok(link.textContent.trim());
    }
    const note = links[0].closest('p').textContent;
    if (country === 'CZ') {
      assert.match(note, /NLI.*ČÚZK.*CC BY 4.0/);
      assert.ok(h.button('Grenzen laden'));
    } else {
      assert.match(note, /noch keine amtlichen Reviergrenzen/);
      assert.match(note, { CH: /©swisstopo/, DE: /BKG.*dl-de\/by-2-0.*Datenquellen/, AT: /BEV.*CC BY 4.0/ }[country]);
      assert.doesNotMatch(note, /NLI|ČÚZK/);
      assert.ok(!h.container.querySelector('[aria-label="Reviergrenzen Tschechien"]'));
    }
    assert.equal(h.sdk.layers.at(-1)?.features.size || 0, 0);
  }
  assert.deepEqual(counts, { CH: 16, AT: 6, DE: 11, CZ: 15 });
  assert.equal(h.requests.length + h.sdk.geocodes.length + h.created.length, 0);
});

test('A valid account-bound Herne catalogue cannot be displayed as another NRW district', async t => {
  const origin = {};
  const territory = { id: ':region:region:DE:NW', country: 'DE', region: 'NW', name: 'Test',
    facilities: [], observations: [], boundary: null };
  const h = await fixture(t, { initial: { territory, selectionPreview: true, territories: [],
    boundaryCatalogueOrigin: origin, boundaryCatalogue: { origin, phase: 'loading', data: null }, onChooseTerritory: assert.fail } });
  await h.finish();
  const { HERNE, MUENSTER } = h.loader('lib/revier-regional-sources.js');
  const { readRegionalMap } = h.loader('lib/revier-regional-pages.js');
  const accountKey = h.props.accountKey;
  const body = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', HERNE, '0.json'));
  const previous = globalThis.fetch;
  let data;
  try {
    globalThis.fetch = async url => {
      assert.equal(url, '/api/revier/boundaries/regional?source=' + HERNE + '&page=0');
      return new Response(body, { headers: { 'content-type': 'application/json', 'x-jagdlatein-account-generation': accountKey } });
    };
    data = await readRegionalMap({ sourceId: HERNE, accountKey, signal: new AbortController().signal,
      owner: () => true, current: () => true, block: assert.fail, progress: () => {} });
  } finally { globalThis.fetch = previous; }
  const boundaryCatalogue = { origin, data, datasets: [data], phase: 'ready', error: '' };
  for (const sourceId of [HERNE, MUENSTER, 'region:DE:NW', HERNE]) {
    await h.render({ territory: { ...territory, id: ':region:' + sourceId }, boundaryCatalogue });
    await h.act();
    const active = h.sdk.layers.filter(layer => layer.map).flatMap(layer => [...layer.features.values()]);
    assert.equal(active.length, sourceId === HERNE ? 24 : 0, sourceId);
    assert.ok(active.every(item => item.data.properties.role === 'reference'));
  }
  assert.equal(h.created.length + h.requests.length, 0);
});

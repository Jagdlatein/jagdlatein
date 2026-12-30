// Real ReactDOM chooser and catalogue hook. The map is a prop recorder only.
// All account data is synthetic and the fixture intercepts HTTP, GPS and storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const React = local('react');
const picker = h => h.container.querySelector('select[aria-label="Region wählen"]');

async function chooser(t, withOwn = false) {
  const frames = [], actions = [], selected = [];
  const own = {
    id: 'synthetic-own', name: 'Privates Testrevier', country: 'CH', region: 'UR',
    boundary: { type: 'Polygon', coordinates: [[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]] },
    facilities: [{ id: 'seat', name: 'Privater Testsitz', position: [8.005,47.005] }],
    observations: [{ id: 'animal', species: 'Testtier', position: [8.006,47.006] }],
  };
  const before = structuredClone(own);
  function CanvasDouble(props) {
    frames.push(props);
    return React.createElement('div', { 'data-preview-region': props.territory.region });
  }
  const h = await fixture(t, {
    componentFactory: () => createLoader({
      './RevierMapCanvas': { __esModule: true, default: CanvasDouble },
    })('components/RevierTerritoryChoice.js').default,
    initial: {
      territory: withOwn ? own : null, territories: withOwn ? [own] : [],
      onSelectOwn(item) { selected.push(item); return true; },
      onChoose() { actions.push('adopt'); return true; },
      onCreate() { actions.push('create'); return true; },
      onCancel() { actions.push('cancel'); return true; },
      onSessionInvalid() { actions.push('session'); },
    },
  });
  const groups = picker(h).querySelectorAll('optgroup[label="Tschechien"]');
  assert.equal(groups.length, 1, 'One Czech map group');
  const options = [...groups[0].querySelectorAll('option')];
  assert.equal(options.length, 15, 'One country overview and fourteen regions');
  const values = options.map(option => option.value);
  assert.equal(new Set(values).size, 15);
  assert.equal(new Set(options.map(option => option.textContent.trim())).size, 15);
  assert.equal(options.filter(option => /gesamt|ganzes? Tschechien|übersicht/i.test(option.textContent)).length, 1);
  for (const option of options) {
    assert.match(option.value, /^region:CZ:[^:]+$/);
    assert.equal(option.disabled, false);
  }
  async function choose(value) {
    const select = picker(h);
    assert.equal(select.disabled, false);
    await h.act(() => {
      select.value = value;
      assert.equal(select.value, value);
      select.dispatchEvent(new h.window.Event('change', { bubbles: true }));
    });
  }
  function untouched() {
    assert.deepEqual(actions, []);
    assert.deepEqual(own, before);
    assert.equal(h.requests.length, 0);
    assert.equal(h.external.length, 0);
    assert.equal(h.scripts().length + h.images().length, 0);
    assert.equal(h.consentReads.length + h.consentWrites.length, 0);
  }
  return { ...h, frames, values, choose, untouched, selected, own };
}

test('All Czech choices show orientation only and leave every DACH choice and exam profile intact', async t => {
  const h = await chooser(t);
  const { examCountries, normalizeExamProfile } = h.loader('lib/exam-profile.js');
  const { getRevierBoundarySource } = h.loader('lib/revier-boundary-sources.js');
  const { REGIONAL_MAP_SOURCES } = h.loader('lib/revier-regional-sources.js');
  assert.deepEqual(examCountries.map(item => item.code).sort(), ['AT', 'CH', 'DE']);
  for (const country of examCountries) {
    const group = [...picker(h).querySelectorAll('optgroup')].find(node => node.label === country.name);
    assert.ok(group, country.name);
    const available = new Set([...group.querySelectorAll('option:enabled')].map(option => option.value));
    for (const region of country.regions) {
      const sources = [getRevierBoundarySource(country.code, region.code),
        ...REGIONAL_MAP_SOURCES.filter(source => source.country === country.code && source.region === region.code)].filter(Boolean);
      const expected = sources.length ? sources.map(source => source.id) : ['region:' + country.code + ':' + region.code];
      for (const value of expected) assert.ok(available.has(value), value);
    }
  }
  for (const value of h.values) {
    await h.choose(value);
    const frame = h.frames.at(-1);
    assert.equal(picker(h).value, value);
    assert.equal(frame.selectionPreview, true);
    assert.equal(frame.territory.country, 'CZ');
    assert.equal(frame.territory.region, value.slice('region:CZ:'.length));
    assert.equal(normalizeExamProfile(frame.territory), null);
    assert.equal(frame.territory.boundary, null);
    assert.deepEqual(frame.territory.facilities, []);
    assert.deepEqual(frame.territory.observations, []);
    assert.equal(frame.boundaryCatalogue.phase, 'unavailable');
    assert.equal(frame.boundaryCatalogue.data, null);
    assert.deepEqual(frame.boundaryCatalogue.datasets, []);
    assert.equal(frame.boundaryCatalogueOrigin, frame.scopeKey);
    for (const key of ['onCreateAt', 'onSketchBoundary', 'onEditFacility', 'onEditObservation', 'autoLocateGranted']) {
      assert.equal(frame[key], undefined, key);
    }
    const guidance = [...h.container.querySelectorAll('p')].map(p => p.textContent).join(' ');
    assert.match(guidance, /Orientierung/i);
    assert.equal(h.container.querySelector('form, input[type="file"], [data-revier-territory-search]'), null);
    for (const button of h.container.querySelectorAll('button')) {
      assert.doesNotMatch(button.textContent + ' ' + button.getAttribute('aria-label'), /einrichten|erstellen|importieren|speichern|übernehmen/i);
    }
    h.untouched();
  }
  assert.deepEqual(h.selected, []);
});

test('Czech previews exclude private records and let a current selection return to Uri or an own territory', async t => {
  const h = await chooser(t, true);
  const staleCreate = propsOf(h.button('Eigenes Revier einrichten')).onClick;
  await h.choose(h.values[0]);
  const frame = h.frames.at(-1);
  assert.equal(frame.territory.boundary, null);
  assert.deepEqual(frame.territory.facilities, []);
  assert.deepEqual(frame.territory.observations, []);
  assert.deepEqual(frame.territories ?? [], []);
  assert.doesNotMatch(JSON.stringify(frame.territory), /Privates Testrevier|Privater Testsitz|Testtier/);
  await h.act(() => {
    staleCreate();
    frame.onChooseTerritory?.({ country: 'CZ', region: frame.territory.region, entry: { id: 'forged' } });
  });
  h.untouched();
  await h.choose('region:CH:UR');
  assert.equal(h.frames.at(-1).territory.country, 'CH');
  assert.equal(h.frames.at(-1).territory.region, 'UR');
  assert.equal(h.button('Eigenes Revier einrichten').disabled, false);
  await h.choose(h.values.at(-1));
  assert.deepEqual(h.selected, []);
  await h.choose('own:' + h.own.id);
  assert.equal(h.selected.length, 1);
  assert.equal(h.selected[0], h.own);
  h.untouched();
});

test('Captured selection handlers cannot change the region or open an own territory after replacement or unmount', async t => {
  const h = await chooser(t, true);
  await h.choose(h.values[0]);
  const old = propsOf(picker(h)).onChange;
  await h.choose(h.values[1]);
  const current = propsOf(picker(h)).onChange;
  async function replay(handler) {
    await h.act(() => {
      handler({ target: { value: 'region:CH:UR' } });
      handler({ target: { value: 'own:' + h.own.id } });
    });
    assert.deepEqual(h.selected, []);
    h.untouched();
  }
  await replay(old);
  assert.equal(picker(h).value, h.values[1]);
  assert.equal(h.frames.at(-1).territory.country, 'CZ');
  await h.unmount();
  await replay(current);
  assert.equal(h.container.childElementCount, 0);
});

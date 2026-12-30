// React, a local synthetic catalogue and the SVG renderer. Neither the
// location service nor a provider or private account is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const load = createLoader(), React = local('react');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { createRevierMapBoundaryResponse } = load('lib/revier-map-boundaries.js');
const profile = { country:'AT', region:'V' };
const source = getRevierBoundarySource('AT', 'V');
const fetchedAt = '2026-12-02T16:00:00.000Z';
const entries = [
  ['11','EJ Beispielwald'], ['12','EJ Beispielwald'], ['31','GJ Berg 4.3'], ['32','GJ Berg 5.3'], ['33','GJ Ohne Umriss']
].map(([id, name], i) => {
  const x = 9.7 + i * 0.02, boundary = i === 4 ? null : {
    type:'Polygon', coordinates:[[[x,47.1],[x+0.01,47.1],[x,47.12],[x,47.1]]]
  };
  return { id, name, kind:'territory', status:boundary ? 'ready' : 'unsupported', boundary, message:'Test' };
});
const completeness = { numberMatched:5, numberReturned:5, featureCount:5, complete:true, territories:5, protectedAreas:0, ready:4, unsupported:1 };
const map = createRevierMapBoundaryResponse({ source, fetchedAt, entries, completeness }, profile);
assert.ok(map);

async function setup(t, component, initial) {
  const h = await fixture(t, { componentName:'components/' + component + '.js', configuration:{ enabled:'false' }, initial });
  const jobs = [];
  globalThis.fetch = (url, options) => new Promise(resolve => {
    assert.equal(options.method || 'GET', 'GET');
    assert.match(url, /^\/api\/revier\/boundaries\?country=AT&region=V(?:&(?:mode=map|id=1[12]))?$/);
    jobs.push({ url, resolve });
  });
  const until = async ready => {
    const deadline = performance.now() + 20000;
    while (!ready()) {
      assert.ok(performance.now() < deadline, h.container.querySelector('[role="alert"]')?.textContent);
      await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 8)); });
    }
  };
  const reply = async (suffix, body) => {
    await until(() => jobs.length);
    const job = jobs.shift(), accountKey = h.props.accountKey;
    assert.equal(job.url, '/api/revier/boundaries?country=AT&region=V' + suffix);
    await h.act(() => job.resolve(Response.json({ ...body, accountKey }, { headers:{
      'x-jagdlatein-account-generation':accountKey, 'X-Jagdlatein-Boundary-Transport':'json-stream-v1'
    }})));
  };
  const select = async value => h.act(() => {
    const node = h.container.querySelector('select');
    node.value = value;
    assert.equal(node.value, value);
    node.dispatchEvent(new h.window.Event('change', { bubbles:true }));
  });
  t.after(() => assert.equal(jobs.length, 0));
  return { h, select, reply, until, find: selector => h.container.querySelector(selector) };
}

test('Vorarlberg keeps the object visible, previews one of two equally named shapes, and retires the previous group action', async t => {
  const chosen = [];
  const { h, select, reply, until, find } = await setup(t, 'RevierTerritoryChoice', {
    territory:null, territories:[], onChoose:value => { chosen.push(value); return true; }
  });
  await select(source.id);
  await reply('&mode=map', map);
  await until(() => find('[data-revier-vorarlberg-object]'));
  const input = find('input[type="search"]'), panel = input.closest('details');
  const open = () => h.act(() => panel.querySelector('summary').click());
  const type = value => h.act(() => propsOf(input).onChange({ target:{ value } }));
  const count = selector => h.container.querySelectorAll(selector).length;
  await open();
  assert.equal(count('[data-revier-vorarlberg-object]'), 5);
  assert.equal(count('[data-revier-preview-one]'), 4);
  assert.equal(h.button('Revier GJ Ohne Umriss öffnen · Objekt 33').disabled, true);
  assert.equal(input.placeholder, 'Name, EJ, GJ oder Objekt');
  const stale = propsOf(h.button('GJ · 2 Umrisse auf Karte zeigen')).onClick;
  await type('Beispielwald');
  assert.equal(count('[data-revier-vorarlberg-object]'), 2);
  await h.act(stale);
  assert.ok(panel.open);
  await h.click('Nur EJ Beispielwald auf der Karte ansehen · Objekt 12');
  assert.equal(panel.open, false);
  assert.equal(count('[data-revier-search-hit="true"]'), 1);
  assert.equal(chosen.length, 0);
  await open();
  await type('EJ Beispielwald · Objekt 12');
  assert.equal(count('[data-revier-vorarlberg-object]'), 1);
  await h.click('Revier EJ Beispielwald öffnen · Objekt 12');
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].entry.name, 'EJ Beispielwald');
  assert.equal(chosen[0].entry.boundarySource.featureId, '12');
  assert.deepEqual(chosen[0].entry.boundary, entries[1].boundary);
});

test('A changed Vorarlberg detail invalidates the list. Accepting a fresh detail preserves the original name and object', async t => {
  const adopted = [];
  const { h, select, reply, find } = await setup(t, 'RevierBoundaryPicker', {
    territory:{ ...profile, id:'example', name:'Skizze', facilities:[], observations:[], boundary:null },
    onSelect:(...args) => adopted.push(args)
  });
  const base = { source, available:true, fetchedAt, completeness };
  const list = async () => {
    await h.click('Verfügbare Reviere abrufen');
    await reply('', { ...base, entries:entries.map(({ boundary, ...row }) => row) });
    for (const id of ['11','12']) assert.equal(find('option[value="' + id + '"]').textContent, 'EJ Beispielwald · Objekt ' + id);
    assert.equal(find('option[value="33"]').disabled, true);
  };
  await list();
  await select('11');
  await h.click('Grenze zur Vorschau laden');
  await reply('&id=11', { ...base, entry:{ ...entries[0], name:'GJ Anderer Name' }, boundarySource:map.entries[0].boundarySource });
  assert.match(find('[role="alert"]').textContent, /Revierliste neu laden/);
  assert.ok(!find('option[value="11"]'));
  assert.equal(adopted.length, 0);
  await list();
  await select('12');
  await h.click('Grenze zur Vorschau laden');
  await reply('&id=12', { ...base, entry:entries[1], boundarySource:map.entries[1].boundarySource });
  assert.equal(find('h4').textContent, 'EJ Beispielwald · Objekt 12');
  assert.equal(adopted.length, 0);
  const confirm = propsOf(h.button('Zur Importvorschau übernehmen')).onClick;
  await h.act(() => { confirm(); confirm(); });
  assert.deepEqual(adopted, [[entries[1].boundary, entries[1].name, map.entries[1].boundarySource]]);
});

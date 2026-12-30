// Real React lifecycles. Only local Aargau files and a synthetic Thurgau
// response. No private copies, external provider or device location used.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const React = local('react');
const load = createLoader();
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { AARGAU_2027: next, regionalIndex, regionalSource } = load('lib/revier-regional-sources.js');
const { earlierAargauNumber } = load('lib/revier-territory-search.js');
const { revierChoiceLabel } = load('lib/revier-choice-label.js');
const { normalizeRevierBoundarySource, normalizeRevierDocumentSource } = load('lib/revier-provenance.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const old = getRevierBoundarySource('CH', 'AG'), tg = getRevierBoundarySource('CH', 'TG');
const fetchedAt = '2026-12-02T15:01:02.940Z';
const boundary = { type:'Polygon', coordinates:[[[8,47],[8.01,47],[8,47.01],[8,47]]] };
const territory = region => ({ id:'test', country:'CH', region, name:'Test', boundary:null, facilities:[], observations:[] });
const sourceRef = (source, featureId) => ({
  sourceId: source.id, featureId, datasetDate: source.datasetDate, changed:false,
  fetchedAt: source.id === next ? regionalIndex(next).fetchedAt : fetchedAt,
});

async function setup(t, component, props) {
  const h = await fixture(t, { componentName:'components/' + component + '.js', configuration:{ enabled:'false' }, initial:props });
  const jobs = [], accountKey = h.props.accountKey;
  globalThis.fetch = (url, options) => new Promise(resolve => {
    assert.match(url, /^\/api\/revier\/boundaries(?:\/regional)?\?/);
    assert.equal(options.method || 'GET', 'GET');
    jobs.push({ url, resolve });
  });
  const until = async ready => {
    const deadline = performance.now() + 18000;
    while (!ready()) {
      assert.ok(performance.now() < deadline, 'Waiting for local response ' + h.container.querySelector('[role="alert"]')?.textContent);
      await React.act(async () => {
        await new Promise(resolve => setTimeout(resolve, 8));
      });
    }
  };
  let sent = 0;
  const reply = async (part, body) => {
    await until(() => jobs[sent]);
    const job = jobs[sent++];
    assert.ok(job.url.includes(part), job.url);
    await h.act(() => job.resolve(new Response(Buffer.isBuffer(body) ? body : JSON.stringify({ ...body, accountKey }), {
      headers:{ 'content-type':'application/json', 'x-jagdlatein-account-generation':accountKey, 'X-Jagdlatein-Boundary-Transport':'json-stream-v1' }
    })));
  };
  const pages = async () => {
    for (const i of regionalIndex(next).pages.keys()) {
      await reply('source=' + next + '&page=' + i, fs.readFileSync(path.join(root, 'data/geodata/regional-v1', next, i + '.json')));
    }
  };
  const change = (select, value) => h.act(() => {
    select.value = value;
    assert.equal(select.value, value);
    select.dispatchEvent(new h.window.Event('change', { bubbles:true }));
  });
  return { h, jobs, until, reply, pages, change, find: selector => h.container.querySelector(selector) };
}

test('Aargau offers the earlier edition only for exact territory numbers absent from 2027–2034', () => {
  for (const id of ['71','82','191','210']) {
    assert.equal(earlierAargauNumber(next, 'Nr. ' + id), id);
    assert.equal(earlierAargauNumber(old.id, id), null);
    assert.equal(earlierAargauNumber(tg.id, id), null);
  }
  for (const text of ['1','69','171','182','301','900','4','071','-71','71 Mandach','71 82','']) {
    assert.equal(earlierAargauNumber(next, text), null);
  }
  const list = [old, regionalSource(next)].map(source => ({
    ...territory('AG'), id: source.id, boundarySource: sourceRef(source, '69'),
  }));
  assert.deepEqual(list.map(item => revierChoiceLabel(item, list)), ['Test · Aargau · 2019–2026','Test · Aargau · 2027–2034']);
  assert.ok(list.every(item => item.name === 'Test'));
});

test('Aargau keeps the typed number on deliberate change only. Previewing an older outline does not select it', async t => {
  const { getOfficialBoundaryResponse } = load('lib/revier-boundaries-server.js');
  const beforeFetch = globalThis.fetch;
  globalThis.fetch = () => assert.fail('Only the bundled archive is allowed');
  let archive;
  try { archive = await getOfficialBoundaryResponse({ country:'CH', region:'AG', mode:'map' }); }
  finally { globalThis.fetch = beforeFetch; }
  const chosen = [];
  const { h, jobs, until, reply, pages, change, find } = await setup(t, 'RevierTerritoryChoice', {
    territory:null, territories:[], onChoose:value => { chosen.push(value); return true; }
  });
  const region = () => find('select[aria-label="Region wählen"]');
  const number = id => find('[data-revier-swiss-number="' + id + '"]');
  const earlier = () => find('[data-revier-earlier-edition]');
  const input = () => find('input[type="search"]');
  const open = () => h.act(() => input().closest('details').querySelector('summary').click());
  const type = value => h.act(() => propsOf(input()).onChange({ target:{ value } }));
  await change(region(), next);
  await pages();
  await until(() => number('69'));
  await open();
  assert.equal(input().placeholder, 'Name oder genaue Reviernummer');
  assert.ok(h.button('Revier Wessenberg öffnen · Nr. 69'));
  assert.equal(h.container.querySelectorAll('[data-revier-swiss-number]').length, 174);
  await type('Nr. 71');
  assert.ok(!number('171'));
  const stale = propsOf(earlier()).onClick;
  await type('Nr. 82');
  assert.ok(!number('182'));
  await h.act(stale);
  assert.equal(region().value, next);
  assert.match(earlier().textContent, /Nr\. 82 in 2019–2026/);
  await type('301');
  assert.ok(!earlier());
  assert.match(h.container.textContent, /Klingnauer Stausee · Nr. 301 ist ein Schonrevier/);
  await type('Flachsee');
  assert.match(h.container.textContent, /Flachsee · Nr. 900 ist ein Schonrevier/);
  await type('Wesseberg');
  assert.match(h.container.textContent, /Suche auf der Karte nach «Wessenberg» oder Nr. 69/);
  assert.ok(!number('69'));
  await type('Nr. 71');
  const action = propsOf(earlier()).onClick, before = jobs.length;
  await h.act(() => { action(); action(); });
  assert.equal(region().value, old.id);
  await reply('region=AG', archive);
  await until(() => number('71'));
  assert.equal(input().value, '71');
  assert.equal(input().closest('details').open, true);
  assert.equal(h.container.querySelectorAll('[data-revier-swiss-number]').length, 1);
  await h.act(action);
  assert.equal(jobs.length, before + 1);
  assert.ok(jobs.every(job => !/Mandach|(?:query|name|q|id)=/.test(job.url)));
  await h.click('Nur Mandach auf der Karte ansehen · Nr. 71');
  assert.equal(input().closest('details').open, false);
  assert.ok(find('[data-revier-search-hit="true"]'));
  assert.equal(chosen.length, 0);
  await open();
  await h.click('Revier Mandach öffnen · Nr. 71');
  assert.equal(chosen.length, 1);
  assert.deepEqual([chosen[0].dataset.source.id,chosen[0].entry.id,chosen[0].entry.name], [old.id,'71','Mandach']);
});

test('Thurgau drops the outdated list if a detail changes. Reloading requires a fresh explicit choice', async t => {
  const selected = [];
  const { h, reply, change, find, jobs } = await setup(t, 'RevierBoundaryPicker', {
    territory:territory('TG'), onSelect:(...args) => selected.push(args)
  });
  const base = { source:tg, fetchedAt, available:true };
  const row = { id:'003', name:'Testwald', kind:'territory', status:'ready' };
  const detail = { ...base, entry:{ ...row, boundary }, boundarySource:sourceRef(tg,row.id) };
  const list = async () => {
    await h.click('Verfügbare Reviere abrufen');
    await reply('region=TG', { ...base, entries:[row] });
    assert.equal(find('select').value, '');
    assert.equal(find('option[value="003"]').textContent, 'Testwald · Nr. 003');
  };
  let staleSelect, staleRequest;
  for (const fields of [{ name:'Anderer Wald' }, { status:'unsupported' }, { kind:'special-area' }, { id:'3' }]) {
    await list();
    staleSelect = propsOf(find('select')).onChange;
    await change(find('select'), row.id);
    staleRequest = propsOf(h.button('Grenze zur Vorschau laden')).onClick;
    await h.act(staleRequest);
    await reply('id=003', { ...detail, entry:{ ...detail.entry, ...fields } });
    assert.match(find('[role="alert"]').textContent, /Revierliste neu laden/);
    assert.ok(!find('option[value="003"]'));
    assert.ok(!h.container.textContent.includes('Zur Importvorschau übernehmen'));
    assert.ok(!h.container.textContent.includes('Anderer Wald'));
    assert.equal(selected.length, 0);
  }
  await list();
  await h.act(() => staleSelect({ target:{ value:row.id } }));
  assert.equal(find('select').value, '');
  await change(find('select'), row.id);
  const before = jobs.length;
  await h.act(staleRequest);
  assert.equal(jobs.length, before);
  await h.click('Grenze zur Vorschau laden');
  await reply('id=003', detail);
  assert.equal(find('h4').textContent, 'Testwald · Nr. 003');
  assert.equal(selected.length, 0);
  const accept = propsOf(h.button('Zur Importvorschau übernehmen')).onClick;
  await h.act(() => { accept(); accept(); });
  assert.deepEqual(selected, [[boundary, row.name, detail.boundarySource]]);
});

test('Aargau keeps both special areas visible only as protected and excludes nonexistent IDs from copies and documents', () => {
  for (const source of [old, regionalSource(next)]) {
    for (const id of ['69','71','82','301','900','01','4']) {
      const special = id === '301' || id === '900';
      const valid = id === '69' || (source === old && ['71','82'].includes(id));
      const ref = { ...sourceRef(source,id), changed:true };
      const item = { ...territory('AG'), boundarySource:ref, boundary };
      const draw = role => createRevierGoogleFeatures([{ geometry:boundary, role, key:'official:' + source.id + ':' + id }]);
      const accepts = fn => { try { return Boolean(fn()); } catch { return false; } };
      const context = source.id + ' / ' + id;
      assert.equal(!!normalizeRevierBoundarySource(ref), valid || special, context);
      assert.equal(accepts(() => normalizeRevierBoundarySource(ref,item)), valid, context);
      assert.equal(accepts(() => normalizeRevierDocumentSource(ref)), valid, context);
      assert.equal(accepts(() => draw('protected')), special, context);
      assert.equal(accepts(() => draw('official')), valid, context);
      if (valid) assert.deepEqual(importRevierKml(exportRevierKml(item)).boundarySource, ref);
      else assert.equal(accepts(() => importRevierKml(exportRevierKml(item)).boundarySource), false, context);
    }
  }
});

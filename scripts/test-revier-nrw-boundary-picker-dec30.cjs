// Real React picker, ownership hook and packaged pages. Only local HTTP replies
// are simulated. No SDK, account, permission prompt or writable storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const React = local('react');
const load = createLoader();
const { KREFELD, KLEVE, VIERSEN, HOCHSAUERLAND, AARGAU_2027, regionalIndex, regionalSource } =
  load('lib/revier-regional-sources.js');
const wesel = load('lib/revier-boundary-sources.js').getRevierBoundarySource('DE', 'NW');
const header = 'x-jagdlatein-account-generation';
const accounts = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const sourceSelector = 'select[aria-label="Grenzdatensatz wählen"]';
const source = h => h.container.querySelector(sourceSelector);
const entry = h => h.container.querySelector('section[aria-label="Amtliches Revier auswählen"] select');
const apply = h => h.button('Zur Importvorschau übernehmen');
const loading = 'Verfügbare Reviere abrufen';
const territory = (props = {}) => ({
  country: 'DE', region: 'NW', id: 'private-1', name: 'Bisheriger Name',
  facilities: [], observations: [], boundary: null, ...props,
});
const rawChange = value => {
  const target = { value };
  return { target, currentTarget: target };
};
const change = (h, node, value) => h.act(() => {
  assert.ok(node && !node.disabled, 'Expected an enabled picker');
  node.value = value;
  assert.equal(node.value, value);
  node.dispatchEvent(new h.window.Event('change', { bubbles: true }));
});
function page(id, ordinal) {
  return fs.readFileSync(path.join(root, 'data/geodata/regional-v1', id, ordinal + '.json'));
}
function origin(id, row) {
  return { sourceId: id, featureId: row.id, datasetDate: regionalSource(id).datasetDate,
    fetchedAt: regionalIndex(id).fetchedAt, changed: false };
}
function linked(id) {
  const row = JSON.parse(page(id, 0)).find(row => row.geometry && row.kind === 'territory');
  return territory({ boundary: row.geometry, boundarySource: origin(id, row) });
}
async function picker(t, initial = {}) {
  const previews = [], jobs = [];
  // Register before fixture disposal so the DOM is still available for inspection.
  let h;
  t.after(() => {
    if (!h) return;
    assert.equal(h.requests.length, 0);
    for (const { url, options } of jobs) {
      assert.match(url, /^\/api\/revier\/boundaries(?:\/regional)?\?/);
      assert.equal(options.method || 'GET', 'GET');
      assert.equal(options.credentials, 'same-origin');
      assert.equal(options.cache, 'no-store');
      assert.equal(options.body, undefined);
    }
    assert.equal(h.scripts().length + h.sdk.maps.length, 0);
  });
  h = await fixture(t, {
    componentName: 'components/RevierBoundaryPicker.js', configuration: { enabled: 'false' },
    initial: { accountKey: accounts[0], territory: territory(), onSelect: (...args) => previews.push(args), ...initial },
  });
  // The fixture restores fetch. Keep aborted responses manually resolvable.
  globalThis.fetch = (url, options) => new Promise(resolve => jobs.push({ url, options, resolve }));
  assert.equal(h.requests.length, 0);
  return Object.assign(h, { jobs, previews });
}
const switchTo = (h, id) => change(h, source(h), id);
async function until(predicate) {
  const deadline = performance.now() + 30000;
  while (!predicate()) {
    assert.ok(performance.now() < deadline, 'Waiting for the local catalogue reader');
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  }
}
async function loadRegion(h, id) {
  assert.equal(source(h).value, id);
  const first = h.jobs.length, rows = [];
  await h.click('Reviere laden');
  for (const [p, pin] of regionalIndex(id).pages.entries()) {
    await until(() => h.jobs[first + p] || h.container.querySelector('[role="alert"]'));
    assert.equal(entry(h), null, 'No partial catalogue on screen');
    const job = h.jobs[first + p];
    assert.equal(job.url, '/api/revier/boundaries/regional?source=' + id + '&page=' + p);
    assert.equal(job.options.signal.aborted, false);
    assert.equal(job.options.redirect, 'error');
    assert.equal(new Headers(job.options.headers).get(header), h.props.accountKey);
    const bytes = page(id, p);
    assert.equal(bytes.length, pin.bytes);
    rows.push(...JSON.parse(bytes));
    await h.act(() => job.resolve(new Response(bytes, { headers: {
      [header]: h.props.accountKey, 'Content-Type': 'application/json', 'Content-Length': String(bytes.length),
    } })));
  }
  await until(() => entry(h) || h.container.querySelector('[role="alert"]'));
  assert.ok(entry(h), h.container.textContent);
  assert.equal(h.jobs.length, first + regionalIndex(id).pages.length);
  return rows;
}

test('NRW · one source selector, five distinct choices, linked district or Wesel by default', async t => {
  const h = await picker(t);
  const expected = new Map([[wesel.id, 'Wesel'], [HOCHSAUERLAND, 'Hochsauerlandkreis'],
    [KREFELD, 'Krefeld'], [KLEVE, 'Kleve'], [VIERSEN, 'Viersen']]);
  assert.equal(h.container.querySelectorAll(sourceSelector).length, 1);
  assert.equal(source(h).value, wesel.id);
  assert.equal(source(h).options.length, 5);
  assert.deepEqual(new Set([...source(h).options].map(o => o.value)), new Set(expected.keys()));
  for (const option of source(h).options) assert.ok(option.textContent.includes(expected.get(option.value)));
  for (const id of [KREFELD, KLEVE, VIERSEN, HOCHSAUERLAND]) {
    await h.render({ territory: linked(id) });
    assert.equal(source(h).value, id);
    assert.ok(h.button('Reviere laden'));
  }
  await h.render({ territory: territory() });
  assert.equal(source(h).value, wesel.id);
  for (const invalid of ['unknown', AARGAU_2027, '', 'de-ni-diepholz-jagdreviere-20250423']) {
    await h.act(() => propsOf(source(h)).onChange(rawChange(invalid)));
    assert.equal(source(h).value, wesel.id);
  }
  assert.ok(h.button(loading));
  await h.render({ territory: territory({ country: 'CH', region: 'NW' }) });
  assert.equal(source(h), null, 'Nidwalden is not Nordrhein-Westfalen');
  assert.doesNotMatch(h.container.textContent, /Kleve|Viersen|Krefeld|Wesel|Hochsauerlandkreis/);
  assert.equal(h.jobs.length + h.previews.length, 0);
});

test('Two-source regions retain one direct switch and no extra source selector', async t => {
  const h = await picker(t);
  for (const [country, region, next, previous] of [
    ['DE', 'NI', /Diepholz/, /Ammerland/], ['CH', 'AG', /2027/, /2019/],
  ]) {
    await h.render({ territory: territory({ country, region }) });
    assert.equal(source(h), null);
    const switchButton = label => {
      const choices = [...h.container.querySelectorAll('button')].filter(node => label.test(node.textContent));
      assert.equal(choices.length, 1);
      return choices[0];
    };
    assert.ok(h.button(loading));
    await h.act(() => switchButton(next).click());
    assert.ok(h.button('Reviere laden'));
    await h.act(() => switchButton(previous).click());
    assert.ok(h.button(loading));
  }
  assert.equal(h.jobs.length + h.previews.length, 0);
});

for (const [label, id, count, blocked] of [
  ['Krefeld', KREFELD, 21, ['3538', '3856', '5870']],
  ['Kleve', KLEVE, 293, ['190', '214']],
  ['Viersen', VIERSEN, 133, ['1636', '1853', '1854', '2065', '4465']],
  ['Hochsauerlandkreis', HOCHSAUERLAND, 568, ['M1-12', 'M4-18', 'M5-13', 'M5-26', 'M5-27', 'M6-40', 'M6-49']],
]) {
  test(label + ' · only supported local territories can reach an explicit, single preview', async t => {
    const original = linked(id === KREFELD ? KLEVE : KREFELD), before = structuredClone(original);
    const h = await picker(t, { territory: original });
    await switchTo(h, id);
    assert.equal(h.jobs.length, 0, 'Choosing another source does not load or save a territory');
    const rows = await loadRegion(h, id);
    const eligible = rows.filter(row => row.kind === 'territory' && row.geometry);
    assert.equal(eligible.length, count);
    assert.deepEqual(rows.filter(row => !eligible.includes(row)).map(row => row.id).sort(), blocked.sort());
    assert.deepEqual([...entry(h).options].filter(o => o.value).map(o => [o.value, o.textContent]),
      eligible.map(row => [row.id, row.name]));
    assert.equal(apply(h).disabled, true);
    for (const value of blocked) {
      await h.act(() => propsOf(entry(h)).onChange(rawChange(value)));
      assert.equal(entry(h).value, '');
      assert.equal(apply(h).disabled, true);
    }
    const target = eligible.at(-1);
    await change(h, entry(h), target.id);
    assert.equal(apply(h).disabled, false);
    assert.equal(h.previews.length, 0);
    const submit = propsOf(apply(h)).onClick;
    await h.act(() => { apply(h).click(); submit(); });
    assert.deepEqual(h.previews, [[target.geometry, target.name, origin(id, target)]]);
    assert.equal(entry(h).value, '');
    assert.ok(apply(h).disabled);
    assert.deepEqual(original, before, 'A preview does not replace the saved territory');
    assert.equal(h.jobs.length, regionalIndex(id).pages.length);
  });
}

test('A district change retires the old selection and preview immediately, including A → B → A', async t => {
  const h = await picker(t, { territory: linked(KREFELD) });
  const rows = await loadRegion(h, KREFELD);
  const choice = rows.find(item => item.geometry);
  await change(h, entry(h), choice.id);
  const oldSelect = propsOf(entry(h)).onChange, submit = propsOf(apply(h)).onClick;
  const changeDistrict = propsOf(source(h)).onChange;
  await h.act(() => {
    changeDistrict(rawChange(VIERSEN));
    submit();
    oldSelect(rawChange(choice.id));
  });
  assert.equal(h.previews.length, 0);
  assert.equal(source(h).value, VIERSEN);
  assert.equal(entry(h), null);
  const retiredLoad = propsOf(h.button('Reviere laden')).onClick;
  await switchTo(h, KREFELD);
  const fetched = h.jobs.length;
  await h.act(() => {
    changeDistrict(rawChange(KLEVE));
    retiredLoad();
    submit();
  });
  assert.equal(source(h).value, KREFELD);
  assert.equal(h.jobs.length, fetched);
  await loadRegion(h, KREFELD);
  await h.act(() => oldSelect(rawChange(choice.id)));
  assert.equal(entry(h).value, '');
  await change(h, entry(h), choice.id);
  await h.act(submit);
  assert.equal(h.previews.length, 0);
  await h.click('Zur Importvorschau übernehmen');
  assert.deepEqual(h.previews, [[choice.geometry, choice.name, origin(KREFELD, choice)]]);
});

test('Changing districts cancels the request and ignores late replies even after the original district is reselected', async t => {
  const h = await picker(t);
  await switchTo(h, KLEVE);
  await h.click('Reviere laden');
  const old = h.jobs.at(-1);
  assert.ok(old.url.includes(KLEVE));
  assert.equal(old.options.signal.aborted, false);
  await switchTo(h, KREFELD);
  assert.ok(old.options.signal.aborted);
  await switchTo(h, KLEVE);
  await loadRegion(h, KLEVE);
  const count = h.jobs.length;
  await change(h, entry(h), entry(h).options[1].value);
  const selected = entry(h).value;
  await h.act(() => old.resolve(Response.json({}, { status: 409 })));
  assert.equal(entry(h).value, selected);
  assert.equal(h.container.querySelector('[role="alert"]'), null);
  assert.equal(h.jobs.length, count);
  assert.equal(h.previews.length, 0);
  await h.click('Zur Importvorschau übernehmen');
  assert.equal(h.previews.length, 1);
  assert.equal(h.previews[0][2].sourceId, KLEVE);
});

test('Wesel catalogue and detail calls retire when leaving the existing source', async t => {
  const h = await picker(t);
  const oldLoad = propsOf(h.button(loading)).onClick;
  await h.click(loading);
  const first = h.jobs[0];
  assert.equal(first.url, '/api/revier/boundaries?country=DE&region=NW');
  await switchTo(h, KREFELD);
  assert.ok(first.options.signal.aborted);
  await h.act(() => { first.resolve(Response.json({}, { status: 401 })); oldLoad(); });
  assert.equal(h.jobs.length, 1);
  assert.equal(h.container.querySelector('[role="alert"]'), null);
  await switchTo(h, wesel.id);
  await h.click(loading);
  const stamp = '2026-12-30T08:00:00.000Z';
  const meta = { source: wesel, accountKey: accounts[0], available: true, fetchedAt: stamp };
  const row = { id: '1', name: 'Testgebiet', kind: 'territory', status: 'ready' };
  const polygon = { type: 'Polygon', coordinates: [[[6.6, 51.6], [6.61, 51.6], [6.61, 51.61], [6.6, 51.6]]] };
  const detail = { ...meta, entry: { ...row, boundary: polygon }, boundarySource: {
    sourceId: wesel.id, datasetDate: wesel.datasetDate, featureId: row.id, changed: false, fetchedAt: stamp,
  } };
  async function chooseWesel() {
    await h.act(() => h.jobs.at(-1).resolve(Response.json({ ...meta, entries: [row] })));
    await change(h, h.container.querySelector('section select'), row.id);
    await h.click('Grenze zur Vorschau laden');
    const job = h.jobs.at(-1);
    assert.equal(job.url, '/api/revier/boundaries?country=DE&region=NW&id=1');
    return job;
  }
  const stale = await chooseWesel();
  await switchTo(h, VIERSEN);
  assert.equal(stale.options.signal.aborted, true);
  await h.act(() => stale.resolve(Response.json(detail)));
  assert.equal(h.previews.length, 0);
  assert.ok(h.button('Reviere laden'));
  await switchTo(h, wesel.id);
  await h.click(loading);
  const current = await chooseWesel();
  await h.act(() => current.resolve(Response.json(detail)));
  const submit = propsOf(apply(h)).onClick;
  const leave = propsOf(source(h)).onChange;
  await h.act(() => { leave(rawChange(KLEVE)); submit(); });
  assert.equal(source(h).value, KLEVE);
  assert.equal(h.previews.length, 0);
  assert.equal(h.jobs.length, 5);
});

test('A new account or territory retires requests and callbacks, even before passive cleanup', async t => {
  const h = await picker(t, { territory: linked(KREFELD) });
  await loadRegion(h, KREFELD);
  await change(h, entry(h), entry(h).options[1].value);
  const submit = propsOf(apply(h)).onClick;
  const choose = propsOf(source(h)).onChange;
  await h.render({ accountKey: accounts[1] }, () => {
    submit();
    choose(rawChange(VIERSEN));
  });
  assert.equal(h.previews.length, 0);
  assert.equal(source(h).value, KREFELD);
  assert.equal(entry(h), null);
  await h.click('Reviere laden');
  const staleJob = h.jobs.at(-1);
  assert.equal(new Headers(staleJob.options.headers).get(header), accounts[1]);
  await h.render({ territory: territory({ id: 'private-2' }) });
  assert.equal(staleJob.options.signal.aborted, true);
  assert.equal(source(h).value, wesel.id);
  await h.act(() => { staleJob.resolve(Response.json({}, { status: 409 })); submit(); choose(rawChange(KLEVE)); });
  assert.equal(source(h).value, wesel.id);
  const loadWesel = propsOf(h.button(loading)).onClick;
  const requests = h.jobs.length;
  await h.unmount();
  await h.act(() => { submit(); choose(rawChange(KLEVE)); loadWesel(); });
  assert.equal(h.previews.length, 0);
  assert.equal(h.jobs.length, requests);
});

test('Disabled picker, invalid parent and logout refuse source switches and retired retries', async t => {
  let live = true;
  const h = await picker(t, { territory: linked(KREFELD), isCurrent: () => live });
  const choose = propsOf(source(h)).onChange;
  const oldLoad = propsOf(h.button('Reviere laden')).onClick;
  const tryRetired = () => { choose(rawChange(VIERSEN)); oldLoad(); };
  await h.render({ disabled: true });
  assert.equal(source(h).disabled, true);
  await h.act(tryRetired);
  assert.equal(source(h).value, KREFELD);
  assert.equal(h.jobs.length, 0);
  await h.render({ disabled: false });
  live = false;
  await h.act(tryRetired);
  assert.equal(source(h).value, KREFELD);
  assert.equal(h.jobs.length, 0);
  live = true;
  await h.click('Reviere laden');
  await h.act(() => h.jobs[0].resolve(Response.json({}, { status: 503 })));
  assert.ok(h.container.querySelector('[role="alert"]'));
  const retry = propsOf(h.button('Erneut laden')).onClick;
  await switchTo(h, VIERSEN);
  assert.equal(h.container.querySelector('[role="alert"]'), null);
  const liveLoad = propsOf(h.button('Reviere laden')).onClick;
  const switchBack = propsOf(source(h)).onChange;
  await h.act(() => {
    retry();
    h.window.dispatchEvent(new h.window.Event('jagdlatein-logout'));
    liveLoad();
    switchBack(rawChange(wesel.id));
  });
  assert.equal(h.jobs.length, 1);
  assert.equal(h.previews.length, 0);
  assert.equal(source(h).value, VIERSEN);
  await h.render({ accountKey: accounts[1] });
  assert.equal(source(h).value, KREFELD);
  await h.click('Reviere laden');
  assert.equal(new Headers(h.jobs[1].options.headers).get(header), accounts[1]);
  await h.unmount();
  assert.ok(h.jobs[1].options.signal.aborted);
});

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
const {
  KREFELD, KLEVE, VIERSEN, HOCHSAUERLAND, MAERKISCHER_KREIS, STEINFURT, ESSEN, MUENSTER,
  AARGAU_2027, DIEPHOLZ, OSTERHOLZ, NIENBURG, regionalIndex, regionalSource,
} = load('lib/revier-regional-sources.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const wesel = getRevierBoundarySource('DE', 'NW');
const ammerland = getRevierBoundarySource('DE', 'NI');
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
  return territory({ region: regionalSource(id).region, boundary: row.geometry, boundarySource: origin(id, row) });
}
function checkDistrictCredit(h, id) {
  const district = regionalSource(id);
  const links = [...h.container.querySelectorAll('section[aria-label="Amtliches Revier auswählen"] a')];
  const caption = id === STEINFURT ? 'Kreis Steinfurt · Jagdbezirke' : id === ESSEN ? 'Stadt Essen · Jagdbezirkskarte' : 'bearbeitet';
  const expected = new Map([[caption, district.url], ['dl-de/by-2-0', district.licenseUrl]]);
  if (id === OSTERHOLZ) expected.set('Landkreis Osterholz', district.providerUrl);
  assert.equal(links.length, expected.size);
  assert.deepEqual(new Map(links.map(link => [link.textContent, link.getAttribute('href')])), expected);
  assert.equal(links[0].closest('p').textContent, district.attribution);
  for (const link of links) {
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'));
  }
  const dataset = links.find(link => link.textContent === caption);
  assert.equal(dataset.getAttribute('aria-label'), district.title + ' · bearbeiteter Datensatz');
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

test('NRW · one source selector, eight distinct choices, linked district or Wesel by default', async t => {
  const h = await picker(t);
  const expected = new Map([[wesel.id, 'Wesel'], [HOCHSAUERLAND, 'Hochsauerlandkreis'],
    [KREFELD, 'Krefeld'], [KLEVE, 'Kleve'], [VIERSEN, 'Viersen'], [MAERKISCHER_KREIS, 'Märkischer Kreis'], [STEINFURT, 'Kreis Steinfurt'], [ESSEN, 'Stadt Essen']]);
  assert.equal(h.container.querySelectorAll(sourceSelector).length, 1);
  assert.equal(source(h).value, wesel.id);
  assert.equal(source(h).options.length, 8);
  assert.match(source(h).closest('label').textContent, /^Kreis oder Stadt/);
  assert.deepEqual(new Set([...source(h).options].map(o => o.value)), new Set(expected.keys()));
  for (const option of source(h).options) assert.ok(option.textContent.includes(expected.get(option.value)));
  for (const id of [KREFELD, KLEVE, VIERSEN, HOCHSAUERLAND, MAERKISCHER_KREIS, STEINFURT, ESSEN]) {
    await h.render({ territory: linked(id) });
    assert.equal(source(h).value, id);
    assert.ok(h.button('Reviere laden'));
  }
  await h.render({ territory: territory() });
  assert.equal(source(h).value, wesel.id);
  for (const invalid of ['unknown', AARGAU_2027, '', DIEPHOLZ, OSTERHOLZ, NIENBURG, MUENSTER]) {
    await h.act(() => propsOf(source(h)).onChange(rawChange(invalid)));
    assert.equal(source(h).value, wesel.id);
  }
  assert.ok(h.button(loading));
  await h.render({ territory: territory({ country: 'CH', region: 'NW' }) });
  assert.equal(source(h), null, 'Nidwalden is not Nordrhein-Westfalen');
  assert.doesNotMatch(h.container.textContent, /Kleve|Viersen|Krefeld|Wesel|Hochsauerlandkreis|Märkischer Kreis|Stadt Essen|Stadt Münster/);
  assert.equal(h.jobs.length + h.previews.length, 0);
});

test('Aargau keeps its direct switch between 2019 and 2027, without a source dropdown', async t => {
  const h = await picker(t);
  await h.render({ territory: territory({ country: 'CH', region: 'AG' }) });
  const switchButton = label => {
    assert.equal(source(h), null);
    const choices = [...h.container.querySelectorAll('button')].filter(node => label.test(node.textContent));
    assert.equal(choices.length, 1);
    return choices[0];
  };
  assert.ok(h.button(loading));
  await h.act(() => switchButton(/2027/).click());
  assert.ok(h.button('Reviere laden'));
  await h.act(() => switchButton(/2019/).click());
  assert.ok(h.button(loading));
  assert.equal(source(h), null);
  assert.equal(h.jobs.length + h.previews.length, 0);
});

test('Niedersachsen · one district picker for Ammerland, Diepholz, Osterholz and Nienburg, respecting saved sources', async t => {
  const h = await picker(t);
  const selectNRW = propsOf(source(h)).onChange;
  await h.render({ territory: territory({ region: 'NI' }) });
  const expected = new Map([[ammerland.id, 'Landkreis Ammerland'], [DIEPHOLZ, 'Landkreis Diepholz'],
    [OSTERHOLZ, 'Landkreis Osterholz'], [NIENBURG, 'Landkreis Nienburg/Weser']]);
  assert.equal(h.container.querySelectorAll(sourceSelector).length, 1);
  assert.match(source(h).closest('label').textContent, /^Kreis oder Stadt/);
  assert.equal(source(h).options.length, 4);
  assert.deepEqual(new Map([...source(h).options].map(o => [o.value, o.textContent])), expected);
  assert.doesNotMatch(h.container.textContent, /Kleve|Viersen|Krefeld|Wesel|Hochsauerlandkreis|Märkischer Kreis|Stadt Essen|Stadt Münster/);
  assert.equal(source(h).value, ammerland.id);
  assert.ok(h.button(loading));
  await h.act(() => {
    selectNRW(rawChange(KREFELD));
    propsOf(source(h)).onChange(rawChange(wesel.id));
  });
  assert.equal(source(h).value, ammerland.id);
  for (const id of [DIEPHOLZ, OSTERHOLZ, NIENBURG]) {
    await switchTo(h, id);
    assert.equal(source(h).value, id);
    assert.ok(h.button('Reviere laden'));
    await switchTo(h, ammerland.id);
    assert.ok(h.button(loading));
    await h.render({ territory: linked(id) });
    assert.equal(source(h).value, id);
    assert.ok(h.button('Reviere laden'));
  }
  await h.render({ territory: territory({ region: 'NI' }) });
  assert.equal(source(h).value, ammerland.id);
  assert.ok(h.button(loading));
  assert.equal(h.jobs.length + h.previews.length, 0);
});

test('NI · Ammerland preview stays private on district change, stale Diepholz replies cannot replace Osterholz', async t => {
  const original = territory({ region: 'NI' }), before = structuredClone(original);
  const h = await picker(t, { territory: original });
  const stamp = '2026-12-30T08:00:00.000Z';
  const meta = { source: ammerland, accountKey: accounts[0], available: true, fetchedAt: stamp };
  const row = { id: '1', name: 'Testgebiet', kind: 'territory', status: 'ready' };
  const polygon = { type: 'Polygon', coordinates: [[[8.0, 53.2], [8.01, 53.2], [8.01, 53.21], [8.0, 53.2]]] };
  const boundarySource = { sourceId: ammerland.id, datasetDate: ammerland.datasetDate,
    featureId: row.id, changed: false, fetchedAt: stamp };
  async function previewAmmerland() {
    await h.click(loading);
    const catalogue = h.jobs.at(-1);
    assert.equal(catalogue.url, '/api/revier/boundaries?country=DE&region=NI');
    await h.act(() => catalogue.resolve(Response.json({ ...meta, entries: [row] })));
    await change(h, h.container.querySelector('section select'), row.id);
    await h.click('Grenze zur Vorschau laden');
    const detail = h.jobs.at(-1);
    assert.equal(detail.url, catalogue.url + '&id=1');
    await h.act(() => detail.resolve(Response.json({ ...meta, entry: { ...row, boundary: polygon }, boundarySource })));
    return propsOf(apply(h)).onClick;
  }
  const staleSubmit = await previewAmmerland();
  await switchTo(h, DIEPHOLZ);
  await h.click('Reviere laden');
  const stale = h.jobs.at(-1);
  assert.equal(stale.url, '/api/revier/boundaries/regional?source=' + DIEPHOLZ + '&page=0');
  await switchTo(h, OSTERHOLZ);
  assert.ok(stale.options.signal.aborted);
  assert.equal(h.jobs.length, 3);
  const rows = await loadRegion(h, OSTERHOLZ);
  const references = rows.filter(item => item.kind === 'reference-area');
  assert.deepEqual(references.map(item => item.id).sort(),
    ['1233', '1237', '1260', '1261', '1262', '1264', '1294', '1296']);
  assert.deepEqual(references.filter(item => !item.geometry).map(item => item.id).sort(), ['1237', '1262']);
  assert.deepEqual(rows.filter(item => !item.geometry).map(item => item.id).sort(),
    ['1210', '1229', '1237', '1243', '1245', '1262', '1265', '1271', '1299']);
  const target = rows.find(item => item.id === '1179');
  assert.ok(target?.geometry);
  assert.equal(target.name, '1105', 'District number and source feature ID are distinct');
  await change(h, entry(h), target.id);
  const bytes = page(DIEPHOLZ, 0);
  await h.act(() => {
    staleSubmit();
    stale.resolve(new Response(bytes, { headers: {
      [header]: accounts[0], 'Content-Type': 'application/json', 'Content-Length': String(bytes.length),
    } }));
  });
  assert.equal(h.container.querySelector('[role="alert"]'), null);
  assert.equal(entry(h).value, target.id);
  assert.equal(h.previews.length, 0);
  const oldOsterholz = propsOf(apply(h)).onClick;
  await switchTo(h, ammerland.id);
  const currentSubmit = await previewAmmerland();
  await h.act(() => { oldOsterholz(); staleSubmit(); });
  assert.equal(h.previews.length, 0);
  await h.act(() => { apply(h).click(); currentSubmit(); });
  assert.deepEqual(h.previews, [[polygon, row.name, boundarySource]]);
  assert.equal(h.jobs.length, 5 + regionalIndex(OSTERHOLZ).pages.length);
  assert.deepEqual(original, before);
});

for (const [label, id, count, blocked] of [
  ['Diepholz', DIEPHOLZ, 312, ['gj-202', 'gj-206', 'gj-374', 'gj-4397', 'gj-4398', 'gj-9603']],
  ['Osterholz', OSTERHOLZ, 114, [
    '1210', '1229', '1233', '1237', '1243', '1245', '1260', '1261',
    '1262', '1264', '1265', '1271', '1294', '1296', '1299',
  ]],
  ['Nienburg/Weser', NIENBURG, 247, ['10', '11', '24', '64', '76', '99', '129', '167', '177']],
  ['Märkischer Kreis', MAERKISCHER_KREIS, 325, [
    '10035', '11000', '11005', '11013', '12007', '12014', '12046', '14030', '14031', '14034',
    '14039', '2013', '3008', '5017', '5018', '5033', '8008', '8014', '9023',
  ]],
  ['Kreis Steinfurt', STEINFURT, 412, ["01-010","02-021","03-005","03-007","04-007","05-011","05-020","06-021","07-024","07-026","11-023","11-024","13-020","13-024","14-020","14-023","16-005","17-032","18-022","19-031","19-038","23-024","24-024"]],
  ['Stadt Essen', ESSEN, 38, ['103', '123', '3535']],
  ['Krefeld', KREFELD, 21, ['3538', '3856', '5870']],
  ['Kleve', KLEVE, 293, ['190', '214']],
  ['Viersen', VIERSEN, 133, ['1636', '1853', '1854', '2065', '4465']],
  ['Hochsauerlandkreis', HOCHSAUERLAND, 568, ['M1-12', 'M4-18', 'M5-13', 'M5-26', 'M5-27', 'M6-40', 'M6-49']],
]) {
  test(label + ' · only supported local territories can reach an explicit, single preview', async t => {
    const other = regionalSource(id).region === 'NI'
      ? (id === DIEPHOLZ ? OSTERHOLZ : DIEPHOLZ)
      : (id === KREFELD ? KLEVE : KREFELD);
    const original = linked(other), before = structuredClone(original);
    const h = await picker(t, { territory: original });
    await switchTo(h, id);
    assert.equal(h.jobs.length, 0, 'Choosing another source does not load or save a territory');
    if ([OSTERHOLZ, MAERKISCHER_KREIS, STEINFURT, ESSEN].includes(id)) checkDistrictCredit(h, id);
    const rows = await loadRegion(h, id);
    if ([OSTERHOLZ, MAERKISCHER_KREIS, STEINFURT, ESSEN].includes(id)) checkDistrictCredit(h, id);
    const eligible = rows.filter(row => row.kind === 'territory' && row.geometry);
    assert.equal(eligible.length, count);
    assert.deepEqual(rows.filter(row => !eligible.includes(row)).map(row => row.id).sort(), blocked.sort());
    assert.deepEqual([...entry(h).options].filter(o => o.value).map(o => [o.value, o.textContent]),
      eligible.map(row => [row.id, row.name]));
    assert.equal(apply(h).disabled, true);
    for (const value of [...blocked, '__unknown__']) {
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

test('Märkischer Kreis · the two districts numbered 12020 keep distinct names, boundaries and import identities', async t => {
  const h = await picker(t);
  await switchTo(h, MAERKISCHER_KREIS);
  const rows = await loadRegion(h, MAERKISCHER_KREIS);
  const pair = rows.filter(item => item.id.startsWith('12020'));
  assert.deepEqual(pair.map(item => [item.id, item.name]), [
    ['12020-EJB', '12020 · EJB'], ['12020-GJB', '12020 · GJB'],
  ]);
  const [first, second] = pair;
  assert.notDeepEqual(first.geometry, second.geometry);
  await change(h, entry(h), first.id);
  const submitFirst = propsOf(apply(h)).onClick;
  await change(h, entry(h), second.id);
  await h.act(submitFirst);
  assert.equal(h.previews.length, 0);
  assert.equal(entry(h).selectedOptions[0].textContent, second.name);
  await h.click('Zur Importvorschau übernehmen');
  await change(h, entry(h), first.id);
  await h.act(submitFirst);
  assert.equal(h.previews.length, 1);
  await h.click('Zur Importvorschau übernehmen');
  assert.deepEqual(h.previews, [second, first].map(item =>
    [item.geometry, item.name, origin(MAERKISCHER_KREIS, item)]));
  assert.equal(h.jobs.length, regionalIndex(MAERKISCHER_KREIS).pages.length);
});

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

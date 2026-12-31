// Real Choice, Canvas, SVG click handlers and boundary hook. Only the account,
// map services and same-origin HTTP transport are isolated. Read the bundled
// regional pages byte for byte, without calling a provider or a live account.
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs'), { createHash } = require('node:crypto');
const { root, local } = require('./helpers/project-module.cjs');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const React = local('react');
const index = require('../lib/revier-regional-index.json');
const account = '11111111-1111-4111-8111-111111111111';
const header = 'x-jagdlatein-account-generation';
const sources = [
  { id: 'at-b-jagdgebiete-2021', country: 'AT', region: 'B', label: 'Burgenland', count: 484, selectable: 424, references: 1, protected: 0 },
  { id: 'de-ni-diepholz-jagdreviere-20250423', country: 'DE', region: 'NI', label: 'Niedersachsen', count: 318, selectable: 312, references: 0, protected: 0 },
  { id: 'ch-ag-jagdreviere-20270101', country: 'CH', region: 'AG', label: 'Aargau', count: 176, selectable: 174, references: 0, protected: 2 },
  { id: 'de-nw-hochsauerlandkreis-jagdreviere-20261101', country: 'DE', region: 'NW', label: 'Hochsauerlandkreis', count: 575, selectable: 568, references: 0, protected: 0 },
  { id: 'de-nw-steinfurt-jagdbezirke-20261230', country: 'DE', region: 'NW', label: 'Kreis Steinfurt', count: 435, selectable: 412, references: 0, protected: 0 },
  { id: 'de-nw-krefeld-jagdbezirke-20261120', country: 'DE', region: 'NW', label: 'Stadt Krefeld', count: 24, selectable: 21, references: 0, protected: 0 },
  { id: 'de-nw-kleve-jagdbezirke-20260212', country: 'DE', region: 'NW', label: 'Kreis Kleve', count: 295, selectable: 293, references: 1, protected: 0 },
  { id: 'de-nw-viersen-jagdbezirke-20260728', country: 'DE', region: 'NW', label: 'Kreis Viersen', count: 138, selectable: 133, references: 5, protected: 0 },
  { id: 'de-ni-osterholz-jagdbezirke-20250716', country: 'DE', region: 'NI', label: 'Landkreis Osterholz', count: 129, selectable: 114, references: 8, missingReferences: 2, protected: 0 },
  { id: 'de-ni-nienburg-jagdbezirke-20261230', country: 'DE', region: 'NI', label: 'Landkreis Nienburg/Weser', count: 256, selectable: 247, references: 0, protected: 0 },
  { id: 'de-nw-maerkischer-kreis-jagdbezirke-20261115', country: 'DE', region: 'NW', label: 'Märkischer Kreis', count: 344, selectable: 325, references: 0, protected: 0 },
  { id: 'de-nw-essen-jagdbezirke-20260402', country: 'DE', region: 'NW', label: 'Stadt Essen', count: 41, selectable: 38, references: 0, protected: 0 },
  { id: 'de-by-cham-jagdreviere-20260908', country: 'DE', region: 'BY', label: 'Landkreis Cham', count: 315, selectable: 294, references: 0, protected: 0 },
];
const region = h => h.container.querySelector('select[aria-label="Region wählen"]');
const outlines = h => [...h.container.querySelectorAll('svg path[role="button"]')];
const results = h => h.container.querySelector('ul[aria-label="Verfügbare Reviere"]');
const info = h => h.container.querySelector('[aria-label="Ausgewählte Reviergrenze"]');
const click = (h, node) => h.act(() => node.dispatchEvent(new h.window.MouseEvent('click', { bubbles: true, cancelable: true })));

async function chooser(t) {
  const chosen = [];
  const h = await fixture(t, {
    componentName: 'components/RevierTerritoryChoice.js', configuration: { enabled: 'false' },
    initial: { territory: null, territories: [], onChoose(value) { chosen.push(value); return true; } },
  });
  assert.equal(h.container.querySelectorAll('select[aria-label="Region wählen"]').length, 1);
  assert.equal(region(h).value, '');
  assert.equal(h.requests.length, 0, 'An unselected chooser must not preload regional data');
  for (const source of sources) {
    const options = [...region(h).options].filter(option => option.value === source.id);
    assert.equal(options.length, 1, source.id);
    assert.ok(options[0].textContent.includes(source.label), options[0].textContent);
    assert.doesNotMatch(options[0].textContent, /keine Grenzdaten/);
  }
  return { ...h, jobs: interceptPages(h), chosen };
}

function interceptPages(h) {
  // This fixture restores the original fetch descriptor on teardown.
  const jobs = [];
  const fallback = globalThis.fetch;
  globalThis.fetch = (url, options = {}) => {
    const address = new URL(url, h.window.location.href);
    if (address.origin !== h.window.location.origin || address.pathname !== '/api/revier/boundaries/regional') return fallback(url, options);
    return new Promise(resolve => jobs.push({
      source: address.searchParams.get('source'), page: Number(address.searchParams.get('page')),
      params: [...address.searchParams.keys()], options, resolve, settled: false,
    }));
  };
  return jobs;
}

async function chooseRegion(h, source) {
  await h.act(() => {
    const select = region(h);
    select.value = source.id;
    select.dispatchEvent(new h.window.Event('change', { bubbles: true }));
  });
  assert.equal(region(h).value, source.id);
  assert.ok(!results(h), 'No incomplete or stale search catalogue');
  assert.equal(outlines(h).length, 0, 'No partial or old boundaries');
}

function pageResponse(job) {
  const { source, page, params, options } = job;
  assert.deepEqual(params.sort(), ['page', 'source']);
  assert.equal(options.method || 'GET', 'GET');
  assert.equal(options.credentials, 'same-origin');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.redirect, 'error');
  assert.equal(new Headers(options.headers).get(header), account);
  assert.ok(sources.some(s => s.id === source));
  assert.ok(Number.isSafeInteger(page) && index[source].pages[page]);
  const bytes = fs.readFileSync(path.join(root, 'data/geodata/regional-v1', source, page + '.json'));
  const pin = index[source].pages[page];
  assert.equal(bytes.length, pin.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pin.sha256);
  job.rows = JSON.parse(bytes);
  assert.equal(job.rows.length, pin.count);
  assert.equal(job.rows.filter(row => row.geometry).length, pin.ready);
  job.settled = true;
  return new Response(bytes, { headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Content-Length': String(bytes.length),
    'Cache-Control': 'private, no-store, max-age=0', [header]: account,
  } });
}

async function deliverPages(h, source, prepare, ready = results) {
  const deadline = performance.now() + 60000;
  const jobs = () => h.jobs.filter(job => job.source === source.id);
  assert.ok(jobs().length, 'An explicit region selection starts the first page');
  while (!ready(h) && !h.container.querySelector('[role="alert"]') && performance.now() < deadline) {
    if (jobs().filter(job => job.settled).length < index[source.id].pages.length) {
      assert.equal(outlines(h).length, 0, 'Only a complete verified catalogue can appear');
    }
    await React.act(async () => {
      for (const job of jobs()) {
        if (job.settled || job.options.signal.aborted) continue;
        const response = pageResponse(job);
        prepare?.(response, job.page);
        job.resolve(response);
      }
      await new Promise(done => setTimeout(done, 8));
    });
  }
  return jobs().sort((a, b) => a.page - b.page);
}

async function loadPages(h, source, ready = results) {
  const pages = await deliverPages(h, source, undefined, ready);
  const failure = h.container.querySelector('[role="alert"]');
  assert.ok(!failure, failure?.textContent);
  assert.ok(ready(h), h.container.textContent.slice(-500));
  assert.deepEqual(pages.map(job => job.page), index[source.id].pages.map((_, i) => i));
  const rows = pages.flatMap(job => job.rows);
  assert.equal(rows.length, source.count);
  assert.equal(rows.filter(row => row.geometry && row.kind === 'territory').length, source.selectable);
  assert.equal(rows.filter(row => row.kind === 'reference-area').length, source.references);
  assert.equal(rows.filter(row => row.kind === 'special-area').length, source.protected);
  return rows;
}

function checkChoice(chosen, source, row) {
  assert.equal(chosen.country, source.country);
  assert.equal(chosen.region, source.region);
  assert.equal(chosen.dataset.source.id, source.id);
  assert.equal(chosen.dataset.accountKey, account);
  assert.equal(chosen.entry.kind, 'territory');
  assert.equal(chosen.entry.status, 'ready');
  assert.equal(chosen.entry.id, row.id);
  assert.equal(chosen.entry.name, row.name);
  assert.equal(chosen.entry.boundarySource.sourceId, source.id);
  assert.equal(chosen.entry.boundarySource.featureId, row.id);
  assert.deepEqual(chosen.entry.boundary, row.geometry);
}

for (const source of sources) test(source.label + ' opens a real map shape and search result, with no adoption of protected or reference areas', async t => {
  const h = await chooser(t);
  await chooseRegion(h, source);
  const rows = await loadPages(h, source);
  if (source.region === 'NW') {
    assert.ok(region(h).selectedOptions[0].textContent.includes(source.label));
    const options = [...region(h).options].filter(option => option.value.startsWith('de-nw-'));
    const historical = options.filter(option => option.value === 'de-nw-moenchengladbach-jagdbezirke-200403');
    assert.equal(historical.length, 1);
    assert.match(historical[0].textContent, /Mönchengladbach · Archiv 2004/);
    const orientation = options.filter(option => option.value === 'de-nw-muenster-jagdbezirke-20261014');
    assert.equal(orientation.length, 1);
    assert.equal(orientation[0].textContent, 'Stadt Münster · Orientierung · Nordrhein-Westfalen');
    const herne = options.filter(option => option.value === 'de-nw-herne-jagdbezirke-20261230');
    assert.equal(herne.length, 1);
    assert.equal(herne[0].textContent, 'Stadt Herne · Orientierung · Nordrhein-Westfalen');
    assert.equal(options.length, 11);
    const ordinary = options.filter(option => option !== historical[0] && option !== orientation[0] && option !== herne[0]);
    assert.equal(ordinary.length, 8);
    assert.deepEqual(ordinary.map(option => option.value).sort(),
      ['de-nw-wesel-jagdbezirke-20261124', ...sources.filter(item => item.region === 'NW').map(item => item.id)].sort());
  }
  if (['NW', 'NI'].includes(source.region)) {
    assert.match(region(h).selectedOptions[0].textContent, /^.+ · (Niedersachsen|Nordrhein-Westfalen)$/);
  }
  if (source.label === 'Landkreis Osterholz' || source.label === 'Märkischer Kreis') {
    const footer = h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
    assert.equal(footer.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]').textContent, 'dl-de/by-2-0');
    if (source.region === 'NI') {
      assert.match(footer.textContent, /© Landkreis Osterholz 2026 \(dl-de\/by-2-0\) · bearbeitet/);
      assert.equal(footer.querySelector('a[href="https://www.landkreis-osterholz.de"]').textContent, 'Landkreis Osterholz');
      assert.ok(footer.querySelector('a[href*="98d2b2e7-83e5-49bc-a7bb-ba370cf68e30"]'));
    } else {
      assert.match(footer.textContent, /Land NRW – Märkischer Kreis \(2026\) · bearbeitet, dl-de\/by-2-0/);
      assert.ok(footer.querySelector('a[href$="Jagdbezirke_MK_EPSG25832_SHAPE.zip"]'));
    }
  }
  if (source.label === 'Landkreis Nienburg/Weser') {
    const credit = h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
    assert.ok(credit.textContent.includes('Untere Jagdbehörde Landkreis Nienburg/Weser, GIS-Büro'));
    assert.match(h.container.querySelector('[aria-label="Grenzstand auf der Karte"]').textContent, /Nienburg · Grenzstand unbekannt/);
    assert.equal(credit.querySelector('a[href="https://www.govdata.de/dl-de/zero-2-0"]').textContent, 'DL-DE Zero 2.0');
    assert.ok(credit.querySelector('a[href="https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer/0"]'));
  }
  if (source.label === 'Stadt Essen') {
    const credit = h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
    assert.match(credit.textContent, /Stadt Essen · Jagdbezirkskarte · Daten geändert durch Jagdlatein · dl-de\/by-2-0/);
    assert.ok(credit.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]'));
    const dataset = [...credit.querySelectorAll('a')].find(link => link.textContent === 'Stadt Essen · Jagdbezirkskarte');
    assert.ok(dataset && dataset.href.startsWith('https://'));
  }
  if (source.label === 'Kreis Steinfurt') {
    const credit = h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
    assert.match(credit.textContent, /Kreis Steinfurt · Jagdbezirke · Daten geändert durch Jagdlatein · dl-de\/by-2-0/);
    assert.match(h.container.querySelector('[aria-label="Grenzstand auf der Karte"]').textContent, /Grenzstand unbekannt/);
    assert.ok(credit.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]'));
    assert.ok(credit.querySelector('a[href="https://gis.kreis-steinfurt.de/arcgis14/rest/services/OpenData/OpenData_Umwelt/MapServer/4"]'));
  }
  if (source.id === 'de-nw-hochsauerlandkreis-jagdreviere-20261101') {
    const select = region(h);
    assert.match(select.selectedOptions[0].textContent, /Hochsauerlandkreis/);
    assert.ok([...select.options].some(option => option.value === 'de-nw-wesel-jagdbezirke-20261124' && option.textContent.includes('Wesel')));
    const credits = h.container.querySelector('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
    assert.ok(credits?.textContent.includes('Land NRW - Hochsauerlandkreis (2026)'));
    assert.ok(credits.textContent.includes('Abruf 30.12.2026'));
    assert.ok(credits.querySelector('a[href="https://registry.gdi-de.org/id/de.nw/HSK_Jagdreviere"]'));
    assert.ok(credits.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]'));
  }
  const dismiss = h.container.querySelector('button[aria-label="Nur Grenzen anzeigen"]');
  if (dismiss) await click(h, dismiss);
  const targets = rows.filter(row => row.geometry && row.kind === 'territory' && row.name.length <= 80);
  const mapTarget = targets[0], searchTarget = targets.at(-1);
  const byName = row => outlines(h).find(node => node.querySelector('title')?.textContent === row.name);
  assert.equal(outlines(h).length, source.selectable + source.references - (source.missingReferences || 0) + source.protected);
  const target = byName(mapTarget);
  assert.ok(target && target.getAttribute('d').length > 10, mapTarget.name);
  await click(h, target);
  assert.equal(h.chosen.length, 1, 'A direct polygon click opens a territory');
  checkChoice(h.chosen[0], source, mapTarget);
  assert.ok(!info(h));
  const list = [...results(h).querySelectorAll('button')];
  assert.equal(list.filter(node => !node.disabled).length, source.selectable);
  const selectableNames = new Set(rows.filter(row => row.geometry && row.kind === 'territory').map(row => row.name));
  assert.deepEqual(new Set(list.filter(node => !node.disabled).map(node => node.querySelector('strong').textContent)), selectableNames);
  for (const row of rows.filter(row => row.kind !== 'territory')) {
    assert.ok(!list.some(node => node.querySelector('strong')?.textContent === row.name));
    const area = byName(row);
    if (source.label === 'Landkreis Osterholz' && ['1237', '1262'].includes(row.id)) {
      assert.equal(row.geometry, null);
      assert.equal(area, undefined);
      continue;
    }
    assert.ok(area, row.name);
    await click(h, area);
    assert.equal(h.chosen.length, 1);
    assert.ok(info(h)?.textContent.includes(row.name));
    if (source.label === 'Landkreis Osterholz') {
      assert.match(info(h).textContent, /Staatsforst/);
      assert.doesNotMatch(info(h).textContent, /Banngebiet|Schongebiet|Nachbarkreis/);
      assert.match(area.getAttribute('aria-label'), /Staatsforst/);
    }
    if (source.region === 'NW') {
      assert.match(info(h).textContent, /Nachbarkreis/);
      assert.doesNotMatch(info(h).textContent, /Banngebiet|Schongebiet/);
    }
    assert.doesNotMatch(info(h).textContent, /Dieses Revier öffnen/);
    await h.click('Reviergrenze schliessen');
  }
  const input = h.container.querySelector('input[type="search"][aria-label="Revier suchen"]');
  const search = input.closest('details');
  await h.act(() => {
    search.open = true;
    search.dispatchEvent(new h.window.Event('toggle'));
  });
  assert.ok(search.open);
  await h.act(() => {
    Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, 'value').set.call(input, searchTarget.name);
    input.dispatchEvent(new h.window.Event('input', { bubbles: true }));
  });
  const matches = [...results(h).querySelectorAll('button')];
  assert.ok(matches.length && matches.length < list.length);
  const match = matches.find(node => node.querySelector('strong')?.textContent === searchTarget.name);
  assert.ok(match && !match.disabled, searchTarget.name);
  await click(h, match);
  assert.equal(h.chosen.length, 2);
  checkChoice(h.chosen[1], source, searchTarget);
  assert.ok(h.jobs.every(j => j.source === source.id));
  assert.equal(h.jobs.length, index[source.id].pages.length, 'Map taps and searches reuse the complete catalogue');
  assert.equal(h.requests.length, 0, 'No unrelated requests, including weather or saves');
});

test('A late page for a retired region cannot populate the active map or search', async t => {
  const h = await chooser(t), [first, next] = sources;
  await chooseRegion(h, first);
  const retired = h.jobs.slice();
  assert.ok(retired.length && retired.every(job => job.source === first.id));
  await chooseRegion(h, next);
  assert.ok(retired.every(job => job.options.signal.aborted));
  await h.act(() => retired.forEach(job => job.resolve(pageResponse(job))));
  assert.equal(outlines(h).length, 0);
  assert.ok(!results(h));
  const rows = await loadPages(h, next);
  const allowed = new Set(rows.filter(row => row.geometry).map(row => row.name));
  assert.equal(outlines(h).length, next.selectable);
  assert.ok(outlines(h).every(node => allowed.has(node.querySelector('title').textContent)));
  assert.equal(h.jobs.filter(job => job.source === first.id).length, retired.length);
  assert.equal(h.chosen.length + h.requests.length, 0);
});

test('A mismatched account generation on page two withholds the entire region', async t => {
  const h = await chooser(t), source = sources[1];
  await chooseRegion(h, source);
  const pages = await deliverPages(h, source, (response, page) => {
    if (page === 1) response.headers.set(header, '22222222-2222-4222-8222-222222222222');
  });
  assert.deepEqual(pages.map(job => job.page), [0, 1]);
  assert.ok(h.container.querySelector('[role="alert"]'));
  assert.equal(outlines(h).length, 0);
  assert.ok(!results(h));
  assert.equal(h.chosen.length + h.requests.length, 0);
});

test('A linked Aargau 2027 territory previews an official replacement once and retires stale picker actions', async t => {
  const source = sources[2], previews = [];
  const original = require('../data/geodata/regional-v1/ch-ag-jagdreviere-20270101/0.json')[0];
  const provenance = row => ({
    sourceId: source.id, featureId: row.id, datasetDate: '2026-12-22',
    fetchedAt: index[source.id].fetchedAt, changed: false,
  });
  const territory = {
    id: 'linked-copy', name: 'Eigene Revierkopie', country: source.country, region: source.region,
    boundary: original.geometry, boundarySource: provenance(original), facilities: [], observations: [],
  };
  const h = await fixture(t, {
    componentName: 'components/RevierBoundaryPicker.js', configuration: { enabled: 'false' },
    initial: { territory, onSelect(boundary, name, boundarySource) { previews.push({ boundary, name, boundarySource }); } },
  });
  h.jobs = interceptPages(h);
  const picker = view => view.container.querySelector('section[aria-label="Amtliches Revier auswählen"] select');
  const apply = () => h.button('Zur Importvorschau übernehmen');
  const select = row => h.act(() => {
    picker(h).value = row.id;
    picker(h).dispatchEvent(new h.window.Event('change', { bubbles: true }));
  });
  assert.match(h.container.querySelector('h3').textContent, /Aargau.*2027/);
  assert.equal(h.requests.length + h.jobs.length, 0);
  await h.click('Reviere laden');
  assert.ok(!picker(h));
  const rows = await loadPages(h, source, picker);
  const candidates = rows.filter(row => row.kind === 'territory' && row.geometry);
  assert.deepEqual([...picker(h).options].map(option => option.value).filter(Boolean), candidates.map(row => row.id));
  assert.ok(apply().disabled);
  const first = candidates[1], second = candidates.at(-1);
  await select(first);
  const retiredSubmit = propsOf(apply()).onClick, retiredSelect = propsOf(picker(h)).onChange;
  await select(second);
  await h.act(() => {
    retiredSubmit();
    retiredSelect({ target: { value: first.id } });
  });
  assert.equal(previews.length, 0);
  assert.equal(picker(h).value, second.id);
  const consumed = propsOf(apply()).onClick;
  await h.act(() => {
    apply().click();
    consumed();
  });
  assert.equal(previews.length, 1, 'A double click creates only one preview');
  assert.deepEqual(previews[0], { boundary: second.geometry, name: second.name, boundarySource: provenance(second) });
  assert.equal(picker(h).value, '');
  assert.ok(apply().disabled);
  assert.deepEqual(territory.boundarySource, provenance(original));
  assert.strictEqual(territory.boundary, original.geometry);
  await select(second);
  await h.act(consumed);
  assert.equal(previews.length, 1, 'Reselecting the same object cannot revive an old preview callback');
  const oldTerritorySubmit = propsOf(apply()).onClick;
  await h.render({ territory: { ...territory, id: 'other-copy' } });
  assert.ok(!picker(h));
  await h.act(oldTerritorySubmit);
  assert.equal(previews.length, 1, 'A callback cannot carry a selection to another territory');
  assert.equal(h.jobs.length, index[source.id].pages.length);
  assert.equal(h.requests.length, 0, 'A preview does not save a territory or request the legacy edition');
});

test('Baden-Württemberg and Bayern expose only local links, and Cham opens from the state view', async t => {
  const h = await chooser(t);
  for (const [regionCode, names] of [
    ['BW', ['Freiburg im Breisgau','Emmendingen','Waldshut','Rottweil','Schwarzwald-Baar-Kreis','Stadt Bruchsal']],
    ['BY', ['Starnberg','Neustadt a.d. Waldnaab · 2018']],
  ]) {
    await chooseRegion(h, {id:'region:DE:' + regionCode});
    const links = [...h.container.querySelectorAll('a[aria-label$="· externe Karte"]')];
    assert.deepEqual(links.map(a => a.textContent.trim()), names.map(n => n + ' ↗'));
    assert.ok(links.every(a => a.protocol === 'https:' && a.target === '_blank' && a.rel.includes('noreferrer')));
    assert.equal(h.jobs.length, 0);
    assert.ok(h.container.querySelector('[value="lines-de-' + (regionCode === 'BW' ? 'bw-rotwild' : 'by-cham') + '"]'));
  }
  const source = sources.find(s => s.region === 'BY');
  await click(h, h.container.querySelector('button[value="' + source.id + '"]'));
  assert.equal(region(h).value, source.id);
  await loadPages(h, source);
  assert.match(h.container.textContent, /Landkreis Cham et al\./);
  assert.ok(h.container.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]'));
  assert.equal(h.chosen.length, 0);
  await click(h, h.container.querySelector('button[value="region:DE:BY"]'));
  assert.equal(region(h).value, 'region:DE:BY');
  assert.equal(outlines(h).length, 0);
});

test('Cham reserves REV_ID and exact names in the real catalogue including blocked boundaries', () => {
  const {createLoader} = require('./helpers/project-module.cjs');
  const {territorySearchRows, matchRevierTerritories} = createLoader()('lib/revier-territory-search.js');
  const source = sources.find(s => s.region === 'BY');
  const entries = index[source.id].pages.flatMap((_, page) =>
    JSON.parse(fs.readFileSync(path.join(root, 'data/geodata/regional-v1', source.id, page + '.json'))));
  const rows = territorySearchRows({source, entries}, []);
  const search = query => matchRevierTerritories(rows, query).map(r => r.entry.id);
  for (const entry of entries) {
    assert.deepEqual(search('Nr. 00' + entry.id), [entry.id]);
    assert.deepEqual(search(entry.name), [entry.id]);
  }
  for (const value of ['0','+11','-11','57','0057','82','8/2','GJR Arrach II','Eggersberg II']) assert.deepEqual(search(value), [], value);
  assert.deepEqual(search('Berndorf'), ['212']);
  assert.ok(index[source.id].blocked.includes('212'));
  assert.deepEqual(search('Oberndorf'), ['90']);
});

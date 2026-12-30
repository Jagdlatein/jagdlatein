// Real chooser and map surfaces. Only local fixtures, no credentials or external services.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { getRevierBounds } = load('lib/revier-core.js');
const id = 'de-he-wetteraukreis-jagdbezirke-20260824';
const readPages = source => load('lib/revier-regional-sources.js').regionalIndex(source).pages.map((_, n) =>
  fs.readFileSync(path.join(__dirname, '../data/geodata/regional-v1', source, n + '.json')));
const all = readPages(id).flatMap(buffer => JSON.parse(buffer));
const district = all.find(entry => entry.id === '04 17');
const florstadt = all.filter(entry => entry.geometry && entry.name.includes('Florstadt'));
const generation = 'x-jagdlatein-account-generation';

async function map(t, google = false, source = id) {
  const pages = readPages(source);
  const chosen = [], reads = [];
  const h = await fixture(t, {
    componentName: 'components/RevierTerritoryChoice.js',
    ...(google ? {} : { configuration: { enabled: 'false' } }),
    initial: { territory: null, territories: [], onChoose(value) { chosen.push(value); return true; },
      ...(source === ms ? { onCreate() { assert.fail('No personal setup from Münster'); } } : {}) }
  });
  const find = selector => h.container.querySelector(selector);
  const hits = () => [...h.container.querySelectorAll('[data-revier-search-hit=true]')];
  const button = () => find('[data-revier-search-map]');
  globalThis.fetch = async (raw, options) => {
    const url = new URL(raw, 'https://example.invalid');
    assert.equal(url.origin + url.pathname, 'https://example.invalid/api/revier/boundaries/regional');
    assert.equal(options.method || 'GET', 'GET');
    assert.equal(new Headers(options.headers).get(generation), h.props.accountKey);
    assert.equal(url.searchParams.get('source'), source);
    const page = Number(url.searchParams.get('page'));
    reads.push(page);
    return new Response(pages[page], { headers: { 'Content-Type': 'application/json', [generation]: h.props.accountKey } });
  };
  const selector = find('[aria-label="Region wählen"]');
  await h.act(() => { selector.value = source; selector.dispatchEvent(new h.window.Event('change', { bubbles: true })); });
  const end = performance.now() + 20000;
  while (!find(source === ms ? 'ul[aria-label="Umrisse in Münster"] li' : 'ul[aria-label="Verfügbare Reviere"] li')) {
    assert.ok(performance.now() < end, 'Local archive failed to load');
    await h.act();
  }
  if (google) await h.finish();
  const input = find(source === ms ? 'input[aria-label="Umriss suchen"]' : 'input[aria-label="Revier suchen"]'), panel = input.closest('details');
  const type = async value => {
    if (!panel.open) await h.act(() => panel.querySelector('summary').click());
    assert.ok(panel.open);
    await h.act(() => propsOf(input).onChange({ target: { value } }));
  };
  const show = async value => {
    await type(value);
    assert.ok(button(), value);
    await h.act(() => button().click());
    assert.equal(panel.open, false);
    assert.equal(chosen.length, 0);
    assert.deepEqual(reads, pages.map((_, n) => n));
    assert.equal(h.location.length + h.requests.length, 0);
  };
  return { h, panel, type, hits, button, show, chosen, find, selector };
}

const ms = 'de-nw-muenster-jagdbezirke-20261014';
const outlines = readPages(ms).flatMap(buffer => JSON.parse(buffer));

test('Münster matches every retained code, preserves the distinction between Jagd and Jagd-Bogen and never guesses a missing code', () => {
  const { matchMuensterAreas, muensterMapChoices, muensterRows } = load('lib/revier-muenster.js');
  const data = { source: { id: ms }, entries: outlines.map(entry => ({
    ...entry, status: 'ready', boundarySource: { sourceId: ms, featureId: entry.id }
  })) };
  const rows = muensterRows(data);
  assert.equal(rows.length, 86);
  const ids = query => matchMuensterAreas(rows, query).map(row => row.entry.id);
  for (const entry of outlines) {
    for (const query of [entry.name, entry.id, entry.id.toLowerCase().replace('_', ' '), entry.id.replace('_', '')]) {
      assert.deepEqual(ids(query), [entry.id], query);
    }
  }
  for (const query of ['O_30', 'o 7', 'O7', 'W_25', '7', '25', '30', 'W_02', 'w+2', 'w-2', 'W_2 · Jagd', 'A_1 · Jagd-Bogen', 'Jagdgebiet', 'A_1/W_2']) {
    assert.deepEqual(ids(query), [], query);
  }
  assert.deepEqual(ids('a'), outlines.filter(entry => entry.id.startsWith('A_')).map(entry => entry.id));
  const groups = muensterMapChoices(rows, '');
  assert.deepEqual(groups.map(({ town, entries }) => [town, entries.length]), [['Eigenjagd',45], ['Jagd',14], ['Jagd-Bogen',27]]);
  for (const { town, entries } of groups) {
    assert.deepEqual(ids(town), entries.map(row => row.id));
    assert.ok(entries.every(row => row.name.endsWith(' · ' + town)));
  }
  assert.deepEqual(ids('Jagdbogen'), ids('Jagd-Bogen'));
  const item = data.entries[0];
  for (const patch of [{ kind: 'territory' }, { status: 'unsupported' }, { name: 'A_2 · Jagd' }, { boundarySource: { sourceId: ms, featureId: 'A_2' } }]) {
    assert.equal(muensterRows({ ...data, entries: [{ ...item, ...patch }] }).length, 0);
  }
});

for (const google of [false, true]) test((google ? 'Google' : 'SVG') + ' Münster frames just the requested class or code and never adopts a reference', async t => {
  const { h, panel, type, hits, button, chosen, find, show, selector } = await map(t, google, ms);
  const layer = h.sdk.layers.at(-1);
  const features = () => [...layer.features.values()];
  const highlighted = () => google ? features().filter(f => layer.style(f).strokeColor === '#ffd45d') : hits();
  const options = () => [...panel.querySelectorAll('[data-revier-muenster-types] button')];
  const info = () => find('[aria-label="Umriss in Münster"]');
  const count = () => find('[data-revier-hit-count]')?.textContent;
  const credit = find('[aria-label="Pflichtangaben der sichtbaren Kartenebenen"]');
  assert.match(credit.textContent, /Stadt Münster · Jagdbezirke · Daten geändert durch Jagdlatein · dl-de\/by-2-0/);
  assert.ok(credit.querySelector('a[href="https://opendata.stadt-muenster.de/dataset/jagdbezirke-der-stadt-m%C3%BCnster"]'));
  assert.ok(credit.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]'));
  assert.equal(find('[aria-label="Verfügbare Reviere"]'), null);
  assert.equal(find('[aria-label="Revier suchen"]'), null);
  assert.match(h.container.textContent, /Umrisse können sich überlappen/);
  assert.doesNotMatch(h.container.textContent, /Banngebiet|Schutzflächen|Noch keine Reviergrenze|Eigenes Revier einrichten|Als Revier öffnen/);
  assert.match(find('[data-revier-layer-counts]').textContent, /86 Umrisse · nur zur Orientierung/);
  if (google) {
    assert.equal(features().length, 86);
    for (const feature of features()) assert.deepEqual(feature.data.properties, { role: 'reference' });
  } else assert.equal(h.container.querySelectorAll('path.referenceBoundary').length, 86);
  await type('');
  assert.equal(find('[aria-label="Umriss suchen"]').placeholder, 'Kürzel, z. B. W_2');
  assert.equal(panel.querySelectorAll('li').length, 86);
  assert.equal(find('[data-revier-municipalities]'), null);
  assert.equal(options().length, 3);
  const stale = propsOf(options()[0]).onClick;
  for (const bad of ['O_7', 'O_30', 'W_25', 'W_2 · Jagd', '2']) {
    await type(bad);
    assert.equal(button(), null);
    assert.equal(panel.querySelector('li'), null);
    assert.match(panel.textContent, /Kein passender Umriss/);
  }
  await h.act(stale);
  assert.ok(panel.open);
  for (const [i, label, n] of [[0, 'Eigenjagd', 45], [1, 'Jagd', 14], [2, 'Jagd-Bogen', 27]]) {
    await type('');
    await h.act(() => options()[i].click());
    assert.equal(panel.open, false);
    assert.equal(count(), n + ' Treffer');
    assert.equal(highlighted().length, n);
    const expected = outlines.filter(entry => entry.name.endsWith(' · ' + label));
    if (google) assert.deepEqual(highlighted().map(f => f.data.geometry), expected.map(e => e.geometry));
    else assert.deepEqual(hits().map(node => node.querySelector('title').textContent), expected.map(e => e.name));
    await h.click('Region anzeigen');
    assert.equal(count(), undefined);
    assert.equal(highlighted().length, 0);
  }
  await show('w 2');
  assert.equal(highlighted().length, 1);
  const item = highlighted()[0];
  if (google) {
    const tap = layer.listeners.find(e => e.name === 'click' && !e.removed);
    assert.equal(item.data.properties.role, 'reference');
    await h.act(() => tap.handler({ feature: item, stop() {} }));
  } else {
    assert.ok(item.classList.contains('referenceBoundary'));
    assert.equal(item.style.strokeWidth, '');
    await h.act(() => propsOf(item).onKeyDown({ key: 'Enter', preventDefault() {} }));
  }
  assert.match(info().textContent, /W_2 · Jagd-Bogen.*Teilgebiet eines Jagdbezirks/);
  assert.match(info().textContent, /Keine Revierübernahme/);
  assert.doesNotMatch(info().textContent, /Revier öffnen|Importvorschau/);
  await h.click('Umriss schliessen');
  await h.click('Region anzeigen');
  if (google) {
    const tap = layer.listeners.find(e => e.name === 'click' && !e.removed);
    const feature = features().find(f => JSON.stringify(f.data.geometry) === JSON.stringify(outlines[0].geometry));
    const latLng = { lng: () => 7.53356309130159, lat: () => 52.01520420602528 };
    await h.act(() => tap.handler({ feature, latLng, stop() {} }));
    const choices = [...find('[data-revier-boundary-hits]').querySelectorAll('button strong')];
    assert.deepEqual(choices.map(el => el.textContent).sort(), ['A_1 · Jagd', 'W_11 · Eigenjagd', 'W_7 · Jagd-Bogen']);
    assert.equal(info(), null);
    await h.act(() => choices.find(el => el.textContent.startsWith('W_11')).closest('button').click());
    assert.match(info().textContent, /W_11 · Eigenjagd/);
    await h.click('Umriss schliessen');
    await show('A1');
    assert.equal(highlighted().length, 1);
    await h.act(() => tap.handler({ feature: highlighted()[0], latLng, stop() {} }));
    assert.equal(tap.removed, true);
    assert.equal(find('[data-revier-boundary-hits]'), null, 'Previous camera listener is retired');
    const currentTap = layer.listeners.find(e => e.name === 'click' && !e.removed);
    await h.act(() => currentTap.handler({ feature: highlighted()[0], latLng, stop() {} }));
    const shared = [...find('[data-revier-boundary-hits]').querySelectorAll('button strong')];
    assert.deepEqual(shared.map(el => el.textContent).sort(), ['A_1 · Jagd', 'W_11 · Eigenjagd', 'W_7 · Jagd-Bogen']);
    await h.act(() => shared.find(el => el.textContent.startsWith('W_7 ')).closest('button').click());
    assert.match(info().textContent, /W_7 · Jagd-Bogen.*Teilgebiet eines Jagdbezirks/);
    await h.click('Umriss schliessen');
    await h.click('Region anzeigen');
  }
  await type('a1');
  assert.equal(panel.querySelectorAll('li button').length, 1);
  const single = panel.querySelector('li button');
  const previous = propsOf(single).onClick;
  await h.act(() => single.click());
  assert.equal(count(), '1 Treffer');
  assert.equal(panel.open, false);
  const empty = [...selector.options].find(option => option.value && option.textContent.includes('Hamburg'));
  await h.act(() => { selector.value = empty.value; selector.dispatchEvent(new h.window.Event('change', { bubbles: true })); });
  await h.act(previous);
  assert.equal(count(), undefined);
  assert.equal(find('[data-revier-muenster-types]'), null);
  assert.match(h.container.textContent, /Eigenes Revier einrichten/, 'Manual setup remains available outside the orientation map');
  assert.equal(chosen.length + h.requests.length + h.location.length + h.sdk.geocodes.length, 0);
});

test('Essen separates municipal numbers and suffixes from object IDs and private aliases', () => {
  const { ESSEN, regionalSource } = load('lib/revier-regional-sources.js');
  const { territorySearchRows, matchRevierTerritories, essenMapChoices } = load('lib/revier-territory-search.js');
  const entries = JSON.parse(readPages(ESSEN)[0]).map(row => ({ ...row, status: row.geometry ? 'ready' : 'unsupported' }));
  const alias = (featureId, name) => ({ name, country: 'DE', region: 'NW', boundarySource: { sourceId: ESSEN, featureId } });
  const rows = territorySearchRows({ source: regionalSource(ESSEN), entries }, [
    alias('101', '44 II'), alias('102', 'Waldwiese'), alias('110', 'I/3'), alias('108', 'I/23'),
    alias('109', 'ID 103'), alias('116', 'Kennung 103'), alias('121', 'Objekt 103'), alias('1313', 'I-3'),
    alias('1414', 'Quell-ID 103'), alias('1818', 'Waldplatz 123'),
  ]);
  const ids = query => matchRevierTerritories(rows, query).map(row => row.entry.id);
  assert.equal(rows.length, 41);
  for (const { id, name } of entries) {
    for (const query of [name, name.slice('Jagdbezirk '.length), 'Nr. ' + name.slice('Jagdbezirk '.length).toLowerCase().replaceAll(' ', '')]) {
      assert.deepEqual(ids(query), [id], query);
    }
    assert.deepEqual(ids(id), [], id);
  }
  assert.deepEqual(ids('Waldwie'), ['102']);
  assert.deepEqual(ids('Waldplatz 123'), ['1818']);
  for (const alias of ['ID 103', 'Objekt 103', 'Kennung 103', 'I-3', 'Quell-ID 103', 'Waldplatz 12']) {
    assert.deepEqual(ids(alias), [], alias);
  }
  assert.deepEqual(ids('Revier I / 10'), ['110']);
  assert.deepEqual(ids('44'), ['4401', '4402', '4403']);
  assert.deepEqual(ids('35'), ['3535']);
  assert.deepEqual(ids('36'), ['3535']);
  for (const bad of ['1', 'i1', 'i 1', '1/1', 'I/-1', 'I/01', '1 3', '+13', '-13', '32.1', '32 b', '44 IIa', '44 i i', '35 36', '35 + 35', '44 IIII']) {
    assert.deepEqual(ids(bad), [], bad);
  }
  const choices = essenMapChoices(rows, '');
  assert.deepEqual(choices.map(item => item.entries.length), [8, 12, 9, 9]);
  assert.deepEqual(choices.flatMap(item => item.entries), entries.filter(row => row.geometry));
  for (const { town, entries: targets } of choices) {
    assert.deepEqual(matchRevierTerritories(rows, town).map(row => row.entry).filter(row => row.geometry), targets);
  }
});

test('Essen previews four label groups and accepts only a deliberate tap on a supported district', async t => {
  const source = 'de-nw-essen-jagdbezirke-20260402';
  const { h, panel, type, button, chosen, show, find } = await map(t, true, source);
  const layer = h.sdk.layers.at(-1);
  const records = JSON.parse(readPages(source)[0]);
  const features = () => [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  const options = () => [...panel.querySelectorAll('[data-revier-essen-numbers] button')];
  const count = () => find('[data-revier-hit-count]')?.textContent;
  assert.equal(layer.features.size, 38);
  assert.equal(count(), undefined);
  await type('');
  assert.equal(find('[aria-label="Revier suchen"]').placeholder, 'Kennung, z. B. I/1 oder 44 II');
  assert.equal(find('[data-revier-municipalities]'), null);
  assert.match(panel.textContent, /I\/3, I\/23 und 35 \+ 36 ohne Umriss/);
  assert.deepEqual(options().map(b => b.getAttribute('aria-label')), [
    'I/… · 8 Umrisse auf Karte zeigen', '13–29 · 12 Umrisse auf Karte zeigen',
    '30–39 · 9 Umrisse auf Karte zeigen', '40–46 · 9 Umrisse auf Karte zeigen'
  ]);
  const stale = propsOf(options()[0]).onClick;
  await type('32');
  await h.act(stale);
  assert.ok(panel.open);
  assert.equal(panel.querySelectorAll('li').length, 1);
  assert.doesNotMatch(panel.querySelector('li').textContent, /3232|32 a/);
  for (const [i, label, from, to] of [[0, 'I/…', 0, 10], [1, '13–29', 10, 22], [2, '30–39', 22, 32], [3, '40–46', 32, 41]]) {
    await type('');
    await h.act(() => options()[i].click());
    assert.equal(panel.open, false);
    assert.equal(find('[aria-label="Revier suchen"]').value, label);
    const expected = records.slice(from, to).filter(row => row.geometry);
    assert.equal(count(), expected.length + ' Treffer');
    assert.deepEqual(features().map(f => f.data.geometry), expected.map(row => row.geometry));
    await h.click('Region anzeigen');
    assert.equal(count(), undefined);
    assert.equal(features().length, 0);
    assert.equal(layer.features.size, 38);
  }
  for (const term of ['I/3', 'I/23', '35+36']) {
    await type(term);
    assert.equal(button(), null);
    assert.ok(panel.querySelector('li button').disabled);
    assert.equal(find('[data-revier-preview-one]'), null);
  }
  await type('4402');
  assert.equal(panel.querySelector('li'), null);
  await show('44 ii');
  assert.equal(count(), '1 Treffer');
  const selected = features();
  assert.equal(selected.length, 1);
  assert.deepEqual(selected[0].data.geometry, records.find(row => row.id === '4402').geometry);
  assert.equal(layer.style(selected[0]).clickable, true);
  assert.equal(chosen.length + h.location.length + h.requests.length + h.sdk.geocodes.length, 0);
  const tap = layer.listeners.find(item => item.name === 'click' && !item.removed);
  await h.act(() => tap.handler({ feature: selected[0] }));
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].entry.name, 'Jagdbezirk 44 II');
  assert.equal(chosen[0].entry.id, '4402');
  assert.deepEqual(chosen[0].entry.boundary, selected[0].data.geometry);
});

test('Nienburg previews only the requested type or number and retires previous shortcuts without saving', async t => {
  const source = 'de-ni-nienburg-jagdbezirke-20261230';
  const { h, panel, type, button, chosen, show, find } = await map(t, true, source);
  const layer = h.sdk.layers.at(-1);
  const highlighted = () => [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  const options = () => [...panel.querySelectorAll('[data-revier-district-types] button')];
  const count = () => find('[data-revier-hit-count]')?.textContent;
  const all = readPages(source).flatMap(buffer => JSON.parse(buffer));
  assert.equal(layer.features.size, 247);
  assert.equal(count(), undefined);
  await type('');
  assert.equal(find('[aria-label="Revier suchen"]').placeholder, 'Laufende Nummer oder Art');
  assert.match(panel.textContent, /laufende Nummer gilt für diesen Abruf/);
  assert.deepEqual(options().map(b => b.getAttribute('aria-label')), [
    'Gemeinschaftsjagd · 165 Umrisse auf Karte zeigen', 'Eigenjagd · 82 Umrisse auf Karte zeigen'
  ]);
  const stale = propsOf(options()[0]).onClick;
  await type('1');
  for (const [i, name, n] of [[1, 'Eigenjagd', 82], [0, 'Gemeinschaftsjagd', 165]]) {
    await type('');
    await h.act(stale);
    assert.ok(panel.open);
    await h.act(() => options()[i].click());
    assert.equal(panel.open, false);
    assert.equal(find('[aria-label="Revier suchen"]').value, name);
    assert.equal(count(), n + ' Treffer');
    const matching = all.filter(row => row.geometry && row.name.includes(i ? 'Eigenjagdbezirk' : 'Gemeinschaftlicher Jagdbezirk'));
    assert.deepEqual(highlighted().map(f => f.data.geometry), matching.map(row => row.geometry));
    await h.click('Region anzeigen');
    assert.equal(count(), undefined);
    assert.equal(highlighted().length, 0);
    assert.equal(layer.features.size, 247);
  }
  await type('10');
  assert.equal(options().length, 0);
  assert.equal(button(), null);
  assert.ok(panel.querySelector('li button').disabled);
  await type('12');
  assert.match(panel.textContent, /Keine passende Nummer oder Bezirksart gefunden/);
  assert.equal(panel.querySelector('li'), null);
  assert.equal(button(), null);
  await type('Eigenjagd 1');
  assert.equal(button(), null);
  await show('Nr. 1');
  assert.equal(count(), '1 Treffer');
  assert.deepEqual(highlighted().map(f => f.data.geometry), [all[0].geometry]);
  assert.equal(chosen.length + h.location.length + h.requests.length, 0);
});

test('Burgenland opens a district or town in place, keeps aliases off the map and never turns a reference into a territory', async t => {
  const source = 'at-b-jagdgebiete-2021';
  const { h, panel, type, button, chosen, show, find } = await map(t, true, source);
  const layer = h.sdk.layers.at(-1);
  const highlighted = () => [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  const options = () => [...panel.querySelectorAll('[data-revier-town-strip] button')];
  const input = find('[aria-label="Revier suchen"]');
  assert.equal(layer.features.size,425);
  await type('');
  assert.equal(input.placeholder,'Gemeinde, Bezirk oder ID');
  assert.equal(options().length,9);
  assert.match(panel.textContent,/Jagdgebiete 2021/);
  const district=options().find(b=>b.querySelector('span').textContent==='Bezirk Oberwart');
  assert.equal(district.getAttribute('aria-label'),'Bezirk Oberwart · 100 Umrisse auf Karte zeigen');
  const earlier=propsOf(district).onClick;
  await h.act(()=>district.click());
  assert.equal(panel.open,false);
  assert.equal(highlighted().length,100);
  await h.act(()=>panel.querySelector('summary').click());
  assert.equal(input.value,'Bezirk Oberwart');
  await type('Oberw');
  await h.act(earlier);
  assert.ok(panel.open);
  assert.equal(options().length,1);
  assert.equal(options()[0].getAttribute('aria-label'),'Oberwart · 3 Umrisse auf Karte zeigen');
  await h.act(()=>options()[0].click());
  assert.equal(highlighted().length,3);
  await type('Breitenbrunn');
  assert.equal(button(),null);
  assert.equal(panel.querySelectorAll('li button[disabled]').length,2);
  await type('187');
  assert.equal(panel.querySelectorAll('li').length,0);
  assert.equal(button(),null);
  await show('Apetlon');
  assert.equal(highlighted().length,4);
  await show('Bezirk 101');
  assert.equal(highlighted().length,6);
  await show('Quell-ID 101');
  assert.equal(highlighted().length,1);
  assert.equal(chosen.length,0);
  for (const item of layer.features.values()) assert.doesNotMatch(JSON.stringify(item.data.properties), /Oberwart|Apetlon|Breitenbrunn|Tobaj|Gemeinde|Bezirk/);
});

test('Steinfurt groups 24 municipalities and highlights only drawable districts without sending a search or adopting a boundary', async t => {
  const source = 'de-nw-steinfurt-jagdbezirke-20261230';
  const { h, panel, type, button, chosen, show, find } = await map(t, true, source);
  const layer = h.sdk.layers.at(-1);
  const highlighted = () => [...layer.features.values()].filter(f => layer.style(f).strokeColor === '#ffd45d');
  assert.equal(layer.features.size, 412);
  await type('');
  const options = () => [...panel.querySelectorAll('[data-revier-town-strip] button')];
  assert.equal(options().length, 24);
  const earlier = propsOf(options()[0]).onClick;
  await type('Ibbe');
  assert.equal(options().length, 1);
  assert.equal(options()[0].getAttribute('aria-label'), 'Ibbenbüren · 23 Umrisse auf Karte zeigen');
  await h.act(earlier);
  assert.ok(panel.open);
  await h.act(() => options()[0].click());
  assert.equal(panel.open, false);
  assert.equal(highlighted().length, 23);
  await type('01-010');
  assert.equal(button(), null);
  assert.equal(panel.querySelectorAll('li').length, 1);
  assert.equal(panel.querySelector('li button').disabled, true);
  assert.equal(panel.querySelector('li [data-revier-preview-one]'), null);
  await type('01001');
  const preview = find('li [data-revier-preview-one]');
  assert.equal(preview.getAttribute('aria-label'), 'Nur 01-001 · Altenberge auf der Karte ansehen');
  await show('Greven');
  assert.equal(highlighted().length, 42);
  await show('01-001');
  assert.equal(highlighted().length, 1);
  const first = JSON.parse(readPages(source)[0])[0];
  assert.deepEqual(highlighted()[0].data.geometry, first.geometry);
  for (const item of layer.features.values()) assert.doesNotMatch(JSON.stringify(item.data.properties), /Steinfurt|Ibbenbüren|Greven|Altenberge|01-001/);
  assert.equal(chosen.length, 0);
  await h.click('Region anzeigen');
  assert.equal(highlighted().length, 0);
  assert.equal(layer.features.size, 412);
});

test('Map preview frames all matching Florstadt districts and retains neighbours for direct taps', async t => {
  const { h, hits, show, chosen, find } = await map(t);
  assert.ok(florstadt.length > 1);
  const target = () => find('path[aria-label="Amtliches Grenzobjekt: ' + district.name + '"]');
  const before = target().getAttribute('d');
  const outlines = () => h.container.querySelectorAll('path[aria-label^="Amtliches Grenzobjekt:"]').length;
  assert.equal(outlines(), 218);
  await show('Florstadt');
  assert.deepEqual(hits().map(node => node.querySelector('title').textContent).sort(), florstadt.map(r => r.name).sort());
  assert.notEqual(target().getAttribute('d'), before);
  // The adapter culls off-screen polygons, but visible neighbours still participate.
  assert.ok(outlines() > florstadt.length);
  await show('0417');
  assert.equal(hits().length, 1);
  assert.ok(hits()[0] === target());
  assert.doesNotMatch(h.container.textContent, /Bann- und Schongebiete/);
  await h.click('Region anzeigen');
  assert.equal(outlines(), 218);
  assert.equal(hits().length, 0);
  assert.equal(target().getAttribute('d'), before);
  await show('04 17');
  await h.act(() => propsOf(target()).onKeyDown({ key: 'Enter', preventDefault() {} }));
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].entry.id, district.id);
  assert.deepEqual(chosen[0].entry.boundary, district.geometry);
});

test('Individual preview isolates one Wetterau outline and does not offer the withheld geometry', async t => {
  const { h, hits, panel, type, chosen } = await map(t);
  const preview = () => panel.querySelectorAll('[data-revier-preview-one]');
  await type('Florstadt');
  assert.equal(preview().length, florstadt.length);
  const button = preview()[1], title = button.parentElement.querySelector('strong').textContent;
  const held = propsOf(button).onClick;
  await h.act(() => button.click());
  assert.deepEqual(hits().map(node => node.querySelector('title').textContent), [title]);
  await type('10_08');
  assert.equal(preview().length, 0);
  await h.act(held);
  assert.ok(panel.open);
  assert.equal(chosen.length, 0);
  assert.equal(h.location.length + h.requests.length, 0);
});

test('Map preview handles empty, unavailable and obsolete results without switching or leaving the list', async t => {
  const { h, panel, type, button, hits, chosen, show } = await map(t);
  await show('0417');
  await type('0417');
  await h.click('Suche leeren');
  assert.equal(hits().length, 0);
  for (const value of ['  ', 'NichtVorhanden', '10_08', '05_04', '07_04']) {
    await type(value);
    assert.ok(!button(), value);
  }
  await type('Florstadt');
  const stale = propsOf(button()).onClick;
  await type('Kefenrod');
  await h.act(stale);
  assert.equal(panel.open, true);
  assert.equal(hits().length, 0);
  const oldFilter = propsOf(button()).onClick;
  await h.act(() => panel.querySelector('input[type=checkbox]').click());
  await h.act(oldFilter);
  assert.ok(panel.open);
  const closed = propsOf(button()).onClick;
  await h.act(() => panel.querySelector('summary').click());
  await h.act(closed);
  assert.equal(hits().length + chosen.length, 0);
  await h.unmount();
  await h.act(closed);
  assert.equal(chosen.length, 0);
});

test('A changed region or logout retires the old map request and the list action', async t => {
  const { h, type, button, hits, show, selector, chosen } = await map(t);
  await show('0417');
  assert.equal(hits().length, 1);
  await type('Florstadt');
  const previous = propsOf(button()).onClick;
  const unavailable = [...selector.options].find(item => item.value && item.textContent.includes('Hamburg'));
  assert.ok(unavailable);
  await h.act(() => { selector.value = unavailable.value; selector.dispatchEvent(new h.window.Event('change', { bubbles: true })); });
  await h.act(previous);
  assert.equal(hits().length, 0);
  assert.ok(!button());
  await h.act(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-logout')));
  await h.act(previous);
  assert.equal(hits().length + chosen.length, 0);
});

test('Google adapter highlights just the matching polygons, switches views and clears on Region without sending the query', async t => {
  const { h, show } = await map(t, true);
  const layer = h.sdk.layers.at(-1), camera = h.sdk.maps.at(-1);
  const overview = camera.getZoom();
  const selected = () => [...layer.features.values()].filter(item => layer.style(item).strokeColor === '#ffd45d');
  await show('Florstadt');
  assert.equal(selected().length, florstadt.length);
  assert.equal(h.container.querySelector('[data-revier-hit-count]').textContent, florstadt.length + ' Treffer');
  assert.ok(camera.getZoom() > overview);
  await show('04 17');
  assert.equal(selected().length, 1);
  assert.deepEqual(selected()[0].data.geometry, district.geometry);
  assert.equal(layer.style(selected()[0]).clickable, true);
  const box = getRevierBounds(district.geometry);
  assert.ok(camera.center.lat >= box.south && camera.center.lat <= box.north);
  assert.ok(camera.center.lng >= box.west && camera.center.lng <= box.east);
  assert.ok(layer.features.size > 1);
  for (const item of layer.features.values()) assert.doesNotMatch(JSON.stringify(item.data.properties), /Florstadt|04 17|Wetterau/i);
  await h.click('Region anzeigen');
  assert.equal(selected().length, 0);
  assert.equal(camera.getZoom(), overview);
  assert.equal(layer.features.size, 218);
});

test('Region restores every outline in a catalogue above the 510-box camera limit', async t => {
  const { h, show } = await map(t, true, 'de-nw-hochsauerlandkreis-jagdreviere-20261101');
  const layer = h.sdk.layers.at(-1), camera = h.sdk.maps.at(-1);
  const overview = { zoom: camera.getZoom(), center: camera.center };
  assert.equal(layer.features.size, 568);
  await show('A0-11');
  assert.ok(camera.getZoom() > overview.zoom);
  await h.click('Region anzeigen');
  assert.deepEqual({ zoom: camera.getZoom(), center: camera.center }, overview);
  assert.equal(layer.features.size, 568);
});

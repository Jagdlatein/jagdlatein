// Verified public archive, local doubles only. No device or account access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { STEINFURT, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const { matchRevierTerritories, territorySearchRows, municipalityMapChoices } = load('lib/revier-territory-search.js');
const { exportRevierKml, importRevierKml, normalizeRevierSettings } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const source = regionalSource(STEINFURT), meta = regionalIndex(STEINFURT);
const digest = data => createHash('sha256').update(data).digest('hex');
const entries = meta.pages.flatMap((_, ordinal) => JSON.parse(fs.readFileSync(
  path.join(root, 'data/geodata/regional-v1', STEINFURT, ordinal + '.json')))).map(row => ({
    ...row, status: row.geometry ? 'ready' : 'unsupported',
  }));
const rows = territorySearchRows({ source, entries }, []);
const ids = results => results.map(row => row.entry.id);
const find = (text, list = rows) => ids(matchRevierTerritories(list, text));
const proof = featureId => ({ sourceId: STEINFURT, featureId, datasetDate: source.datasetDate, fetchedAt: meta.fetchedAt, changed: false });

test('Steinfurt keeps all original numbers, slash-separated labels, shapes and withheld records', () => {
  assert.equal(STEINFURT, 'de-nw-steinfurt-jagdbezirke-20261230');
  assert.equal(source.country, 'DE');
  assert.equal(source.region, 'NW');
  assert.equal(source.partial, true);
  assert.equal(source.datasetDate, '2026-12-30');
  assert.equal(source.dateLabel, 'Metadatenstand');
  assert.match(source.notice, /Grenzstand unbekannt/);
  assert.equal(meta.fetchedAt, '2026-12-30T12:09:11.143Z');
  assert.equal(digest(JSON.stringify(entries.map(({id,name}) => [id,name]))), '742762be09d04adcc4d2ba5b7e3e3b7ce5d74a81fe7eb3fdccabc88d1d738932');
  assert.deepEqual(meta.pages.map(m => m.sha256), ["79ab3227e08a0745555bef93bebd33552031ba1d5166216c3c91f01890b76f98","4493ee0754de688ae9ca912d80b53830bd8d697b8b919d9e31239ff8e840f5e7","51b1e6ecdf9d6aad7dce12c6a6d81dad124466ab16ce46ebc7a4bf8944b69158","4613af495bdb1a38f862b751cf3ff25e62eeba373b338d4865838910a2745b2f"]);
  assert.deepEqual(meta.ids, ids(rows));
  assert.equal(new Set(meta.ids).size, 435);
  assert.equal(meta.blocked.length, 23);
  assert.deepEqual(meta.blocked, entries.filter(e => !e.geometry).map(e => e.id));
  let outer = 0, inner = 0, positions = 0;
  for (const {id, geometry, kind} of entries) {
    assert.match(id, /^\d{2}-\d{3}$/);
    assert.equal(kind, 'territory');
    assert.equal(regionalTerritoryId(STEINFURT, id), !!geometry);
    if (!geometry) continue;
    for (const rings of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
      outer++; inner += rings.length - 1;
      rings.forEach((ring, i) => {
        positions += ring.length;
        assert.deepEqual(ring.at(-1), ring[0]);
        const a = ring.slice(1).reduce((s,[x,y],j) => s + ring[j][0] * y - ring[j][1] * x, 0);
        assert.ok(i ? a < 0 : a > 0);
      });
    }
  }
  assert.deepEqual([outer, inner, positions], [414, 25, 125248]);
});

test('Steinfurt exact numbers and municipalities always select the original district before any private alias', () => {
  const aliases = ['01-010', '01001', 'Ibbenbueren', 'Greven', '01 001', 'Revier 01-001'];
  const copies = aliases.map((name,i) => ({ country:'DE', region:'NW', name, boundarySource:proof(entries.at(-i-1).id) }));
  const saved = territorySearchRows({ source, entries }, copies);
  for (const {id,name} of entries) {
    assert.deepEqual(find(id, saved), [id]);
    assert.deepEqual(find(id.replace('-', ''), saved), [id]);
    assert.deepEqual(find(name, saved), [id]);
    assert.deepEqual(find('Nr. ' + id.replace('-', ' ')), [id]);
  }
  const other = { country:'DE', region:'NW', name:'Altenberge', boundarySource:proof('02-001') };
  assert.deepEqual(find('Altenberge/Emsdetten', territorySearchRows({source,entries}, [other])), []);
  assert.deepEqual(find('001-01'), []);
  assert.deepEqual(find('1-1'), ['01-001']);
  assert.deepEqual(find('01-010', saved), ['01-010']);
  assert.deepEqual(find('01-001 Rheine'), []);
  assert.deepEqual(find('Nr. 99-999'), []);
  assert.deepEqual(find('01-001 02-001'), []);
  assert.deepEqual(find('Gemeinde Hoerstel'), find('Hörstel'));
  assert.deepEqual(find('Ibbenbueren', saved), find('Ibbenbüren'));
  assert.equal(find('Ibbenbüren').length, 25);
  assert.equal(find('Greven', saved).length, 45);
});

test('Steinfurt 24 local shortcuts group each multi-town shape once per municipality without inventing missing outlines', () => {
  const choices = municipalityMapChoices(rows, '');
  assert.equal(choices.length, 24);
  assert.equal(entries.filter(e => e.name.includes('/')).length, 57);
  assert.equal(choices.flatMap(c => c.entries).length, 469);
  for (const { town, entries: options } of choices) {
    const matching = entries.filter(e => e.name.split(' · ')[1].split('/').includes(town));
    assert.deepEqual(find(town), matching.map(e => e.id));
    assert.deepEqual(options.map(e => e.id), matching.filter(e => e.geometry).map(e => e.id));
  }
  assert.deepEqual(municipalityMapChoices(rows, 'Hoe').map(c => c.town), ['Hörstel']);
  assert.deepEqual(municipalityMapChoices(rows, 'Greven'), []);
  assert.deepEqual(municipalityMapChoices(rows, '01-010'), []);
});

test('KML preserves the leading zeroes, credit and provenance, while blocked outlines cannot be substituted', () => {
  const first = entries[0];
  const own = { id:'one', name:first.name, country:'DE', region:'NW', boundary:first.geometry, boundarySource:proof(first.id), facilities:[], observations:[] };
  const kml = exportRevierKml(own);
  for (const marker of ['Kreis Steinfurt', 'Daten geändert durch Jagdlatein', 'dl-de/by-2-0', source.url, source.licenseUrl, 'Metadatenstand 2026-12-30']) assert.ok(kml.includes(marker), marker);
  const back = importRevierKml(kml);
  assert.equal(back.boundarySource.featureId, '01-001');
  assert.deepEqual(mergeRevierBoundary(own, back).boundary, first.geometry);
  for (const fake of [...meta.blocked, '01001', '01_001', '1-1', '01-001 ', '99-999']) {
    const forged = { ...own, boundarySource:proof(fake) };
    assert.equal(normalizeRevierSettings({ version:1, activeId:'one', territories:[forged], channels:{ email:false, push:false } }), null);
    assert.throws(() => exportRevierKml(forged));
    assert.throws(() => mergeRevierBoundary(own, forged));
    assert.throws(() => createRevierGoogleFeatures([{ key:'official:' + STEINFURT + ':' + fake, role:'official', geometry:first.geometry }]));
  }
});

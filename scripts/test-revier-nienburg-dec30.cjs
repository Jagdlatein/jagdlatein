const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { NIENBURG, OSTERHOLZ, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const { matchRevierTerritories, territorySearchRows, nienburgMapChoices } = load('lib/revier-territory-search.js');
const { exportRevierKml, importRevierKml, normalizeRevierSettings } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const source = regionalSource(NIENBURG), meta = regionalIndex(NIENBURG);
const digest = data => createHash('sha256').update(data).digest('hex');
const pages = meta.pages.map((_, i) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', NIENBURG, i + '.json')));
const entries = pages.flatMap(p => JSON.parse(p)).map(row => ({ ...row, status: row.geometry ? 'ready' : 'unsupported' }));
const rows = territorySearchRows({ source, entries }, []);
const find = (q, list = rows) => matchRevierTerritories(list, q).map(row => row.entry.id);
const proof = featureId => ({ sourceId: NIENBURG, featureId, datasetDate: source.datasetDate, fetchedAt: meta.fetchedAt, changed: false });
const skipped = '12 26 67 75 109 132 166 191 213 223 244 259'.split(' ');
const blocked = '10 11 24 64 76 99 129 167 177'.split(' ');

test('Nienburg uses the original running numbers, district types and unmodified GeoJSON rings', () => {
  assert.equal(NIENBURG, 'de-ni-nienburg-jagdbezirke-20261230');
  assert.deepEqual([source.country, source.region, source.partial, source.datasetDate, source.dateLabel],
    ['DE', 'NI', true, '2026-12-30', 'Archivstand']);
  assert.match(source.notice, /Grenzstand unbekannt/);
  assert.equal(meta.fetchedAt, '2026-12-30T13:00:55.409Z');
  assert.equal(digest(JSON.stringify(entries.map(({id, name}) => [id, name]))), 'f0c78e8abd4968a177b532d4f8ff2e9e1f90750dd0b9ad7552931c005184f288');
  assert.deepEqual(pages.map(digest), [
    'c5ef3e38f298ec1a97bb3c4b637a25d21c2690883234009ebd0280219a48e66d',
    '19c0a5034fec12e5024ddc9fa62db789e2cce40f897b2a88ea2f4dd6023ecf00',
    'd41cd084f2674f42e19174dbba67e3654d48dd97b21853f3648241ce72a91f8e',
  ]);
  assert.deepEqual(meta.ids, Array.from({length:268}, (_, i) => String(i + 1)).filter(id => !skipped.includes(id)));
  assert.deepEqual(entries.map(row => row.id), meta.ids);
  assert.deepEqual(entries.filter(row => !row.geometry).map(row => row.id), blocked);
  assert.deepEqual(meta.blocked, blocked);
  let outer = 0, inner = 0, positions = 0;
  for (const {id, name, geometry, kind} of entries) {
    assert.ok(['Gemeinschaftlicher Jagdbezirk', 'Eigenjagdbezirk'].some(type => name === 'Nr. ' + id + ' · ' + type));
    assert.equal(kind, 'territory');
    assert.equal(regionalTerritoryId(NIENBURG, id), !!geometry);
    if (!geometry) continue;
    for (const rings of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
      outer++; inner += rings.length - 1;
      rings.forEach((ring, i) => {
        positions += ring.length;
        assert.deepEqual(ring.at(-1), ring[0]);
        const area = ring.slice(1).reduce((s,[x,y],j) => s + ring[j][0] * y - ring[j][1] * x, 0);
        assert.ok(i ? area < 0 : area > 0);
      });
    }
  }
  assert.deepEqual([outer, inner, positions], [276, 15, 108541]);
});

test('Nienburg rejects ambiguous numbers, gaps and alias collisions, including wrong district types', () => {
  const aliases = ['1','12','Nr. 10','Eigenjagd','Gemeinschaftsjagd','Mein Tal'];
  const copies = aliases.map((name,i) => ({ country:'DE', region:'NI', name, boundarySource:proof(entries[i+1].id) }));
  const saved = territorySearchRows({source, entries}, copies);
  for (const {id, name} of entries) {
    for (const q of [id, name, 'Nr. '+id, 'Lfdnr '+id, 'Nummer '+id, 'Revier '+id]) assert.deepEqual(find(q, saved), [id], q);
    assert.deepEqual(find((name.includes('Eigen') ? 'Gemeinschaftsjagd ' : 'Eigenjagd ') + id, saved), []);
  }
  for (const q of [...skipped, '0','01','+1','-1','1-2','1/2','1 2','1.2','Nr.-1','1,0','Nr. 1 Nr. 2','Nr. 01','269','Gebiet 1']) {
    assert.deepEqual(find(q, saved), [], q);
  }
  assert.deepEqual(find('Mein Tal', saved), ['7']);
  for (const query of ['Eigenjagd 2','Eigenjagd Nr 2','Eigenjagdbezirk Nr. 2','Eigenjagdbezirk Nr 2']) {
    assert.deepEqual(find(query, saved), ['2']);
  }
  for (const query of ['Eigenjagd!', 'Eigenjagd.', 'Eigenjagdbezirk!']) assert.deepEqual(find(query, saved), find('Eigenjagd'));
  assert.deepEqual(find('Gemeinschaftsjagd.', saved), find('Gemeinschaftsjagd'));
  assert.deepEqual(find('...', saved), []);
  assert.deepEqual(find('1 Gemeinschaftsjagd', saved), ['1']);
  const groups = nienburgMapChoices(saved, '');
  assert.deepEqual(groups.map(g => [g.town,g.entries.length,find(g.town,saved).length]),
    [['Gemeinschaftsjagd',165,171],['Eigenjagd',82,85]]);
  for (const g of groups) assert.deepEqual(g.entries.map(e=>e.id), find(g.town,saved).filter(id=>!blocked.includes(id)));
  assert.deepEqual(nienburgMapChoices(rows, '10'), []);
  assert.deepEqual(nienburgMapChoices(rows.map(r=>({...r,sourceId:OSTERHOLZ})), ''), []);
});

test('Nienburg preserves attribution on KML round trip and rejects blocked or missing IDs at import, settings and map', () => {
  const first = entries[0];
  const own = { id:'one', name:first.name, country:'DE', region:'NI', boundary:first.geometry, boundarySource:proof(first.id), facilities:[], observations:[] };
  const kml = exportRevierKml(own);
  for (const marker of ['Untere Jagdbehörde Landkreis Nienburg/Weser', source.license, source.url, source.licenseUrl, 'Archivstand 2026-12-30']) assert.ok(kml.includes(marker), marker);
  const back = importRevierKml(kml);
  assert.equal(back.boundarySource.featureId, '1');
  assert.deepEqual(mergeRevierBoundary(own, back).boundary, first.geometry);
  for (const fake of [...blocked, ...skipped, '01', '1 ', '0', '269']) {
    const forged = { ...own, boundarySource:proof(fake) };
    assert.equal(normalizeRevierSettings({version:1, activeId:'one', territories:[forged], channels:{email:false,push:false}}), null);
    assert.throws(() => exportRevierKml(forged));
    assert.throws(() => mergeRevierBoundary(own, forged));
    assert.throws(() => createRevierGoogleFeatures([{ key:'official:' + NIENBURG + ':' + fake, role:'official', geometry:first.geometry }]));
  }
});

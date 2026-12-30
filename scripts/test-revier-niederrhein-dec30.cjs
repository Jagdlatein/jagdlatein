const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { KREFELD, KLEVE, VIERSEN, ZUG, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const { getRevierCoverage } = load('lib/revier-sources.js');
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { revierChoiceLabel } = load('lib/revier-choice-label.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');

for (const [id, digest, blocked, references] of [
  [KREFELD, 'd6e364fb706e1083cfe0791f9481920898cc833d551fd79061e5b3a45246d367', ['3538', '3856', '5870'], []],
  [KLEVE, '8815162d2e0b686b856bef0ab9d327a132005499c2312329ebbfd4804dd547f4', ['190'], ['214']],
  [VIERSEN, '8c5beebb8478dfcb69880d46ce7bd4d0cf76f570a9a9d0bf76b29b5300e3f341', [], ['1636', '1853', '1854', '2065', '4465']],
  [ZUG, 'fe80123d06b9fd922e50e5b2460911b42428f85486c1eeec1f799856504bb3c1', [], ['1', '2', '3', '4', '5', '6']],
]) test('Preserve all reviewed positions, identifiers and non-adoptable areas in ' + id, () => {
  const source = regionalSource(id), meta = regionalIndex(id);
  const pages = meta.pages.map((_, index) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', id, index + '.json')));
  assert.equal(createHash('sha256').update(Buffer.concat(pages)).digest('hex'), digest);
  const entries = pages.flatMap(page => JSON.parse(page));
  assert.deepEqual(entries.map(e => e.id), meta.ids);
  assert.equal(new Set(meta.ids).size, entries.length);
  assert.deepEqual(entries.filter(e => !e.geometry).map(e => e.id).sort(), blocked);
  assert.deepEqual(entries.filter(e => e.kind === 'reference-area').map(e => e.id).sort(), references);
  const geometry = entries.find(e => e.geometry).geometry;
  for (const number of [...references, ...blocked, 'missing', entries[0].id + ':extra']) {
    assert.equal(regionalTerritoryId(id, number), false);
    for (const role of ['active', 'own', 'official', 'protected', 'reference']) {
      if (role === 'reference' && references.includes(number)) continue;
      assert.throws(() => createRevierGoogleFeatures([{ role, key: 'official:' + id + ':' + number, geometry }]));
    }
  }
  const coverage = getRevierCoverage(source.country, source.region, source.id).boundary;
  assert.equal(coverage.url, source.url);
  assert.equal(coverage.datasetDate, source.datasetDate);
  assert.ok(coverage.label.includes(source.area));
  assert.notEqual(getRevierCoverage('CH', 'NW', id).boundary.url, source.url);
});

test('Identical district numbers from two separate sources stay distinct in the private and sharing selectors', () => {
  const list = [[KREFELD, '4305'], [VIERSEN, '1518']].map(([sourceId, featureId]) =>
    Object.freeze({ country: 'DE', region: 'NW', name: '014', boundarySource: { sourceId, featureId } }));
  assert.deepEqual(list.map(item => revierChoiceLabel(item, list)), ['014 · Stadt Krefeld', '014 · Kreis Viersen']);
  assert.equal(revierChoiceLabel(list[1], list.slice(1)), '014');
  const privateCopy = Object.freeze({ country: 'CH', region: 'NW', name: '014' });
  const expanded = [...list, privateCopy, { ...privateCopy }];
  assert.equal(new Set(expanded.map(item => revierChoiceLabel(item, expanded))).size, expanded.length);
  assert.equal(getRevierCoverage('DE', 'NW', ZUG).boundary.url, getRevierCoverage('DE', 'NW').boundary.url);
  assert.match(getRevierCoverage('DE', 'NW').boundary.label, /Wesel/);
});

test('A printed district number ranks ahead of an unrelated technical feature ID', () => {
  const source = regionalSource(KREFELD);
  const names = ['H-02', '014'];
  const entries = names.map((name, i) => ({ name, id: i === 0 ? '014' : '1000', kind: 'territory' }));
  const rows = territorySearchRows({ source, entries }, []);
  assert.deepEqual(matchRevierTerritories(rows, 'Nr. 014').map(row => row.entry.name), ['014', 'H-02']);
  assert.equal(matchRevierTerritories(rows, 'H02')[0].entry.name, 'H-02');
});

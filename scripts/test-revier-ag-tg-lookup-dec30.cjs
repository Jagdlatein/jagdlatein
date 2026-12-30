// Pure catalogue search. Both Aargau editions are local. The Thurgau
// examples and every saved copy in this file are synthetic.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { territorySearchRows, matchRevierTerritories } = load('lib/revier-territory-search.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const { AG_ORIGINAL_CATALOGUE } = load('lib/revier-aargau-catalogue.js');
const { AARGAU_2027, regionalSource, regionalIndex } = load('lib/revier-regional-sources.js');

const previous = {
  source: getRevierBoundarySource('CH', 'AG'),
  entries: AG_ORIGINAL_CATALOGUE.map(({ number, name, kind }) => ({ id: String(number), name, kind, status: 'ready' })),
};
const next = {
  source: regionalSource(AARGAU_2027),
  entries: regionalIndex(AARGAU_2027).pages.flatMap((_, i) => {
    const file = path.join(root, 'data/geodata/regional-v1', AARGAU_2027, i + '.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')).map(({ id, name, kind, geometry }) =>
      ({ id, name, kind, status: geometry ? 'ready' : 'unsupported' }));
  }),
};
const syntheticTG = {
  source: getRevierBoundarySource('CH', 'TG'),
  entries: [
    ['003', 'Modell 17'], ['3', 'Dorf'], ['17', 'Modell 3'], ['423', 'Dorf'],
    ['04', 'Hügel II'], ['42', 'Revier 42'], ['33', 'Hügel 2'], ['120456', 'Probefläche Nord'],
    ['301', 'Testwald Ost'], ['900', 'Testwald West'],
  ].map(([id, name]) => ({ id, name, kind: 'territory', status: 'ready' })),
};

const copy = ({ source }, featureId, name) => ({
  id: 'copy-' + source.id + '-' + featureId, country: source.country, region: source.region, name,
  boundarySource: { sourceId: source.id, featureId },
});
function lookup(data, copies = []) {
  const rows = territorySearchRows(data, copies);
  const originals = new Map(data.entries.map(entry => [entry.id, entry]));
  return (query, expected) => {
    const matches = matchRevierTerritories(rows, query);
    const context = data.source.id + ' / ' + query;
    assert.deepEqual(matches.map(row => row.entry.id), expected, context);
    for (const row of matches) {
      assert.strictEqual(row.entry, originals.get(row.entry.id), context);
      assert.equal(row.entry.kind, 'territory', context);
    }
    return matches;
  };
}

for (const [data, count] of [[previous, 178], [next, 174]]) {
  const edition = data.source.id;
  test(edition + ' resolves each published name and number, and verifies both fields on the same object', () => {
    const originals = data.entries.filter(entry => entry.kind === 'territory');
    const expect = lookup(data);
    assert.equal(originals.length, count);
    assert.equal(new Set(originals.map(e => e.id)).size, count);
    assert.equal(new Set(originals.map(e => e.name)).size, count);
    expect('', originals.map(e => e.id));
    for (const { id, name } of originals) {
      for (const query of [id, 'Nr. ' + id, 'Nr.' + id, name, name + ' · Nr. ' + id, 'Nr. ' + id + ' ' + name]) {
        expect(query, [id]);
      }
      const other = id === '1' ? '2' : '1';
      expect(name + ' · Nr. ' + other, []);
      expect('Nr. ' + other + ' ' + name, []);
    }
  });

  test(edition + ' gives complete names precedence, keeps partial groups and excludes contradictory pairs', () => {
    const expect = lookup(data, [
      copy(data, '2', 'Wil'), copy(data, '3', 'Biberstein'), copy(data, '5', '1'), copy(data, '6', 'Nr. 1'),
    ]);
    for (const query of ['Wil', 'WIL', 'Nr. 101 Wil', 'Wil · Nr. 101']) expect(query, ['101']);
    for (const query of ['Biberstein', 'Nr. 1', '1', '1 Biberstein', 'Biberstein 1']) expect(query, ['1']);
    expect('Baden', ['17', '18']);
    expect('Baden-Sued', ['18']);
    expect('Densbueren', ['3']);
    for (const query of ['1 Wil', 'Nr. 1 Wil', 'Wil · Nr. 1', 'Biberstein · Nr. 101', 'Nr. 1 Buchs']) expect(query, []);
  });

  test(edition + ' never substitutes an alias for a protected, absent or malformed number', () => {
    const protectedAreas = data.entries.filter(e => e.kind === 'special-area');
    assert.deepEqual(protectedAreas.map(e => e.id).sort(), ['301', '900']);
    const expect = lookup(data, [
      copy(data, '1', '301'), copy(data, '2', '900'), copy(data, '3', 'Flachsee'),
      copy(data, '5', 'Klingnauer Stausee'), copy(data, '6', 'Nr. 4'), copy(data, '7', '01'),
    ]);
    for (const { id, name } of protectedAreas) {
      for (const query of [id, 'Nr. ' + id, name, name + ' · Nr. ' + id]) expect(query, []);
    }
    for (const query of ['Flachsee', 'Klingnauer Stausee', '4', 'Nr. 4', '0', '01', 'Nr. 01',
      '1 01', '1.0', 'Nr. 1 0', '1/01', '1 101', 'Nr. 1 Nr. 101', 'Biberstein · Nr. 01',
      '+1', '-1', '−1', 'Nr. -1', 'Nr. +1', 'Nr. −1', 'Biberstein · Nr. -1']) expect(query, []);
  });
}

test('Aargau editions keep copies separate even where IDs recur or disappear', () => {
  assert.equal(previous.source.id, 'ch-ag-jagdreviere-20190101');
  assert.equal(next.source.id, 'ch-ag-jagdreviere-20270101');
  const oldCopy = copy(previous, '69', 'Probefeld Alt'), newCopy = copy(next, '69', 'Probefeld Neu');
  const copies = [oldCopy, newCopy, copy(next, '2', '71'), copy(next, '3', 'Nr. 82')];
  const before = lookup(previous, copies), after = lookup(next, copies);
  for (const [expect, active, other, official, absent] of [
    [before, oldCopy, newCopy, 'Hottwil', 'Wessenberg'], [after, newCopy, oldCopy, 'Wessenberg', 'Hottwil'],
  ]) {
    const [match] = expect('69', ['69']);
    assert.equal(match.entry.name, official);
    assert.deepEqual(match.copies, [active]);
    expect(active.name, ['69']);
    expect(other.name, []);
    expect(official + ' · Nr. 69', ['69']);
    expect(absent + ' · Nr. 69', []);
  }
  for (const [id, name] of [['71', 'Mandach'], ['82', 'Villigen']]) {
    for (const query of [id, 'Nr. ' + id, name + ' · Nr. ' + id]) {
      before(query, [id]);
      after(query, []);
    }
    after('Nr. 1' + id, ['1' + id]);
  }
});

test('Aargau reserves protected and cross-edition names even with attached numbers', () => {
  for (const data of [previous, next]) {
    for (const name of ['Flachsee900','Klingnauer Stausee301','Mandach71','Villigen82',
      'Wessenberg69','Wesseberg','Wesseberg 69','Wesseberg69','Hottwil69']) {
      lookup(data, [copy(data,'2',name)])(name, []);
    }
  }
});

test('Synthetic Thurgau keeps zero-padded string IDs distinct and full digit-bearing names intact', () => {
  const expect = lookup(syntheticTG, [
    copy(syntheticTG, '423', '003'), copy(syntheticTG, '42', 'Modell 17'),
    copy(syntheticTG, '33', 'Nr. 3'), copy(syntheticTG, '900', 'Modell 3'),
  ]);
  for (const { id, name } of syntheticTG.entries) {
    for (const query of [id, 'Nr. ' + id, name + ' · Nr. ' + id, 'Nr. ' + id + ' ' + name]) expect(query, [id]);
  }
  for (const [query, id] of [['Modell 17', '003'], ['Modell 3', '17'], ['Hügel 2', '33'],
    ['Huegel 2', '33'], ['Hügel II', '04'], ['Revier 42', '42']]) expect(query, [id]);
  const twins = expect('Dorf', ['3', '423']);
  assert.ok(twins.every(row => row.duplicate));
  for (const query of ['Modell 17 · Nr. 17', 'Nr. 17 Modell 17', 'Modell 3 · Nr. 003',
    'Nr. 3 Modell 3', 'Hügel 2 · Nr. 04', 'Dorf · Nr. 003']) expect(query, []);
});

test('Synthetic Thurgau never repairs missing digits, signed IDs or malformed typed numbers', () => {
  const expect = lookup(syntheticTG, [copy(syntheticTG, '17', '03'), copy(syntheticTG, '42', 'Nr. -3')]);
  for (const query of ['1', '03', 'Nr. 03', '0003', '4', 'Nr. 4', 'Nr. 12045', '1204567', '00 3',
    '42 3', 'Nr. 42 3', '3.0', '4/23', '+003', '-3', '−3', 'Nr. +3', 'Nr. -3', 'Nr. −3',
    'Dorf · Nr. -3', 'Modell 17 · Nr. 03', 'Nr. 3 Nr. 423']) expect(query, []);
});

test('A free alias with digits is searchable only on a unique copy from the active profile and edition', () => {
  for (const [data, id] of [[previous, '2'], [next, '2'], [syntheticTG, '17']]) {
    const item = copy(data, id, 'Probefeld 77');
    const [match] = lookup(data, [item])(item.name, [id]);
    assert.strictEqual(match.copies[0], item);
    for (const copies of [
      [], [{ ...item, country: 'AT' }], [{ ...item, region: 'SG' }],
      [{ ...item, boundarySource: { ...item.boundarySource, sourceId: 'other' } }],
      [item, { ...item, id: 'second-copy' }],
    ]) lookup(data, copies)(item.name, []);
  }
});

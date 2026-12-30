// Local, immutable Kärnten catalogue. Saved copy labels below are synthetic.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { KAERNTEN_CATALOGUE: entries, KAERNTEN_SOURCE: source,
  KAERNTEN_FETCHED_AT: fetchedAt } = load('lib/revier-kaernten-catalogue.js');
const { territorySearchRows, matchRevierTerritories, kaerntenMapChoices } = load('lib/revier-territory-search.js');
const dataset = { source, entries };
const original = entries.filter(e => e.kind === 'territory');
const references = entries.filter(e => e.kind === 'reference-area');
const byId = new Map(entries.map(e => [e.id, e]));
const rows = territorySearchRows(dataset, []);
const copy = (featureId, name) => ({
  id: 'copy-' + featureId, name, country: 'AT', region: 'K',
  boundarySource: { sourceId: source.id, featureId, fetchedAt, datasetDate: source.datasetDate, changed: false },
});
const saved = (...copies) => territorySearchRows(dataset, copies);
const ready = matches => matches.filter(row => row.entry.status === 'ready').map(row => row.entry.id);
function expectIds(query, expected, list = rows) {
  const matches = matchRevierTerritories(list, query);
  assert.deepEqual(matches.map(row => row.entry.id), expected, query);
  for (const row of matches) assert.strictEqual(row.entry, byId.get(row.entry.id), query);
  return matches;
}

test('Kärnten maps every six-digit REVIER_ID to all and only its original objects', () => {
  assert.equal(source.id, 'at-k-jagdgebiete-20260217');
  assert.equal(rows.length, 1732);
  assert.equal(ready(rows).length, 1717);
  assert.equal(references.length, 83);
  const groups = new Map();
  for (const [i, entry] of original.entries()) {
    assert.strictEqual(rows[i].entry, entry);
    assert.match(entry.districtNumber, /^[1-9]\d{5}$/);
    if (!groups.has(entry.districtNumber)) groups.set(entry.districtNumber, []);
    groups.get(entry.districtNumber).push(entry.id);
  }
  assert.equal(groups.size, 1727);
  for (const [number, ids] of groups) expectIds(number, ids);
  assert.deepEqual([...groups].filter(([, ids]) => ids.length > 1), [
    ['205158', ['344', '345', '346']], ['206137', ['700', '701']],
    ['206779', ['1155', '1156']], ['209140', ['1602', '1603']],
  ]);
  expectIds('901783', ['1732']);
});

test('Shared numbers keep every part and never join fragments from different fields or aliases', () => {
  const list = saved(copy('1', '205158'), copy('2', 'Reviernummer 205158'), copy('3', '206 137'));
  for (const number of ['205158', '205 158']) {
    for (const prefix of ['', 'Nr. ', 'Reviernummer ', 'Bezirk Nr. ']) {
      const hits = expectIds(prefix + number, ['344', '345', '346'], list);
      assert.ok(hits.every(row => row.duplicate));
      assert.deepEqual(ready(hits), ['344', '345', '346']);
    }
  }
  // Object 1137 has REVIER_ID 206757. It contains '137' only in its technical ID.
  for (const query of ['206137', '206 137', 'Nr. 206 137', 'Reviernummer 206137', 'Bezirk Nr. 206137']) {
    assert.deepEqual(ready(expectIds(query, ['700', '701'], list)), ['700', '701']);
  }
  expectIds('Objekt 1137', ['1137'], list);
  expectIds('206757', ['1137'], list);
});

test('Object IDs and REVIER_ID are distinct even when a saved label imitates an identifier', () => {
  const list = saved(copy('1', 'Kennung 344'), copy('2', 'Objekt 345'), copy('3', 'Bezirk Nr. 203001'));
  for (const query of ['203001', 'Nr. 203001', 'Reviernummer 203001', 'Bezirk Nr. 203001', 'Kennung 1', 'Objekt 1']) {
    expectIds(query, ['1'], list);
  }
  for (const id of ['344', '345', '346', '700', '701', '1732']) {
    for (const prefix of ['Kennung ', 'Objekt ']) expectIds(prefix + id, [id], list);
  }
  for (const query of ['Objekt 203001', 'Kennung 205158', 'Nr. 1', 'Reviernummer 344', 'Bezirk Nr. 1']) {
    expectIds(query, [], list);
  }
});

test('Malformed numbers, leading zeros and signs do not become valid references after word folding', () => {
  const aliases = ['0205158', 'Nr. -205158', 'Objekt 0344', 'Nr_205158', 'Objekt_344',
    'Kennung_344', 'Reviernummer_205158', 'Revier_Id_205158'];
  const list = saved(...aliases.map((name, i) => copy(String(i + 1), name)));
  for (const query of [
    ...aliases, 'Nr. - 205482', 'Nr. + 205482', 'Nr. − 208140', 'Revier - 203075', 'Nr: 205482',
    '0', '1', '344', '01', '0205158', '000344', '20515', '2051580', '205 15', '20 5158', '205 158 0',
    '+205158', '-205158', '−205158', 'Nr. -205158', 'Reviernummer +205158', 'Bezirk Nr. 0205158',
    'Objekt 0', 'Objekt 0344', 'Kennung 001', 'Kennung -344', 'Objekt +344', 'Objekt 344.0',
    'Reviernummer 1', 'Nr. 20515', 'Objekt 344 345', '205158 206137', '999999',
  ]) expectIds(query, [], list);
});

test('Category searches include unavailable originals, while shortcuts use only ready original objects', () => {
  const list = saved(copy('1', 'Gemeindejagd'), copy('2', 'Eigenjagd'), copy('3', 'Sonderjagd'));
  const types = [['Eigenjagd', 1245, 1236], ['Gemeindejagd', 445, 439], ['Sonderjagd', 42, 42]];
  const choices = kaerntenMapChoices(list, '');
  assert.deepEqual(choices.map(option => option.town), types.map(([type]) => type));
  for (const [i, [type, count, mapped]] of types.entries()) {
    const all = original.filter(entry => entry.category === type);
    const available = all.filter(entry => entry.status === 'ready');
    assert.equal(all.length, count);
    assert.equal(available.length, mapped);
    for (const query of [type, type.toUpperCase(), type + '.', type + ' ·', type + '?', type + ':']) {
      const matches = expectIds(query, all.map(entry => entry.id), list);
      assert.deepEqual(ready(matches), available.map(entry => entry.id));
    }
    const selected = choices[i].entries;
    assert.equal(selected.length, mapped);
    for (const [n, entry] of selected.entries()) assert.strictEqual(entry, available[n]);
  }
  for (const query of ['Eigenjagd', 'Pisweg', '206 137', 'Objekt 344']) {
    assert.deepEqual(kaerntenMapChoices(list, query), []);
  }
});

test('Unavailable object 97 cannot produce a map result via a synthetic copy of object 1', () => {
  const list = saved(copy('1', '203160'), copy('2', 'Nr. 203160'), copy('3', 'Kennung 97'));
  for (const query of ['203160', 'Nr. 203160', 'Reviernummer 203160', 'Bezirk Nr. 203160', 'Kennung 97', 'Objekt 97']) {
    const hits = expectIds(query, ['97'], list);
    assert.equal(hits[0].entry.status, 'unsupported');
    assert.deepEqual(ready(hits), []);
  }
  const missing = original.filter(entry => entry.status === 'unsupported');
  assert.equal(missing.length, 15);
  for (const entry of missing) assert.deepEqual(ready(expectIds(entry.districtNumber, [entry.id], list)), []);
});

test('Published names with digits and name-plus-number searches keep their original meaning', () => {
  const list = saved(copy('1', 'Pisweg 2'), copy('2', 'Pisweg 1'));
  for (const [name, id, number] of [['Pisweg 1', '458', '205335'], ['Pisweg 2', '463', '205340']]) {
    assert.equal(byId.get(id).originalName, name);
    assert.equal(byId.get(id).districtNumber, number);
    expectIds(name, [id], list);
    expectIds(number, [id], list);
  }
  for (const query of ['AG Nb Raut', 'Raut 203001', '203001 Raut']) expectIds(query, ['1']);
  expectIds('Raut 205158', []);
});

test('Free aliases belong only to a unique copy of the same source object in Kärnten', () => {
  const item = copy('345', 'Übungswald Fuchsrot');
  const list = saved(item);
  const [hit] = expectIds('Übungswald Fuchsrot', ['345'], list);
  assert.strictEqual(hit.copies[0], item);
  expectIds('Uebungswald', ['345'], list);
  expectIds('Übungswald Fuchsrot 205158', ['345'], list);
  expectIds('203001 Übungswald Fuchsrot', [], list);
  expectIds('205158', ['344', '345', '346'], list);
  for (const copies of [[], [{ ...item, region: 'V' }], [{ ...item, country: 'DE' }],
    [{ ...item, boundarySource: { ...item.boundarySource, sourceId: 'other' } }],
    [item, { ...item, id: 'second-copy' }]]) {
    expectIds('Übungswald Fuchsrot', [], saved(...copies));
  }
});

test('The 83 Gehege remain outside every territory search and shortcut, even under borrowed labels', () => {
  const list = saved(copy('1', 'Gehege'), copy('2', '991815'), copy('3', 'Objekt 1815'), copy('4', 'Gehege991815'), copy('5', 'Gehege_1'));
  assert.ok(references.every(e => e.category === 'Gehege'));
  for (const query of ['Gehege', 'Gehege_1', 'Gehege991815', '991815', 'Nr. 991815', 'Objekt 1815', 'Kennung 1815']) expectIds(query, [], list);
  for (const entry of references) {
    expectIds(entry.districtNumber, [], list);
    expectIds('Objekt ' + entry.id, [], list);
  }
  assert.ok(kaerntenMapChoices(list, '').every(option => option.entries.every(entry => entry.kind === 'territory')));
});

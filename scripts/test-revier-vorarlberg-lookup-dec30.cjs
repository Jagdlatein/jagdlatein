// Pure lookup: invented Vorarlberg objects and copies, no provider data or coordinates.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { territorySearchRows, matchRevierTerritories, vorarlbergMapChoices } = load('lib/revier-territory-search.js');
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const source = getRevierBoundarySource('AT', 'V');

// Object numbers deliberately overlap digits in other names. Preserve the
// input order of all parts of a shared name, even across a status change.
const entries = Object.freeze([
  ['80', 'EJ Doppelwald'], ['82', 'EJ Doppelwald'],
  ['1', 'EJ Hang 1 (Nord)', 'unsupported'], ['101', 'EJ Hang 10 (Nord)'],
  ['16', 'EJ Hang 2a (Ost-West)'], ['17', 'EJ Hang 2b (Ost-West)'],
  ['18', 'EJ Hang 2ab (Ost-West)'], ['12', 'EJ Probefeld 4.3'],
  ['43', 'EJ Testhang'], ['19', 'EJ Testhang I'], ['20', 'EJ Testhang II'],
  ['123', 'EJ Übungswald / Süd'], ['7', 'GJ Probefeld 4.3'],
  ['8', 'GJ Probefeld 4.30'], ['50', 'GJ Probefeld 5.3'],
  ['9', 'GJ Probefeld 14.3'], ['53', 'GJ St. Muster - West'],
  ['22', 'GJ Testhang', 'unsupported'], ['21', 'GJ Testhang'],
  ['290', 'GJ Übungswald-Nord'], ['291', 'GJ Übungswald-Ost'],
].map(([id, name, status = 'ready']) => Object.freeze({ id, name, kind: 'territory', status })));
const dataset = { source, entries };
const byId = new Map(entries.map(e => [e.id, e]));
const copy = (featureId, name) => ({
  id: 'copy-' + featureId, country: 'AT', region: 'V', name,
  boundarySource: { sourceId: source.id, featureId },
});
const ready = matches => matches.filter(r => r.entry.status === 'ready').map(r => r.entry.id);
function lookup(...copies) {
  const rows = territorySearchRows(dataset, copies);
  return (query, expected) => {
    const results = matchRevierTerritories(rows, query);
    assert.deepEqual(results.map(r => r.entry.id), expected, query);
    for (const row of results) assert.strictEqual(row.entry, byId.get(row.entry.id), query);
    return results;
  };
}

test('Vorarlberg keeps each whole original label and ID, including both directions of qualified lookups', () => {
  assert.equal(source.id, 'at-v-jagdreviere-20260420');
  const expect = lookup();
  expect('', entries.map(e => e.id));
  for (const { id, name } of entries) {
    const same = entries.filter(e => e.name === name).map(e => e.id);
    expect(name, same);
    expect('  ' + name.toUpperCase().replaceAll(' ', '  ') + '  ', same);
    expect(id, [id]);
    for (const field of ['Objekt ', 'Kennung ']) {
      expect(field + id, [id]);
      expect(name + ' · ' + field + id, [id]);
      expect(field + id + ' ' + name, [id]);
      const other = id === '43' ? '123' : '43';
      expect(name + ' · ' + field + other, []);
      expect(field + other + ' ' + name, []);
    }
  }
});

test('A shared label keeps its distinct objects in the list, but only ready objects are drawable', () => {
  const expect = lookup(copy('43', 'GJ Testhang'), copy('123', 'EJ Doppelwald'));
  const both = expect('EJ Doppelwald', ['80', '82']);
  const split = expect('GJ Testhang', ['22', '21']);
  assert.ok([...both, ...split].every(r => r.duplicate));
  assert.deepEqual(ready(both), ['80', '82']);
  assert.deepEqual(ready(split), ['21']);
  assert.deepEqual(ready(expect('GJ Testhang · Objekt 22', ['22'])), []);
  assert.deepEqual(ready(expect('Kennung 21 GJ Testhang', ['21'])), ['21']);
  expect('EJ Testhang', ['43']);
  expect('Testhang', ['43', '22', '21']);
  expect('EJ Testhang · Kennung 21', []);
  expect('GJ Testhang · Objekt 43', []);
});

test('Literal decimal designations remain separate from object numbers and repeated digit fragments', () => {
  const expect = lookup(copy('43', '4.3'), copy('53', '5.3'), copy('21', 'GJ Probefeld 4.3'));
  for (const q of ['4.3', 'Probefeld 4.3']) expect(q, ['12', '7']);
  expect('EJ 4.3', ['12']);
  expect('GJ 4.3', ['7']);
  expect('GJ Probefeld 4.3', ['7']);
  expect('GJ Probefeld 4.3 · Objekt 12', []);
  expect('Kennung 43 GJ Probefeld 4.3', []);
  expect('4.30', ['8']);
  expect('5.3', ['50']);
  expect('GJ Probefeld 5.3', ['50']);
  expect('14.3', ['9']);
  expect('EJ 5.3', []);
  for (const id of ['43', '53']) {
    expect(id, [id]);
    expect('Objekt ' + id, [id]);
  }
  for (const q of ['3.4', '4.4', '04.3', '4.03', '4.300', '4,3', '4/3', '4 3', '4-3', '4..3',
    '4.3.0', '-4.3', 'Kennung 4.3', 'Objekt 5.3']) expect(q, []);
});

test('Whole names keep Roman numerals, alphanumeric tokens, separators and German spellings', () => {
  const expect = lookup(copy('290', '2a'), copy('291', 'EJ Testhang I'));
  expect('Testhang I', ['19']);
  expect('ej testhang ii', ['20']);
  expect('Hang 1 (Nord)', ['1']);
  expect('Hang 10 (Nord)', ['101']);
  expect('2a', ['16']);
  expect('EJ 2b', ['17']);
  expect('GJ 2a', []);
  expect('EJ Hang 2a Ost West', ['16']);
  expect('Uebungswald Sued', ['123']);
  expect('GJ St Muster West', ['53']);
  expect('Übungswald-Nord', ['290']);
  expect('2', []);
});

test('Only an exact technical object number is valid, including when a copy impersonates the query', () => {
  const expect = lookup(copy('21', '1'), copy('290', '29'), copy('53', 'Objekt 123'),
    copy('9', 'Kennung 123'), copy('20', '01'), copy('12', 'Objekt 1'));
  for (const q of ['1', 'Objekt 1', 'Kennung 1']) assert.deepEqual(ready(expect(q, ['1'])), []);
  for (const q of ['123', 'Objekt 123', 'Kennung 123']) expect(q, ['123']);
  for (const q of ['29', 'Kennung 29', 'Objekt 29', '0', '01', '0001', '0123', 'Objekt 01',
    'Kennung 0001', '-1', '+1', '−1', 'Objekt +1', 'Kennung -1', 'Objekt −1', '1 2', '1.0',
    'Objekt 1 2', 'Kennung 1/2', 'Kennung 1 Objekt 2', 'Objekt 1 Objekt 2', 'Objekt 1234567']) {
    expect(q, []);
  }
});

test('EJ and GJ come from the official prefix, with no extra matches from private labels', () => {
  const copies = [copy('21', 'EJ'), copy('43', 'GJ')];
  const expect = lookup(...copies);
  const rows = territorySearchRows(dataset, copies);
  const choices = vorarlbergMapChoices(rows, '');
  assert.deepEqual(choices.map(option => option.town), ['EJ', 'GJ']);
  for (const { town, entries: selected } of choices) {
    const all = entries.filter(e => e.name.startsWith(town + ' '));
    const available = all.filter(e => e.status === 'ready');
    for (const query of [town, ' ' + town.toLowerCase() + ' ']) {
      const matches = expect(query, all.map(e => e.id));
      assert.deepEqual(ready(matches), available.map(e => e.id));
    }
    assert.equal(selected.length, available.length);
    for (const [i, entry] of selected.entries()) assert.strictEqual(entry, available[i]);
  }
  for (const query of ['EJ', 'GJ', '4.3', 'Testhang', 'Objekt 123', 'Unbekannt']) {
    assert.deepEqual(vorarlbergMapChoices(rows, query), []);
  }
});

test('Empty or unavailable groups never produce map shortcuts', () => {
  const options = ids => vorarlbergMapChoices(territorySearchRows({
    source, entries: ids.map(id => byId.get(id)),
  }, []), '');
  assert.deepEqual(options([]), []);
  assert.deepEqual(options(['1', '22']), []);
  assert.deepEqual(options(['1', '22', '21']), [{ town: 'GJ', entries: [byId.get('21')] }]);
  assert.deepEqual(options(['1', '22', '43']), [{ town: 'EJ', entries: [byId.get('43')] }]);
  assert.deepEqual(options(['21', '43']).map(c => c.town), ['EJ', 'GJ']);
});

test('Separators keep the category scoped. A Roman numeral is a whole token', () => {
  const expect = lookup(copy('21','EJ.'), copy('291','EJ Doppelwald'), copy('123','Nr_311'));
  const ej = entries.filter(e => e.name.startsWith('EJ ')).map(e => e.id);
  for (const query of ['EJ.', 'EJ:', 'ej /']) expect(query, ej);
  for (const query of ['EJ-Doppelwald','EJ. Doppelwald','ej/doppelwald']) expect(query, ['80','82']);
  expect('Nr_311', []);
  for (const name of ['Nummer_311','Reviernummer_311','reviere.0311','reviere.311']) {
    lookup(copy('21',name))(name, []);
  }
  lookup(copy('21','reviere.43'))('reviere.43', ['43']);
  lookup(copy('21','GJ. 4.3'))('GJ. 4.3', ['7']);
  expect('EJ I', ['19']);
  expect('GJ I', []);
  expect('GJ Testhang I', []);
  expect('EJ Hang I', ['19']);
  expect('EJ Hang III', []);
});

test('An unreserved alias containing digits resolves only to a unique copy in the same profile', () => {
  const item = copy('21', 'Probefeld 77');
  const [hit] = lookup(item)(item.name, ['21']);
  assert.strictEqual(hit.copies[0], item);
  for (const copies of [
    [], [{ ...item, country: 'DE' }], [{ ...item, region: 'K' }],
    [{ ...item, boundarySource: { ...item.boundarySource, sourceId: 'other' } }],
    [item, { ...item, id: 'second-copy' }],
  ]) lookup(...copies)(item.name, []);
});

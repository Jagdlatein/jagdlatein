// Synthetic points, no real account, external map, storage or clock dependency.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/project-module.cjs').createLoader();
const { journalDay, journalRows, nearbySightings } = load('lib/revier-journal.js');
const day = iso => journalDay(Date.parse(iso));
const point = Object.freeze([8.501, 47.001]);
const make = (id, observedAt, offset = 0) => Object.freeze({
  id, observedAt, position: Object.freeze([point[0], point[1] + offset]), species: 'Gämse', note: 'Am Südhang'
});
const now = '2026-03-29T22:15:00Z';
const current = make('current', now);
const first = make('first', '2026-03-23T23:00:00Z', 0.001);
const old = make('old', '2026-03-23T22:59:59Z', 0.004);
const next = make('next', '2026-03-30T22:00:00Z', 0.008);
const area = Object.freeze({
  facilities: Object.freeze([
    Object.freeze({ id: 'current', type: 'wildkamera', name: 'Auen', note: 'Weisses Dach' }),
    Object.freeze({ id: 'other', type: 'hochsitz', name: 'Hütte', note: 'Südhang' })
  ]),
  observations: Object.freeze([old, first, next, current])
});
const records = filter => journalRows(area, filter, day(now)).map(row => row.record);

test('Days follow the local calendar at both DST transitions, even for two different instants at 02:30', () => {
  assert.equal(day('2026-03-29T22:00:00Z') - day('2026-03-28T23:00:00Z'), 1);
  assert.equal(day('2026-10-25T23:00:00Z') - day('2026-10-24T22:00:00Z'), 1);
  assert.equal(day('2026-10-25T00:30:00Z'), day('2026-10-25T01:30:00Z'));
  assert.equal(day('2026-10-25T22:59:59.999Z') + 1, day('2026-10-25T23:00:00Z'));
  assert.equal(journalDay(NaN), null);
});

test('Today and seven days include the first local midnight but exclude tomorrow and the previous second', () => {
  assert.deepEqual(records({ kind: 'observation', days: 1 }), [current]);
  assert.deepEqual(records({ kind: 'observation', days: 7 }), [current, first]);
  assert.deepEqual(records({ kind: 'observation', days: 30 }), [current, first, old]);
  assert.deepEqual(records({ kind: 'observation' }), [next, current, first, old]);
});

test('Search uses all terms, supports umlauts, type names, notes and plain text with no regex interpretation', () => {
  assert.deepEqual(records({ query: ' Kamera weißes  AUE ' }), [area.facilities[0]]);
  assert.deepEqual(records({ query: 'SUEDHANG Hütte', type: 'hochsitz' }), [area.facilities[1]]);
  assert.deepEqual(records({ query: 'Huette', kind: 'facility', type: 'wildkamera' }), []);
  assert.deepEqual(records({ query: 'Gaemse SÜD', kind: 'observation', days: 7 }), [current, first]);
  assert.deepEqual(records({ query: '.*' }), []);
  assert.deepEqual(records({ query: '8.501' }), []);
  const rows = journalRows(area);
  assert.deepEqual(rows.map(row => row.kind), ['facility', 'facility', ...Array(4).fill('observation')]);
  assert.equal(rows[0].record, area.facilities[0]);
  assert.equal(rows[3].record, current);
  assert.equal(area.observations[0], old);
});

test('Radius is in metres and uses recorded locations only, sorted by time rather than proximity', () => {
  const hits = radius => nearbySightings(point, area.observations, radius).map(row => row.record);
  assert.deepEqual(hits(100), [current]);
  assert.deepEqual(hits(250), [current, first]);
  assert.deepEqual(hits(500), [current, first, old]);
  assert.deepEqual(hits(1000), [next, current, first, old]);
  assert.deepEqual(hits(2000), []);
  assert.deepEqual(nearbySightings(null, area.observations, 100), []);
  assert.deepEqual(nearbySightings(point, [{ ...current, position: [999, 5] }, make('bad','invalid')], 100), []);
  assert.equal(nearbySightings(point, [current], 100)[0].distance, 0);
  const metres = nearbySightings(point, [first], 250)[0].distance;
  assert.ok(metres > 111 && metres < 112);
});

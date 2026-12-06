const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), { exportRevierObservationsCsv: csv } = load('lib/revier-observation-csv.js');
const observation = (change = {}) => ({ id: 'one', species: 'Gamswild', count: 2, observedAt: '2026-12-06T16:01:02.345Z', position: [9.125678, 46.987654], note: 'Eigene Sichtung', ...change });
const territory = (change = {}) => ({ id: 'wald', name: 'Waldrevier', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [observation()], ...change });
// Independent character-level CSV reader: recognises quoted fields, escaped
// quotes and CR/LF inside values, rather than splitting exported text on commas.
function parse(raw) {
  assert.equal(raw.charCodeAt(0), 0xfeff);
  const rows = []; let row = [], value = '', quoted = false, closed = false;
  for (let i = 1; i < raw.length; i++) {
    const char = raw[i];
    if (quoted) {
      if (char === '"') { if (raw[i + 1] === '"') { value += '"'; i++; } else { quoted = false; closed = true; } }
      else value += char;
    } else if (char === '"') { assert.equal(value, ''); assert.equal(closed, false); quoted = true; }
    else if (char === ',') { row.push(value); value = ''; closed = false; }
    else if (char === '\r' && raw[i + 1] === '\n') { row.push(value); rows.push(row); row = []; value = ''; closed = false; i++; }
    else { assert.fail('Unquoted content or invalid record delimiter'); }
  }
  assert.equal(quoted, false); assert.equal(row.length, 0); assert.equal(value, ''); return rows;
}

test('Selected territory exports its sightings in existing order with exact UTC time and coordinate axes', () => {
  const area = territory({ observations: [observation(), observation({ id: 'two', species: 'Rehwild', count: 1, observedAt: '2026-12-05T09:04:03Z', position: [-7.25, -40.5] })] });
  const before = JSON.stringify(area), rows = parse(csv(area));
  assert.deepEqual(rows[0], ['Revier', 'Land', 'Region', 'Wildart', 'Anzahl', 'Zeitpunkt (UTC)', 'Breitengrad', 'Längengrad', 'Notiz']);
  assert.deepEqual(rows[1], ['Waldrevier', 'CH', 'ZH', 'Gamswild', '2', '2026-12-06T16:01:02.345Z', '46.987654', '9.125678', 'Eigene Sichtung']);
  assert.deepEqual(rows[2], ['Waldrevier', 'CH', 'ZH', 'Rehwild', '1', '2026-12-05T09:04:03.000Z', '-40.5', '-7.25', 'Eigene Sichtung']);
  assert.equal(JSON.stringify(area), before);
});

test('Every supported country keeps its exact selected region without substituting another territory', () => {
  const { examCountries } = load('lib/exam-profile.js');
  for (const country of examCountries) {
    const region = country.regions[0].code, rows = parse(csv(territory({ country: country.code, region })));
    assert.equal(rows[1][1], country.code); assert.equal(rows[1][2], region);
  }
  assert.equal(parse(csv(territory({ observations: [] }))).length, 1);
});

test('Comma, quotes, all newline forms and Unicode stay in their own CSV cells', () => {
  const name = 'Süd, "Grat" 🦌', note = 'Erste, "Zeile"\rZweite\nDritte\r\nVierte 🌲';
  const rows = parse(csv(territory({ name, observations: [observation({ species: 'Art, "Test"', note })] })));
  assert.equal(rows.length, 2); assert.ok(rows.every(row => row.length === 9));
  assert.equal(rows[1][0], name); assert.equal(rows[1][3], 'Art, "Test"'); assert.equal(rows[1][8], note);
});

test('Formula-leading user text has a stable visible text prefix while numeric fields remain useful numbers', () => {
  for (const text of ['=1+2', '+SUM(A1)', '-1+2', '@value', '＝1', '＋1', '－1', '＠value', '  =1', '\t=1', '\r=1', '\n=1', '\uFEFF=1', '=1";=2,=3', "'=1+2", "''  =1", '"=1', '\u200B=1', '\u2060=1']) {
    const rows = parse(csv(territory({ observations: [observation({ note: text, position: [-9, -46] })] })));
    assert.equal(rows[1][8], 'Text: ' + text); assert.equal(rows[1][6], '-46'); assert.equal(rows[1][7], '-9');
    assert.match(rows[1][8].trimStart(), /^Text: /);
  }
  for (const name of ['=PRIVATE', '+PRIVATE', '-PRIVATE', '@PRIVATE', '＝PRIVATE']) {
    const rows = parse(csv(territory({ name, observations: [observation({ species: name })] })));
    assert.equal(rows[1][0], 'Text: ' + name); assert.equal(rows[1][3], 'Text: ' + name);
  }
});

test('Invalid or oversized data fail closed; CSV excludes facilities, plans, account fields and boundary geometry', () => {
  for (const change of [{ count: 0 }, { count: 1.5 }, { count: 10001 }, { observedAt: '2026-02-30T01:00:00Z' }, { position: [181, 46] }, { position: [, 46] }, { position: [9, ,] }, { position: new Array(2) }, { note: 'A\u0000B' }]) assert.throws(() => csv(territory({ observations: [observation(change)] })));
  for (const area of [null, {}, territory({ region: 'MISSING' }), territory({ observations: [observation(), observation()] }), territory({ observations: Array.from({ length: 101 }, (_, i) => observation({ id: 'x' + i })) })]) assert.throws(() => csv(area));
  const raw = csv(territory({ facilities: [{ id: 'private', name: 'PRIVATE_FACILITY', type: 'hochsitz', position: [9, 46], note: 'PRIVATE_FACILITY_NOTE' }],
    boundary: { type: 'Polygon', coordinates: [[[9, 46], [9.1, 46], [9.1, 46.1], [9, 46]]] } }));
  assert.doesNotMatch(raw, /PRIVATE_FACILITY|coordinates|boundary|accountKey|email|push/);
  assert.equal(parse(raw).length, 2);
});

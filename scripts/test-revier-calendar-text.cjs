const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const core = createLoader()('lib/revier-planning.js');
const territoryId = 'calendar-text-test';
const stamp = new Date('2026-12-06T16:00:00Z');
const multilineFields = ['participants', 'tasks', 'documents', 'notes'];
const valid = () => ({ ...core.createRevierPlan(territoryId, '11111111-1111-4111-8111-111111111111'),
  title: 'Reviertag, Süd; Besprechung', meeting: 'Hütte, Süd; Eingang', startsAt: '2026-12-07T08:00', endsAt: '2026-12-07T09:00' });
const unfold = value => value.replace(/\r\n[ \t]/g, '');
// Some importers accept CR or LF as well as RFC 5545 CRLF delimiters. The
// exported TEXT must remain data under each of those delimiter choices.
const tolerantLines = value => unfold(value).split(/\r\n|\r|\n/);

for (const [name, newline] of [['LF', '\n'], ['CRLF', '\r\n'], ['CR', '\r']]) {
  test(`Calendar escapes ${name} in every multiline field without injecting properties or components`, () => {
    for (const field of multilineFields) {
      const payload = ['Aufgabe', 'ATTENDEE:mailto:synthetic@example.invalid', 'BEGIN:VEVENT', 'ORGANIZER:mailto:synthetic@example.invalid', 'END:VEVENT'].join(newline);
      const plan = { ...valid(), [field]: payload };
      const exported = core.exportRevierPlanCalendar(plan, territoryId, stamp);
      assert.doesNotMatch(exported.replace(/\r\n/g, ''), /[\r\n]/, `${field} has an unescaped line break`);
      const lines = tolerantLines(exported);
      assert.equal(lines.filter(line => line === 'BEGIN:VEVENT').length, 1, field);
      assert.equal(lines.filter(line => line === 'END:VEVENT').length, 1, field);
      assert.equal(lines.filter(line => /^(?:ATTENDEE|ORGANIZER):/.test(line)).length, 0, field);
      assert.ok(unfold(exported).includes('Aufgabe\\nATTENDEE:mailto:synthetic@example.invalid\\nBEGIN:VEVENT\\nORGANIZER:mailto:synthetic@example.invalid\\nEND:VEVENT'), field);
      // Export does not rewrite a user's JSON plan or its newline convention.
      assert.equal(plan[field], payload);
      assert.equal(core.parseRevierPlan(core.serializeRevierPlan(plan, territoryId), territoryId)[field], payload);
    }
  });
}

test('Calendar distinguishes literal escape sequences from mixed real newlines and preserves Unicode during folding', () => {
  const notes = 'Wörtlich \\n,;: und \\N\r\nNächste Zeile\rDritte Zeile\nVierte Zeile\r\r\nZwei Umbrüche ' + 'Ä🌲🦌'.repeat(80);
  const exported = core.exportRevierPlanCalendar({ ...valid(), notes }, territoryId, stamp);
  assert.ok(exported.endsWith('\r\n'));
  for (const line of exported.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75);
  const unfolded = unfold(exported);
  assert.ok(unfolded.includes('Wörtlich \\\\n\\,\\;: und \\\\N\\nNächste Zeile\\nDritte Zeile\\nVierte Zeile\\n\\nZwei Umbrüche ' + 'Ä🌲🦌'.repeat(80)));
  assert.doesNotMatch(exported, /\uFFFD/);
  assert.match(unfolded, /SUMMARY:Reviertag\\, Süd\\; Besprechung\r\n/);
  assert.match(unfolded, /LOCATION:Hütte\\, Süd\\; Eingang\r\n/);
});

test('Calendar text hardening retains UTC interval validation, event identity and the export-only property set', () => {
  const plan = valid(), exported = core.exportRevierPlanCalendar(plan, territoryId, stamp);
  const lines = tolerantLines(exported);
  assert.deepEqual(lines.filter(Boolean).map(line => line.slice(0, line.indexOf(':'))),
    ['BEGIN', 'VERSION', 'PRODID', 'CALSCALE', 'BEGIN', 'UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY', 'LOCATION', 'DESCRIPTION', 'END', 'END']);
  assert.ok(lines.includes('UID:11111111-1111-4111-8111-111111111111@jagdlatein.de'));
  assert.ok(lines.includes('DTSTART:20261207T070000Z'));
  assert.ok(lines.includes('DTEND:20261207T080000Z'));
  for (const change of [{ startsAt: '' }, { endsAt: '' }, { endsAt: plan.startsAt }, { endsAt: '2026-12-11T09:00' }, { startsAt: '2026-03-29T02:30' }, { startsAt: '2026-10-25T02:30' }, { title: 'Titel\rATTENDEE:synthetic' }, { meeting: 'Ort\nBEGIN:VEVENT' }, { notes: 'x\u0000y' }]) {
    assert.throws(() => core.exportRevierPlanCalendar({ ...plan, ...change }, territoryId, stamp));
  }
});

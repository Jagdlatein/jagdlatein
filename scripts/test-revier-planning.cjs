const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const core = createLoader()('lib/revier-planning.js');
const ID = '11111111-1111-4111-8111-111111111111';
const territory = { id: 'revier-1', name: 'Privates Revier', country: 'CH', region: 'ZH' };
const valid = () => ({ ...core.createRevierPlan(territory.id, ID), title: 'Reviertag', startsAt: '2026-11-28T08:00', endsAt: '2026-11-28T12:00', meeting: 'Hütte', participants: 'Anna: Organisation\nBen: Unterlagen', tasks: 'Unterlagen prüfen', documents: 'Teilnahmeliste', contact: 'Organisation: 000 000', notes: 'Gemeinsame Besprechung' });
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve; const promise = new Promise(a => { resolve = a; }); return { promise, resolve }; };

test('Planning files roundtrip exactly and carry no account identity or URL state', () => {
  const plan = valid();
  assert.deepEqual(core.parseRevierPlan(core.serializeRevierPlan(plan, territory.id), territory.id), plan);
  assert.deepEqual(core.parseRevierPlan('\ufeff' + JSON.stringify(plan), territory.id), plan);
  assert.ok(Object.isFrozen(core.normalizeRevierPlan(plan, territory.id)));
  assert.doesNotMatch(core.serializeRevierPlan(plan, territory.id), /accountKey|account_email|cookie|https:\/\/jagdlatein.de\//);
});

test('Import is bounded by actual UTF8 bytes and rejects extras, wrong territories and malformed text', () => {
  const plan = valid();
  for (const raw of [JSON.stringify({ ...plan, accountKey: ID }), JSON.stringify({ ...plan, territoryId: 'other' }), JSON.stringify({ ...plan, version: 2 }), JSON.stringify({ ...plan, title: 'x\r\nBEGIN:VEVENT' }), JSON.stringify({ ...plan, tasks: 'x\u0000' }), JSON.stringify({ ...plan, documents: Array(32).fill('line').join('\n') }), 'null', '[]', '{', '"' + 'é'.repeat(16385) + '"']) assert.throws(() => core.parseRevierPlan(raw, territory.id));
});

test('Civil times convert correctly in winter and summer regardless of the host time zone', () => {
  assert.equal(core.localRevierTimeToUtc('2026-11-28T08:00'), '2026-11-28T07:00:00.000Z');
  assert.equal(core.localRevierTimeToUtc('2026-07-01T08:00'), '2026-07-01T06:00:00.000Z');
  for (const value of ['2026-02-30T08:00', '2026-03-29T02:30', '2026-10-25T02:30', '2026-11-28T24:00', '2026-11-28', '2100-01-01T10:00']) assert.throws(() => core.localRevierTimeToUtc(value));
});

test('Calendar requires a valid ordered interval and preserves stable event identity', () => {
  const stamp = new Date('2026-11-28T06:00:00Z'), plan = valid();
  const ics = core.exportRevierPlanCalendar(plan, territory.id, stamp);
  assert.match(ics, /DTSTART:20261128T070000Z\r\n/); assert.match(ics, /DTEND:20261128T110000Z\r\n/);
  assert.match(ics, /UID:11111111-1111-4111-8111-111111111111@jagdlatein.de/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.doesNotMatch(ics, /ATTENDEE|ORGANIZER|ATTACH:|METHOD:REQUEST/);
  for (const endsAt of ['', '2026-11-28T07:00', '2026-12-02T12:00']) assert.throws(() => core.exportRevierPlanCalendar({ ...plan, endsAt }, territory.id, stamp));
});

test('ICS multiline notes cannot inject fields and UTF8 lines fold within75octets', () => {
  const plan = { ...valid(), title: 'Reviertag, Team; Süd', notes: 'BEGIN:VEVENT\nATTENDEE:intruder@example.invalid\n' + '🌲'.repeat(120) };
  const ics = core.exportRevierPlanCalendar(plan, territory.id, new Date('2026-11-28T06:00:00Z'));
  assert.match(ics, /SUMMARY:Reviertag\\, Team\\; Süd/);
  assert.equal((ics.match(/^BEGIN:VEVENT$/gm) || []).length, 1);
  assert.equal((ics.match(/^ATTENDEE:/gm) || []).length, 0);
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('🌲'.repeat(120)));
});

async function fixture(t) {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier' });
  const restore = new Map(), blobs = [], clicks = [];
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })) {
    restore.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = blob => { blobs.push(blob); return 'blob:isolated'; }; URL.revokeObjectURL = () => {};
  dom.window.HTMLAnchorElement.prototype.click = function () { clicks.push({ name: this.download, href: this.href }); };
  const Planning = createLoader()('components/RevierPlanning.js').default;
  const root = local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  let props = { territory, accountKey: ID }, probe = null;
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Planning, props); }
  let unmounted = false;
  const render = async (next = {}, beforeCleanup) => { props = { ...props, ...next }; probe = beforeCleanup; await React.act(async () => root.render(React.createElement(Wrapper))); };
  const container = dom.window.document.getElementById('root');
  const field = id => container.querySelector(`#revier-plan-${id}`);
  const button = label => [...container.querySelectorAll('button')].find(button => button.textContent.includes(label));
  const edit = async (id, value) => React.act(async () => nativeProps(field(id)).onChange({ target: { value } }));
  const unmount = async () => { if (!unmounted) { unmounted = true; await React.act(async () => root.unmount()); } };
  t.after(async () => { await unmount(); URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke; for (const [key, descriptor] of restore) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } dom.window.close(); });
  await render();
  return { container, field, button, edit, render, blobs, clicks, unmount, importHandler: () => nativeProps(container.querySelector('input[type="file"]')).onChange, click: async label => React.act(async () => nativeProps(button(label)).onClick()) };
}

test('Real planner uses only explicit file persistence and preserves combined field updates', async t => {
  const s = await fixture(t);
  const title = nativeProps(s.field('title')).onChange, meeting = nativeProps(s.field('meeting')).onChange;
  await React.act(async () => { title({ target: { value: 'Teambesprechung' } }); meeting({ target: { value: 'Hütte' } }); });
  assert.equal(s.field('title').value, 'Teambesprechung'); assert.equal(s.field('meeting').value, 'Hütte');
  assert.equal(s.blobs.length, 0); await s.click('Plan herunterladen');
  assert.equal(s.blobs.length, 1); const parsed = JSON.parse(await s.blobs[0].text());
  assert.equal(parsed.title, 'Teambesprechung'); assert.equal(parsed.meeting, 'Hütte'); assert.equal(parsed.territoryId, territory.id);
  assert.equal(s.clicks[0].name, 'jagdlatein-revierplanung.json');
});

test('Import is preview-only until explicit adoption and blocks old draft actions after replacement', async t => {
  const s = await fixture(t), stale = nativeProps(s.field('meeting')).onChange;
  const handler = s.importHandler();
  await React.act(async () => handler({ target: { files: [{ size: 1000, text: async () => JSON.stringify(valid()) }], value: 'plan.json' } }));
  assert.equal(s.field('title').value, 'Drückjagd'); assert.ok(s.button('Entwurf übernehmen'));
  await React.act(async () => { nativeProps(s.button('Entwurf übernehmen')).onClick(); stale({ target: { value: 'Veralteter Eintrag' } }); });
  assert.equal(s.field('title').value, 'Reviertag'); assert.equal(s.field('meeting').value, 'Hütte');
});

test('New file selections supersede pending reads without overwriting the draft', async t => {
  const s = await fixture(t), first = deferred(), handler = s.importHandler(); let firstTask;
  await React.act(async () => { firstTask = handler({ target: { files: [{ size: 100, text: () => first.promise }], value: 'old' } }); });
  await React.act(async () => s.importHandler()({ target: { files: [{ size: 100, text: async () => JSON.stringify({ ...valid(), title: 'Neue Datei' }) }], value: 'new' } }));
  await React.act(async () => { first.resolve(JSON.stringify(valid())); await firstTask; });
  assert.match(s.container.textContent, /Neue Datei/); assert.equal(s.field('title').value, 'Drückjagd');
});

test('Account or territory replacement blocks captured actions before passive cleanup and clears private draft', async t => {
  const s = await fixture(t); await s.edit('participants', 'Private Namen');
  const download = nativeProps(s.button('Plan herunterladen')).onClick;
  await s.render({ territory: { ...territory, id: 'revier-2', name: 'Anderes Revier' } }, download);
  assert.equal(s.blobs.length, 0); assert.equal(s.field('participants').value, '');
  await s.edit('participants', 'Neue Namen'); const edit = nativeProps(s.field('participants')).onChange;
  await s.render({ accountKey: '22222222-2222-4222-8222-222222222222' }, () => edit({ target: { value: 'Alt' } }));
  assert.equal(s.field('participants').value, '');
});

test('Unmount blocks old imports/exports/edits and late file reads cannot update or download', async t => {
  const s = await fixture(t), read = deferred(), handler = s.importHandler(), download = nativeProps(s.button('Plan herunterladen')).onClick; let task, extraRead = 0;
  await React.act(async () => { task = handler({ target: { files: [{ size: 100, text: () => read.promise }], value: 'old' } }); });
  await s.unmount();
  await React.act(async () => { download(); await handler({ target: { files: [{ size: 100, text: () => { extraRead++; return Promise.resolve('{}'); } }] } }); read.resolve(JSON.stringify(valid())); await task; });
  assert.equal(extraRead, 0); assert.equal(s.blobs.length, 0); assert.equal(s.container.textContent, '');
});

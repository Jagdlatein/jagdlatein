const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), load = createLoader();
const Planning = load('components/RevierPlanning.js').default;
const { createRevierPlan } = load('lib/revier-planning.js');
const account = '11111111-1111-4111-8111-111111111111';
const territory = { id: 'wald', name: 'Testrevier' };
function plan(index, title, startsAt = '', endsAt = '', meeting = '') {
  return { ...createRevierPlan('wald', `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`), title, startsAt, endsAt, meeting };
}

async function mount(t, start, savedPlans) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier?ansicht=planung' });
  const { window } = dom, { document } = window;
  const unexpected = () => assert.fail('No network or save operation expected');
  const originals = new Map();
  for (const [key, value] of Object.entries({ window, document, navigator: window.navigator, HTMLElement: window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, fetch: unexpected })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const host = document.getElementById('root');
  const root = local('react-dom/client').createRoot(host);
  const clock = t.mock.timers;
  clock.enable({ apis: ['Date', 'setTimeout'], now: Date.parse(start) });
  t.after(async () => {
    await React.act(async () => root.unmount());
    clock.reset();
    window.close();
    for (const [key, original] of originals) {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    }
  });
  let props = { accountKey: account, territory, savedPlans, onSavePlan: unexpected, onRemovePlan: unexpected };
  async function render(next = {}) {
    props = { ...props, ...next };
    await React.act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(Planning, props))));
  }
  await render();
  return {
    host, render,
    notice: () => host.querySelector('time')?.closest('p').textContent ?? '',
    tick: async ms => React.act(async () => clock.tick(ms)),
    resume: async time => React.act(async () => {
      clock.setTime(Date.parse(time));
      document.dispatchEvent(new window.Event('visibilitychange'));
    }),
  };
}

test('Sorted Zurich notice crosses midnight, changes on exact boundaries and preserves the active draft', async t => {
  const later = plan(1, 'Nachbesprechung', '2026-06-02T00:02');
  const s = await mount(t, '2026-06-01T21:58:00Z', Object.freeze([
    later, plan(2, 'Ohne Datum'), plan(3, 'Vorbei', '2026-06-01T12:00', '2026-06-01T13:00'),
    plan(4, 'Rundgang', '2026-06-01T23:59', '2026-06-02T00:01', 'Hütte'),
  ]));
  assert.equal(s.notice(), 'Nächster Termin · Rundgang · 01.06.2026, 23:59 bis 02.06.2026, 00:01 Uhr · Treffpunkt Hütte');
  const field = s.host.querySelector('#revier-plan-title');
  const props = field[Object.keys(field).find(key => key.startsWith('__reactProps$'))];
  await React.act(async () => props.onChange({ target: { value: 'Eigener Entwurf' } }));
  await s.tick(60000);
  assert.match(s.notice(), /^Läuft jetzt · Rundgang/);
  await s.tick(120000);
  assert.equal(s.notice(), 'Nächster Termin · Nachbesprechung · 02.06.2026, 00:02 Uhr');
  await s.tick(60000);
  assert.equal(s.notice(), '');
  assert.equal(s.host.querySelector('select').value, later.id);
  assert.equal(field.value, 'Eigener Entwurf');
});

test('Spring daylight saving gap and an overlapping event survive a suspended tab', async t => {
  const s = await mount(t, '2026-03-29T00:59:00Z', [
    plan(1, 'Zweiter', '2026-03-29T03:00', '2026-03-29T03:30'),
    plan(2, 'Erster', '2026-03-29T01:59', '2026-03-29T03:01'),
  ]);
  assert.equal(s.notice(), 'Läuft jetzt · Erster · 29.03.2026, 01:59 bis 03:01 Uhr');
  await s.tick(120000);
  assert.match(s.notice(), /^Läuft jetzt · Zweiter/);
  await s.resume('2026-03-29T02:00:00Z');
  assert.equal(s.notice(), '');
});

test('Notice follows current territory, account and saved plans only', async t => {
  const own = plan(1, 'Kontrolle', '2026-12-22T08:00', '2026-12-22T09:00', 'Eigener Ort');
  const other = { ...plan(2, 'Anderer Termin', '2026-12-22T07:55'), territoryId: 'feld' };
  const s = await mount(t, '2026-12-22T06:50:00Z', [own, other]);
  assert.match(s.notice(), /Kontrolle.*Eigener Ort/);
  await s.render({ savedPlans: [{ ...own, meeting: 'Neuer Ort' }] });
  assert.match(s.notice(), /Neuer Ort/);
  await s.render({ isCurrent: () => false });
  assert.equal(s.notice(), '');
  await s.render({ isCurrent: () => true, territory: { id: 'feld', name: 'Feld' }, savedPlans: [other] });
  assert.match(s.notice(), /Anderer Termin/);
  await s.render({ accountKey: '22222222-2222-4222-8222-222222222222', savedPlans: [] });
  await s.tick(600000);
  assert.equal(s.notice(), '');
  assert.doesNotMatch(s.host.textContent, /Eigener Ort|Neuer Ort|Anderer Termin/);
});

// Real React/native DOM lifetimes with synthetic plans, accounts and deferred
// HTTP doubles only. These tests never use a browser profile or real network.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const account = '11111111-1111-4111-8111-111111111111', second = '22222222-2222-4222-8222-222222222222';
const route = '/mein-revier?ansicht=planung&revier=wald';
const core = createLoader()('lib/revier-planning.js');
const plan = (id = account, title = 'Synthetischer Termin') => ({ ...core.createRevierPlan('wald', id), title, meeting: 'Synthetische Hütte', startsAt: '2026-12-07T08:00', endsAt: '2026-12-07T09:00', notes: 'Unveränderter Entwurf' });
const territory = (id = 'wald') => ({ id, name: `Synthetisches Revier ${id}`, country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [], ...(id === 'wald' ? { plans: [plan(), plan(second, 'Zweiter Termin')] } : {}) });
const propsOf = node => { assert.ok(node, 'Mounted native node exists'); return node[Object.keys(node).find(key => key.startsWith('__reactProps$'))]; };
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
const wrap = component => ({ __esModule: true, default: component });

async function surface(t) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + route, pretendToBeVisual: true });
  const restore = new Map(), blobs = [], clicks = [], http = [], timers = new Map(); let timerId = 0;
  const denyNetwork = () => { throw Error('No real network is permitted'); };
  const nativeTimeout = globalThis.setTimeout, nativeClear = globalThis.clearTimeout;
  const timeout = (callback, delay, ...args) => { if (![18000, 20000].includes(delay)) return nativeTimeout(callback, delay, ...args); const id = --timerId; timers.set(id, { callback, args }); return id; };
  const clear = id => { if (!timers.delete(id)) nativeClear(id); };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, IS_REACT_ACT_ENVIRONMENT: true, fetch: denyNetwork, setTimeout: timeout, clearTimeout: clear })) {
    restore.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = blob => { blobs.push(blob); return 'blob:synthetic-only'; }; URL.revokeObjectURL = () => {};
  dom.window.HTMLAnchorElement.prototype.click = function () { clicks.push({ href: this.href, name: this.download }); };
  dom.window.scrollTo = () => {}; dom.window.open = denyNetwork;
  Object.defineProperty(dom.window, 'localStorage', { configurable: true, value: { getItem: () => '0', setItem: denyNetwork } });
  const root = local('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  let unmounted = false;
  const unmount = async () => { if (!unmounted) { await React.act(async () => root.unmount()); unmounted = true; } };
  t.after(async () => { await unmount(); timers.clear(); URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke; for (const [key, descriptor] of restore) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } dom.window.close(); });
  return { dom, root, host: dom.window.document.getElementById('root'), blobs, clicks, http, unmount, timers, nextTimer: () => ++timerId };
}

function controls(s) {
  s.field = name => s.host.querySelector(`#revier-plan-${name}`);
  s.button = label => [...s.host.querySelectorAll('button')].find(node => node.textContent === label);
  s.click = async label => { const node = s.button(label); assert.ok(node, label); await React.act(async () => node.click()); };
  s.edit = async (name, value) => React.act(async () => propsOf(s.field(name)).onChange({ target: { value } }));
  s.importer = () => propsOf(s.host.querySelector('input[type="file"]')).onChange;
  s.capture = () => ({ edit: propsOf(s.field('notes')).onChange, select: propsOf(s.host.querySelector('[aria-label="Reviertermin auswählen"]')).onChange,
    json: propsOf(s.button('Plan herunterladen')).onClick, calendar: propsOf(s.button('In den Kalender')).onClick,
    save: propsOf(s.button('Termin zum Revierentwurf übernehmen')).onClick, remove: propsOf(s.button('Termin aus Revierentwurf entfernen')).onClick, import: s.importer() });
  s.readFile = async value => React.act(async () => s.importer()({ target: { files: [{ size: 1024, text: async () => JSON.stringify(value) }], value: 'synthetic.json' } }));
  return s;
}

async function fixture(t, { strict = false, ...initial } = {}) {
  const s = controls(await surface(t)), saves = [], removes = [];
  const Component = createLoader()('components/RevierPlanning.js').default;
  let props = { territory: territory(), accountKey: account, savedPlans: territory().plans, onSavePlan: value => saves.push(value), onRemovePlan: value => removes.push(value), ...initial }, probe;
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Component, props); }
  s.render = async (next = {}, beforePassiveCleanup) => { props = { ...props, ...next }; probe = beforePassiveCleanup; await React.act(async () => s.root.render(React.createElement(strict ? React.StrictMode : React.Fragment, null, React.createElement(Wrapper)))); };
  s.saves = saves; s.removes = removes;
  await s.render(); return s;
}

async function invokeStale(s, actions) {
  let reads = 0;
  const event = { get target() { reads++; throw Error('Stale action read an event'); } };
  await React.act(async () => { actions.json(); actions.calendar(); actions.save(); actions.remove(); actions.edit(event); actions.select(event); await actions.import(event); });
  assert.equal(reads, 0, 'Stale callbacks stop before touching event input');
}

test('StrictMode replay retains a usable current plan and explicit local JSON/calendar actions', async t => {
  const s = await fixture(t, { strict: true });
  await s.click('Plan herunterladen'); await s.click('In den Kalender');
  assert.equal(s.blobs.length, 2); assert.equal(s.saves.length, 0); assert.equal(s.removes.length, 0);
  assert.equal(JSON.parse(await s.blobs[0].text()).title, plan().title);
  assert.match(await s.blobs[1].text(), /DTSTART:20261207T070000Z/);
});

test('Normal same-turn edits merge and an explicit export/save uses the current draft', async t => {
  const s = await fixture(t), title = propsOf(s.field('title')).onChange, notes = propsOf(s.field('notes')).onChange;
  await React.act(async () => { title({ target: { value: 'Aktueller Termin' } }); notes({ target: { value: 'Aktuelle Aufgaben' } }); });
  await s.click('Plan herunterladen'); await s.click('Termin zum Revierentwurf übernehmen');
  const exported = JSON.parse(await s.blobs[0].text());
  assert.equal(exported.title, 'Aktueller Termin'); assert.equal(exported.notes, 'Aktuelle Aufgaben');
  assert.deepEqual(s.saves, [exported]); assert.match(s.host.textContent, /Im Konto speichern/);
});

for (const [name, guard] of [['false', () => false], ['truthy nonboolean', () => 'yes'], ['missing function', null], ['throwing', () => { throw Error('Retired parent'); }]]) {
  test(`Latest ${name} parent guard rejects every retained action before passive cleanup`, async t => {
    const s = await fixture(t, { isCurrent: () => true }), actions = s.capture();
    let read = 0;
    const event = { get target() { read++; throw Error('Retired event'); } };
    await s.render({ isCurrent: guard }, () => { actions.json(); actions.calendar(); actions.save(); actions.remove(); actions.edit(event); actions.select(event); });
    await React.act(async () => actions.import(event));
    assert.equal(read, 0); assert.equal(s.blobs.length, 0); assert.equal(s.saves.length, 0); assert.equal(s.removes.length, 0);
    assert.equal(s.field('notes').value, plan().notes);
  });
}

for (const [name, address] of [['query', route + '&ref=changed'], ['hash', route + '#changed'], ['path', '/lernen']]) {
  test(`A raw ${name} address change blocks retained actions before rerender`, async t => {
    const s = await fixture(t), actions = s.capture();
    s.dom.window.history.replaceState({}, '', address);
    await invokeStale(s, actions);
    assert.equal(s.blobs.length, 0); assert.equal(s.saves.length, 0); assert.equal(s.removes.length, 0);
  });
}

test('Observed raw-address retirement does not revive old actions; a current render preserves its draft', async t => {
  const s = await fixture(t); await s.edit('notes', 'Privater laufender Entwurf'); const actions = s.capture();
  s.dom.window.history.replaceState({}, '', route + '#retired'); await React.act(async () => actions.calendar());
  s.dom.window.history.replaceState({}, '', route); await React.act(async () => actions.calendar());
  assert.equal(s.blobs.length, 0);
  await s.render(); assert.equal(s.field('notes').value, 'Privater laufender Entwurf');
  await s.click('In den Kalender'); assert.equal(s.blobs.length, 1);
  await React.act(async () => actions.calendar()); assert.equal(s.blobs.length, 1);
});

test('Plan replacement blocks prior revision handlers before a new render and never removes the predecessor by accident', async t => {
  const s = await fixture(t), actions = s.capture();
  await React.act(async () => { actions.select({ target: { value: second } }); actions.json(); actions.calendar(); actions.save(); actions.remove(); });
  assert.equal(s.field('title').value, 'Zweiter Termin'); assert.equal(s.blobs.length, 0); assert.equal(s.saves.length, 0); assert.equal(s.removes.length, 0);
  await s.click('Termin aus Revierentwurf entfernen'); assert.deepEqual(s.removes, [second]);
});

test('Same-scope actions use the latest callbacks and saved plan records', async t => {
  const s = await fixture(t), actions = s.capture(), currentSaves = [], currentRemoves = [];
  await s.render({ savedPlans: [plan(), { ...plan(second, 'Aktualisierter zweiter Termin'), notes: 'Aktueller gespeicherter Stand' }], onSavePlan: value => currentSaves.push(value), onRemovePlan: value => currentRemoves.push(value) });
  await React.act(async () => actions.save());
  assert.equal(s.saves.length, 0); assert.equal(currentSaves.length, 1);
  await React.act(async () => actions.select({ target: { value: second } }));
  assert.equal(s.field('notes').value, 'Aktueller gespeicherter Stand');
  await s.click('Termin aus Revierentwurf entfernen'); assert.deepEqual(currentRemoves, [second]); assert.equal(s.removes.length, 0);
});

test('Normal field editing invalidates a pending read without discarding the updated draft', async t => {
  const s = await fixture(t), read = deferred(), target = { files: [{ size: 1024, text: () => read.promise }], value: 'old.json' }; let task;
  await React.act(async () => { task = s.importer()({ target }); });
  await s.edit('notes', 'Neu bearbeiteter Entwurf');
  await React.act(async () => { read.resolve(JSON.stringify({ ...plan(), title: 'Verspätete Datei' })); await task; });
  assert.equal(Boolean(s.host.querySelector('[aria-label="Importvorschau"]')), false);
  assert.equal(s.field('notes').value, 'Neu bearbeiteter Entwurf'); assert.equal(target.value, 'old.json');
});

test('Editing after a preview retires captured adoption/discard callbacks without replacing current input', async t => {
  const s = await fixture(t); await s.readFile({ ...plan(), title: 'Dateivorschau' });
  const adopt = propsOf(s.button('Entwurf übernehmen')).onClick, discard = propsOf(s.button('Verwerfen')).onClick;
  await s.edit('title', 'Aktueller eigener Entwurf');
  await React.act(async () => { adopt(); discard(); });
  assert.equal(s.field('title').value, 'Aktueller eigener Entwurf'); assert.equal(Boolean(s.host.querySelector('[aria-label="Importvorschau"]')), false);
});

test('Starting a new file read retires the prior preview before the replacement finishes', async t => {
  const s = await fixture(t); await s.readFile({ ...plan(), title: 'Alte Vorschau' });
  const adopt = propsOf(s.button('Entwurf übernehmen')).onClick, read = deferred(); let task;
  await React.act(async () => { task = s.importer()({ target: { files: [{ size: 1024, text: () => read.promise }], value: 'new.json' } }); adopt(); });
  assert.equal(s.field('title').value, plan().title); assert.equal(Boolean(s.host.querySelector('[aria-label="Importvorschau"]')), false);
  await React.act(async () => { read.resolve(JSON.stringify({ ...plan(), title: 'Neue Vorschau' })); await task; });
  assert.match(s.host.querySelector('[aria-label="Importvorschau"]').textContent, /Neue Vorschau/);
});

test('Account/territory replacement and actual unmount retire old actions and deferred imports', async t => {
  const s = await fixture(t), actions = s.capture(), read = deferred(); let task;
  await React.act(async () => { task = actions.import({ target: { files: [{ size: 1024, text: () => read.promise }], value: 'old.json' } }); });
  await s.render({ accountKey: second }, () => { actions.calendar(); actions.save(); actions.remove(); });
  await React.act(async () => { read.resolve(JSON.stringify({ ...plan(), title: 'Alter Kontostand' })); await task; });
  assert.equal(Boolean(s.host.querySelector('[aria-label="Importvorschau"]')), false); assert.equal(s.blobs.length, 0); assert.equal(s.saves.length, 0); assert.equal(s.removes.length, 0);
  const current = s.capture(); await s.unmount(); await invokeStale(s, current);
  assert.equal(s.host.textContent, ''); assert.equal(s.blobs.length, 0);
});

test('A late file read cannot create a preview or reset input after a raw-address retirement', async t => {
  const s = await fixture(t), read = deferred(), target = { files: [{ size: 1024, text: () => read.promise }], value: 'old.json' }; let task;
  await React.act(async () => { task = s.importer()({ target }); });
  s.dom.window.history.replaceState({}, '', route + '#retired');
  await React.act(async () => { read.resolve(JSON.stringify({ ...plan(), title: 'Verspätete fremde Ansicht' })); await task; });
  assert.equal(Boolean(s.host.querySelector('[aria-label="Importvorschau"]')), false); assert.equal(target.value, 'old.json');
  assert.equal(s.field('title').value, plan().title); assert.equal(s.blobs.length, 0);
});

test('Pending roster names invalidate file reads and import offers and block deletion', async t => {
  const s = await fixture(t), read = deferred(), field = () => s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  const type = text => React.act(async () => propsOf(field()).onChange({ target: { value: text } }));
  const actions = s.capture(); let job;
  await React.act(async () => { job = actions.import({ target: { files: [{ size: 123, text: () => read.promise }] } }); });
  await type('Testperson');
  await React.act(async () => { read.resolve(JSON.stringify(plan(second))); await job; actions.remove(); });
  assert.deepEqual(s.removes, []);
  assert.equal(s.button('Termin aus Revierentwurf entfernen').disabled, true);
  assert.equal(s.button('Entwurf übernehmen'), undefined);
  let accessed = false;
  await React.act(async () => actions.import({ get target() { accessed = true; } }));
  assert.equal(accessed, false);
  await s.click('Eingabe abbrechen');
  await s.readFile(plan(second, 'Übernommener Termin'));
  const apply = propsOf(s.button('Entwurf übernehmen')).onClick;
  await type('Neue Person'); await React.act(async () => apply());
  assert.equal(s.field('title').value, plan().title);
  assert.equal(field().value, 'Neue Person');
  assert.equal(s.button('Entwurf übernehmen'), undefined);
  await s.click('Eingabe abbrechen'); await s.readFile(plan(second, 'Übernommener Termin'));
  await s.click('Entwurf übernehmen');
  assert.equal(s.field('title').value, 'Übernommener Termin');
  assert.equal(field().value, '');
});

test('Roster input and pending-name guards belong only to their mounted account and territory', async t => {
  const planGuard = { current: null };
  const s = await fixture(t, { strict: true, planGuard });
  const field = () => s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  for (const next of [{ accountKey: second }, { territory: territory('neues'), savedPlans: [] }]) {
    await React.act(async () => propsOf(field()).onChange({ target: { value: 'Nur hier' } }));
    const change = propsOf(field()).onChange, guard = planGuard.current;
    assert.equal(guard(), true);
    await s.render(next);
    await React.act(async () => change({ get target() { throw Error('Stale input read'); } }));
    assert.equal(field().value, ''); assert.equal(guard(), false); assert.equal(planGuard.current(), false);
  }
  await s.unmount(); assert.equal(planGuard.current, null);
});

async function appFixture(t) {
  const s = controls(await surface(t)), calls = [], navigations = [];
  const router = { isReady: true, pathname: '/mein-revier', asPath: route, query: { ansicht: 'planung', revier: 'wald' }, push(href) { const task = deferred(); navigations.push({ href, ...task }); return task.promise; } };
  const settings = { version: 1, activeId: 'wald', territories: [territory(), territory('zweites')], channels: { email: false, push: false } };
  globalThis.fetch = (url, options = {}) => { assert.ok(url === '/api/account/revier' || typeof url === 'string' && url.startsWith('/api/revier/updates?')); const task = deferred(); calls.push({ url, options, ...task }); return task.promise; };
  const loader = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': wrap(({ href, children, shallow, scroll, prefetch, ...rest }) => React.createElement('a', { ...rest, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) }, children)), './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)), './AppIcon': wrap(() => null), './PageMenu': wrap(({ children }) => children), './RevierWeather': wrap(() => null), './RevierTeam': wrap(() => null), './RevierBoundaryPicker': wrap(() => null), './RevierMapCanvas': wrap(() => null), './RevierTerritoryChoice': wrap(() => null) });
  const Component = loader('components/MeinRevier.js').default;
  await React.act(async () => s.root.render(React.createElement(Component)));
  await React.act(async () => calls[0].resolve(Response.json({ accountKey: account, revision: 1, settings, deliveryReady: false, delivery: { message: 'Synthetic' } })));
  const source = calls.find(call => typeof call.url === 'string' && call.url.startsWith('/api/revier/updates?'));
  await React.act(async () => source.resolve(Response.json({ accountKey: account, sources: [], checkedAt: '2026-12-06T16:00:00Z' })));
  s.router = router; s.calls = calls; s.navigations = navigations;
  return s;
}

test('The Revier dock, page menu, territory selector and separate save bar return to pending names', async t => {
  const s = await appFixture(t);
  await s.edit('title','Standliste'); await s.click('Termin zum Revierentwurf übernehmen');
  const field = s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  await React.act(async () => propsOf(field).onChange({ target: { value: 'Anna' } }));
  const add = s.button('Zur Liste hinzufügen'), area = s.host.querySelector('[aria-label="Revier auswählen"]');
  const pick = () => React.act(async () => { propsOf(area).onChange({ target: { value: 'zweites' } }); });
  const tab = s.host.querySelector('nav[aria-label="Mein Revier Bereiche"] a');
  const group = document.createElement('nav'), dock = document.createElement('a');
  group.setAttribute('data-revier-navigation',''); dock.href = '/mein-revier?revier=wald';
  group.appendChild(dock); document.body.appendChild(group);
  // Observe cancellation at target time and never allow a real navigation.
  function blocked(node, init = {}) {
    let prevented;
    node.addEventListener('click', event => { prevented = event.defaultPrevented; event.preventDefault(); }, { once: true });
    node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
    return prevented;
  }
  assert.equal(blocked(dock, { ctrlKey:true }), false);
  assert.equal(blocked(dock), true); assert.equal(document.activeElement, add);
  let stopped = false;
  propsOf(tab).onClick({ preventDefault() { stopped = true; } });
  assert.equal(stopped, true);
  await pick(); assert.equal(s.navigations.length, 0);
  await s.click('Im Konto speichern');
  assert.equal(s.calls.some(call => call.options.method === 'PUT'), false);
  assert.equal(field.value, 'Anna');
  await s.click('Eingabe abbrechen');
  assert.equal(blocked(dock), false);
  await pick(); assert.equal(s.navigations.length, 1);
  await React.act(async () => s.navigations[0].resolve(false));
});

test('All three overview shortcuts respect open planning input but allow new tabs and deliberate departures', async t => {
  const s = await appFixture(t);
  const links = [...s.host.querySelectorAll('[aria-label="Revierübersicht"] a')];
  assert.deepEqual(links.map(link => link.querySelector('span').textContent), ['Reviergrenze', 'Einrichtungen', 'Sichtungen']);
  async function blocked(link, init = {}) {
    // Inspect after React, then cancel any remaining default in the isolated DOM.
    let prevented;
    document.addEventListener('click', event => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    }, { once: true });
    await React.act(async () => {
      link.querySelector('span').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
    });
    return prevented;
  }
  const field = s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  await React.act(async () => propsOf(field).onChange({ target: { value: 'Anna' } }));
  for (const link of links) {
    assert.equal(await blocked(link, { ctrlKey: true }), false);
    assert.equal(await blocked(link), true);
    assert.equal(document.activeElement, s.button('Zur Liste hinzufügen'));
    assert.equal(field.value, 'Anna');
  }
  await s.click('Zur Liste hinzufügen');
  for (const link of links) {
    assert.equal(await blocked(link), true);
    assert.equal(document.activeElement, s.button('Plan im Konto speichern'));
  }
  await s.click('Planänderungen verwerfen');
  for (const link of links) assert.equal(await blocked(link), false);
  assert.equal(s.calls.some(call => call.options.method), false);
  assert.equal(s.navigations.length, 0);
});

test('Undoing removal of the last person keeps new names visible and reachable from the territory guard', async t => {
  const s = await appFixture(t);
  const field = () => s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  const enter = value => React.act(async () => propsOf(field()).onChange({ target: { value } }));
  await enter('Anna');
  await s.click('Zur Liste hinzufügen');
  await s.click('Person entfernen');
  await enter('Bert');
  await s.click('↶ Rückgängig');
  assert.equal(field()?.value, 'Bert');
  assert.match(s.host.querySelector('[aria-label="Teilnehmende"]').textContent, /Anna/);
  assert.equal(s.button('Plan im Konto speichern').disabled, true);
  assert.ok(s.button('Eingabe abbrechen'));
  await React.act(async () => propsOf(s.host.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'zweites' } }));
  assert.equal(s.navigations.length, 0);
  assert.equal(document.activeElement, s.button('Zur Liste hinzufügen'));
  assert.equal(s.calls.some(call => call.options.method), false);
  await s.click('Zur Liste hinzufügen');
  await s.click('Plan im Konto speichern');
  const writes = s.calls.filter(call => call.options.method === 'PUT');
  assert.equal(writes.length, 1);
  const saved = JSON.parse(writes[0].options.body).territories[0].plans.find(item => item.id === account);
  assert.deepEqual(saved.stands.map(person => person.name), ['Anna', 'Bert']);
});

test('A roster added to the plan cannot be silently skipped by the outer account save or a territory change', async t => {
  const s = await appFixture(t);
  await s.edit('title','Gespeicherter Entwurf'); await s.click('Termin zum Revierentwurf übernehmen');
  const field = s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  await React.act(async () => propsOf(field).onChange({ target: { value: 'Anna\nBert' } }));
  await s.click('Zur Liste hinzufügen');
  const pick = () => React.act(async () => { propsOf(s.host.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'zweites' } }); });
  await pick(); assert.equal(s.navigations.length, 0);
  assert.equal(document.activeElement, s.button('Plan im Konto speichern'));
  const staleReset = propsOf(s.button('Planänderungen verwerfen')).onClick;
  await s.edit('meeting', 'Anderer Treffpunkt');
  await React.act(async () => staleReset());
  assert.equal(s.field('meeting').value, 'Anderer Treffpunkt');
  await s.click('Im Konto speichern');
  assert.equal(s.calls.some(call => call.options.method === 'PUT'), false);
  assert.match(s.host.textContent, /0 von 2 gesetzt/);
  await s.click('Plan im Konto speichern');
  const writes = s.calls.filter(call => call.options.method === 'PUT');
  assert.equal(writes.length, 1);
  const saved = JSON.parse(writes[0].options.body).territories[0].plans.find(item => item.id === account);
  assert.deepEqual(saved.stands.map(person => person.name), ['Anna', 'Bert']);
  assert.equal(saved.meeting, 'Anderer Treffpunkt');
});

test('Explicit discard after a blocked departure restores the last accepted plan without saving it', async t => {
  const s = await appFixture(t);
  const field = s.host.querySelector('[aria-label="Namen oder Kürzel"]');
  await React.act(async () => propsOf(field).onChange({ target: { value: 'Anna' } }));
  await s.click('Zur Liste hinzufügen');
  const pick = () => React.act(async () => { propsOf(s.host.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'zweites' } }); });
  await pick(); await s.click('Planänderungen verwerfen');
  assert.equal(s.field('title').value, plan().title);
  assert.equal(s.host.querySelector('[aria-label="Namen oder Kürzel"]').value, '');
  assert.equal(s.host.querySelector('[aria-label="Teilnehmende"]'), null);
  assert.equal(s.calls.some(call => call.options.method), false);
  await pick(); assert.equal(s.navigations.length, 1);
  await React.act(async () => s.navigations[0].resolve(false));
});

test('Real parent rejects mutable query mismatch before rerender, without changing the private draft', async t => {
  const s = await appFixture(t), actions = s.capture(); s.router.query.ref = 'unconfirmed';
  await invokeStale(s, actions); assert.equal(s.blobs.length, 0);
  assert.equal(s.field('notes').value, plan().notes); assert.doesNotMatch(s.host.textContent, /Ungespeicherter Entwurf/);
  assert.equal(s.calls.some(call => call.options.method), false);
});

test('Real parent blocks old planner actions while an explicit territory navigation is pending', async t => {
  const s = await appFixture(t), actions = s.capture();
  await React.act(async () => { propsOf(s.host.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'zweites' } }); });
  assert.equal(s.navigations.length, 1); await invokeStale(s, actions);
  assert.equal(s.blobs.length, 0); assert.equal(s.field('notes').value, plan().notes); assert.doesNotMatch(s.host.textContent, /Ungespeicherter Entwurf/);
  await React.act(async () => s.navigations[0].resolve(false));
  await s.click('In den Kalender'); assert.equal(s.blobs.length, 1, 'A refused navigation retains the current usable draft');
});

test('Real parent preserves explicit account Save and blocks planner actions during its deferred write', async t => {
  const s = await appFixture(t); await s.edit('notes', 'Bewusst übernommene Planung');
  await s.click('Termin zum Revierentwurf übernehmen'); assert.equal(s.calls.some(call => call.options.method), false);
  const actions = s.capture(); await s.click('Im Konto speichern');
  const writes = s.calls.filter(call => call.options.method === 'PUT'); assert.equal(writes.length, 1);
  await invokeStale(s, actions); assert.equal(s.blobs.length, 0); assert.equal(s.field('notes').value, 'Bewusst übernommene Planung');
  assert.equal(s.calls.filter(call => call.options.method === 'PUT').length, 1);
  const body = JSON.parse(writes[0].options.body); assert.equal(body.territories[0].plans.find(item => item.id === account).notes, 'Bewusst übernommene Planung');
});

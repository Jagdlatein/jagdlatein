// Genuine component effects and cleanup, deferred synthetic fetch/file doubles.
// No real account, storage, browser profile, file download or network is used.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const G = '11111111-1111-4111-8111-111111111111', H = '99999999-9999-4999-8999-999999999999';
const T = '22222222-2222-4222-8222-222222222222', M = '33333333-3333-4333-8333-333333333333', N = '44444444-4444-4444-8444-444444444444';
const core = createLoader()('lib/revier-core.js');
const area = (id = 'forest') => ({ id, name: id, country: 'CH', region: 'ZH', boundary: null,
  facilities: [{ id: 'f-1', name: 'Hütte', type: 'huette', position: [8.5, 47.5], note: 'Eigener Kommentar' }],
  observations: [{ id: 'o-1', species: 'Reh', count: 2, observedAt: '2026-11-28T10:12:34.123Z', position: [8.6, 47.6], note: 'Eigene Beobachtung' }] });
const settings = (territories = [area()]) => ({ version: 1, territories, activeId: territories[0]?.id || null, channels: { email: false, push: false } });
const detail = (role = 'owner', revision = 1) => ({ id: T, name: 'Waldgruppe', role, revision, memberCount: role === 'owner' ? 1 : 2, settings: settings(),
  members: [{ id: M, displayName: 'Leitung', role: 'owner', isSelf: role === 'owner' }, ...(role === 'owner' ? [] : [{ id: N, displayName: 'Mitglied', role, isSelf: true }])], invites: [] });
function text(node) { if (node == null || typeof node === 'boolean') return ''; if (Array.isArray(node)) return node.map(text).join(''); return typeof node === 'object' ? text(node.props?.children) : String(node); }
function nodes(node, predicate) { if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate)); if (!node || typeof node !== 'object') return []; return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)]; }
function fixture(t, { accountKey = G, personalSettings = settings([area('private'), area('unselected')]), hash = '', isCurrent = () => true } = {}) {
  const previous = { fetch: global.fetch, window: global.window, setTimeout: global.setTimeout, clearTimeout: global.clearTimeout };
  const slots = [], effects = [], cleanups = new Map(), requests = [], downloads = [], timers = new Map(), listeners = new Map();
  let cursor = 0, dirty = false, tree, disposed = false, writesAfterDispose = 0, timerId = 0;
  let props = { accountKey, personalSettings, isCurrent };
  const location = { pathname: '/mein-revier', search: '?ansicht=gruppe', hash };
  global.window = { location, history: { state: null, replaceState(_, __, url) { const parsed = new URL(url, 'https://jagdlatein.test'); Object.assign(location, { pathname: parsed.pathname, search: parsed.search, hash: parsed.hash }); } },
    addEventListener(name, listener) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(listener); },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); } };
  global.fetch = (url, options) => new Promise((resolve, reject) => requests.push({ url, options, resolve, reject }));
  global.setTimeout = (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; };
  global.clearTimeout = id => timers.delete(id);
  const hooks = { ...React,
    useState(initial) { const index = cursor++; if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, next => { if (disposed) { writesAfterDispose++; return; } const value = typeof next === 'function' ? next(slots[index].value) : next; dirty ||= !Object.is(value, slots[index].value); slots[index].value = value; }]; },
    useRef(initial) { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; },
    useMemo(callback, dependencies) { const index = cursor++, previous = slots[index]; if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) slots[index] = { value: callback(), dependencies }; return slots[index].value; },
    useEffect(callback, dependencies) { const index = cursor++, previous = slots[index]; if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) { slots[index] = { dependencies }; effects.push({ index, callback }); } },
  };
  // This harness renders this component only; nested read-only territory panels
  // have their own real React/DOM integration suite.
  const Component = createLoader({ react: hooks, './RevierTeamInfo': { __esModule: true, default: () => null }, '../lib/revier-client': { downloadRevierFile(...args) { downloads.push(args); } } })('components/RevierTeam.js').default;
  function flush(beforeEffects) {
    for (let guard = 0; guard < 30; guard++) {
      dirty = false; cursor = 0; tree = Component(props);
      if (beforeEffects) { const probe = beforeEffects; beforeEffects = null; probe(tree); }
      while (effects.length) { const effect = effects.shift(); cleanups.get(effect.index)?.(); const cleanup = effect.callback(); cleanups.set(effect.index, typeof cleanup === 'function' ? cleanup : null); }
      if (!dirty) return tree;
    }
    throw new Error('Unstable component rendering');
  }
  const tick = async () => { await new Promise(setImmediate); flush(); };
  const button = label => { const result = nodes(tree, node => node.type === 'button' && text(node) === label)[0]; assert.ok(result, `Button ${label} exists`); return result; };
  const control = label => { const parent = nodes(tree, node => node.type === 'label' && text(node).trimStart().startsWith(label))[0]; assert.ok(parent, `Label ${label} exists`); const result = nodes(parent, node => ['input', 'select', 'textarea'].includes(node.type))[0]; assert.ok(result); return result; };
  const click = label => { button(label).props.onClick(); flush(); };
  const change = (label, value, checked = false) => { control(label).props.onChange({ target: checked ? { checked: value } : { value } }); flush(); };
  async function respond(body, index = requests.length - 1, status = 200) { requests[index].resolve({ ok: status >= 200 && status < 300, status, async json() { return body; } }); await tick(); }
  async function ready(team = detail()) {
    await respond({ accountKey: G, teams: [{ id: T, name: team.name, role: team.role, revision: team.revision, memberCount: team.memberCount }] }, 0);
    control('Gruppe').props.onChange({ target: { value: T } }); flush(); await respond({ accountKey: G, team });
  }
  function dispose() { if (disposed) return; for (const cleanup of cleanups.values()) cleanup?.(); disposed = true; }
  t.after(() => { dispose(); Object.assign(global, previous); });
  flush();
  return { requests, downloads, timers, listeners, location, ready, respond, tick, flush, button, control, click, change, dispose,
    get tree() { return tree; }, get writesAfterDispose() { return writesAfterDispose; },
    update(next, beforeEffects) { props = { ...props, ...next }; flush(beforeEffects); },
    logout() { for (const listener of [...(listeners.get('jagdlatein-logout') || [])]) listener(); },
    timeout() { const timer = [...timers.entries()].find(([, item]) => item.delay === 18000); assert.ok(timer); timers.delete(timer[0]); timer[1].callback(); },
  };
}

test('initial load does not create/share/join and invitation fragment is removed without redemption', async t => {
  const token = 'a'.repeat(43), h = fixture(t, { hash: '#gruppe-einladung=' + token });
  assert.equal(h.requests.length, 1); assert.equal(h.requests[0].options.method, undefined);
  assert.equal(h.location.search, '?ansicht=gruppe'); assert.equal(h.location.hash, '#gruppe');
  await h.respond({ accountKey: G, teams: [] });
  assert.equal(h.control('Einladungscode').props.value, token);
  assert.equal(h.requests.length, 1); assert.equal(h.downloads.length, 0);
  assert.match(text(h.tree), /15 % Rabatt ab zwei zahlenden/);
});

test('owner invitation is explicit, generation-bound and opens the actual group view', async t => {
  const h = fixture(t); await h.ready();
  const retained = h.button('Einladungslink erstellen').props.onClick;
  retained(); retained(); h.flush();
  assert.equal(h.requests.length, 3);
  assert.equal(h.requests[2].options.headers['X-Jagdlatein-Team-Account'], G);
  assert.deepEqual(JSON.parse(h.requests[2].options.body), { action: 'invite', teamId: T, revision: 1, role: 'viewer' });
  await h.respond({ accountKey: G, team: detail('owner', 2), invitationToken: 'b'.repeat(43) });
  assert.equal(h.control('Privater Einladungslink').props.value, 'https://jagdlatein.de/mein-revier?ansicht=gruppe#gruppe-einladung=' + 'b'.repeat(43));
});

test('viewers see shared data but no editing, invitation or owner controls', async t => {
  const h = fixture(t); await h.ready(detail('viewer'));
  assert.match(text(h.tree), /Hütte/);
  for (const label of ['Einrichtung bearbeiten', 'Sichtung ergänzen', 'Einladungslink erstellen', 'Gruppe löschen', 'Ausgewähltes Revier teilen']) {
    assert.equal(nodes(h.tree, node => node.type === 'button' && text(node) === label).length, 0);
  }
  assert.ok(h.button('Gruppe verlassen'));
});

test('explicit sharing merges exactly one selected private territory and keeps all other group records', async t => {
  const h = fixture(t); await h.ready();
  h.change('Privates Revier zum Teilen', 'private');
  h.change('Das ausgewählte Revier', true, true);
  h.click('Ausgewähltes Revier teilen');
  const body = JSON.parse(h.requests.at(-1).options.body);
  assert.equal(body.action, 'save_settings');
  assert.deepEqual(body.settings.territories.map(item => item.id), ['forest', 'private']);
  assert.deepEqual(body.settings.channels, { email: false, push: false });
  assert.doesNotMatch(JSON.stringify(body), /unselected/);
  assert.equal(h.requests.length, 3);
});

test('old share and permission-selection handlers are blocked before React commits replacements', async t => {
  const h = fixture(t); await h.ready();
  h.change('Privates Revier zum Teilen', 'private'); h.change('Das ausgewählte Revier', true, true);
  const share = h.button('Ausgewähltes Revier teilen').props.onClick;
  h.control('Privates Revier zum Teilen').props.onChange({ target: { value: 'unselected' } });
  share(); assert.equal(h.requests.length, 2); h.flush();
  const invite = h.button('Einladungslink erstellen').props.onClick;
  h.control('Rolle').props.onChange({ target: { value: 'editor' } });
  invite(); assert.equal(h.requests.length, 2);
});

test('revoked delete consent blocks a retained destructive action before React commit', async t => {
  const h = fixture(t); await h.ready();
  h.change('Gruppe dauerhaft löschen', true, true);
  const remove = h.button('Gruppe löschen').props.onClick;
  h.control('Gruppe dauerhaft löschen').props.onChange({ target: { checked: false } });
  remove(); assert.equal(h.requests.length, 2);
});

test('a failed write preserves confirmed shared state and reports the failure', async t => {
  const h = fixture(t); await h.ready(); h.click('Einladungslink erstellen');
  await h.respond({ message: 'Die Gruppe wurde zwischenzeitlich geändert.' }, undefined, 409);
  assert.match(text(h.tree), /zwischenzeitlich/); assert.match(text(h.tree), /Waldgruppe/);
  assert.equal(nodes(h.tree, node => node.type === 'input' && String(node.props.value).startsWith('https://')).length, 0);
});

test('KML selection only previews; adoption is explicit and preserves neighbouring group territories', async t => {
  const h = fixture(t); const team = detail(); team.settings = settings([area(), area('other')]); await h.ready(team);
  const xml = core.exportRevierKml({ ...area('import'), observations: [], facilities: [] , boundary: { type: 'Polygon', coordinates: [[[8, 47], [9, 47], [9, 48], [8, 47]]] } });
  let resolve; const promise = new Promise(yes => resolve = yes);
  h.control('KML-Datei prüfen').props.onChange({ target: { files: [{ name: 'synthetic.kml', size: xml.length, text() { return promise; } }] } });
  h.flush(); assert.equal(h.requests.length, 2);
  resolve(xml); await h.tick(); assert.match(text(h.tree), /Geprüfte Importvorschau/); assert.equal(h.requests.length, 2);
  h.click('Import ausdrücklich übernehmen');
  const payload = JSON.parse(h.requests.at(-1).options.body);
  assert.equal(payload.settings.territories[0].facilities.length, 0);
  assert.deepEqual(payload.settings.territories[1], team.settings.territories[1]);
});

test('cancelled newer file choices invalidate an older read, without reading files after logout', async t => {
  const h = fixture(t); await h.ready();
  let resolve; const promise = new Promise(yes => resolve = yes);
  const handler = h.control('KML-Datei prüfen').props.onChange;
  handler({ target: { files: [{ name: 'one.kml', size: 20, text() { return promise; } }] } });
  handler({ target: { files: [] } });
  resolve(core.exportRevierKml(area())); await h.tick();
  assert.doesNotMatch(text(h.tree), /Geprüfte Importvorschau/);
  h.logout();
  handler({ get target() { throw new Error('Old handler must stop before reading event'); } });
  assert.equal(h.requests.length, 2);
});

test('shared comments and facility symbols edit the real payload, retaining observation precision', async t => {
  const h = fixture(t); await h.ready(detail('editor'));
  h.click('Einrichtung bearbeiten'); h.change('Kommentar', 'Neuer Kommentar'); h.change('Symbol', 'hochsitz');
  h.button('Eintrag speichern').props.type === 'submit' && nodes(h.tree, node => node.type === 'form' && text(node).includes('Eintrag speichern'))[0].props.onSubmit({ preventDefault() {} }); h.flush();
  const first = JSON.parse(h.requests.at(-1).options.body);
  assert.equal(first.settings.territories[0].facilities[0].note, 'Neuer Kommentar');
  assert.equal(first.settings.territories[0].facilities[0].type, 'hochsitz');
  const next = detail('editor', 2); next.settings = first.settings; await h.respond({ accountKey: G, team: next });
  h.click('Sichtung bearbeiten'); h.change('Kommentar', 'Präziser Kommentar');
  nodes(h.tree, node => node.type === 'form' && text(node).includes('Eintrag speichern'))[0].props.onSubmit({ preventDefault() {} }); h.flush();
  const second = JSON.parse(h.requests.at(-1).options.body);
  assert.equal(second.settings.territories[0].observations[0].observedAt, '2026-11-28T10:12:34.123Z');
  assert.equal(second.settings.territories[0].observations[0].note, 'Präziser Kommentar');
});

test('old entry actions cannot change a replacement form before effects or React commit', async t => {
  const h = fixture(t); await h.ready(detail('editor')); h.click('Einrichtung bearbeiten');
  const save = nodes(h.tree, node => node.type === 'form' && text(node).includes('Eintrag speichern'))[0].props.onSubmit;
  const changeOld = h.control('Kommentar').props.onChange;
  h.button('Sichtung bearbeiten').props.onClick();
  changeOld({ target: { value: 'Wrong field' } }); save({ preventDefault() {} });
  h.flush(); assert.equal(h.requests.length, 2); assert.equal(h.control('Kommentar').props.value, 'Eigene Beobachtung');
});

test('logout synchronously blocks retained writes, file reads and downloads before the next render', async t => {
  const h = fixture(t); await h.ready();
  const invite = h.button('Einladungslink erstellen').props.onClick, download = h.button('Google-Earth-Datei').props.onClick;
  h.logout(); invite(); download();
  assert.equal(h.requests.length, 2); assert.equal(h.downloads.length, 0);
  h.flush(); assert.doesNotMatch(text(h.tree), /Waldgruppe|Eigene Beobachtung/);
});

test('unmount and account switches reject delayed responses and old actions', async t => {
  const h = fixture(t); await h.ready(); const invite = h.button('Einladungslink erstellen').props.onClick;
  invite(); const index = h.requests.length - 1;
  h.update({ accountKey: H });
  await h.respond({ accountKey: G, team: detail('owner', 2), invitationToken: 'c'.repeat(43) }, index);
  assert.doesNotMatch(text(h.tree), /Waldgruppe|cccccccccccccccc/);
  const currentRequest = h.requests.length - 1;
  h.dispose(); invite(); await h.respond({ accountKey: H, teams: [] }, currentRequest);
  assert.equal(h.writesAfterDispose, 0);
});

test('18-second deadline clears busy state and late old responses cannot replace a later reload', async t => {
  const h = fixture(t); await h.ready(); h.click('Einladungslink erstellen'); const old = h.requests.length - 1;
  h.timeout(); await h.tick(); assert.match(text(h.tree), /dauert zu lange/); assert.equal(h.button('Gruppen neu laden').props.disabled, false);
  h.click('Gruppen neu laden'); const fresh = h.requests.length - 1;
  await h.respond({ accountKey: G, teams: [] }, fresh);
  await h.respond({ accountKey: G, team: detail('owner', 2), invitationToken: 'd'.repeat(43) }, old);
  assert.doesNotMatch(text(h.tree), /Waldgruppe|dddddddddddddd/);
});

test('malformed generation keys cannot create an authenticated UI', async t => {
  const h = fixture(t);
  await h.respond({ accountKey: '-'.repeat(36), teams: [] });
  assert.match(text(h.tree), /Anmeldung hat sich geändert/);
  assert.equal(nodes(h.tree, node => node.type === 'button' && text(node) === 'Gruppe erstellen').length, 0);
});

test('an empty parent identity hides private group data before effect cleanup and never starts a replacement read', async t => {
  const h = fixture(t); await h.ready();
  const oldDownload = h.button('Google-Earth-Datei').props.onClick, oldInvite = h.button('Einladungslink erstellen').props.onClick;
  h.update({ accountKey: '' }, tree => {
    assert.doesNotMatch(text(tree), /Waldgruppe|Eigener Kommentar|Eigene Beobachtung/);
    oldDownload(); oldInvite();
    assert.equal(h.downloads.length, 0); assert.equal(h.requests.length, 2);
  });
  assert.equal(h.requests.length, 2);
});

test('a group view without a known signed parent identity does not fetch private records', t => {
  const h = fixture(t, { accountKey: '' });
  assert.equal(h.requests.length, 0);
});

test('an old import cancel action cannot discard the next selected file or its preview', async t => {
  const h = fixture(t); await h.ready();
  const xml = core.exportRevierKml(area());
  const choose = h.control('KML-Datei prüfen').props.onChange;
  choose({ target: { files: [{ name: 'first.kml', size: xml.length, async text() { return xml; } }] } }); await h.tick();
  const cancelOld = h.button('Import verwerfen').props.onClick;
  choose({ target: { files: [{ name: 'second.kml', size: xml.length, async text() { return xml; } }] } });
  cancelOld(); await h.tick();
  assert.match(text(h.tree), /Geprüfte Importvorschau/);
  h.click('Import ausdrücklich übernehmen');
  assert.equal(h.requests.length, 3);
});

test('parent navigation invalidates retained group actions before props, effects or cleanup change', async t => {
  let active = true;
  const h = fixture(t, { isCurrent: () => active }); await h.ready();
  const invite = h.button('Einladungslink erstellen').props.onClick, download = h.button('Google-Earth-Datei').props.onClick;
  const file = h.control('KML-Datei prüfen').props.onChange;
  active = false;
  invite(); download(); file({ get target() { throw new Error('Old group event must stop early'); } });
  assert.equal(h.requests.length, 2); assert.equal(h.downloads.length, 0);
  h.flush(); assert.doesNotMatch(text(h.tree), /Waldgruppe|Eigener Kommentar|Eigene Beobachtung/);
});

test('a replacement parent guard blocks retained actions before passive effects and rejects bootstrap while inactive', async t => {
  const h = fixture(t); await h.ready();
  const invite = h.button('Einladungslink erstellen').props.onClick;
  h.update({ isCurrent: () => false }, tree => {
    invite(); assert.equal(h.requests.length, 2); assert.doesNotMatch(text(tree), /Waldgruppe|Eigener Kommentar/);
  });
});

test('parent invalidation after response headers blocks reading the obsolete group body', async t => {
  let active = true, reads = 0;
  const h = fixture(t, { isCurrent: () => active });
  active = false;
  h.requests[0].resolve({ ok: true, status: 200, json() { reads++; return Promise.resolve({ accountKey: G, teams: [] }); } });
  await h.tick(); assert.equal(reads, 0); assert.equal(h.requests.length, 1);
  assert.doesNotMatch(text(h.tree), /Waldgruppe/);
});

test('an inactive parent lifetime never starts a bootstrap request', t => {
  const h = fixture(t, { isCurrent: () => false }); assert.equal(h.requests.length, 0);
});

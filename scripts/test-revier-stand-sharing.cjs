const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-map-provider-dom/node_modules/jsdom'));
const load = createLoader();
const plan = load('lib/revier-planning.js');
const { normalizeRevierSettings } = load('lib/revier-core.js');
const { createStandLink } = load('lib/revier-stand-link.js');
const team = load('lib/revier-team-core.js');
const area = 'synthetic-area';
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const make = () => ({
  ...plan.createRevierPlan(area, id(200)),
  startsAt: '2027-01-07T07:15', endsAt: '2027-01-07T11:30',
  title: 'Probetag', meeting: 'Gästehaus <b>Nord</b>', contact: 'Leitung Test',
  participants: 'Freitext-Person', tasks: 'Interne Aufgabe', notes: 'Private Notiz', documents: 'Geheime Datei',
  stands: [
    { id: id(1), number: 11, name: 'Andere Person', label: 'Anderer Ort', point: [9.349123, 47.328955] },
    { id: id(2), number: 42, name: 'Test Äöü 🌲', label: 'Am Hügel', point: [8.83261123, 47.1496703] },
    { id: id(3), number: 60, name: 'Ohne Stand', label: '', point: null },
  ],
});
const account = current => ({
  version: 1, activeId: area, channels: { email: false, push: false },
  territories: [{ id: area, name: 'Musterrevier', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [], plans: [current] }],
});
const read = name => fs.readFileSync(path.join(root, 'public', name), 'utf8');

// Read the generated snapshot with the same standard API as the browser, so
// the privacy assertion covers every field, including those never rendered.
async function inspectPayload(link) {
  const data = Buffer.from(new URL(link).hash.slice(4), 'base64url');
  const key = await crypto.subtle.importKey('raw', data.subarray(0, 32), 'AES-GCM', false, ['decrypt']);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(32, 44) }, key, data.subarray(44));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function reader(t, url, subtle = crypto.subtle) {
  // External resources remain disabled. Run exactly the reader shipped with the page.
  const dom = new JSDOM(read('standkarte.html'), { url, runScripts: 'outside-only' });
  const w = dom.window, doc = w.document, el = key => doc.getElementById(key);
  const copied = [], requests = [];
  t.after(() => w.close());
  Object.defineProperty(w.crypto, 'subtle', { value: subtle });
  w.TextDecoder = TextDecoder;
  w.navigator.clipboard = { writeText: async value => { copied.push(value); } };
  w.fetch = (...args) => { requests.push(args); throw Error('Unexpected network access'); };
  w.eval(read('standkarte.js'));
  const settle = () => new Promise((resolve, reject) => {
    const done = () => el('state').hidden || /nicht öffnen/.test(el('state').textContent);
    if (done()) return resolve();
    const timer = setTimeout(() => { observer.disconnect(); reject(Error('Standkarte blieb im Ladezustand')); }, 2500);
    const observer = new w.MutationObserver(() => {
      if (done()) { clearTimeout(timer); observer.disconnect(); resolve(); }
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true });
  });
  function replace(next) {
    w.history.replaceState(null, '', next);
    w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  }
  return { w, doc, el, requests, copied, settle, replace };
}

test('Einzelkarte enthält ausschliesslich den ausgewählten Stand und die angekündigten Terminfelder', async () => {
  const value = make();
  const link = await createStandLink(value, area, id(2));
  assert.match(link, /^https:\/\/jagdlatein\.de\/standkarte\.html#s1-[a-zA-Z0-9_-]{82,3800}$/);
  assert.notEqual(link, await createStandLink(value, area, id(2)));
  const { created, ...data } = await inspectPayload(link);
  assert.equal(new Date(created).toISOString(), created);
  assert.deepEqual(data, {
    number: 42, name: 'Test Äöü 🌲', label: 'Am Hügel', point: [8.832611, 47.14967],
    title: value.title, startsAt: value.startsAt, endsAt: value.endsAt, meeting: value.meeting, contact: value.contact,
  });
  for (const args of [[value, area, id(3)], [value, area, id(45)], [value, 'wrong', id(2)]])
    await assert.rejects(createStandLink(...args));
});

test('Erzeugung lehnt ungeeignete Texte schon vor der Weitergabe ab', async () => {
  for (const field of ['title', 'meeting', 'contact']) {
    await assert.rejects(createStandLink({ ...make(), [field]: 'Test\u202etext' }, area, id(2)));
  }
});

test('Standalone-Seite liest den echten Link offline, rendert reinen Text und öffnet Karten erst auf Wunsch', async t => {
  const { w, doc, el, copied, requests, settle } = reader(t, await createStandLink(make(), area, id(2)));
  await settle();
  assert.equal(el('card').hidden, false);
  assert.equal(el('state').hidden, true);
  assert.equal(el('title').textContent, 'Probetag');
  assert.equal(el('name').textContent, 'Test Äöü 🌲');
  assert.equal(el('number').textContent, '42');
  assert.equal(el('label').textContent, 'Am Hügel');
  assert.equal(el('meeting').textContent, 'Gästehaus <b>Nord</b>');
  assert.equal(el('meeting').childElementCount, 0);
  assert.equal(el('contact').textContent, 'Leitung Test');
  assert.match(el('date').textContent, /07\.01\.2027.*07:15[\s\S]*11:30/);
  assert.equal(el('coords').textContent, '47.149670, 8.832611');
  assert.deepEqual([...doc.scripts].map(item => item.getAttribute('src')), ['/standkarte.js']);
  assert.equal(doc.querySelector('meta[name="referrer"]').content, 'no-referrer');
  assert.match(doc.querySelector('meta[http-equiv="Content-Security-Policy"]').content, /default-src 'none'/);
  assert.equal(doc.querySelectorAll('img,iframe,link[rel=preload],link[rel=prefetch],form').length, 0);
  const destination = new URL(el('maps').href);
  assert.equal(destination.origin, 'https://www.google.com');
  assert.deepEqual([...destination.searchParams.entries()], [['api', '1'], ['query', '47.149670,8.832611']]);
  assert.equal(destination.hash, '');
  assert.ok(el('maps').relList.contains('noreferrer'));
  assert.deepEqual(copied, []);
  await el('copy').onclick();
  assert.deepEqual(copied, ['47.149670, 8.832611']);
  assert.equal(w.localStorage.length + w.sessionStorage.length, 0);
  assert.deepEqual(requests, []);
});

test('Linkwechsel entfernt alte Texte, Kartenlink und Kopieraktion auch bei einem unlesbaren Folge-Link', async t => {
  const url = await createStandLink(make(), area, id(2));
  const { el, settle, replace, copied } = reader(t, url);
  await settle();
  const old = el('copy').onclick;
  assert.equal(typeof old, 'function');
  for (const link of [url.slice(0, -12), '#s1-no!', '#s1-' + 'a'.repeat(3801), '#']) {
    replace(link);
    assert.equal(el('card').hidden, true);
    assert.equal(el('name').textContent + el('coords').textContent + el('meeting').textContent + el('contact').textContent, '');
    assert.equal(el('maps').hasAttribute('href'), false);
    assert.equal(el('copy').onclick, null);
    await settle();
    assert.match(el('state').textContent, /nicht öffnen/);
    await old();
  }
  assert.deepEqual(copied, []);
  replace(await createStandLink(make(), area, id(1)));
  await settle();
  assert.equal(el('name').textContent, 'Andere Person');
  assert.equal(el('number').textContent, '11');
});

test('Leere Terminfelder zeigen bei der nächsten Person keine Werte aus dem vorigen Link', async t => {
  const { el, settle, replace } = reader(t, await createStandLink(make(), area, id(1)));
  await settle();
  const value = make();
  value.stands[1].label = '';
  replace(await createStandLink({ ...value, startsAt: '', endsAt: '', meeting: '', contact: '' }, area, id(2)));
  await settle();
  assert.equal(el('card').hidden, false);
  assert.equal(el('label').textContent, 'Stand 42');
  assert.equal(el('date').textContent, 'Noch offen');
  assert.equal(el('meeting').textContent, 'Bitte bei der Jagdleitung erfragen');
  assert.equal(el('contact').textContent, 'Keine Angabe');
});

test('Eine verspätete Entschlüsselung darf die inzwischen gewählte Karte nicht überschreiben', async t => {
  let resume, notify;
  const gate = new Promise(resolve => { resume = resolve; });
  const started = new Promise(resolve => { notify = resolve; });
  let first = true;
  const subtle = {
    importKey: (...args) => crypto.subtle.importKey(...args),
    async decrypt(...args) {
      const bytes = await crypto.subtle.decrypt(...args);
      if (first) { first = false; notify(); await gate; }
      return bytes;
    },
  };
  const { el, settle, replace } = reader(t, await createStandLink(make(), area, id(1)), subtle);
  await started;
  replace(await createStandLink(make(), area, id(2)));
  await settle();
  assert.equal(el('number').textContent, '42');
  resume();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(el('number').textContent, '42');
  assert.equal(el('coords').textContent, '47.149670, 8.832611');
});

test('Nur die zwei exakten Standkarten-Pfade sind ohne Anmeldung lesbar und nicht speicherbar', async () => {
  const { middleware } = createLoader({ './lib/account-session-edge': {
    JL_ACCOUNT_COOKIE: 'jl_account', readAccountSessionEdge: async () => null,
  } })('middleware.js');
  const get = route => {
    const url = 'https://example.invalid' + route;
    return middleware({ url, nextUrl: new URL(url), cookies: { get: () => undefined } });
  };
  for (const route of ['/standkarte.html', '/standkarte.js']) {
    const response = await get(route);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  }
  for (const route of ['/standkarte', '/standkarte.html/private', '/standkarte.js.map', '/standkarte.htmlx', '/lernen/lernkarten', '/mein-revier?ansicht=planung']) {
    const response = await get(route);
    assert.equal(response.status, 307, route);
    assert.equal(new URL(response.headers.get('location')).pathname, route.startsWith('/mein-revier') ? '/login' : '/preise');
  }
});

test('Der Kontoplan bleibt vollständig. Die Gruppenfreigabe und der Kalender enthalten keine Standliste.', () => {
  const settings = normalizeRevierSettings(account(make()));
  assert.ok(settings);
  assert.deepEqual(normalizeRevierSettings(JSON.parse(JSON.stringify(settings))), settings);
  const saved = settings.territories[0].plans[0];
  assert.equal(saved.stands.length, 3);
  assert.ok([saved, saved.stands, saved.stands[0], saved.stands[0].point].every(Object.isFrozen));
  const shared = team.sharedRevierSettings(settings);
  const { stands, ...legacy } = saved;
  assert.deepEqual(shared.territories[0].plans, [legacy]);
  assert.equal(saved.stands.length, 3);
  const save = data => team.normalizeRevierTeamOperation({ action: 'save_settings', teamId: id(300), revision: 7, settings: data });
  assert.equal(save(settings), null);
  assert.deepEqual(save(shared).settings, shared);
  const detail = data => team.normalizeTeamDetail({
    id: id(300), revision: 7, memberCount: 1, name: 'Testgruppe', role: 'owner', settings: data,
    members: [{ id: id(301), displayName: 'Testleitung', role: 'owner', isSelf: true }], invites: [],
  });
  assert.equal(detail(settings), null);
  assert.deepEqual(detail(shared).settings, shared);
  const now = new Date('2027-01-05T07:00:00.000Z');
  assert.equal(plan.exportRevierPlanCalendar(saved, area, now), plan.exportRevierPlanCalendar(legacy, area, now));
  assert.deepEqual(plan.parseRevierPlan(plan.serializeRevierPlan(legacy, area), area), legacy);
  assert.deepEqual(plan.parseRevierPlan(plan.serializeRevierPlan(saved, area), area), saved);
});

test('Kontospeicherung akzeptiert nur den richtigen Kontostand mit vollständig bestätigter Liste', async t => {
  const { requestRevierSettings } = load('lib/revier-client.js');
  const settings = normalizeRevierSettings(account(make()));
  const request = { accountKey: id(250), revision: 11, settings };
  const success = { settings, revision: 12, accountKey: request.accountKey };
  let response = success;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/account/revier');
    assert.equal(options.method, 'PUT');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-Jagdlatein-Revier-Account'], request.accountKey);
    assert.equal(options.headers['X-Jagdlatein-Revier-Revision'], '11');
    assert.deepEqual(JSON.parse(options.body), settings);
    return Response.json(response);
  });
  assert.deepEqual(await requestRevierSettings(request), success);
  for (const changes of [{ settings: team.sharedRevierSettings(settings) }, { revision: 11 }, { accountKey: id(251) }]) {
    response = { ...success, ...changes };
    await assert.rejects(requestRevierSettings(request), /Speicherung|Anmeldung/);
  }
});

test('Standdaten behalten stabile Nummern und blockieren doppelte, unerlaubte und ungültige Werte', () => {
  const value = make(), [first, second] = value.stands;
  for (const fields of [
    { id: first.id }, { number: first.number }, { number: 0 }, { number: 1000 }, { number: '42' },
    { point: first.point }, { point: [first.point[0] + 1e-8, first.point[1]] },
    { point: [9, Infinity] }, { point: ['8', 47] }, { point: [181, 47] }, { point: [9, -86] }, { point: [9, 47, 12] },
    { name: ' ' }, { label: 'a'.repeat(61) }, { name: 'Test\u2066A' }, { privateKey: 'unknown' },
  ]) {
    const invalid = { ...value, stands: [first, { ...second, ...fields }] };
    assert.equal(normalizeRevierSettings(account(invalid)), null);
    assert.throws(() => plan.serializeRevierPlan(invalid, area));
  }
  assert.equal(plan.normalizeRevierPlan({ ...value, stands: [second] }, area).stands[0].number, 42);
});

test('Bis zu 100 Personen werden bei Bedarf kompakt exportiert. Zu grosse Dateien werden nie abgeschnitten.', () => {
  const value = make();
  value.stands = Array.from({ length: 100 }, (_, i) => ({
    id: id(i), number: i + 1, name: 'a'.repeat(60), label: 'b'.repeat(60), point: [8.123456, 47 + i / 1000],
  }));
  value.notes = 'x'.repeat(2000);
  value.tasks = 'y'.repeat(2000);
  value.participants = 'z'.repeat(2000);
  assert.ok(Buffer.byteLength(JSON.stringify(value, null, 2)) > plan.REVIER_PLAN_MAX_BYTES);
  const raw = plan.serializeRevierPlan(value, area);
  assert.ok(Buffer.byteLength(raw) <= plan.REVIER_PLAN_MAX_BYTES);
  assert.deepEqual(plan.parseRevierPlan(raw, area), value);
  assert.throws(() => plan.normalizePlanStands([...value.stands, { ...value.stands[0], number: 101, id: id(101) }]));
  const large = { ...value, stands: value.stands.map(s => ({ ...s, name: '🌲'.repeat(30), label: 'ä'.repeat(60) })) };
  assert.throws(() => plan.serializeRevierPlan(large, area), /32 KB/);
  assert.throws(() => plan.parseRevierPlan(JSON.stringify(large), area), /32 KB/);
});

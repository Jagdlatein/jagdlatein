// Actual ReactDOM/StrictMode with synthetic settings/catalogues and deferred
// same-origin HTTP only. No real user, provider, map tile, GPS or storage writes.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader, local } = require('./helpers/project-module.cjs'), React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', STAMP = '2026-12-06T08:00:00.000Z';
// Pin synthetic ZH identities before any response is constructed. Distinct
// IDs let the retained-form case switch back to the ordinary catalogue.
const zhFixture = { './revier-zurich-catalogue.json': [
  ['1', 'Synthetisches Waldrevier', 1], ['2', 'Synthetisches Talrevier', 1], ['3', 'Nicht unterstütztes Revier', 1],
  ['4', 'Synthetischer Originalname '.repeat(4).trim(), 1],
  ['5', 'Synthetischer langer Originalname '.repeat(4).trim(), 1],
  ['6', 'Langer synthetischer Originalname '.repeat(4).trim(), 1],
] };
const loadData = createLoader(zhFixture), sources = loadData('lib/revier-boundary-sources.js');
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const polygon = (x = 8) => ({ type: 'Polygon', coordinates: [[[x,47],[x+.01,47],[x+.01,47.01],[x,47.01],[x,47]]] });
const own = (extra = {}) => ({ id: 'wald', name: 'Saved synthetic forest', country: 'CH', region: 'ZH', boundary: polygon(), facilities: [], observations: [], ...extra });
function catalogue({ country = 'CH', region = 'ZH', accountKey = A, rows } = {}) {
  const source = sources.getRevierBoundarySource(country, region); assert.ok(source);
  const input = rows || [{ id: '1', name: 'Synthetisches Waldrevier', kind: 'territory', status: 'ready' }, { id: '2', name: 'Synthetisches Talrevier', kind: 'territory', status: 'ready' }, { id: '3', name: 'Nicht unterstütztes Revier', kind: 'territory', status: 'unsupported' }];
  const entries = input.map((row, index) => ({ message: 'Synthetisches Grenzobjekt.', ...row,
    boundary: row.status === 'ready' ? polygon(8 + index * .03) : null,
    boundarySource: row.status === 'ready' ? { sourceId: source.id, featureId: row.id, datasetDate: source.datasetDate, fetchedAt: STAMP, changed: false } : null }));
  return { available: true, mode: 'map', accountKey, source, fetchedAt: STAMP,
    completeness: { numberMatched: entries.length, numberReturned: entries.length, featureCount: entries.length, complete: true,
      territories: entries.filter(row => row.kind === 'territory').length, protectedAreas: entries.filter(row => row.kind !== 'territory').length,
      ...(region === 'ZH' ? { referenceAreas: 0 } : {}),
      ready: entries.filter(row => row.status === 'ready').length, unsupported: entries.filter(row => row.status === 'unsupported').length },
    entries, message: 'Synthetische datierte Revierebene. Keine Bestätigung heutiger Rechtsgrenzen.' };
}
const exactButton = (root, label) => { const rows = [...root.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(rows.length, 1, label); return rows[0]; };
const heading = root => [...root.querySelectorAll('h1,h2')].find(node => node.textContent.trim() === 'Revier wählen');
const search = root => { const input = root.querySelector('input[aria-label="Revier suchen"]') || [...root.querySelectorAll('label')].find(node => node.textContent.includes('Revier suchen'))?.querySelector('input'); assert.ok(input, 'Local territory search'); return input; };
async function fixture(t, initial = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://example.invalid/mein-revier?ansicht=auswahl&revier=wald', pretendToBeVisual: true });
  const saved = new Map(), requests = [], chosen = [], cancelled = [], created = [], invalid = [], errors = [], storage = [], gps = [];
  const blockedStorage = () => { storage.push(true); throw Error('Quick selection must not use browser storage'); };
  Object.defineProperty(dom.window, 'localStorage', { get: blockedStorage }); Object.defineProperty(dom.window, 'sessionStorage', { get: blockedStorage });
  Object.defineProperty(dom.window.navigator, 'geolocation', { value: { getCurrentPosition() { gps.push(true); throw Error('No GPS'); }, watchPosition() { gps.push(true); throw Error('No GPS'); } } });
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
    fetch(url, options = {}) { const address = new URL(url, dom.window.location.href); assert.equal(address.origin, 'https://example.invalid'); assert.equal(address.pathname, '/api/revier/boundaries'); assert.deepEqual([...address.searchParams.keys()].sort(), ['country','mode','region']); assert.equal(address.searchParams.get('mode'), 'map'); assert.equal(options.credentials, 'same-origin'); assert.equal(options.cache, 'no-store'); assert.equal(options.body, undefined); const task = deferred(); requests.push({ url, options, ...task }); return task.promise; } })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const oldError = console.error; console.error = (...args) => { errors.push(args.map(String).join(' ')); oldError(...args); };
  const Component = createLoader(zhFixture)('components/RevierTerritoryChoice.js').default, container = dom.window.document.getElementById('root'), root = local('react-dom/client').createRoot(container);
  let props = { territory: own(), territories: [own()], accountKey: A, scopeKey: {}, routePath: dom.window.location.pathname + dom.window.location.search, disabled: false, isCurrent: () => true,
    onChoose: value => { chosen.push(value); return true; }, onCancel: () => { cancelled.push(true); return true; }, onCreate: () => { created.push(true); return true; }, onSessionInvalid: message => invalid.push(message), ...initial }, disposed = false;
  async function act(callback) { await React.act(async () => { callback?.(); await new Promise(done => setImmediate(done)); }); }
  async function render(next = {}, beforePassive) { props = { ...props, ...next }; function Probe() { React.useLayoutEffect(() => { beforePassive?.(); }, []); return null; } await React.act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(Component, props), React.createElement(Probe)))); }
  async function reply(request = requests.at(-1), value = catalogue(), status = 200) { assert.ok(request); await act(() => request.resolve(Response.json(value, { status }))); }
  async function click(label) { await act(() => exactButton(container, label).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }))); }
  async function unmount() { if (!disposed) { await act(() => root.unmount()); disposed = true; } }
  t.after(async () => { try { await unmount(); assert.equal(storage.length, 0); assert.equal(gps.length, 0); assert.equal(errors.filter(value => /not wrapped in act|unmounted component|Cannot update a component/i.test(value)).length, 0); } finally { console.error = oldError; dom.window.close(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } } });
  await render(); return { dom, container, requests, chosen, cancelled, created, invalid, act, render, reply, click, unmount, get props() { return props; } };
}
const openLabel = name => `Revier ${name} öffnen`;
async function ready(t, initial = {}, body = catalogue()) { const h = await fixture(t, initial); await h.reply(h.requests.at(-1), body); return h; }

test('Quick choice loads only its current released region and local search does not send typing or create a territory', async t => {
  const body = catalogue(), h = await ready(t, {}, body); assert.ok(heading(h.container)); assert.ok(h.requests.length >= 1); assert.ok(h.requests.every(row => new URL(row.url, h.dom.window.location.href).searchParams.get('region') === 'ZH'));
  const before = h.requests.length, input = search(h.container); await h.act(() => nativeProps(input).onChange({ target: { value: 'Talrevier' } })); assert.equal(h.requests.length, before); assert.ok(exactButton(h.container, openLabel('Synthetisches Talrevier'))); assert.equal([...h.container.querySelectorAll('button')].some(node => node.getAttribute('aria-label') === openLabel('Synthetisches Waldrevier')), false); assert.equal(h.chosen.length + h.created.length, 0);
});

test('A hidden pre-filter row is retired immediately while rapid local typing keeps the same validated catalogue', async t => {
  const h = await ready(t), held = nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick, before = h.requests.length, input = search(h.container), change = nativeProps(input).onChange;
  await h.act(() => { change({ target: { value: 'T' } }); change({ target: { value: 'Ta' } }); change({ target: { value: 'Tal' } }); held(); }); assert.equal(h.chosen.length, 0); assert.equal(search(h.container).value, 'Tal'); assert.ok(exactButton(h.container, openLabel('Synthetisches Talrevier'))); assert.equal(h.requests.length, before);
  await h.click(openLabel('Synthetisches Talrevier')); assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, '2');
});

test('The exact validated selected record, geometry and source proof reach the current callback once', async t => {
  const body = catalogue(), task = deferred(), choices = [], h = await ready(t, { onChoose: value => { choices.push(value); return task.promise; } }, body), held = nativeProps(exactButton(h.container, openLabel(body.entries[0].name))).onClick;
  await h.act(() => { held(); held(); }); assert.equal(choices.length, 1); assert.equal(choices[0].country, 'CH'); assert.equal(choices[0].region, 'ZH'); assert.equal(choices[0].entry.id, '1'); assert.deepEqual(choices[0].entry.boundary, body.entries[0].boundary); assert.deepEqual(choices[0].entry.boundarySource, body.entries[0].boundarySource); assert.equal(choices[0].dataset.accountKey, A); assert.ok(Object.isFrozen(choices[0].entry)); await h.act(() => task.resolve(true));
});

test('Unsupported geometry and protected area rows cannot reach territory adoption', async t => {
  const body = catalogue({ region: 'LU', rows: [{ id: '1', name: 'Synthetisches Luzerner Revier', kind: 'territory', status: 'ready' }, { id: '2', name: 'Synthetisches Banngebiet', kind: 'federal-ban', status: 'ready' }, { id: '3', name: 'Synthetisch nicht unterstützt', kind: 'territory', status: 'unsupported' }] }), h = await ready(t, { territory: own({ region: 'LU' }) }, body);
  assert.equal([...h.container.querySelectorAll('button')].some(node => node.getAttribute('aria-label') === openLabel(body.entries[1].name)), false); const unsupported = exactButton(h.container, openLabel(body.entries[2].name)); assert.equal(unsupported.disabled, true); await h.act(() => unsupported.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true }))); assert.equal(h.chosen.length, 0); assert.ok(exactButton(h.container, openLabel(body.entries[0].name)));
});

for (const outcome of ['false','throw']) test(`A ${outcome} parent choice preserves a visible retry without loading or saving anything else`, async t => {
  const choices = [], h = await ready(t, { onChoose: value => { choices.push(value); if (outcome === 'throw') throw Error('Synthetic refused choice'); return false; } }); const before = h.requests.length;
  await h.click(openLabel('Synthetisches Waldrevier')); assert.equal(choices.length, 1); assert.ok(h.container.querySelector('[role="alert"]')); assert.equal(exactButton(h.container, openLabel('Synthetisches Waldrevier')).disabled, false); await h.click(openLabel('Synthetisches Waldrevier')); assert.equal(choices.length, 2); assert.equal(h.requests.length, before); assert.equal(h.created.length, 0);
});

for (const transition of ['raw-url','account','scope','disabled','logout','unmount']) test(`Retained record and cancel actions are inert after ${transition}`, async t => {
  const h = await ready(t), held = nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick, cancel = nativeProps(exactButton(h.container, 'Revierauswahl schliessen')).onClick, create = nativeProps(exactButton(h.container, 'Eigenes Revier einrichten')).onClick;
  if (transition === 'raw-url') h.dom.window.history.replaceState({}, '', h.dom.window.location.pathname + h.dom.window.location.search + '#retired');
  else if (transition === 'account') await h.render({ accountKey: B }, held);
  else if (transition === 'scope') await h.render({ scopeKey: {} }, held);
  else if (transition === 'disabled') await h.render({ disabled: true }, held);
  else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  await h.act(() => { held(); cancel(); create(); }); assert.equal(h.chosen.length + h.created.length + h.cancelled.length, 0);
});

test('A successor scope is not locked by an obsolete pending choice and a late old failure cannot replace its UI', async t => {
  const task = deferred(), choices = [], h = await ready(t, { onChoose: value => { choices.push(value); return choices.length === 1 ? task.promise : true; } }); await h.click(openLabel('Synthetisches Waldrevier')); assert.equal(choices.length, 1);
  await h.render({ scopeKey: {} }); await h.reply(h.requests.at(-1), catalogue()); const fresh = exactButton(h.container, openLabel('Synthetisches Talrevier')); assert.equal(fresh.disabled, false); await h.click(openLabel('Synthetisches Talrevier')); assert.equal(choices.length, 2); await h.act(() => task.reject(Error('Obsolete pending failure'))); assert.equal(h.container.textContent.includes('Obsolete pending failure'), false); assert.equal(choices[1].entry.id, '2');
});

test('A successor scope does not inherit a hidden long-name form or its retained field and submit actions', async t => {
  const name = 'Synthetischer Originalname '.repeat(4).trim(), long = catalogue({ rows: [{ id: '4', name, kind: 'territory', status: 'ready' }] }), h = await ready(t, {}, long); await h.click(openLabel(name)); const form = h.container.querySelector('form'); assert.ok(form); const oldChange = nativeProps(form.querySelector('input')).onChange, oldSubmit = nativeProps(form).onSubmit;
  const successor = catalogue({ rows: [...catalogue().entries, ...long.entries] });
  await h.render({ scopeKey: {} }); await h.reply(h.requests.at(-1), successor);
  assert.ok(exactButton(h.container, openLabel(name))); // same ID in the new scope
  let reads = 0; await h.act(() => { oldChange({ get target() { reads++; throw Error('Retired form cannot read an event'); } }); oldSubmit({ preventDefault() { reads++; } }); }); assert.equal(reads, 0); const input = search(h.container); await h.act(() => nativeProps(input).onChange({ target: { value: 'Talrevier' } })); assert.equal(input.value, 'Talrevier'); await h.click(openLabel('Synthetisches Talrevier')); assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, '2');
});

test('Ten managed territories block only new copies and an already owned feature remains selectable', async t => {
  const copies = Array.from({ length: 10 }, (_, index) => own({ id: 'own-' + index })); copies[4] = own({ id: 'already-owned', boundarySource: catalogue().entries[0].boundarySource }); const h = await ready(t, { territories: copies }); const newRow = exactButton(h.container, openLabel('Synthetisches Talrevier')); assert.equal(newRow.disabled, true); await h.act(() => nativeProps(newRow).onClick()); assert.equal(h.chosen.length, 0); assert.equal(exactButton(h.container, openLabel('Synthetisches Waldrevier')).disabled, false); await h.click(openLabel('Synthetisches Waldrevier')); assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, '1');
});

test('Ambiguous duplicate own copies disable official adoption and retain guidance to the explicit own selector', async t => {
  const proof = catalogue().entries[0].boundarySource, h = await ready(t, { territories: [own({ boundarySource: proof }), own({ id: 'another', boundarySource: proof })] }); const row = exactButton(h.container, openLabel('Synthetisches Waldrevier')); assert.equal(row.disabled, true); assert.match(row.textContent, /Mehrere eigene Kopien/); await h.act(() => nativeProps(row).onClick()); assert.equal(h.chosen.length, 0);
});

test('A late old catalogue cannot read its body or show names after the current source was replaced', async t => {
  const h = await fixture(t), first = h.requests.at(-1); const region = h.container.querySelector('select[aria-label="Region wählen"]'); assert.ok(region); const options = [...region.options].filter(node => !node.disabled && node.value !== region.value); assert.ok(options.length); await h.act(() => nativeProps(region).onChange({ target: { value: options[0].value } }));
  let reads = 0; await h.act(() => first.resolve({ ok: true, status: 200, headers: new Headers({ 'Content-Type': 'application/json' }), get body() { return null; }, async text() { reads++; return JSON.stringify(catalogue()); } })); assert.equal(reads, 0); assert.doesNotMatch(h.container.textContent, /Synthetisches Waldrevier/); assert.equal(h.chosen.length, 0);
});

for (const [name, mutate] of [['wrong-account', value => { value.accountKey = B; }], ['forged feature proof', value => { value.entries[0].boundarySource.featureId = '2'; }], ['forged source URL', value => { value.source = { ...value.source, url: 'https://evil.invalid' }; }]]) test(`A ${name} dataset never reveals selectable official territories`, async t => {
  const h = await fixture(t), body = structuredClone(catalogue()); mutate(body); await h.reply(h.requests.at(-1), body); assert.equal([...h.container.querySelectorAll('button')].some(node => node.getAttribute('aria-label') === openLabel('Synthetisches Waldrevier')), false); assert.equal(h.chosen.length, 0);
});

test('A long original name requires a deliberate local account name and preserves the original source record', async t => {
  const name = 'Synthetischer Originalname '.repeat(4).trim(), body = catalogue({ rows: [{ id: '4', name, kind: 'territory', status: 'ready' }] }), h = await ready(t, {}, body); await h.click(openLabel(name)); assert.equal(h.chosen.length, 0); const field = h.container.querySelector('input[aria-label="Name im Revierkonto"]') || [...h.container.querySelectorAll('label')].find(node => node.textContent.includes('Name im Revierkonto'))?.querySelector('input'); assert.ok(field); assert.equal(field.maxLength, 80);
  await h.act(() => nativeProps(field).onChange({ target: { value: 'Meine kurze Bezeichnung' } })); await h.click('Revier öffnen'); assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].name, 'Meine kurze Bezeichnung'); assert.equal(h.chosen[0].entry.name, name); assert.deepEqual(h.chosen[0].entry.boundarySource, body.entries[0].boundarySource);
});

function mainPrefix() {
  const file = path.join(__dirname, 'test-revier-ui-dom.cjs'), original = fs.readFileSync(file, 'utf8'), end = original.indexOf('\ntest('); assert.ok(end > 0);
  const old = 'assert.ok(url === \'/api/account/revier\' || url.startsWith(\'/api/revier/updates?\'), `No unexpected HTTP/provider request: ${url}`);';
  assert.equal(original.slice(0, end).split(old).length, 2, 'One exact shared-fixture allowlist extension');
  const extension = 'const quickBoundary = url.startsWith(\'/api/revier/boundaries?\'); if (quickBoundary) { const parsed = new URL(url, \'https://example.invalid\'); assert.deepEqual([...parsed.searchParams.keys()].sort(), [\'country\', \'mode\', \'region\']); assert.equal(parsed.searchParams.get(\'mode\'), \'map\'); } assert.ok(url === \'/api/account/revier\' || url.startsWith(\'/api/revier/updates?\') || quickBoundary, `No unexpected HTTP/provider request: ${url}`);';
  const setup = original.slice(0, end).replace(old, extension);
  assert.equal(setup.split('const overrides = {').length, 2, 'Inject only fixture data into the shared main loader');
  const module = { exports: {} }; new Function('require','module','exports','__dirname','zhFixture', setup.replace('const overrides = {', 'const overrides = { ...zhFixture,') + '\nmodule.exports={fixture,settings,dto,A};')(createRequire(file), module, module.exports, __dirname, zhFixture); return module.exports;
}
const { fixture: mainFixture, settings: mainSettings, dto } = mainPrefix();
const topSelector = h => { const select = h.container.querySelector('select[aria-label="Revier auswählen"]'); assert.ok(select); return select; };
const puts = h => h.calls.filter(call => call.options.method === 'PUT');
async function readyMain(t, value = mainSettings()) { const h = await mainFixture(t, { query: { revier: 'wald', q: 'retain', filter: 'kept' } }); await h.ready(value); await h.sources(); return h; }
async function chooseTop(h, value) { await h.act(() => { const select = topSelector(h); select.value = value; select.dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); }); }
async function commit(h, navigation) { assert.ok(navigation); await h.act(() => navigation.resolve(true)); await h.route(navigation.href.query); }
async function quickMain(t, value = mainSettings()) { const h = await readyMain(t, value); await chooseTop(h, ':choose'); assert.equal(h.navigations.length, 1); const target = h.navigations[0]; assert.equal(target.href.query.ansicht, 'auswahl'); assert.equal(target.href.query.revier, 'wald'); assert.equal(target.href.query.q, 'retain'); assert.equal(target.href.query.filter, 'kept'); assert.equal(puts(h).length, 0); assert.equal(topSelector(h).value, 'wald'); await commit(h, target); const request = h.calls.filter(row => row.url.startsWith('/api/revier/boundaries?')).at(-1); assert.ok(request); await h.respond(request, catalogue()); return h; }

test('The direct top choice opens the one chooser page, retaining context and avoiding setup or automatic save', async t => {
  const h = await quickMain(t); assert.ok(heading(h.container)); assert.equal(h.container.querySelectorAll('button').length > 0, true); assert.equal(Boolean(h.container.querySelector('[data-revier-map][data-map-selection-preview="false"]')), false); assert.equal(h.container.querySelectorAll('[data-revier-map][data-map-selection-preview="true"]').length, 1); assert.equal(Boolean(h.container.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]')), false); assert.equal(h.container.textContent.includes('Revier zum Entwurf hinzufügen'), false); assert.equal(puts(h).length, 0); assert.equal(topSelector(h).value, 'wald');
});

test('Opening an official territory appends only a local copy, commits the map selection, and preserves original private data', async t => {
  const value = mainSettings(); value.territories[0].facilities = [{ id: 'old-seat', name: 'Original private seat', type: 'hochsitz', position: [8,47], note: 'Private facility remains' }]; value.territories[0].observations = [{ id: 'old-observation', species: 'Synthetic roe', count: 2, observedAt: '2026-12-06T07:00:00.000Z', position: [8,47], note: 'Private sighting remains' }]; const before = structuredClone(value), h = await quickMain(t, value), normalizedBefore = h.core.normalizeRevierSettings(value);
  await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); const navigation = h.navigations.at(-1); assert.equal(h.navigations.length, 2); assert.equal(navigation.href.query.ansicht, undefined); assert.notEqual(navigation.href.query.revier, 'wald'); assert.equal(topSelector(h).value, 'wald'); assert.ok(heading(h.container)); assert.equal(puts(h).length, 0); const newId = navigation.href.query.revier; await commit(h, navigation); assert.equal(topSelector(h).value, newId); assert.ok(h.container.querySelector('[data-revier-map]'));
  await h.act(() => nativeProps(exactButton(h.container, 'Im Konto speichern')).onClick()); assert.equal(puts(h).length, 1); const request = puts(h)[0], sent = JSON.parse(request.options.body); assert.equal(sent.territories.length, value.territories.length + 1); assert.deepEqual(sent.territories.filter(row => row.id !== newId), normalizedBefore.territories); const added = sent.territories.find(row => row.id === newId); assert.equal(added.name, 'Synthetisches Waldrevier'); assert.deepEqual(added.boundary, catalogue().entries[0].boundary); assert.deepEqual(added.boundarySource, catalogue().entries[0].boundarySource); assert.deepEqual(added.facilities, []); assert.deepEqual(added.observations, []); assert.deepEqual(sent.channels, normalizedBefore.channels); assert.deepEqual(value, before); await h.respond(request, dto(sent, A, 4));
});

test('An already owned source feature opens its existing territory without overwriting entries or making a duplicate territory', async t => {
  const value = mainSettings(), source = catalogue().entries[0].boundarySource; value.territories[1] = own({ id: 'zweites', name: 'My own custom name', boundary: polygon(8.2), boundarySource: { ...source, changed: true }, facilities: [{ id: 'existing-seat', name: 'Do not replace', type: 'hochsitz', position: [8.2,47], note: '' }] }); const h = await quickMain(t, value); await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); const next = h.navigations.at(-1); assert.equal(next.href.query.revier, 'zweites'); await commit(h, next); assert.equal(topSelector(h).value, 'zweites'); assert.equal([...topSelector(h).options].filter(option => option.value && !option.value.startsWith(':')).length, 2); assert.equal(puts(h).length, 0);
});

test('A refused post-choice navigation retains exactly one accepted draft for retry', async t => {
  const h = await quickMain(t); await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); const first = h.navigations.at(-1), id = first.href.query.revier; await h.act(() => first.resolve(false)); assert.equal(topSelector(h).value, 'wald'); assert.equal([...topSelector(h).options].filter(option => option.value === id).length, 1); assert.ok(heading(h.container)); assert.equal(puts(h).length, 0); await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); const retry = h.navigations.at(-1); assert.equal(retry.href.query.revier, id); assert.equal([...topSelector(h).options].filter(option => option.value === id).length, 1); assert.equal(puts(h).length, 0);
});

test('A refused choice preserves the former default when the user returns to the old map and explicitly saves the retained draft', async t => {
  const h = await quickMain(t); await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); const navigation = h.navigations.at(-1); await h.act(() => navigation.resolve(false)); assert.equal(topSelector(h).value, 'wald'); assert.equal(puts(h).length, 0); await h.act(() => nativeProps(exactButton(h.container, 'Revierauswahl schliessen')).onClick()); const close = h.navigations.at(-1); assert.equal(close.href.query.ansicht, undefined); assert.equal(close.href.query.revier, 'wald'); await commit(h, close); assert.ok(h.container.querySelector('[data-revier-map]')); await h.act(() => nativeProps(exactButton(h.container, 'Im Konto speichern')).onClick()); assert.equal(puts(h).length, 1); const request = puts(h)[0], sent = JSON.parse(request.options.body); assert.equal(sent.activeId, 'wald'); assert.equal(sent.territories.length, 3); await h.respond(request, dto(sent, A, 4));
});

test('The direct chooser respects an existing unaccepted map-entry confirmation and a refused route preserves its input', async t => {
  const h = await readyMain(t); const click = label => h.act(() => exactButton(h.container, label).dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true })));
  if ([...h.container.querySelectorAll('button')].some(node => node.getAttribute('aria-label') === 'Nur Grenzen anzeigen')) await click('Nur Grenzen anzeigen'); await click('Neuen Eintrag auf der Karte anlegen'); await click('Mittelpunkt wählen'); const panel = h.container.querySelector('[data-map-entry-panel]'); assert.ok(panel); const field = panel.querySelector('input[maxlength="80"]'); await h.act(() => nativeProps(field).onChange({ target: { value: 'Keep my unaccepted facility' } }));
  await chooseTop(h, ':choose'); assert.ok(h.container.querySelector('[data-revier-switch-confirm]')); assert.equal(h.navigations.length, 0); await click('Hier bleiben'); assert.equal(field.value, 'Keep my unaccepted facility'); assert.equal(Boolean(h.container.querySelector('[data-revier-switch-confirm]')), false); await chooseTop(h, ':choose'); await click('Offene Eingaben verwerfen und wechseln'); assert.equal(h.navigations.length, 1); assert.equal(h.navigations[0].href.query.ansicht, 'auswahl'); await h.act(() => h.navigations[0].resolve(false)); assert.equal(panel.isConnected, true); assert.equal(field.value, 'Keep my unaccepted facility'); assert.equal(puts(h).length, 0);
});

test('The direct chooser is a genuine browser-history step and Back restores the original map', async t => {
  const h = await readyMain(t), original = h.router.asPath; await chooseTop(h, ':choose'); const navigation = h.navigations[0]; await h.act(() => navigation.resolve(true)); const url = navigation.href.pathname + '?' + new URLSearchParams(navigation.href.query); h.dom.window.history.pushState({}, '', url); await h.route(navigation.href.query); assert.ok(heading(h.container));
  await new Promise(resolve => { h.dom.window.addEventListener('popstate', resolve, { once: true }); h.dom.window.history.back(); }); assert.equal(h.dom.window.location.pathname + h.dom.window.location.search, original); await h.route(Object.fromEntries(new URLSearchParams(h.dom.window.location.search))); assert.ok(h.container.querySelector('[data-revier-map]')); assert.equal(topSelector(h).value, 'wald'); assert.equal(puts(h).length, 0);
});

const regionPicker = h => h.container.querySelector('select[aria-label="Region wählen"]');
const selectOwn = (h, value) => h.act(() => {
  const select = regionPicker(h);
  select.value = 'own:' + value;
  select.dispatchEvent(new h.dom.window.Event('change', { bubbles: true }));
});

test('Own choices share one region picker, distinguish duplicates and reject stale options while loading or disabled', async t => {
  const a = own(), b = own({ id: 'zweites' }), c = own({ id: 'drittes', region: 'SG' });
  const picked = [];
  const h = await fixture(t, { territories: [a,b,c], onSelectOwn(item) { picked.push(item); return true; } });
  const picker = regionPicker(h), group = picker.querySelector('optgroup');
  assert.equal(group.label, 'Meine Reviere');
  assert.equal(h.container.querySelectorAll('header select').length, 1);
  assert.deepEqual([...group.children].map(option => option.textContent), [
    'Saved synthetic forest · CH–ZH · 1', 'Saved synthetic forest · CH–ZH · 2', 'Saved synthetic forest · CH–SG',
  ]);
  const before = h.requests.length;
  const change = nativeProps(picker).onChange;
  const retained = () => change({ target: { value: 'own:zweites' } });
  await h.act(() => change({ target: { value: 'own:unknown' } }));
  await h.render({ disabled: true });
  await h.act(retained);
  await h.render({ disabled: false, territories: [c, b] });
  await h.act(retained);
  assert.deepEqual(picked, []);
  await selectOwn(h, b.id);
  assert.equal(picked[0], b);
  assert.equal(h.chosen.length + h.created.length + h.cancelled.length, 0);
  assert.ok(h.requests.slice(before).every(request => !/own:|zweites|Saved/.test(request.url)));
  const after = nativeProps(regionPicker(h)).onChange;
  await h.unmount();
  await h.act(() => after({ target: { value: 'own:drittes' } }));
  assert.equal(picked.length, 1);
});

test('Choosing an existing territory in preview can retry after refusal, waits for URL commit and never saves a copy', async t => {
  const h = await quickMain(t);
  const change = () => nativeProps(regionPicker(h)).onChange({ target: { value: 'own:zweites' } });
  await h.act(() => { change(); change(); });
  assert.equal(h.navigations.length, 2);
  assert.equal(topSelector(h).value, 'wald');
  await h.act(() => h.navigations[1].resolve(false));
  assert.equal(regionPicker(h).disabled, false);
  assert.match(h.container.textContent, /konnte nicht geöffnet/);
  await selectOwn(h, 'zweites');
  const job = h.navigations.at(-1);
  assert.equal(job.href.query.revier, 'zweites');
  assert.equal(job.href.query.q, 'retain');
  assert.equal(job.href.query.filter, 'kept');
  assert.equal(job.href.query.ansicht, undefined);
  await h.act(() => job.resolve(true));
  assert.equal(topSelector(h).value, 'wald');
  assert.equal(regionPicker(h).disabled, true);
  await h.act(change);
  assert.equal(h.navigations.length, 3);
  await h.route(job.href.query);
  assert.equal(regionPicker(h), null);
  assert.equal(topSelector(h).value, 'zweites');
  assert.equal(topSelector(h).querySelectorAll('option[value="zweites"]').length, 1);
  assert.equal(puts(h).length, 0);
});

test('An empty account can use the direct-choice page without a second setup form and only commits its first selected map after push', async t => {
  const h = await mainFixture(t, { query: { ansicht: 'auswahl' } }), value = { version: 1, territories: [], activeId: null, channels: { email: false, push: false } }; await h.ready(value); assert.ok(heading(h.container)); assert.equal(h.container.textContent.includes('Revier zum Entwurf hinzufügen'), false); assert.equal(h.container.querySelectorAll('form').length, 0); const region = h.container.querySelector('select[aria-label="Region wählen"]'); assert.ok(region); await h.act(() => nativeProps(region).onChange({ target: { value: sources.getRevierBoundarySource('CH','ZH').id } })); const request = h.calls.filter(row => row.url.startsWith('/api/revier/boundaries?')).at(-1); assert.ok(request); await h.respond(request, catalogue()); await h.act(() => nativeProps(exactButton(h.container, openLabel('Synthetisches Waldrevier'))).onClick()); assert.equal(h.navigations.length, 1); assert.equal(puts(h).length, 0); const navigation = h.navigations[0], id = navigation.href.query.revier; assert.match(id, /^[a-f0-9-]{36}$/); assert.ok(heading(h.container)); await commit(h, navigation); assert.equal(topSelector(h).value, id); assert.ok(h.container.querySelector('[data-revier-map]')); assert.equal(puts(h).length, 0);
});

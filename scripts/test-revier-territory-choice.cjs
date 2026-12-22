// Real ReactDOM/native select events with isolated account/router/file doubles.
// These cases make no real account, provider, GPS or storage requests.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { local } = require('./helpers/project-module.cjs'), React = local('react');
const file = path.join(__dirname, 'test-revier-ui-dom.cjs'), source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest('), fixtureModule = { exports: {} };
assert.ok(end > 0 && !source.slice(0, end).includes('\ntest('));
new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports={fixture,settings,dto,A};')(createRequire(file), fixtureModule, fixtureModule.exports, __dirname);
const { fixture, settings, dto, A } = fixtureModule.exports;
const ADD = ':add', CONTEXT = { revier: 'wald', q: 'retained choice context', filter: 'kept' };
const puts = h => h.calls.filter(call => call.options.method === 'PUT');
const selector = h => { const nodes = h.container.querySelectorAll('select[aria-label="Revier auswählen"]'); assert.equal(nodes.length, 1); return nodes[0]; };
const prompt = h => h.container.querySelector('[data-revier-switch-confirm]');
const button = (h, label) => { const nodes = [...h.container.querySelectorAll('button')].filter(node => node.getAttribute('aria-label') === label || node.textContent.trim() === label); assert.equal(nodes.length, 1, label); return nodes[0]; };
const click = (h, label) => h.act(() => button(h, label).dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true, cancelable: true })));
const choose = (h, value = ADD) => h.act(() => { const node = selector(h); node.value = value; node.dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); });
const confirm = h => click(h, 'Offene Eingaben verwerfen und wechseln');
function one() { const value = settings(); value.territories = value.territories.slice(0, 1); value.territories[0].name = 'Synthetic Valens'; return value; }
async function ready(t, { value = one(), query = CONTEXT, sources = true } = {}) { const h = await fixture(t, { query }); await h.ready(value); if (sources) await h.sources(); h.initial = structuredClone(value); return h; }
function assertDestination(h, navigation, view = 'einrichten', id = 'wald') { assert.ok(navigation); assert.equal(navigation.href.pathname, '/mein-revier'); assert.equal(navigation.href.query.revier, id); assert.equal(navigation.href.query.ansicht, view === 'karte' ? undefined : view); assert.equal(navigation.href.query.q, h.router.query.q); assert.equal(navigation.href.query.filter, h.router.query.filter); assert.equal(navigation.options.shallow, true); assert.equal(navigation.options.scroll, false); }
async function commit(h, navigation) { await h.act(() => navigation.resolve(true)); const url = navigation.href.pathname + '?' + new URLSearchParams(navigation.href.query); h.dom.window.history.pushState({}, '', url); await h.route(navigation.href.query); }
async function activate(h) { if (h.container.querySelector('button[aria-label="Nur Grenzen anzeigen"]')) await click(h, 'Nur Grenzen anzeigen'); }
async function entry(h, name = 'Unaccepted local entry') { await activate(h); await click(h, 'Neuen Eintrag auf der Karte anlegen'); await click(h, 'Mittelpunkt wählen'); const panel = h.container.querySelector('[data-map-entry-panel]'); assert.ok(panel); await h.act(() => h.nativeProps(panel.querySelector('input[maxlength="80"]')).onChange({ target: { value: name } })); return panel; }
async function boundary(h) { await activate(h); await click(h, 'Kartenwerkzeuge'); await click(h, 'Reviergrenze verwalten'); const node = h.container.querySelector('details.boundaryTools[open]'); assert.ok(node); return node; }
async function preview(h, input, name, x = 8) { const text = JSON.stringify({ type: 'Polygon', coordinates: [[[x,47],[x+.01,47],[x+.01,47.01],[x,47.01],[x,47]]] }); await React.act(async () => h.nativeProps(input).onChange({ target: { value: 'synthetic', files: [{ name, size: text.length, text: async () => text }] } })); }

test('One saved territory has a real additional choice and native change opens only the existing setup route', async t => {
  const h = await ready(t), select = selector(h), option = select.querySelector('option[value=":add"]'); assert.ok(option); assert.equal(option.textContent, '＋ Weiteres Revier'); assert.equal(option.disabled, false); assert.equal(select.disabled, false);
  const quick = select.querySelector('option[value=":choose"]'); assert.ok(quick); assert.equal(quick.textContent, 'Anderes Revier wählen'); assert.equal(quick.disabled, false);
  assert.deepEqual([...select.options].map(node => node.value).filter(value => value !== ':choose'), ['', 'wald', ADD]); const host = h.container.querySelector('[data-revier-map]');
  await choose(h); assert.equal(h.navigations.length, 1); assertDestination(h, h.navigations[0]); assert.equal(selector(h).value, 'wald'); assert.equal(selector(h).disabled, true); assert.equal(Boolean(prompt(h)), false); assert.equal(h.container.querySelector('[data-revier-map]') === host, true); assert.equal(puts(h).length, 0);
  await h.act(() => h.navigations[0].resolve(true)); assert.equal(h.container.querySelector('[data-revier-map]') === host, true, 'Acceptance alone does not commit a new page'); assert.equal(selector(h).value, 'wald');
  await h.route(h.navigations[0].href.query); assert.equal(Boolean(h.container.querySelector('[data-revier-map]')), false); assert.equal(selector(h).value, 'wald'); assert.ok(button(h, 'Revier zum Entwurf hinzufügen')); assert.equal(h.container.querySelectorAll('input[maxlength="80"]').length, 2, 'Existing setup keeps both the new-name field and current-name management'); assert.equal(puts(h).length, 0);
});

test('The additional-choice setup is one history entry and genuine Back restores the original map and context', async t => {
  const h = await ready(t), address = h.router.asPath; await choose(h); await commit(h, h.navigations[0]); assert.equal(Boolean(h.container.querySelector('[data-revier-map]')), false);
  await new Promise(resolve => { h.dom.window.addEventListener('popstate', resolve, { once: true }); h.dom.window.history.back(); }); assert.equal(h.dom.window.location.pathname + h.dom.window.location.search, address); await h.route(Object.fromEntries(new URLSearchParams(h.dom.window.location.search))); assert.ok(h.container.querySelector('[data-revier-map]')); assert.equal(selector(h).value, 'wald'); assert.equal(puts(h).length, 0);
});

for (const rejection of ['false', 'throw']) test('A ' + rejection + ' setup navigation retains the map, selection and retry', async t => {
  const h = await ready(t), held = h.nativeProps(selector(h)).onChange, host = h.container.querySelector('[data-revier-map]'); await choose(h);
  let reads = 0; await h.act(() => held({ get target() { reads++; throw Error('No busy event reads'); } })); assert.equal(reads, 0); assert.equal(h.navigations.length, 1);
  await h.act(() => rejection === 'false' ? h.navigations[0].resolve(false) : h.navigations[0].reject(new Error('Synthetic refused navigation'))); assert.equal(h.container.querySelector('[data-revier-map]') === host, true); assert.equal(selector(h).value, 'wald'); assert.equal(selector(h).disabled, false); assert.match(h.container.textContent, /nicht geöffnet/); await choose(h); assert.equal(h.navigations.length, 2); assertDestination(h, h.navigations[1]); assert.equal(puts(h).length, 0);
});

test('Existing own choices keep their original view and current-choice/setup duplicates are no-ops', async t => {
  const h = await ready(t, { value: settings() }); await choose(h, 'wald'); assert.equal(h.navigations.length, 0); await choose(h, 'zweites'); assertDestination(h, h.navigations[0], 'karte', 'zweites'); await h.act(() => h.navigations[0].resolve(false));
  await choose(h); await commit(h, h.navigations[1]); await choose(h); assert.equal(h.navigations.length, 2, 'Opening the already current setup is a no-op'); assert.equal(puts(h).length, 0);
});

test('Ten territories disable only adding; a retained forged add is rejected and an existing territory still opens', async t => {
  const value = settings(); while (value.territories.length < 10) value.territories.push({ ...value.territories[1], id: 'extra-' + value.territories.length }); const h = await ready(t, { value });
  assert.equal(selector(h).querySelector('option[value=":add"]').disabled, true); const held = h.nativeProps(selector(h)).onChange; await h.act(() => held({ target: { value: ADD } })); assert.equal(h.navigations.length, 0); await choose(h, 'zweites'); assertDestination(h, h.navigations[0], 'karte', 'zweites'); assert.equal(puts(h).length, 0);
});

for (const transition of ['raw-address', 'committed-origin', 'logout', 'unmount']) test('A retained add choice cannot read its event after ' + transition, async t => {
  const h = await ready(t), held = h.nativeProps(selector(h)).onChange;
  if (transition === 'raw-address') h.dom.window.history.replaceState({}, '', h.router.asPath + '#different');
  else if (transition === 'committed-origin') await h.route({ ...CONTEXT, q: 'new context' }, () => held({ target: { value: ADD } }));
  else if (transition === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  let reads = 0; await h.act(() => held({ get currentTarget() { reads++; throw Error('Retired event must not be read'); }, get target() { reads++; throw Error('Retired event must not be read'); } })); assert.equal(reads, 0); assert.equal(h.navigations.length, 0); assert.equal(puts(h).length, 0);
});

test('A pending account save blocks add before React commits and the draft survives a refused save', async t => {
  const h = await ready(t), panel = await entry(h, 'Accepted facility'); await h.act(() => h.nativeProps(panel.querySelector('form')).onSubmit({ preventDefault() {} })); const held = h.nativeProps(selector(h)).onChange;
  await h.act(() => { h.nativeProps(button(h, 'Im Konto speichern')).onClick(); held({ get target() { throw Error('No reads while saving'); } }); }); assert.equal(puts(h).length, 1); assert.equal(h.navigations.length, 0); assert.equal(selector(h).disabled, true);
  await h.respond(puts(h)[0], { message: 'Synthetic retained draft' }, 503); assert.equal(selector(h).disabled, false); await choose(h); assertDestination(h, h.navigations[0]); assert.match(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(puts(h).length, 1);
});

test('Opening setup from an unaccepted entry confirms the view change despite the same current territory', async t => {
  const h = await ready(t), panel = await entry(h); await choose(h); assert.ok(prompt(h)); assert.match(prompt(h).textContent, /Weiteres Revier einrichten/); assert.equal(h.navigations.length, 0);
  await click(h, 'Hier bleiben'); assert.equal(Boolean(prompt(h)), false); assert.equal(panel.querySelector('input[maxlength="80"]').value, 'Unaccepted local entry'); await choose(h); await confirm(h); assertDestination(h, h.navigations[0]); assert.ok(prompt(h)); assert.equal(button(h, 'Hier bleiben').disabled, true);
  await h.act(() => h.navigations[0].resolve(false)); assert.equal(panel.isConnected, true); assert.ok(prompt(h)); assert.equal(panel.querySelector('input[maxlength="80"]').value, 'Unaccepted local entry'); await confirm(h); await commit(h, h.navigations[1]); assert.equal(Boolean(h.container.querySelector('[data-map-entry-panel]')), false); assert.equal(Boolean(prompt(h)), false); assert.equal(selector(h).value, 'wald'); assert.equal(puts(h).length, 0);
});

test('Add and existing-territory confirmations cannot borrow each other’s target or cancellation', async t => {
  const h = await ready(t, { value: settings() }), panel = await entry(h); await choose(h); const oldConfirm = h.nativeProps(button(h, 'Offene Eingaben verwerfen und wechseln')).onClick, oldCancel = h.nativeProps(button(h, 'Hier bleiben')).onClick;
  await choose(h, 'zweites'); await h.act(() => { oldConfirm(); oldCancel(); }); assert.match(prompt(h).textContent, /Zweites Revier/); assert.equal(h.navigations.length, 0); await confirm(h); assertDestination(h, h.navigations[0], 'karte', 'zweites'); await h.act(() => h.navigations[0].resolve(false)); assert.equal(panel.isConnected, true); assert.equal(puts(h).length, 0);
});

test('Replacing an import retires its old add prompt; a refused setup switch preserves the current preview', async t => {
  const h = await ready(t), tools = await boundary(h), input = tools.querySelector('input[type="file"]'); assert.ok(input); await preview(h, input, 'first.geojson'); await choose(h); const old = h.nativeProps(button(h, 'Offene Eingaben verwerfen und wechseln')).onClick;
  await preview(h, input, 'second.geojson', 8.1); assert.equal(Boolean(prompt(h)), false); await h.act(() => old()); assert.equal(h.navigations.length, 0); const current = h.container.querySelector('[aria-label="Importvorschau"]'); assert.ok(current); assert.match(current.textContent, /second\.geojson/);
  await choose(h); await confirm(h); await h.act(() => h.navigations[0].resolve(false)); assert.equal(current.isConnected, true); assert.ok(prompt(h)); assert.match(current.textContent, /second\.geojson/); await click(h, 'Hier bleiben'); assert.equal(Boolean(prompt(h)), false); assert.equal(current.isConnected, true); assert.equal(Boolean(h.container.querySelector('path.boundary')), false); assert.equal(puts(h).length, 0);
});

test('A cancelled sketch retires its add prompt and an actual setup commit discards only the confirmed new sketch', async t => {
  const h = await ready(t); async function draw() { await activate(h); await click(h, 'Kartenwerkzeuge'); await click(h, 'Eigene Grenze zeichnen'); const node = h.container.querySelector('svg.sketchOverlay'); assert.ok(node); return node; }
  const first = await draw(); await choose(h); const old = h.nativeProps(button(h, 'Offene Eingaben verwerfen und wechseln')).onClick; await click(h, 'Abbrechen'); assert.equal(Boolean(prompt(h)), false); const second = await draw(); assert.equal(first === second, false); await h.act(() => old()); assert.equal(h.navigations.length, 0);
  await choose(h); await confirm(h); await h.act(() => h.navigations[0].resolve(false)); assert.equal(second.isConnected, true); await confirm(h); await commit(h, h.navigations[1]); assert.equal(Boolean(h.container.querySelector('svg.sketchOverlay')), false); assert.equal(Boolean(prompt(h)), false); assert.equal(puts(h).length, 0);
});

for (const transition of ['raw-address', 'account-rejection', 'unmount']) test('An add confirmation is inert after ' + transition, async t => {
  const h = await ready(t, { sources: false }), sourceCall = h.calls.find(call => call.url.startsWith('/api/revier/updates?')); await entry(h); await choose(h); const yes = h.nativeProps(button(h, 'Offene Eingaben verwerfen und wechseln')).onClick, no = h.nativeProps(button(h, 'Hier bleiben')).onClick;
  if (transition === 'raw-address') h.dom.window.history.replaceState({}, '', h.router.asPath + '#retired');
  else if (transition === 'account-rejection') await h.respond(sourceCall, { message: 'Synthetic account revoked' }, 403);
  else await h.unmount();
  await h.act(() => { yes(); no(); }); assert.equal(h.navigations.length, 0); assert.equal(puts(h).length, 0);
});

async function fillAdd(h) { const form = button(h, 'Revier zum Entwurf hinzufügen').closest('form'), name = form.querySelector('input'), selects = form.querySelectorAll('select'); await h.act(() => h.nativeProps(name).onChange({ target: { value: 'New synthetic territory' } })); await h.act(() => { selects[0].value = 'CH'; selects[0].dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); }); const region = form.querySelectorAll('select')[1]; await h.act(() => { region.value = 'SG'; region.dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); }); return form; }

test('Adding a real territory opens its map after commit and preserves existing records without autosaving', async t => {
  const value = one(); value.territories[0].facilities.push({ id: 'old-seat', name: 'Old saved facility', type: 'hochsitz', position: [8,47], note: 'Kept private note' }); value.territories[0].observations.push({ id: 'old-observation', species: 'Reh', count: 2, position: [8,47], observedAt: '2026-12-05T12:00:00Z', note: 'Kept observation' }); const before = structuredClone(value), h = await ready(t, { value });
  await choose(h); await commit(h, h.navigations[0]); const form = await fillAdd(h); await h.act(() => form.dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }))); assert.equal(h.navigations.length, 2); const next = h.navigations[1], newId = next.href.query.revier; assert.match(newId, /^[0-9a-f-]{36}$/); assert.notEqual(newId, 'wald'); assertDestination(h, next, 'karte', newId); assert.equal(selector(h).value, 'wald'); assert.equal(Boolean(h.container.querySelector('[data-revier-map]')), false); assert.match(h.container.textContent, /Ungespeicherter Entwurf/); assert.equal(puts(h).length, 0);
  await commit(h, next); assert.equal(selector(h).value, newId); assert.ok(h.container.querySelector('[data-revier-map]')); assert.ok([...selector(h).options].some(option => option.value === newId && option.textContent === 'New synthetic territory')); assert.equal(Boolean(h.container.querySelector('button[aria-label="Old saved facility anzeigen"]')), false);
  await choose(h, 'wald'); await commit(h, h.navigations[2]); await h.route({ ...CONTEXT, ansicht: 'einrichtungen' }); assert.match(h.container.textContent, /Old saved facility/); assert.match(h.container.textContent, /Kept private note/); assert.match(h.container.textContent, /Kept observation/); assert.match(h.container.textContent, /Reh/); assert.deepEqual(value, before); assert.equal(puts(h).length, 0);
});

test('A refused post-add map navigation keeps the accepted new draft available without duplicate creation', async t => {
  const h = await ready(t); await choose(h); await commit(h, h.navigations[0]); const form = await fillAdd(h); await h.act(() => form.dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }))); const next = h.navigations[1], id = next.href.query.revier; await h.act(() => next.resolve(false)); assert.equal(selector(h).value, 'wald'); assert.equal([...selector(h).options].filter(option => option.value === id).length, 1); assert.match(h.container.textContent, /Ungespeicherter Entwurf/); await choose(h, id); assertDestination(h, h.navigations[2], 'einrichten', id); assert.equal(puts(h).length, 0);
});

test('A retained add submit cannot create a draft after an uncommitted native address change', async t => {
  const h = await ready(t); await choose(h); await commit(h, h.navigations[0]); const form = await fillAdd(h), old = h.nativeProps(form).onSubmit, count = selector(h).options.length; h.dom.window.history.replaceState({}, '', h.router.asPath + '#new-origin'); await h.act(() => old({ preventDefault() {} })); assert.equal(selector(h).options.length, count); assert.equal(h.navigations.length, 1); assert.equal(puts(h).length, 0); assert.doesNotMatch(h.container.textContent, /Ungespeicherter Entwurf/);
});

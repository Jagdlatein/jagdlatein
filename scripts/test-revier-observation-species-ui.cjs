// Real Main/Canvas/Link lifetimes. Reuse only the existing isolated native DOM
// fixture, adding public page props; no account, provider or browser profile.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader, local } = require('./helpers/project-module.cjs');
const fixtureFile = path.join(__dirname, 'test-revier-map-territory-choice.cjs'), source = fs.readFileSync(fixtureFile, 'utf8'), end = source.indexOf('\ntest('), moduleFixture = { exports: {} };
assert.ok(end > 0);
const prefix = source.slice(0, end), injection = 'React.createElement(Component,main?{}:props)';
assert.equal(prefix.split(injection).length, 2, 'Exactly the existing fixture page-props injection point exists');
new Function('require', 'module', 'exports', prefix.replace(injection, 'React.createElement(Component,main?{observationSpecies:props.observationSpecies}:props)') + '\nmodule.exports={fixture,own,settings,propsOf,puts,deferred,A,B};\n')(createRequire(fixtureFile), moduleFixture, moduleFixture.exports);
const { fixture, own, settings, propsOf, puts, deferred, A, B } = moduleFixture.exports;
const load = createLoader(), species = load('lib/revier-observation-species-server.js').revierObservationSpecies;
const match = load('lib/revier-observation-species.js').createRevierObservationSpeciesMatcher(species);
const point = [8.501, 47.001], stamp = '2026-12-06T16:01:02.345Z';
const sighting = (extra = {}) => ({ id: 'sighting', species: 'reH', count: 2, observedAt: stamp, position: point, note: 'Own unchanged sighting note', ...extra });
const values = () => settings({ territories: [own({ observations: [sighting(), sighting({ id: 'unknown', species: 'Bock', count: 1 })] }), own({ id: 'other', observations: [sighting({ species: 'Wildschwein' })] })] });
const selected = h => h.container.querySelector('[aria-label="Ausgewählte Karteneinträge"]');
const portraitLink = (h, scope = h.container) => { const found = [...scope.querySelectorAll('a')].filter(node => node.title.startsWith('Artenporträt: ')); assert.equal(found.length, 1); return found[0]; };
const held = node => ({ click: propsOf(node).onClick, auxiliary: propsOf(node).onAuxClick });
async function prevented(h, handler) { let blocked = false; await h.act(() => handler({ preventDefault() { blocked = true; }, get target() { throw Error('No event target needed'); } })); return blocked; }
async function nativeAllowed(h, node, type = 'click') {
  let allowed;
  h.dom.window.document.addEventListener(type, event => { allowed = !event.defaultPrevented; event.preventDefault(); }, { once: true });
  await h.act(() => node.dispatchEvent(new h.dom.window.MouseEvent(type, { bubbles: true, cancelable: true, button: type === 'auxclick' ? 1 : 0 })));
  assert.equal(typeof allowed, 'boolean'); return allowed;
}
async function main(t, options = {}) { return fixture(t, { main: true, google: false, query: { ansicht: 'einrichtungen', revier: 'original', q: 'retained' }, value: values(), initial: { observationSpecies: species }, ...options }); }
async function map(t, initial = {}) {
  const area = own({ observations: values().territories[0].observations });
  return fixture(t, { initial: { territory: area, territories: [area], observationSpeciesMatcher: match, ...initial } });
}
async function open(h) { const marker = h.google.markers.find(item => item.position[0] === point[0] && item.position[1] === point[1]); assert.ok(marker); await h.act(() => h.google.onMarker(marker.key)); assert.equal(Boolean(selected(h)), true); return portraitLink(h, selected(h)); }

test('Real sighting list links only an exact existing name, preserving text/count and all private records', async t => {
  const original = values(), before = structuredClone(original), h = await main(t, { value: original }), link = portraitLink(h), calls = h.calls.length;
  assert.equal(link.textContent, 'reH'); assert.equal(link.getAttribute('href'), '/wildkunde/rehwild'); assert.equal(link.title, 'Artenporträt: Rehwild');
  assert.equal(link.closest('.itemTitle').textContent, 'reH · 2'); assert.equal(link.hasAttribute('target'), false);
  const unknown = [...h.container.querySelectorAll('li')].find(node => node.querySelector('.itemTitle')?.textContent === 'Bock · 1');
  assert.ok(unknown); assert.equal(unknown.querySelectorAll('a').length, 0);
  assert.equal(await nativeAllowed(h, link), true); assert.equal(await nativeAllowed(h, link, 'auxclick'), true);
  assert.equal(h.calls.length, calls); assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0); assert.deepEqual(original, before);
});

for (const change of ['raw-query', 'raw-hash', 'mutable-query', 'new-view', 'new-territory', 'logout', 'unmount']) test(`A retained list portrait link is stopped after ${change}`, async t => {
  const h = await main(t), old = held(portraitLink(h));
  if (change === 'raw-query') h.path(h.router.asPath + '&changed=1');
  else if (change === 'raw-hash') h.path(h.router.asPath + '#changed');
  else if (change === 'mutable-query') h.router.query.q = 'unconfirmed';
  else if (change === 'new-view') await h.route({ ansicht: 'planung', revier: 'original' });
  else if (change === 'new-territory') await h.route({ ansicht: 'einrichtungen', revier: 'other' });
  else if (change === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else await h.unmount();
  assert.equal(await prevented(h, old.click), true); assert.equal(await prevented(h, old.auxiliary), true);
  assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0);
});

test('Editing a same-ID sighting retires its link before render; the current record remains linkable', async t => {
  const h = await main(t), old = held(portraitLink(h)), row = portraitLink(h).closest('li');
  const edit = [...row.querySelectorAll('button')].find(node => node.textContent === 'Bearbeiten'); await h.act(() => edit.click());
  const form = h.container.querySelector('#revier-pin-title').closest('section').querySelector('form');
  const note = [...form.querySelectorAll('label')].find(node => node.textContent.startsWith('Kommentar')).querySelector('textarea');
  await h.act(() => propsOf(note).onChange({ target: { value: 'Deliberately updated note' } }));
  let blocked = false;
  await h.act(() => { propsOf(form).onSubmit({ preventDefault() {} }); old.click({ preventDefault() { blocked = true; } }); });
  assert.equal(blocked, true); assert.equal(puts(h).length, 0);
  assert.equal(await nativeAllowed(h, portraitLink(h)), true); assert.match(portraitLink(h).closest('li').textContent, /Deliberately updated note/);
});

test('Pending territory navigation and account Save block retained list links without a new write', async t => {
  const h = await main(t), old = held(portraitLink(h));
  await h.act(() => { propsOf(h.container.querySelector('[aria-label="Revier auswählen"]')).onChange({ target: { value: 'other' } }); });
  assert.equal(h.navigations.length, 1); assert.equal(await prevented(h, old.click), true); assert.equal(await prevented(h, old.auxiliary), true);
  await h.act(() => h.navigations[0].resolve(false)); assert.equal(await nativeAllowed(h, portraitLink(h)), true);
  const row = portraitLink(h).closest('li'), remove = [...row.querySelectorAll('button')].find(node => node.textContent === 'Aus Entwurf entfernen');
  // Make a separate unknown sighting dirty, keeping the known current record.
  const unknown = [...h.container.querySelectorAll('li')].find(node => node.querySelector('.itemTitle')?.textContent === 'Bock · 1');
  assert.ok(remove); await h.act(() => [...unknown.querySelectorAll('button')].find(node => node.textContent === 'Aus Entwurf entfernen').click());
  const current = held(portraitLink(h)); await h.click('Im Konto speichern'); assert.equal(puts(h).length, 1);
  assert.equal(await prevented(h, current.click), true); assert.equal(await prevented(h, current.auxiliary), true); assert.equal(puts(h).length, 1);
});

test('A catalog replacement can remove a link but cannot revive a captured old target', async t => {
  const h = await main(t), old = held(portraitLink(h));
  await h.render({ observationSpecies: [] }, () => old.click({ preventDefault() {} }));
  assert.equal(h.container.querySelectorAll('a[title^="Artenporträt:"]').length, 0);
  assert.equal(await prevented(h, old.click), true); assert.equal(puts(h).length, 0);
  assert.match(h.container.textContent, /reH · 2/);
});

test('Selected map details link only the known observation and keep all metadata outside provider markers', async t => {
  const h = await map(t), link = await open(h), calls = h.calls.length;
  assert.equal(link.textContent, 'reH'); assert.equal(link.getAttribute('href'), '/wildkunde/rehwild'); assert.equal(link.closest('strong').textContent, 'reH · 2');
  assert.equal(selected(h).querySelectorAll('a').length, 1); assert.match(selected(h).textContent, /Bock · 1/);
  assert.equal(await nativeAllowed(h, link), true);
  for (const marker of h.google.markers) { assert.deepEqual(Object.keys(marker).sort(), ['key', 'position', 'role']); assert.doesNotMatch(JSON.stringify(marker), /reH|Bock|wildkunde|Rehwild|Own unchanged/); }
  assert.equal(h.calls.length, calls); assert.equal(puts(h).length, 0); assert.equal(h.navigations.length, 0);
});

for (const change of ['raw-url', 'account', 'scope', 'disabled', 'external-panel', 'logout', 'unmount', 'closed-selection']) test(`Retained map portrait links cannot cross ${change}`, async t => {
  const h = await map(t), old = held(await open(h));
  if (change === 'raw-url') h.path(h.router.asPath + '#changed');
  else if (change === 'account') await h.render({ accountKey: B });
  else if (change === 'scope') await h.render({ scopeKey: {} });
  else if (change === 'disabled') await h.render({ disabled: true });
  else if (change === 'external-panel') await h.render({ externalPanelOpen: true });
  else if (change === 'logout') await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  else if (change === 'closed-selection') await h.click('Karteneinträge schliessen');
  else await h.unmount();
  assert.equal(await prevented(h, old.click), true); assert.equal(await prevented(h, old.auxiliary), true); assert.equal(puts(h).length, 0);
});

test('A same-ID map replacement changes the canonical target and stops both retained native handlers before cleanup', async t => {
  const h = await map(t), old = held(await open(h)), replacement = sighting({ species: 'Wildschwein' }); let blocked = false;
  await h.render({ territory: { ...h.props.territory, observations: [replacement] } }, () => old.click({ preventDefault() { blocked = true; } }));
  assert.equal(blocked, true); assert.equal(await prevented(h, old.auxiliary), true);
  const current = portraitLink(h, selected(h)); assert.equal(current.textContent, 'Wildschwein'); assert.equal(current.title, 'Artenporträt: Schwarzwild');
  assert.equal(current.getAttribute('href'), '/wildkunde/schwarzwild'); assert.equal(await nativeAllowed(h, current), true);
});

test('A pending map entry action blocks portrait links and refusal restores the unchanged current link', async t => {
  const job = deferred(), h = await map(t, { onEditObservation: () => job.promise }), old = held(await open(h));
  await h.click('Sichtung reH bearbeiten'); assert.equal(await prevented(h, old.click), true); assert.equal(await prevented(h, old.auxiliary), true);
  await h.act(() => job.resolve(false)); assert.equal(await nativeAllowed(h, portraitLink(h, selected(h))), true); assert.equal(puts(h).length, 0);
});

for (const [label, guard] of [['false', () => false], ['throwing', () => { throw Error('No current parent'); }], ['nonboolean', () => 'yes'], ['missing', null]]) test(`Latest ${label} map portrait guard stops retained callbacks before passive cleanup`, async t => {
  const h = await map(t), old = held(await open(h)); let blocked = false;
  await h.render({ isObservationSpeciesCurrent: guard }, () => old.click({ preventDefault() { blocked = true; } }));
  assert.equal(blocked, true); assert.equal(await prevented(h, old.auxiliary), true); assert.equal(puts(h).length, 0);
});

test('SSR preserves the real anonymous redirect and private cache boundary without exposing catalog props', () => {
  const headers = new Map(), context = { req: { headers: {} }, res: { setHeader(name, value) { headers.set(name, value); } }, resolvedUrl: '/mein-revier?ansicht=einrichtungen' };
  const page = createLoader()('pages/mein-revier.js'), result = page.getServerSideProps(context);
  assert.deepEqual(result, { redirect: { destination: '/login?next=%2Fmein-revier%3Fansicht%3Deinrichtungen', permanent: false } });
  assert.equal(headers.get('Cache-Control'), 'private, no-store, max-age=0'); assert.equal(Object.hasOwn(result, 'props'), false);
});

test('SSR adds only the exact compact public projection to successful props and forwards other guard decisions intact', () => {
  let decision = { props: { kept: 'Synthetic public page prop' } }, seen;
  const page = createLoader({ '../lib/account-page': { getAccountPageProps(context) { seen = context; return decision; } } })('pages/mein-revier.js'), context = { marker: 'Synthetic context' };
  const result = page.getServerSideProps(context); assert.equal(seen, context); assert.equal(result.props.kept, decision.props.kept); assert.deepEqual(result.props.observationSpecies, species);
  assert.deepEqual(Object.keys(result.props).sort(), ['kept', 'observationSpecies']);
  const element = page.default(result.props); assert.deepEqual(element.props.observationSpecies, species);
  for (const response of [{ redirect: { destination: '/login', permanent: false } }, { notFound: true }]) { decision = response; assert.equal(page.getServerSideProps(context), response); }
  for (const filename of ['lib/revier-observation-species.js', 'components/RevierObservationSpeciesLabel.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', filename), 'utf8'), /european-wildlife|dach-wildlife|account-session|fetch\(/);
});

test('Portrait labels perform no hover or touch prefetch even with the real installed Next router context', async t => {
  const h = await map(t), React = local('react'), mount = h.dom.window.document.createElement('div'); h.dom.window.document.body.appendChild(mount);
  const originalSelf = Object.getOwnPropertyDescriptor(globalThis, 'self'); Object.defineProperty(globalThis, 'self', { configurable: true, value: h.dom.window });
  const root = local('react-dom/client').createRoot(mount), { RouterContext } = local('next/dist/shared/lib/router-context.shared-runtime');
  const Label = createLoader()('components/RevierObservationSpeciesLabel.js').default;
  let prefetches = 0, pushes = 0;
  const router = { pathname: '/mein-revier', asPath: h.router.asPath, prefetch() { prefetches++; return Promise.resolve(); }, push() { pushes++; return Promise.resolve(true); } };
  try {
    await h.act(() => root.render(React.createElement(RouterContext.Provider, { value: router }, React.createElement(Label, { label: 'reH', portrait: match('reH'), isCurrent: () => true }))));
    const link = mount.querySelector('a'); assert.ok(link);
    await h.act(() => { link.dispatchEvent(new h.dom.window.MouseEvent('mouseover', { bubbles: true })); link.dispatchEvent(new h.dom.window.Event('touchstart', { bubbles: true })); });
    assert.equal(prefetches, 0); assert.equal(pushes, 0); assert.equal(link.textContent, 'reH');
  } finally { await h.act(() => root.unmount()); mount.remove(); if (originalSelf) Object.defineProperty(globalThis, 'self', originalSelf); else delete globalThis.self; }
});

test('Removing a label retires native click and auxiliary handlers before parent layout effects and passive cleanup', async t => {
  const h = await map(t), React = local('react'), mount = h.dom.window.document.createElement('div'); h.dom.window.document.body.appendChild(mount);
  const root = local('react-dom/client').createRoot(mount), Label = createLoader()('components/RevierObservationSpeciesLabel.js').default;
  let visible = true, layout;
  function Parent() { React.useLayoutEffect(() => { layout?.(); }); return visible ? React.createElement(Label, { label: 'reH', portrait: match('reH'), isCurrent: () => true }) : null; }
  try {
    await h.act(() => root.render(React.createElement(Parent)));
    const original = held(mount.querySelector('a')); let clickBlocked = false, auxiliaryBlocked = false;
    visible = false; layout = () => { original.click({ preventDefault() { clickBlocked = true; } }); original.auxiliary({ preventDefault() { auxiliaryBlocked = true; } }); };
    await h.act(() => root.render(React.createElement(Parent)));
    assert.equal(clickBlocked, true); assert.equal(auxiliaryBlocked, true); assert.equal(mount.querySelectorAll('a').length, 0);
  } finally { layout = null; await h.act(() => root.unmount()); mount.remove(); }
});

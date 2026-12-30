'use strict';
// Public static metadata only. No provider requests, accounts, stores or geometry.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { swissBoundaryRegions: regions, getSwissBoundaryRegion: get } = load('lib/revier-swiss-regions.js');
const bafu = 'https://www.bafu.admin.ch/de/jagd';

test('All 26 Swiss choices preserve the established examination codes, names and order', () => {
  const swiss = load('lib/exam-profile.js').examCountries.find(country => country.code === 'CH').regions;
  assert.equal(regions.length, 26);
  assert.deepEqual(regions.map(({ code, name }) => ({ code, name })), swiss);
  assert.equal(new Set(regions.map(region => region.code)).size, 26);
});

test('The official system classification keeps nine Revier, sixteen Patent and Geneva separate', () => {
  assert.deepEqual(regions.filter(region => region.system === 'revier').map(region => region.code).sort(), ['AG', 'BL', 'BS', 'LU', 'SG', 'SH', 'SO', 'TG', 'ZH']);
  assert.deepEqual(regions.filter(region => region.system === 'patent').map(region => region.code).sort(), ['AI', 'AR', 'BE', 'FR', 'GL', 'GR', 'JU', 'NE', 'NW', 'OW', 'SZ', 'TI', 'UR', 'VD', 'VS', 'ZG']);
  assert.deepEqual(regions.filter(region => region.system === 'regie').map(region => region.code), ['GE']);
  assert.match(get('GE').note, /ordentliche Jagd ist verboten/);
  assert.match(get('GE').note, /amtliche Wildtierregulation/);
});

test('The compact catalogue is deeply frozen and carries only reviewed public reference metadata', () => {
  assert.ok(Object.isFrozen(regions));
  const keys = ['areaLabel', 'authorityUrl', 'code', 'evidenceUrls', 'gatewayCheckedOn', 'linkStatus', 'mapLabel', 'mapUrl', 'name', 'note', 'system'];
  const statuses = new Set(['official-specific', 'official-portal', 'official-pdf', 'documented-link', 'official-dataset']);
  for (const region of regions) {
    assert.deepEqual(Object.keys(region).sort(), keys);
    assert.ok(Object.isFrozen(region) && Object.isFrozen(region.evidenceUrls));
    assert.throws(() => { region.mapUrl = 'https://example.invalid/'; }, TypeError);
    assert.throws(() => { region.evidenceUrls.push('https://example.invalid/'); }, TypeError);
    assert.equal(region.gatewayCheckedOn, region.code === 'FR' ? '2026-12-30' : '2026-12-01');
    assert.ok(statuses.has(region.linkStatus));
    for (const key of ['name', 'mapLabel', 'areaLabel', 'note']) assert.ok(region[key].trim().length > 0);
    assert.ok(region.evidenceUrls.includes(bafu));
    assert.ok(region.evidenceUrls.includes(region.authorityUrl));
    assert.ok(region.evidenceUrls.includes(region.mapUrl));
    assert.equal(new Set(region.evidenceUrls).size, region.evidenceUrls.length);
    assert.ok(region.evidenceUrls.some(url => new URL(url).hostname !== 'www.bafu.admin.ch'));
    for (const value of [region.authorityUrl, region.mapUrl, ...region.evidenceUrls]) {
      const url = new URL(value);
      assert.equal(url.protocol, 'https:');
      assert.equal(url.username + url.password, '');
    }
  }
});

test('Lookups accept only an exact canton code and never fall through to another area', () => {
  for (const region of regions) assert.strictEqual(get(region.code), region);
  for (const value of [null, undefined, [], {}, true, 0, ['ZH'], ['ZH', 'BE'], 'CH', 'BUND', 'DE', 'NOE', 'zh', ' ZH', 'ZH ', '', 'constructor', '__proto__', 'toString']) assert.equal(get(value), null);
});

test('The existing four cantonal dataset links retain their approved original addresses', () => {
  const sources = load('lib/revier-boundary-sources.js');
  for (const code of ['ZH', 'LU', 'TG', 'SH']) {
    assert.equal(get(code).mapUrl, sources.getRevierBoundarySource('CH', code).url);
    assert.equal(get(code).linkStatus, 'official-dataset');
  }
  // Source availability is owned by that separate registry, not this catalogue.
  for (const region of regions) assert.equal(Object.hasOwn(region, 'available'), false);
});

test('Dates and unfinished source meaning remain visible instead of becoming fresh legal guarantees', () => {
  assert.equal(get('ZG').linkStatus, 'official-pdf');
  assert.match(get('ZG').mapUrl, /Jagdgebietskarte%202020\.pdf$/);
  assert.match(get('ZG').mapLabel, /19\. Mai 2020/);
  assert.match(get('ZG').note, /19\. Mai 2020/);
  assert.match(get('TI').areaLabel, /2021–2026/);
  assert.match(get('TI').note, /keine bestätigte Karte für 2027/);
  assert.match(get('GR').note, /Kartenausdruck nicht rechtsverbindlich/);
  assert.match(get('GR').note, /Grenzbeschrieb und Markierungen/);
  assert.match(get('AI').mapLabel, /«Jagdreviere Kt AI»/);
  assert.match(get('AI').note, /rechtliche Bedeutung.*noch offen/);
  assert.match(get('JU').note, /laufende Neudefinition/);
  assert.match(get('AG').note, /2027–2034/);
  assert.match(get('AG').note, /2019–2026/);
  assert.match(get('AG').note, /2027–2034 gibt es eine eigene Ebene.*Gespeicherte Kopien bleiben erhalten/);
  assert.match(get('AG').note, /Die ältere Ebene wird dadurch nicht zu einer neuen Pachtgrenze/);
  assert.equal(get('SO').areaLabel, 'Jagdreviere und Schongebiete');
  assert.match(get('SO').note, /örtliche Regelung ist gesondert zu prüfen/);
  assert.doesNotMatch(get('SO').note, /pauschales Jagdverbot|Banngebiet/);
});

test('Documented links and general portals are labelled honestly without inventing a verified map', () => {
  assert.equal(get('FR').linkStatus, 'official-specific');
  assert.equal(get('FR').mapUrl, 'https://maps.fr.ch/?portalitems=ef0cb4e17b9b4b24a5d0eb43da3ba7d0&theme=noTheme');
  assert.ok(get('FR').evidenceUrls.includes('https://maps.fr.ch/ags/rest/services/OpenData/Secteurs_de_faune/FeatureServer/0'));
  assert.match(get('FR').note, /vierstelligen Nummern.*Wildsektoren.*keine privaten Pachtreviere/);
  assert.match(get('FR').note, /keine Schutzgebietsregeln/);
  assert.equal(get('SG').mapUrl, 'https://www.geoportal.ch/ktsg/map/537?y=2741051.60&x=1255906.40&scale=10000&rotation=0');
  assert.equal(get('SG').linkStatus, 'official-specific');
  assert.equal(get('SG').mapLabel, 'Amtliche Jagdkarte öffnen');
  assert.match(get('SG').note, /Archivebene vom 19\. August 2024.*144 Jagdgebiete.*44 weitere Gebiete/);
  assert.match(get('SG').note, /10–25 m.*2016–2024.*heutige Pachtgrenzen sind nicht bestätigt/);
  assert.ok(get('SG').evidenceUrls.includes('https://metadata.geo.sg.ch/geo_records/33'));
  assert.ok(get('SG').evidenceUrls.includes('https://www.sg.ch/bauen/geoinformation/gi/geodaten/jr.html'));
  for (const code of ['UR', 'SZ', 'GL', 'BS', 'BL', 'AR']) assert.equal(get(code).linkStatus, 'official-portal');
  assert.match(get('AR').note, /besondere Jagdgrenzenkarte ist hier nicht bestätigt/);
  assert.match(get('BL').note, /Forstreviere.*ersetzen keine Jagdreviergrenzen/);
});

test('Patent and Regie area labels do not manufacture private hunting territories', () => {
  for (const region of regions.filter(region => region.system !== 'revier')) {
    assert.doesNotMatch(region.areaLabel, /Pachtrevier|Jagdreviere/);
    assert.match(region.note, /keine privaten Pachtreviere|keine private Revierpacht|keine Jagdreviere|keine normalen Jagdreviere/);
  }
  assert.equal(new URL(get('GE').mapUrl).searchParams.get('mapresources'), 'NATURE');
  assert.equal(new URL(get('BE').mapUrl).searchParams.get('datatheme'), 'JAGD_FK');
  assert.equal(new URL(get('GR').mapUrl).pathname, '/theme/Wildschutzgebiete');
});

test('Importing and selecting every canton performs no network, storage or location action', () => {
  const previousFetch = global.fetch;
  let calls = 0;
  global.fetch = () => { calls++; throw new Error('No provider request allowed'); };
  try {
    const isolated = createLoader()('lib/revier-swiss-regions.js');
    for (const region of isolated.swissBoundaryRegions) assert.equal(isolated.getSwissBoundaryRegion(region.code).code, region.code);
    assert.equal(calls, 0);
  } finally { global.fetch = previousFetch; }
  const source = fs.readFileSync(path.join(root, 'lib/revier-swiss-regions.js'), 'utf8');
  assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|geolocation|process\.env)\b/);
  assert.doesNotMatch(source, /from ['"][^'"]*(?:server|supabase|boundary-sources)/);
});

const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
const territory = (patch = {}) => Object.freeze({ id: 'synthetic-wald', country: 'CH', region: 'ZH', name: 'Synthetic territory', ...patch });

async function guideFixture(t, initial = {}, sourceOverride) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://example.invalid/mein-revier?ansicht=einrichten#grenzen' });
  const descriptors = new Map(), io = [], beforeUrl = dom.window.location.href, logoutListeners = new Map();
  const nativeAdd = dom.window.addEventListener.bind(dom.window), nativeRemove = dom.window.removeEventListener.bind(dom.window);
  dom.window.addEventListener = (name, listener, ...options) => {
    if (['jagdlatein-logout', 'jagdlatein-account-deleted'].includes(name)) {
      if (!logoutListeners.has(name)) logoutListeners.set(name, new Set());
      logoutListeners.get(name).add(listener);
    }
    return nativeAdd(name, listener, ...options);
  };
  dom.window.removeEventListener = (name, listener, ...options) => { logoutListeners.get(name)?.delete(listener); return nativeRemove(name, listener, ...options); };
  let props = { territory: territory(), accountKey: 'synthetic-account-a', ...initial }, root, disposed = false, closed = false, revision = 0, layoutAction;
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(dom.window, name, { configurable: true, get() { io.push(name); throw new Error('No real or synthetic storage use allowed'); } });
  Object.defineProperty(dom.window.navigator, 'geolocation', { configurable: true, get() { io.push('geolocation'); throw new Error('No location request allowed'); } });
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, MutationObserver: dom.window.MutationObserver, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (...args) => { io.push(args); throw new Error('No HTTP/provider request allowed'); } })) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const overrides = sourceOverride ? { '../lib/revier-boundary-sources': sourceOverride } : {};
  const Component = createLoader(overrides)('components/RevierSwissBoundaryGuide.js').default;
  function Probe({ tick }) { React.useLayoutEffect(() => { layoutAction?.(); }, [tick]); return null; }
  const tree = () => React.createElement(React.StrictMode, {}, React.createElement(Component, props), React.createElement(Probe, { tick: revision }));
  const container = dom.window.document.getElementById('root');
  root = local('react-dom/client').createRoot(container);
  async function unmount() { if (disposed) return; await React.act(async () => root.unmount()); disposed = true; }
  async function close() {
    if (closed) return; closed = true; await unmount(); dom.window.close();
    for (const [name, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
  t.after(close);
  await React.act(async () => root.render(tree()));
  return {
    container, dom, io, beforeUrl, unmount,
    get listenerCount() { return [...logoutListeners.values()].reduce((sum, listeners) => sum + listeners.size, 0); },
    get props() { return props; },
    get select() { return container.querySelector('select'); },
    handler() { return nativeProps(this.select).onChange; },
    async act(fn) { await React.act(async () => fn()); },
    async choose(code) { const select = this.select; await React.act(async () => { select.value = code; select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); }); },
    async render(patch = {}, beforeCleanup) { props = { ...props, ...patch }; layoutAction = beforeCleanup; revision++; await React.act(async () => root.render(tree())); layoutAction = null; },
  };
}

test('The genuine guide DOM offers all 26 choices with closed bottom sources and safe official links', async t => {
  const h = await guideFixture(t);
  assert.equal(h.select.options.length, 26); assert.equal(h.select.value, 'ZH');
  assert.equal(h.container.querySelector('details').open, false);
  assert.equal(h.container.lastElementChild.lastElementChild.tagName, 'DETAILS');
  for (const anchor of h.container.querySelectorAll('a')) {
    assert.equal(new URL(anchor.href).protocol, 'https:');
    assert.equal(anchor.target, '_blank'); assert.equal(anchor.rel, 'noopener noreferrer');
  }
  assert.match(h.container.textContent, /Auswahl hier ändert dein gespeichertes Revier nicht/);
  assert.match(h.container.textContent, /kein neues Prüfdatum/);
  assert.deepEqual(h.io, []);
});

test('Every real select event changes only the reference view, preserving the territory and browser URL', async t => {
  const h = await guideFixture(t), original = h.props.territory;
  for (const region of regions) {
    await h.choose(region.code);
    assert.equal(h.select.value, region.code);
    assert.match(h.container.querySelector('h4').textContent, new RegExp(region.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(h.container.querySelector('a').getAttribute('href'), region.mapUrl);
  }
  assert.strictEqual(h.props.territory, original);
  assert.equal(original.region, 'ZH'); assert.equal(h.dom.window.location.href, h.beforeUrl);
  assert.deepEqual(h.io, []);
});

test('The guide derives inline availability from its independent source registry at render time', async t => {
  let source = null;
  const h = await guideFixture(t, {}, { getRevierBoundarySource: () => source });
  assert.match(h.container.textContent, /noch kein freigegebener Revierdatensatz/);
  source = { partial: true }; await h.render();
  assert.match(h.container.textContent, /Direkt in der Jagdlatein-Karte: Teilabdeckung/);
  source = { partial: false }; await h.render();
  assert.match(h.container.textContent, /Direkt in der Jagdlatein-Karte: datierter amtlicher Datensatz/);
  await h.choose('GE'); assert.doesNotMatch(h.container.textContent, /Direkt in der Jagdlatein-Karte/);
  await h.choose('BE'); assert.doesNotMatch(h.container.textContent, /Direkt in der Jagdlatein-Karte/);
  assert.deepEqual(h.io, []);
});

test('Retained select handlers cannot supersede an already changed local choice in the same task', async t => {
  const h = await guideFixture(t), retained = h.handler();
  await h.act(() => { retained({ target: { value: 'GE' } }); retained({ target: { value: 'BE' } }); });
  assert.equal(h.select.value, 'GE');
  await h.act(() => retained({ target: { value: 'LU' } })); assert.equal(h.select.value, 'GE');
  await h.choose('BE'); assert.equal(h.select.value, 'BE');
});

test('Territory, region, country and account replacements invalidate old handlers before passive cleanup', async t => {
  const h = await guideFixture(t);
  for (const patch of [
    { territory: territory({ id: 'other-territory', region: 'LU' }) },
    { territory: territory({ id: 'other-territory', region: 'TG' }) },
    { accountKey: 'synthetic-account-b' },
    { territory: territory({ country: 'DE', region: 'NW' }) },
  ]) {
    const retained = h.select ? h.handler() : null;
    await h.render(patch, () => retained?.({ target: { value: 'GE' } }));
    if (h.props.territory.country === 'CH') assert.equal(h.select.value, h.props.territory.region);
    else assert.equal(h.container.textContent, '');
  }
  assert.deepEqual(h.io, []);
});

test('Disabled state, missing account and current-origin failure block genuine and retained selection', async t => {
  let current = true;
  const h = await guideFixture(t, { isCurrent: () => current }), retained = h.handler();
  current = false; await h.act(() => retained({ target: { value: 'GE' } })); assert.equal(h.select.value, 'ZH');
  current = true; await h.render({ disabled: true }, () => retained({ target: { value: 'GE' } })); assert.equal(h.select.disabled, true); assert.equal(h.select.value, 'ZH');
  await h.render({ disabled: false, accountKey: null }); assert.equal(h.select.disabled, true);
  await h.act(() => h.handler()({ target: { value: 'GE' } })); assert.equal(h.select.value, 'ZH');
  await h.render({ accountKey: 'synthetic-account-c', isCurrent: () => { throw new Error('Synthetic parent invalid'); } });
  await h.act(() => h.handler()({ target: { value: 'GE' } })); assert.equal(h.select.value, 'ZH');
  assert.deepEqual(h.io, []);
});

test('Invalid and repeated synthetic selections never become a displayed canton', async t => {
  const h = await guideFixture(t);
  for (const value of [undefined, null, '', 'unknown', 'constructor', ['BE'], ['BE', 'GE']]) {
    await h.act(() => h.handler()({ target: { value } })); assert.equal(h.select.value, 'ZH');
  }
  await h.render({ territory: territory({ region: 'unknown' }) }); assert.equal(h.container.textContent, '');
  await h.render({ territory: territory({ country: 'AT', region: 'NOE' }) }); assert.equal(h.container.textContent, '');
  assert.deepEqual(h.io, []);
});

test('Logout and account deletion immediately block retained choices before the parent rerenders', async t => {
  const h = await guideFixture(t);
  for (const name of ['jagdlatein-logout', 'jagdlatein-account-deleted']) {
    await h.render({ accountKey: `synthetic-${name}` }); const retained = h.handler();
    await h.act(() => { h.dom.window.dispatchEvent(new h.dom.window.Event(name)); retained({ target: { value: 'GE' } }); });
    assert.equal(h.select.value, 'ZH');
  }
  assert.deepEqual(h.io, []);
});

test('An actual unmount disables all retained select actions and cleans logout listeners', async t => {
  const h = await guideFixture(t), retained = h.handler();
  assert.equal(h.listenerCount, 2);
  await h.unmount();
  await h.act(() => { retained({ target: { value: 'GE' } }); h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')); });
  assert.equal(h.container.textContent, ''); assert.equal(h.listenerCount, 0); assert.deepEqual(h.io, []);
});

test('A logout remains latched when a territory changes within the same old account', async t => {
  const h = await guideFixture(t);
  await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('jagdlatein-logout')));
  await h.render({ territory: territory({ id: 'other-after-logout', region: 'LU' }) });
  await h.act(() => h.handler()({ target: { value: 'GE' } }));
  assert.equal(h.select.value, 'LU');
  await h.render({ accountKey: 'genuine-new-account-generation' });
  await h.choose('GE'); assert.equal(h.select.value, 'GE');
});

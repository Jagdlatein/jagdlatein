// Real chooser, Canvas, hook and Google adapter under React StrictMode.
// Only the SDK namespace, DOM and HTTP transport are simulated. Images stay
// detached and JSDOM does not load resources.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');

const foreign = Object.freeze({ key: 'unrelated overlay' });
const enable = 'Grenzen laden', disable = 'NLI-Grenzen ausblenden';
const point = { latLng: { lng: () => 14.43, lat: () => 50.083 } };
const reply = () => Response.json({ type: 'FeatureCollection', features: [{
  type: 'Feature', layerName: 'Honitby_hranice', properties: { 'Označení': 'CZ0000000001', 'Název': 'Synthetic test area' },
}] });

async function open(t, { ready = true, region = 'CZ010', territories = [] } = {}) {
  const calls = [], actions = [];
  const h = await fixture(t, {
    componentName: 'components/RevierTerritoryChoice.js',
    initial: { territory: null, territories, onSelectOwn() { actions.push('open'); },
      onChoose() { actions.push('adopt'); }, onCreate() { actions.push('create'); } },
  });
  // The fixture restores fetch and all globals at teardown. Every other
  // request still goes through its isolated, deny-by-default transport.
  const fallback = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    if (!String(url).startsWith('https://gp1.nli.gov.cz/wms_mysl/service.svc/get?')) return fallback(url, options);
    return new Promise(resolve => calls.push({ url, options, resolve }));
  };
  const { sdk, window, container, act } = h;
  sdk.namespace.Size = class Size {
    constructor(width, height) { this.width = width; this.height = height; }
  };
  sdk.namespace.Map = class extends sdk.namespace.Map {
    constructor(host, options) {
      super(host, options);
      this.host = host;
      this.list = [foreign];
      this.overlayMapTypes = {
        getLength: () => this.list.length, getAt: i => this.list[i],
        push: item => this.list.push(item), removeAt: i => this.list.splice(i, 1)[0],
      };
    }
    getHeading() { return 0; }
    setHeading() {}
    getRenderingType() { return 'VECTOR'; }
  };
  const choose = value => act(() => {
    const select = container.querySelector('select[aria-label="Region wählen"]');
    select.value = value;
    assert.equal(select.value, value);
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  const map = () => sdk.maps.at(-1);
  const listener = (name = 'click') => {
    const matches = map().listeners.filter(item => !item.removed && item.name === name);
    assert.equal(matches.length, 1, name);
    return matches[0];
  };
  const overlay = () => {
    assert.equal(map().list.length, 2);
    assert.equal(map().list[0], foreign);
    return map().list[1];
  };
  const tile = layer => layer.getTile({ x: 2212, y: 1387 }, 12, window.document);
  const status = () => container.querySelector('[aria-label="Reviergrenzen Tschechien"]')?.textContent;
  const svgTiles = () => h.images().filter(image => image.getAttribute('href')?.includes('gp1.nli.gov.cz'));
  const background = id => act(() => container.querySelector('[data-map-choice="' + id + '"]').click());
  const zoomIn = () => act(() => { map().setZoom(12); listener('idle').handler(); });
  const tap = (eventPoint = point) => act(() => {
    const handlers = propsOf(map().host);
    const event = { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 240, clientY: 200 };
    handlers.onPointerDownCapture(event);
    handlers.onPointerUpCapture(event);
    listener().handler(eventPoint);
  });
  t.after(() => {
    assert.deepEqual(actions, []);
    assert.equal(h.requests.length, 0);
    assert.equal(sdk.geocodes.length, 0);
    for (const { url, options } of calls) {
      assert.equal(new URL(url).searchParams.get('REQUEST'), 'GetFeatureInfo');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'no-referrer');
    }
  });
  assert.equal(h.scripts().length, 0);
  await choose('region:CZ:' + region);
  if (ready) {
    await h.finish();
    await act();
    assert.deepEqual(map().list, [foreign]);
    assert.equal(svgTiles().length + calls.length, 0);
    assert.ok(h.button(enable));
  }
  return { ...h, calls, map, listener, overlay, tile, status, svgTiles, choose, background, zoomIn, tap };
}

test('Earlier SDK click listeners cannot turn an old tap into a lookup after activation or reactivation', async t => {
  const h = await open(t);
  await h.zoomIn();
  await h.tap();
  const before = h.listener();
  assert.equal(h.calls.length, 0);
  await h.click(enable);
  const first = h.listener(), oldLayer = h.overlay(), image = h.tile(oldLayer);
  assert.equal(before.removed, true);
  assert.equal(image.tagName, 'IMG');
  assert.equal(new URL(image.src).searchParams.get('REQUEST'), 'GetMap');
  const oldError = image.onerror;
  await h.act(() => before.handler(point));
  assert.equal(h.calls.length, 0, 'A tap before activation remains retired');
  await h.tap();
  assert.equal(h.calls.length, 1);
  await h.click(disable);
  assert.equal(first.removed, true);
  assert.deepEqual(h.map().list, [foreign]);
  assert.equal(h.calls[0].options.signal.aborted, true);
  assert.equal(image.hasAttribute('src'), false);
  await h.click(enable);
  assert.notEqual(h.overlay(), oldLayer);
  await h.act(() => {
    first.handler(point);
    oldError();
    h.calls[0].resolve(reply());
  });
  assert.equal(h.calls.length, 1, 'A previous activation cannot start a new lookup');
  assert.equal(h.tile(oldLayer).tagName, 'DIV');
  assert.doesNotMatch(h.status(), /unvollständig|Synthetic test area/);
  await h.tap();
  assert.equal(h.calls.length, 2);
  await h.act(() => h.calls[1].resolve(reply()));
  assert.match(h.status(), /Synthetic test area/);
});

test('An old load button cannot enable a hidden overlay while the maps panel is open or after it closes', async t => {
  const h = await open(t);
  const retained = propsOf(h.button(enable)).onClick;
  await h.click('Kartenebenen');
  assert.equal(h.status(), undefined);
  await h.act(retained);
  assert.deepEqual(h.map().list, [foreign]);
  await h.click('Kartenebenen schliessen');
  await h.act(retained);
  assert.deepEqual(h.map().list, [foreign]);
  assert.equal(h.calls.length + h.svgTiles().length, 0);
  await h.click(enable);
  assert.equal(h.tile(h.overlay()).tagName, 'IMG');
});

test('A Google style change keeps one overlay, SVG takes over when switched off, and a new map restores it', async t => {
  const h = await open(t);
  await h.click(enable);
  const previous = h.map(), overlay = h.overlay();
  assert.equal(previous.options.mapTypeId, 'hybrid');
  await h.click('Kartenebenen');
  await h.background('google-roadmap');
  assert.equal(h.map(), previous);
  assert.equal(h.map().options.mapTypeId, 'roadmap');
  assert.equal(h.overlay(), overlay);
  assert.equal(h.svgTiles().length, 0);
  await h.click('Kartenebenen');
  await h.background('none');
  assert.deepEqual(previous.list, [foreign]);
  assert.equal(h.tile(overlay).tagName, 'DIV');
  assert.ok(h.svgTiles().length > 0);
  assert.equal(h.images().length, h.svgTiles().length);
  await h.click('Kartenebenen');
  await h.background('google-hybrid');
  await h.act();
  assert.notEqual(h.map(), previous);
  assert.equal(h.map().options.mapTypeId, 'hybrid');
  assert.equal(h.svgTiles().length, 0);
  const current = h.overlay();
  await h.click('Ort suchen');
  assert.deepEqual(h.map().list, [foreign]);
  await h.click('Ortssuche schliessen');
  assert.notEqual(h.overlay(), current);
  assert.equal(h.tile(h.overlay()).tagName, 'IMG');
  assert.equal(h.calls.length, 0);
});

test('Changing region during SDK startup never transfers the previous activation', async t => {
  const h = await open(t, { ready: false });
  await h.click(enable);
  const retained = propsOf(h.button(disable)).onClick;
  await h.choose('region:CZ:CZ080');
  await h.finish();
  await h.act(retained);
  assert.equal(h.sdk.maps.length, 1);
  assert.deepEqual(h.map().list, [foreign]);
  assert.ok(h.button(enable));
  assert.equal(h.calls.length, 0);
});

for (const exit of ['region', 'logout', 'account-deleted', 'unmount']) {
  test('Pending lookups, SDK tiles and click handlers retire on ' + exit, async t => {
    const h = await open(t);
    await h.zoomIn();
    await h.click(enable);
    await h.tap();
    assert.equal(h.calls.length, 1);
    const previous = h.map(), layer = h.overlay(), listener = h.listener();
    if (exit === 'region') await h.choose('region:CZ:CZ080');
    else if (exit === 'unmount') await h.unmount();
    else await h.act(() => h.window.dispatchEvent(new h.window.Event('jagdlatein-' + exit)));
    assert.deepEqual(previous.list, [foreign]);
    assert.equal(h.calls[0].options.signal.aborted, true);
    await h.act(() => { listener.handler(point); h.calls[0].resolve(reply()); });
    assert.equal(h.calls.length, 1);
    assert.equal(h.tile(layer).tagName, 'DIV');
    if (exit === 'region') {
      assert.notEqual(h.map(), previous);
      assert.deepEqual(h.map().list, [foreign]);
      assert.doesNotMatch(h.status(), /Synthetic test area/);
    } else assert.equal(h.status(), undefined);
  });
}

test('An SVG tap must start and end in the same active layer within the tap tolerance', async t => {
  const h = await open(t);
  await h.zoomIn();
  await h.click('Kartenebenen');
  await h.background('none');
  const svg = h.container.querySelector('svg.surface');
  assert.ok(svg);
  const event = { currentTarget: svg, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 195, clientY: 320 };
  const down = () => h.act(() => propsOf(svg).onPointerDown(event));
  const up = (offset = 0) => h.act(() => propsOf(svg).onPointerUp({ ...event, clientX: event.clientX + offset }));
  await down();
  await h.click(enable);
  await up();
  assert.equal(h.calls.length, 0);
  await down();
  await h.click(disable);
  await h.click(enable);
  await up();
  assert.equal(h.calls.length, 0);
  await down();
  await up(125);
  assert.equal(h.calls.length, 0, 'A large release delta is a drag even without a pointermove event');
  await down();
  await up(1);
  assert.equal(h.calls.length, 1);
  const oldImage = h.svgTiles()[0], oldError = propsOf(oldImage).onError;
  await h.click('Karte vergrössern');
  assert.equal(h.calls[0].options.signal.aborted, true);
  await h.act(() => oldError({ currentTarget: oldImage }));
  assert.doesNotMatch(h.status(), /unvollständig/);
  const image = h.svgTiles()[0];
  await h.act(() => propsOf(image).onError({ currentTarget: image }));
  assert.match(h.status(), /unvollständig/);
});

// Captured NLI FeatureInfo rows (Honitby_hranice, 30 December 2026).
// Replay at a synthetic camera tap. No request or sample location is reused.
const mixed = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', layerName: 'Honitby_hranice',
      properties: { 'Označení': 'CZ5309110037', 'Název': 'Pardubice - Dubina', 'Výměra (ha)': '961' } },
    { type: 'Feature', layerName: 'Honitby_hranice',
      properties: { 'Označení': 'CZ5309A09041', 'Název': 'nehonební', 'Výměra (ha)': '0' } },
  ],
};
const geoResponse = data => Response.json(data, { headers: { 'Content-Type': 'application/geo+json; charset=utf-8' } });
function visible(root, selector) {
  const node = root.querySelector(selector);
  assert.ok(node, selector);
  assert.equal(node.closest('[hidden], [inert], [aria-hidden="true"], details:not([open])'), null);
  return node;
}

test('Privacy notice precedes activation and one public lookup displays both areas with their separate status', async t => {
  const own = {
    id: 'private-synthetic-id', name: 'private-synthetic-name', country: 'CH', region: 'UR', boundary: null,
    facilities: [{ id: 'private-seat', name: 'private-seat-name', position: [1.123456, 2.654321] }],
    observations: [{ id: 'private-note', species: 'private-species', position: [3.123456, 4.654321] }],
  };
  const before = structuredClone(own);
  const h = await open(t, { region: 'CZ053', territories: [own] });
  assert.equal(h.container.querySelector('option[value="own:private-synthetic-id"]').textContent, own.name);
  const panel = () => visible(h.container, 'aside[aria-label="Reviergrenzen Tschechien"]');
  assert.match(visible(panel(), 'span').textContent, /NLI.*IP.*Kartenausschnitt.*Antippen.*Kartenpunkt/i);
  assert.equal(h.calls.length, 0);
  await h.click(enable);
  await h.zoomIn();
  assert.equal(h.calls.length, 0);
  const { lng, lat } = h.map().center;
  const atCentre = { latLng: { lng: () => lng, lat: () => lat } };
  await h.tap(atCentre);
  assert.equal(h.calls.length, 1);
  const request = h.calls[0];
  assert.match(visible(panel(), '[role="status"]').textContent, /wird gesucht/);
  const { czechInfoUrl } = h.loader('lib/revier-czech-map.js');
  assert.equal(request.url, czechInfoUrl([lng, lat], 12));
  assert.deepEqual(Object.keys(request.options).sort(), ['cache', 'credentials', 'redirect', 'referrerPolicy', 'signal']);
  assert.equal(request.options.cache, 'no-store');
  assert.equal(request.options.redirect, 'error');
  const sent = JSON.stringify([request.url, request.options, h.map().options, h.tile(h.overlay()).src]);
  assert.doesNotMatch(sent, /private-|1\.123456|2\.654321|3\.123456|4\.654321/);
  assert.equal(sent.includes(h.props.accountKey), false);
  assert.equal(h.sdk.layers.some(layer => layer.features.size), false);
  await h.act(() => request.resolve(geoResponse(mixed)));
  const results = visible(panel(), '[role="status"]');
  assert.match(results.textContent, /Mehrere Flächen in der Nähe/);
  const rows = [...results.querySelectorAll('span')];
  assert.equal(rows.length, 2);
  assert.equal(visible(rows[0], 'strong').textContent, 'Pardubice - Dubina');
  assert.match(rows[0].textContent, /CZ5309110037/);
  assert.doesNotMatch(rows[0].textContent, /keine Jagdfläche/);
  assert.equal(visible(rows[1], 'strong').textContent, 'nehonební');
  assert.match(rows[1].textContent, /keine Jagdfläche.*CZ5309A09041/);
  assert.doesNotMatch(results.textContent, /Výměra|961|wird gesucht/);
  assert.equal(results.querySelector('button, a, form'), null);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(own, before);

  await h.tap(atCentre);
  assert.equal(h.calls.length, 2);
  assert.doesNotMatch(panel().textContent, /Dubina|nehonební/);
  await h.act(() => h.calls[1].resolve(geoResponse({ type: 'FeatureCollection', features: [] })));
  assert.match(panel().textContent, /keinen Reviernamen/);
  assert.doesNotMatch(panel().textContent, /Mehrere Flächen|CZ5309/);
});

test('A malformed second feature or unexpected response type never presents a partial result', async t => {
  const h = await open(t);
  await h.click(enable);
  await h.zoomIn();
  const broken = structuredClone(mixed);
  broken.features[1].layerName = 'other';
  for (const body of [geoResponse(broken), new Response(JSON.stringify(mixed), { headers: { 'Content-Type': 'text/html' } })]) {
    await h.tap();
    await h.act(() => h.calls.at(-1).resolve(body));
    assert.match(h.status(), /Revierauskunft gerade nicht verfügbar/);
    assert.doesNotMatch(h.status(), /Dubina|nehonební|CZ5309/);
  }
  await h.tap();
  await h.act(() => h.calls.at(-1).resolve(geoResponse({ ...mixed, features: [mixed.features[1]] })));
  assert.match(h.status(), /nehonební.*keine Jagdfläche.*CZ5309A09041/);
  assert.doesNotMatch(h.status(), /Mehrere Flächen|nicht verfügbar|Dubina/);
});

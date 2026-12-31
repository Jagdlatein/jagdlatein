// Real React/Google adapter. All coordinates are published geometry, never GPS.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fixture, propsOf } = require('./helpers/kaernten-normal-map-fixture-dec12.cjs');
const { root } = require('./helpers/project-module.cjs');
const index = require('../lib/revier-outline-index.json');

async function setup(t, configuration) {
  const blocked = [], calls = [], foreign = {};
  const h = await fixture(t, { componentName: 'components/RevierTerritoryChoice.js', configuration,
    initial: { territory: null, territories: [], onSelectOwn: assert.fail, onChoose: assert.fail, onCreate: assert.fail,
      onSessionInvalid: message => blocked.push(message) } });
  const fallback = globalThis.fetch;
  let mode = 'ok';
  globalThis.fetch = (url, options) => {
    if (!String(url).startsWith('/api/revier/boundaries/regional?')) return fallback(url, options);
    const query = new URL(url, 'https://example.invalid').searchParams;
    const source = query.get('source'), page = Number(query.get('page'));
    assert.ok(Object.hasOwn(index, source) && index[source].pages[page]);
    assert.equal(options.headers['x-jagdlatein-account-generation'], h.props.accountKey);
    const file = path.join(root, 'data/geodata/outlines-v1', source, page + '.json');
    const response = new Response(fs.readFileSync(file), { status: mode === 'deny' ? 403 : 200,
      headers: { 'content-type': 'application/json', 'x-jagdlatein-account-generation': h.props.accountKey } });
    return new Promise(resolve => {
      const job = { source, signal: options.signal, finish: () => resolve(response) };
      calls.push(job);
      if (mode !== 'delay') job.finish();
    });
  };
  const { sdk, window, container, act } = h;
  sdk.namespace.Size = class Size { constructor(width, height) { this.width = width; this.height = height; } };
  sdk.namespace.Map = class extends sdk.namespace.Map {
    constructor(host, options) {
      super(host, options);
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
  const select = (label, value) => act(() => {
    const box = container.querySelector('select[aria-label="' + label + '"]');
    assert.ok(box, label); box.value = String(value);
    assert.equal(box.value, String(value));
    box.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  const region = value => select('Region wählen', value);
  const menu = () => container.querySelector('[aria-label="Grenzlinie anzeigen"]');
  const map = () => sdk.maps.at(-1);
  async function settle(condition) {
    for (let i = 0; i < 150 && !condition(); i++) {
      await new Promise(resolve => setTimeout(resolve, 10));
      await act();
    }
    assert.ok(condition(), container.querySelector('[data-revier-lines]')?.textContent.slice(0, 120));
  }
  return { ...h, menu, select, region, map, settle, blocked, calls, foreign, mode(value) { mode = value; } };
}

test('Region shortcuts, original paths, labelled individual framing, reset and isolation of Google layers', async t => {
  const h = await setup(t);
  await h.region('region:CH:VS');
  await h.finish();
  const target = h.container.querySelector('button[value="lines-ch-vs-5"]');
  assert.ok(target);
  await h.act(() => target.click());
  await h.settle(() => h.menu() && h.map().list.length === 2);
  const map = h.map(), all = map.list[1], initial = map.zoom;
  assert.equal(h.menu().options.length, 28);
  assert.match(h.container.querySelector('[data-revier-lines]').textContent, /Staat Wallis.*CC BY-SA 4.0/);
  const saved = propsOf(h.menu()).onChange;
  await h.select('Grenzlinie anzeigen', 0);
  assert.equal(map.list.length, 2);
  assert.notEqual(map.list[1], all);
  assert.ok(map.zoom > initial);
  await h.act(() => h.button('Region anzeigen').click());
  assert.equal(h.menu().value, '-1');
  assert.equal(map.zoom, initial);
  assert.equal(h.calls.length, 1);
  await h.region('lines-cz-pardubice');
  await h.settle(() => h.menu() && h.map().list.length === 2);
  assert.equal(h.menu().options.length, 394);
  assert.equal(h.calls.length, 6);
  assert.equal(h.container.querySelector('[aria-label="Reviergrenzen Tschechien"]'), null);
  assert.ok(h.map().center.lng > 15 && h.map().center.lat > 49);
  await h.act(() => saved({ currentTarget: { value: '3' } }));
  assert.equal(h.menu().value, '-1');
  const old = h.map();
  await h.region('region:CZ:CZ053');
  assert.deepEqual(old.list, [h.foreign]);
  assert.ok(h.button('Grenzen laden'));
  assert.equal(h.menu(), null);
  assert.equal(h.created.length + h.requests.length + h.sdk.geocodes.length, 0);
});

test('A late page never replaces another region or survives teardown', async t => {
  const h = await setup(t);
  h.mode('delay');
  await h.region('lines-at-k');
  await h.finish();
  assert.equal(h.menu(), null);
  assert.equal(h.calls.length, 2);
  await h.region('region:AT:T');
  assert.ok(h.calls.every(call => call.signal.aborted));
  await h.act(() => h.calls.forEach(call => call.finish()));
  assert.equal(h.menu(), null);
  assert.deepEqual(h.map().list, [h.foreign]);
  await h.region('lines-de-bb-beelitz');
  await h.unmount();
  assert.ok(h.calls.at(-1).signal.aborted);
  h.calls.at(-1).finish();
});

test('Permission failure blocks partial display, an explicit retry starts again', async t => {
  const h = await setup(t);
  h.mode('deny');
  await h.region('lines-de-nw-pb-jagdbezirke');
  await h.finish();
  await h.settle(() => h.blocked.length);
  assert.equal(h.blocked.length, 1);
  assert.equal(h.menu(), null);
  assert.ok(h.calls.every(call => call.signal.aborted));
  h.mode('ok');
  await h.act(() => h.container.querySelector('[data-revier-lines] button').click());
  await h.settle(() => h.menu());
  assert.equal(h.menu().options.length, 280);
  assert.match(h.container.textContent, /Land NRW - Kreis Paderborn \(2026\)/);
  await h.region('lines-de-nw-pb-befriedete-bezirke');
  await h.settle(() => h.menu());
  assert.equal(h.menu().options.length, 89);
});

test('Without a basemap the same complete paths draw locally and can be isolated', async t => {
  const h = await setup(t, { enabled: 'false' });
  await h.region('lines-ch-so');
  await h.settle(() => h.menu());
  const paths = () => h.container.querySelectorAll('g[data-revier-strokes]');
  assert.equal(paths().length, 2);
  assert.equal(h.menu().options.length, 73);
  await h.select('Grenzlinie anzeigen', 71);
  assert.equal(paths().length, 1);
  assert.equal(paths()[0].getAttribute('data-revier-strokes'), '1');
  assert.doesNotMatch(paths()[0].querySelector('path').getAttribute('d'), /NaN|Infinity/);
  assert.equal(h.sdk.maps.length, 0);
});

test('Mixed areas carry a visible warning and a unique number fits the matching line on Enter', async t => {
  const h = await setup(t, { enabled: 'false' });
  await h.region('lines-ch-so');
  await h.settle(() => h.menu());
  assert.equal([...h.menu().options].filter(o => /Referenz/.test(o.text)).length, 6);
  const search = h.container.querySelector('[aria-label="Grenzlinien filtern"]');
  await h.act(() => {
    Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, 'value').set.call(search, '113 Schongebiet');
    search.dispatchEvent(new h.window.Event('input', { bubbles: true }));
  });
  assert.equal(h.menu().options.length, 3);
  const hit = h.menu().options[2].value;
  await h.act(() => search.dispatchEvent(new h.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  assert.equal(search.value, '');
  assert.equal(h.menu().value, hit);
  assert.equal(h.calls.length, 1);
  assert.equal(h.container.querySelectorAll('[data-revier-strokes="1"]').length, 1);
  await h.region('lines-de-bb-beelitz');
  await h.settle(() => h.menu());
  assert.equal(h.menu().options.length, 2);
  assert.equal(h.container.querySelector('[aria-label="Grenzlinien filtern"]'), null);
});

test('Large local layers paint original paths without materialising SVG on each drag', async t => {
  const h = await setup(t, { enabled: 'false' });
  const ops = { line: 0, move: 0, strokes: 0 };
  h.window.HTMLCanvasElement.prototype.getContext = () => ({
    scale() {}, translate() {}, rotate() {}, beginPath() {}, stroke() { ops.strokes++; },
    lineTo(x, y) { if (Number.isFinite(x) && Number.isFinite(y)) ops.line++; },
    moveTo() { ops.move++; }
  });
  await h.region('lines-at-s-wildregionen');
  await h.settle(() => h.menu());
  assert.ok(h.container.querySelector('[data-revier-line-frame]'));
  assert.equal(h.container.querySelectorAll('g[data-revier-strokes]').length, 0);
  assert.ok(ops.move >= 49 && ops.line >= 143464 - 49 && ops.strokes >= 2);
  await h.region('region:AT:S');
  assert.equal(h.container.querySelector('[data-revier-line-frame]'), null);
});

test('A missing 2D surface returns a blank Google tile, then reports a failure to its live owner', async t => {
  const h = await setup(t);
  await h.region('lines-ch-vs-5');
  await h.finish();
  await h.settle(() => h.menu() && h.map().list.length === 2);
  const map = h.map(), layer = map.list[1];
  await h.act(() => {
    const tile = layer.getTile({ x: 0, y: 0 }, 0, { createElement: tag => ({ tag, style: {}, getContext: () => null }) });
    assert.equal(tile.tag, 'div');
  });
  assert.deepEqual(map.list, [h.foreign]);
});

// Source vertices from lines-ch-so/0.json. No location or real maps request.
const sharedEdge = [7.559814, 47.217275], singleEdge = [7.340417, 47.217574];
const outlineStatus = h => h.container.querySelector('[data-revier-lines] [role="status"]')?.textContent;
const outlineChoices = h => [...h.container.querySelectorAll('[data-revier-lines] button')];
const googleClick = map => map.listeners.find(e => !e.removed && e.name === 'click').handler;
const googleEvent = ([lng, lat]) => ({ latLng: { lat: () => lat, lng: () => lng } });
function linePointer(h, target, type, id, x, y) {
  const event = new h.window.Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { clientX: x, clientY: y, pointerType: 'touch', pointerId: id, isPrimary: id === 1, button: 0 });
  target.dispatchEvent(event);
}
async function solothurnMap(t) {
  const h = await setup(t);
  await h.region('lines-ch-so');
  await h.finish();
  await h.settle(() => h.menu() && h.map()?.list.length === 2);
  const map = h.map(), node = h.container.querySelector('[data-revier-google-map]');
  const press = (point, click = googleClick(map)) => h.act(() => {
    linePointer(h, node, 'pointerdown', 1, 135, 310);
    linePointer(h, node, 'pointerup', 1, 135, 310);
    click(googleEvent(point));
  });
  return { h, map, node, press };
}

test('Actual shared edge offers both roles, unique tap uses pre-idle zoom, retired handlers stay inert', async t => {
  const { h, map, press } = await solothurnMap(t);
  const old = googleClick(map);
  map.zoom = 18;
  await press(sharedEdge);
  assert.deepEqual(outlineChoices(h).map(b => b.textContent), [
    'Alle', '18 · Zuchwil', '113 · Schongebiet Aare Solothurn / Aare Flumenthal · Referenz', '8 · Feldbrunnen',
  ]);
  const staleChoice = propsOf(outlineChoices(h)[1]).onClick;
  await h.act(() => outlineChoices(h)[0].click());
  await h.act(() => staleChoice());
  assert.equal(h.menu().value, '-1');
  await press(singleEdge);
  assert.equal(outlineStatus(h), '1 · Grenchen-Nord');
  await h.act(() => h.button('Region anzeigen').click());
  assert.equal(h.menu().value, '-1');
  await press(singleEdge, old);
  assert.equal(h.menu().value, '-1');
  await h.region('lines-ch-vs-5');
  await h.settle(() => h.menu() && h.menu().options.length === 28);
  await h.act(() => { staleChoice(); old(googleEvent(singleEdge)); });
  assert.equal(h.menu().value, '-1');
  await h.unmount();
  await h.act(() => { staleChoice(); old(googleEvent(singleEdge)); });
});

test('Local SVG rejects end drift without move events and pinch, then picks a rendered stroke', async t => {
  const h = await setup(t, { enabled: 'false' });
  await h.region('lines-ch-vs-5');
  await h.settle(() => h.menu());
  const svg = h.container.querySelector('svg[aria-label^="Grenze und"]');
  const d = svg.querySelector('[data-revier-strokes] path').getAttribute('d');
  const [x, y] = d.match(/M\s*([.\d-]+)[, ]+([.\d-]+)/).slice(1).map(Number);
  const dispatch = (event, id, dx = 0) => linePointer(h, svg, event, id, x + dx, y);
  const start = outlineStatus(h);
  await h.act(() => { dispatch('pointerdown', 1); dispatch('pointerup', 1, 8); });
  assert.equal(outlineStatus(h), start);
  await h.act(() => {
    dispatch('pointerdown', 1); dispatch('pointerdown', 2, 13);
    dispatch('pointerup', 2, 13); dispatch('pointerup', 1);
  });
  assert.equal(outlineStatus(h), start);
  await h.act(() => { dispatch('pointerdown', 1); dispatch('pointerup', 1); });
  assert.match(outlineStatus(h), /Mehrere Linien/);
});

test('Alle restores the full menu even after filtering before a shared-edge tap', async t => {
  const { h, map, press } = await solothurnMap(t);
  const input = h.container.querySelector('[aria-label="Grenzlinien filtern"]');
  await h.act(() => {
    Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, 'value').set.call(input, 'Grenchen');
    input.dispatchEvent(new h.window.Event('input', { bubbles: true }));
  });
  assert.ok(h.menu().options.length < 73);
  map.zoom = 18;
  await press(sharedEdge);
  const all = outlineChoices(h)[0];
  assert.equal(all.textContent, 'Alle');
  await h.act(() => all.click());
  assert.equal(h.menu().options.length, 73);
  assert.equal(h.container.querySelector('[aria-label="Grenzlinien filtern"]').value, '');
});

async function googleContacts(t) {
  const { h, map, node } = await solothurnMap(t);
  node.getBoundingClientRect = () => ({ left: 0, right: 390, top: 0, bottom: 640, width: 390, height: 640 });
  const target = node.firstChild;
  const contact = (x, id = 1) => ({ target, clientX: x, clientY: 310, identifier: id });
  function send(type, list, changed = list) {
    const e = new h.window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(e, {
      touches: { value: list }, changedTouches: { value: changed }, targetTouches: { value: list },
    });
    target.dispatchEvent(e);
  }
  const fire = () => googleClick(map)(googleEvent(singleEdge));
  return { h, map, node, contact, send, fire };
}

test('Google contact with end drift but no touchmove does not select a line on the trailing SDK click', async t => {
  const { h, map, node, contact, send, fire } = await googleContacts(t);
  map.zoom = 18;
  await h.act(() => {
    linePointer(h, node, 'pointerdown', 1, 125, 310);
    send('touchstart', [contact(125)]);
    assert.equal(map.options.gestureHandling, 'none');
    linePointer(h, node, 'pointerup', 1, 134, 310);
    send('touchend', [], [contact(134)]);
    fire();
  });
  assert.equal(h.menu().value, '-1');
});

test('Panning, pinching and cancelling do not pick lines, then the next Google touch can pick', async t => {
  const { h, map, contact, send, fire } = await googleContacts(t);
  const first = contact(125), second = contact(190, 2), moved = contact(152);
  const start = outlineStatus(h);
  await h.act(() => {
    send('touchstart', [first]); send('touchmove', [moved]);
    send('touchend', [], [moved]); fire();
  });
  assert.equal(outlineStatus(h), start);
  await h.act(() => {
    send('touchstart', [first]); send('touchstart', [first, second]); send('touchmove', [moved, second]);
    send('touchend', [moved], [second]); send('touchend', [], [moved]); fire();
  });
  assert.equal(outlineStatus(h), start);
  await h.act(() => { send('touchstart', [first]); send('touchcancel', [], [first]); fire(); });
  assert.equal(outlineStatus(h), start);
  map.zoom = 18;
  await h.act(() => { send('touchstart', [first]); send('touchend', [], [first]); fire(); });
  assert.equal(outlineStatus(h), '1 · Grenchen-Nord');
});

test('Planning outlines stay separate, carry original credits and do not offer territory adoption', async t => {
  const h = await setup(t, { enabled: 'false' });
  for (const [id, n] of [['ch-ju', 267], ['at-ooe', 5], ['at-v-wildregion', 22], ['at-v-wildraum', 5], ['at-v-gamswildzone', 13]]) {
    if (id === 'ch-ju' || id === 'at-ooe') {
      const parent = id === 'ch-ju' ? 'region:CH:JU' : 'region:AT:OOE';
      await h.region(parent);
      const menu = h.container.querySelector('[aria-label="Region wählen"]');
      assert.match(menu.selectedOptions[0].text, /Themenkarten unten/);
      const shortcut = h.container.querySelector('button[value="lines-' + id + '"]');
      assert.ok(shortcut);
      await h.act(() => shortcut.click());
    } else await h.region('lines-' + id);
    await h.settle(() => h.menu() && h.menu().options.length === n + 1);
    const box = h.container.querySelector('[data-revier-lines]');
    assert.match(box.textContent, /Keine Rechtswirkung oder Übernahme/);
    assert.equal(box.querySelectorAll('a:not([rel="noopener noreferrer"])').length, 0);
    if (id === 'ch-ju') {
      assert.match(box.textContent, /© Géodonnées de la République et Canton du Jura/);
      for (const pdf of ['ju-terms.pdf', 'ju-terms-pack.pdf']) {
        assert.ok(box.querySelector('a[href="/geodaten/' + pdf + '"]'));
        assert.equal(fs.readFileSync(path.join(root, 'public/geodaten', pdf)).subarray(0, 5).toString(), '%PDF-');
      }
    }
    if (id === 'at-ooe') assert.match(box.textContent, /Datenquelle: Land Oberösterreich - data\.ooe\.gv\.at.*Nutzungsbedingungen.*BEV GIS-Grid2021/);
    if (id === 'at-v-wildraum') {
      assert.equal([...h.menu().options].filter(o => /^Rotwildraum [1-4]$/.test(o.text)).length, 4);
      assert.match(h.menu().textContent, /Rheintal · gesonderte Fläche/);
    }
    await h.select('Grenzlinie anzeigen', n - 1);
    assert.equal(h.menu().value, String(n - 1));
    assert.doesNotMatch(h.container.textContent, /Als Revier übernehmen|Revier erstellen/);
  }
  assert.equal(h.calls.length, 11);
  // NRW uses named districts in the selector. Even if local district
  // data is unavailable, the external portals must stay reachable.
  const herne = 'de-nw-herne-jagdbezirke-20261230';
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (url, config) => String(url).includes('source=' + herne)
    ? Promise.resolve(new Response('', { status: 503 })) : previousFetch(url, config);
  await h.region(herne);
  for (const county of ['Warendorf', 'Recklinghausen']) {
    const link = h.container.querySelector('a[aria-label="Jagdbezirke ' + county + ' · externe Karte"]');
    assert.match(link.href, /^https:\/\//);
    assert.equal(link.rel, 'noopener noreferrer');
  }
  await h.region('region:AT:T');
  assert.equal(h.container.querySelector('a[aria-label*="externe Karte"]'), null);
});

test('Cham keeps numbers exact on the overview and excludes lookalikes for a blocked place', async t => {
  const h = await setup(t, {enabled: 'false'});
  await h.region('lines-de-by-cham');
  await h.settle(() => h.menu());
  const input = h.container.querySelector('[aria-label="Grenzlinien filtern"]');
  const labels = () => [...h.menu().options].map(o => o.text).filter(s => /^\d+ · /.test(s));
  assert.equal(labels().length, 315);
  assert.equal(labels().filter(s => s.endsWith('nur Linie')).length, 21);
  for (const [query, expected] of [
    ['057', []], ['82', []], ['-11', []], ['01-01', []],
    ['Nr. 011', ['11 · GJR Grafenkirchen - West · nur Linie']],
    ['Berndorf', ['212 · GJR Berndorf · nur Linie']], ['90', ['90 · GJR Oberndorf']],
  ]) {
    await h.act(() => {
      Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, 'value').set.call(input, query);
      input.dispatchEvent(new h.window.Event('input', { bubbles: true }));
    });
    assert.deepEqual(labels(), expected, query);
  }
  await h.region('lines-de-bw-rotwild');
  await h.settle(() => h.menu());
  assert.match(h.container.textContent, /Keine Revier- oder Grundstücksgrenzen/);
  assert.match(h.container.textContent, /FVA, www.fva-bw.de/);
  assert.match(h.menu().textContent, /Schönbuch/);
});

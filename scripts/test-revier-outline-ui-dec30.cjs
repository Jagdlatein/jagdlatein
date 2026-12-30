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

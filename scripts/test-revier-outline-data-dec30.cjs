// Read only the checked-in archive. No account, GPS, tile provider or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader({ './revier-server': { RevierError: class extends Error {} } });
const { outlineSources, readOutlines, validOutline, outlinePaths, attachOutlineTiles, lineColours } = load('lib/revier-outlines.js');
const { selectRegionalPage, readRegionalPage } = load('lib/revier-regional-pages-server.js');
const { regionalTerritoryId, regionalIndex } = load('lib/revier-regional-sources.js');
const { normalizeRevierMapBoundaries } = load('lib/revier-map-boundaries.js');
const { normalizeRevierBoundarySource, normalizeRevierDocumentSource } = load('lib/revier-provenance.js');
const { normalizeRevierSettings, exportRevierKml, EMPTY_REVIER_SETTINGS } = load('lib/revier-core.js');
const dir = path.join(root, 'data/geodata/outlines-v1');
const accountKey = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const generation = 'x-jagdlatein-account-generation';
const viewport = { width: 4096, height: 4096 };
const get = name => outlineSources.find(s => s.id === 'lines-' + name);
const territory = s => ({ id: ':region:' + s.id, country: s.country, region: s.region,
  boundary: null, facilities: [], observations: [] });
const opts = (source, extras) => ({ source, accountKey, signal: new AbortController().signal,
  current: () => true, block: () => assert.fail('unexpected block'), progress() {}, ...extras });
const jsonResponse = (buf, key = accountKey) => new Response(buf, { headers: {
  'content-type': 'application/json; charset=utf-8', 'content-length': String(buf.length), [generation]: key,
} });
const pageFile = (s, i) => path.join(dir, s.id, i + '.json');

// Reviewed page count, objects, secondary objects, rings and positions including closure.
const inventory = {
  'de-by-cham': [7, 315, 21, 333, 218979],
  'de-bw-rotwild': [1, 5, 5, 6, 5436],
  'ch-ju': [4, 267, 267, 267, 157234],
  'at-ooe': [4, 5, 5, 42, 148683],
  'at-v-wildregion': [1, 22, 22, 22, 67020],
  'at-v-wildraum': [1, 5, 5, 5, 50243],
  'at-v-gamswildzone': [1, 13, 13, 13, 5997],
  'de-bb-beelitz': [1, 1, 0, 31, 1667],
  'de-nw-pb-jagdbezirke': [4, 279, 0, 298, 118296],
  'de-nw-pb-befriedete-bezirke': [1, 88, 88, 174, 36024],
  'de-nw-rkn': [1, 140, 0, 142, 37545],
  'de-ni-ammerland': [1, 128, 0, 136, 14174],
  'de-rp-trier': [1, 28, 0, 32, 18120],
  'de-sn-chemnitz': [1, 20, 1, 32, 9360],
  'de-nw-krefeld': [1, 24, 0, 33, 17059],
  'de-nw-kleve': [2, 295, 1, 303, 68403],
  'de-nw-viersen': [2, 138, 5, 141, 62808],
  'cz-pardubice': [5, 393, 0, 415, 201349],
  'ch-vs-5': [1, 27, 27, 29, 15227],
  'ch-vs-0': [1, 17, 17, 17, 10544],
  'ch-vs-9': [1, 6, 6, 6, 3255],
  'ch-vs-2': [1, 12, 12, 12, 3206],
  'ch-vs-3': [1, 16, 16, 16, 3331],
  'ch-sh': [1, 46, 0, 46, 81636],
  'ch-so': [1, 72, 6, 81, 41374],
  'ch-be': [1, 17, 17, 22, 36370],
  'ch-fr': [2, 103, 103, 109, 81616],
  'at-s-wildregionen': [4, 48, 48, 49, 143464],
  'at-v': [6, 503, 0, 506, 310755],
  'at-k': [25, 1815, 83, 1919, 796318],
};

test('Every outline source has a separate archive, credit and reviewed inventory', () => {
  const expected = Object.keys(inventory).map(id => 'lines-' + id).sort();
  assert.deepEqual(outlineSources.map(s => s.id).sort(), expected);
  assert.deepEqual(fs.readdirSync(dir).sort(), expected);
  for (const s of outlineSources) {
    assert.ok(s.credit && s.license && s.date && s.title, s.id);
    assert.match(s.url, /^https:\/\//);
    assert.ok(Object.isFrozen(s));
    assert.equal(regionalIndex(s.id), null);
    assert.deepEqual(fs.readdirSync(path.join(dir, s.id)).sort(), s.pages.map((_, i) => i + '.json').sort());
    assert.throws(() => selectRegionalPage(new URLSearchParams({ source: s.id, page: String(s.pages.length) })));
  }
});

// Real server file selection, length, SHA-256 and stream. Intercept only the HTTP hop.
function localArchive(t, source, signal, pages) {
  const seen = new Set();
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.signal, signal);
    assert.deepEqual(init.headers, { [generation]: accountKey });
    const params = new URL(url, 'https://example.invalid').searchParams;
    const request = selectRegionalPage(params), i = request.ordinal;
    assert.equal(url, '/api/revier/boundaries/regional?source=' + source.id + '&page=' + i);
    assert.equal(request.source, source.id);
    assert.ok(!seen.has(i));
    seen.add(i);
    const body = await readRegionalPage(request, () => assert.ok(!signal.aborted));
    const pin = source.pages[i];
    assert.equal(createHash('sha256').update(body).digest('hex'), pin.sha256);
    assert.equal(body.length, pin.bytes);
    if (pages) pages[i] = JSON.parse(body);
    return jsonResponse(body);
  });
  return seen;
}

// Independent Mercator calculation. Every segment must start and end at
// its archived vertices, including duplicates, holes and 96-edge seams.
function verifyPath(view, kind, rings) {
  const [primary, secondary] = outlinePaths(view, () => [0, 0], 7, viewport);
  assert.equal(kind ? primary : secondary, '');
  const d = kind ? secondary : primary;
  const { west, north } = view.bounds;
  const merc = lat => Math.log(Math.tan((90 + lat) * Math.PI / 360));
  const base = merc(north), scale = 256 * 2 ** 7;
  const token = /([ML])(-?\d+\.\d\d),(-?\d+\.\d\d)/y;
  function check(cmd, [lon, lat]) {
    const m = token.exec(d);
    const u = scale * (lon - west) / 360;
    const v = scale * (base - merc(lat)) / (2 * Math.PI);
    if (!m || m[1] !== cmd || Math.abs(Number(m[2]) - u) > .005001 || Math.abs(Number(m[3]) - v) > .005001)
      assert.fail('Unexpected SVG segment in ' + view.source.id + ' at ' + lon + ', ' + lat);
  }
  for (const ring of rings) {
    assert.deepEqual(ring[0], ring.at(-1));
    check('M', ring[0]);
    for (let i = 1; i < ring.length; i++) {
      if (i > 1 && (i - 1) % 96 === 0) check('M', ring[i - 1]);
      check('L', ring[i]);
    }
  }
  assert.equal(token.lastIndex, d.length);
}

for (const [name, expected] of Object.entries(inventory)) {
  test('Verified archive to original SVG rings with no adoption · ' + name, async t => {
    const source = get(name), pages = [], calls = [];
    const options = opts(source, { progress: (done, total) => calls.push([done, total]) });
    const seen = localArchive(t, source, options.signal, pages);
    const data = await readOutlines(options);
    assert.equal(seen.size, expected[0]);
    assert.deepEqual(calls, source.pages.map((_, i) => [i + 1, expected[0]]));
    const compare = new Intl.Collator('de-CH', { numeric: true }).compare;
    const rows = pages.flat().sort((a, b) => a[1] - b[1] || compare(a[0], b[0]));
    assert.deepEqual(data.labels, rows.map(row => row[0]));
    assert.equal(new Set(data.labels).size, rows.length);
    const all = data.select(-1);
    const profile = { country: source.country, region: source.region, accountKey };
    assert.equal(normalizeRevierMapBoundaries(data, profile), null);
    assert.equal(normalizeRevierMapBoundaries(all, profile), null);
    assert.equal(validOutline(all, territory(source), accountKey), true);
    let positions = 0, secondary = 0, ringCount = 0;
    const union = { west: 180, north: -90, east: -180, south: 90 };
    for (const [i, [label, kind, rings]] of rows.entries()) {
      const view = data.select(i);
      assert.deepEqual(Object.keys(view).sort(), ['bounds', 'source']);
      assert.equal(view.source, source);
      assert.equal(regionalTerritoryId(source.id, label), false);
      const bounds = { west: 180, north: -90, east: -180, south: 90 };
      secondary += kind;
      for (const ring of rings) {
        ringCount++;
        positions += ring.length;
        for (const [lon, lat] of ring) {
          bounds.west = Math.min(bounds.west, lon); bounds.east = Math.max(bounds.east, lon);
          bounds.south = Math.min(bounds.south, lat); bounds.north = Math.max(bounds.north, lat);
        }
      }
      assert.deepEqual(view.bounds, bounds, label);
      union.west = Math.min(union.west, bounds.west); union.east = Math.max(union.east, bounds.east);
      union.south = Math.min(union.south, bounds.south); union.north = Math.max(union.north, bounds.north);
      verifyPath(view, kind, rings);
    }
    assert.deepEqual(all.bounds, union);
    assert.deepEqual([pages.length, rows.length, secondary, ringCount, positions], expected);
    assert.deepEqual([source.count, source.secondary, source.positions], [rows.length, secondary, positions]);
  });
}

const beelitz = get('de-bb-beelitz');
const sample = () => fs.readFileSync(pageFile(beelitz, 0));

test('Only catalogued sources and valid live account generations reach fetch', async t => {
  const f = t.mock.method(globalThis, 'fetch', () => assert.fail('archive fetch'));
  for (const patch of [{ source: { ...beelitz } }, { accountKey: 'guest' }, { accountKey: null },
    { current: () => false }, { signal: AbortSignal.abort() }]) {
    await assert.rejects(readOutlines(opts(beelitz, patch)));
  }
  assert.equal(f.mock.callCount(), 0);
});

test('Equal-length valid JSON with one modified character fails the digest before progress', async t => {
  const buf = sample();
  const index = buf.indexOf('Beelitz');
  assert.ok(index > 0);
  buf[index] = 65;
  assert.ok(JSON.parse(buf).length);
  assert.equal(buf.length, beelitz.pages[0].bytes);
  t.mock.method(globalThis, 'fetch', async () => jsonResponse(buf));
  const calls = [];
  await assert.rejects(readOutlines(opts(beelitz, { progress: () => calls.push('progress') })), /Grenzdaten/);
  assert.deepEqual(calls, []);
});

test('Denials block the current account only, missing/mismatched generations never reach a map', async t => {
  const cases = [
    [401, true, 1], [403, true, 1], [409, true, 1], [503, true, 0],
    [403, false, 0], [200, true, 0, other], [200, true, 0, null],
  ];
  let fixture;
  t.mock.method(globalThis, 'fetch', async () => fixture());
  for (const [status, stillCurrent, expected, key] of cases) {
    let live = true, blocked = 0, progress = 0;
    fixture = () => {
      live = stillCurrent;
      const headers = { 'content-type': 'application/json' };
      if (key !== null) headers[generation] = key || accountKey;
      return new Response(sample(), { status, headers });
    };
    await assert.rejects(readOutlines(opts(beelitz, {
      current: () => live, block: () => blocked++, progress: () => progress++,
    })));
    assert.deepEqual([blocked, progress], [expected, 0]);
  }
});

test('Aborting a pending stream cancels its reader; interrupted bytes cannot yield partial views', async t => {
  const controller = new AbortController();
  let begin, cancelled = 0, progress = 0;
  const reading = new Promise(resolve => { begin = resolve; });
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    pull() { begin(); }, cancel() { cancelled++; },
  }, { highWaterMark: 0 }), { headers: { 'content-type': 'application/json', [generation]: accountKey } }));
  const pending = readOutlines(opts(beelitz, { signal: controller.signal, progress: () => progress++ }));
  await reading;
  controller.abort();
  await assert.rejects(pending);
  assert.deepEqual([cancelled, progress], [1, 0]);
});

test('An account change at the final progress callback prevents issuance', async t => {
  let current = true;
  const options = opts(beelitz, { current: () => current, progress: () => { current = false; } });
  localArchive(t, beelitz, options.signal);
  await assert.rejects(readOutlines(options));
  assert.equal(current, false);
});

test('Copies, other accounts, existing territories and expired owners cannot use issued views', async t => {
  let live = true;
  const options = opts(beelitz, { current: () => live });
  localArchive(t, beelitz, options.signal);
  const data = await readOutlines(options);
  const view = data.select(0), scope = territory(beelitz);
  assert.ok(validOutline(view, scope, accountKey));
  for (const i of [1, -2, 0.5, '0', null, NaN, Infinity]) assert.equal(data.select(i), null);
  assert.equal(validOutline(view, scope, other), false);
  for (const patch of [{ id: 'private' }, { country: 'AT' }, { region: 'NW' }, { boundary: {} },
    { observations: [{}] }, { facilities: [{}] }]) {
    assert.equal(validOutline(view, { ...scope, ...patch }, accountKey), false);
  }
  for (const fake of [{ ...view }, JSON.parse(JSON.stringify(view))]) {
    assert.equal(validOutline(fake, scope, accountKey), false);
    assert.deepEqual(outlinePaths(fake, () => [0, 0], 9, viewport), ['', '']);
  }
  assert.deepEqual(outlinePaths(view, () => null, 9, viewport), ['', '']);
  assert.deepEqual(outlinePaths(view, () => [50000, 50000], 9, viewport), ['', '']);
  live = false;
  assert.equal(data.select(-1), null);
  assert.equal(validOutline(view, scope, accountKey), false);
  assert.deepEqual(outlinePaths(view, () => [0, 0], 9, viewport), ['', '']);
});

test('Paderborn municipal outlines cannot be attributed to a private territory or exported as its source', () => {
  const source = get('de-nw-pb-jagdbezirke');
  const [label, kind, rings] = JSON.parse(fs.readFileSync(pageFile(source, 0)))[0];
  assert.equal(kind, 0);
  assert.match(label, /^01110.*SJB.*ID 1$/);
  // A valid, unchanged polygon is the positive control. Only provenance changes.
  const original = { id: 'pb-test', name: 'Test', country: 'DE', region: 'NW',
    boundary: { type: 'Polygon', coordinates: rings }, facilities: [], observations: [] };
  const settings = item => ({ ...EMPTY_REVIER_SETTINGS, activeId: item.id, territories: [item] });
  assert.ok(normalizeRevierSettings(settings(original)));
  assert.match(exportRevierKml(original), /<Polygon>/);
  for (const featureId of ['1', '01110', label]) {
    const boundarySource = { sourceId: source.id, featureId, datasetDate: '2026-12-30',
      fetchedAt: '2026-12-30T19:04:25.000Z', changed: false };
    const copy = { ...original, boundarySource };
    assert.equal(regionalTerritoryId(source.id, featureId), false);
    assert.equal(normalizeRevierBoundarySource(boundarySource, original), null);
    assert.equal(normalizeRevierDocumentSource(boundarySource), null);
    assert.equal(normalizeRevierSettings(settings(copy)), null);
    assert.throws(() => exportRevierKml(copy), /Herkunftsangabe/);
  }
});

function tileHarness() {
  const base = {}, layers = [base];
  const map = { overlayMapTypes: {
    push: value => layers.push(value), getLength: () => layers.length,
    getAt: i => layers[i], removeAt: i => layers.splice(i, 1),
  } };
  const doc = { createElement(tag) {
    if (tag === 'div') return { tag };
    assert.equal(tag, 'canvas');
    const styles = [], points = [];
    const context = {
      scale(x, y) { assert.deepEqual([x, y], [2, 2]); },
      beginPath() { points.push('|'); },
      moveTo(u, v) { points.push(['M', u, v]); },
      lineTo(u, v) { points.push(['L', u, v]); },
      stroke() { styles.push([this.strokeStyle, this.lineWidth]); },
    };
    return { tag, styles, points, style: {}, getContext(name) { assert.equal(name, '2d'); return context; } };
  } };
  const maps = { Size: class { constructor(w, h) { this.width = w; this.height = h; } } };
  return { base, layers, map, doc, maps };
}

test('Google tiles draw both stroke types, cull distant paths and dispose only their own live canvases', async t => {
  const source = get('ch-so'), controller = new AbortController();
  const options = opts(source, { signal: controller.signal });
  localArchive(t, source, controller.signal);
  const data = await readOutlines(options);
  const all = data.select(-1);
  const { base, layers, map, doc, maps } = tileHarness();
  let visible = true;
  const detach = attachOutlineTiles(map, maps, all, () => visible);
  const overlay = layers[1], origin = { x: 0, y: 0 };
  assert.deepEqual({ ...overlay.tileSize }, { width: 256, height: 256 });
  const world = overlay.getTile(origin, 0, doc);
  assert.deepEqual([world.width, world.height], [512, 512]);
  assert.match(world.style.cssText, /pointer-events:none/);
  assert.notEqual(lineColours[0], lineColours[1]);
  assert.deepEqual(world.styles, [['#0a342d', 1.8], [lineColours[0], 1], ['#0a342d', 1.8], [lineColours[1], 1]]);
  assert.equal(world.points.filter(p => p === '|').length, 2);
  const [cmd, u, v] = world.points[1];
  assert.equal(cmd, 'M');
  const coord = { x: Math.floor(u * 4), y: Math.floor(v * 4) };
  const close = overlay.getTile(coord, 10, doc);
  assert.deepEqual(close.styles.slice(0, 2), [['#0a342d', 3.4], [lineColours[0], 2]]);
  const [move, x, y] = close.points[1];
  assert.equal(move, 'M');
  assert.ok(Math.abs(x - (u * 1024 - coord.x * 256)) < 1e-7);
  assert.ok(Math.abs(y - (v * 1024 - coord.y * 256)) < 1e-7);
  assert.deepEqual(overlay.getTile(origin, 10, doc).points, []);
  overlay.releaseTile(close);
  overlay.releaseTile(close);
  assert.deepEqual([close.width, close.height], [0, 0]);
  const neighbour = {};
  layers.push(neighbour);
  const removeFake = attachOutlineTiles(map, maps, { ...all }, () => true);
  assert.equal(layers.at(-1).getTile(origin, 0, doc).tag, 'div');
  removeFake();
  visible = false;
  assert.equal(overlay.getTile(origin, 0, doc).tag, 'div');
  visible = true;
  controller.abort();
  assert.equal(data.select(0), null);
  assert.equal(validOutline(all, territory(source), accountKey), false);
  assert.equal(overlay.getTile(origin, 0, doc).tag, 'div');
  detach();
  detach();
  assert.deepEqual([world.width, world.height], [0, 0]);
  assert.deepEqual(layers, [base, neighbour]);
  assert.equal(overlay.getTile(origin, 0, doc).tag, 'div');
});

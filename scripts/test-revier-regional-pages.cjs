// Local corpus, real stream reader, SHA-256, geometry validation and map normalization.
// Only the same-origin fetch and the live account/ownership callbacks are simulated.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { readRegionalMap, recognizeRegionalMap } = load('lib/revier-regional-pages.js');
const { normalizeRevierMapBoundaries: normalize } = load('lib/revier-map-boundaries.js');
const { REGIONAL_MAP_SOURCES, CHAM, HERNE, MUENSTER, ESSEN, NIENBURG, STEINFURT, MOENCHENGLADBACH_ARCHIVE, DIEPHOLZ, BURGENLAND, AARGAU_2027, HOCHSAUERLAND, KREFELD, KLEVE, VIERSEN, ZUG, FREIBURG, OSTERHOLZ, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS, regionalSource, regionalIndex, regionalTerritoryId } = load('lib/revier-regional-sources.js');
const accountKey = '11111111-1111-4111-8111-111111111111';
const otherKey = '22222222-2222-4222-8222-222222222222';
const header = 'x-jagdlatein-account-generation';
const failure = /Grenzdaten|Kartenseite|Kartenebene|Konto|Kartenantwort/;
const file = (source, page) => fs.readFileSync(path.join(root, 'data/geodata/regional-v1', source, page + '.json'));
const ok = (body, extra = {}, status = 200) => new Response(body, { status,
  headers: { [header]: accountKey, 'Content-Type': 'application/json; charset=utf-8', ...extra } });

function fixture(t, sourceId = DIEPHOLZ) {
  const source = regionalSource(sourceId), meta = regionalIndex(sourceId);
  const controller = new AbortController();
  const h = { source, meta, controller, live: true, active: true, blocked: 0, pages: [], progress: [],
    scope: { accountKey, country: source.country, region: source.region } };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const page = h.pages.length;
    h.pages.push(page);
    assert.equal(url, '/api/revier/boundaries/regional?source=' + sourceId + '&page=' + page);
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal, controller.signal);
    assert.equal(new Headers(options.headers).get(header), accountKey);
    const body = file(sourceId, page);
    return h.respond ? h.respond(body, page) : ok(body, { 'Content-Length': String(body.length) });
  });
  h.read = (options = {}) => readRegionalMap({
    sourceId, accountKey, signal: controller.signal,
    current: () => h.active && !controller.signal.aborted,
    owner: () => { if (h.ownerFailure) throw Error('view disposed'); return h.live; },
    block: () => { h.blocked++; },
    progress: (done, total) => { h.progress.push([done, total]); h.onProgress?.(done); },
    ...options,
  });
  return h;
}

// High-water mark zero makes each read observable, including an extra read after a stale result.
function stream(pull) {
  const state = { pulls: 0, cancelled: 0 };
  state.body = new ReadableStream({
    pull(controller) { state.pulls++; return pull(controller, state.pulls); },
    cancel() { state.cancelled++; },
  }, { highWaterMark: 0 });
  return state;
}

for (const [id, expected] of [
  [DIEPHOLZ, { count: 318, selectable: 312, protected: 0, reference: 0 }],
  [BURGENLAND, { count: 484, selectable: 424, protected: 0, reference: 1 }],
  [AARGAU_2027, { count: 176, selectable: 174, protected: 2, reference: 0 }],
  [HOCHSAUERLAND, { count: 575, selectable: 568, protected: 0, reference: 0 }],
  [KREFELD, { count: 24, selectable: 21, protected: 0, reference: 0 }],
  [KLEVE, { count: 295, selectable: 293, protected: 0, reference: 1 }],
  [VIERSEN, { count: 138, selectable: 133, protected: 0, reference: 5 }],
  [MOENCHENGLADBACH_ARCHIVE, { count: 30, selectable: 0, protected: 0, reference: 30 }],
  [ZUG, { count: 6, selectable: 0, protected: 0, reference: 6 }],
  [FREIBURG, { count: 103, selectable: 0, protected: 0, reference: 103, missingReference: 3 }],
  [OSTERHOLZ, { count: 129, selectable: 114, protected: 0, reference: 8, missingReference: 2 }],
  [NIENBURG, { count: 256, selectable: 247, protected: 0, reference: 0 }],
  [STEINFURT, { count: 435, selectable: 412, protected: 0, reference: 0 }],
  [MAERKISCHER_KREIS, { count: 344, selectable: 325, protected: 0, reference: 0 }],
  [ODENWALDKREIS, { count: 163, selectable: 161, protected: 0, reference: 0 }],
  [WETTERAUKREIS, { count: 221, selectable: 218, protected: 0, reference: 0 }],
  [ESSEN, { count: 41, selectable: 38, protected: 0, reference: 0 }],
  [CHAM, { count: 315, selectable: 294, protected: 0, reference: 0 }],
  [HERNE, { count: 24, selectable: 0, protected: 0, reference: 24 }],
  [MUENSTER, { count: 86, selectable: 0, protected: 0, reference: 86 }],
]) test(id + ' verifies the full local sequence and issues an immutable account-bound map', async t => {
  const h = fixture(t, id);
  if (id === AARGAU_2027) {
    // Browsers expose decoded bytes, while a compressed Content-Length can be smaller.
    h.respond = bytes => {
      const chunks = [bytes.subarray(0, 1), bytes.subarray(1, 4096), bytes.subarray(4096)];
      return ok(stream(c => chunks.length ? c.enqueue(chunks.shift()) : c.close()).body,
        { 'Content-Encoding': 'gzip', 'Content-Length': String(Math.floor(bytes.length / 2)) });
    };
  }
  const value = await h.read();
  const counts = value.completeness;
  if (id === ESSEN) {
    assert.equal(ESSEN, 'de-nw-essen-jagdbezirke-20260402');
    assert.equal(REGIONAL_MAP_SOURCES.length, 20);
    assert.equal(REGIONAL_MAP_SOURCES[16].id, ESSEN);
    assert.equal(h.pages.length, 1);
    assert.equal(value.source.area, 'Stadt Essen');
    assert.equal(value.source.title, 'Stadt Essen · Jagdbezirkskarte');
    assert.equal(value.source.datasetDate, '2026-04-02');
    assert.equal(value.source.dateLabel, 'Datensatzrevision');
    assert.equal(new Set(value.entries.map(entry => entry.id)).size, 41);
    assert.deepEqual(value.entries.filter(entry => !entry.boundary).map(entry => entry.id).sort(), ['103', '123', '3535']);
    for (const entry of value.entries) {
      assert.equal(typeof entry.id, 'string');
      assert.match(entry.id, /^\d+$/);
      assert.match(entry.name, /^Jagdbezirk \S/);
      assert.equal(entry.kind, 'territory');
    }
  }
  if (id === MUENSTER) {
    assert.equal(MUENSTER, 'de-nw-muenster-jagdbezirke-20261014');
    assert.equal(REGIONAL_MAP_SOURCES[17].id, MUENSTER);
    assert.equal(REGIONAL_MAP_SOURCES[18].id, HERNE);
    assert.equal(REGIONAL_MAP_SOURCES[19].id, CHAM);
    assert.equal(value.source.referenceOnly, true);
    assert.equal(value.source.area, 'Stadt Münster · Orientierung');
    assert.equal(value.source.title, 'Stadt Münster · Jagdbezirke');
    assert.equal(value.source.datasetDate, '2026-10-14');
    assert.equal(value.source.dateLabel, 'Datensatzrevision');
    assert.equal(counts.territories, 0);
    assert.equal(new Set(h.meta.ids).size, 86);
    assert.deepEqual([...h.meta.blocked].sort(), [...h.meta.ids].sort());
    for (const entry of value.entries) {
      assert.equal(entry.kind, 'reference-area');
      assert.equal(entry.status, 'ready');
      assert.ok(entry.boundary);
      assert.equal(regionalTerritoryId(MUENSTER, entry.id), false);
    }
  }
  assert.deepEqual(h.progress, h.meta.pages.map((_, page) => [page + 1, h.meta.pages.length]));
  assert.equal(h.pages.length, h.meta.pages.length);
  assert.equal(h.blocked, 0);
  assert.equal(counts.complete, true);
  assert.equal(counts.numberReturned, expected.count);
  assert.equal(value.entries.filter(e => e.kind === 'reference-area' && !e.boundary).length, expected.missingReference || 0);
  assert.equal(counts.ready, expected.selectable + expected.protected + expected.reference - (expected.missingReference || 0));
  assert.equal(counts.unsupported, expected.count - counts.ready);
  assert.equal(counts.protectedAreas, expected.protected);
  assert.equal(counts.referenceAreas, expected.reference);
  assert.deepEqual(value.entries.map(entry => entry.id), h.meta.ids);
  for (const object of [value, value.entries, counts, value.source]) assert.ok(Object.isFrozen(object));
  for (const entry of value.entries) {
    assert.ok(Object.isFrozen(entry));
    assert.equal(regionalTerritoryId(id, entry.id), entry.kind === 'territory' && !!entry.boundary);
    if (!entry.boundary) {
      assert.equal(entry.boundarySource, null);
      assert.equal(entry.status, 'unsupported');
      continue;
    }
    assert.ok(Object.isFrozen(entry.boundary.coordinates));
    assert.ok(Object.isFrozen(entry.boundarySource));
    assert.deepEqual(entry.boundarySource, { sourceId: id, featureId: entry.id, datasetDate: h.source.datasetDate,
      fetchedAt: h.meta.fetchedAt, changed: false });
  }

  // The hook closes its transport once the read succeeds. Ownership belongs to the live view.
  h.controller.abort();
  for (const changed of [{ accountKey: otherKey }, { country: 'XX' }, { region: 'XX' }]) {
    assert.equal(normalize(value, { ...h.scope, ...changed }), null);
  }
  assert.equal(normalize({ ...value }, h.scope), null);
  assert.equal(normalize(JSON.parse(JSON.stringify(value)), h.scope), null);
  assert.equal(recognizeRegionalMap(value, h.scope), value);
  assert.equal(normalize(value, h.scope), value);
  if (id === AARGAU_2027) h.ownerFailure = true;
  else h.live = false;
  assert.equal(recognizeRegionalMap(value, h.scope), null);
  h.ownerFailure = false;
  h.live = true;
  assert.equal(normalize(value, h.scope), null, 'ownership cannot return after revocation');
});

test('invalid sources, invalid account keys, stale scope or pre-abort do not fetch', async t => {
  const h = fixture(t);
  for (const sourceId of ['constructor', '../region', 'unknown']) await assert.rejects(h.read({ sourceId }));
  for (const key of [undefined, '', 'invalid', [accountKey]]) await assert.rejects(h.read({ accountKey: key }));
  h.active = false;
  await assert.rejects(h.read());
  h.active = true;
  h.controller.abort();
  await assert.rejects(h.read());
  assert.deepEqual(h.pages, []);
});

test('refuses a changed byte even in a valid JSON page of exactly the approved size', async t => {
  const h = fixture(t);
  h.respond = (bytes, page) => {
    if (page === 1) {
      const offset = bytes.indexOf('"name":"') + 8;
      assert.ok(offset > 7);
      bytes[offset] = bytes[offset] === 65 ? 66 : 65;
      assert.doesNotThrow(() => JSON.parse(bytes));
    }
    return ok(bytes);
  };
  await assert.rejects(h.read(), failure);
  assert.deepEqual(h.pages, [0, 1]);
  assert.deepEqual(h.progress, [[1, 3]]);
  assert.equal(h.blocked, 0);
});

for (const status of [401, 403, 409, 503]) test('HTTP ' + status + ' cancels without reading and only blocks an invalid login', async t => {
  const h = fixture(t), s = stream(c => c.close());
  h.respond = () => ok(s.body, {}, status);
  await assert.rejects(h.read(), failure);
  assert.equal(h.blocked, status === 503 ? 0 : 1);
  assert.equal(s.pulls, 0);
  assert.equal(s.cancelled, 1);
  assert.deepEqual(h.progress, []);
});

for (const [label, headers] of [
  ['different generation', { [header]: otherKey }],
  ['HTML response', { 'Content-Type': 'text/html' }],
  ['oversized declared length', { 'Content-Length': String(2 * 1024 * 1024 + 1) }],
]) test(label + ' is rejected before streaming', async t => {
  const h = fixture(t), s = stream(c => c.close());
  h.respond = () => ok(s.body, headers);
  await assert.rejects(h.read(), failure);
  assert.equal(s.pulls, 0);
  assert.equal(s.cancelled, 1);
  assert.deepEqual(h.progress, []);
});

test('stale 409 must not invalidate the successor account', async t => {
  const h = fixture(t);
  h.respond = () => {
    h.active = false;
    return ok(null, {}, 409);
  };
  await assert.rejects(h.read(), failure);
  assert.equal(h.blocked, 0);
  assert.deepEqual(h.progress, []);
});

test('overlong stream after an exactly sized first chunk is cancelled, never hashed as a valid prefix', async t => {
  const h = fixture(t);
  const s = stream((c, n) => {
    if (n === 1) c.enqueue(file(DIEPHOLZ, 0));
    else if (n === 2) c.enqueue(Uint8Array.of(32));
    else c.close();
  });
  h.respond = () => ok(s.body);
  await assert.rejects(h.read(), failure);
  assert.equal(s.pulls, 2);
  assert.equal(s.cancelled, 1);
  assert.equal(s.body.locked, false);
  assert.deepEqual(h.progress, []);
});

test('truncated response cannot publish even the first progress update', async t => {
  const h = fixture(t);
  h.respond = bytes => ok(bytes.subarray(0, bytes.length - 1));
  await assert.rejects(h.read(), failure);
  assert.deepEqual(h.progress, []);
  assert.deepEqual(h.pages, [0]);
});

for (const event of ['abort', 'account change']) test(event + ' during the stream releases the reader and stops further reads', async t => {
  const h = fixture(t), s = stream((c, n) => {
    if (n > 1) return c.close();
    c.enqueue(Uint8Array.of(91));
    if (event === 'abort') h.controller.abort();
    else h.active = false;
  });
  h.respond = () => ok(s.body);
  await assert.rejects(h.read());
  assert.equal(s.pulls, 1);
  assert.equal(s.cancelled, 1);
  assert.equal(s.body.locked, false);
  assert.equal(h.blocked, 0);
  assert.deepEqual(h.progress, []);
});

test('abort while waiting on an unresolved read cancels that reader', { timeout: 5000 }, async t => {
  const h = fixture(t);
  let started;
  const pending = new Promise(resolve => { started = resolve; });
  const s = stream(() => started());
  h.respond = () => ok(s.body);
  const reading = h.read();
  await pending;
  h.controller.abort();
  await assert.rejects(reading);
  assert.equal(s.cancelled, 1);
  assert.equal(s.body.locked, false);
  assert.deepEqual(h.progress, []);
});

test('losing the owner at completion withholds an otherwise fully verified map', async t => {
  const h = fixture(t);
  h.onProgress = page => { if (page === h.meta.pages.length) h.live = false; };
  await assert.rejects(h.read(), failure);
  assert.deepEqual(h.progress, [[1, 3], [2, 3], [3, 3]]);
});

test('late SHA result after abort cannot trigger validation progress or another fetch', async t => {
  const h = fixture(t);
  const subtle = globalThis.crypto.subtle;
  const digest = subtle.digest.bind(subtle);
  let complete;
  const started = new Promise(resolve => {
    t.mock.method(subtle, 'digest', async (algorithm, bytes) => {
      const result = await digest(algorithm, bytes);
      return new Promise(accept => {
        complete = () => accept(result);
        resolve();
      });
    });
  });
  const reading = h.read();
  await started;
  h.controller.abort();
  complete();
  await assert.rejects(reading, failure);
  assert.deepEqual(h.progress, []);
  assert.deepEqual(h.pages, [0]);
  assert.equal(h.blocked, 0);
});

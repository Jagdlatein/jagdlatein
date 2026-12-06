// Native requests and streams; real Community route/reader/validation, isolated
// identity and RPC doubles. No real environment, database, messages or HTTP.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const swc = createRequire(path.join(root, 'package.json'))('next/dist/build/swc');
const ORIGIN = 'https://community-isolated.invalid';
const LIMIT = 18000, DEADLINE = 8000;
const email = 'learner@example.invalid', postId = '11111111-1111-4111-8111-111111111111';
const encode = value => new TextEncoder().encode(value);
const payload = JSON.stringify({ action: 'reply', threadId: postId, body: 'Gämse 漢字', acceptedRules: true });
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };

function api({ profile = { email, is_admin: false, is_community_moderator: false }, session = { email },
  communityProfile = { display_name: 'Lernfuchs', rules_accepted_at: '2026-12-06T16:30:00Z' }, onReview, onRead, rpcError } = {}) {
  const calls = { clients: 0, reads: [], review: 0, writes: [] };
  const database = {
    from(table) {
      const query = { select() { return query; }, ilike() { return query; }, eq() { return query; },
        async maybeSingle() {
          calls.reads.push(table); await onRead?.(table, calls);
          return { data: table === 'userprofile' ? profile : communityProfile, error: null };
        } };
      return query;
    },
    async rpc(name, args) {
      assert.equal(name, 'community_write'); calls.writes.push(args);
      return { data: { success: true, postId }, error: rpcError || null };
    },
  };
  class ReviewLoginError extends Error {}
  const stubs = {
    '@supabase/supabase-js': { createClient(url, key) {
      assert.equal(url, 'https://database-isolated.invalid'); assert.equal(key, 'synthetic-not-a-key');
      calls.clients++; return database;
    } },
    'lib/account-access.js': { readRequestAccountSession: () => session },
    'lib/account-session.js': { accountDatabaseOptions: () => ({}), isAccountSessionConfigured: () => true,
      isAccountGenerationEnabled: () => false, matchesAccountGeneration: () => true },
    'lib/apple-review-login.js': { ReviewLoginError, async requireReviewSessionIdentity() { calls.review++; await onReview?.(calls); } },
  };
  const sandbox = vm.createContext({ Buffer, Response, URL, Uint8Array,
    setTimeout: (...args) => setTimeout(...args), clearTimeout: (...args) => clearTimeout(...args),
    process: { env: { SUPABASE_URL: 'https://database-isolated.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-not-a-key' } },
    fetch() { throw new Error('Unexpected network request'); } });
  const cache = new Map();
  function load(relative) {
    if (Object.hasOwn(stubs, relative)) return stubs[relative];
    if (cache.has(relative)) return cache.get(relative).exports;
    const filename = path.join(root, relative), module = { exports: {} }; cache.set(relative, module);
    const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename,
      jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' }, module: { type: 'commonjs' } });
    vm.runInContext(`(function(require,module,exports){${code}\n})`, sandbox)(id => {
      if (Object.hasOwn(stubs, id)) return stubs[id];
      if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), `${id}.js`)).replace(/\\/g, '/'));
      throw new Error(`Unexpected dependency ${id}`);
    }, module, module.exports);
    return module.exports;
  }
  return { route: load('app/api/community/route.js'), calls, server: load('lib/community-server.js') };
}

function request(input = payload, options = {}) {
  const { method = 'POST', declared, waiting = false, keepOpen = false, cancelMode = 'normal',
    chunkSize = LIMIT, abortOnEof = false, abortOnRelease = false, abortOnSubscribe = false,
    delayedRead = false, readError, extraHeaders = {} } = options;
  const bytes = typeof input === 'string' ? encode(input) : input;
  const stats = { acquired: 0, reads: 0, cancelCalls: 0, cancelled: 0, released: 0, listeners: 0, removed: 0, closed: false };
  const controller = new AbortController(); let streamController, offset = 0, delayed;
  const stream = new ReadableStream({
    start(value) { streamController = value; },
    pull(value) {
      if (waiting) return;
      if (readError) { stats.closed = true; value.error(readError); return; }
      if (offset === bytes.length) { if (!keepOpen) { stats.closed = true; value.close(); } return; }
      value.enqueue(bytes.slice(offset, offset + chunkSize)); offset += Math.min(chunkSize, bytes.length - offset);
    },
    cancel() {
      stats.cancelled++;
      if (cancelMode === 'pending') return new Promise(() => {});
      if (cancelMode === 'reject') return Promise.reject(new Error('SYNTHETIC_PRIVATE_CANCEL'));
    },
  });
  const req = new Request(`${ORIGIN}/api/community`, { method, body: stream, duplex: 'half', signal: controller.signal,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...(declared === undefined ? {} : { 'content-length': String(declared) }), ...extraHeaders } });
  const add = req.signal.addEventListener.bind(req.signal), remove = req.signal.removeEventListener.bind(req.signal);
  req.signal.addEventListener = (...args) => { stats.listeners++; const result = add(...args); if (abortOnSubscribe) controller.abort(); return result; };
  req.signal.removeEventListener = (...args) => { stats.removed++; return remove(...args); };
  const getReader = req.body.getReader.bind(req.body);
  req.body.getReader = (...args) => {
    stats.acquired++; const reader = getReader(...args);
    const read = reader.read.bind(reader), cancel = reader.cancel.bind(reader), release = reader.releaseLock.bind(reader);
    reader.read = () => {
      stats.reads++;
      const result = read().then(value => { if (value.done && abortOnEof) controller.abort(); return value; });
      if (delayedRead && stats.reads === 1) return new Promise((resolve, reject) => { delayed = () => result.then(resolve, reject); });
      return result;
    };
    reader.cancel = (...args) => { stats.cancelCalls++; if (cancelMode === 'throw') throw new Error('SYNTHETIC_PRIVATE_CANCEL'); return cancel(...args); };
    reader.releaseLock = () => { stats.released++; const result = release(); if (abortOnRelease) controller.abort(); return result; };
    return reader;
  };
  return { req, stats, controller, streamController, settleRead() { delayed?.(); }, finish() {
    if (stats.cancelled || stats.closed) return;
    stats.closed = true; streamController.close();
  } };
}
function observe(promise) {
  const state = { settled: false };
  state.done = promise.then(response => { state.settled = true; state.response = response; }, error => { state.settled = true; state.error = error; });
  return state;
}
function assertClean(h) {
  assert.equal(h.stats.cancelCalls, 1); assert.equal(h.stats.released, 1);
  assert.equal(h.stats.listeners, h.stats.removed); assert.equal(h.req.body.locked, false);
}
async function response(ctx, h, status, code) {
  const result = await ctx.route[h.req.method](h.req); assert.equal(result.status, status);
  assert.equal(result.headers.get('cache-control'), 'private, no-store'); assert.equal(result.headers.get('vary'), 'Cookie');
  const body = await result.json(); assert.doesNotMatch(JSON.stringify(body), /SYNTHETIC_PRIVATE/);
  if (code) assert.equal(body.code, code);
  return body;
}

test('Valid UTF-8, one-byte chunks and the exact 18000-byte wire boundary retain their payload', async () => {
  for (const [input, options] of [[payload, {}], [payload, { chunkSize: 1 }],
    [' '.repeat(LIMIT - encode(payload).length) + payload, { declared: LIMIT }]]) {
    const ctx = api(), h = request(input, options); await response(ctx, h, 200); assertClean(h);
    assert.equal(ctx.calls.writes.length, 1); assert.equal(ctx.calls.writes[0].p_payload.body, 'Gämse 漢字');
  }
});
test('Nonfatal Buffer UTF-8 replacement and JSON BOM rejection preserve the existing contract', async () => {
  const prefix = encode(`{"action":"reply","threadId":"${postId}","body":"A`);
  const suffix = encode('B","acceptedRules":true}');
  const bytes = new Uint8Array([...prefix, 0xc3, 0x28, ...suffix]);
  const ctx = api(), h = request(bytes, { chunkSize: 1 }); await response(ctx, h, 200); assertClean(h);
  assert.equal(ctx.calls.writes[0].p_payload.body, 'A\ufffd(B');
  const bom = request(`\ufeff${payload}`); await response(ctx, bom, 400, 'INVALID_REQUEST'); assertClean(bom);
  assert.equal(ctx.calls.writes.length, 1);
});
test('Origin, JSON type and authentication guards still block before body acquisition', async () => {
  for (const [options, status] of [[{ extraHeaders: { origin: 'https://foreign.invalid' } }, 403],
    [{ extraHeaders: { 'content-type': 'text/plain' } }, 415]]) {
    const ctx = api(), h = request(payload, options); await response(ctx, h, status);
    assert.equal(ctx.calls.clients, 0); assert.equal(h.stats.acquired, 0); assert.equal(ctx.calls.writes.length, 0); h.finish();
  }
  const ctx = api({ session: null }), h = request(); await response(ctx, h, 401);
  assert.equal(ctx.calls.clients, 0); assert.equal(h.stats.acquired, 0); assert.equal(ctx.calls.writes.length, 0); h.finish();
});
test('Declared and real byte overflow retain 413, even with a false-small declaration', async () => {
  for (const declared of [LIMIT + 1, '-1', '1e3', 'private']) {
    const ctx = api(), h = request(payload, { declared }); await response(ctx, h, 413, 'BODY_TOO_LARGE');
    assert.equal(h.stats.acquired, 0); assert.equal(ctx.calls.writes.length, 0); h.finish();
  }
  for (const declared of [undefined, 1]) {
    const ctx = api(), h = request(' '.repeat(LIMIT + 1), { declared, keepOpen: true });
    await response(ctx, h, 413, 'BODY_TOO_LARGE'); assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  }
});
test('Invalid JSON and payload shape retain private 400 while arbitrary transport statuses remain private 503', async () => {
  for (const input of ['', '{', 'null', '[]', '{}', JSON.stringify({ action: 'reply', threadId: postId, body: 'X', acceptedRules: false })]) {
    const ctx = api(), h = request(input); await response(ctx, h, 400); assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  }
  for (const status of [401, 408, 413, 503]) {
    const ctx = api(), h = request('', { readError: Object.assign(new Error('SYNTHETIC_PRIVATE_TRANSPORT'), { status }) });
    await response(ctx, h, 503, 'COMMUNITY_UNAVAILABLE'); assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  }
});
test('Missing and locked request bodies stay invalid without acquiring another consumer\'s lock', async () => {
  const empty = new Request(`${ORIGIN}/api/community`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' } });
  const ctx = api(); await response(ctx, { req: empty }, 400, 'INVALID_REQUEST'); assert.equal(ctx.calls.writes.length, 0);
  const h = request(), owner = h.req.body.getReader();
  try {
    await response(ctx, h, 503, 'COMMUNITY_UNAVAILABLE');
    assert.equal(h.req.body.locked, true); assert.equal(h.stats.cancelCalls, 0); assert.equal(h.stats.released, 0);
    assert.equal(ctx.calls.writes.length, 0);
  } finally { await owner.cancel(); owner.releaseLock(); }
});
test('Already-aborted POST, PATCH and DELETE perform no identity reads, body reads or mutation', async () => {
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const ctx = api(), h = request(payload, { method }); h.controller.abort();
    await response(ctx, h, 408, 'COMMUNITY_REQUEST_CANCELLED');
    assert.equal(ctx.calls.clients, 0); assert.equal(h.stats.acquired, 0); assert.equal(ctx.calls.writes.length, 0); h.finish();
  }
});
test('Abort during listener registration, EOF and cleanup cannot reach the write RPC', async () => {
  for (const options of [{ abortOnSubscribe: true }, { abortOnEof: true }, { abortOnRelease: true }]) {
    const ctx = api(), h = request(payload, options); await response(ctx, h, 408, 'COMMUNITY_REQUEST_CANCELLED');
    await flush(); assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  }
});
for (const cancelMode of ['normal', 'pending', 'reject', 'throw']) test(`Abort settles an unfinished stream with ${cancelMode} cancellation`, async () => {
  const ctx = api(), h = request(payload, { keepOpen: true, cancelMode }), state = observe(ctx.route.POST(h.req));
  try {
    await flush(); assert.equal(state.settled, false); h.controller.abort(); await flush();
    assert.equal(state.settled, true); assert.equal(state.response.status, 408); assertClean(h);
    assert.equal(ctx.calls.writes.length, 0);
  } finally { if (!state.settled) { h.finish(); await state.done; } }
});
for (const cancelMode of ['normal', 'pending', 'reject']) test(`A stalled upload expires at 8 seconds with ${cancelMode} cancellation`, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request('', { waiting: true, cancelMode }), state = observe(ctx.route.POST(h.req));
  try {
    await flush(); t.mock.timers.tick(DEADLINE - 1); await flush(); assert.equal(state.settled, false);
    t.mock.timers.tick(1); await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 408);
    assert.equal((await state.response.json()).code, 'COMMUNITY_REQUEST_TIMEOUT'); assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  } finally { if (!state.settled) { h.finish(); await state.done; } t.mock.timers.reset(); }
});
test('The 8-second deadline bounds the whole upload without restarting for arriving chunks', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request('', { waiting: true }), state = observe(ctx.route.POST(h.req));
  try {
    await flush(); t.mock.timers.tick(4000); h.streamController.enqueue(encode(' ')); await flush();
    t.mock.timers.tick(3999); h.streamController.enqueue(encode(' ')); await flush(); assert.equal(state.settled, false);
    t.mock.timers.tick(1); await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 408);
    assertClean(h); assert.equal(ctx.calls.writes.length, 0);
  } finally { if (!state.settled) { h.finish(); await state.done; } t.mock.timers.reset(); }
});
for (const interruption of ['abort', 'deadline']) test(`A late read result cannot revive a request after ${interruption}`, async t => {
  if (interruption === 'deadline') t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request(payload, { delayedRead: true }), state = observe(ctx.route.POST(h.req));
  try {
    await flush(); if (interruption === 'abort') h.controller.abort(); else t.mock.timers.tick(DEADLINE);
    await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 408); assertClean(h);
    h.settleRead(); await flush(); assert.equal(ctx.calls.writes.length, 0); assert.equal(h.stats.reads, 1);
  } finally { if (!state.settled) { h.settleRead(); h.finish(); await state.done; } if (interruption === 'deadline') t.mock.timers.reset(); }
});
test('Overflow rejects immediately when transport cancellation stalls, rejects or throws', async () => {
  for (const cancelMode of ['pending', 'reject', 'throw']) {
    const ctx = api(), h = request(' '.repeat(LIMIT + 1), { keepOpen: true, cancelMode }), state = observe(ctx.route.POST(h.req));
    try {
      await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 413); assertClean(h);
      assert.equal(ctx.calls.writes.length, 0);
    } finally { if (!state.settled) { h.finish(); await state.done; } }
  }
});
test('Abort during initial identity, final review and final moderator guards blocks the write RPC', async () => {
  for (const phase of ['identity', 'review', 'moderator']) {
    const h = request(phase === 'moderator' ? JSON.stringify({ action: 'moderate', postId, status: 'hidden' }) : payload,
      { method: phase === 'moderator' ? 'PATCH' : 'POST' });
    const ctx = api({ profile: { email, is_admin: phase === 'moderator', is_community_moderator: false },
      onRead: phase === 'identity' ? () => h.controller.abort() : undefined,
      onReview: ({ review }) => { if (review === (phase === 'moderator' ? 3 : 2)) h.controller.abort(); } });
    await response(ctx, h, 408, 'COMMUNITY_REQUEST_CANCELLED'); assert.equal(ctx.calls.writes.length, 0);
    if (phase === 'identity') { assert.equal(h.stats.acquired, 0); h.finish(); } else assertClean(h);
  }
});
test('Permission, profile, ownership and distributed rate decisions still block before successful writes', async () => {
  const moderated = api(), patch = request(JSON.stringify({ action: 'moderate', postId, status: 'hidden' }), { method: 'PATCH' });
  await response(moderated, patch, 403, 'FORBIDDEN'); assert.equal(moderated.calls.writes.length, 0);
  const unprofiled = api({ communityProfile: null }), reply = request();
  await response(unprofiled, reply, 409, 'PROFILE_REQUIRED'); assert.equal(unprofiled.calls.writes.length, 0);
  for (const [message, status, code] of [['JL_COMMUNITY_FORBIDDEN', 403, 'FORBIDDEN'], ['JL_COMMUNITY_LIMIT', 429, 'RATE_LIMITED']]) {
    const ctx = api({ rpcError: { message } }), h = request(); await response(ctx, h, status, code); assertClean(h);
    assert.equal(ctx.calls.writes.length, 1);
  }
});
test('Completed success and failures clear each deadline and listener exactly once', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const scheduled = t.mock.method(globalThis, 'setTimeout'), cleared = t.mock.method(globalThis, 'clearTimeout');
    const ctx = api();
    const requests = [request(), request('{'), request('', { readError: new Error('SYNTHETIC_PRIVATE_TRANSPORT') })];
    for (let i = 0; i < requests.length; i++) { await response(ctx, requests[i], [200, 400, 503][i]); assertClean(requests[i]); }
    assert.equal(scheduled.mock.callCount(), 3); assert.equal(cleared.mock.callCount(), 3);
    assert.ok(scheduled.mock.calls.every(call => call.arguments[1] === DEADLINE));
    t.mock.timers.tick(DEADLINE * 2); for (const h of requests) h.controller.abort(); await flush();
    assert.equal(ctx.calls.writes.length, 1); for (const h of requests) assertClean(h);
  } finally { t.mock.restoreAll(); t.mock.timers.reset(); }
});

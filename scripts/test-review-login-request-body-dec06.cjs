// Real reader/route with native requests and streams; isolated synthetic
// dependencies. The final case uses real bcrypt and the existing PGlite fixture.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..'), local = createRequire(path.join(root, 'package.json'));
const swc = local('next/dist/build/swc');
const URL = 'https://review-isolated.invalid/api/auth/review-login';
const LIMIT = 2048, DEADLINE = 8000;
const payload = JSON.stringify({ email: 'learner@example.invalid', password: 'A'.repeat(43) });
const encode = value => new TextEncoder().encode(value);
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const identity = () => ({ email: 'learner@example.invalid', paid: false, admin: false });

function api({ configured = true, originStatus, beforeVerify, verify, onDatabase } = {}) {
  const calls = { databases: 0, verify: [], sessions: 0, reads: 0 };
  const database = { synthetic: true };
  const json = (body, status = 200) => Response.json(body, { status,
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
  const stubs = {
    'lib/account-session.js': { normalizeAccountEmail: value => value, JL_ACCOUNT_COOKIE: 'synthetic-review-cookie',
      createAccountSession() { calls.sessions++; return 'synthetic-review-token'; },
      readAccountSession() { calls.reads++; return { expiresAt: Math.floor(Date.now() / 1000) + 60 }; } },
    'lib/apple-review-login-policy.js': { reviewLoginConfiguration: () => configured ? { synthetic: true } : null,
      isMarkedReviewSession: () => false, validatedReviewSessionFields: () => null },
    'lib/apple-review-policy.js': { matchesAppleReviewBinding: () => false },
    'lib/subscription-access.js': { resolveSubscriptionAccess() { throw new Error('Unexpected provider access'); } },
    'lib/course-progress-server.js': { getAccountDatabase() { calls.databases++; onDatabase?.(); return database; }, accountJson: json },
    'lib/account-deletion.js': { requireDeletionOrigin() {
      if (originStatus) throw Object.assign(new Error('SYNTHETIC_PRIVATE_ORIGIN'), { status: originStatus });
    } },
    bcryptjs: { compare() { throw new Error('Unexpected credential check in transport unit test'); } },
  };
  const sandbox = vm.createContext({ Buffer, Response, TextDecoder, Uint8Array,
    setTimeout: (...args) => setTimeout(...args), clearTimeout: (...args) => clearTimeout(...args),
    process: { env: { NODE_ENV: 'production' } }, fetch() { throw new Error('Unexpected network request'); } });
  const cache = new Map();
  function load(relative) {
    if (Object.hasOwn(stubs, relative)) return stubs[relative];
    if (cache.has(relative)) return cache.get(relative).exports;
    const filename = path.join(root, relative), module = { exports: {} }; cache.set(relative, module);
    const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename,
      jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' }, module: { type: 'commonjs' } });
    vm.runInContext(`(function(require,module,exports){${code}\n})`, sandbox)(id => {
      if (Object.hasOwn(stubs, id)) return stubs[id];
      if (id === 'crypto') return local('node:crypto');
      if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), `${id}.js`)).replace(/\\/g, '/'));
      throw new Error(`Unexpected dependency ${id}`);
    }, module, module.exports);
    return module.exports;
  }
  const helper = load('lib/apple-review-login.js');
  stubs['lib/apple-review-login.js'] = { ...helper, async verifyReviewLogin(db, args) {
    assert.equal(db, database); calls.verify.push(args); beforeVerify?.();
    return verify ? verify(args, helper.ReviewLoginError) : identity();
  } };
  return { post: load('app/api/auth/review-login/route.js').POST, calls, helper };
}

function request(input = payload, options = {}) {
  const { waiting = false, keepOpen = false, chunkSize = LIMIT, cancelMode = 'normal',
    abortOnAcquire = false, abortOnSubscribe = false, abortOnEof = false, abortOnRelease = false,
    delayedRead = false, readError, nonBytes = false } = options;
  const bytes = typeof input === 'string' ? encode(input) : input;
  const stats = { acquired: 0, reads: 0, cancelCalls: 0, cancelled: 0, released: 0, listeners: 0, removed: 0, closed: false };
  const controller = new AbortController(); let streamController, offset = 0, delayed;
  const stream = new ReadableStream({
    start(value) { streamController = value; },
    pull(value) {
      if (waiting) return;
      if (readError) { stats.closed = true; value.error(readError); return; }
      if (offset === bytes.length) { if (!keepOpen) { stats.closed = true; value.close(); } return; }
      value.enqueue(nonBytes ? 'SYNTHETIC_PRIVATE_NONBYTE' : bytes.slice(offset, offset + chunkSize));
      offset += Math.min(chunkSize, bytes.length - offset);
    },
    cancel() {
      stats.cancelled++;
      if (cancelMode === 'pending') return new Promise(() => {});
      if (cancelMode === 'reject') return Promise.reject(new Error('SYNTHETIC_PRIVATE_CANCEL'));
    },
  });
  const req = new Request(URL, { method: 'POST', body: stream, duplex: 'half', signal: controller.signal,
    headers: { origin: 'https://review-isolated.invalid', 'content-type': 'application/json' } });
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
    if (abortOnAcquire) controller.abort();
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
function noVerification(ctx) {
  assert.equal(ctx.calls.databases, 0); assert.equal(ctx.calls.verify.length, 0); assert.equal(ctx.calls.sessions, 0);
}
async function result(ctx, h, status) {
  const response = await ctx.post(h.req); assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.equal(response.headers.get('vary'), 'Cookie');
  const body = await response.json(); assert.doesNotMatch(JSON.stringify(body), /SYNTHETIC_PRIVATE/);
  if (status === 401) { assert.deepEqual(body, { success: false, message: 'Die Anmeldung konnte nicht bestätigt werden.' }); assert.equal(response.headers.get('set-cookie'), null); }
  return { response, body };
}

test('Valid input, exact 2048 wire bytes, one-byte UTF-8 chunks and the original initial-BOM handling survive', async () => {
  for (const [input, options] of [[payload, {}], [' '.repeat(LIMIT - encode(payload).length) + payload, {}],
    [payload.replace('learner', 'gämse漢字'), { chunkSize: 1 }], ['\ufeff' + payload, { chunkSize: 1 }]]) {
    const ctx = api(), h = request(input, options), { response, body } = await result(ctx, h, 200);
    assertClean(h); assert.deepEqual(body, { success: true, paid: false, admin: false });
    assert.equal(ctx.calls.verify.length, 1); assert.equal(ctx.calls.sessions, 1);
    assert.equal(ctx.calls.verify[0].email, JSON.parse(input.replace(/^\ufeff/, '')).email);
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=60; Secure/);
  }
});
test('Disabled configuration and existing origin/type denials stay ahead of body/database work', async () => {
  for (const [options, status] of [[{ configured: false }, 503], [{ originStatus: 403 }, 403], [{ originStatus: 415 }, 415]]) {
    const ctx = api(options), h = request(); await result(ctx, h, status);
    assert.equal(h.stats.acquired, 0); noVerification(ctx); h.finish();
  }
});
test('Actual byte overflow, fatal UTF-8, malformed JSON and the exact two-key schema keep generic 401', async () => {
  for (const [input, options] of [[' '.repeat(LIMIT + 1), { keepOpen: true }],
    ['', {}], ['{', {}], ['null', {}], ['[]', {}], ['{}', {}], [JSON.stringify({ email: 'x', password: 'x', admin: true }), {}],
    [new Uint8Array([123, 34, 120, 34, 58, 34, 195, 40, 34, 125]), {}], ['\ufeff\ufeff' + payload, {}], [' \ufeff' + payload, {}],
    [payload, { nonBytes: true }]]) {
    const ctx = api(), h = request(input, options); await result(ctx, h, 401); assertClean(h); noVerification(ctx);
  }
});
test('Transport rejection cannot forge ReviewLoginError 429/503 or any arbitrary public message/status', async () => {
  for (const status of [401, 403, 408, 413, 429, 503]) {
    const ctx = api(), h = request('', { readError: Object.assign(new Error('SYNTHETIC_PRIVATE_TRANSPORT'), { status }) });
    await result(ctx, h, 401); assertClean(h); noVerification(ctx);
  }
  const ctx = api(), h = request('', { readError: new ctx.helper.ReviewLoginError(429) });
  await result(ctx, h, 401); assertClean(h); noVerification(ctx);
});
test('Bodyless/locked input stays generic 401 and never releases another consumer\'s reader', async () => {
  const ctx = api(), req = new Request(URL, { method: 'POST' }); await result(ctx, { req }, 401); noVerification(ctx);
  const h = request(), owner = h.req.body.getReader();
  try { await result(ctx, h, 401); assert.equal(h.req.body.locked, true); assert.equal(h.stats.cancelCalls, 0); assert.equal(h.stats.released, 0); noVerification(ctx); }
  finally { await owner.cancel(); owner.releaseLock(); }
});
test('Already-aborted input does no body acquisition, database, verification or session work', async () => {
  const ctx = api(), h = request(); h.controller.abort(); await result(ctx, h, 401);
  assert.equal(h.stats.acquired, 0); assert.equal(h.stats.listeners, 0); noVerification(ctx); h.finish();
});
test('Abort during reader acquisition, listener registration, EOF and cleanup cannot reach verification', async () => {
  for (const options of [{ abortOnAcquire: true }, { abortOnSubscribe: true }, { abortOnEof: true }, { abortOnRelease: true }]) {
    const ctx = api(), h = request(payload, options); await result(ctx, h, 401); await flush(); assertClean(h); noVerification(ctx);
  }
});
for (const cancelMode of ['normal', 'pending', 'reject', 'throw']) test(`Abort settles an incomplete body with ${cancelMode} cleanup and generic 401`, async () => {
  const ctx = api(), h = request(payload, { keepOpen: true, cancelMode }), state = observe(ctx.post(h.req));
  try {
    await flush(); assert.equal(state.settled, false); h.controller.abort(); await flush();
    assert.equal(state.settled, true); assert.equal(state.response.status, 401); assert.equal(state.response.headers.get('set-cookie'), null);
    assertClean(h); noVerification(ctx);
  } finally { if (!state.settled) { h.finish(); await state.done; } }
});
for (const cancelMode of ['normal', 'pending', 'reject']) test(`A never-delivering body reaches its 8-second deadline with ${cancelMode} cleanup`, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request('', { waiting: true, cancelMode }), state = observe(ctx.post(h.req));
  try {
    await flush(); t.mock.timers.tick(DEADLINE - 1); await flush(); assert.equal(state.settled, false);
    t.mock.timers.tick(1); await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 401);
    assert.equal(state.response.headers.get('set-cookie'), null); assertClean(h); noVerification(ctx);
  } finally { if (!state.settled) { h.finish(); await state.done; } t.mock.timers.reset(); }
});
test('The deadline covers the entire upload, including incremental whitespace chunks', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request('', { waiting: true }), state = observe(ctx.post(h.req));
  try {
    await flush(); t.mock.timers.tick(4000); h.streamController.enqueue(encode(' ')); await flush();
    t.mock.timers.tick(3999); h.streamController.enqueue(encode(' ')); await flush(); assert.equal(state.settled, false);
    t.mock.timers.tick(1); await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 401); assertClean(h); noVerification(ctx);
  } finally { if (!state.settled) { h.finish(); await state.done; } t.mock.timers.reset(); }
});
for (const interruption of ['abort', 'deadline']) test(`A delayed read result cannot restart verification after ${interruption}`, async t => {
  if (interruption === 'deadline') t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = api(), h = request(payload, { delayedRead: true }), state = observe(ctx.post(h.req));
  try {
    await flush(); if (interruption === 'abort') h.controller.abort(); else t.mock.timers.tick(DEADLINE);
    await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 401); assertClean(h);
    h.settleRead(); await flush(); noVerification(ctx); assert.equal(h.stats.reads, 1);
  } finally { if (!state.settled) { h.settleRead(); h.finish(); await state.done; } if (interruption === 'deadline') t.mock.timers.reset(); }
});
test('Overflow never waits for pending, rejected or throwing cancellation', async () => {
  for (const cancelMode of ['pending', 'reject', 'throw']) {
    const ctx = api(), h = request(' '.repeat(LIMIT + 1), { keepOpen: true, cancelMode }), state = observe(ctx.post(h.req));
    try { await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 401); assertClean(h); noVerification(ctx); }
    finally { if (!state.settled) { h.finish(); await state.done; } }
  }
});
test('Abort immediately before or after awaited verification prevents session construction and cookies', async () => {
  for (const phase of ['database', 'verification']) {
    const h = request(), ctx = api({ onDatabase: phase === 'database' ? () => h.controller.abort() : undefined,
      beforeVerify: phase === 'verification' ? () => h.controller.abort() : undefined });
    await result(ctx, h, 401); assertClean(h); assert.equal(ctx.calls.sessions, 0);
    assert.equal(ctx.calls.verify.length, phase === 'database' ? 0 : 1);
  }
});
test('An aborted in-progress verifier may finish its existing work but cannot create a session/cookie', async () => {
  let finish;
  const h = request(), ctx = api({ verify: () => new Promise(resolve => { finish = () => resolve(identity()); }) });
  const state = observe(ctx.post(h.req)); await flush(); assert.equal(ctx.calls.verify.length, 1);
  h.controller.abort(); await flush(); assert.equal(state.settled, false); assert.equal(ctx.calls.sessions, 0);
  finish(); await flush(); assert.equal(state.settled, true); assert.equal(state.response.status, 401);
  assert.equal(state.response.headers.get('set-cookie'), null); assert.equal(ctx.calls.sessions, 0); assertClean(h);
});
test('Real verifier error statuses remain 401/429/503 without adding a 408 body mapping', async () => {
  for (const status of [401, 429, 503]) {
    const ctx = api({ verify: (_args, ReviewLoginError) => { throw new ReviewLoginError(status); } }), h = request();
    await result(ctx, h, status); assertClean(h); assert.equal(ctx.calls.sessions, 0);
  }
});
test('Completed good/invalid/transport requests remove their one timer and listener exactly once', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const scheduled = t.mock.method(globalThis, 'setTimeout'), cleared = t.mock.method(globalThis, 'clearTimeout'), ctx = api();
    const cases = [[request(), 200], [request('{'), 401], [request('', { readError: new Error('SYNTHETIC_PRIVATE_TRANSPORT') }), 401]];
    for (const [h, status] of cases) { await result(ctx, h, status); assertClean(h); }
    assert.equal(scheduled.mock.callCount(), 3); assert.equal(cleared.mock.callCount(), 3);
    assert.ok(scheduled.mock.calls.every(call => call.arguments[1] === DEADLINE));
    t.mock.timers.tick(DEADLINE * 2); for (const [h] of cases) h.controller.abort(); await flush();
    assert.equal(ctx.calls.sessions, 1); for (const [h] of cases) assertClean(h);
  } finally { t.mock.restoreAll(); t.mock.timers.reset(); }
});

test('Real isolated PostgreSQL attempt and bcrypt may finish after abort, but the actual route emits no cookie', async t => {
  const filename = path.join(__dirname, 'test-apple-review-login.cjs'), source = fs.readFileSync(filename, 'utf8');
  const end = source.indexOf('\ntest('), fixtureModule = { exports: {} }; assert(end > 0);
  new Function('require', 'module', 'exports', '__dirname', source.slice(0, end) + '\nmodule.exports={fixture,context};')(
    createRequire(filename), fixtureModule, fixtureModule.exports, __dirname);
  const data = await fixtureModule.exports.fixture(t), ctx = fixtureModule.exports.context(data);
  const controller = new AbortController(); let reserved = false;
  data.database.afterRpc = async name => { if (name === 'reserve_apple_review_login_attempt') { reserved = true; controller.abort(); } };
  const req = new Request(ctx.request(), { signal: controller.signal });
  const denied = await ctx.load('app/api/auth/review-login/route.js').POST(req);
  assert.equal(reserved, true); assert.equal(denied.status, 401); assert.equal(denied.headers.get('set-cookie'), null);
  assert.deepEqual(await denied.json(), { success: false, message: 'Die Anmeldung konnte nicht bestätigt werden.' });
  assert.deepEqual((await data.pg.query('SELECT bucket_kind,attempts FROM public.apple_review_login_limits ORDER BY bucket_kind')).rows,
    [{ bucket_kind: 'account', attempts: 1 }, { bucket_kind: 'ip', attempts: 1 }]);
  assert.equal(data.calls.mail, 0);
  data.database.afterRpc = null;
  const good = await ctx.load('app/api/auth/review-login/route.js').POST(ctx.request());
  assert.equal(good.status, 200); assert.match(good.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  assert.deepEqual(await good.json(), { success: true, paid: false, admin: false }); assert.equal(data.calls.mail, 0);
});

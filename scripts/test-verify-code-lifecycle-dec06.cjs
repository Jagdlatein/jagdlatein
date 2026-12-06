// Actual route and shared reader, native Requests, lexical synthetic config.
// Every DB/CAS/bcrypt/subscription/signing/cookie dependency is isolated.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const swc = local('next/dist/build/swc');
const { restoreVerifyCodeBeforeLifecycle } = require('./helpers/verify-code-lifecycle-dec06.cjs');
const EMAIL = 'verify-lifecycle@example.invalid', GENERATION = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-06T18:00:00Z'), EXPIRES = new Date(NOW + 600000).toISOString();
const CANCELLED = 'Die Anfrage wurde abgebrochen. Bitte versuche es erneut.';
const encode = text => new TextEncoder().encode(text), flush = async () => { for (let n = 0; n < 45; n++) await Promise.resolve(); };
const gate = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

function fixture(options = {}) {
  const entered = gate(), continuation = gate(), auth = createLoader()('lib/auth-request-body.js');
  const calls = { clients: 0, config: 0, cookies: 0, cookieWrites: [], queries: [], comparisons: [], subscriptions: [], signings: [], logs: [] };
  let now = NOW, row = { email: EMAIL, code_hash: 'synthetic:123456', expires_at: EXPIRES, attempts: options.attempts || 0, requested_at: new Date(NOW - 60000).toISOString() };
  if (options.expired) row.expires_at = new Date(NOW).toISOString();
  if (options.noCode) row = null;
  const Clock = class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
  async function boundary(name, value) {
    if (name === options.pause) { entered.resolve(); await continuation.promise; }
    if (options.rejectAt === name) throw typeof options.rejection === 'function' ? options.rejection(auth) : options.rejection;
    return value;
  }
  function from(table) {
    let operation = 'read', columns = '', values, filters = [];
    const query = {
      select(value) { columns = value; return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      ilike(key, value) { filters.push([key, value]); return query; },
      update(value) { operation = 'update'; values = value; return query; },
      delete() { operation = 'delete'; return query; },
      async maybeSingle() {
        const stage = table === 'userprofile' ? 'profile' : operation === 'read' ? 'codeRead' : operation === 'update' ? 'attempt' : columns ? 'consume' : 'expiredCleanup';
        calls.queries.push({ table, operation, columns, filters: structuredClone(filters), values: values && structuredClone(values), stage });
        if (options.dbErrorAt === stage) return boundary(stage, { data: null, error: { code: 'SYNTHETIC_DB_ERROR' } });
        if (table === 'userprofile') return boundary(stage, { data: Object.hasOwn(options, 'profile') ? options.profile : { email: EMAIL, is_premium: false, is_admin: false, account_generation: GENERATION }, error: null });
        assert.equal(table, 'login_codes');
        const matches = row && filters.every(([key, value]) => row[key] === value);
        if (operation === 'read') return boundary(stage, { data: matches ? Object.fromEntries(columns.split(',').map(key => key.trim()).map(key => [key, row[key]])) : null, error: null });
        if (!matches || options.noMatchAt === stage) return boundary(stage, { data: null, error: null });
        if (operation === 'update') row = { ...row, ...values }; else row = null;
        return boundary(stage, { data: { email: EMAIL }, error: null });
      },
      then(resolve, reject) { return query.maybeSingle().then(resolve, reject); },
    };
    return query;
  }
  const stubs = {
    'next/server': { NextResponse: { json: (body, config) => Response.json(body, config) } },
    'next/headers': { cookies: async () => { calls.cookies++; return boundary('cookies', { set: value => calls.cookieWrites.push(value) }); } },
    '@supabase/supabase-js': { createClient(url, key, config) { calls.clients++; assert.equal(url, 'https://synthetic.invalid'); assert.equal(key, 'synthetic-not-a-key'); assert.equal(config.auth.persistSession, false); return { from }; } },
    bcryptjs: { compare: async (code, hash) => { calls.comparisons.push({ code, hash }); return boundary('compare', hash === `synthetic:${code}`); } },
    '../../../../lib/account-session': {
      ACCOUNT_SESSION_MAX_AGE: 3456000, JL_ACCOUNT_COOKIE: 'fixture-account',
      isAccountSessionConfigured() { calls.config++; return options.configured !== false; },
      isAccountGenerationEnabled: () => options.generation === true,
      normalizeAccountEmail: value => typeof value === 'string' ? value.trim().toLowerCase() : '',
      createAccountSession(email, timestamp, claims) { calls.signings.push({ email, timestamp, claims }); options.abortOnSigning?.(); if (options.signingError) throw options.signingError; return options.noToken ? null : 'synthetic-session-token'; },
    },
    '../../../../lib/subscription-access': { async resolveSubscriptionAccess(client, email, config) { calls.subscriptions.push({ email, config }); return boundary('subscription', options.subscription || { paid: false, paidUntil: null, accessType: 'none' }); } },
    '../../../../lib/auth-request-body': auth,
  };
  const filename = path.join(root, 'app/api/auth/verify-code/route.js'), source = fs.readFileSync(filename, 'utf8');
  const { code } = swc.transformSync(source, { filename, jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' }, module: { type: 'commonjs' } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'process', 'console', 'Date', code)(id => {
    assert.ok(Object.hasOwn(stubs, id), 'Unexpected real dependency: ' + id); return stubs[id];
  }, module, module.exports, { env: Object.freeze({ NODE_ENV: 'production', SUPABASE_URL: 'https://synthetic.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-not-a-key' }) }, { error(...args) { calls.logs.push(args); } }, Clock);
  return { post: module.exports.POST, calls, entered: entered.promise, resume: () => continuation.resolve(), row: () => row && structuredClone(row), advance: ms => { now += ms; },
    replaceCode() { row = { email: EMAIL, code_hash: 'synthetic:654321', expires_at: EXPIRES, attempts: 0, requested_at: new Date(now).toISOString() }; }, auth };
}
function request({ code = '123456', body, signal, type = 'application/json', stream } = {}) {
  const abort = new AbortController();
  const req = new Request('https://isolated.invalid/api/auth/verify-code', { method: 'POST', headers: { 'content-type': type }, body: stream || (body === undefined ? JSON.stringify({ email: EMAIL, code }) : body), signal: signal || abort.signal, ...(stream ? { duplex: 'half' } : {}) });
  return { req, abort };
}
function noIssuance(h) { assert.equal(h.calls.signings.length, 0); assert.deepEqual(h.calls.cookieWrites, []); assert.equal(h.calls.queries.some(value => value.stage === 'consume'), false); }
async function status(h, sent, expected, message) {
  const response = await h.post(sent.req), body = await response.json(); assert.equal(response.status, expected); if (message) assert.equal(body.message, message); return body;
}

for (const pause of ['cookies', 'codeRead', 'attempt', 'compare', 'profile', 'subscription', 'consume', 'expiredCleanup']) {
  test(`Abort during ${pause} blocks the next new action and all cookies without rolling back begun writes`, async () => {
    const h = fixture({ pause, expired: pause === 'expiredCleanup' }), sent = request(), pending = h.post(sent.req);
    await h.entered; const before = h.row(); sent.abort.abort(); h.resume();
    const response = await pending; assert.equal(response.status, 408); assert.equal((await response.json()).message, CANCELLED); assert.deepEqual(h.calls.cookieWrites, []);
    if (pause === 'consume') { assert.equal(before, null); assert.equal(h.row(), null); assert.equal(h.calls.signings.length, 1); }
    else noIssuance(h);
    if (['attempt', 'compare', 'profile', 'subscription'].includes(pause)) assert.equal(h.row().attempts, 1, 'Already reserved attempt remains reserved');
    if (pause === 'codeRead') { assert.equal(h.row().attempts, 0); assert.equal(h.calls.queries.length, 1); }
    if (pause === 'attempt') assert.equal(h.calls.comparisons.length, 0);
    if (pause === 'compare') assert.equal(h.calls.queries.some(value => value.stage === 'profile'), false);
    if (pause === 'profile') assert.equal(h.calls.subscriptions.length, 0);
    if (pause === 'subscription') assert.equal(h.row().code_hash, 'synthetic:123456');
    if (pause === 'expiredCleanup') assert.equal(h.row(), null, 'Begun expired-code cleanup is not undone');
    assert.equal(h.calls.logs.length, 0);
  });
}

test('A pre-aborted native request never enters DB workflow; an expired read aborted before cleanup never deletes', async () => {
  const first = fixture(), sent = request(); sent.abort.abort(); await status(first, sent, 408, CANCELLED); assert.equal(first.calls.clients, 0); noIssuance(first);
  const expired = fixture({ pause: 'codeRead', expired: true }), late = request(), pending = expired.post(late.req); await expired.entered; late.abort.abort(); expired.resume();
  assert.equal((await pending).status, 408); assert.equal(expired.row().attempts, 0); assert.equal(expired.calls.queries.length, 1); noIssuance(expired);
});

test('Activity is checked after synchronous signing before a new code consumption starts', async () => {
  const sent = request(), h = fixture({ abortOnSigning: () => sent.abort.abort() });
  await status(h, sent, 408, CANCELLED); assert.equal(h.calls.signings.length, 1); assert.equal(h.row().attempts, 1); assert.equal(h.calls.queries.some(value => value.stage === 'consume'), false); assert.deepEqual(h.calls.cookieWrites, []);
});

test('An unaborted successful code remains single-use with exact hash-scoped consumption and cookie attributes', async () => {
  const h = fixture({ generation: true }), body = await status(h, request(), 200);
  assert.deepEqual(body, { success: true, paid: false, admin: false, message: 'Login erfolgreich.' }); assert.equal(h.row(), null);
  assert.deepEqual(h.calls.queries.find(value => value.stage === 'attempt').filters, [['email', EMAIL], ['code_hash', 'synthetic:123456'], ['attempts', 0]]);
  assert.deepEqual(h.calls.queries.find(value => value.stage === 'consume').filters, [['email', EMAIL], ['code_hash', 'synthetic:123456']]);
  assert.equal(h.calls.signings[0].claims.accountGeneration, GENERATION); assert.equal(h.calls.signings[0].claims.authenticatedAt, NOW / 1000);
  assert.deepEqual(h.calls.cookieWrites.map(value => value.name), ['jl_session', 'jl_email', 'fixture-account', 'jl_paid', 'jl_admin']);
  assert.ok(h.calls.cookieWrites.every(value => value.httpOnly === true && value.sameSite === 'lax' && value.secure === true && value.path === '/'));
  assert.equal(h.calls.cookieWrites[2].maxAge, 3456000); assert.equal(h.calls.cookieWrites[3].maxAge, 0); assert.equal(h.calls.cookieWrites[4].maxAge, 0);
  const count = h.calls.cookieWrites.length; await status(h, request(), 400, 'Login-Code ungültig oder abgelaufen.'); assert.equal(h.calls.cookieWrites.length, count);
});

test('Paid/admin/current-generation policy and no-token failures retain their exact previous behavior', async () => {
  const paid = fixture({ generation: true, subscription: { paid: true, paidUntil: '2026-12-10T18:00:00Z', accessType: 'synthetic-active' } }); await status(paid, request(), 200);
  assert.equal(paid.calls.signings[0].claims.paid, true); assert.equal(paid.calls.signings[0].claims.admin, false); assert.equal(paid.calls.signings[0].claims.accessType, 'synthetic-active'); assert.equal(paid.calls.cookieWrites.find(value => value.name === 'jl_paid').value, '1');
  const admin = fixture({ profile: { email: EMAIL, is_admin: true, is_premium: false } }); await status(admin, request(), 200); assert.equal(admin.calls.subscriptions.length, 0); assert.equal(admin.calls.signings[0].claims.admin, true); assert.equal(admin.calls.signings[0].claims.paid, false); assert.equal(admin.calls.cookieWrites.find(value => value.name === 'jl_admin').value, '1');
  const generation = fixture({ generation: true, profile: { email: EMAIL, is_admin: false, is_premium: false, account_generation: 'invalid' } }); await status(generation, request(), 503); noIssuance(generation);
  const noToken = fixture({ noToken: true }); await status(noToken, request(), 503); assert.equal(noToken.calls.queries.some(value => value.stage === 'consume'), false); assert.deepEqual(noToken.calls.cookieWrites, []);
});

test('Five failed attempts and lockout retain requested_at; parallel attempts keep compare-and-swap bounds', async () => {
  const h = fixture(), original = h.row();
  for (let round = 0; round < 5; round++) {
    const responses = await Promise.all(Array.from({ length: 8 }, () => h.post(request({ code: '999999' }).req)));
    assert.equal(responses.filter(value => value.status === 400).length, 1); assert.equal(responses.filter(value => value.status === 429).length, 7);
  }
  assert.deepEqual(h.row(), { ...original, attempts: 5 }); assert.equal(h.calls.comparisons.length, 5); await status(h, request(), 429); noIssuance(h);
  assert.ok(h.calls.queries.filter(value => value.stage === 'attempt').every(value => value.filters.some(([key]) => key === 'attempts')));
});

test('Concurrent valid verification has one winner and cannot issue a second session or consume twice', async () => {
  const h = fixture(), responses = await Promise.all(Array.from({ length: 8 }, () => h.post(request().req)));
  assert.equal(responses.filter(value => value.status === 200).length, 1); assert.equal(responses.filter(value => value.status === 429).length, 7);
  assert.equal(h.calls.signings.length, 1); assert.equal(h.calls.cookieWrites.length, 5); assert.equal(h.calls.queries.filter(value => value.stage === 'consume').length, 1);
});

for (const pause of ['compare', 'profile', 'subscription', 'consume']) test(`An intervening replacement code during ${pause} is never consumed by the old hash`, async () => {
  const h = fixture({ pause }), sent = request(), pending = h.post(sent.req); await h.entered; h.replaceCode(); const replacement = h.row(); h.resume();
  const response = await pending;
  if (pause === 'consume') assert.equal(response.status, 200, 'Already completed old-code consumption retains its established success semantics');
  else { assert.equal(response.status, 400); assert.deepEqual(h.calls.cookieWrites, []); }
  assert.deepEqual(h.row(), replacement); assert.equal(h.row().attempts, 0);
  assert.deepEqual(h.calls.queries.find(value => value.stage === 'consume').filters, [['email', EMAIL], ['code_hash', 'synthetic:123456']]);
});

test('A code replaced while its read is pending cannot reserve an attempt or compare the replacement', async () => {
  const h = fixture({ pause: 'codeRead' }), pending = h.post(request().req); await h.entered; h.replaceCode(); const replacement = h.row(); h.resume();
  assert.equal((await pending).status, 429); assert.deepEqual(h.row(), replacement); assert.equal(h.calls.comparisons.length, 0); noIssuance(h);
});

test('Expired challenge cleanup and the existing post-profile expiry guard retain their exact boundaries', async () => {
  const expired = fixture({ expired: true, attempts: 5 }); await status(expired, request(), 400, 'Login-Code ist abgelaufen.'); assert.equal(expired.row(), null); noIssuance(expired);
  assert.deepEqual(expired.calls.queries.find(value => value.stage === 'expiredCleanup').filters, [['email', EMAIL], ['code_hash', 'synthetic:123456']]);
  const duringProfile = fixture({ pause: 'profile' }), sent = request(), pending = duringProfile.post(sent.req); await duringProfile.entered; duringProfile.advance(600000); duringProfile.resume(); assert.equal((await pending).status, 400); assert.equal(duringProfile.calls.subscriptions.length, 0); noIssuance(duringProfile);
});

test('DB result errors, no-match/CAS outcomes and profile failures keep previous statuses without cookies', async () => {
  for (const stage of ['codeRead', 'attempt', 'profile', 'consume']) {
    const h = fixture({ dbErrorAt: stage }); await status(h, request(), stage === 'profile' ? 400 : 500); assert.deepEqual(h.calls.cookieWrites, []);
  }
  for (const [options, expected] of [[{ noCode: true }, 400], [{ noMatchAt: 'attempt' }, 429], [{ noMatchAt: 'consume' }, 400], [{ profile: null }, 400], [{ profile: { email: 'different@example.invalid' } }, 400]]) { const h = fixture(options); await status(h, request(), expected); assert.deepEqual(h.calls.cookieWrites, []); }
});

test('Bcrypt/subscription exceptions and foreign status-shaped errors preserve500/503 mapping', async () => {
  for (const stage of ['compare', 'subscription']) for (const rejection of [new Error('SYNTHETIC_PRIVATE_FAILURE'), { status: 408, message: 'SYNTHETIC_PRIVATE_FAILURE' }, { status: 503, message: 'SYNTHETIC_PRIVATE_FAILURE' }]) {
    const h = fixture({ rejectAt: stage, rejection }), expected = rejection.status === 503 ? 503 : 500, body = await status(h, request(), expected);
    assert.doesNotMatch(body.message, /SYNTHETIC_PRIVATE/); noIssuance(h);
  }
  const h = fixture({ rejectAt: 'subscription', rejection: auth => new auth.AuthRequestBodyError(CANCELLED, 408) }); await status(h, request(), 408, CANCELLED); noIssuance(h);
});

test('Body byte/BOM/invalid-body/config checks still use the actual shared unprojected reader', async () => {
  const valid = JSON.stringify({ email: EMAIL, code: '123456' }), exact = '\uFEFF' + valid + ' '.repeat(4096 - encode('\uFEFF' + valid).length);
  const h = fixture(); await status(h, request({ body: exact }), 200);
  for (const [body, expected] of [['{', 400], ['null', 400], ['[]', 400], [valid + ' '.repeat(4097), 413]]) { const h = fixture(); await status(h, request({ body }), expected); noIssuance(h); }
  const type = fixture(); await status(type, request({ type: 'text/plain' }), 415); assert.equal(type.calls.config, 0);
  const unconfigured = fixture({ configured: false }); await status(unconfigured, request(), 503); assert.equal(unconfigured.calls.clients, 0);
});

test('A stalled body retains one8000ms deadline and nonblocking cancel; late bytes never begin verification', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let controller, cancel = 0;
  const stream = new ReadableStream({ start(value) { controller = value; }, cancel() { cancel++; return new Promise(() => {}); } }, { highWaterMark: 0 });
  const h = fixture(), sent = request({ stream }); let response;
  const pending = h.post(sent.req).then(value => { response = value; }); await flush();
  t.mock.timers.tick(6000); controller.enqueue(encode('{"email":')); await flush(); t.mock.timers.tick(1999); await flush(); assert.equal(response, undefined);
  t.mock.timers.tick(1); await flush(); await pending; assert.equal(response.status, 408); assert.match((await response.json()).message, /zu lange/); assert.equal(cancel, 1); assert.equal(h.calls.clients, 0); noIssuance(h);
});

test('Strict historical source projection restores the exact prior route and rejects unrelated/guard-position mutations', () => {
  const source = fs.readFileSync(path.join(root, 'app/api/auth/verify-code/route.js'), 'utf8').replaceAll('\r\n', '\n');
  const projected = restoreVerifyCodeBeforeLifecycle(source);
  assert.equal(crypto.createHash('sha256').update(projected).digest('hex'), '94b771a96e90113eafc3e533c4444cffdac0c92199dc0b3860ba4da9db646e27');
  for (const [before, after] of [
    ['name: "jl_session"', 'name: "changed_session"'], ['admin: profile.is_admin === true', 'admin: true'],
    ['.eq("attempts", attempts)', '.eq("attempts", 0)'], ['expiresAt <= Date.now()', 'expiresAt < Date.now()'],
    ['maxAge: 60 * 60 * 24 * 40', 'maxAge: 1'], ['    assertAuthRequestActive(req);\n    if (consumeError)', '    if (consumeError)'],
  ]) { assert(source.includes(before)); assert.throws(() => restoreVerifyCodeBeforeLifecycle(source.replace(before, after))); }
  const moved = source.replace('    assertAuthRequestActive(req);\n    const accountToken', '    const accountToken').replace('    const { data: consumed, error: consumeError }', '    assertAuthRequestActive(req);\n    const { data: consumed, error: consumeError }');
  assert.notEqual(moved, source); assert.throws(() => restoreVerifyCodeBeforeLifecycle(moved));
});

test('All original transport assertion trees and historical parser constants remain exact', () => {
  const parser = local('next/dist/compiled/babel/parser'), source = fs.readFileSync(path.join(root, 'scripts/test-auth-request-limits-nov25.cjs'), 'utf8');
  const ignored = new Set(['start', 'end', 'loc', 'extra', 'comments', 'leadingComments', 'trailingComments', 'innerComments']);
  const clean = value => Array.isArray(value) ? value.map(clean) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !ignored.has(key)).map(([key, child]) => [key, clean(child)])) : value;
  const calls = [], constants = [];
  function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (value.type === 'CallExpression' && value.callee?.type === 'MemberExpression' && value.callee.object?.name === 'assert') calls.push(clean(value));
    if (value.type === 'VariableDeclarator' && ['BASELINE', 'oldBlock', 'newBlock', 'imported'].includes(value.id?.name)) constants.push({ name: value.id.name, init: clean(value.init) });
    for (const child of Object.values(value)) if (Array.isArray(child)) child.forEach(walk); else if (child && typeof child === 'object') walk(child);
  }
  walk(parser.parse(source, { sourceType: 'script' }));
  const sha = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.equal(calls.length, 65); assert.equal(sha(calls), '53ec10d5691a14f9247ea8bde0de2514922c72206d3d655a2df82656cd7c28e4');
  assert.equal(constants.length, 4); assert.equal(sha(constants), '2d30b20f8e95ab923e6e6957bd97de28562e94b4dad7b18a12856726cd426575');
});

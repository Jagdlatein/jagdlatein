const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLoader, root } = require('./helpers/project-module.cjs');
const session = { email: 'learner@example.invalid', accountGeneration: '12345678-1234-4234-9234-123456789abc', version: 3 };
const body = { version: 1, territories: [{ id: 'forest', name: 'Mein Wald', country: 'CH', region: 'ZH', boundary: null }], activeId: 'forest', channels: { email: false, push: false } };
const fakeError = (code = 'ACCOUNT_UNAVAILABLE', status = 503) => Object.assign(new Error('safe'), { code, status });
function harness(options = {}) {
  const current = [];
  let database;
  const loader = createLoader({
    './course-progress-server': { getAccountDatabase() { return database; }, async requireCurrentAccount(db, actor) { current.push(actor); if (options.identityFailsAt === current.length) throw fakeError('SESSION_RENEWAL_REQUIRED', 401); }, sessionRenewalRequired() { return fakeError('SESSION_RENEWAL_REQUIRED', 401); } },
  });
  const core = loader('lib/revier-core.js'), api = loader('lib/revier-server.js');
  const settings = core.normalizeRevierSettings(body);
  const calls = [];
  database = { async rpc(name, args) {
    calls.push({ name, args });
    if (options.rpcError) return { data: null, error: options.rpcError };
    return { data: options.record || { settings: args?.p_settings || settings, revision: name === 'set_account_revier' ? args.p_expected_revision + 1 : 1, worker: { enabled: false } }, error: null };
  } };
  return { loader, api, core, settings, calls, current, database };
}
test('settings reads and writes bind current generation before and after database access', async () => {
  const h = harness();
  const read = await h.api.readRevierAccount(session, h.database);
  assert.equal(read.accountKey, session.accountGeneration);
  assert.equal(read.revision, 1);
  assert.equal(read.deliveryReady, false);
  const saved = await h.api.writeRevierAccount(session, h.settings, 1, h.database);
  assert.equal(saved.revision, 2);
  assert.equal(h.current.length, 4);
  assert.deepEqual(h.calls[1].args, { p_email: session.email, p_account_generation: session.accountGeneration, p_settings: h.settings, p_expected_revision: 1 });
});
test('missing setup and corrupt rows never become confirmed empty preferences', async () => {
  const missing = harness({ rpcError: { code: 'PGRST202', message: 'private SQL details' } });
  await assert.rejects(missing.api.readRevierAccount(session, missing.database), { code: 'REVIER_SETUP_REQUIRED' });
  const corrupt = harness({ record: { settings: {}, revision: 1 } });
  await assert.rejects(corrupt.api.readRevierAccount(session, corrupt.database), { code: 'REVIER_UNAVAILABLE' });
  const response = missing.api.revierErrorResponse(missing.api.revierUnavailable(true));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).setupRequired, true);
});
test('identity and revision conflicts cannot silently overwrite later opt-outs', async () => {
  const h = harness({ rpcError: { message: 'JL_REVIER_REVISION' } });
  await assert.rejects(h.api.writeRevierAccount(session, h.settings, 1, h.database), { code: 'REVIER_REVISION_CHANGED', status: 409 });
  const stale = harness({ identityFailsAt: 2 });
  await assert.rejects(stale.api.readRevierAccount(session, stale.database), { code: 'SESSION_RENEWAL_REQUIRED' });
  assert.throws(() => h.api.requireRevierRequestAccount(new Request('https://jagdlatein.de/api/account/revier', { headers: { 'X-Jagdlatein-Revier-Account': 'other', 'X-Jagdlatein-Revier-Revision': '1' } }), session), { code: 'REVIER_ACCOUNT_CHANGED' });
});
test('both exact account token and bounded canonical revision are required', () => {
  const h = harness();
  for (const revision of ['', '-1', '1.0', '01', '1000000000', 'NaN']) {
    assert.throws(() => h.api.requireRevierRequestAccount(new Request('https://jagdlatein.de/api/account/revier', { headers: { 'X-Jagdlatein-Revier-Account': session.accountGeneration, 'X-Jagdlatein-Revier-Revision': revision } }), session), { code: 'INVALID_REVIER' });
  }
  assert.equal(h.api.requireRevierRequestAccount(new Request('https://jagdlatein.de/api/account/revier', { headers: { 'X-Jagdlatein-Revier-Account': session.accountGeneration, 'X-Jagdlatein-Revier-Revision': '0' } }), session), 0);
});
test('body reader keeps 2MiB wire limit, validates schema and never accepts malformed JSON', async () => {
  const { api, settings } = harness();
  const parsed = await api.readRevierBody(new Request('https://jagdlatein.de/', { method: 'PUT', body: JSON.stringify(body) }));
  assert.deepEqual(parsed, settings);
  await assert.rejects(api.readRevierBody(new Request('https://jagdlatein.de/', { method: 'PUT', headers: { 'content-length': String(api.REVIER_BODY_LIMIT + 1) }, body: '{}' })), { status: 413 });
  await assert.rejects(api.readRevierBody(new Request('https://jagdlatein.de/', { method: 'PUT', body: '{' })), { code: 'INVALID_REVIER' });
  await assert.rejects(api.readRevierBody(new Request('https://jagdlatein.de/', { method: 'PUT', body: JSON.stringify({ ...body, channels: { email: 'yes', push: true } }) })), { code: 'INVALID_REVIER' });
});
test('delivery is inactive by default and requires fresh technical auth, monitor and worker readiness without claiming delivery', () => {
  const { api } = harness();
  const env = { NODE_ENV: 'production', VERCEL_ENV: 'production' };
  const at = Date.now(), row = { enabled: true, last_run_at: new Date(at).toISOString(), provider_checked_at: new Date(at).toISOString(), last_monitor_at: new Date(at).toISOString(), email_ready: true, push_ready: true };
  assert.deepEqual([api.revierDeliveryStatus(row, {}, at).emailReady, api.revierDeliveryStatus(row, env, at).emailReady], [false, true]);
  assert.equal(api.revierDeliveryStatus(row, { ...env, JL_TEST_ENVIRONMENT: 'paypal-sandbox' }, at).pushReady, false);
  assert.equal(api.revierDeliveryStatus({ ...row, last_run_at: new Date(at - 31 * 60000).toISOString() }, env, at).emailReady, false);
  assert.equal(api.revierDeliveryStatus({ ...row, provider_checked_at: null }, env, at).emailReady, false);
  assert.equal(api.revierDeliveryStatus({ ...row, last_monitor_at: null }, env, at).emailReady, false);
  assert.equal(api.revierDeliveryStatus(row, env, at).deliveryConfirmed, false);
});
test('review-password sessions cannot create notification subscriptions', async () => {
  const h = harness();
  await assert.rejects(h.api.writeRevierAccount({ ...session, authenticationMethod: 'review-password' }, { ...body, channels: { email: true, push: false } }, 1, h.database), { code: 'REVIER_REVIEW_ACCOUNT', status: 403 });
  assert.equal(h.calls.length, 0);
});
test('simultaneous source reads share one bounded request and reuse its actual checked time', async () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0];
  let count = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  const fetcher = async url => { count++; await gate; return fixtureResponse(source, url); };
  const first = h.api.fetchRevierSource(source, { fetcher });
  const second = h.api.fetchRevierSource(source, { fetcher });
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(count, 2, 'One shared page request and one shared fixed PDF request'); assert.equal(a.checkedAt, b.checkedAt);
  assert.deepEqual(await h.api.fetchRevierSource(source, { fetcher }), a);
  assert.equal(count, 2);
});
function fixture(source, text = 'Eine amtliche Information mit genügend Text für die technische Abschnittsprüfung.') {
  return `<html><nav>foreign navigation</nav><main><script>private()</script><h1>${source.extraction.startText}</h1><p>${text}</p><footer>rotatingfooter</footer><h2>${source.extraction.endText}</h2></main></html>`;
}
const pdfFixture = marker => Buffer.from(`%PDF-1.4\n% synthetic fixture ${marker || 'one'}\n%%EOF\n`);
function fixtureResponse(source, url, pdf = pdfFixture()) {
  return url === source.url ? new Response(fixture(source), { headers: { 'content-type': 'text/html; charset=utf-8' } })
    : new Response(pdf, { headers: { 'content-type': 'application/pdf', 'content-length': String(pdf.length) } });
}
test('source checks are registry-only, no redirects and a bounded section fingerprint', async () => {
  const h = harness(), registry = h.loader('lib/revier-sources.js').revierSources, source = registry[0];
  let requests = 0;
  const documents = h.api.revierSourceDocuments.filter(document => document.sourceId === source.id);
  const allowed = [source.url, ...documents.map(document => document.url)];
  const fetcher = async (url, options) => { requests++; assert.ok(allowed.includes(url)); assert.equal(options.redirect, 'error'); return fixtureResponse(source, url); };
  const result = await h.api.fetchRevierSource(source, { fetcher, useCache: false });
  assert.equal(result.status, 'ok');
  assert.match(result.fingerprint, /^[a-f0-9]{64}$/);
  const content = { version: 2, text: h.api.extractRevierSourceText(fixture(source), source), documents: documents.map(document => ({ url: document.url, sha256: createHash('sha256').update(pdfFixture()).digest('hex') })) };
  assert.equal(result.fingerprint, createHash('sha256').update(JSON.stringify(content)).digest('hex'));
  assert.equal(Object.hasOwn(h.api.sourcePublicResult(result), 'fingerprint'), false);
  assert.equal(Object.hasOwn(h.api.sourcePublicResult(result), 'html'), false);
  assert.equal(Object.hasOwn(h.api.sourcePublicResult(result).documents[0], 'sha256'), false);
  await assert.rejects(h.api.fetchRevierSource({ ...source, url: 'http://127.0.0.1/private' }, { fetcher }), { code: 'INVALID_REVIER' });
  assert.equal(requests, 2);
});
test('changed navigation and scripts do not change section fingerprint', () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0];
  const first = fixture(source), second = first.replace('foreign navigation', 'changed menu').replace('private()', 'secret()').replace('rotatingfooter', 'differentfooter');
  assert.equal(h.api.extractRevierSourceText(first, source), h.api.extractRevierSourceText(second, source));
  assert.throws(() => h.api.extractRevierSourceText('<main>missing source section</main>', source));
});
test('unavailable, redirected, wrong MIME and oversized responses stay unknown', async () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0];
  for (const response of [new Response('', { status: 302, headers: { location: 'http://127.0.0.1/' } }), new Response('{}', { headers: { 'content-type': 'application/json' } }), new Response(fixture(source), { headers: { 'content-type': 'text/html', 'content-length': '524289' } }), new Response('<main>missing</main>', { headers: { 'content-type': 'text/html' } })]) {
    assert.equal((await h.api.fetchRevierSource(source, { useCache: false, fetcher: async () => response })).status, 'unavailable');
  }
});
test('same-URL PDF replacement changes composite fingerprint without any HTML or timestamp change', async () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0], now = () => Date.parse('2026-11-28T12:00:00Z');
  const first = await h.api.fetchRevierSource(source, { useCache: false, now, fetcher: async url => fixtureResponse(source, url, pdfFixture('first')) });
  const second = await h.api.fetchRevierSource(source, { useCache: false, now, fetcher: async url => fixtureResponse(source, url, pdfFixture('replacement')) });
  assert.equal(first.status, 'ok'); assert.equal(second.status, 'ok');
  assert.equal(first.url, second.url); assert.equal(first.checkedAt, second.checkedAt);
  assert.equal(first.documents[0].url, second.documents[0].url);
  assert.notEqual(first.documents[0].sha256, second.documents[0].sha256);
  assert.notEqual(first.fingerprint, second.fingerprint);
});
test('monitored PDF failures never return a fresh successful check or usable source fingerprint', async () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0];
  const responses = [
    () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/private' } }),
    () => new Response(pdfFixture(), { headers: { 'content-type': 'text/html' } }),
    () => new Response('%PDF-1.4\ntruncated file', { headers: { 'content-type': 'application/pdf' } }),
    () => new Response('<html>not a PDF</html>\n%%EOF', { headers: { 'content-type': 'application/pdf' } }),
    () => new Response(pdfFixture(), { headers: { 'content-type': 'application/pdf', 'content-length': String(h.api.REVIER_DOCUMENT_LIMIT + 1) } }),
    () => new Response(pdfFixture(), { headers: { 'content-type': 'application/pdf', 'content-length': String(pdfFixture().length + 1) } }),
  ];
  for (const pdfResponse of responses) {
    const urls = [];
    const result = await h.api.fetchRevierSource(source, { useCache: false, fetcher: async (url, options) => {
      urls.push(url); assert.equal(options.redirect, 'error');
      return url === source.url ? fixtureResponse(source, url) : pdfResponse();
    } });
    assert.equal(result.status, 'unavailable'); assert.equal(result.checkedAt, null);
    assert.equal(Object.hasOwn(result, 'fingerprint'), false); assert.ok(result.attemptedAt);
    assert.equal(result.documents[0].status, 'unavailable'); assert.equal(result.documents[0].checkedAt, null);
    assert.equal(urls.some(url => url.startsWith('http:')), false);
  }
});
test('PDF streaming stops and cancels when the actual bytes exceed 4MiB', async () => {
  const h = harness(), source = h.loader('lib/revier-sources.js').revierSources[0];
  let cancelled = false;
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(Buffer.from('%PDF-1.4\n'));
    controller.enqueue(new Uint8Array(h.api.REVIER_DOCUMENT_LIMIT));
  }, cancel() { cancelled = true; } });
  const result = await h.api.fetchRevierSource(source, { useCache: false, fetcher: async url => url === source.url ? fixtureResponse(source, url) : new Response(stream, { headers: { 'content-type': 'application/pdf' } }) });
  assert.equal(result.status, 'unavailable'); assert.equal(result.checkedAt, null); assert.equal(cancelled, true);
});
test('fixed document coverage is bounded, cannot be overridden by request metadata and remains explicit', async () => {
  const h = harness(), registry = h.loader('lib/revier-sources.js').revierSources;
  assert.equal(h.api.revierSourceDocuments.length, 5);
  for (const source of registry) assert.ok(h.api.revierSourceDocuments.filter(document => document.sourceId === source.id).length <= 1);
  const source = registry.find(item => item.id === 'de-bw-jagdzeiten');
  const urls = [];
  const result = await h.api.fetchRevierSource({ ...source, documents: [{ url: 'http://127.0.0.1/private' }] }, { useCache: false, fetcher: async url => { urls.push(url); return fixtureResponse(source, url); } });
  assert.equal(result.status, 'ok'); assert.deepEqual(urls, [source.url]);
  assert.equal(result.documentCoverage.mode, 'html_only'); assert.equal(result.documentCoverage.complete, false); assert.deepEqual(result.documents, []);
});
test('unknown regions are rejected and valid uncovered regions do not fetch invented sources', async () => {
  const h = harness();
  await assert.rejects(h.api.readRevierUpdates(session, 'CH', 'BW', { database: h.database }), { code: 'INVALID_REVIER' });
  const result = await h.api.readRevierUpdates(session, 'CH', 'UR', { database: h.database, fetcher() { throw new Error('must not fetch'); } });
  assert.equal(result.coverage, 'not_available');
  assert.deepEqual(result.sources, []);
});
test('account revocation during source loading prevents returning the source response', async () => {
  const h = harness({ identityFailsAt: 2 });
  await assert.rejects(h.api.readRevierUpdates(session, 'CH', 'UR', { database: h.database }), { code: 'SESSION_RENEWAL_REQUIRED' });
});

test('SQL preserves every previous deletion checker rule and adds only two reviewed cascades', () => {
  const previous = fs.readFileSync(path.join(root, 'supabase/migrations/20261023210000_manual_account_access.sql'), 'utf8').replace(/\r\n/g, '\n');
  const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261128120000_revier_preferences.sql'), 'utf8').replace(/\r\n/g, '\n');
  const start = previous.indexOf('CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()');
  const end = previous.indexOf('SELECT public.require_complete_account_deletion_dependencies();', start);
  let expected = previous.slice(start, end).replace("      to_regclass('public.account_access_grants')", "      to_regclass('public.account_access_grants'),to_regclass('public.revier_preferences'),to_regclass('public.revier_notification_outbox')");
  const entry = "        ('userprofile','account_access_grants',ARRAY['account_generation'],ARRAY['account_generation']),";
  expected = expected.replace(entry, entry + "\n        ('userprofile','revier_preferences',ARRAY['account_generation'],ARRAY['account_generation']),\n        ('userprofile','revier_notification_outbox',ARRAY['account_generation'],ARRAY['account_generation']),");
  assert.ok(migration.includes(expected));
  assert.equal((migration.match(/REFERENCES public\.userprofile\(account_generation\) ON DELETE CASCADE/g) || []).length, 2);
  assert.match(migration, /enabled boolean NOT NULL DEFAULT false/);
  assert.match(migration, /old_fingerprint IS NULL[\s\S]*?'baseline',true,'changed',false,'queued',0/);
  assert.match(migration, /FOR UPDATE SKIP LOCKED/);
  assert.match(migration, /status='uncertain' WHERE status='sending'/);
  assert.doesNotMatch(migration, /GRANT (?:SELECT|ALL|INSERT|UPDATE|DELETE).* TO (?:anon|authenticated)/);
});

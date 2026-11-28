const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const env = { NODE_ENV: 'production', VERCEL_ENV: 'production', REVIER_NOTIFICATIONS_ENABLED: 'true', REVIER_NOTIFICATIONS_DELIVERY_VERIFIED: 'true', CRON_SECRET: 'r'.repeat(48), SMTP_HOST: 'smtp.example.invalid', SMTP_USER: 'user', SMTP_PASS: 'test-only-password', MAIL_FROM: 'notice@example.invalid', FIREBASE_SERVICE_ACCOUNT_BASE64: 'not-a-real-key' };
function notice(channel = 'email') {
  return { id: '12345678-1234-4234-9234-123456789abc', lease_token: '22345678-1234-4234-9234-123456789abc', account_generation: '32345678-1234-4234-9234-123456789abc', account_email: 'member@example.invalid', preference_revision: 2, status: 'sending', channel, source_id: 'ch-zh-meldungen' };
}
function harness({ enabled = true, rows = [], current = true, fetchStatus = 'ok', failFinish = false } = {}) {
  const calls = [], sends = [], reads = [];
  const loader = createLoader({
    './revier-server': {
      revierUnavailable() { return Object.assign(new Error('unavailable'), { status: 503 }); },
      async fetchRevierSource(source) { reads.push(source); return { status: fetchStatus, fingerprint: 'a'.repeat(64), checkedAt: new Date().toISOString() }; },
      async revierRpc(database, name, args) {
        calls.push({ name, args });
        if (name === 'revier_worker_status') return { enabled };
        if (name === 'record_revier_source_change') return { queued: 0, baseline: true, changed: false };
        if (name === 'claim_revier_notification') return rows;
        if (name === 'validate_revier_notification') return current;
        if (name === 'finish_revier_notification') return !failFinish;
        if (name === 'complete_revier_worker_run') return null;
        throw new Error('unexpected RPC');
      },
    },
    'nodemailer': { __esModule: true, default: { createTransport() { throw new Error('Real SMTP must not be constructed'); } } },
    'firebase-admin/app': { getApps() { throw new Error('Real Firebase must not be constructed'); } },
    'firebase-admin/messaging': { getMessaging() { throw new Error('Real Firebase must not be constructed'); } },
  });
  const api = loader('lib/revier-notifications-server.js');
  const run = options => api.runRevierWorker({ database: {}, env,
    sendEmail: async (...args) => { sends.push({ channel: 'email', args }); return true; },
    sendPush: async (...args) => { sends.push({ channel: 'push', args }); return true; }, ...options });
  return { api, calls, sends, reads, run };
}
test('worker authorization requires production, isolated-test absence, flag and exact secret', () => {
  const { api } = harness();
  const req = new Request('https://jagdlatein.de/api/internal/revier-notifications', { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
  assert.equal(api.isRevierWorkerAuthorized(req, env), true);
  for (const altered of [{ ...env, NODE_ENV: 'test' }, { ...env, VERCEL_ENV: 'preview' }, { ...env, JL_TEST_ENVIRONMENT: 'paypal-sandbox' }, { ...env, REVIER_NOTIFICATIONS_ENABLED: 'false' }, { ...env, CRON_SECRET: 'bad' }]) assert.equal(api.isRevierWorkerAuthorized(req, altered), false);
  assert.equal(api.isRevierWorkerAuthorized(new Request(req.url, { headers: { authorization: 'Bearer wrong' } }), env), false);
});
test('migration default inactive worker does not fetch, queue or send', async () => {
  const h = harness({ enabled: false });
  assert.equal((await h.run()).active, false);
  assert.equal(h.reads.length, 0); assert.equal(h.sends.length, 0);
  assert.deepEqual(h.calls.map(x => x.name), ['revier_worker_status']);
});
test('preview and isolated test deployments do not even access the worker database', async () => {
  const h = harness();
  await assert.rejects(h.run({ env: { ...env, VERCEL_ENV: 'preview' } }));
  await assert.rejects(h.run({ env: { ...env, JL_TEST_ENVIRONMENT: 'paypal-sandbox' } }));
  assert.equal(h.calls.length, 0);
});
test('unverified delivery configuration only checks baseline, never claims recipients', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run({ env: { ...env, REVIER_NOTIFICATIONS_DELIVERY_VERIFIED: 'false' } });
  assert.ok(result.checked > 0);
  assert.equal(h.sends.length, 0);
  assert.equal(h.calls.some(x => x.name === 'claim_revier_notification'), false);
  assert.deepEqual(h.calls.at(-1).args, { p_email_ready: false, p_push_ready: false });
});
test('source failures stay unknown and do not update fingerprint or queue an alert', async () => {
  const h = harness({ fetchStatus: 'unavailable' });
  const result = await h.run();
  assert.equal(result.checked, 0); assert.ok(result.unavailable > 0);
  assert.equal(h.calls.some(x => x.name === 'record_revier_source_change'), false);
});
test('valid opted-in notices are revalidated immediately before injected provider delivery', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run();
  assert.equal(result.sent, 1); assert.equal(result.uncertain, 0);
  assert.equal(h.sends.length, 1);
  const claim = h.calls.find(x => x.name === 'claim_revier_notification');
  assert.equal(claim.args.p_limit, 2);
  assert.deepEqual(claim.args.p_channels, ['email', 'push']);
  const validate = h.calls.findIndex(x => x.name === 'validate_revier_notification');
  const finish = h.calls.findIndex(x => x.name === 'finish_revier_notification');
  assert.ok(validate < finish);
  assert.equal(h.calls[finish].args.p_status, 'sent');
  assert.match(h.sends[0].args[1].text, /technischer Änderungshinweis/);
  assert.doesNotMatch(h.sends[0].args[1].text, /Jagen erlaubt|Freigabe erteilt/);
});
test('worker claims only currently configured channels so absent SMTP cannot discard pending email', async () => {
  const h = harness({ rows: [notice('push')] });
  await h.run({ env: { ...env, SMTP_PASS: '' } });
  assert.deepEqual(h.calls.find(x => x.name === 'claim_revier_notification').args.p_channels, ['push']);
  assert.equal(h.sends.length, 1); assert.equal(h.sends[0].channel, 'push');
});
test('disabled consent or removed account cancels old leased notice without contacting provider', async () => {
  const h = harness({ rows: [notice()], current: false });
  assert.equal((await h.run()).cancelled, 1);
  assert.equal(h.sends.length, 0);
  assert.equal(h.calls.find(x => x.name === 'finish_revier_notification').args.p_status, 'cancelled');
});
test('provider ambiguity becomes uncertain, without automatic retry or raw error propagation', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run({ sendEmail: async () => { throw new Error('private SMTP address/password'); } });
  assert.equal(result.uncertain, 1); assert.equal(result.sent, 0);
  const finish = h.calls.find(x => x.name === 'finish_revier_notification');
  assert.equal(finish.args.p_status, 'uncertain');
  assert.equal(JSON.stringify(result).includes('private'), false);
});
test('invalid queue recipients and source identities stop before any provider access', async () => {
  for (const altered of [{ ...notice(), account_email: 'x@example.invalid\r\nBcc:bad@example.invalid' }, { ...notice(), source_id: 'http://127.0.0.1' }, { ...notice(), preference_revision: 0 }]) {
    const h = harness({ rows: [altered] }); await assert.rejects(h.run()); assert.equal(h.sends.length, 0);
  }
});
test('a missing finish acknowledgement is an error rather than an invented sent receipt', async () => {
  const h = harness({ rows: [notice()], failFinish: true });
  await assert.rejects(h.run());
  assert.equal(h.calls.some(x => x.name === 'complete_revier_worker_run'), false);
});
test('message destination and source come from trusted registry and current account only', () => {
  const { api } = harness();
  const message = api.revierNoticeMessage(notice());
  assert.equal(message.href, '/mein-revier');
  assert.equal(message.link, 'https://jagdlatein.de/mein-revier');
  assert.match(message.text, /https:\/\/www\.zh\.ch/);
  assert.doesNotMatch(message.text, /member@example/);
});

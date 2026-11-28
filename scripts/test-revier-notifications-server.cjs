const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const bearer = 'r'.repeat(64), runToken = '42345678-1234-4234-9234-123456789abc';
const env = { NODE_ENV: 'production', VERCEL_ENV: 'production', SMTP_HOST: 'smtp.example.invalid', SMTP_USER: 'user', SMTP_PASS: 'test-only-password', MAIL_FROM: 'notice@example.invalid', FIREBASE_SERVICE_ACCOUNT_BASE64: 'not-a-real-key' };
function notice(channel = 'email') {
  return { id: '12345678-1234-4234-9234-123456789abc', lease_token: '22345678-1234-4234-9234-123456789abc', account_generation: '32345678-1234-4234-9234-123456789abc', account_email: 'member@example.invalid', preference_revision: 2, status: 'sending', channel, source_id: 'ch-zh-meldungen', source_country: 'CH', source_region: 'ZH' };
}
function harness({ enabled = true, rows = [], current = true, fetchStatus = 'ok', failFinish = false, moduleOverrides = {}, onRpc = () => {} } = {}) {
  const calls = [], sends = [], reads = [], queue = [...rows];
  const loader = createLoader({
    './revier-server': {
      revierUnavailable() { return Object.assign(new Error('unavailable'), { status: 503 }); },
      async fetchRevierSource(source) { reads.push(source); return { status: fetchStatus, fingerprint: 'a'.repeat(64), checkedAt: new Date().toISOString() }; },
      async revierRpc(database, name, args) {
        calls.push({ name, args });
        onRpc(name,args);
        if (name === 'authorize_revier_worker') return args.p_sha256 === createHash('sha256').update(bearer).digest('hex');
        if (name === 'begin_revier_worker_run') return enabled || args.p_mode === 'probe' ? { runToken, mode: args.p_mode } : null;
        if (name === 'set_revier_worker_provider_status') return true;
        if (name === 'record_revier_worker_source') return { queued: 0, baseline: true, changed: false };
        if (name === 'claim_revier_worker_notifications') return queue.splice(0, args.p_limit);
        if (name === 'validate_revier_worker_notice') return current;
        if (name === 'finish_revier_notification') return !failFinish;
        if (name === 'finish_revier_worker_run') return true;
        throw new Error('unexpected RPC');
      },
    },
    'nodemailer': { __esModule: true, default: { createTransport() { throw new Error('Real SMTP must not be constructed'); } } },
    'firebase-admin/app': { getApps() { throw new Error('Real Firebase must not be constructed'); } },
    'firebase-admin/messaging': { getMessaging() { throw new Error('Real Firebase must not be constructed'); } },
    ...moduleOverrides,
  });
  const api = loader('lib/revier-notifications-server.js');
  const run = options => api.runRevierWorker({ database: {}, env, mode: 'drain', verifyEmail: async () => true, verifyPush: async () => true,
    sendEmail: async (...args) => { sends.push({ channel: 'email', args }); return true; },
    sendPush: async (...args) => { sends.push({ channel: 'push', args }); return true; }, ...options });
  return { api, calls, sends, reads, run, queue };
}
test('worker authorization requires production, isolated-test absence and an exact DB-checked digest without exposing the bearer', async () => {
  const { api, calls } = harness();
  const req = new Request('https://jagdlatein.de/api/internal/revier-notifications', { headers: { authorization: `Bearer ${bearer}` } });
  assert.equal(await api.isRevierWorkerAuthorized(req, { env, database: {} }), true);
  for (const altered of [{ ...env, NODE_ENV: 'test' }, { ...env, VERCEL_ENV: 'preview' }, { ...env, JL_TEST_ENVIRONMENT: 'paypal-sandbox' }]) assert.equal(await api.isRevierWorkerAuthorized(req, { env: altered, database: {} }), false);
  assert.equal(await api.isRevierWorkerAuthorized(new Request(req.url, { headers: { authorization: 'Bearer wrong' } }), { env, database: {} }), false);
  assert.equal(await api.isRevierWorkerAuthorized(new Request(req.url, { headers: { authorization: 'Bearer ' + 'x'.repeat(64) } }), { env, database: {} }), false);
  assert.deepEqual(Object.keys(calls[0].args), ['p_sha256']);
  assert.equal(calls[0].args.p_sha256, createHash('sha256').update(bearer).digest('hex'));
  assert.equal(JSON.stringify(calls).includes(bearer),false);
});
test('migration default inactive worker does not fetch, queue or send', async () => {
  const h = harness({ enabled: false });
  assert.equal((await h.run()).active, false);
  assert.equal(h.reads.length, 0); assert.equal(h.sends.length, 0);
  assert.deepEqual(h.calls.map(x => x.name), ['begin_revier_worker_run']);
});
test('preview and isolated test deployments do not even access the worker database', async () => {
  const h = harness();
  await assert.rejects(h.run({ env: { ...env, VERCEL_ENV: 'preview' } }));
  await assert.rejects(h.run({ env: { ...env, JL_TEST_ENVIRONMENT: 'paypal-sandbox' } }));
  assert.equal(h.calls.length, 0);
});
test('failed technical authentication never claims recipients or pretends an end-to-end delivery was verified', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run({ verifyEmail: async () => false, verifyPush: async () => false });
  assert.equal(result.deliveryConfirmed, false);
  assert.equal(h.sends.length, 0);
  assert.equal(h.calls.some(x => x.name === 'claim_revier_worker_notifications'), false);
  assert.deepEqual(h.calls.find(x => x.name === 'set_revier_worker_provider_status').args, { p_run_token: runToken, p_email_ready: false, p_push_ready: false });
});
test('source failures stay unknown and do not update fingerprint or queue an alert', async () => {
  const h = harness({ fetchStatus: 'unavailable' });
  const result = await h.run({ mode: 'monitor' });
  assert.equal(result.checked, 0); assert.ok(result.unavailable > 0);
  assert.equal(h.calls.some(x => x.name === 'record_revier_worker_source'), false);
  assert.equal(result.sourceCoverage,'unavailable');
  assert.equal(h.calls.find(x=>x.name==='finish_revier_worker_run').args.p_completed,false);
});
test('valid opted-in notices are revalidated immediately before injected provider delivery', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run();
  assert.equal(result.sent, 1); assert.equal(result.uncertain, 0);
  assert.equal(h.sends.length, 1);
  const claim = h.calls.find(x => x.name === 'claim_revier_worker_notifications');
  assert.equal(claim.args.p_limit, 4);
  assert.deepEqual(claim.args.p_channels, ['email', 'push']);
  const validate = h.calls.findIndex(x => x.name === 'validate_revier_worker_notice');
  const finish = h.calls.findIndex(x => x.name === 'finish_revier_notification');
  assert.ok(validate < finish);
  assert.equal(h.calls[finish].args.p_status, 'sent');
  assert.match(h.sends[0].args[1].text, /technischer Änderungshinweis/);
  assert.doesNotMatch(h.sends[0].args[1].text, /Jagen erlaubt|Freigabe erteilt/);
});
test('worker claims only currently configured channels so absent SMTP cannot discard pending email', async () => {
  const h = harness({ rows: [notice('push')] });
  await h.run({ env: { ...env, SMTP_PASS: '' } });
  assert.deepEqual(h.calls.find(x => x.name === 'claim_revier_worker_notifications').args.p_channels, ['push']);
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
  assert.equal(h.calls.find(x => x.name === 'finish_revier_worker_run').args.p_completed, false);
});
test('message destination and source come from trusted registry and current account only', () => {
  const { api } = harness();
  const message = api.revierNoticeMessage(notice());
  assert.equal(message.href, '/mein-revier');
  assert.equal(message.link, 'https://jagdlatein.de/mein-revier');
  assert.match(message.text, /https:\/\/www\.zh\.ch/);
  assert.doesNotMatch(message.text, /member@example/);
});

test('probe while inactive performs authentication only: no source, recipient, outbox claim, mail or device access', async () => {
  const h = harness({ enabled: false, rows: [notice()] });
  let checks = 0;
  const result = await h.run({ mode: 'probe', database: { from() { throw Error('A probe must never read recipients'); } },
    verifyEmail: async () => { checks++; return true; }, verifyPush: async () => { checks++; return true; } });
  assert.equal(checks, 2); assert.equal(result.emailAuthenticated, true); assert.equal(result.pushAuthenticated, true);
  assert.equal(result.deliveryConfirmed, false); assert.equal(result.verification, 'provider_authentication_only');
  assert.equal(h.reads.length, 0); assert.equal(h.sends.length, 0); assert.equal(h.queue.length, 1);
  assert.deepEqual(h.calls.map(call => call.name), ['begin_revier_worker_run','set_revier_worker_provider_status','finish_revier_worker_run']);
});
test('monitor establishes source baselines without sending and does not depend on a delivery-test flag', async () => {
  const h = harness({ rows: [notice()] });
  const result = await h.run({ mode: 'monitor', verifyEmail: async () => false, verifyPush: async () => false });
  assert.ok(result.checked > 0); assert.equal(result.queued, 0); assert.equal(h.sends.length, 0); assert.equal(h.queue.length, 1);
  assert.equal(h.calls.some(call => call.name === 'claim_revier_worker_notifications'), false);
});
test('a failed SMTP authentication leaves email queued while independently authenticated push can drain', async () => {
  const h = harness({ rows: [notice('push')] });
  const result = await h.run({ verifyEmail: async () => { throw Error('private SMTP credential failure'); } });
  assert.equal(result.emailAuthenticated, false); assert.equal(result.pushAuthenticated, true);
  assert.deepEqual(h.calls.find(call => call.name === 'claim_revier_worker_notifications').args.p_channels, ['push']);
  assert.equal(result.sent, 1); assert.doesNotMatch(JSON.stringify(result), /credential failure/);
});
test('bounded drain processes forty distinct notices with at most four concurrent deliveries and leaves the rest for the next cron', async () => {
  const rows = Array.from({ length: 80 }, (_, index) => ({ ...notice(), id: index.toString(16).padStart(8,'0') + '-1234-4234-9234-123456789abc' }));
  const h = harness({ rows }); let inFlight = 0, peak = 0; const delivered = [];
  const sendEmail = async row => { inFlight++; peak = Math.max(peak,inFlight); await new Promise(resolve => setTimeout(resolve,1)); delivered.push(row.id); inFlight--; return true; };
  assert.equal((await h.run({ sendEmail })).sent, 40); assert.equal(h.queue.length, 40); assert.equal(peak, 4);
  assert.equal((await h.run({ sendEmail })).sent, 40); assert.equal(h.queue.length, 0);
  assert.equal(new Set(delivered).size, 80);
  assert.ok(h.calls.filter(call => call.name === 'claim_revier_worker_notifications').every(call => call.args.p_limit <= 4));
});
test('a remaining budget below one delivery window prevents another claim instead of leasing rows that cannot be processed', async () => {
  const rows = Array.from({ length: 8 }, (_, index) => ({ ...notice(), id: index.toString(16).padStart(8,'0') + '-1234-4234-9234-123456789abc' }));
  const h = harness({ rows }); let clock = Date.now(); const start = clock;
  const result = await h.run({ now: () => clock, sendEmail: async () => { clock = start + 33000; return true; } });
  assert.equal(result.sent, 4); assert.equal(h.queue.length, 4);
  assert.equal(h.calls.filter(call => call.name === 'claim_revier_worker_notifications').length, 1);
});
test('a timed-out provider becomes uncertain and retained continuations cannot start a later delivery', async () => {
  const h = harness({ rows: [notice('push')] }); let release, context, lateSends = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const result = await h.run({ sendTimeoutMs: 5, sendPush: async (_row,_message,_configuration,ctx) => {
    context = ctx; await gate; if (ctx.isActive()) lateSends++; return true;
  } });
  assert.equal(result.uncertain, 1); assert.equal(result.sent, 0); assert.equal(context.signal.aborted, true);
  release(); await new Promise(resolve => setImmediate(resolve)); assert.equal(lateSends, 0);
  assert.equal(h.calls.find(call => call.name === 'finish_revier_notification').args.p_status, 'uncertain');
});
test('actual SMTP authentication adapter uses verify only, TLS and no recipient or sendMail', async () => {
  let verified = 0, closed = 0;
  const h = harness({ moduleOverrides: { nodemailer: { __esModule: true, default: { createTransport(options) {
    assert.equal(options.requireTLS,true); assert.equal(options.tls.rejectUnauthorized,true); assert.equal(options.debug,false);
    return { verify: async () => { verified++; return true; }, close() { closed++; }, sendMail() { throw Error('Forbidden test message'); } };
  } } } } });
  const result = await h.api.verifyRevierSmtp(h.api.revierProviderConfiguration(env));
  assert.equal(result,true); assert.equal(verified,1); assert.ok(closed>0);
});
function firebaseOverride() {
  return { 'firebase-admin/app': { getApps: () => [{ name: 'jagdlatein-revier', options: { projectId:'jagdlatein-a17b1', credential: { getAccessToken: async () => ({ access_token: 'synthetic-provider-oauth', expires_in: 3600 }) } } }] } };
}
test('actual Firebase adapter performs OAuth/IAM permission check against the fixed project without device or message fields', async () => {
  const h = harness({ moduleOverrides: firebaseOverride() }); let checked = 0;
  const result = await h.api.verifyRevierFirebase({ push: true }, { env, fetcher: async (url,options) => {
    checked++; assert.equal(url,'https://cloudresourcemanager.googleapis.com/v3/projects/jagdlatein-a17b1:testIamPermissions');
    assert.equal(options.redirect,'error'); assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),{ permissions: ['cloudmessaging.messages.create'] });
    assert.doesNotMatch(options.body,/token|recipient|message\s*:/i);
    return new Response(JSON.stringify({ permissions: ['cloudmessaging.messages.create'] }),{ headers: { 'content-type':'application/json' } });
  } });
  assert.equal(result,true); assert.equal(checked,1); assert.equal(typeof result,'boolean');
});
test('Firebase missing IAM permission, wrong MIME, redirect or oversized response remains not authenticated', async () => {
  for (const response of [
    new Response('{}',{headers:{'content-type':'application/json'}}),
    new Response('{}',{headers:{'content-type':'text/html'}}),
    new Response('',{status:302,headers:{location:'http://127.0.0.1/'}}),
    new Response('x'.repeat(4097),{headers:{'content-type':'application/json'}}),
    new Response('{}',{headers:{'content-type':'application/json','content-length':'4097'}}),
  ]) {
    const h = harness({ moduleOverrides: firebaseOverride() });
    assert.equal(await h.api.verifyRevierFirebase({push:true},{env,fetcher:async()=>response}),false);
  }
});
test('actual push adapter never continues to a second platform group after a timed-out first send resolves late', async () => {
  let release, providerCalls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const tokenRows = [
    { token:'synthetic-android-device',platform:'android',registration_kind:'token',account_email:notice().account_email,updated_at:'2026-11-28T00:00:00Z' },
    { token:'synthetic_fid_12345678',platform:'web',registration_kind:'fid',account_email:notice().account_email,updated_at:'2026-11-28T00:00:00Z' },
  ];
  assert.equal(tokenRows[1].token.length,22);
  const database = { from(table) { assert.equal(table,'push_tokens'); const query = { select(){return query;},eq(){return query;},
    limit:async()=>({data:tokenRows,error:null}), in:async(_key,tokens)=>({data:tokenRows.filter(row=>tokens.includes(row.token)),error:null}) }; return query; } };
  const h = harness({ rows:[notice('push')],moduleOverrides:{ ...firebaseOverride(), 'firebase-admin/messaging': { getMessaging: () => ({ sendEachForMulticast: async () => { providerCalls++; await gate; return { responses:[{success:true}],successCount:1,failureCount:0 }; } }) } } });
  const result = await h.run({database,sendPush:undefined,sendTimeoutMs:5});
  assert.equal(result.uncertain,1); assert.equal(providerCalls,1);
  release(); await new Promise(resolve=>setImmediate(resolve)); assert.equal(providerCalls,1);
  h.queue.push({...notice('push'),id:'99999999-1234-4234-9234-123456789abc'});
  assert.equal((await h.run({database,sendPush:undefined,sendTimeoutMs:100})).sent,1);
  assert.equal(providerCalls,3,'Positive control: a healthy notice really traverses both valid platform groups');
});
test('queue rows outside authenticated channels or their fixed source region are rejected before a provider is used', async () => {
  const h = harness({rows:[notice('email')]});
  await assert.rejects(h.run({verifyEmail:async()=>false})); assert.equal(h.sends.length,0);
  const altered = harness({rows:[{...notice(),source_region:'BE'}]});
  await assert.rejects(altered.run()); assert.equal(altered.sends.length,0);
});
test('HTTP route rejects malformed or unauthorized requests before worker access and requires exactly one explicit mode', async () => {
  let databases=0,runs=0,eligible=false,authorized=false;
  const loader=createLoader({
    '../../../../lib/course-progress-server':{getAccountDatabase(){databases++;return{};}},
    '../../../../lib/revier-notifications-server':{
      revierWorkerRequestEligible:()=>eligible,isRevierWorkerAuthorized:async()=>authorized,
      runRevierWorker:async options=>{runs++;assert.equal(options.mode,'probe');return {deliveryConfirmed:false};},
    },
  });
  const route=loader('app/api/internal/revier-notifications/route.js');
  assert.equal((await route.GET(new Request('https://jagdlatein.de/api/internal/revier-notifications?mode=probe'))).status,401);
  assert.equal(databases,0);eligible=true;
  assert.equal((await route.GET(new Request('https://jagdlatein.de/api/internal/revier-notifications?mode=probe'))).status,401);
  assert.equal(runs,0);authorized=true;
  for(const query of ['', '?mode=probe&mode=drain','?mode=unknown'])assert.equal((await route.GET(new Request('https://jagdlatein.de/api/internal/revier-notifications'+query))).status,400);
  const response=await route.GET(new Request('https://jagdlatein.de/api/internal/revier-notifications?mode=probe'));
  assert.equal(response.status,200);assert.equal((await response.json()).deliveryConfirmed,false);assert.equal(runs,1);
  assert.match(response.headers.get('cache-control'),/no-store/);
});
test('twenty-three remaining seconds are insufficient for claiming a new batch with durable completion reserve', async () => {
  let clock=Date.now();const start=clock;const h=harness({rows:[notice()]});
  const result=await h.run({now:()=>clock,verifyEmail:async()=>{clock=start+22000;return true;}});
  assert.equal(result.sent,0);assert.equal(h.queue.length,1);
  assert.equal(h.calls.some(call=>call.name==='claim_revier_worker_notifications'),false);
});
test('a final gate that completes after the send cutoff cannot open a provider and still durably records uncertainty and run completion', async () => {
  let clock=Date.now();const start=clock;
  const h=harness({rows:[notice()],onRpc:name=>{if(name==='validate_revier_worker_notice')clock=start+38000;}});
  const result=await h.run({now:()=>clock});
  assert.equal(h.sends.length,0);assert.equal(result.uncertain,1);
  assert.equal(h.calls.find(call=>call.name==='finish_revier_notification').args.p_status,'uncertain');
  assert.equal(h.calls.find(call=>call.name==='finish_revier_worker_run').args.p_completed,true);
});

// Actual isolated PostgreSQL/WASM, synthetic accounts only. No network or sends.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
if (!fs.existsSync(runtime)) throw Error('Use existing PGlite via JL_PAYPAL_TEST_PGLITE_PATH.');
const { PGlite } = require(runtime);
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const base = read('supabase/migrations/20261128120000_revier_preferences.sql');
const teams = read('supabase/migrations/20261128130000_revier_teams.sql');
const activation = read('supabase/migrations/20261128193938_revier_notification_activation.sql');
const previous = read('supabase/migrations/20261023210000_manual_account_access.sql');
const checker = previous.slice(previous.indexOf('CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()'), previous.indexOf('SELECT public.require_complete_account_deletion_dependencies();'));
const actor = read('supabase/migrations/20261007120000_account_deletion.sql').match(/CREATE OR REPLACE FUNCTION public\.require_current_request_actor\(\)[\s\S]*?END \$\$;/)[0];
const email = 'synthetic-worker@example.invalid', generation = '11111111-1111-4111-8111-111111111111', keyHash = 'c'.repeat(64);
const settings = { version: 1, territories: [{ id: 'wald', name: 'Wald', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [] }], activeId: 'wald', channels: { email: true, push: true } };
let pg, checkedBase, checkedTick;
const rpc = async (sql, params = []) => (await pg.query('SELECT public.' + sql + ' AS value', params)).rows[0].value;
const begin = mode => rpc('begin_revier_worker_run($1)', [mode]);
const health = (run, emailReady = true, pushReady = true) => rpc('set_revier_worker_provider_status($1,$2,$3)', [run.runToken, emailReady, pushReady]);
const finish = (run, complete = true) => rpc('finish_revier_worker_run($1,$2)', [run.runToken, complete]);
const claim = (run, channels = ['email','push']) => pg.query('SELECT * FROM public.claim_revier_worker_notifications($1,4,$2)', [run.runToken, channels]).then(r => r.rows);
const valid = (run, row) => rpc('validate_revier_worker_notice($1,$2,$3)', [run.runToken, row.id, row.lease_token]);
const record = (run, fingerprint) => rpc("record_revier_worker_source($1,'ch-zh-meldungen','CH','ZH',$2,$2,$3)", [run.runToken, fingerprint.repeat(64), new Date(checkedBase + ++checkedTick).toISOString()]);
async function optIn() { await rpc('set_account_revier($1,$2,$3,0)', [email, generation, settings]); }
async function queue() {
  await optIn(); await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  const monitor = await begin('monitor'); await health(monitor);
  assert.equal((await record(monitor, 'a')).queued, 0); assert.equal((await record(monitor, 'b')).queued, 2);
  await finish(monitor); return monitor;
}
test.before(async () => {
  pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE userprofile(email text PRIMARY KEY,account_generation uuid NOT NULL UNIQUE);');
  await pg.exec(actor); await pg.exec(checker); await pg.exec(base); await pg.exec(teams); await pg.exec(activation);
});
test.after(async () => { await pg.close(); });
test.beforeEach(async () => {
  checkedTick = 0; checkedBase = Date.now() - 30000;
  await pg.exec('RESET ROLE; TRUNCATE userprofile CASCADE; TRUNCATE revier_source_snapshots; UPDATE revier_worker_settings SET enabled=false,last_run_at=null,last_monitor_at=null,provider_checked_at=null,email_ready=false,push_ready=false; TRUNCATE revier_worker_control; INSERT INTO revier_worker_control(singleton) VALUES(true);');
  await pg.query('INSERT INTO userprofile VALUES($1,$2)', [email, generation]);
  await pg.query("SELECT set_config('request.headers',$1,false)", [JSON.stringify({ 'x-jagdlatein-account-email': email, 'x-jagdlatein-account-generation': generation })]);
});
test('migration is repeatable and creates neither a bearer, enabled service, scheduler nor a message', async () => {
  await pg.exec(activation);
  assert.equal(await rpc('authorize_revier_worker($1)', [keyHash]), false);
  assert.equal(await begin('probe'), null);
  const status = await rpc('revier_worker_status()'); assert.equal(status.enabled, false); assert.equal(status.last_run_at, null);
  assert.equal((await pg.query('SELECT count(*)::int AS n FROM revier_notification_outbox')).rows[0].n, 0);
  assert.doesNotMatch(activation, /(?:cron\.schedule|net\.http_|vault\.|SET enabled\s*=\s*true|create extension)/i);
  await pg.exec('SELECT public.require_complete_account_deletion_dependencies()');
});
test('only the matching digest authorizes; no public status or account result exposes private control fields', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]);
  assert.equal(await rpc('authorize_revier_worker($1)', [keyHash]), true);
  for (const wrong of [null, '', 'bearer-secret', 'd'.repeat(64), 'C'.repeat(64)]) assert.equal(await rpc('authorize_revier_worker($1)', [wrong]), false);
  const status = await rpc('revier_worker_status()'), account = await rpc('get_account_revier($1,$2)', [email, generation]);
  assert.doesNotMatch(JSON.stringify({ status, account }), /cron_key|run_token|cccccccc/);
});
test('browser roles cannot execute worker RPCs or read private control; service role is RPC-only', async () => {
  for (const role of ['anon','authenticated','service_role']) {
    await pg.exec('SET ROLE ' + role);
    await assert.rejects(pg.exec('SELECT * FROM revier_worker_control'), /permission denied/);
    if (role !== 'service_role') await assert.rejects(begin('probe'), /permission denied/);
    else assert.equal(await rpc('authorize_revier_worker($1)', [keyHash]), false);
    await pg.exec('RESET ROLE');
  }
});
test('probe is allowed while inactive, persists authentication only and cannot monitor or claim any recipient', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]);
  const run = await begin('probe'); assert.ok(run.runToken); assert.equal(await health(run), true);
  await assert.rejects(record(run, 'a'), /JL_REVIER_WORKER_LEASE/); assert.deepEqual(await claim(run), []);
  assert.equal(await finish(run), true);
  const status = await rpc('revier_worker_status()');
  assert.equal(status.enabled, false); assert.equal(status.email_ready, true); assert.equal(status.push_ready, true);
  assert.ok(status.provider_checked_at); assert.equal(status.last_run_at, null); assert.equal(status.last_monitor_at, null);
  assert.equal(await begin('monitor'), null); assert.equal(await begin('drain'), null);
});
test('one global atomic lease prevents overlap across all modes and rate limits completed runs', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]); await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  const [a,b] = await Promise.all([begin('monitor'), begin('monitor')]); const run = a || b;
  assert.equal([a,b].filter(Boolean).length, 1);
  assert.equal(await begin('drain'), null); assert.equal(await begin('probe'), null);
  assert.equal(await finish(run), true); assert.equal(await begin('monitor'), null);
  const drain = await begin('drain'); assert.ok(drain); await finish(drain); assert.equal(await begin('drain'), null);
});
test('expired and superseded tokens cannot publish health, release a new run or validate delivery', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]);
  const old = await begin('probe'); await pg.exec("UPDATE revier_worker_control SET run_until=clock_timestamp()-interval '1 second',probe_started_at=null");
  const fresh = await begin('probe'); assert.notEqual(fresh.runToken, old.runToken);
  assert.equal(await health(old), false); assert.equal(await finish(old), false);
  assert.equal(await rpc('revier_worker_run_current($1)', [fresh.runToken]), true);
});
test('first monitor baseline never queues; future changes queue only explicit opt-ins and cannot be drained by monitor', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]);
  const monitor = await queue();
  assert.equal(await rpc('revier_worker_run_current($1)', [monitor.runToken]), false);
  assert.equal((await rpc('revier_worker_status()')).last_monitor_at !== null, true);
  const drain = await begin('drain'); assert.deepEqual(await claim(drain), []);
  await health(drain, true, false); const rows = await claim(drain); assert.equal(rows.length, 1); assert.equal(rows[0].channel, 'email');
  assert.equal(await valid(drain, rows[0]), true); assert.deepEqual(await claim(drain, ['push']), []);
});
test('current personal revision, account generation and enabled flag remain mandatory at the final gate', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]); await queue();
  const run = await begin('drain'); await health(run); const [row] = await claim(run); assert.equal(await valid(run, row), true);
  await pg.exec('UPDATE revier_worker_settings SET enabled=false'); assert.equal(await valid(run, row), false);
  await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  await rpc('set_account_revier($1,$2,$3,1)', [email, generation, { ...settings, channels: { email: false, push: false } }]);
  assert.equal(await valid(run, row), false);
  await pg.query('DELETE FROM userprofile WHERE account_generation=$1', [generation]); assert.equal(await valid(run, row), false);
});
test('a new run cannot reuse an earlier run authentication and abandoned sends are never automatically resent', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1', [keyHash]); await queue();
  const old = await begin('drain'); await health(old); const claimed = await claim(old); assert.equal(claimed.length, 2); await finish(old);
  await pg.exec("UPDATE revier_worker_control SET drain_started_at=null; UPDATE revier_notification_outbox SET claimed_at=clock_timestamp()-interval '11 minutes'");
  const next = await begin('drain'); assert.deepEqual(await claim(next), []); await health(next);
  assert.deepEqual(await claim(next), []);
  assert.deepEqual((await pg.query('SELECT status FROM revier_notification_outbox ORDER BY channel')).rows.map(r => r.status), ['uncertain','uncertain']);
});
test('the new final gate rechecks current shared-revier membership even when personal preference revision has not changed', async () => {
  await pg.query('UPDATE revier_worker_control SET cron_key_sha256=$1',[keyHash]);
  await rpc('set_account_revier($1,$2,$3,0)',[email,generation,{version:1,territories:[],activeId:null,channels:{email:true,push:true}}]);
  const owner='22222222-2222-4222-8222-222222222222';
  await pg.query('INSERT INTO userprofile VALUES($1,$2)',['synthetic-owner@example.invalid',owner]);
  const team=(await pg.query('INSERT INTO revier_teams(owner_generation,name,settings) VALUES($1,$2,$3) RETURNING id',[owner,'Waldgruppe',{...settings,channels:{email:false,push:false}}])).rows[0].id;
  await pg.query("INSERT INTO revier_team_members(team_id,account_generation,display_name,role) VALUES($1,$2,'Mitglied','viewer')",[team,generation]);
  await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  const monitor=await begin('monitor');await health(monitor);await record(monitor,'a');assert.equal((await record(monitor,'b')).queued,2);await finish(monitor);
  const drain=await begin('drain');await health(drain);const rows=await claim(drain);assert.equal(rows.length,2);assert.equal(await valid(drain,rows[0]),true);
  await pg.query('DELETE FROM revier_team_members WHERE account_generation=$1',[generation]);
  assert.equal((await pg.query('SELECT revision FROM revier_preferences')).rows[0].revision,1);
  for(const row of rows)assert.equal(await valid(drain,row),false);
});

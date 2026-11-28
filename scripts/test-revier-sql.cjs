// Real isolated PostgreSQL/WASM. Synthetic accounts, no network, no provider.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
if (!fs.existsSync(runtime)) throw Error('Use the existing isolated PGlite runtime via JL_PAYPAL_TEST_PGLITE_PATH.');
const { PGlite } = require(runtime);
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261128120000_revier_preferences.sql'), 'utf8');
const actorSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261007120000_account_deletion.sql'), 'utf8').match(/CREATE OR REPLACE FUNCTION public\.require_current_request_actor\(\)[\s\S]*?END \$\$;/)[0];
const previous = fs.readFileSync(path.join(root, 'supabase/migrations/20261023210000_manual_account_access.sql'), 'utf8');
const checker = previous.slice(previous.indexOf('CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()'), previous.indexOf('SELECT public.require_complete_account_deletion_dependencies();'));
const A = 'synthetic-revier@example.invalid', B = 'synthetic-other@example.invalid', G = '11111111-1111-4111-8111-111111111111', H = '22222222-2222-4222-8222-222222222222';
const settings = (email = false, region = 'ZH') => ({ version: 1, territories: [{ id: 'wald', name: 'Wald', country: 'CH', region, boundary: null, facilities: [], observations: [] }], activeId: 'wald', channels: { email, push: false } });
let pg, recordTick = 0, recordBase = 0;
const headers = async (email = A, generation = G) => pg.query("SELECT set_config('request.headers',$1,false)", [JSON.stringify({ 'x-jagdlatein-account-email': email, 'x-jagdlatein-account-generation': generation })]);
const save = async (value = settings(), revision = 0, email = A, generation = G) => (await pg.query('SELECT public.set_account_revier($1,$2,$3::jsonb,$4) AS value', [email, generation, JSON.stringify(value), revision])).rows[0].value;
const record = async (fingerprint, key = fingerprint) => (await pg.query("SELECT public.record_revier_source_change('ch-zh-meldungen','CH','ZH',$1,$2,$3) AS value", [fingerprint.repeat(64), key.repeat(64), new Date(recordBase + ++recordTick).toISOString()])).rows[0].value;
const claim = async () => (await pg.query('SELECT * FROM public.claim_revier_notification(2)')).rows;
test.before(async () => {
  pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE userprofile(email text PRIMARY KEY, account_generation uuid NOT NULL UNIQUE);');
  await pg.exec(actorSql); await pg.exec(checker); await pg.exec(migration);
});
test.after(async () => { if (pg) await pg.close(); });
test.beforeEach(async () => {
  recordTick = 0; recordBase = Date.now() - 30000;
  await pg.exec('RESET ROLE; TRUNCATE userprofile CASCADE; TRUNCATE revier_source_snapshots; UPDATE revier_worker_settings SET enabled=false,last_run_at=null,email_ready=false,push_ready=false;');
  await pg.query('INSERT INTO userprofile VALUES($1,$2),($3,$4)', [A, G, B, H]); await headers();
});
test('older source fetch completions cannot overwrite a newer snapshot or create a rollback notice', async () => {
  await save(settings(true)); await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  await record('a'); await record('b');
  const stale = (await pg.query("SELECT public.record_revier_source_change('ch-zh-meldungen','CH','ZH',$1,$2,$3) AS value", ['c'.repeat(64), 'c'.repeat(64), new Date(recordBase).toISOString()])).rows[0].value;
  assert.equal(stale.changed, false); assert.equal(stale.queued, 0);
  assert.equal((await pg.query("SELECT fingerprint FROM revier_source_snapshots WHERE source_id='ch-zh-meldungen'")).rows[0].fingerprint, 'b'.repeat(64));
});
test('actual migration is executable, repeatable and defaults to no automatic delivery', async () => {
  const row = (await pg.query('SELECT * FROM revier_worker_settings')).rows[0];
  assert.equal(row.enabled, false); assert.equal(row.last_run_at, null); assert.equal(row.email_ready, false); assert.equal(row.push_ready, false);
  await pg.exec(migration);
  const state = (await pg.query('SELECT public.get_account_revier($1,$2) AS value', [A, G])).rows[0].value;
  assert.equal(state.revision, 0); assert.deepEqual(state.settings.channels, { email: false, push: false });
});
test('browser roles cannot read private tables or execute server RPCs', async () => {
  for (const role of ['anon', 'authenticated']) {
    await pg.exec(`SET ROLE ${role}`);
    await assert.rejects(pg.query('SELECT * FROM public.revier_preferences'), /permission denied/);
    await assert.rejects(pg.query('SELECT public.get_account_revier($1,$2)', [A, G]), /permission denied/);
    await pg.exec('RESET ROLE');
  }
  for (const table of ['revier_preferences', 'revier_worker_settings', 'revier_source_snapshots', 'revier_notification_outbox']) {
    assert.equal((await pg.query('SELECT relrowsecurity FROM pg_class WHERE relname=$1', [table])).rows[0].relrowsecurity, true);
    assert.equal((await pg.query("SELECT has_table_privilege('service_role',$1,'UPDATE') AS value", [table])).rows[0].value, false);
  }
});
test('settings are generation-bound, revision-checked and explicit opt-in only', async () => {
  const first = await save(); assert.equal(first.revision, 1); assert.deepEqual(first.settings.channels, { email: false, push: false });
  await assert.rejects(save(settings(true), 0), /JL_REVIER_REVISION/);
  assert.equal((await save(settings(true), 1)).revision, 2);
  await headers(B, H); await assert.rejects(save(settings(), 2), /JL_REVIER_IDENTITY/);
  const other = await save(settings(), 0, B, H); assert.equal(other.revision, 1);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_preferences')).rows[0].n, 2);
});
test('remaining territories may be saved without an automatically chosen start territory', async () => {
  const result = await save({ ...settings(), activeId: null });
  assert.equal(result.settings.activeId, null); assert.equal(result.settings.territories.length, 1);
});
test('missing actors, unknown regions and missing fields are rejected atomically', async () => {
  await pg.query("SELECT set_config('request.headers','{}',false)"); await assert.rejects(save(), /JL_REVIER_IDENTITY/);
  await headers();
  for (const invalid of [{ ...settings(), activeId: 'unknown' }, settings(false, 'BW'), { ...settings(), activeId: undefined }, { ...settings(), channels: { email: 'yes', push: false } }, { ...settings(), territories: [{ id: 'x', name: 'x', boundary: null }] }]) await assert.rejects(save(invalid), /JL_REVIER_INVALID/);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_preferences')).rows[0].n, 0);
});
test('first source baseline never queues; later change selects only matching opted-in accounts', async () => {
  await save(settings(true)); await headers(B, H); await save(settings(true, 'BE'), 0, B, H);
  await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  assert.deepEqual(await record('a'), { baseline: true, changed: false, queued: 0 });
  assert.deepEqual(await record('b'), { baseline: false, changed: true, queued: 1 });
  assert.deepEqual(await record('b'), { baseline: false, changed: false, queued: 0 });
  assert.deepEqual(await record('a'), { baseline: false, changed: true, queued: 1 });
  assert.deepEqual(await record('b'), { baseline: false, changed: true, queued: 0 });
  const rows = (await pg.query('SELECT account_email,channel FROM revier_notification_outbox')).rows;
  assert.equal(rows.length, 2); assert.ok(rows.every(row => row.account_email === A && row.channel === 'email'));
});
test('leased old consent becomes invalid immediately after opt-out; stale writers cannot re-enable it', async () => {
  await save(settings(true)); await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await record('a'); await record('b');
  const rows = await claim(); assert.equal(rows.length, 1);
  const row = rows[0], validate = async () => (await pg.query('SELECT public.validate_revier_notification($1,$2) AS value', [row.id, row.lease_token])).rows[0].value;
  assert.equal(await validate(), true);
  await save(settings(false), 1); assert.equal(await validate(), false);
  await assert.rejects(save(settings(true), 1), /JL_REVIER_REVISION/);
  assert.equal((await pg.query('SELECT settings FROM revier_preferences WHERE account_generation=$1', [G])).rows[0].settings.channels.email, false);
});
test('temporarily unconfigured delivery channels remain queued instead of being silently cancelled', async () => {
  await save({ ...settings(true), channels: { email: true, push: true } });
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await record('a'); await record('b');
  const email = (await pg.query("SELECT * FROM public.claim_revier_notification(2,ARRAY['email'])")).rows;
  assert.equal(email.length, 1); assert.equal(email[0].channel, 'email');
  const push = (await pg.query("SELECT channel,status FROM revier_notification_outbox WHERE channel='push'")).rows[0];
  assert.deepEqual(push, { channel: 'push', status: 'pending' });
});
test('concurrent claims deduplicate and ambiguous expired leases are not retried', async () => {
  await save(settings(true)); await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await record('a'); await record('b');
  assert.equal((await claim()).length, 1); assert.equal((await claim()).length, 0);
  await pg.exec("UPDATE revier_notification_outbox SET claimed_at=clock_timestamp()-interval '11 minutes'");
  assert.equal((await claim()).length, 0);
  assert.equal((await pg.query('SELECT status FROM revier_notification_outbox')).rows[0].status, 'uncertain');
});
test('account deletion checker remains usable and deletion cascades all private Revier data', async () => {
  await save(settings(true)); await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await record('a'); await record('b');
  await pg.exec('SELECT public.require_complete_account_deletion_dependencies()');
  await pg.query('DELETE FROM userprofile WHERE account_generation=$1', [G]);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_preferences')).rows[0].n, 0);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_notification_outbox')).rows[0].n, 0);
  await pg.query('INSERT INTO userprofile VALUES($1,$2)', [A, '33333333-3333-4333-8333-333333333333']);
  await assert.rejects(save(), /JL_REVIER_IDENTITY|ACCOUNT_GENERATION/);
});

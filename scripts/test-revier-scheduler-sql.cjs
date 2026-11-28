// Execute the actual dispatcher functions in PostgreSQL/WASM. HTTP, Vault and
// digest are explicit isolated doubles; real Supabase extension installation
// and provider authentication must additionally be checked on the live project.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH;
if (!runtime || !fs.existsSync(runtime)) throw Error('Set JL_PAYPAL_TEST_PGLITE_PATH to the existing isolated PGlite runtime.');
const { PGlite } = require(runtime);
const sql = fs.readFileSync(path.join(root,'supabase/migrations/20261128195117_revier_worker_scheduler.sql'),'utf8');
const guard = fs.readFileSync(path.join(root,'supabase/migrations/20261128200848_revier_scheduler_fail_closed.sql'),'utf8');
let pg;
const request = mode => pg.query('SELECT revier_private.request_worker($1) AS id',[mode]);
const calls = async () => (await pg.query('SELECT url,params,headers,timeout_ms FROM net.recorded_requests ORDER BY id')).rows;
test.before(async () => {
  pg = new PGlite(); await pg.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA revier_private; CREATE SCHEMA vault; CREATE SCHEMA extensions; CREATE SCHEMA net; CREATE SCHEMA cron;
    CREATE TABLE cron.job(jobid bigint,jobname text,command text,username text,active boolean);
    CREATE FUNCTION cron.alter_job(bigint,active boolean) RETURNS void LANGUAGE sql AS $$ UPDATE cron.job SET active=$2 WHERE jobid=$1 $$;
    CREATE TABLE public.revier_worker_settings(singleton boolean,enabled boolean,last_monitor_at timestamptz);
    CREATE TABLE public.revier_worker_control(singleton boolean,cron_key_sha256 text,monitor_started_at timestamptz);
    CREATE TABLE vault.secrets(name text,decrypted_secret text); CREATE VIEW vault.decrypted_secrets AS SELECT * FROM vault.secrets;
    CREATE FUNCTION extensions.digest(text,text) RETURNS bytea LANGUAGE sql IMMUTABLE AS $$ SELECT decode(md5($1)||md5($1),'hex') $$;
    CREATE TABLE net.recorded_requests(id bigserial PRIMARY KEY,url text,params jsonb,headers jsonb,timeout_ms integer);
    CREATE TABLE net.http_request_queue(id bigserial); CREATE TABLE net._http_response(id bigint);
    CREATE FUNCTION net.http_get(url text,params jsonb,headers jsonb,timeout_milliseconds integer) RETURNS bigint LANGUAGE plpgsql AS $$
      DECLARE result bigint; BEGIN INSERT INTO net.recorded_requests(url,params,headers,timeout_ms) VALUES($1,$2,$3,$4) RETURNING id INTO result; RETURN result; END $$;
    REVOKE ALL ON FUNCTION net.http_get(text,jsonb,jsonb,integer) FROM PUBLIC;`);
  for(const name of ['request_worker','revier_tick']) {
    const body = sql.match(new RegExp('CREATE OR REPLACE FUNCTION revier_private\\.'+name+'\\([\\s\\S]*?END \\$'+(name==='request_worker'?'request':'tick')+'\\$;'));
    assert.ok(body); await pg.exec(body[0]);
  }
  await pg.exec(guard);
});
test.after(async () => pg?.close());
test.beforeEach(async () => {
  await pg.exec("TRUNCATE public.revier_worker_settings,public.revier_worker_control,vault.secrets,net.recorded_requests; INSERT INTO public.revier_worker_settings VALUES(true,false,null); INSERT INTO vault.secrets VALUES('jagdlatein_revier_worker_bearer_v1',repeat('A',43)); INSERT INTO public.revier_worker_control VALUES(true,encode(extensions.digest(repeat('A',43),'sha256'),'hex'),null);");
});
test('Disabled worker cannot enqueue monitor or drain; explicit probe uses only fixed own endpoint', async () => {
  assert.equal((await request('monitor')).rows[0].id,null); assert.equal((await request('drain')).rows[0].id,null); assert.equal((await calls()).length,0);
  const response=(await request('probe')).rows[0]; assert.deepEqual(Object.keys(response),['id']); assert.equal(typeof response.id,'number');
  const [call]=await calls(); assert.equal(call.url,'https://jagdlatein.de/api/internal/revier-notifications');
  assert.deepEqual(call.params,{mode:'probe'}); assert.deepEqual(call.headers,{Authorization:'Bearer '+'A'.repeat(43),Accept:'application/json'}); assert.equal(call.timeout_ms,55000);
});
test('Null, arbitrary modes, absent/duplicate vault records and digest mismatches never enqueue HTTP', async () => {
  for(const mode of [null,'send','https://example.invalid','probe&mode=drain']) await assert.rejects(request(mode),/JL_REVIER_WORKER_MODE/);
  await pg.exec("UPDATE public.revier_worker_control SET cron_key_sha256=repeat('0',64)"); await assert.rejects(request('probe'),/SECRET_MISMATCH/);
  await pg.exec('TRUNCATE vault.secrets'); await assert.rejects(request('probe'),/SECRET_UNAVAILABLE/);
  await pg.exec("INSERT INTO vault.secrets VALUES('jagdlatein_revier_worker_bearer_v1',repeat('A',43)),('jagdlatein_revier_worker_bearer_v1',repeat('A',43))");
  await assert.rejects(request('probe'),/SECRET_UNAVAILABLE/); assert.equal((await calls()).length,0);
});
test('One tick chooses baseline/overdue monitor and otherwise drain, including scan backoff', async () => {
  assert.equal((await pg.query('SELECT revier_private.revier_tick() AS id')).rows[0].id,null);
  await pg.exec('UPDATE public.revier_worker_settings SET enabled=true');
  await pg.query('SELECT revier_private.revier_tick()'); assert.equal((await calls()).at(-1).params.mode,'monitor');
  await pg.exec('UPDATE public.revier_worker_control SET monitor_started_at=clock_timestamp()');
  await pg.query('SELECT revier_private.revier_tick()'); assert.equal((await calls()).at(-1).params.mode,'drain');
  await pg.exec("UPDATE public.revier_worker_control SET monitor_started_at=clock_timestamp()-interval '11 minutes'; UPDATE public.revier_worker_settings SET last_monitor_at=clock_timestamp()");
  await pg.query('SELECT revier_private.revier_tick()'); assert.equal((await calls()).at(-1).params.mode,'drain');
  await pg.exec("UPDATE public.revier_worker_settings SET last_monitor_at=clock_timestamp()-interval '16 minutes'");
  await pg.query('SELECT revier_private.revier_tick()'); assert.equal((await calls()).at(-1).params.mode,'monitor');
});
test('Installation starts inactive, protects credential tables, refuses foreign job collisions and stores no raw bearer in command', () => {
  assert.match(sql,/cron\.alter_job\(new_id,active:=false\)/); assert.match(sql,/JL_REVIER_SCHEDULER_JOB_COLLISION/);
  assert.match(sql,/existing\.username IS DISTINCT FROM 'postgres'/);
  assert.match(sql,/extensions\.gen_random_bytes\(32\)/); assert.match(sql,/extensions\.digest\(token,'sha256'\)/);
  assert.match(sql,/REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated,service_role/);
  assert.match(sql,/REVOKE ALL ON FUNCTION revier_private\.request_worker\(text\),revier_private\.revier_tick\(\) FROM PUBLIC,anon,authenticated,service_role/);
  const command=sql.match(/cron\.schedule\('jagdlatein-revier-worker-v1','\* \* \* \* \*','([^']+)'\)/)[1];
  assert.equal(command,'SELECT revier_private.revier_tick();'); assert.doesNotMatch(command,/Bearer|vault|secret/);
  assert.doesNotMatch(sql,/SET enabled=true|SELECT decrypted_secret\s+FROM/i);
});
test('Restored PUBLIC or column-only queue access blocks before any Vault lookup or HTTP', async () => {
  await pg.exec('TRUNCATE vault.secrets; GRANT SELECT ON net.http_request_queue TO PUBLIC');
  await assert.rejects(request('probe'),/JL_REVIER_SCHEDULER_NETWORK_NOT_PRIVATE/); assert.equal((await calls()).length,0);
  await pg.exec('REVOKE SELECT ON net.http_request_queue FROM PUBLIC; GRANT SELECT(id) ON net.http_request_queue TO anon');
  assert.equal((await pg.query("SELECT has_table_privilege('anon','net.http_request_queue','SELECT') AS whole")).rows[0].whole,false);
  await assert.rejects(request('probe'),/JL_REVIER_SCHEDULER_NETWORK_NOT_PRIVATE/); assert.equal((await calls()).length,0);
  await pg.exec('REVOKE SELECT(id) ON net.http_request_queue FROM anon');
});
test('Restored schema, sequence or HTTP execution rights block the wrapper at runtime', async () => {
  for(const [grant,revoke] of [
    ['GRANT USAGE ON SCHEMA net TO anon','REVOKE USAGE ON SCHEMA net FROM anon'],
    ['GRANT USAGE ON SEQUENCE net.http_request_queue_id_seq TO authenticated','REVOKE USAGE ON SEQUENCE net.http_request_queue_id_seq FROM authenticated'],
    ['GRANT EXECUTE ON FUNCTION net.http_get(text,jsonb,jsonb,integer) TO PUBLIC','REVOKE EXECUTE ON FUNCTION net.http_get(text,jsonb,jsonb,integer) FROM PUBLIC'],
    ['GRANT SELECT ON net._http_response TO service_role','REVOKE SELECT ON net._http_response FROM service_role'],
  ]) { await pg.exec(grant); try { await assert.rejects(request('probe'),/JL_REVIER_SCHEDULER_NETWORK_NOT_PRIVATE/); } finally { await pg.exec(revoke); } }
  assert.equal((await calls()).length,0);
});
test('Missing network extension fails before credential resolution, and guard is idempotent', async () => {
  await pg.exec('ALTER SCHEMA net RENAME TO unavailable_net');
  try { await assert.rejects(request('probe'),/JL_REVIER_SCHEDULER_NETWORK_UNAVAILABLE/); } finally { await pg.exec('ALTER SCHEMA unavailable_net RENAME TO net'); }
  const definition=async()=> (await pg.query("SELECT pg_get_functiondef('revier_private.request_worker(text)'::regprocedure) AS definition")).rows[0].definition;
  const before=await definition(); await pg.exec(guard); assert.equal(await definition(),before); assert.equal((await calls()).length,0);
});

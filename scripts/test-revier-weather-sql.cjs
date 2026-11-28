const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
const { PGlite } = require(runtime);
const migration = fs.readFileSync(path.resolve(__dirname, '../supabase/migrations/20261128140000_revier_weather_cache.sql'), 'utf8');
let pg;
const actor = 'a'.repeat(64), otherActor = 'b'.repeat(64);
const claim = async (lat = 47.12, lon = 8.12,who=actor) => (await pg.query('select public.claim_revier_weather($1,$2,$3) as result', [lat, lon,who])).rows[0].result;
const reset = () => pg.exec("truncate public.revier_weather_cache,public.revier_weather_usage; update public.revier_weather_gate set next_request_at='-infinity';");
const finish = async (lease, expires, payload = { example: 'synthetic public forecast' }, notModified = false, lastModified = 'Sat, 28 Nov 2026 10:00:00 GMT') => (await pg.query('select public.finish_revier_weather($1,$2,$3,$4,$5,$6) as result', [lease.key, lease.lease, payload, expires, lastModified, notModified])).rows[0].result;
test.before(async () => { pg = new PGlite(); await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;'); await pg.exec(migration); });
test.after(async () => { await pg?.close(); });

test('Weather migration is additive, repeatable and inaccessible to browser database roles', async () => {
  await pg.exec(migration);
  for (const role of ['anon', 'authenticated', 'service_role']) {
    const { rows } = await pg.query("select has_table_privilege($1,'public.revier_weather_cache','SELECT') as tbl,has_function_privilege($1,'public.claim_revier_weather(numeric,numeric,text)','EXECUTE') as fn", [role]);
    assert.deepEqual(rows[0], { tbl: false, fn: role === 'service_role' });
    for(const table of ['revier_weather_cache','revier_weather_gate','revier_weather_usage'])assert.equal((await pg.query("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as allowed",[role,`public.${table}`])).rows[0].allowed,false);
  }
  for (const role of ['anon', 'authenticated']) {
    await pg.exec(`set role ${role}`);
    try { await assert.rejects(claim(), /permission denied/); } finally { await pg.exec('reset role'); }
  }
  const fields = (await pg.query("select column_name from information_schema.columns where table_name='revier_weather_cache'")).rows.map(row => row.column_name);
  assert.ok(!fields.some(field => /email|account|territory|user|gps|name/.test(field)));
  await pg.exec('set role service_role');
  try { await assert.rejects(pg.query('select * from public.revier_weather_cache'), /permission denied/); assert.equal((await claim()).state, 'fetch'); }
  finally { await pg.exec('reset role'); }
});

test('Concurrent cache claims elect only one provider request and reserve three hours before HTTP', async () => {
  await reset(); const results = await Promise.all([claim(), claim(), claim()]);
  assert.equal(results.filter(result => result.state === 'fetch').length, 1);
  assert.equal(results.filter(result => result.state === 'waiting').length, 2);
  const { rows } = await pg.query('select extract(epoch from next_fetch_at-clock_timestamp()) as remaining from public.revier_weather_cache');
  assert.ok(Number(rows[0].remaining) >= 10700, JSON.stringify(rows));
});

test('Global gate stays below provider20requests/s and is shared across distinct points', async () => {
  await reset(); const first = await claim(); assert.equal(first.state, 'fetch');
  assert.equal((await claim(47.13, 8.13)).state, 'waiting');
  await pg.exec("update public.revier_weather_gate set next_request_at=clock_timestamp()-interval '1 second'");
  assert.equal((await claim(47.13, 8.13)).state, 'waiting', 'An active global provider lease also blocks delayed-start bursts');
  await finish(first, new Date().toISOString());
  assert.equal((await claim(47.13, 8.13)).state, 'fetch');
});

test('Cache honours both three-hour minimum and a later providerExpires timestamp', async () => {
  await reset(); const lease = await claim(), expires = new Date(Date.now() + 6 * 3600000).toISOString();
  const stored = await finish(lease, expires);
  assert.ok(Date.parse(stored.nextFetchAt) >= Date.parse(expires));
  assert.equal((await claim()).state, 'cached');
  await assert.rejects(finish(lease, expires), /JL_WEATHER_LEASE/);
  await reset(); const second = await claim();
  const minimum = await finish(second, new Date(Date.now() + 1000).toISOString());
  assert.ok(Date.parse(minimum.nextFetchAt) >= Date.now() + 3 * 3600000 - 2000);
});

test('Conditional renewal keeps payload and original Last-Modified while new200 may clear it', async () => {
  await reset(); const first = await claim(); await finish(first, new Date().toISOString(), { synthetic: 'one' });
  await pg.exec("update public.revier_weather_cache set next_fetch_at=clock_timestamp()-interval '1 second'; update public.revier_weather_gate set next_request_at='-infinity'");
  const lease = await claim(); assert.equal(lease.lastModified, 'Sat, 28 Nov 2026 10:00:00 GMT');
  const renewed = await finish(lease, new Date().toISOString(), null, true, null);
  assert.deepEqual(renewed.payload, { synthetic: 'one' });
  await pg.exec("update public.revier_weather_cache set next_fetch_at='-infinity'; update public.revier_weather_gate set next_request_at='-infinity'");
  const next = await claim(); await finish(next, new Date().toISOString(), { synthetic: 'two' }, false, null);
  assert.equal((await pg.query('select last_modified from public.revier_weather_cache')).rows[0].last_modified, null);
});

test('Expired leases, invalid points,304withoutcacheddata and oversized payloads fail closed', async () => {
  await reset();
  for (const pair of [[47.123, 8.12], [NaN, 8.12], [0, 0], [null, 8]]) await assert.rejects(claim(...pair), /JL_WEATHER_POINT|numeric field overflow|NaN/);
  const first = await claim(); await assert.rejects(finish(first, new Date().toISOString(), null, true), /JL_WEATHER_PAYLOAD/);
  await assert.rejects(finish(first, new Date().toISOString(), { huge: 'x'.repeat(65536) }), /JL_WEATHER_PAYLOAD/);
  await pg.exec("update public.revier_weather_cache set lease_until=clock_timestamp()-interval '1 second'");
  await assert.rejects(finish(first, new Date().toISOString()), /JL_WEATHER_LEASE/);
  assert.equal((await claim()).state, 'unavailable', 'A response with unknown durable timing stays unavailable after its lease expires');
  await pg.exec('update public.revier_weather_cache set lease=null,lease_until=null');
  await assert.rejects(finish({ ...first, lease: null }, new Date().toISOString()), /JL_WEATHER_LEASE/);
});

test('Provider429 pauses the entire shared gate and old unused rows are removed after7days', async () => {
  await reset(); const lease = await claim(); await finish(lease, new Date().toISOString());
  await pg.query('select public.pause_revier_weather($1)', [new Date(Date.now() + 2 * 3600000).toISOString()]);
  assert.equal((await claim(47.13, 8.13)).state, 'waiting');
  await pg.exec("update public.revier_weather_gate set next_request_at='-infinity'; update public.revier_weather_cache set accessed_at=clock_timestamp()-interval '8 days',next_fetch_at='-infinity',lease_until=null");
  await claim(47.13, 8.13);
  assert.equal((await pg.query('select count(*)::int as n from public.revier_weather_cache where lat=47.12')).rows[0].n, 0);
});

test('Unacknowledged response timing stays blocked after ordinary cooldown and every redirect rearms the durable marker', async () => {
  await reset(); const lease = await claim();
  await pg.exec("update public.revier_weather_cache set next_fetch_at='-infinity',lease_until=clock_timestamp()-interval '1 second'; update public.revier_weather_gate set next_request_at='-infinity'");
  assert.equal((await claim()).state, 'unavailable');
  await pg.exec("update public.revier_weather_cache set lease_until=clock_timestamp()+interval '30 seconds'");
  const expires = new Date(Date.now() + 6 * 3600000).toISOString();
  await pg.query('select public.reserve_revier_weather_expiry($1,$2,$3)', [lease.key, lease.lease, expires]);
  assert.equal((await pg.query('select response_metadata_pending from public.revier_weather_cache')).rows[0].response_metadata_pending, false);
  await pg.query('select public.begin_revier_weather_response($1,$2)', [lease.key, lease.lease]);
  assert.equal((await pg.query('select response_metadata_pending from public.revier_weather_cache')).rows[0].response_metadata_pending, true);
  await pg.exec("update public.revier_weather_cache set next_fetch_at='-infinity',lease_until=clock_timestamp()-interval '1 second'");
  assert.equal((await claim()).state, 'unavailable', 'A lost acknowledgement on a later redirect is also fail closed');
});

test('A missing durable global gate fails closed instead of permitting unthrottled external requests', async () => {
  await reset(); await pg.exec('delete from public.revier_weather_gate');
  try { await assert.rejects(claim(), /JL_WEATHER_GATE/); }
  finally { await pg.exec("insert into public.revier_weather_gate(id) values(true)"); }
});

test('Daily actor limits are isolated, count cached requests and permit at most12 newly admitted points',async()=>{
  await reset();
  for(let index=0;index<12;index++){
    await pg.exec("update public.revier_weather_gate set next_request_at='-infinity'");
    const lease=await claim(47+index/100,8.12); assert.equal(lease.state,'fetch');
    await finish(lease,new Date().toISOString());
  }
  await pg.exec("update public.revier_weather_gate set next_request_at='-infinity'");
  assert.equal((await claim(48,8.12)).state,'limited');
  assert.equal((await pg.query('select count(*)::int as n from public.revier_weather_cache')).rows[0].n,12);
  const another=await claim(48,8.12,otherActor); assert.equal(another.state,'fetch'); await finish(another,new Date().toISOString());
  await pg.exec('update public.revier_weather_usage set requests=119 where actor_key=\'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\'');
  assert.equal((await claim(47,8.12)).state,'cached');
  assert.equal((await claim(47,8.12)).state,'limited');
  assert.equal((await claim(47,8.12,otherActor)).state,'cached');
});

test('Rotating counters contain only hash/count/time fields, reject raw identity and clean inactive48hour rows',async()=>{
  await reset();
  await assert.rejects(claim(47.12,8.12,'learner@example.invalid'),/JL_WEATHER_ACTOR/);
  const lease=await claim();await finish(lease,new Date().toISOString());
  const fields=(await pg.query("select column_name from information_schema.columns where table_name='revier_weather_usage' order by ordinal_position")).rows.map(row=>row.column_name);
  assert.deepEqual(fields,['actor_key','requests','new_points','created_at']);
  await pg.exec("update public.revier_weather_usage set created_at=clock_timestamp()-interval '49 hours'");
  await claim(47.12,8.12,otherActor);
  const rows=(await pg.query('select actor_key from public.revier_weather_usage')).rows;
  assert.deepEqual(rows,[{actor_key:otherActor}]);
});

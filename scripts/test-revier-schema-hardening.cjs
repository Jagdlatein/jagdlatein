// Isolated PostgreSQL/WASM; no network, live data, providers or credentials.
// Original function definitions were read from pg_proc on 28 November 2026.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
if (!fs.existsSync(runtime)) throw Error('Use the existing isolated PGlite runtime via JL_PAYPAL_TEST_PGLITE_PATH.');
const { PGlite } = require(runtime);
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261128173201_revier_schema_hardening.sql'), 'utf8');
const originals = [
  {
    "signature": "add_comment(text,jsonb)",
    "bodyMd5": "266835dd46fa1ee2d1b31f6467cacd9d",
    "definition": "CREATE OR REPLACE FUNCTION public.add_comment(post_slug text, new_comment jsonb)\n RETURNS void\n LANGUAGE plpgsql\nAS $function$\r\nbegin\r\n  update posts\r\n  set comments = array_append(comments, new_comment)\r\n  where slug = post_slug;\r\nend;\r\n$function$\n"
  },
  {
    "signature": "get_server_time()",
    "bodyMd5": "b55058b147039dc74834aac9b6d04553",
    "definition": "CREATE OR REPLACE FUNCTION public.get_server_time()\n RETURNS timestamp with time zone\n LANGUAGE plpgsql\nAS $function$\r\nBEGIN\r\n  RETURN NOW();\r\nEND;\r\n$function$\n"
  },
  {
    "signature": "increment_likes(integer)",
    "bodyMd5": "7402dc0d4cf03b5644442b3232f4636f",
    "definition": "CREATE OR REPLACE FUNCTION public.increment_likes(post_id integer)\n RETURNS void\n LANGUAGE plpgsql\nAS $function$\r\nbegin\r\n  update public.posts\r\n  set likes = coalesce(likes, 0) + 1\r\n  where id = post_id;\r\nend;\r\n$function$\n"
  },
  {
    "signature": "set_updated_at()",
    "bodyMd5": "87807d1fea78a778b13c706920cebcc4",
    "definition": "CREATE OR REPLACE FUNCTION public.set_updated_at()\n RETURNS trigger\n LANGUAGE plpgsql\nAS $function$\n                                                                                                                                                                            begin\n                                                                                                                                                                              new.\"updatedAt\" = now();\n                                                                                                                                                                                return new;\n                                                                                                                                                                                end;\n                                                                                                                                                                                $function$\n"
  }
];

const expectedIndexes = [
  ['revier_outbox_account_generation_idx', 'revier_notification_outbox', 'account_generation'],
  ['revier_team_invites_team_id_idx', 'revier_team_invites', 'team_id'],
  ['revier_teams_owner_generation_idx', 'revier_teams', 'owner_generation'],
];
let pg;
async function metadata() {
  return (await pg.query("SELECT p.oid,p.oid::regprocedure::text AS signature,p.prosrc AS body,p.proacl::text AS acl,r.rolname AS owner,p.prosecdef,p.provolatile,p.proisstrict,p.proparallel,p.proleakproof,p.proretset,p.proconfig,pg_get_function_identity_arguments(p.oid) AS arguments,pg_get_function_result(p.oid) AS result FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid IN('public.add_comment(text,jsonb)'::regprocedure,'public.get_server_time()'::regprocedure,'public.increment_likes(integer)'::regprocedure,'public.set_updated_at()'::regprocedure) ORDER BY signature")).rows;
}
async function indexMetadata() {
  return (await pg.query("SELECT c.relname AS name,t.relname AS table_name,pg_get_indexdef(i.indexrelid) AS definition,i.indisvalid,i.indisready,i.indisunique,i.indnkeyatts,i.indnatts,i.indpred::text AS predicate,i.indexprs::text AS expressions,am.amname FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_class t ON t.oid=i.indrelid JOIN pg_am am ON am.oid=c.relam WHERE i.indrelid IN('public.revier_notification_outbox'::regclass,'public.revier_team_invites'::regclass,'public.revier_teams'::regclass) ORDER BY name")).rows;
}
async function rejectedMigration(pattern = /JL_SCHEMA_HARDENING_DRIFT/) {
  await assert.rejects(pg.exec(migration), pattern);
  await pg.exec('ROLLBACK');
}
test.beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(
    'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE ROLE other_owner;' +
    'REVOKE CREATE ON SCHEMA public FROM PUBLIC,anon,authenticated,service_role;' +
    'GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;' +
    'CREATE TABLE public.userprofile(account_generation uuid PRIMARY KEY);' +
    'CREATE TABLE public.revier_teams(id uuid PRIMARY KEY,owner_generation uuid NOT NULL REFERENCES public.userprofile(account_generation) ON DELETE CASCADE);' +
    'CREATE TABLE public.revier_team_invites(id uuid PRIMARY KEY,team_id uuid NOT NULL REFERENCES public.revier_teams(id) ON DELETE CASCADE,token_hash text UNIQUE);' +
    'CREATE TABLE public.revier_notification_outbox(id uuid PRIMARY KEY,event_key text,account_generation uuid NOT NULL REFERENCES public.userprofile(account_generation) ON DELETE CASCADE,channel text,created_at timestamptz,status text,source_id text,UNIQUE(event_key,account_generation,channel));' +
    "CREATE INDEX revier_outbox_pending ON public.revier_notification_outbox(created_at) WHERE status='pending';" +
    'CREATE TABLE public.posts(id integer PRIMARY KEY,slug text,comments jsonb[],likes integer,"updatedAt" timestamptz);'
  );
  for (const fixture of originals) {
    await pg.exec(fixture.definition);
    await pg.exec('GRANT EXECUTE ON FUNCTION public.' + fixture.signature + ' TO anon,authenticated,service_role;');
  }
});
test.afterEach(async () => { if (pg) await pg.close(); });

test('only four ALTER FUNCTION settings and three FK indexes are requested; no body, grant or application-data rewrite', () => {
  assert.equal((migration.match(/ALTER FUNCTION public\./g) || []).length, 4);
  assert.equal((migration.match(/CREATE INDEX IF NOT EXISTS /g) || []).length, 3);
  assert.doesNotMatch(migration, /\b(?:CREATE OR REPLACE FUNCTION|SECURITY DEFINER|GRANT|REVOKE|INSERT INTO|DELETE FROM|UPDATE public\.|DROP INDEX|DROP TABLE)\b/i);
  assert.match(migration, /^BEGIN;/m);
  assert.match(migration, /COMMIT;\s*$/);
});
test('original body bytes, OIDs, signatures, owner, ACL and INVOKER attributes survive exactly', async () => {
  const before = await metadata();
  const session = (await pg.query("SELECT current_setting('search_path') AS path,current_setting('lock_timeout') AS lock_timeout,current_setting('statement_timeout') AS statement_timeout")).rows[0];
  for (let i = 0; i < before.length; i++) {
    assert.equal(crypto.createHash('md5').update(before[i].body).digest('hex'), originals[i].bodyMd5);
    assert.equal(before[i].proconfig, null);
    assert.equal(before[i].prosecdef, false);
  }
  await pg.exec(migration);
  const after = await metadata();
  for (let i = 0; i < after.length; i++) {
    assert.deepEqual(after[i].proconfig, ['search_path=pg_catalog, public, pg_temp']);
    assert.deepEqual(Buffer.from(after[i].body, 'utf8'), Buffer.from(before[i].body, 'utf8'));
    const { proconfig: oldPath, ...oldAttributes } = before[i];
    const { proconfig: newPath, ...newAttributes } = after[i];
    assert.deepEqual(newAttributes, oldAttributes);
  }
  assert.deepEqual((await pg.query("SELECT current_setting('search_path') AS path,current_setting('lock_timeout') AS lock_timeout,current_setting('statement_timeout') AS statement_timeout")).rows[0], session);
});
test('the three single-column FK indexes are usable and every pre-existing index remains identical on repeated application', async () => {
  const before = await indexMetadata();
  await pg.exec(migration); const once = await indexMetadata();
  await pg.exec(migration); const twice = await indexMetadata();
  assert.deepEqual(twice, once);
  assert.equal(once.length, before.length + 3);
  for (const previous of before) assert.deepEqual(once.find(row => row.name === previous.name), previous);
  for (const [name, table, column] of expectedIndexes) {
    const row = once.find(index => index.name === name);
    assert.equal(row.table_name, table); assert.equal(row.indisvalid, true); assert.equal(row.indisready, true);
    assert.equal(row.indisunique, false); assert.equal(row.indnkeyatts, 1); assert.equal(row.indnatts, 1);
    assert.equal(row.predicate, null); assert.equal(row.expressions, null); assert.equal(row.amname, 'btree');
    assert.equal(row.definition, 'CREATE INDEX ' + name + ' ON public.' + table + ' USING btree (' + column + ')');
  }
});
test('real caller-schema, temporary-table and now() shadows cannot divert legacy calls after hardening', async () => {
  await pg.exec(
    "INSERT INTO public.posts VALUES(1,'wildkunde','{}',NULL,NULL);" +
    'CREATE SCHEMA user_shadow; CREATE TABLE user_shadow.posts(LIKE public.posts INCLUDING ALL);' +
    "INSERT INTO user_shadow.posts VALUES(1,'wildkunde','{}',0,NULL);" +
    "CREATE FUNCTION user_shadow.now() RETURNS timestamptz LANGUAGE sql AS $$SELECT '2001-01-01T00:00:00Z'::timestamptz$$;" +
    'CREATE TEMP TABLE posts(LIKE public.posts INCLUDING ALL);' +
    "INSERT INTO pg_temp.posts VALUES(1,'wildkunde','{}',0,NULL);" +
    'SET search_path=user_shadow,pg_catalog,public;'
  );
  await pg.query("SELECT public.add_comment('wildkunde',$1::jsonb)", [JSON.stringify({ text: 'before' })]);
  assert.equal((await pg.query('SELECT cardinality(comments) AS n FROM pg_temp.posts')).rows[0].n, 1);
  assert.equal((await pg.query('SELECT cardinality(comments) AS n FROM public.posts')).rows[0].n, 0);
  assert.equal((await pg.query("SELECT public.get_server_time()='2001-01-01T00:00:00Z'::timestamptz AS shadowed")).rows[0].shadowed, true);
  await pg.exec(migration);
  await pg.query("SELECT public.add_comment('wildkunde',$1::jsonb)", [JSON.stringify({ text: 'after' })]);
  await pg.exec('SELECT public.increment_likes(1); CREATE TRIGGER touch_post BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at(); UPDATE public.posts SET likes=likes+1 WHERE id=1;');
  const actual = (await pg.query('SELECT comments,likes,"updatedAt" FROM public.posts')).rows[0];
  assert.deepEqual(actual.comments, [{ text: 'after' }]); assert.equal(actual.likes, 2);
  assert.ok(Math.abs(Date.now() - new Date(actual.updatedAt).valueOf()) < 10000);
  assert.equal((await pg.query('SELECT cardinality(comments) AS n FROM pg_temp.posts')).rows[0].n, 1);
  assert.equal((await pg.query('SELECT cardinality(comments) AS n FROM user_shadow.posts')).rows[0].n, 0);
  assert.ok(Math.abs(Date.now() - new Date((await pg.query('SELECT public.get_server_time() AS current')).rows[0].current).valueOf()) < 10000);
});
test('ordinary comments, null likes, id/slug filtering and transaction-time semantics are retained', async () => {
  await pg.exec(migration);
  await pg.exec("INSERT INTO public.posts VALUES(1,'reh',NULL,NULL,NULL),(2,'hirsch','{}',7,NULL);");
  await pg.query("SELECT public.add_comment('reh',$1::jsonb)", [JSON.stringify({ text: 'Lernnotiz' })]);
  await pg.exec('SELECT public.increment_likes(1);');
  const rows = (await pg.query('SELECT id,comments,likes FROM public.posts ORDER BY id')).rows;
  assert.deepEqual(rows, [{ id: 1, comments: [{ text: 'Lernnotiz' }], likes: 1 }, { id: 2, comments: [], likes: 7 }]);
  await pg.exec('BEGIN');
  assert.equal((await pg.query('SELECT public.get_server_time()=transaction_timestamp() AS same')).rows[0].same, true);
  await pg.exec('ROLLBACK');
});
test('a missing public.posts with no temporary fallback retains undefined_table behaviour before and after hardening', async () => {
  await pg.exec('DROP TABLE public.posts;');
  const missing = error => error.code === '42P01';
  await assert.rejects(pg.exec("SELECT public.add_comment('reh','{}'::jsonb)"), missing);
  await assert.rejects(pg.exec('SELECT public.increment_likes(1)'), missing);
  await pg.exec(migration);
  await assert.rejects(pg.exec("SELECT public.add_comment('reh','{}'::jsonb)"), missing);
  await assert.rejects(pg.exec('SELECT public.increment_likes(1)'), missing);
});
test('when public.posts is absent the last pg_temp fallback can update only a caller-permitted temporary table without elevated privileges', async () => {
  await pg.exec(
    'DROP TABLE public.posts; CREATE SCHEMA protected_fixture;' +
    'CREATE TABLE protected_fixture.posts(id integer,slug text,comments jsonb[]);' +
    "INSERT INTO protected_fixture.posts VALUES(1,'reh','{}');" +
    'SET ROLE anon;' +
    'CREATE TEMP TABLE posts(id integer,slug text,comments jsonb[],likes integer);' +
    "INSERT INTO pg_temp.posts VALUES(1,'reh','{}',0);"
  );
  await pg.query("SELECT public.add_comment('reh',$1::jsonb)", [JSON.stringify({ text: 'before' })]);
  await assert.rejects(pg.exec('SELECT * FROM protected_fixture.posts'), error => error.code === '42501');
  await pg.exec('RESET ROLE;');
  await pg.exec(migration);
  await pg.exec('SET ROLE anon;');
  await pg.query("SELECT public.add_comment('reh',$1::jsonb)", [JSON.stringify({ text: 'after' })]);
  assert.deepEqual((await pg.query('SELECT comments FROM pg_temp.posts')).rows[0].comments, [{ text: 'before' }, { text: 'after' }]);
  await assert.rejects(pg.exec('UPDATE protected_fixture.posts SET comments=ARRAY[\'{}\'::jsonb]'), error => error.code === '42501');
  await assert.rejects(pg.exec('SELECT public.increment_likes(1)'), error => error.code === '42P01');
  await pg.exec('RESET ROLE; SET ROLE authenticated;');
  await assert.rejects(pg.exec("SELECT public.add_comment('reh','{}'::jsonb)"), error => error.code === '42501');
  await pg.exec('RESET ROLE;');
  assert.deepEqual((await pg.query('SELECT comments FROM protected_fixture.posts')).rows[0].comments, []);
  assert.equal((await pg.query('SELECT cardinality(comments) AS n FROM pg_temp.posts')).rows[0].n, 2);
});
test('EXECUTE does not grant table UPDATE privileges to an anonymous caller', async () => {
  await pg.exec(migration); await pg.exec("INSERT INTO public.posts VALUES(1,'reh','{}',0,NULL); SET ROLE anon;");
  await assert.rejects(pg.exec("SELECT public.add_comment('reh','{}'::jsonb)"), /permission denied/);
  await assert.rejects(pg.exec('SELECT public.increment_likes(1)'), /permission denied/);
  assert.equal((await pg.query('SELECT public.get_server_time() IS NOT NULL AS ok')).rows[0].ok, true);
  await pg.exec('RESET ROLE');
  assert.equal((await pg.query('SELECT likes FROM public.posts')).rows[0].likes, 0);
});
test('existing table RLS still blocks INVOKER writes even when a caller has SELECT and UPDATE grants', async () => {
  await pg.exec(migration);
  await pg.exec("INSERT INTO public.posts VALUES(1,'reh','{}',0,NULL); GRANT SELECT,UPDATE ON public.posts TO anon; ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY; CREATE POLICY nobody ON public.posts TO anon USING(false) WITH CHECK(false); SET ROLE anon;");
  await pg.exec("SELECT public.add_comment('reh','{}'::jsonb); SELECT public.increment_likes(1); RESET ROLE;");
  const row = (await pg.query('SELECT likes,cardinality(comments) AS comments FROM public.posts')).rows[0];
  assert.deepEqual(row, { likes: 0, comments: 0 });
});
test('a changed original body aborts without changing other functions or adding indexes', async () => {
  await pg.exec("CREATE OR REPLACE FUNCTION public.add_comment(post_slug text,new_comment jsonb) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture changed'; END$$;");
  const before = await metadata(), indexes = await indexMetadata();
  await rejectedMigration();
  assert.deepEqual(await metadata(), before); assert.deepEqual(await indexMetadata(), indexes);
});
for (const [name, mutate] of [
  ['ACL', 'REVOKE EXECUTE ON FUNCTION public.get_server_time() FROM PUBLIC;'],
  ['owner', 'ALTER FUNCTION public.get_server_time() OWNER TO other_owner;'],
  ['DEFINER status', 'ALTER FUNCTION public.get_server_time() SECURITY DEFINER;'],
  ['foreign search path', 'ALTER FUNCTION public.get_server_time() SET search_path=user_shadow,public;'],
]) test('changed ' + name + ' aborts safely and preserves the detected foreign state', async () => {
  await pg.exec(mutate);
  const before = await metadata(), indexes = await indexMetadata();
  await rejectedMigration();
  assert.deepEqual(await metadata(), before); assert.deepEqual(await indexMetadata(), indexes);
});
test('browser or service-role CREATE on public prevents all hardening changes', async () => {
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await pg.exec('GRANT CREATE ON SCHEMA public TO ' + role);
    const before = await metadata(), indexes = await indexMetadata();
    await rejectedMigration(/JL_SCHEMA_HARDENING_DRIFT: public schema is writable/);
    assert.deepEqual(await metadata(), before); assert.deepEqual(await indexMetadata(), indexes);
    await pg.exec('REVOKE CREATE ON SCHEMA public FROM ' + role);
  }
});
test('a missing reviewed CASCADE foreign key prevents a partial patch', async () => {
  await pg.exec('ALTER TABLE public.revier_team_invites DROP CONSTRAINT revier_team_invites_team_id_fkey;');
  const before = await metadata(), indexes = await indexMetadata();
  await rejectedMigration(/JL_SCHEMA_HARDENING_DRIFT: changed FK/);
  assert.deepEqual(await metadata(), before); assert.deepEqual(await indexMetadata(), indexes);
});
test('an unrelated same-name index rolls back all function settings and other newly created indexes', async () => {
  await pg.exec('CREATE INDEX revier_outbox_account_generation_idx ON public.revier_notification_outbox(source_id);');
  const before = await metadata(), indexes = await indexMetadata();
  await rejectedMigration(/JL_SCHEMA_HARDENING_DRIFT: changed index/);
  assert.deepEqual(await metadata(), before); assert.deepEqual(await indexMetadata(), indexes);
});

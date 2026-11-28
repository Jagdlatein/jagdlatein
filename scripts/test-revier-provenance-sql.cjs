// PostgreSQL/WASM with synthetic records. No live database or providers.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH;
if (!runtime || !fs.existsSync(runtime)) throw Error('Set JL_PAYPAL_TEST_PGLITE_PATH to the existing isolated PGlite runtime.');
const { PGlite } = require(runtime);
const read = file => fs.readFileSync(path.join(root, 'supabase/migrations', file), 'utf8');
const migration = read('20261128194809_revier_boundary_provenance.sql');
const actor = read('20261007120000_account_deletion.sql').match(/CREATE OR REPLACE FUNCTION public\.require_current_request_actor\(\)[\s\S]*?END \$\$;/)[0];
const previous = read('20261023210000_manual_account_access.sql');
const checker = previous.slice(previous.indexOf('CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()'), previous.indexOf('SELECT public.require_complete_account_deletion_dependencies();'));
const email = 'owner@example.invalid', generation = '11111111-1111-4111-8111-111111111111';
let pg, before, after;
async function metadata() { return (await pg.query("SELECT prosrc,proacl::text,proowner,prosecdef,proconfig,provolatile,proparallel FROM pg_proc WHERE oid='public.revier_team_action(text,uuid,text,jsonb)'::regprocedure")).rows[0]; }
async function call(action, payload = {}) { return (await pg.query('SELECT public.revier_team_action($1,$2,$3,$4::jsonb) AS value', [email, generation, action, JSON.stringify(payload)])).rows[0].value; }
test.before(async () => {
  pg = new PGlite(); await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE userprofile(email text PRIMARY KEY, account_generation uuid NOT NULL UNIQUE);');
  await pg.exec(actor); await pg.exec(checker); await pg.exec(read('20261128120000_revier_preferences.sql')); await pg.exec(read('20261128130000_revier_teams.sql'));
  before = await metadata(); await pg.exec(migration); after = await metadata();
  await pg.query('INSERT INTO userprofile VALUES($1,$2)', [email,generation]);
  await pg.query("SELECT set_config('request.headers',$1,false)", [JSON.stringify({ 'x-jagdlatein-account-email': email, 'x-jagdlatein-account-generation': generation })]);
});
test.after(async () => pg?.close());
test('Additive migration preserves grants, owner and all action code except two optional-key checks', async () => {
  const oldCount = "(SELECT count(*) FROM jsonb_object_keys(territory))<>(CASE WHEN territory ? 'plans' THEN 8 ELSE 7 END)";
  const newCount = "(SELECT count(*) FROM jsonb_object_keys(territory))<>(7 + CASE WHEN territory ? 'plans' THEN 1 ELSE 0 END + CASE WHEN territory ? 'boundarySource' THEN 1 ELSE 0 END)";
  const oldKeys = "k.key NOT IN ('id','name','country','region','boundary','facilities','observations','plans')";
  const newKeys = "k.key NOT IN ('id','name','country','region','boundary','facilities','observations','plans','boundarySource')";
  assert.deepEqual(after, { ...before, prosrc: before.prosrc.replace(oldCount,newCount).replace(oldKeys,newKeys) });
  await pg.exec(migration); assert.deepEqual(await metadata(), after);
  for (const role of ['anon','authenticated']) assert.equal((await pg.query("SELECT has_function_privilege($1,'public.revier_team_action(text,uuid,text,jsonb)','EXECUTE') AS ok",[role])).rows[0].ok,false);
  assert.equal((await pg.query("SELECT has_function_privilege('service_role','public.revier_team_action(text,uuid,text,jsonb)','EXECUTE') AS ok")).rows[0].ok,true);
});
test('Shared source metadata survives a real revisioned round trip; unknown keys and stale writes still fail', async () => {
  let team = (await call('create',{name:'Synthetische Gruppe'})).team;
  const source = { sourceId:'ch-lu-jagdrevx-20241003', featureId:'12', datasetDate:'2024-10-03', fetchedAt:'2026-11-28T12:00:00.000Z', changed:false };
  const settings = {version:1,territories:[{id:'wald',name:'Wald',country:'CH',region:'LU',boundary:{type:'Polygon',coordinates:[[[8,47],[9,47],[9,48],[8,48],[8,47]]]},boundarySource:source,facilities:[],observations:[]}],activeId:'wald',channels:{email:false,push:false}};
  const initialRevision=team.revision;
  team=(await call('save_settings',{teamId:team.id,revision:team.revision,settings})).team;
  assert.deepEqual(team.settings.territories[0].boundarySource,source);
  await assert.rejects(call('save_settings',{teamId:team.id,revision:initialRevision,settings}),/JL_TEAM_REVISION/);
  const bad=structuredClone(settings);bad.territories[0].unapproved=true;
  await assert.rejects(call('save_settings',{teamId:team.id,revision:team.revision,settings:bad}),/INVALID/);
  delete settings.territories[0].boundarySource;
  team=(await call('save_settings',{teamId:team.id,revision:team.revision,settings})).team;
  assert.equal(Object.hasOwn(team.settings.territories[0],'boundarySource'),false);
});

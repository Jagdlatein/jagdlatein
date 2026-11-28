// Real PostgreSQL/WASM with synthetic accounts only. No network, live account,
// subscription, email provider or persistent database is contacted.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { root } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
if (!fs.existsSync(runtime)) throw Error('Use the existing isolated PGlite runtime via JL_PAYPAL_TEST_PGLITE_PATH.');
const { PGlite } = require(runtime);
const base = fs.readFileSync(path.join(root, 'supabase/migrations/20261128120000_revier_preferences.sql'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261128130000_revier_teams.sql'), 'utf8');
const actorSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261007120000_account_deletion.sql'), 'utf8').match(/CREATE OR REPLACE FUNCTION public\.require_current_request_actor\(\)[\s\S]*?END \$\$;/)[0];
const previous = fs.readFileSync(path.join(root, 'supabase/migrations/20261023210000_manual_account_access.sql'), 'utf8');
const checker = previous.slice(previous.indexOf('CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()'), previous.indexOf('SELECT public.require_complete_account_deletion_dependencies();'));
const A = 'owner@example.invalid', B = 'member@example.invalid', C = 'other@example.invalid';
const G = '11111111-1111-4111-8111-111111111111', H = '22222222-2222-4222-8222-222222222222', I = '33333333-3333-4333-8333-333333333333';
const digest = value => createHash('sha256').update(value).digest('hex');
let pg, sourceTick = 0, sourceBase = 0;
const headers = async (email = A, generation = G) => pg.query("SELECT set_config('request.headers',$1,false)", [JSON.stringify({ 'x-jagdlatein-account-email': email, 'x-jagdlatein-account-generation': generation })]);
const call = async (action, payload = {}, email = A, generation = G) => (await pg.query('SELECT public.revier_team_action($1,$2,$3,$4::jsonb) AS value', [email, generation, action, JSON.stringify(payload)])).rows[0].value;
const create = async () => (await call('create', { name: 'Testrevier' })).team;
const invite = async (team, role = 'viewer', token = 'one-use-synthetic') => {
  const result = await call('invite', { teamId: team.id, revision: team.revision, role, tokenHash: digest(token) });
  return { team: result.team, tokenHash: digest(token) };
};
const shared = () => ({ version: 1, territories: [{ id: 'wald', name: 'Wald', country: 'CH', region: 'ZH', boundary: null, facilities: [], observations: [] }], activeId: 'wald', channels: { email: false, push: false } });
const preferences = async (email = B, generation = H, channels = { email: true, push: false }, region = null) => {
  await headers(email, generation);
  const value = region ? shared() : { version: 1, territories: [], activeId: null, channels };
  if (region) { value.territories[0].region = region; value.channels = channels; }
  return (await pg.query('SELECT public.set_account_revier($1,$2,$3::jsonb,0) AS value', [email, generation, JSON.stringify(value)])).rows[0].value;
};
const regionNotice = async marker => (await pg.query("SELECT public.record_revier_source_change('ch-zh-meldungen','CH','ZH',$1,$2,$3) AS value", [digest(marker), digest(`event:${marker}`), new Date(sourceBase + ++sourceTick).toISOString()])).rows[0].value;
const claimNotices = async () => (await pg.query('SELECT * FROM public.claim_revier_notification(10)')).rows;
const validNotice = async row => (await pg.query('SELECT public.validate_revier_notification($1,$2) AS value', [row.id, row.lease_token])).rows[0].value;
async function memberGroup(token = 'notice-member') {
  await headers(); let team = await create();
  team = (await call('save_settings', { teamId: team.id, revision: team.revision, settings: shared() })).team;
  const issued = await invite(team, 'viewer', token);
  await headers(B, H);
  return (await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H)).team;
}

test.before(async () => {
  pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE TABLE userprofile(email text PRIMARY KEY, account_generation uuid NOT NULL UNIQUE);');
  await pg.exec(actorSql); await pg.exec(checker); await pg.exec(base); await pg.exec(migration);
});
test.after(async () => { if (pg) await pg.close(); });
test.beforeEach(async () => {
  sourceTick = 0; sourceBase = Date.now() - 30000;
  await pg.exec('RESET ROLE; TRUNCATE userprofile CASCADE; TRUNCATE revier_source_snapshots; UPDATE revier_worker_settings SET enabled=false,last_run_at=null,email_ready=false,push_ready=false;');
  await pg.query('INSERT INTO userprofile VALUES($1,$2),($3,$4),($5,$6)', [A, G, B, H, C, I]); await headers();
});

test('group migration executes twice, preserves old deletion checks and has no billing effects', async () => {
  await pg.exec(migration);
  assert.deepEqual(await call('list'), { teams: [] });
  const start = 'CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()';
  const end = 'SELECT public.require_complete_account_deletion_dependencies();';
  const previousChecker = base.slice(base.indexOf(start), base.indexOf(end)).replace(/\r\n/g, '\n');
  let extended = migration.slice(migration.indexOf(start), migration.indexOf(end)).replace(/\r\n/g, '\n');
  extended = extended.replace(",to_regclass('public.revier_teams'),to_regclass('public.revier_team_members'),to_regclass('public.revier_team_invites')", '');
  for (const row of ["        ('userprofile','revier_teams',ARRAY['account_generation'],ARRAY['owner_generation']),\n",
    "        ('userprofile','revier_team_members',ARRAY['account_generation'],ARRAY['account_generation']),\n",
    "        ('revier_teams','revier_team_members',ARRAY['id'],ARRAY['team_id']),\n",
    "        ('revier_teams','revier_team_invites',ARRAY['id'],ARRAY['team_id']),\n"]) extended = extended.replace(row, '');
  assert.equal(extended, previousChecker);
  assert.doesNotMatch(migration, /(?:INSERT INTO|UPDATE) public\.(?:paypal|apple|account_access)/i);
});

test('browser roles cannot read tables or execute either group function; service role has RPC only', async () => {
  for (const role of ['anon', 'authenticated']) {
    await pg.exec(`SET ROLE ${role}`);
    await assert.rejects(pg.query('SELECT * FROM revier_teams'), /permission denied/);
    await assert.rejects(call('list'), /permission denied/);
    await pg.exec('RESET ROLE');
  }
  for (const table of ['revier_teams', 'revier_team_members', 'revier_team_invites']) {
    assert.equal((await pg.query('SELECT relrowsecurity FROM pg_class WHERE relname=$1', [table])).rows[0].relrowsecurity, true);
    assert.equal((await pg.query("SELECT has_table_privilege('service_role',$1,'SELECT') AS ok", [table])).rows[0].ok, false);
  }
  assert.equal((await pg.query("SELECT has_function_privilege('service_role','public.jagdlatein_revier_team_result(uuid,uuid)','EXECUTE') AS ok")).rows[0].ok, false);
  await pg.exec('SET ROLE service_role'); assert.deepEqual(await call('list'), { teams: [] }); await pg.exec('RESET ROLE');
});

test('creation is account-generation bound and group reads never enumerate outsiders or email addresses', async () => {
  const team = await create(); assert.equal(team.role, 'owner'); assert.equal(team.memberCount, 1); assert.equal(team.revision, 1);
  assert.deepEqual(team.settings.channels, { email: false, push: false });
  assert.equal(team.members[0].displayName, 'Revierleitung'); assert.equal(team.members[0].isSelf, true);
  assert.doesNotMatch(JSON.stringify(team), /owner@example|account_generation|token_hash/);
  await headers(B, H); assert.deepEqual(await call('list', {}, B, H), { teams: [] });
  await assert.rejects(call('get', { teamId: team.id }, B, H), /JL_TEAM_NOT_FOUND/);
  await assert.rejects(call('create', { name: 'Forged' }), /JL_TEAM_IDENTITY/);
  await pg.query("SELECT set_config('request.headers','{}',false)"); await assert.rejects(create(), /JL_TEAM_IDENTITY/);
});

test('single-use invitations store hashes only and redeem into the explicit assigned role', async () => {
  let team = await create(); const issued = await invite(team); team = issued.team;
  const stored = (await pg.query('SELECT token_hash,used_at FROM revier_team_invites')).rows[0];
  assert.equal(stored.token_hash, issued.tokenHash); assert.equal(stored.used_at, null);
  await headers(B, H);
  const joined = (await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitpächter' }, B, H)).team;
  assert.equal(joined.role, 'viewer'); assert.equal(joined.memberCount, 2); assert.equal(joined.invites.length, 0);
  assert.equal(joined.members.filter(member => member.isSelf).length, 1);
  await headers(C, I); await assert.rejects(call('join', { tokenHash: issued.tokenHash, displayName: 'Dritter' }, C, I), /JL_TEAM_INVITE/);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_team_members')).rows[0].n, 2);
});

test('expired and revoked invites cannot join and account recreation cannot inherit a membership', async () => {
  let issued = await invite(await create(), 'editor');
  await pg.exec("UPDATE revier_team_invites SET expires_at=clock_timestamp()-interval '1 minute',created_at=clock_timestamp()-interval '2 minutes'");
  await headers(B, H); await assert.rejects(call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H), /JL_TEAM_INVITE/);
  await headers(); issued = await invite(issued.team, 'editor', 'second-synthetic');
  const revoked = await call('revoke_invite', { teamId: issued.team.id, revision: issued.team.revision, inviteId: issued.team.invites.find(item => item.status === 'open').id });
  await headers(B, H); await assert.rejects(call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H), /JL_TEAM_INVITE/);
  await headers(); issued = await invite(revoked.team, 'editor', 'third-synthetic');
  await headers(B, H); await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H);
  await pg.query('DELETE FROM userprofile WHERE account_generation=$1', [H]);
  const replacement = '44444444-4444-4444-8444-444444444444'; await pg.query('INSERT INTO userprofile VALUES($1,$2)', [B, replacement]);
  await assert.rejects(call('list', {}, B, H), /JL_TEAM_IDENTITY|ACCOUNT_GENERATION/);
  await headers(B, replacement); assert.deepEqual(await call('list', {}, B, replacement), { teams: [] });
});

test('viewers cannot write or invite; editors cannot escalate themselves, remove others or delete groups', async () => {
  let issued = await invite(await create());
  await headers(B, H); let member = (await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H)).team;
  const scope = () => ({ teamId: member.id, revision: member.revision });
  await assert.rejects(call('save_settings', { ...scope(), settings: shared() }, B, H), /JL_TEAM_FORBIDDEN/);
  await assert.rejects(call('invite', { ...scope(), role: 'viewer', tokenHash: digest('cannot-invite') }, B, H), /JL_TEAM_FORBIDDEN/);
  await headers(); member = (await call('set_role', { ...scope(), memberId: member.members.find(item => item.isSelf).id, role: 'editor' })).team;
  await headers(B, H); member = (await call('get', { teamId: member.id }, B, H)).team;
  member = (await call('save_settings', { ...scope(), settings: shared() }, B, H)).team;
  assert.deepEqual(member.settings, shared());
  for (const [action, extra] of [['delete', {}], ['set_role', { memberId: member.members.find(item => item.isSelf).id, role: 'owner' }],
    ['remove_member', { memberId: member.members.find(item => item.role === 'owner').id }]]) {
    await assert.rejects(call(action, { ...scope(), ...extra }, B, H), /JL_TEAM_FORBIDDEN/);
  }
});

test('owner removal and revision checks immediately block old member writes without overwriting shared records', async () => {
  let issued = await invite(await create(), 'editor');
  await headers(B, H); const joined = (await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H)).team;
  await headers(); let owner = (await call('get', { teamId: joined.id })).team;
  await assert.rejects(call('rename', { teamId: owner.id, revision: owner.revision - 1, name: 'Stale' }), /JL_TEAM_REVISION/);
  owner = (await call('remove_member', { teamId: owner.id, revision: owner.revision, memberId: owner.members.find(item => item.role === 'editor').id })).team;
  await headers(B, H); await assert.rejects(call('save_settings', { teamId: joined.id, revision: joined.revision, settings: shared() }, B, H), /JL_TEAM_NOT_FOUND/);
  await headers(); assert.deepEqual((await call('get', { teamId: owner.id })).team.settings.territories, []);
});

test('owner cannot remove own role; members can leave; owner deletion cascades all group data', async () => {
  const issued = await invite(await create(), 'viewer');
  await headers(B, H); const joined = (await call('join', { tokenHash: issued.tokenHash, displayName: 'Mitglied' }, B, H)).team;
  assert.deepEqual(await call('leave', { teamId: joined.id, revision: joined.revision }, B, H), { removed: true });
  await headers(); const team = (await call('get', { teamId: joined.id })).team;
  await assert.rejects(call('remove_member', { teamId: team.id, revision: team.revision, memberId: team.members[0].id }), /JL_TEAM_NOT_FOUND/);
  await assert.rejects(call('leave', { teamId: team.id, revision: team.revision }), /JL_TEAM_FORBIDDEN/);
  await pg.exec('SELECT public.require_complete_account_deletion_dependencies()');
  await pg.query('DELETE FROM userprofile WHERE account_generation=$1', [G]);
  for (const table of ['revier_teams', 'revier_team_members', 'revier_team_invites']) assert.equal((await pg.query(`SELECT count(*)::integer AS n FROM ${table}`)).rows[0].n, 0);
});

test('limits and shared notification consent reject unsafe changes atomically', async () => {
  const team = await create();
  await assert.rejects(call('save_settings', { teamId: team.id, revision: team.revision, settings: { ...shared(), channels: { email: true, push: false } } }), /JL_TEAM_INVALID/);
  for (let i = 1; i < 5; i++) await create(); await assert.rejects(create(), /JL_TEAM_LIMIT/);
  let current = team;
  for (let i = 0; i < 10; i++) current = (await invite(current, 'viewer', `invitation-${i}`)).team;
  await assert.rejects(invite(current, 'viewer', 'too-many'), /JL_TEAM_LIMIT/);
});

test('team-only members receive matching notices only after personal opt-in, without copying group channels', async () => {
  await memberGroup();
  await preferences();
  await preferences(C, I, { email: true, push: false }, 'BE');
  await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  assert.equal((await regionNotice('baseline')).queued, 0);
  assert.equal((await regionNotice('changed')).queued, 1);
  const rows = (await pg.query('SELECT account_generation,account_email,source_country,source_region,channel FROM revier_notification_outbox')).rows;
  assert.deepEqual(rows, [{ account_generation: H, account_email: B, source_country: 'CH', source_region: 'ZH', channel: 'email' }]);
  assert.deepEqual((await pg.query('SELECT settings FROM revier_teams')).rows[0].settings.channels, { email: false, push: false });
  assert.deepEqual((await pg.query('SELECT settings FROM revier_preferences WHERE account_generation=$1', [H])).rows[0].settings.territories, []);
});
test('membership without personal channel consent never enables a notification', async () => {
  await memberGroup(); await preferences(B, H, { email: false, push: false });
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline');
  assert.equal((await regionNotice('changed')).queued, 0);
  assert.equal((await pg.query('SELECT count(*)::integer AS n FROM revier_notification_outbox')).rows[0].n, 0);
});
test('personal scope plus multiple matching groups still queues one notice per account and channel', async () => {
  await memberGroup('notice-group-one'); await memberGroup('notice-group-two');
  await preferences(B, H, { email: true, push: true }, 'ZH');
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline');
  assert.equal((await regionNotice('changed')).queued, 2);
  const rows = (await pg.query('SELECT account_generation,channel FROM revier_notification_outbox ORDER BY channel')).rows;
  assert.deepEqual(rows, [{ account_generation: H, channel: 'email' }, { account_generation: H, channel: 'push' }]);
});
test('leaving a group cancels pending team-only notices despite an unchanged personal preference revision', async () => {
  const team = await memberGroup(); await preferences();
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline'); await regionNotice('changed');
  await headers(B, H); await call('leave', { teamId: team.id, revision: team.revision }, B, H);
  assert.equal((await pg.query('SELECT revision FROM revier_preferences WHERE account_generation=$1', [H])).rows[0].revision, 1);
  assert.deepEqual(await claimNotices(), []);
  assert.equal((await pg.query('SELECT status FROM revier_notification_outbox')).rows[0].status, 'cancelled');
});
test('owner removal invalidates an already leased notice before provider delivery', async () => {
  const team = await memberGroup(); await preferences();
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline'); await regionNotice('changed');
  const [notice] = await claimNotices(); assert.equal(await validNotice(notice), true);
  await headers(); const owner = (await call('get', { teamId: team.id })).team;
  await call('remove_member', { teamId: owner.id, revision: owner.revision, memberId: owner.members.find(member => member.role === 'viewer').id });
  assert.equal(await validNotice(notice), false);
  // The worker finishes a false pre-delivery validation as cancelled. No
  // provider is involved in this real PostgreSQL integration check.
  assert.equal((await pg.query("SELECT public.finish_revier_notification($1,$2,'cancelled') AS value", [notice.id, notice.lease_token])).rows[0].value, true);
  assert.equal((await pg.query('SELECT status FROM revier_notification_outbox')).rows[0].status, 'cancelled');
});
test('group region changes invalidate former team scope while unrelated private subscriptions stay valid', async () => {
  const team = await memberGroup(); await preferences(); await preferences(C, I, { email: true, push: false }, 'ZH');
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline'); await regionNotice('changed');
  const notices = await claimNotices(); assert.equal(notices.length, 2);
  await headers(); const owner = (await call('get', { teamId: team.id })).team;
  const moved = shared(); moved.territories[0].region = 'BE';
  await call('save_settings', { teamId: owner.id, revision: owner.revision, settings: moved });
  assert.equal(await validNotice(notices.find(row => row.account_generation === H)), false);
  assert.equal(await validNotice(notices.find(row => row.account_generation === I)), true);
});
test('private matching scope remains eligible when group membership ends', async () => {
  const team = await memberGroup(); await preferences(B, H, { email: true, push: false }, 'ZH');
  await pg.exec('UPDATE revier_worker_settings SET enabled=true'); await regionNotice('baseline'); await regionNotice('changed');
  const [notice] = await claimNotices();
  await headers(B, H); await call('leave', { teamId: team.id, revision: team.revision }, B, H);
  assert.equal(await validNotice(notice), true);
});
test('internal region helper cannot be called by browser or service roles, but checked worker RPCs still work', async () => {
  await memberGroup(); await preferences(); await pg.exec('UPDATE revier_worker_settings SET enabled=true');
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.equal((await pg.query("SELECT has_function_privilege($1,'public.revier_notice_region(uuid,jsonb,text,text)','EXECUTE') AS value", [role])).rows[0].value, false);
    await pg.exec(`SET ROLE ${role}`);
    await assert.rejects(pg.query("SELECT public.revier_notice_region($1,'{}','CH','ZH')", [H]), /permission denied/);
    await pg.exec('RESET ROLE');
  }
  await pg.exec('SET ROLE service_role'); await regionNotice('baseline'); assert.equal((await regionNotice('changed')).queued, 1);
  const [notice] = await claimNotices(); assert.equal(await validNotice(notice), true); await pg.exec('RESET ROLE');
});

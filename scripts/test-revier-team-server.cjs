const test = require('node:test'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader } = require('./helpers/project-module.cjs');
const G = '11111111-1111-4111-8111-111111111111', T = '22222222-2222-4222-8222-222222222222', M = '33333333-3333-4333-8333-333333333333';
const session = { email: 'synthetic@example.invalid', accountGeneration: G };
const blank = () => ({ version: 1, territories: [], activeId: null, channels: { email: false, push: false } });
const detail = (revision = 1) => ({ id: T, name: 'Waldgruppe', role: 'owner', revision, memberCount: 1, settings: blank(), members: [{ id: M, displayName: 'Leitung', role: 'owner', isSelf: true }], invites: [] });
function harness(options = {}) {
  let checks = 0;
  const calls = [];
  const db = { async rpc(name, args) {
    calls.push({ name, args });
    if (options.databaseError) return { error: options.databaseError };
    const revision = args.p_payload?.revision;
    return { data: options.result || (args.p_action === 'list' ? { teams: [] } : ['delete', 'leave'].includes(args.p_action) ? { removed: true } : { team: detail(revision ? revision + 1 : 1) }) };
  } };
  const loader = createLoader({
    './course-progress-server': { getAccountDatabase() { return db; }, async requireCurrentAccount() { if (++checks === options.failCheck) throw Object.assign(new Error('Renew'), { code: 'SESSION_RENEWAL_REQUIRED', status: 401 }); }, sessionRenewalRequired() { return Object.assign(new Error('Renew'), { code: 'SESSION_RENEWAL_REQUIRED', status: 401 }); } },
    './apple-review-login-policy': { isMarkedReviewSession() { return Boolean(options.review); } },
  });
  return { api: loader('lib/revier-team-server.js'), core: loader('lib/revier-team-core.js'), server: loader('lib/revier-server.js'), calls, db, get checks() { return checks; } };
}

test('read and write requests bind current generation twice and only use the atomic RPC', async () => {
  const h = harness();
  const result = await h.api.readRevierTeams(session, null, h.db);
  assert.equal(result.accountKey, G); assert.equal(h.checks, 2);
  assert.equal(result.pricing.discountPerMember, 15); assert.equal(result.pricing.minPayingMembers, 2); assert.equal(result.pricing.active, false);
  const saved = await h.api.mutateRevierTeam(session, { action: 'save_settings', teamId: T, revision: 1, settings: blank() }, h.db);
  assert.equal(saved.team.revision, 2); assert.equal(h.checks, 4);
  assert.deepEqual(h.calls[1], { name: 'revier_team_action', args: { p_email: session.email, p_account_generation: G, p_action: 'save_settings', p_payload: { teamId: T, revision: 1, settings: blank() } } });
});

test('invitation secrets are cryptographically hashed before database access and only returned after confirmation', async () => {
  const h = harness(), token = 'a'.repeat(43);
  const issued = await h.api.mutateRevierTeam(session, { action: 'invite', teamId: T, revision: 1, role: 'viewer' }, h.db, () => token);
  assert.equal(issued.invitationToken, token);
  assert.equal(h.calls[0].args.p_payload.tokenHash, createHash('sha256').update(token).digest('hex'));
  assert.doesNotMatch(JSON.stringify(h.calls), new RegExp(token));
  const join = harness();
  await join.api.mutateRevierTeam(session, { action: 'join', token, displayName: 'Mitglied' }, join.db);
  assert.equal(Object.hasOwn(join.calls[0].args.p_payload, 'token'), false);
  assert.equal(join.calls[0].args.p_payload.displayName, 'Mitglied');
  const expired = harness({ failCheck: 2 });
  await assert.rejects(expired.api.mutateRevierTeam(session, { action: 'invite', teamId: T, revision: 1, role: 'viewer' }, expired.db, () => token), { code: 'SESSION_RENEWAL_REQUIRED' });
});

test('strict operation schemas prevent role escalation, incidental fields, malformed revisions and shared notice activation', async () => {
  const h = harness();
  for (const input of [
    { action: 'invite', teamId: T, revision: 1, role: 'owner' }, { action: 'delete', teamId: T, revision: '1' },
    { action: 'create', name: 'x', admin: true }, { action: 'join', token: 'short', displayName: 'x' },
    { action: 'set_role', teamId: T, revision: 1, memberId: M, role: 'owner' },
    { action: 'save_settings', teamId: T, revision: 1, settings: { ...blank(), channels: { email: true, push: false } } },
  ]) await assert.rejects(h.api.mutateRevierTeam(session, input, h.db), { code: 'INVALID_REVIER_TEAM' });
  assert.equal(h.calls.length, 0);
  assert.deepEqual(h.core.sharedRevierSettings({ ...blank(), channels: { email: true, push: true } }).channels, { email: false, push: false });
  assert.equal(h.core.REVIER_TEAM_PRICING.discountPerMember, 15); assert.equal(h.core.REVIER_TEAM_PRICING.active, false);
});

test('role and invitation errors are non-enumerating and database details never reach clients', async () => {
  for (const [sqlMessage, expected] of [['JL_TEAM_FORBIDDEN', 'REVIER_TEAM_NOT_AVAILABLE'], ['JL_TEAM_NOT_FOUND', 'REVIER_TEAM_NOT_AVAILABLE'],
    ['JL_TEAM_INVITE expired', 'REVIER_TEAM_INVITE_INVALID'], ['JL_TEAM_REVISION', 'REVIER_TEAM_REVISION_CHANGED'], ['JL_TEAM_IDENTITY', 'SESSION_RENEWAL_REQUIRED']]) {
    const h = harness({ databaseError: { message: sqlMessage + ' private details' } });
    await assert.rejects(h.api.readRevierTeams(session, T, h.db), { code: expected });
  }
  const setup = harness({ databaseError: { code: 'PGRST202', message: 'private table secret' } });
  let failure; try { await setup.api.readRevierTeams(session, null, setup.db); } catch (error) { failure = error; }
  assert.equal(failure.code, 'REVIER_TEAM_SETUP_REQUIRED');
  const response = setup.server.revierErrorResponse(failure);
  assert.equal(response.status, 503); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.doesNotMatch(JSON.stringify(await response.json()), /private table|secret/);
});

test('wrong team, revision, identity and unconfirmed payloads never become successful saves', async () => {
  for (const wrong of [{ team: { ...detail(2), id: M } }, { team: detail(1) }, { team: { ...detail(2), settings: { ...blank(), channels: { email: true, push: false } } } }]) {
    const h = harness({ result: wrong });
    await assert.rejects(h.api.mutateRevierTeam(session, { action: 'save_settings', teamId: T, revision: 1, settings: blank() }, h.db), { code: 'REVIER_TEAM_UNAVAILABLE' });
  }
  const h = harness();
  assert.throws(() => h.api.requireTeamRequestAccount(new Request('https://jagdlatein.de/api/revier/teams', { headers: { 'x-jagdlatein-team-account': M } }), session), { code: 'REVIER_TEAM_ACCOUNT_CHANGED' });
  assert.throws(() => h.api.requireTeamRequestAccount(new Request('https://jagdlatein.de/api/revier/teams'), { ...session, accountGeneration: null }), { code: 'SESSION_RENEWAL_REQUIRED' });
  const review = harness({ review: true });
  await assert.rejects(review.api.mutateRevierTeam(session, { action: 'create', name: 'x' }, review.db), { code: 'REVIER_TEAM_REVIEW_ACCOUNT' });
});

test('bounded streaming JSON reader rejects malformed or interrupted requests', async () => {
  const h = harness();
  assert.deepEqual(await h.api.readTeamBody(new Request('https://jagdlatein.de/', { method: 'POST', body: '{"action":"create","name":"Wald"}' })), { action: 'create', name: 'Wald' });
  await assert.rejects(h.api.readTeamBody(new Request('https://jagdlatein.de/', { method: 'POST', body: '{' })), { code: 'INVALID_REVIER_TEAM' });
  await assert.rejects(h.api.readTeamBody(new Request('https://jagdlatein.de/', { method: 'POST', headers: { 'content-length': String(h.api.REVIER_TEAM_BODY_LIMIT + 1) }, body: '{}' })), { status: 413 });
});

test('safe DTOs omit generation/email/hash data and enforce one owner and one current member', () => {
  const { core } = harness();
  const input = { ...detail(), token_hash: 'private', account_email: 'private@example.invalid' };
  input.members[0].account_generation = G;
  const safe = core.normalizeTeamDetail(input);
  assert.doesNotMatch(JSON.stringify(safe), /account_generation|private@example|token_hash/);
  assert.equal(core.normalizeTeamDetail({ ...detail(), members: [{ ...detail().members[0], isSelf: false }] }), null);
  assert.equal(core.normalizeTeamDetail({ ...detail(), role: 'viewer' }), null);
  assert.equal(core.normalizeTeamDetail({ ...detail(), memberCount: 2 }), null);
});

function routeHarness() {
  const h = harness(), calls = [];
  const requireSameOriginJson = createLoader()('lib/course-progress-server.js').requireSameOriginJson;
  const route = createLoader({
    '../../../../lib/course-progress-server': { requireAccountSession() { return session; }, requireSameOriginJson },
    '../../../../lib/revier-server': h.server,
    '../../../../lib/revier-team-server': {
      readTeamBody: h.api.readTeamBody, requireTeamRequestAccount: h.api.requireTeamRequestAccount,
      async readRevierTeams(actor, teamId) { calls.push({ kind: 'get', actor, teamId }); return { accountKey: G, teams: [] }; },
      async mutateRevierTeam(actor, operation) { calls.push({ kind: 'post', actor, operation }); return { accountKey: G, team: detail() }; },
    },
  })('app/api/revier/teams/route.js');
  return { route, calls };
}

test('actual route enforces same-origin JSON and generation header before mutation', async () => {
  const h = routeHarness();
  const request = headers => new Request('https://jagdlatein.de/api/revier/teams', { method: 'POST', headers, body: '{"action":"create","name":"Wald"}' });
  assert.equal((await h.route.POST(request({ origin: 'https://evil.invalid', 'content-type': 'application/json', 'x-jagdlatein-team-account': G }))).status, 403);
  assert.equal((await h.route.POST(request({ origin: 'https://jagdlatein.de', 'content-type': 'text/plain', 'x-jagdlatein-team-account': G }))).status, 415);
  assert.equal((await h.route.POST(request({ origin: 'https://jagdlatein.de', 'content-type': 'application/json', 'x-jagdlatein-team-account': M }))).status, 409);
  assert.equal(h.calls.length, 0);
  const response = await h.route.POST(request({ origin: 'https://jagdlatein.de', 'content-type': 'application/json', 'x-jagdlatein-team-account': G }));
  assert.equal(response.status, 200); assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].operation, { action: 'create', name: 'Wald' });
  assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.equal(response.headers.get('vary'), 'Cookie');
});

test('actual route rejects ambiguous selectors and aborted requests before database work', async () => {
  const h = routeHarness();
  for (const query of ['?team=', `?team=${T}&team=${M}`, '?unknown=1']) assert.equal((await h.route.GET(new Request('https://jagdlatein.de/api/revier/teams' + query))).status, 400);
  const controller = new AbortController(); controller.abort();
  const response = await h.route.GET(new Request('https://jagdlatein.de/api/revier/teams', { signal: controller.signal }));
  assert.notEqual(response.status, 200); assert.equal(h.calls.length, 0);
});

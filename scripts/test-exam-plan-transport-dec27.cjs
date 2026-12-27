// Compare the public wire representation to the pre-split regional projections.
// The account adapter is always synthetic. No browser, account or storage access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { createLoader, local, root } = require('./helpers/project-module.cjs');

const load = createLoader();
const oldPage = load('lib/exam-study-plan-page-props.js').projectExamStudyPlanPageProps({
  data: load('lib/exam-study-plan-server.js').getExamStudyPlanData(),
  reviewCatalog: load('lib/daily-review-pool.js').getPackedDailyReviewCatalog(),
  examAlignment: load('lib/exam-alignment-server.js').getExamAlignmentData(),
  examBlueprint: load('lib/exam-blueprint-server.js').getExamBlueprintData(),
});
const { examCountries } = load('lib/exam-profile.js');
const profiles = examCountries.flatMap(c => c.regions.map(r => ({ country: c.code, region: r.code })));
const key = p => p.country + ':' + p.region;
const plan = load('pages/lernen/pruefungsplan.js').getStaticProps().props;
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const gzipBytes = value => gzipSync(JSON.stringify(value)).length;
const wire = value => JSON.parse(JSON.stringify(value));
const marker = 'private-test-data-dec27';
const paid = { paid: true, admin: false, email: marker + '@example.invalid', accountKey: marker };
const admin = { paid: false, admin: true, email: paid.email, accountKey: marker };
const unavailable = new Error(marker);

function metadataOnly(body) {
  const json = JSON.stringify(body);
  assert.ok(!json.includes(marker), 'The response must never reflect private input or exception details');
  assert.doesNotMatch(json, /"(?:answers|correct|correctAnswerIds|q|questions|explain|lessons|paragraphs|takeaway|articles|selectedAnswerId|history|entries|email|session|accountKey|userId|token|paid|admin)"\s*:/);
}

function fixture(extra = {}) {
  let account, seen;
  const handler = createLoader({
    ...extra,
    '../../../lib/account-access': { async getSignedAccountAccess(req) {
      seen.push(req);
      if (account instanceof Error) throw account;
      return account;
    } },
  })('pages/api/lernen/pruefungsplan.js').default;
  return async function request(query, expected = 200, identity = paid, method = 'GET') {
    account = identity;
    seen = [];
    const req = { method, query, headers: { cookie: 'synthetic=' + marker } };
    const headers = {};
    const res = {
      setHeader(name, value) { headers[name.toLowerCase()] = value; },
      status(code) { this.statusCode = code; return this; },
      json(value) { this.body = wire(value); return this; },
    };
    await handler(req, res);
    assert.equal(res.statusCode, expected, method + ' ' + JSON.stringify(query));
    assert.match(headers['cache-control'], /\bprivate\b/);
    assert.match(headers['cache-control'], /\bno-store\b/);
    assert.match(headers.vary, /\bcookie\b/i);
    assert.equal(seen.length, method === 'GET' ? 1 : 0);
    if (method === 'GET') assert.equal(seen[0], req);
    else assert.equal(headers.allow, 'GET');
    metadataOnly(res.body);
    if (expected !== 200) {
      assert.equal(typeof res.body.message, 'string');
      assert.ok(res.body.message.trim());
      for (const field of ['reviewCatalog', 'country', 'alignment', 'learningCatalog', 'examBlueprint', 'goalIndex', 'data']) {
        assert.equal(Object.hasOwn(res.body, field), false, 'No partial field ' + field);
      }
    }
    return res.body;
  };
}

test('Static plan preserves every common goal, source and regional goal ID without shipping any regional text or answer pool', () => {
  const index = {};
  for (const profile of profiles) {
    const alignment = oldPage.examAlignment.regions.find(r => key(r) === key(profile));
    assert.ok(alignment, key(profile));
    const ids = (alignment.subjectAreas || []).flatMap(area => area.goals.map(goal => goal.id));
    assert.equal(new Set(ids).size, ids.length);
    index[key(profile)] = ids;
  }
  assert.equal(Object.keys(index).length, 51);
  assert.deepEqual(wire(plan), { data: { categories: oldPage.data.categories, countries: [] }, examBlueprint: oldPage.examBlueprint, goalIndex: index, reviewSize: oldPage.reviewCatalog.rows.length });
  assert.ok(bytes(plan) < 128 * 1024);
  assert.ok(gzipBytes(plan) < 40 * 1024);
  metadataOnly(plan);
  const filename = path.join(root, 'pages/lernen/pruefungsplan.js');
  const { code } = local('next/dist/build/swc').transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, isPageFile: true, disableNextSsg: false,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  });
  assert.match(code, /__N_SSG/);
  assert.doesNotMatch(code, /exam-plan-transport-server|exam-study-plan-server|exam-alignment-server|exam-blueprint-server|daily-review-pool|learning-curriculum|regional-law-data/);
});

test('All 51 views match their original sources, counts, federal scope, goals and course starts with only one region in transit', async () => {
  const request = fixture();
  const used = new Set();
  let largest = 0, largestGzip = 0, detailed = 0;
  for (const query of profiles) {
    const entry = await request(query);
    const label = key(query);
    const country = oldPage.data.countries.find(c => c.code === query.country);
    const region = country.regions.find(r => r.code === query.region);
    const alignment = oldPage.examAlignment.regions.find(r => key(r) === label);
    assert.equal(entry.version, 1);
    assert.deepEqual(entry.reviewCatalog, oldPage.reviewCatalog, label);
    assert.deepEqual(entry.country, {
      code: query.country, regions: [region], federal: region.includesFederal ? country.federal : null,
    }, label);
    assert.deepEqual(entry.alignment, alignment, label);
    const ids = [...new Set([...(alignment.focus || []).flatMap(f => f.moduleIds), ...(alignment.moduleIds || [])])];
    const starts = {};
    for (const id of ids) {
      starts[id] = oldPage.examAlignment.learningCatalog[id];
      assert.equal(starts[id].id, id);
      used.add(id);
    }
    if (alignment.subjectAreas?.length) {
      detailed++;
      assert.deepEqual(ids, [], 'Detailed regional goals replace general course starts in ' + label);
    }
    assert.deepEqual(entry.learningCatalog, starts, label);
    largest = Math.max(bytes(entry), largest);
    largestGzip = Math.max(gzipBytes(entry), largestGzip);
  }
  assert.ok(detailed > 0 && detailed < profiles.length);
  assert.deepEqual(used, new Set(Object.keys(oldPage.examAlignment.learningCatalog)));
  // Local estimates for the page and its maximum follow-up, excluding HTTP headers.
  assert.ok(largest < 70 * 1024);
  assert.ok(bytes(plan) + largest < 200 * 1024);
  assert.ok(bytes(plan) + largest < bytes(oldPage) * 0.6);
  assert.ok(gzipBytes(plan) + largestGzip < gzipBytes(oldPage) * 0.7);
});

test('A request without a region returns exactly the common repetition catalog and no default or previously selected jurisdiction', async () => {
  const request = fixture();
  await request({ country: 'CH', region: 'ZH' });
  const entry = await request({}, 200, admin);
  assert.equal(entry.version, 1);
  assert.deepEqual(entry.reviewCatalog, oldPage.reviewCatalog);
  assert.deepEqual(load('lib/daily-review-catalog.js').unpackDailyReviewCatalog(entry.reviewCatalog),
    load('lib/daily-review-pool.js').getDailyReviewCatalog());
  assert.equal(entry.country, null);
  assert.equal(entry.alignment, null);
  assert.deepEqual(entry.learningCatalog, {});
  assert.ok(bytes(entry) < 48 * 1024);
});

test('Both API shapes require current signed paid or admin access, reject writes and fail closed when account checks fail', async () => {
  const request = fixture();
  for (const query of [{}, { country: 'AT', region: 'ST' }]) {
    await request(query, 200, admin);
    await request(query, 401, null);
    await request(query, 403, { paid: false, admin: false, email: paid.email });
    await request(query, 503, unavailable);
    await request(query, 200, paid);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']) await request(query, 405, paid, method);
  }
  await request({ country: marker, region: 'ZH' }, 401, null);
  await request({ country: 'DE', region: 'ZH' }, 403, {});
});

test('Incomplete, repeated, foreign and extraneous fields cannot trigger a fallback or expose a partial response', async () => {
  const request = fixture();
  const profile = { country: 'CH', region: 'SG' };
  for (const query of [
    { country: 'CH' }, { region: 'SG' }, { country: '', region: '' }, { country: null, region: 'SG' },
    { ...profile, country: ['CH'] }, { ...profile, country: ['CH', 'CH'] }, { ...profile, region: ['SG'] },
    { ...profile, region: ['SG', 'BE'] }, { ...profile, region: 0 }, { ...profile, country: ' CH' },
    { ...profile, country: 'ch' }, { ...profile, region: 'sg' }, { ...profile, region: 'SG ' },
    { ...profile, region: 'BUND' }, { ...profile, region: 'BY' }, { country: 'AT', region: 'ZH' },
    { country: 'DE', region: 'NOE' }, { country: 'FR', region: 'BE' }, { country: 'DE', region: 'constructor' },
    { ...profile, region: 'A'.repeat(512) }, { ...profile, email: marker }, { ...profile, history: marker },
    { ...profile, ['__proto__']: marker }, { ids: marker }, { answers: marker }, { country: marker, region: 'BE' },
  ]) await request(query, 400);
});

test('An unavailable regional projection returns no catalog, private error text or mismatched legal data', async () => {
  const request = fixture({ '../../../lib/exam-plan-transport-server': { getExamPlanDetails() { throw unavailable; } } });
  await request({ country: 'DE', region: 'SH' }, 503);
});

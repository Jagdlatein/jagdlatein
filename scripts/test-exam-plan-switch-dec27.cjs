// Real study-plan effects, an isolated store and deferred same-origin requests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const React = local('react');
const { createRoot } = local('react-dom/client');
const load = createLoader();
const props = load('pages/lernen/pruefungsplan.js').getStaticProps().props;
const { getExamPlanDetails } = load('lib/exam-plan-transport-server.js');
const { readExamPlanDetails } = load('lib/use-exam-plan-details.js');
const profiles = {
  bern: { country: 'CH', region: 'BE' }, berlin: { country: 'DE', region: 'BE' },
  zurich: { country: 'CH', region: 'ZH' }, bayern: { country: 'DE', region: 'BY' },
};
const responses = Object.fromEntries(Object.entries(profiles).map(([name, profile]) => [name, getExamPlanDetails(profile)]));
const storageKey = 'jagdlatein-exam-goals-v1';
const base = '/lernen/pruefungsplan';
const wrap = value => ({ __esModule: true, default: value });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { resolve, promise }; };
async function fixture(t, stored = {}) {
  const dom = new JSDOM('<main id="host"></main>', { url: 'https://isolated.invalid' + base });
  const host = dom.window.document.querySelector('#host');
  const memory = new Map([[storageKey, JSON.stringify({ version: 1, profiles: stored })]]);
  const requests = [], writes = [], originals = new Map();
  Object.defineProperty(dom.window, 'localStorage', { value: {
    getItem(key) { return memory.get(key) ?? null; },
    setItem(key, value) { writes.push(key); memory.set(key, value); },
    removeItem(key) { writes.push(key); memory.delete(key); },
  } });
  const fetch = (url, options) => {
    const pending = deferred();
    requests.push({ ...pending, url, options });
    return pending.promise;
  };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document,
    navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true, fetch })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  }
  let account = { ready: false, profile: null, persistence: 'device', saving: false, accountKey: null };
  const router = { isReady: true, asPath: base, query: {} };
  const product = createLoader({
    'next/router': { useRouter: () => router },
    'next/link': wrap(({ href, prefetch, children, ...rest }) => React.createElement('a', { href, ...rest }, children)),
    './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)),
    './PageMenu': { ...wrap(({ children }) => React.createElement('aside', null, children)), closePageMenu() {}, openPageMenu() {} },
    '../lib/use-exam-profile': wrap(() => account),
  });
  const Plan = product('components/ExamStudyPlan.js').default;
  const root = createRoot(host);
  let mounted = true;
  async function close() {
    if (mounted) await React.act(async () => root.unmount());
    mounted = false;
  }
  t.after(async () => {
    try { await close(); } finally {
      dom.window.close();
      for (const [key, value] of originals) {
        if (value) Object.defineProperty(globalThis, key, value); else delete globalThis[key];
      }
    }
  });
  async function show(profile, ready = true, accountKey = null) {
    account = { ...account, ready, profile, accountKey };
    await React.act(async () => root.render(React.createElement(Plan, props)));
  }
  async function reply(index, body, ok = true) {
    await React.act(async () => requests[index].resolve({ ok, json: async () => body }));
  }
  const region = () => host.querySelector('#exam-plan-regional-exam')?.parentElement;
  const retry = () => host.querySelector('[role=alert] button');
  const select = () => host.querySelector('.examGoal select');
  return { host, requests, writes, show, reply, close, region, retry, select, saved: () => JSON.parse(memory.get(storageKey)).profiles };
}

test('No request before profile readiness. Bern, Berlin and Bern again ignore superseded fetches and delayed bodies', async t => {
  const f = await fixture(t);
  await f.show(profiles.bern, false);
  assert.equal(f.requests.length, 0);
  assert.equal(f.region(), undefined);
  assert.ok(f.host.textContent.includes(props.examBlueprint.categories[0].goals[0].task));
  await f.show(profiles.bern);
  const old = deferred();
  await React.act(async () => f.requests[0].resolve({ ok: true, json: () => old.promise }));
  await f.show(profiles.berlin);
  await f.show(profiles.bern);
  assert.deepEqual(f.requests.map(r => r.url), ['CH', 'DE', 'CH'].map(c => '/api/lernen/pruefungsplan?country=' + c + '&region=BE'));
  for (const { options } of f.requests) {
    assert.equal(options.cache, 'no-store'); assert.equal(options.credentials, 'same-origin');
    assert.equal(options.redirect, 'error'); assert.equal(options.body, undefined);
  }
  assert.deepEqual(f.requests.map(r => r.options.signal.aborted), [true, true, false]);
  await f.reply(1, responses.berlin);
  await React.act(async () => old.resolve(responses.bern));
  assert.equal(f.region(), undefined);
  assert.equal(f.select().disabled, true);
  await f.reply(2, responses.bern);
  assert.ok(f.region().textContent.includes(responses.bern.alignment.summary));
  assert.ok(f.host.querySelector('#exam-plan-law').parentElement.querySelector('a[href="/jagdrecht/ch?region=BE"]'));
  await f.show(profiles.berlin);
  assert.equal(f.region(), undefined); assert.equal(f.host.querySelector('#exam-plan-law'), null);
  assert.ok(!f.host.textContent.includes(responses.bern.alignment.summary));
  await f.reply(3, responses.berlin);
  assert.ok(f.region().textContent.includes(responses.berlin.alignment.summary));
  assert.deepEqual(f.writes, []);
});

test('Saving marks in one region keeps all other common and regional IDs, even regions never opened', async t => {
  const common = props.examBlueprint.categories[0].goals[0].id;
  const other = Object.fromEntries(Object.entries(props.goalIndex).filter(([k]) => k !== 'CH:ZH')
    .map(([k, ids]) => [k, Object.fromEntries([common, ...ids].map(id => [id, 'erklaert']))]));
  const f = await fixture(t, other);
  await f.show(profiles.zurich); await f.reply(0, responses.zurich);
  assert.equal(f.select().value, 'offen');
  const mark = async (node, state) => React.act(async () => {
    assert.ok(!node.disabled); node.value = state; node.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await mark(f.select(), 'ueben');
  const regionalId = props.goalIndex['CH:ZH'][0];
  await mark(f.region().querySelector('.examGoal select'), 'erklaert');
  assert.deepEqual(f.saved(), { ...other, 'CH:ZH': { [common]: 'ueben', [regionalId]: 'erklaert' } });
  await f.show(profiles.bayern); await f.reply(1, responses.bayern);
  assert.equal(f.select().value, 'erklaert');
  assert.equal(f.region().querySelector('.examGoal select').value, 'erklaert');
  await f.show(profiles.zurich); await f.reply(2, responses.zurich);
  assert.equal(f.select().value, 'ueben');
  assert.equal(f.region().querySelector('.examGoal select').value, 'erklaert');
  assert.deepEqual(f.writes, [storageKey, storageKey]);
});

test('Mismatched profile, unavailable service and retry remain on the plan without displaying wrong law or zero scores', async t => {
  const f = await fixture(t);
  await f.show(profiles.bern); await f.reply(0, responses.berlin);
  for (let i = 1; i <= 2; i++) {
    assert.ok(f.retry()); assert.ok(f.select().disabled);
    assert.equal(f.select().selectedOptions[0].textContent, 'Nicht verfügbar');
    assert.equal(f.region(), undefined);
    assert.equal(f.host.querySelector('#exam-plan-law'), null);
    assert.equal(f.host.querySelector('#exam-plan-progress').parentElement.querySelector('dl'), null);
    await React.act(async () => f.retry().click());
    await f.reply(i, responses.bern, i === 2);
  }
  assert.equal(f.retry(), null); assert.ok(f.region()); assert.ok(!f.select().disabled);
  assert.deepEqual(f.writes, []);
});

test('No target loads only the shared review. Account changes and unmount retire pending requests', async t => {
  const f = await fixture(t);
  await f.show(null); assert.equal(f.requests[0].url, '/api/lernen/pruefungsplan');
  await f.reply(0, getExamPlanDetails(null));
  assert.equal(f.region(), undefined);
  assert.ok(f.host.querySelector('#exam-plan-progress').parentElement.querySelector('dl'));
  await f.show(profiles.bern, true, 'synthetic-one');
  await f.show(profiles.bern, true, 'synthetic-two');
  assert.ok(f.requests[1].options.signal.aborted);
  await f.reply(1, responses.bern); assert.equal(f.region(), undefined);
  await f.close(); assert.ok(f.requests[2].options.signal.aborted);
  await f.reply(2, responses.bern); assert.equal(f.host.innerHTML, '');
  assert.deepEqual(f.writes, []);
});

test('Damaged data, foreign references and an older release cannot be used for the active region', () => {
  for (const damage of [
    b => b.version++, b => b.release = 'old', b => b.country.code = 'DE', b => b.country.regions.push(b.country.regions[0]),
    b => b.country.regions[0].totalQuestionCount = -1, b => b.alignment.subjectAreas.pop(),
    b => b.alignment.sources[0].url = 'javascript:bad', b => b.reviewCatalog.rows.length = 0,
    b => b.country.federal = null, b => b.alignment.region = 'BE',
    b => delete b.alignment.formats[0].sourceIds, b => delete b.alignment.subjectAreas[0].sourceIds,
    b => b.alignment.subjectAreas[0].goals[0].relatedLessons = 'broken', b => b.reviewCatalog.rows.length = 1,
  ]) {
    const bad = structuredClone(responses.zurich); damage(bad);
    assert.throws(() => readExamPlanDetails(bad, profiles.zurich, props.goalIndex, props.reviewSize));
  }
});

test('A new deployment offers a page refresh instead of retrying against an outdated release', async t => {
  const f = await fixture(t);
  await f.show(profiles.bern);
  await f.reply(0, { ...responses.bern, release: 'changed-deployment' });
  assert.equal(f.retry().textContent, 'Seite aktualisieren');
  assert.equal(f.region(), undefined);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.writes, []);
});

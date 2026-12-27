// Exercise the actual response builders with local course data and synthetic access only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const edits = new Map(require('../data/quiz-plain-wording.json').map(edit => [edit.id, edit]));
const origin = 'https://jagdlatein.example.invalid';
const access = { paid: true, email: 'study@example.invalid' };
const account = {
  requirePaidAccount: async () => access,
  getSignedAccountAccess: async () => access,
};
const load = createLoader({ '../../../../lib/account-access': account, '../../../lib/account-access': account });
const chatRoute = 'app/api/lernen/jagdlatein-chat/route.js';
const offlineRoute = 'app/api/lernen/offline/route.js';
const reviewRoute = 'pages/api/lernen/wiederholung.js';
const chat = load(chatRoute);
const offline = load(offlineRoute);
const review = load(reviewRoute).default;
const { answerJagdlateinQuestion } = load('lib/jagdlatein-chat.js');
const { getDailyReviewQuestions } = load('lib/daily-review-pool.js');
const { createOfflinePack } = load('lib/offline-learning-server.js');
const { validateOfflinePack } = load('lib/offline-learning.js');
const { getLearningModule } = load('lib/learning-curriculum.js');
const dogCourse = 'wissen-vertiefung-hunde-nase-spur-laut';
const dogId = `${dogCourse}-${dogCourse}-ausatemrichtung-frage-1`;
const mapCourse = 'wissen-ausbau-anwendung-kartenprofile-2026';
const duckId = 'wissen-federwild-beobachtung-vogel-lamellen-funktion';
const lawCourses = ['wissen-jagdrecht-ch', 'wissen-jagdrecht-at', 'wissen-jagdrecht-de'];
const wire = value => JSON.parse(JSON.stringify(value));

test.beforeEach(t => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request'); });
  t.after(() => assert.equal(network.mock.callCount(), 0));
});

function expectedQuestion(question) {
  const edit = edits.get(question.id);
  if (!edit) return question;
  assert.equal(edit.original, question.q, question.id);
  assert.notEqual(edit.prompt, question.q, question.id);
  return { ...question, q: edit.prompt };
}

async function post(handler, path, body, status = 200) {
  const request = new Request(`${origin}/api/lernen/${path}`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const response = await handler(request);
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control'), /private, no-store/);
  assert.equal(response.headers.get('vary'), 'Cookie');
  return response.json();
}

async function repeat(handler, ids, status = 200) {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = wire(value); },
  };
  await handler({ method: 'GET', query: { ids: ids.join(',') } }, response);
  assert.equal(response.code, status);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.equal(response.headers.Vary, 'Cookie');
  return response.body;
}

test('Chat changes only the matched practice prompt and keeps the original lesson, options, solution and links', async () => {
  const question = 'Wie funktioniert das Schnüffeln beim Hund?';
  const original = wire(answerJagdlateinQuestion(question));
  assert.equal(original.kind, 'lesson');
  assert.equal(original.practice.id, dogId);
  const edit = edits.get(dogId);
  assert.equal(original.practice.prompt, edit.original);
  assert.notEqual(edit.original, edit.prompt);
  const delivered = await post(chat.POST, 'jagdlatein-chat', { question });
  assert.deepEqual(delivered, { ...original, practice: { ...original.practice, prompt: edit.prompt } });
  assert.deepEqual(wire(answerJagdlateinQuestion(question)), original);
});

test('Chat preserves unedited practice, lessons without practice and all three original regional answers', async () => {
  for (const [question, examProfile, article] of [
    ['Wozu hat die Stockente Schnabellamellen?'],
    ['Was ist Gegenstrom bei der Stockente?'],
    ['Welches Jagdsystem gilt in Zürich?', { country: 'CH', region: 'ZH' }, 'ch-zh-revierpacht'],
    ['Welche Mindestgrösse hat ein Eigenjagdrevier in Bayern?', { country: 'DE', region: 'BY' }, 'de-by-eigenjagd-groesse'],
    ['Ab welchem Alter kommt die Jahresjagdkarte in Salzburg in Betracht?', { country: 'AT', region: 'S' }, 'at-s-jahresjagdkarte'],
  ]) {
    const original = wire(answerJagdlateinQuestion(question, examProfile));
    if (article) {
      assert.equal(original.kind, 'region');
      assert.ok(original.law.citation);
      assert.equal(new URL(original.links[0].href, origin).searchParams.get('artikel'), article);
      assert.ok(original.links.some(link => link.href.startsWith('https://')));
    } else {
      assert.equal(original.kind, 'lesson');
      if (question.includes('Schnabellamellen')) {
        assert.equal(original.practice.id, duckId);
        assert.ok(!edits.has(duckId));
      } else assert.ok(!original.practice);
    }
    assert.deepEqual(await post(chat.POST, 'jagdlatein-chat', { question, examProfile }), original);
  }
});

test('Daily review preserves order, teaching, sources and answer keys in a mixed round, with law still excluded', async () => {
  const ids = [dogId, duckId, `${mapCourse}-q1`];
  const original = wire(getDailyReviewQuestions(ids));
  assert.deepEqual(original.map(item => edits.has(item.id)), [true, false, true]);
  assert.ok(original.every(item => item.reading && item.sources.length > 0 && item.answers.length === 4));
  // Independently count the actual deck of each lesson. The API only adds
  // this count; the entire previous wire shape and edits are still checked.
  const deck = load('lib/learning-flashcards.js').getFlashcards();
  const counts = original.map(item => deck.filter(card => card.courseHref === item.href).length);
  assert.deepEqual(counts, [1, 1, 8]);
  assert.deepEqual(await repeat(review, ids), { questions: original.map((item, i) => ({ ...expectedQuestion(item), cardCount: counts[i] })) });
  assert.deepEqual(wire(getDailyReviewQuestions(ids)), original);
  for (const course of lawCourses) {
    const rejected = await repeat(review, [dogId, getLearningModule(course).questions[0].id], 400);
    assert.deepEqual(Object.keys(rejected), ['message']);
  }
});

test('A fresh offline download changes only edited prompts and still validates with unchanged CH, AT and DE law courses', async t => {
  t.mock.property(process, 'env', { JL_SESSION_SECRET: 'isolated-offline-pack-test' });
  const body = { courseIds: [mapCourse, dogCourse, 'wissen-federwild-beobachtung', ...lawCourses], sounds: false };
  const courses = wire(body.courseIds.map(getLearningModule));
  const result = await post(offline.POST, 'offline', body);
  const { pack } = result;
  assert.ok(validateOfflinePack(pack, pack.createdAt));
  assert.ok(pack.courses[0].questions.some(item => item.q === edits.get(`${mapCourse}-q1`).prompt));
  assert.deepEqual(pack.courses.slice(3), courses.slice(3));
  const original = wire(createOfflinePack(body, access, pack.createdAt));
  assert.deepEqual(original.courses, courses);
  const expectedCourses = courses.map(course => ({ ...course, questions: course.questions.map(expectedQuestion) }));
  // Each call creates a new UUID. All other properties must compare exactly.
  assert.deepEqual(result, { pack: { ...original, id: pack.id, courses: expectedCourses } });
});

test('A changed original or a regional practice with a colliding ID cannot borrow a lesson edit', async () => {
  const edit = edits.get(dogId);
  for (const [kind, prompt] of [['lesson', `${edit.original} (neuer Stand)`], ['region', edit.original]]) {
    const original = { kind, practice: { id: dogId, prompt } };
    const route = createLoader({
      '../../../../lib/account-access': account,
      '../../../../lib/jagdlatein-chat': { answerJagdlateinQuestion: () => structuredClone(original) },
    })(chatRoute);
    assert.deepEqual(await post(route.POST, 'jagdlatein-chat', { question: 'Testfrage' }), original);
  }
});

test('The three response paths keep their access checks before looking up or disclosing questions', async () => {
  let lookups = 0;
  const unexpectedLookup = () => { lookups++; throw new Error('Lookup without access'); };
  const blocked = {
    requirePaidAccount: async () => { throw Object.assign(new Error('Kein Zugang'), { status: 403 }); },
    getSignedAccountAccess: async () => ({ paid: false, admin: false }),
  };
  const denied = createLoader({
    '../../../../lib/account-access': blocked,
    '../../../lib/account-access': blocked,
    '../../../../lib/jagdlatein-chat': { answerJagdlateinQuestion: unexpectedLookup },
    '../../../../lib/offline-learning-server': { createOfflinePack: unexpectedLookup },
    '../../../lib/daily-review-pool': { getDailyReviewQuestions: unexpectedLookup },
  });
  for (const body of [
    await post(denied(chatRoute).POST, 'jagdlatein-chat', { question: 'Wie funktioniert das Schnüffeln beim Hund?' }, 403),
    await post(denied(offlineRoute).POST, 'offline', { courseIds: [dogCourse], sounds: false }, 403),
    await repeat(denied(reviewRoute).default, [dogId], 403),
  ]) assert.deepEqual(Object.keys(body), ['message']);
  assert.equal(lookups, 0);
});

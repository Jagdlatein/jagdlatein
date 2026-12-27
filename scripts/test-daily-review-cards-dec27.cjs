const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');

// Exercise the real curriculum, deck, API and static props, with no account or network.
const sessions = new WeakMap();
const load = createLoader({
  '../../../lib/account-access': {
    async getSignedAccountAccess(req) {
      const access = sessions.get(req);
      if (access instanceof Error) throw access;
      return access;
    },
  },
  '../../components/DailyReview': { __esModule: true, default: () => null },
  '../../lib/account-access': { getPaidPageProps: async () => ({ props: {} }) },
});
const { learningModules } = load('lib/learning-curriculum.js');
const { quizQuestionTopic, quizQuestionCountries } = load('lib/quiz-learning-scope.js');
const { getFlashcards, getFlashcardExport } = load('lib/learning-flashcards.js');
const { readFlashcardSelection } = load('lib/flashcard-selection.js');
const { getDailyReviewPool, getDailyReviewQuestions } = load('lib/daily-review-pool.js');
const { packDailyReviewCatalog } = load('lib/daily-review-catalog.js');
const { displayQuestion } = load('lib/quiz-wording-server.js');
const { getStaticProps } = load('pages/lernen/fuenf-minuten.js');
const { getServerSideProps } = load('pages/lernen/lernkarten.js');
const { unpackFlashcards } = load('lib/flashcard-payload.js');
const { reviewCardHref } = load('lib/daily-review-reading.js');
const pool = structuredClone(getDailyReviewPool());
const deck = getFlashcards();
const handler = load('pages/api/lernen/wiederholung.js').default;

async function request(query, access = { paid: true }, method = 'GET') {
  const req = { method, query };
  sessions.set(req, access);
  const headers = {};
  const res = {
    setHeader(key, value) { headers[key.toLowerCase()] = value; },
    status(code) { this.code = code; return this; },
    json(data) { this.body = JSON.parse(JSON.stringify(data)); },
  };
  await handler(req, res);
  assert.equal(headers['cache-control'], 'private, no-store');
  assert.equal(headers.vary, 'Cookie');
  if (res.code !== 200) assert.deepEqual(Object.keys(res.body), ['message']);
  return { code: res.code, body: res.body, headers };
}

// Derive the pairs from the authored IDs, independently of the server's lookup.
const shared = new Map();
const mixedExclusions = [];
for (const course of learningModules) {
  for (const question of course.questions) {
    const countries = [...quizQuestionCountries(question)].sort();
    if (course.category === 'Jagdrecht' || quizQuestionTopic(question) === 'Recht' || countries.join() !== 'AT,CH,DE') {
      if (deck.some(card => card.moduleId === course.id && card.lessonId === question.lessonId)) mixedExclusions.push(question.id);
      continue;
    }
    assert.ok(!shared.has(question.id), question.id);
    shared.set(question.id, { course, question });
  }
}

test('Only shared questions become cards, even in lessons that also contain regional law', async () => {
  assert.deepEqual(pool.map(item => item.id), [...shared.keys()]);
  for (const card of deck.filter(card => card.kind !== 'photo')) {
    const origin = shared.get(card.id.replace(/^flash-/, ''));
    assert.ok(origin, card.id);
    assert.equal(card.moduleId, origin.course.id);
    assert.equal(card.lessonId, origin.question.lessonId);
    assert.equal(card.question, origin.question.q);
  }
  assert.ok(mixedExclusions.includes('wissen-waffensicherheit-4'));
  assert.ok(mixedExclusions.length >= 15);
  for (const id of mixedExclusions) {
    assert.equal(deck.some(card => card.id === 'flash-' + id), false, id);
    assert.equal((await request({ ids: pool[0].id + ',' + id })).code, 400, id);
  }
});

test('A single ineligible card suppresses the whole link in either order, without disabling other lessons', () => {
  const course = learningModules.find(item => item.id === 'wissen-waffensicherheit');
  const local = course.questions.find(item => item.id === 'wissen-waffensicherheit-4');
  const valid = deck.find(card => card.moduleId === course.id && card.lessonId === local.lessonId);
  const other = deck.find(card => card.kind !== 'photo' && card.courseHref !== valid.courseHref);
  const neighbors = pool.filter(item => item.href === valid.courseHref);
  const control = pool.find(item => 'flash-' + item.id === other.id);
  assert.ok(neighbors.length > 1);
  const disallowed = { ...valid, id: 'flash-' + local.id, question: local.q };
  for (const cards of [
    [valid, disallowed], [disallowed, valid], [valid, valid],
    [valid, { ...valid, id: other.id, question: other.question }],
    [{ ...valid, question: local.q }], [{ ...valid, learningHref: other.courseHref }],
  ]) {
    const isolated = createLoader({
      './daily-review-pool': { getDailyReviewPool: () => pool },
      './learning-flashcards': { getFlashcards: () => [other, ...cards] },
    });
    const { withReviewCardCount } = isolated('lib/daily-review-cards-server.js');
    for (const item of neighbors) assert.deepEqual(withReviewCardCount({ ...item }), item);
    assert.deepEqual(withReviewCardCount({ ...control }), { ...control, cardCount: 1 });
  }
});

test('Every shared question gets only its exact selectable lesson count, preserving the requested order and display wording', async () => {
  const counts = new Map();
  const opened = new Set();
  for (const course of learningModules) {
    for (const lesson of course.lessons) {
      const cards = deck.filter(card => card.moduleId === course.id && card.lessonId === lesson.id);
      const selection = readFlashcardSelection({ kurs: course.id, lektion: lesson.id });
      const digital = getFlashcardExport(selection, { withChoices: true });
      const href = '/kurse/' + course.id + '#lesson-' + encodeURIComponent(lesson.id);
      if (selection.invalid || digital.selection.invalid) {
        assert.deepEqual(digital.cards, []);
        continue;
      }
      assert.equal(digital.selection.returnHref, href);
      assert.deepEqual(digital.cards.map(card => card.id), cards.map(card => card.id));
      if (cards.length) counts.set(href, cards.length);
    }
  }
  assert.ok(pool.some(item => counts.has(item.href)));
  assert.ok(pool.some(item => !counts.has(item.href)));
  assert.ok(pool.some(item => displayQuestion(item).q !== item.q));
  for (let i = 0; i < pool.length; i += 8) {
    const batch = pool.slice(i, i + 8).reverse();
    const ids = batch.map(item => item.id);
    const expected = batch.map(item => {
      const { course, question } = shared.get(item.id);
      assert.ok(course.lessons.some(lesson => lesson.id === question.lessonId));
      assert.equal(item.href, '/kurse/' + course.id + '#lesson-' + encodeURIComponent(question.lessonId));
      assert.equal(Object.hasOwn(item, 'cardCount'), false);
      const visible = displayQuestion(item);
      return counts.has(item.href) ? { ...visible, cardCount: counts.get(item.href) } : visible;
    });
    const { code, body } = await request({ ids: ids.join(',') });
    assert.equal(code, 200);
    assert.deepEqual(body, { questions: expected }, ids.join(','));
    for (const item of body.questions) {
      const href = reviewCardHref(item);
      if (!counts.has(item.href)) { assert.equal(href, null); continue; }
      const { course, question } = shared.get(item.id);
      assert.equal(href, '/lernen/lernkarten?kurs=' + course.id + '&lektion=' + question.lessonId);
      if (opened.has(href)) continue;
      opened.add(href);
      const query = Object.fromEntries(new URL(href, 'https://example.invalid').searchParams);
      const { props } = await getServerSideProps({ query, resolvedUrl: href });
      const lesson = unpackFlashcards(props.deck);
      assert.equal(props.totalCount, item.cardCount);
      assert.equal(lesson.selection.returnHref, item.href);
      assert.deepEqual(lesson.cards, getFlashcardExport(readFlashcardSelection(query), { withChoices: true }).cards);
      assert.ok(lesson.cards.every(card => card.choices.length === 4 && card.choices.includes(card.answer)));
    }
    assert.deepEqual(getDailyReviewQuestions(ids), batch);
  }
  assert.equal(opened.size, new Set(pool.filter(q => counts.has(q.href)).map(q => q.href)).size);
  assert.deepEqual(getDailyReviewPool(), pool);
  const catalog = packDailyReviewCatalog(pool.map(({ id, category }) => ({ id, category })));
  assert.deepEqual(await getStaticProps(), { props: { catalog } });
});

test('Count metadata remains behind the same session, method, request and cache boundaries', async () => {
  const ids = pool[0].id;
  for (const [account, code] of [[null, 401], [{ paid: false, admin: false }, 403], [new Error('isolated'), 503]]) {
    assert.equal((await request({ ids }, account)).code, code);
  }
  const admin = await request({ ids }, { admin: true, paid: false });
  assert.equal(admin.code, 200);
  assert.deepEqual(admin.body, (await request({ ids })).body);
  const post = await request({ ids }, null, 'POST');
  assert.equal(post.code, 405);
  assert.equal(post.headers.allow, 'GET');
  for (const query of [{}, { ids: [ids] }, { ids, cardCount: '1' }, { ids: ids + ',' + ids },
    { ids: pool.slice(0, 9).map(item => item.id).join(',') }]) {
    assert.equal((await request(query)).code, 400);
  }
});

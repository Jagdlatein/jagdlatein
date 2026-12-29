// Exercise the real catalogue and the private/public round boundary in memory.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader({ './quiz-api': { quizDatabase() { throw Error('No database'); } } });
const { QUESTIONS, PACK_INFO } = load('data/questions-full.js');
const { learningModules } = load('lib/learning-curriculum.js');
const { getDailyReviewPool } = load('lib/daily-review-pool.js');
const { quizLearningPool } = load('lib/quiz-learning-scope.js');
const { quizReviewReading } = load('lib/quiz-review.js');
const { lessonHash } = load('lib/learning-lesson-navigation.js');
const pool = getDailyReviewPool();
const byId = new Map(pool.map(item => [item.id, item]));
const when = '2026-12-29T10:00:00Z';
const topic = 'Wildkunde';
const original = QUESTIONS.find(entry => entry.id === 'wissen-rehwild-jahreslauf-reh-q3');

function setup(available = pool) {
  let batch;
  const server = createLoader({
    './quiz-api': { quizDatabase() { throw Error('Unexpected connection'); } },
    './learning-curriculum': { learningModules },
    './daily-review-pool': { getDailyReviewPool: () => available },
    '../data/questions-full': { PACK_INFO, filterQuestions: () => batch },
  })('lib/ranked-quiz-server.js');
  return { ...server, start(rows, country = 'CH', group = topic) {
    batch = rows;
    return server.roundQuestions(country, group);
  } };
}

function finish(questions, kinds = [], country = 'CH', group = topic) {
  const answers = questions.map((q, index) => {
    const kind = kinds[index] || 'wrong';
    return { questionId: q.id, correct: kind === 'correct', timedOut: kind === 'timeout',
      correctAnswerIds: q.correct, explain: q.explain, source: q.source,
      selectedAnswerId: kind === 'timeout' ? null : kind === 'correct' ? q.correct[0] :
        q.answers.find(a => !q.correct.includes(a.id)).id };
  });
  return { country, topic: group, questions, answers, index: questions.length - 1, phase: 'complete',
    correctAnswers: answers.filter(a => a.correct).length, timedOutAnswers: answers.filter(a => a.timedOut).length,
    serverNow: when, finishedAt: when, points: 0, feedback: answers.at(-1) };
}

async function read(server, state) {
  const response = server.roundResponse(state);
  assert.match(response.headers.get('cache-control'), /private, no-store/);
  const json = await response.text();
  assert.doesNotMatch(json, /readingVersion|privateExample/);
  return JSON.parse(json).round;
}

test('Only acknowledged misses and timeouts receive the reading, never a future or correctly answered question', async () => {
  const server = setup();
  const candidates = QUESTIONS.filter(q => q.id !== original.id && byId.has(q.id) && q.learningHref !== original.learningHref);
  const questions = server.start([original, ...candidates.slice(0, 2)]);
  for (const q of questions) {
    assert.match(q.readingVersion, /^[\w-]{43}$/);
    assert.deepEqual(Object.keys(q).filter(name => name.startsWith('reading')), ['readingVersion']);
    assert.ok(!JSON.stringify(q).includes(byId.get(q.id).reading.paragraph));
  }
  const state = finish(questions, ['wrong', 'correct', 'timeout']);
  const before = structuredClone(state);
  for (const phase of ['asking', 'feedback']) {
    const round = await read(server, { ...state, phase });
    assert.equal(round.review, undefined);
    assert.doesNotMatch(JSON.stringify(round), /"reading"|readingSources|readingScope/);
  }
  const result = await read(server, state);
  assert.deepEqual(result.review.map(r => r.question.id), [questions[0].id, questions[2].id]);
  for (const { question, feedback } of result.review) {
    const entry = byId.get(question.id);
    assert.deepEqual(feedback.reading, entry.reading);
    assert.equal(feedback.readingScope, entry.sourceScope);
    assert.deepEqual(feedback.readingSources, entry.sources);
    assert.equal(feedback.learningHref, entry.href);
    assert.ok(quizReviewReading(question, feedback));
  }
  assert.equal((await read(server, { ...state, answers: [...state.answers].reverse() })).review, undefined);
  assert.equal((await read(server, { ...state, finishedAt: null })).review, undefined);
  assert.deepEqual(state, before);
});

test('New private rounds bind the original edition even across different server instances and JSONB field order', async () => {
  const state = finish(setup().start([original]));
  const expected = byId.get(original.id);
  const reordered = JSON.parse(JSON.stringify(state, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse()) : value));
  const cloned = structuredClone(pool);
  const entry = cloned.find(row => row.id === original.id);
  const server = setup(cloned);
  entry.reading.privateExample = 'privateExample';
  entry.sources[0].privateExample = 'privateExample';
  const exact = (await read(server, reordered)).review[0].feedback;
  assert.deepEqual(exact.reading, expected.reading);
  assert.deepEqual(exact.readingSources, expected.sources);
  for (const change of [
    row => row.reading.title += ' neu', row => row.reading.paragraphs.push('Zusatz'),
    row => row.reading.exercise = 'Überarbeitung', row => row.reading.takeaway = 'Merksatz',
    row => row.sources[0].url += '#revision', row => row.sources[0].label += ' neu',
    row => row.sourceScope = 'lesson', row => row.href += '-fremd', row => row.answers[0].text += ' anders',
    row => row.correct = ['x'], row => row.q += ' neu', row => row.explain += ' neu',
  ]) {
    Object.assign(entry, structuredClone(expected));
    change(entry);
    const feedback = (await read(server, state)).review[0].feedback;
    assert.equal(feedback.reading, undefined, String(change));
    assert.equal(feedback.readingSources, undefined);
    assert.equal(feedback.learningHref, expected.href);
    assert.equal(feedback.explain, expected.explain);
  }
});

test('Missing or changed private identity, region and legacy destinations never acquire a current reading', async () => {
  const server = setup();
  const saved = finish(server.start([original]));
  for (const edit of [
    s => delete s.questions[0].readingVersion, s => s.questions[0].readingVersion = 'foreign',
    s => s.country = 'AT', s => s.topic = 'Recht', s => s.questions[0].category = 'Jagdrecht',
    s => s.questions[0].learningHref = original.learningHref, s => s.questions[0].q += ' anders',
    s => s.questions[0].answers[0].text += ' anders', s => s.questions[0].sourceScope = 'CH',
  ]) {
    const state = structuredClone(saved);
    edit(state);
    const { feedback } = (await read(server, state)).review[0];
    assert.equal(feedback.reading, undefined, String(edit));
    assert.equal(feedback.readingScope, undefined);
    assert.equal(feedback.learningHref, state.questions[0].learningHref);
  }
  for (const country of ['CH', 'AT', 'DE']) {
    const wrongGroup = server.start([original], country, 'Recht');
    assert.equal(wrongGroup[0].readingVersion, undefined);
    const group = server.start([original], country);
    assert.ok((await read(server, finish(group, [], country))).review[0].feedback.reading);
  }
});

test('The complete shared pool keeps exact texts, source scope and links, skipping mixed lessons and law', async t => {
  const expected = new Set();
  for (const course of learningModules) for (const lesson of course.lessons) {
    const rows = course.questions.filter(q => q.lessonId === lesson.id);
    if (rows.every(q => byId.get(q.id)?.href === '/kurse/' + course.id + lessonHash(lesson.id))) {
      rows.forEach(q => expected.add(q.id));
    }
  }
  const shared = new Set(quizLearningPool(QUESTIONS).map(q => q.id));
  const server = setup(), links = new Set();
  let checked = 0;
  for (let index = 0; index < QUESTIONS.length; index += 10) {
    const batch = server.start(QUESTIONS.slice(index, index + 10), 'DE', 'Alle');
    const { review } = await read(server, finish(batch, [], 'DE', 'Alle'));
    for (const { question, feedback } of review) {
      const reading = quizReviewReading(question, feedback);
      assert.equal(!!reading, expected.has(question.id), question.id);
      if (!reading) continue;
      const original = byId.get(question.id);
      assert.deepEqual(feedback.reading, original.reading);
      assert.deepEqual(reading.sources, original.sources);
      assert.equal(reading.scope, original.sourceScope);
      assert.equal(feedback.learningHref, original.href);
      if (shared.has(question.id)) { links.add(feedback.learningHref); checked++; }
    }
  }
  assert.ok(checked > 2500 && links.size > 800 && expected.size < pool.length);
  t.diagnostic(checked + ' reachable shared questions in ' + links.size + ' distinct lessons');
});

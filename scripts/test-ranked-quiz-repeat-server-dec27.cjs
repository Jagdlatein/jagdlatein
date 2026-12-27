const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader({ './quiz-api': { quizDatabase() { throw Error('Unexpected database access'); } } });
const { publicRound, roundResponse } = load('lib/ranked-quiz-server.js');
const { canReviewQuiz } = load('lib/quiz-review.js');
const { newQuizReview } = load('components/RankedQuizReview.js');
const { QUESTIONS } = load('data/questions-full.js');
const at = '2026-12-27T11:50:00Z';

function sample(id) {
  return { id, q: 'Snapshot ' + id, category: 'Wildkunde', subcategory: 'Rehwild',
    answers: ['a', 'b', 'c', 'd'].map(key => ({ id: key, text: id + '-' + key, privateField: 'OMIT' })),
    correct: ['b'], explain: id + '-explain', source: 'https://example.invalid/' + id,
    sourceTitle: id + '-source', sourceCheckedAt: '2026-10-04', sourceScope: id + '-scope',
    learningHref: '/kurse/wissen-test#lesson-abschnitt', internal: 'OMIT' };
}
function completed(rows) {
  const questions = rows.map(([question]) => question);
  const answers = rows.map(([question, kind]) => ({
    questionId: question.id, requestId: 'OMIT', correct: kind === 'right',
    timedOut: kind === 'late' || kind === 'empty', answeredAt: at,
    selectedAnswerId: kind === 'empty' ? null : kind === 'wrong'
      ? question.answers.find(answer => answer.id !== question.correct[0]).id : question.correct[0],
    correctAnswerIds: [...question.correct], explain: question.explain, source: question.source,
    earnedPoints: kind === 'right' ? 290 : 0,
  }));
  const correctAnswers = answers.filter(a => a.correct).length;
  return { roundId: '70000000-0000-4000-8000-000000000003', phase: 'complete', index: questions.length - 1,
    finishedAt: at, serverNow: at, topic: 'Wildkunde', country: 'DE', username: 'OMIT', leagueCountry: 'OMIT',
    questions, answers, feedback: answers.at(-1), points: 290 * correctAnswers,
    correctAnswers, timedOutAnswers: answers.filter(a => a.timedOut).length };
}

test('Before final acknowledgement, only current feedback may leave the server', () => {
  const state = completed([[sample('previous'), 'wrong'], [sample('current'), 'empty'], [sample('future'), 'wrong']]);
  const asking = publicRound({ ...state, phase: 'asking', index: 1 });
  assert.doesNotMatch(JSON.stringify(asking), /previous|future|explain|correctAnswerIds|OMIT|review/);
  for (const [index, feedback] of state.answers.entries()) {
    const result = publicRound({ ...state, phase: 'feedback', index, feedback });
    assert.ok(!Object.hasOwn(result, 'review'));
    assert.equal(result.feedback.questionId, result.question.id);
    for (const other of state.questions.filter(q => q.id !== result.question.id)) {
      assert.ok(!JSON.stringify(result).includes(other.q));
    }
  }
});

test('Private no-store response includes only misses, even when a correct choice arrived too late', async () => {
  const state = completed([[sample('first'), 'wrong'], [sample('mastered'), 'right'],
    [sample('third'), 'late'], [sample('fourth'), 'empty']]);
  const before = structuredClone(state);
  const response = roundResponse(state);
  assert.match(response.headers.get('cache-control'), /private, no-store/);
  const { round } = await response.json();
  assert.equal(canReviewQuiz(round), true);
  assert.equal(round.question, null);
  assert.equal(round.feedback, null);
  assert.equal(round.points, 290);
  assert.deepEqual(round.review.map(item => item.question.id), ['first', 'third', 'fourth']);
  assert.deepEqual(round.review.map(item => item.feedback.timedOut), [false, true, true]);
  assert.doesNotMatch(JSON.stringify(round), /OMIT|mastered|requestId|selectedAnswerId|answeredAt|earnedPoints/);
  for (const { question, feedback } of round.review) {
    assert.deepEqual(Object.keys(question).sort(), ['answers', 'category', 'id', 'q', 'subcategory']);
    assert.deepEqual(feedback.correctAnswerIds, ['b']);
    assert.equal(feedback.explain, question.id + '-explain');
    assert.equal(feedback.sourceScope, question.id + '-scope');
    assert.equal(feedback.sourceCheckedAt, '2026-10-04');
    assert.equal(feedback.sourceTitle, question.id + '-source');
    assert.equal(feedback.learningHref, '/kurse/wissen-test#lesson-abschnitt');
  }
  assert.deepEqual(state, before);
});

test('Inconsistent and old histories never cause a partial, broader or invented repeat', () => {
  const original = completed([[sample('1'), 'wrong'], [sample('2'), 'late']]);
  const expected = publicRound(original);
  delete expected.review;
  for (const edit of [
    s => delete s.answers, s => s.answers.pop(), s => s.answers.reverse(), s => s.answers.push(s.answers[0]),
    s => s.questions[0].answers.pop(), s => s.questions[0].answers[0].text = '1-b',
    s => s.answers[0].questionId = '2', s => s.answers[0].correctAnswerIds = ['a'],
    s => s.answers[0].selectedAnswerId = 'b', s => s.answers[1].selectedAnswerId = 'unknown',
    s => s.answers[0].explain = 'Different version', s => s.answers[0].source = null,
    s => s.questions[1].correct = ['b', 'c'], s => s.answers[1].timedOut = false,
    s => { s.questions[1].id = '1'; s.answers[1].questionId = '1'; },
  ]) {
    const state = structuredClone(original);
    edit(state);
    assert.deepEqual(publicRound(state), expected, edit.toString());
  }
  for (const change of [{ index: 0 }, { timedOutAnswers: 2 }, { correctAnswers: 1 }, { finishedAt: null }]) {
    assert.equal(publicRound({ ...original, ...change }).review, undefined);
  }
  assert.equal(publicRound(completed([[sample('perfect'), 'right']])).review, undefined);
});

test('Every current answer set remains playable by ID after shuffling without mutating the result', () => {
  for (const entry of QUESTIONS) {
    const question = { ...entry, source: entry.source ?? null, explain: entry.explain || '' };
    for (const kind of ['wrong', 'late']) {
      const round = publicRound(completed([[question, kind]]));
      assert.ok(canReviewQuiz(round), entry.id);
      const saved = structuredClone(round.review);
      const { items } = newQuizReview(round.review);
      const shuffled = items[0].question.answers;
      assert.notDeepEqual(shuffled, saved[0].question.answers);
      const ordered = values => [...values].sort((a, b) => a.id.localeCompare(b.id));
      assert.deepEqual(ordered(shuffled), ordered(saved[0].question.answers));
      assert.deepEqual(items[0].feedback.correctAnswerIds, entry.correct);
      assert.deepEqual(round.review, saved);
    }
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { QUESTIONS } = load('data/questions-full.js');
const { learningCategories } = load('lib/learning-categories.js');
const { quizQuestionCategory, quizQuestionTopic, quizCategoryLabel } = load('lib/quiz-learning-scope.js');
const { publicRound, roundQuestions } = load('lib/ranked-quiz-server.js');

test('Every quiz question maps to its setup category, including legacy topics and jurisdiction overrides', () => {
  const seen = new Set();
  for (const question of QUESTIONS) {
    const category = quizQuestionCategory(question);
    assert.ok(learningCategories.includes(category), question.id);
    const topic = quizQuestionTopic(question);
    assert.equal(category, topic === 'Recht' ? 'Jagdrecht' : topic);
    seen.add(category);
  }
  assert.deepEqual(seen, new Set(learningCategories));
  assert.equal(quizQuestionCategory({ id: 'DE-hygiene-trichinen', topic: 'Wildbrethygiene' }), 'Jagdrecht');
  assert.equal(quizQuestionCategory({ id: 'test', topic: 'Rehwild' }), 'Wildkunde');
  assert.equal(quizQuestionCategory({ id: 'test', topic: 'Allgemein' }, 'Natur & Revier'), 'Natur & Revier');
  for (const invalid of ['__proto__', 'Alle', '', ['Wildkunde'], null, 'Geheime Antwort']) {
    assert.equal(quizCategoryLabel(invalid), null);
  }
});

test('Every playable category and a mixed round put just the current menu title in the blind projection', () => {
  const questions = new Map(QUESTIONS.map(question => [question.id, question]));
  for (const topic of ['Alle', 'Recht', ...learningCategories]) {
    const round = roundQuestions('CH', topic);
    for (const [index, item] of round.entries()) {
      const current = questions.get(item.id);
      assert.equal(item.category, quizQuestionCategory(current));
      const state = { questions: round, index, topic, country: 'CH', phase: 'asking' };
      const asking = publicRound(state);
      assert.deepEqual(Object.keys(asking.question).sort(), ['answers', 'category', 'id', 'q']);
      assert.equal(asking.question.category, item.category);
      assert.equal(asking.question.q, current.q);
      assert.equal(asking.feedback, null);
      assert.equal(asking.questions, undefined);
      assert.ok(asking.question.answers.every(a => Object.keys(a).sort().join() === 'id,text'));
      const answered = publicRound({ ...state, phase: 'feedback', feedback: { questionId: item.id } });
      assert.equal(answered.question.category, asking.question.category);
      assert.equal(publicRound({ ...state, phase: 'complete' }).question, null);
    }
  }
});

test('Old rounds never acquire a category by question ID and arbitrary snapshot text stays private', () => {
  const previous = { id: QUESTIONS[0].id, q: 'Alte Frage?', answers: [], correct: ['private'], learningCategory: 'Wildkunde' };
  for (const category of [undefined, 'Antwort geheim', ['Jagdrecht'], 'Alle']) {
    const response = publicRound({ phase: 'asking', index: 0, topic: 'Alle', questions: [{ ...previous, category }] });
    assert.deepEqual(response.question, { id: previous.id, q: previous.q, answers: [] });
  }
});

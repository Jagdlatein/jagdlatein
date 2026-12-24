const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { QUESTIONS } = load('data/questions-full.js');
const edits = new Map(require('../data/quiz-plain-wording.json').map(row => [row.id, row]));
const { learningCategories } = load('lib/learning-categories.js');
const { quizQuestionCategory, quizQuestionTopic, quizCategoryLabel } = load('lib/quiz-learning-scope.js');
const { quizSubcategory, validQuizSubcategory } = load('lib/quiz-subcategory.js');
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

test('Every playable category and a mixed round expose only the current question and its reviewed labels', () => {
  const questions = new Map(QUESTIONS.map(question => [question.id, question]));
  for (const topic of ['Alle', 'Recht', ...learningCategories]) {
    const round = roundQuestions('CH', topic);
    for (const [index, item] of round.entries()) {
      const current = questions.get(item.id);
      assert.equal(item.category, quizQuestionCategory(current));
      const state = { questions: round, index, topic, country: 'CH', phase: 'asking' };
      const asking = publicRound(state);
      assert.deepEqual(Object.keys(asking.question).sort(), ['answers', 'category', 'id', 'q', 'subcategory']);
      assert.equal(asking.question.category, item.category);
      assert.equal(item.subcategory, quizSubcategory(current, item.category));
      assert.equal(asking.question.subcategory, item.subcategory);
      const edit = edits.get(current.id);
      if (edit) assert.equal(edit.original, current.q);
      assert.equal(asking.question.q, edit ? edit.prompt : current.q);
      assert.equal(asking.question.q, item.q);
      assert.deepEqual(item.correct, current.correct);
      assert.equal(asking.feedback, null);
      assert.equal(asking.questions, undefined);
      assert.ok(asking.question.answers.every(a => Object.keys(a).sort().join() === 'id,text'));
      const answered = publicRound({ ...state, phase: 'feedback', feedback: { questionId: item.id } });
      assert.equal(answered.question.category, asking.question.category);
      assert.equal(answered.question.subcategory, asking.question.subcategory);
      assert.equal(publicRound({ ...state, phase: 'complete' }).question, null);
    }
  }
});

test('Every direct group draws only from its courses and jurisdiction, including shorter rounds and duplicate titles', () => {
  const { learningTopicTree } = load('lib/learning-topic-tree.js');
  const { learningModules } = load('lib/learning-curriculum.js');
  const { getLearningCategory } = load('lib/learning-categories.js');
  const { variedQuizPool } = load('lib/quiz-question-variety.js');
  const { quizLearningOptions, quizLearningPool, quizQuestionCountries, quizLearningUrl } = load('lib/quiz-learning-scope.js');
  const { commonOptions, countryOptions } = quizLearningOptions(QUESTIONS);
  const allValues = new Set(['Alle', ...load('data/questions-full.js').PACK_INFO.topics]);
  const catalog = new Map(learningModules.map(course => [course.id, course]));
  for (const { categorySlug, groups } of learningTopicTree) {
    const { title } = getLearningCategory(categorySlug);
    const law = categorySlug === 'jagdrecht';
    const category = commonOptions.topics.find(topic => topic.name === title);
    for (const [index, group] of groups.entries()) {
      const courseIds = new Set(group.moduleIds.flatMap(id => catalog.get(id)?.questions.map(question => question.id) || []));
      const value = (law ? countryOptions[0] : category).groups[index].value;
      assert.ok(!allValues.has(value) && value.length <= 120, value);
      allValues.add(value);
      for (const country of countryOptions) {
        const option = (law ? country : category).groups[index];
        const expected = variedQuizPool(QUESTIONS.filter(q => courseIds.has(q.id) && quizQuestionCategory(q) === title
          && (!law || quizQuestionCountries(q).includes(country.code))));
        const ids = new Set(expected.map(q => q.id));
        assert.deepEqual(option, { id: group.id, title: group.title, value, count: ids.size });
        const topic = option.value;
        const data = quizLearningPool(QUESTIONS, { topic, country: country.code });
        assert.deepEqual(data.map(q => q.id), [...ids], topic);
        const url = new URL(quizLearningUrl('/quiz-app/run', country.code, topic), 'https://example.invalid');
        assert.equal(url.searchParams.get('country'), law ? country.code : null);
        assert.equal(url.searchParams.get('topic'), topic);
        if (!ids.size) {
          assert.throws(() => roundQuestions(country.code, topic), /keine Fragen/);
          continue;
        }
        const questions = roundQuestions(country.code, topic);
        assert.equal(questions.length, Math.min(10, ids.size));
        assert.equal(new Set(questions.map(q => q.id)).size, questions.length);
        assert.ok(questions.every(q => ids.has(q.id) && q.category === title), topic);
        const current = publicRound({ questions, index: 0, phase: 'asking', country: country.code, topic });
        assert.equal(current.topic, topic);
        assert.equal(current.questions, undefined);
        assert.deepEqual(Object.keys(current.question).sort(), ['answers', 'category', 'id', 'q', 'subcategory']);
      }
    }
  }
  for (const invalid of ['Wildkunde › Rechtsquellen & Fallprüfung', 'Jagdrecht › Federwild', 'Jagdrecht ›', 'Schalenwild']) {
    assert.deepEqual(quizLearningPool(QUESTIONS, { topic: invalid }), []);
    assert.throws(() => roundQuestions('DE', invalid), /Ungültiges/);
  }
});

test('Old rounds never acquire a category by question ID and arbitrary snapshot text stays private', () => {
  const previous = { id: QUESTIONS[0].id, q: 'Alte Frage?', answers: [], correct: ['private'], learningCategory: 'Wildkunde' };
  for (const category of [undefined, 'Antwort geheim', ['Jagdrecht'], 'Alle']) {
    const response = publicRound({ phase: 'asking', index: 0, topic: 'Alle', questions: [{ ...previous, category }] });
    assert.deepEqual(response.question, { id: previous.id, q: previous.q, answers: [] });
  }
});

test('All quiz, course, offline and daily review variants use the same non-answer label', () => {
  const byId = new Map();
  for (const q of QUESTIONS) {
    const category = quizQuestionCategory(q);
    const label = quizSubcategory(q, category);
    assert.ok(label && label !== category && label.length <= 45, q.id);
    assert.equal(validQuizSubcategory(category, label), label, q.id);
    assert.ok(!q.answers.some(a => a.text.trim().replace(/[.!]$/, '').toLowerCase() === label.toLowerCase()), q.id);
    byId.set(q.id, label);
  }
  for (const course of load('lib/learning-curriculum.js').learningModules) {
    for (const q of course.questions) {
      const category = quizQuestionCategory(q, course.category);
      const local = { id: q.id, lessonId: q.lessonId };
      assert.equal(quizSubcategory(local, category, course.id), byId.get(q.id), q.id);
    }
  }
  const { getLearningCategory } = load('lib/learning-categories.js');
  for (const q of load('lib/daily-review-pool.js').getDailyReviewPool()) {
    const category = getLearningCategory(q.category).title;
    assert.equal(quizSubcategory(q, category), byId.get(q.id), q.id);
  }
});

test('Specific species help with short questions, including within a broader course', () => {
  const expected = {
    'JL-1050': 'Rehwild', 'JL-1100': 'Rehwild', 'JL-1240': 'Rehwild',
    'JL-1086': 'Rotwild', 'JL-1020': 'Rotwild', 'JL-1036': 'Schwarzwild',
    'DE-wk-rotwild-geburt-52': 'Rotwild', 'AT-wk-gams-laute-64': 'Gamswild',
    'CH-wk-feldhase-gegner-78': 'Feldhase',
    'wissen-rehwild-jahreslauf-reh-q3': 'Rehwild',
    'wissen-ausbau-biologie-fortpflanzung-2026-rehdiapause-q4': 'Rehwild',
    'wissen-vertiefung-wild-schwarzwild-fortpflanzung-s1': 'Schwarzwild',
    'wissen-federwild-beobachtung-vogel-q3': 'Stockente',
    'wissen-federwild-beobachtung-vogel-q5': 'Fasan',
    'wissen-rotwild-sozialverhalten-rot-flehmen-haltung': 'Rotwild',
    'JL-1093': 'Schalenwild', 'JL-1007': 'Raubwild', 'JL-1019': 'Federwild',
    'wissen-vertiefung-wild-alpine-winterstrategien-a7': 'Alpine Wildarten',
    'wissen-ausbau-biologie-verdauungsvergleich-2026-caecotrophie-q3': 'Verdauung',
    'wissen-pruefung-nervensystem-round2-2026-nervensystem-r2-q9': 'Nervensystem',
    'wissen-pruefung-vogelniere-salz-round4-2026-wissen-pruefung-vogelniere-salz-round4-2026-q3': 'Körperfunktionen der Vögel',
  };
  for (const [id, label] of Object.entries(expected)) {
    const q = QUESTIONS.find(item => item.id === id);
    assert.equal(quizQuestionCategory(q), 'Wildkunde', id);
    assert.equal(quizSubcategory(q, 'Wildkunde'), label, id);
  }
});

test('Older rounds, mismatched labels and arbitrary metadata do not add hints', () => {
  const q = { id: 'JL-1050', category: 'Wildkunde', q: 'Alte Frage?', answers: [] };
  for (const subcategory of [undefined, null, [], ['Rehwild'], 'Fremder Text', '__proto__', 'Rehwild ', 'Jagdsysteme']) {
    const question = { ...q, subcategory, sourceTitle: 'Quelle', learningHref: '/kurse/wissen-rehwild-jahreslauf' };
    for (const phase of ['asking', 'feedback']) {
      const result = publicRound({ questions: [question], phase, index: 0, topic: 'Alle' });
      assert.deepEqual(result.question, q);
    }
  }
  assert.equal(quizSubcategory(q, 'Jagdrecht'), null);
  assert.equal(quizSubcategory({ id: 'extra', topic: 'Rehwild', q: 'Rehwild?' }, 'Wildkunde'), null);
  assert.equal(quizSubcategory({ id: 'extra', href: 'https://example.org/kurse/wissen-rehwild-jahreslauf' }, 'Wildkunde'), null);
  assert.equal(quizSubcategory({ id: 'extra', lessonId: 'constructor' }, 'Wildkunde', 'wissen-ausbau-biologie-fortpflanzung-2026'), 'Fortpflanzung');
});

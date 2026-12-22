const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const edits = require('../data/quiz-plain-wording.json');
const load = createLoader();
const catalogue = load('data/questions-full.js');
const { QUESTIONS } = catalogue;
const { quizQuestionCategory } = load('lib/quiz-learning-scope.js');
const { quizPrompt, displayQuestion, coursePrompts } = load('lib/quiz-wording-server.js');
const byId = new Map(edits.map(edit => [edit.id, edit]));

test('Copy edits are unique, shorter overall and bound only to exact common, non-regional originals', () => {
  assert.equal(edits.length, 359);
  assert.equal(byId.size, edits.length);
  let matches = 0;
  const seen = new Map();
  for (const original of QUESTIONS) {
    const edit = byId.get(original.id);
    const shown = displayQuestion(original);
    const text = shown.q.toLocaleLowerCase('de').trim().replace(/\s+/g, ' ');
    if (seen.has(text)) assert.ok(!edit && !seen.get(text), original.id);
    seen.set(text, !!edit);
    if (!edit) {
      assert.equal(shown, original);
      continue;
    }
    matches++;
    assert.deepEqual([...original.countries].sort(), ['AT','CH','DE']);
    assert.notEqual(quizQuestionCategory(original), 'Jagdrecht');
    assert.equal(edit.original, original.q);
    assert.notEqual(edit.prompt, original.q);
    assert.match(edit.prompt, /^\S[^\n<>]+\?$/u);
    assert.deepEqual(shown, { ...original, q: edit.prompt });
    assert.equal(quizPrompt(original.id, original.q + ' neu'), original.q + ' neu');
    assert.equal(quizPrompt('unknown', original.q), original.q);
  }
  assert.equal(matches, edits.length);
  const length = key => edits.reduce((sum, edit) => sum + edit[key].length, 0);
  assert.ok(length('prompt') < 0.9 * length('original'));
});

test('Every alternative title belongs to its own course. Original modules and answer keys remain intact', () => {
  const { learningModules } = load('lib/learning-curriculum.js');
  const { getStaticProps } = load('pages/kurse/[slug].js');
  const used = [];
  for (const module of learningModules) {
    const expected = {};
    for (const question of module.questions) {
      const edit = byId.get(question.id);
      if (edit) {
        assert.equal(edit.original, question.q);
        expected[question.id] = edit.prompt;
        used.push(question.id);
      }
    }
    const { props } = getStaticProps({ params: {slug: module.id} });
    assert.deepEqual(props.module, module);
    assert.deepEqual(props.questionTitles, expected);
    assert.deepEqual(coursePrompts(module.questions), expected);
  }
  assert.deepEqual(used.sort(), [...byId.keys()].sort());
});

test('Ranked rounds preserve answer identity, feedback and existing snapshots for every new prompt', () => {
  const selected = QUESTIONS.filter(q => byId.has(q.id));
  const server = createLoader({
    '../data/questions-full': { ...catalogue, filterQuestions: () => selected },
  })('lib/ranked-quiz-server.js');
  const round = server.roundQuestions('CH', 'Alle');
  assert.equal(round.length, selected.length);
  const sorted = options => [...options].sort((a,b) => a.id.localeCompare(b.id));
  for (const [index, original] of selected.entries()) {
    const item = round[index];
    assert.equal(item.id, original.id);
    assert.equal(item.q, byId.get(original.id).prompt);
    assert.deepEqual(sorted(item.answers), sorted(original.answers));
    assert.deepEqual(item.correct, original.correct);
    assert.equal(item.explain, original.explain);
    assert.equal(item.learningHref, server.rankedQuestionLearningHref(original));
    const state = {questions: [item], index: 0, phase: 'asking'};
    const asking = server.publicRound(state);
    assert.equal(asking.question.q, item.q);
    assert.equal(asking.feedback, null);
    assert.deepEqual(Object.keys(asking.question).sort(), ['answers','category','id','q','subcategory']);
    const old = { ...state, questions: [{...item, q: original.q}] };
    assert.equal(server.publicRound(old).question.q, original.q);
  }
});

test('Existing 16-second challenge links reproduce their exact prompts, options, target and order', () => {
  const server = load('lib/revierduell-server.js');
  const { createDuellRound } = load('lib/revierduell.js');
  const bank = server.getDuellBank();
  const fresh = bank.map(q => ({ ...q, prompt: byId.get(q.id)?.prompt ?? q.prompt }));
  assert.notDeepEqual(fresh, bank);
  assert.equal(new Set(fresh.map(q => q.prompt.toLowerCase().trim())).size, bank.length);
  for (const topic of new Set([null, ...bank.map(q => q.categorySlug)])) {
    const query = { duell: 'runde41', thema: topic, ziel: '500' };
    for (const pool of [bank, fresh]) {
      const v = server.duellBankRevision(pool, topic);
      const result = server.getDuellPageProps({...query, v});
      assert.equal(result.unavailable, false);
      assert.equal(result.revision, v);
      assert.equal(result.target, 500);
      assert.deepEqual(result.questions, createDuellRound(pool, query.duell, topic));
    }
  }
});

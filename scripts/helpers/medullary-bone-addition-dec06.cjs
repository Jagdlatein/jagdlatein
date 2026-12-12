// Historical views remove only this exact separately source-reviewed appendix.
// The live delta suite keeps the whole previous 4f5f620 corpus, including Leaf.
const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const baselineCommit = '4f5f6205328a297ce78586ffcc50a075d679e3b4';
const addition = Object.freeze({
  courseId: 'wissen-ausbau-biologie-fortpflanzung-2026', lessonId: 'medulla',
  questionId: 'medulla-calciumspeicher', date: '2026-12-06',
  urls: Object.freeze([
    'https://pure.mpg.de/rest/items/item_2078445/component/file_2079123/content',
    'https://link.springer.com/article/10.1186/s12862-019-1402-7',
    'https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2023.1112499/full',
  ]),
});
// Frozen from candidate94c7ee39 after both original-source readers approved it.
// Expected values are constants, never calculated from the input under test.
const expectedHashes = Object.freeze({
  rawLesson: '89c7108ca4c1afe70a5b37a3a0c80738b3413e7d8e35dbb588149f610a61974e',
  preparedLesson: '2ad06674e26a6a524700240323b7de248b54dd4230ce4beb2a19e13f79892d69',
  rawQuestion: '4e7437389fdd4909af0cb84f694f1d8b45d585c894bdd8a5eda9d6adcef7ae74',
  preparedQuestion: 'c7eb9303dfaf18b3ea1431c371cf3bdbeec5ff04d8ac6a6ff26238886129c990',
  sources: 'da9201b4448c7740a5610008de4be357510d6a8d59695dcb91fe8d464cc819a7',
  evidence: '8acc531bed4fcdf1d5571a221e3a19677d69bc949408f360ba3f274aa7d46937',
  card: '9c3dd3e63737d13d42f16eecae3cd1154723563af0e641a27b3e3f3aac4492b6',
  practiceCard: 'd1978bc8a65112d68ebb650273cfe85b36d37252086afcddc19cafea94a73223',
});
const newQuestionId = `${addition.courseId}-${addition.questionId}`;
const newCardId = `flash-${newQuestionId}`;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const assertExact = (value, expected, label) => assert.equal(hash(value), expected, label);
const namedQuestion = value => value?.lessonId === addition.lessonId || [addition.questionId, newQuestionId].includes(value?.id);
const namedSource = value => addition.urls.includes(value?.url) || value?.lessonIds?.includes(addition.lessonId);

function stripMedullaCourse(course) {
  if (course?.id !== addition.courseId) return course;
  const lessons = course.lessons.filter(value => value.id === addition.lessonId);
  if (!lessons.length) {
    assert.equal(course.questions.some(namedQuestion), false, 'No orphan Medulla question');
    assert.equal(course.sources.some(namedSource), false, 'No orphan Medulla source');
    return course;
  }
  assert.equal(lessons.length, 1);
  assert.deepEqual([course.lessons.length, course.questions.length, course.sources.length], [6, 34, 17]);
  assert.deepEqual(course.lessons.map(value => value.id), ['rehdiapause', 'plazenta', 'eiaufbau', 'eibildung', 'brutfleck', addition.lessonId]);
  const lesson = course.lessons.at(-1), question = course.questions.at(-1);
  const prepared = Array.isArray(question.answers);
  assert.equal(lesson, lessons[0]);
  assert.equal(course.questions.filter(namedQuestion).length, 1);
  assert.equal(question.id, prepared ? newQuestionId : addition.questionId);
  assert.equal(question.lessonId, addition.lessonId);
  assertExact(lesson, expectedHashes[prepared ? 'preparedLesson' : 'rawLesson'], 'Complete reviewed Medulla lesson');
  assertExact(question, expectedHashes[prepared ? 'preparedQuestion' : 'rawQuestion'], 'Complete Medulla question and all four options');
  assert.equal(course.sources.filter(namedSource).length, 3);
  assertExact(course.sources.slice(-3), expectedHashes.sources, 'Complete three lesson-scoped Medulla sources');
  assert.deepEqual(course.sources.slice(-3).map(value => value.url), addition.urls);
  assert.ok(course.sources.slice(-3).every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === JSON.stringify([addition.lessonId])));
  return { ...course, lessons: course.lessons.slice(0, -1), questions: course.questions.slice(0, -1), sources: course.sources.slice(0, -3) };
}

function stripMedullaDataset(data) {
  const course = data?.modules?.find(value => value.id === addition.courseId);
  if (!data?.modules || !Array.isArray(data.evidence)) return data;
  const records = data.evidence.filter(value => value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!course?.lessons.some(value => value.id === addition.lessonId)) {
    assert.equal(records.length, 0, 'No orphan Medulla evidence');
    if (course) stripMedullaCourse(course);
    return data;
  }
  assert.equal(records.length, 1);
  assert.equal(data.evidence.at(-1), records[0]);
  assertExact(records[0], expectedHashes.evidence, 'Complete Medulla raw evidence and independent source roles');
  return { ...data, modules: data.modules.map(stripMedullaCourse), evidence: data.evidence.slice(0, -1) };
}

function stripMedullaCards(cards, { withChoices = false } = {}) {
  const named = cards.filter(value => value.id === newCardId || value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!named.length) return cards;
  assert.equal(named.length, 1);
  assert.equal(named[0].id, newCardId);
  assertExact(named[0], expectedHashes[withChoices ? 'practiceCard' : 'card'], 'Complete derived Medulla card');
  return cards.filter(value => value.id !== newCardId);
}

const biologyKey = '../data/learning-expansion-biology-2026-10-16.json';
const afternoonKey = '../data/learning-expansion-afternoon-2026-10-16.json';
let approvedAfternoon;
function approvedLearningFixture(overrides = {}) {
  if (!approvedAfternoon) {
    const { root } = require('./project-module.cjs');
    const approvedHash = '7f9764ac4d41ba85c5a471e1a5a1d0923d25aa3fd60c8ce33821479b4180e2e6';
    const file = path.join(root, 'data/learning-expansion-afternoon-2026-10-16.json');
    let bytes = fs.existsSync(file) ? fs.readFileSync(file) : null;
    // A release snapshot has no .git. Accept its file only with the exact
    // published byte hash; a different working file must use the Git original.
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== approvedHash) {
      bytes = execFileSync('git', ['show', `${baselineCommit}:data/learning-expansion-afternoon-2026-10-16.json`], { cwd: root });
    }
    assert.equal(createHash('sha256').update(bytes).digest('hex'), approvedHash);
    approvedAfternoon = JSON.parse(bytes.toString('utf8'));
  }
  return owlCombBaselineFixture({ ...overrides, [afternoonKey]: structuredClone(approvedAfternoon) });
}
function medullaBaselineFixture(overrides = {}) {
  const dataset = Object.hasOwn(overrides, biologyKey) ? overrides[biologyKey] : require('../../data/learning-expansion-biology-2026-10-16.json');
  return { ...approvedLearningFixture(overrides), [biologyKey]: stripMedullaDataset(dataset) };
}
// Opt-in historical wrapper only. Imports and explicit direct JSON reads see
// the same exact named projection; the normal/current loader is not changed.
function createMedullaHistoricalLoader(buildLoader, overrides = {}) {
  const fixtures = medullaBaselineFixture(overrides), read = buildLoader(fixtures);
  const { root } = require('./project-module.cjs');
  return relative => {
    const filename = path.resolve(root, relative);
    if (filename === path.join(root, 'data/learning-expansion-biology-2026-10-16.json')) return fixtures[biologyKey];
    if (filename === path.join(root, 'data/learning-expansion-afternoon-2026-10-16.json')) return fixtures[afternoonKey];
    if (filename === path.join(root, 'data/learning-expansion-wildlife-dogs-2026-10-16.json')) return fixtures['../data/learning-expansion-wildlife-dogs-2026-10-16.json'];
    return read(relative);
  };
}
module.exports = { baselineCommit, addition, expectedHashes, newQuestionId, newCardId, hash, assertExact,
  stripMedullaCourse, stripMedullaDataset, stripMedullaCards, approvedLearningFixture, medullaBaselineFixture, createMedullaHistoricalLoader };

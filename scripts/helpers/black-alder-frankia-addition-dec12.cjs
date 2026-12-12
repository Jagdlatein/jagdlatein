// Remove only the separately reviewed, fully pinned Schwarzerle appendix.
// Frozen from the approved new objects; never derive these hashes from input.
const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const expectedHashes = Object.freeze({
  "rawLesson": "641dde1dfead2a5d39ec780b48d04e373ba6f63f6698946111952ea36ff9e1f3",
  "preparedLesson": "edb2bc7f9c7afb15b405e4d9e8659df5213a9e34339b03c80368f2e96c4fc3cc",
  "rawQuestion": "fd22dd77e09947ba6f13477cee7968b12c6e245ac16aeb03c8453f22111e009d",
  "preparedQuestion": "6946a111f1c6203472457f748a7356d28d7fc02bede5dfe6f0e69da6b6876539",
  "sources": "b4946ceb5039df20a783535be7c14f3e885b18ba6408fb12e5bb88aed296f023",
  "evidence": "3bfc498e0a841e91af628c6bce459c7ed0c6fbc95d7eff8f56afe6dcc3586094",
  "card": "91c68f7e08641b448b3d6b2b4629e9d649750f4a5795de05363f8db55f9590b8"
});
const addition = Object.freeze({
  courseId: 'wissen-ausbau-oekologie-leguminosen-stickstoff-2026', lessonId: 'schwarzerle-frankia', questionId: 'schwarzerle-frankia-q1', date: '2026-12-12',
  urls: Object.freeze([
  "https://pmc.ncbi.nlm.nih.gov/articles/PMC92913/",
  "https://ethz.ch/content/dam/ethz/special-interest/usys/ites/forest-ecology-dam/documents/Dendrologie/Grundlagen_Webseite_80er/baumarten_kurzportraits_1.0.1_binder_d_red.pdf#page=14",
  "https://uni-goettingen.de/de/11024.html"
]),
});
const newQuestionId = `${addition.courseId}-${addition.questionId}`;
const newCardId = `flash-${newQuestionId}`;
const assertExact = (value, expected, label) => assert.equal(createHash('sha256').update(JSON.stringify(value)).digest('hex'), expected, label);
const namedQuestion = value => value?.lessonId === addition.lessonId || [addition.questionId, newQuestionId].includes(value?.id);

function stripFrankiaCourse(course) {
  if (course?.id !== addition.courseId) return course;
  const named = course.lessons.filter(value => value.id === addition.lessonId);
  if (!named.length) {
    assert.equal(course.questions.some(namedQuestion), false, 'No orphan Schwarzerle question');
    assert.equal(course.sources.some(value => addition.urls.includes(value.url)), false, 'No orphan Schwarzerle source');
    return course;
  }
  assert.equal(named.length, 1);
  assert.deepEqual([course.lessons.length, course.questions.length, course.sources.length], [5, 33, 12]);
  assert.deepEqual(course.lessons.map(value => value.id), ['stickstoffformen', 'symbiose', 'umsetzungen', 'bilanz', addition.lessonId]);
  const lesson = course.lessons.at(-1), question = course.questions.at(-1);
  const prepared = Array.isArray(question.answers);
  assert.equal(lesson, named[0]);
  assert.equal(course.questions.filter(namedQuestion).length, 1);
  assert.equal(question.id, prepared ? newQuestionId : addition.questionId);
  assert.equal(question.lessonId, addition.lessonId);
  assertExact(lesson, expectedHashes[prepared ? 'preparedLesson' : 'rawLesson'], 'Complete named Schwarzerle lesson with text, date, evidence and no diagram');
  assertExact(question, expectedHashes[prepared ? 'preparedQuestion' : 'rawQuestion'], 'Complete named Schwarzerle question and all four answers');
  assertExact(course.sources.slice(-3), expectedHashes.sources, 'Complete three named Schwarzerle sources and narrow reading roles');
  assert.deepEqual(course.sources.slice(-3).map(value => value.url), addition.urls);
  assert.ok(course.sources.slice(-3).every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === JSON.stringify([addition.lessonId])));
  return { ...course, lessons: course.lessons.slice(0, -1), questions: course.questions.slice(0, -1), sources: course.sources.slice(0, -3) };
}

function stripFrankiaDataset(data) {
  if (!data?.modules?.some(value => value.id === addition.courseId)) return data;
  const course = data.modules.find(value => value.id === addition.courseId);
  const records = data.evidence.filter(value => value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!course.lessons.some(value => value.id === addition.lessonId)) {
    assert.equal(records.length, 0, 'No orphan Schwarzerle evidence'); stripFrankiaCourse(course); return data;
  }
  assert.equal(records.length, 1);
  assert.equal(data.evidence.at(-1), records[0]);
  assertExact(records[0], expectedHashes.evidence, 'Complete named Schwarzerle evidence, all claims and exact source roles');
  return { ...data, modules: data.modules.map(stripFrankiaCourse), evidence: data.evidence.slice(0, -1) };
}

function stripFrankiaCards(cards) {
  const named = cards.filter(value => value.id === newCardId || value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!named.length) return cards;
  assert.equal(named.length, 1); assert.equal(named[0].id, newCardId);
  assertExact(named[0], expectedHashes.card, 'Complete derived Schwarzerle card with answer, explanation, date, links and all lesson sources');
  return cards.filter(value => value.id !== newCardId);
}

function frankiaBaselineFixture(overrides = {}) {
  overrides = owlCombBaselineFixture(overrides);
  const key = '../data/learning-expansion-ecology-2026-10-16.json';
  const data = Object.hasOwn(overrides, key) ? overrides[key] : require('../../data/learning-expansion-ecology-2026-10-16.json');
  return { ...overrides, [key]: stripFrankiaDataset(data) };
}
module.exports = { expectedHashes, addition, newQuestionId, newCardId, assertExact, stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards, frankiaBaselineFixture };

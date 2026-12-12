const { stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards } = require('./black-alder-frankia-addition-dec12.cjs');
// Remove only the separately reviewed, fully pinned Rotbuche appendix.
// Frozen from the approved new objects; never derive these hashes from input.
const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const expectedHashes = Object.freeze({
  rawLesson: 'f8a4ca6e78f781ed953a21b0898aeeaad6e5684e62257623ccac453a6fbd451f',
  preparedLesson: '51afd174f54078dc3723522e3965f37727e61ccfc8bacf0e449b5fe621c88392',
  rawQuestion: 'be7e85baf2a0b05dca6b61dcdb74ee2820cfe09317b71f010d0bc58b21cecef9',
  preparedQuestion: '30cfb46e2a6b17957032c6d40223ccf5d64166a4db17dd98a218faca2d7d157a',
  sources: '2f102cdc49a1eb4bba72a901acd3d0adbe81456958dde13f485fdab574cd7cc1',
  evidence: 'bcedd9a7774d79ffb419d6d4df80a5ce602215bfdac2ae3a6776017c91025ef4',
  card: 'a8c62ab3c0321141b2651612989c2356a81b3a87f949fd36fa2ca2fafd15e5cf',
});
const addition = Object.freeze({
  courseId: 'wissen-ausbau-oekologie-blattfunktion-2026',
  lessonId: 'sonnen-schattenblaetter', questionId: 'sonnen-schattenblaetter-palisade',
  date: '2026-12-12',
  urls: Object.freeze([
    'https://www.lwf.bayern.de/a117-40',
    'https://www.uni-ulm.de/fileadmin/website_uni_ulm/nawi.inst.240/allgemeine/allgemeine_botanik_hoppe_v2.1.2.pdf',
    'https://besjournals.onlinelibrary.wiley.com/doi/10.1111/j.1365-2745.2012.02017.x',
    'https://www.spektrum.de/lexikon/biologie/lichtblaetter/39237',
  ]),
});
const newQuestionId = `${addition.courseId}-${addition.questionId}`;
const newCardId = `flash-${newQuestionId}`;
const assertExact = (value, expected, label) => assert.equal(createHash('sha256').update(JSON.stringify(value)).digest('hex'), expected, label);
const namedQuestion = value => value?.lessonId === addition.lessonId || [addition.questionId, newQuestionId].includes(value?.id);

function stripBeechCourse(course) {
  course = stripFrankiaCourse(course);
  if (course?.id !== addition.courseId) return course;
  const named = course.lessons.filter(value => value.id === addition.lessonId);
  if (!named.length) {
    assert.equal(course.questions.some(namedQuestion), false, 'No orphan Rotbuche question');
    assert.equal(course.sources.some(value => addition.urls.includes(value.url)), false, 'No orphan Rotbuche source');
    return course;
  }
  assert.equal(named.length, 1);
  assert.deepEqual([course.lessons.length, course.questions.length, course.sources.length], [9, 40, 26]);
  assert.deepEqual(course.lessons.map(value => value.id), ['blattbau', 'photosynthese', 'wasserhaushalt', 'blattalterung', 'zellatmung', 'energie-stoffe', 'guttation', 'blattabwurf', addition.lessonId]);
  const lesson = course.lessons.at(-1), question = course.questions.at(-1);
  const prepared = Array.isArray(question.answers);
  assert.equal(lesson, named[0]);
  assert.equal(course.questions.filter(namedQuestion).length, 1);
  assert.equal(question.id, prepared ? newQuestionId : addition.questionId);
  assert.equal(question.lessonId, addition.lessonId);
  assertExact(lesson, expectedHashes[prepared ? 'preparedLesson' : 'rawLesson'], 'Complete named Rotbuche lesson with text, date, evidence and no diagram');
  assertExact(question, expectedHashes[prepared ? 'preparedQuestion' : 'rawQuestion'], 'Complete named Rotbuche question and all four answers');
  assertExact(course.sources.slice(-4), expectedHashes.sources, 'Complete four named Rotbuche sources and narrow reading roles');
  assert.deepEqual(course.sources.slice(-4).map(value => value.url), addition.urls);
  assert.ok(course.sources.slice(-4).every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === JSON.stringify([addition.lessonId])));
  return { ...course, lessons: course.lessons.slice(0, -1), questions: course.questions.slice(0, -1), sources: course.sources.slice(0, -4) };
}

function stripBeechDataset(data) {
  data = stripFrankiaDataset(data);
  if (!data?.modules?.some(value => value.id === addition.courseId)) return data;
  const course = data.modules.find(value => value.id === addition.courseId);
  const records = data.evidence.filter(value => value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!course.lessons.some(value => value.id === addition.lessonId)) {
    assert.equal(records.length, 0, 'No orphan Rotbuche evidence'); stripBeechCourse(course); return data;
  }
  assert.equal(records.length, 1);
  assert.equal(data.evidence.at(-1), records[0]);
  assertExact(records[0], expectedHashes.evidence, 'Complete named Rotbuche evidence, all claims and exact source roles');
  return { ...data, modules: data.modules.map(stripBeechCourse), evidence: data.evidence.slice(0, -1) };
}

function stripBeechCards(cards) {
  cards = stripFrankiaCards(cards);
  const named = cards.filter(value => value.id === newCardId || value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!named.length) return cards;
  assert.equal(named.length, 1); assert.equal(named[0].id, newCardId);
  assertExact(named[0], expectedHashes.card, 'Complete derived Rotbuche card with answer, explanation, date, links and all lesson sources');
  return cards.filter(value => value.id !== newCardId);
}

function beechBaselineFixture(overrides = {}) {
  overrides = owlCombBaselineFixture(overrides);
  const key = '../data/learning-expansion-ecology-2026-10-16.json';
  const data = Object.hasOwn(overrides, key) ? overrides[key] : require('../../data/learning-expansion-ecology-2026-10-16.json');
  return { ...overrides, [key]: stripBeechDataset(data) };
}
module.exports = { expectedHashes, addition, newQuestionId, newCardId, assertExact, stripBeechCourse, stripBeechDataset, stripBeechCards, beechBaselineFixture };

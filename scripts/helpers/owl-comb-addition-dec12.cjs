// Remove only the separately reviewed, fully pinned Eulenkamm appendix.
// Frozen from the approved new objects; never derive these hashes from input.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const expectedHashes = Object.freeze({
  "rawLesson": "b561c2100c60077d809c5c18e14a01c7a862f32a5f158fb7f35984055a8bfd49",
  "preparedLesson": "185faa6cd3b524dd797173f3679aa8278b308b9344d82c7c02f02da23d2cf6ed",
  "rawQuestion": "5de9ba13820acd99f864dc7332dbd44a8fca4d0fd8797f7fbd1ba212e746bb2a",
  "preparedQuestion": "24f72739efce2b21885567f6617496eda768119a83a1656056deb7286992774f",
  "sources": "ec1439c624c6f6d7db3df6bea6a0babb1c4f7d229be193d2d07f1195970b028a",
  "evidence": "bab4d08672c178d20a397f36569656f08d13676d4f1bcba0ce470105b0108618",
  "card": "ba7de6a7ed25a1b88dc76307bbb7fcb1ee4045b454708d2b69f1a85aee2672dd"
});
const addition = Object.freeze({
  "courseId": "wissen-ausbau-federaufbau-funktion-2026",
  "lessonId": "eulenkamm",
  "questionId": "eulenkamm-baustufe",
  "date": "2026-12-12",
  "urls": Object.freeze([
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC3162239/",
    "https://www-docs.b-tu.de/fg-akustik/public/veroeffentlichungen/geyer_owl_aiaa2016.pdf",
    "https://dl.allaboutbirds.org/hubfs/Bird%20Academy/WonderfulWorldOwlsPoster_July%202024.pdf"
  ])
});
const newQuestionId = `${addition.courseId}-${addition.questionId}`;
const newCardId = `flash-${newQuestionId}`;
const assertExact = (value, expected, label) => assert.equal(createHash('sha256').update(JSON.stringify(value)).digest('hex'), expected, label);
const namedQuestion = value => value?.lessonId === addition.lessonId || [addition.questionId, newQuestionId].includes(value?.id);

function stripOwlCombCourse(course) {
  if (course?.id !== addition.courseId) return course;
  const named = course.lessons.filter(value => value.id === addition.lessonId);
  if (!named.length) {
    assert.equal(course.questions.some(namedQuestion), false, 'No orphan Eulenkamm question');
    assert.equal(course.sources.some(value => addition.urls.includes(value.url)), false, 'No orphan Eulenkamm source');
    return course;
  }
  assert.equal(named.length, 1);
  assert.deepEqual([course.lessons.length, course.questions.length, course.sources.length], [12, 28, 20]);
  assert.deepEqual(course.lessons.map(value => value.id), ["feinbau","waerme","farbe","pflege","wasserschutz","federwachstum","schwingen","steuerfedern","federfluren","fadenfedern","alula","eulenkamm"]);
  const lesson = course.lessons.at(-1), question = course.questions.at(-1);
  const prepared = Array.isArray(question.answers);
  assert.equal(lesson, named[0]);
  assert.equal(course.questions.filter(namedQuestion).length, 1);
  assert.equal(question.id, prepared ? newQuestionId : addition.questionId);
  assert.equal(question.lessonId, addition.lessonId);
  assertExact(lesson, expectedHashes[prepared ? 'preparedLesson' : 'rawLesson'], 'Complete named Eulenkamm lesson with text, date, evidence and no diagram');
  assertExact(question, expectedHashes[prepared ? 'preparedQuestion' : 'rawQuestion'], 'Complete named Eulenkamm question and all four answers');
  assertExact(course.sources.slice(-3), expectedHashes.sources, 'Complete three named Eulenkamm sources and narrow reading roles');
  assert.deepEqual(course.sources.slice(-3).map(value => value.url), addition.urls);
  assert.ok(course.sources.slice(-3).every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === JSON.stringify([addition.lessonId])));
  return { ...course, lessons: course.lessons.slice(0, -1), questions: course.questions.slice(0, -1), sources: course.sources.slice(0, -3) };
}

function stripOwlCombDataset(data) {
  if (!data?.modules?.some(value => value.id === addition.courseId)) return data;
  const course = data.modules.find(value => value.id === addition.courseId);
  const records = data.evidence.filter(value => value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!course.lessons.some(value => value.id === addition.lessonId)) {
    assert.equal(records.length, 0, 'No orphan Eulenkamm evidence'); stripOwlCombCourse(course); return data;
  }
  assert.equal(records.length, 1);
  assert.equal(data.evidence.at(-1), records[0]);
  assertExact(records[0], expectedHashes.evidence, 'Complete named Eulenkamm evidence, all claims and exact source roles');
  return { ...data, modules: data.modules.map(stripOwlCombCourse), evidence: data.evidence.slice(0, -1) };
}

function stripOwlCombCards(cards) {
  const named = cards.filter(value => value.id === newCardId || value.moduleId === addition.courseId && value.lessonId === addition.lessonId);
  if (!named.length) return cards;
  assert.equal(named.length, 1); assert.equal(named[0].id, newCardId);
  assertExact(named[0], expectedHashes.card, 'Complete derived Eulenkamm card with answer, explanation, date, links and all lesson sources');
  return cards.filter(value => value.id !== newCardId);
}

function owlCombBaselineFixture(overrides = {}) {
  const key = '../data/learning-expansion-wildlife-dogs-2026-10-16.json';
  const data = Object.hasOwn(overrides, key) ? overrides[key] : require('../../data/learning-expansion-wildlife-dogs-2026-10-16.json');
  return { ...overrides, [key]: stripOwlCombDataset(data) };
}
module.exports = { expectedHashes, addition, newQuestionId, newCardId, assertExact, stripOwlCombCourse, stripOwlCombDataset, stripOwlCombCards, owlCombBaselineFixture };

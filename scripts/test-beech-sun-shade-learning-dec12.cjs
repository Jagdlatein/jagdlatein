const { frankiaBaselineFixture } = require('./helpers/black-alder-frankia-addition-dec12.cjs');
// Whole-object preservation and actual reader/quiz/export integration.
// Scientific source reading has separate evidence. No network, accounts or device.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const { addition, newQuestionId, newCardId, expectedHashes, assertExact, stripBeechCourse, stripBeechDataset, stripBeechCards, beechBaselineFixture } = require('./helpers/beech-sun-shade-addition-dec12.cjs');
const baseline = 'e0d606c65d8905561de970d51c321a8c03aacca3';
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const image = ({ priority, fill, ...props }) => React.createElement('img', props);
const load = createLoader(frankiaBaselineFixture({ 'next/image': image }));
function previousLoader() {
  const cache = new Map();
  return function read(relative) {
    const filename = path.resolve(root, relative), name = path.relative(root, filename).replaceAll('\\', '/');
    assert.ok(name && !name.startsWith('../') && !path.isAbsolute(name));
    if (cache.has(filename)) return cache.get(filename).exports;
    // Use the entire immutable Git baseline, including the canonical afternoon
    // file. This does not read or bless an unrelated working-copy modification.
    const source = execFileSync('git', ['show', `${baseline}:${name}`], { cwd: root, encoding: 'utf8', maxBuffer: 30000000 });
    if (name.endsWith('.json')) return JSON.parse(source.replace(/^\uFEFF/, ''));
    const module = { exports: {} }; cache.set(filename, module);
    const { code } = local('next/dist/build/swc').transformSync(source, { filename, disableNextSsg: true, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
    new Function('require', 'module', 'exports', code)(id => id.endsWith('.module.css') ? { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) } : id === 'next/image' ? image : id.startsWith('.') ? read(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id), module, module.exports);
    return module.exports;
  };
}
const old = previousLoader(), before = old('lib/learning-curriculum.js');
const curriculum = load('lib/learning-curriculum.js'), course = curriculum.getLearningModule(addition.courseId), lesson = course.lessons.at(-1);
const tools = load('lib/learning-flashcards.js'), cards = tools.getFlashcards(), card = cards.find(value => value.id === newCardId);
const cardUrls = [addition.urls[0], addition.urls[3], addition.urls[2], addition.urls[1]];

test('Only the exact Rotbuche append changes the raw dataset; all 198 full ordered courses and dates stay positive exact', () => {
  const file = 'data/learning-expansion-ecology-2026-10-16.json';
  assert.deepEqual(stripBeechDataset(load(file)), old(file));
  assert.deepEqual(curriculum.learningModules.map(stripBeechCourse), before.learningModules);
  assert.deepEqual(createLoader(beechBaselineFixture())('lib/learning-curriculum.js').learningModules, before.learningModules);
  assert.deepEqual(before.learningCounts, { modules: 198, lessons: 909, questions: 2798 });
  assert.deepEqual(curriculum.learningCounts, { modules: 198, lessons: 910, questions: 2799 });
  const previous = before.getLearningModule(addition.courseId);
  assert.deepEqual(course.lessons.slice(0, -1), previous.lessons); assert.equal(previous.lessons.length, 8);
  assert.deepEqual(course.questions.slice(0, -1), previous.questions); assert.equal(previous.questions.length, 39);
  assert.deepEqual(course.sources.slice(0, -4), previous.sources); assert.equal(previous.sources.length, 22);
  assert.equal(course.reviewedOn, '2026-10-16'); assert.equal(load(file).reviewedOn, '2026-10-16'); assert.equal(lesson.reviewedOn, addition.date);
});

test('The 99-word addition explains developmental light and bounded Rotbuche palisade anatomy without a fixed layer count or photo diagnosis', () => {
  assert.equal(lesson.id, addition.lessonId); assert.equal(lesson.flashcardExpansion, true);
  const text = lesson.paragraphs.join(' '); assert.equal(text.split(/\s+/).length, 99);
  for (const term of ['Eine Rotbuche', 'während der Blattentwicklung', 'meist stärker ausgebildetes Palisadengewebe', 'dabei meist dicker', 'im Blattinneren', 'häufig länglich', 'keine zwei Buchenarten', 'Schichtenzahl und Ausprägung können variieren', 'Ein Schattenfleck auf einem Foto beweist daher keinen Schattenblatttyp', 'Eigenes Lernbeispiel']) assert.ok(text.includes(term), term);
  assert.doesNotMatch(text, /\d|Prozent|über Nacht|immer dicker|alle Pflanzen|Freistell|Calcium|Düng/);
  assert.equal(lesson.diagram, undefined); assert.equal(lesson.image, undefined); assert.ok(lesson.exercise && lesson.takeaway);
  assert.equal(lesson.evidence.length, 3);
  assert.deepEqual(lesson.evidence.map(value => value.sources.map(source => source.url)), [[addition.urls[0], addition.urls[3], addition.urls[2]], [addition.urls[0], addition.urls[2], addition.urls[1], addition.urls[3]], [addition.urls[1], addition.urls[2]]]);
});

test('Four independently authored source readings belong only to the new lesson and retain their actual teaching and review roles', () => {
  const sources = course.sources.slice(-4), review = load('data/reviews/beech-sun-shade-learning-2026-12-12.json');
  assert.deepEqual(sources.map(value => value.url), addition.urls); assert.equal(new Set(sources.map(value => value.organization)).size, 4);
  assert.ok(sources.every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === JSON.stringify([addition.lessonId])));
  for (const prior of course.lessons.slice(0, -1)) assert.deepEqual(course.sources.filter(value => !value.lessonIds || value.lessonIds.includes(prior.id)), before.getLearningModule(addition.courseId).sources.filter(value => !value.lessonIds || value.lessonIds.includes(prior.id)));
  assert.equal(review.baselineCommit, baseline); assert.equal(review.reviewedOn, addition.date); assert.equal(review.lessonId, addition.lessonId); assert.equal(review.wordCount, 99);
  assert.deepEqual(review.sources.map(value => value.url), addition.urls); assert.equal(review.claims.length, 3);
  assert.ok(review.sources.every(value => value.actuallyRead && value.supports && value.exclude));
  assert.match(review.sources[0].supports, /Schütt 1992 und Engler 1935/); assert.match(review.sources[2].supports, /Aussenac und Ducrey 1977/);
  assert.match(review.sourceLimits, /nicht als neue Versuche/); assert.equal(review.media.newPhotosVideosOrCopiedFigures, false); assert.equal(review.media.newDiagram, false);
});

test('Exactly one original four-choice question derives one dated card; all 1806 old cards and 116 starters remain full-object exact and ordered', () => {
  const previous = old('lib/learning-flashcards.js').getFlashcards(); assert.equal(previous.length, 1806); assert.equal(cards.length, 1807);
  assert.deepEqual(stripBeechCards(cards), previous); assert.deepEqual(cards.slice(0, 116), previous.slice(0, 116));
  const question = course.questions.at(-1); assert.equal(question.id, newQuestionId); assert.equal(question.answers.length, 4);
  assert.equal(new Set(question.answers.map(value => value.text)).size, 4); assert.equal(question.correct.length, 1);
  assert.equal(card.question, question.q); assert.equal(card.answer, question.answers.find(value => question.correct.includes(value.id)).text); assert.equal(card.explanation, question.explain);
  assert.equal(card.reviewedOn, addition.date); assert.equal(card.sourceScope, 'lesson'); assert.deepEqual(card.sources.map(value => value.url), cardUrls);
  const raw = load('data/learning-expansion-ecology-2026-10-16.json').modules.find(value => value.id === addition.courseId).questions.at(-1);
  assert.equal(raw.answer, 0); assert.equal(Object.hasOwn(raw, 'correct'), false); assert.equal(before.learningModules.flatMap(value => value.questions).some(value => value.q === question.q), false);
  const all = load('data/questions-full.js').QUESTIONS, { quizLearningPool } = load('lib/quiz-learning-scope.js');
  for (const country of ['CH', 'AT', 'DE']) assert.equal(quizLearningPool(all, { country, topic: course.topic }).filter(value => value.id === newQuestionId).length, 1);
});

test('Existing category, course, search, daily reading and digital/print exports resolve the same complete new lesson', () => {
  const props = load('pages/kurse/[slug].js').getStaticProps({ params: { slug: addition.courseId } }).props;
  assert.deepEqual(props.module.lessons.at(-1), lesson); assert.equal(props.flashcards.lessons[addition.lessonId], 1); assert.equal(props.lessonPhotos[addition.lessonId], undefined);
  assert.deepEqual(load('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId), old('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId));
  const overview = load('lib/learning-overview-server.js').getLearningOverviewData('wald-pflanzen'); assert.ok(overview.modules.find(value => value.id === addition.courseId).topics.some(value => value.href === card.learningHref));
  const result = load('lib/learning-search.js').searchLearning({ query: 'Sonnenblätter Palisadengewebe', type: 'course' }).results.find(value => value.id === `course:${addition.courseId}`); assert.ok(result); assert.equal(result.href, card.learningHref); assert.equal(Object.hasOwn(result, 'correct'), false);
  const daily = load('lib/daily-review-pool.js').getDailyReviewPool().find(value => value.id === newQuestionId); assert.ok(daily); assert.deepEqual(daily.reading.paragraphs, lesson.paragraphs); assert.equal(daily.reading.exercise, lesson.exercise); assert.deepEqual(daily.sources.map(value => value.url), cardUrls);
  const deck = tools.getFlashcardExport({ courseId: addition.courseId, lessonId: addition.lessonId, invalid: false }, { withChoices: true }); assert.equal(deck.cards.length, 1); assert.equal(deck.cards[0].choices.length, 4);
  assert.deepEqual(load('pages/lernen/lernkarten-drucken.js').getPrintSourceIndex([card]).sourceList.map(value => value.url), cardUrls);
});

test('The isolated protected cards API and actual print renderer retain four original choices and place complete sources after answer and explanation', async () => {
  const route = createLoader({ '../../../../lib/account-access': { getSignedAccountAccess: async () => ({ paid: true }) } })('app/api/lernen/lernkarten/route.js');
  const response = await route.GET(new Request(`https://isolated.invalid/api/lernen/lernkarten?kurs=${addition.courseId}&lektion=${addition.lessonId}&choices=1`));
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.equal(response.headers.get('vary'), 'Cookie');
  const deck = load('lib/flashcard-payload.js').unpackFlashcards(await response.json()); assert.equal(deck.cards.length, 1);
  assert.deepEqual(deck.cards[0], tools.getFlashcardExport({ courseId: addition.courseId, lessonId: addition.lessonId }, { withChoices: true }).cards[0]);
  assert.equal(deck.cards[0].choices.length, 4); assert.equal(new Set(deck.cards[0].choices).size, 4); assert.equal(deck.cards[0].choices.filter(value => value === card.answer).length, 1);
  const Print = createLoader({ 'next/router': { useRouter: () => ({ isReady: true, query: {} }) },
    '../../components/useFlashcardDeck': { __esModule: true, default: () => ({ ...deck, incomplete: false }) },
    '../../components/LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) },
    '../../components/PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} } })('pages/lernen/lernkarten-drucken.js').default;
  const html = renderToStaticMarkup(React.createElement(Print)), boundary = html.indexOf('id="lernkarten-quellen"');
  const answerAt = html.indexOf(card.answer), explanationAt = html.indexOf(card.explanation);
  assert.ok(boundary > 0); assert.ok(answerAt >= 0 && answerAt < boundary); assert.ok(explanationAt >= 0 && explanationAt < boundary);
  assert.ok(addition.urls.every(url => html.slice(boundary).includes(url))); assert.match(html, /Stand der Ausgangslektion: 12\.12\.2026/);
});

test('A real signed isolated offline pack retains the complete dated lesson and renders its paragraphs before final closed sources', () => {
  const saved = process.env.JL_SESSION_SECRET; process.env.JL_SESSION_SECRET = 'isolated-beech-append-test-only';
  try {
    const now = Date.parse('2026-12-12T11:00:00Z'), pack = load('lib/offline-learning-server.js').createOfflinePack({ courseIds: [addition.courseId], sounds: false }, { email: 'beech-fixture@example.invalid', paidUntil: '2026-12-14T12:00:00Z' }, now);
    assert.equal(load('lib/offline-learning.js').validateOfflinePack(pack, now), true); assert.deepEqual(pack.courses[0].lessons.at(-1), lesson); assert.equal(pack.courses[0].reviewedOn, '2026-10-16');
    const filename = path.join(root, 'components/OfflineLearning.js'), source = fs.readFileSync(filename, 'utf8') + '\nexport { OfflineCourse };';
    const { code } = local('next/dist/build/swc').transformSync(source, { filename, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
    let cursor = 0; const hooks = { ...React, useState(initial) { return [cursor++ === 1 ? course.lessons.length - 1 : typeof initial === 'function' ? initial() : initial, () => {}]; }, useRef(initial) { return { current: initial }; }, useEffect() {} };
    const child = createLoader({ react: hooks }), module = { exports: {} };
    new Function('require', 'module', 'exports', code)(id => id === 'react' ? hooks : id.endsWith('.module.css') ? { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) } : id.startsWith('.') ? child(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id), module, module.exports);
    const html = renderToStaticMarkup(React.createElement(module.exports.OfflineCourse, { course: pack.courses[0], expiresAt: pack.expiresAt, onExpired() {} }));
    const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), dom = new JSDOM(html);
    try { const sources = [...dom.window.document.querySelectorAll('details')].find(value => value.querySelector('summary')?.textContent === 'Quellen und Prüfstand'); assert.ok(sources); assert.equal(sources.open, false); const urls = [...sources.querySelectorAll('a[href]')].map(value => value.getAttribute('href')); assert.ok(addition.urls.every(url => urls.includes(url))); for (const paragraph of lesson.paragraphs) { assert.ok(html.includes(paragraph)); assert.ok(html.indexOf(paragraph) < html.indexOf('Quellen und Prüfstand')); } } finally { dom.window.close(); }
  } finally { if (saved === undefined) delete process.env.JL_SESSION_SECRET; else process.env.JL_SESSION_SECRET = saved; }
});

test('Named-append guards reject drift, orphan objects and extra additions; they never hide changes to old text', () => {
  for (const mutate of [value => value.lessons.push({ id: 'other' }), value => { value.lessons.at(-1).paragraphs[0] += ' drift'; }, value => { value.lessons.at(-1).reviewedOn = '2026-10-16'; }, value => { value.questions.at(-1).answers.reverse(); }, value => { value.questions.at(-1).explain += ' drift'; }, value => { value.sources.at(-1).lessonIds = ['blattbau']; }, value => { value.sources.at(-1).label += ' drift'; }]) { const changed = structuredClone(course); mutate(changed); assert.throws(() => stripBeechCourse(changed)); }
  const changed = structuredClone(course); changed.lessons[0].paragraphs[0] += ' unapproved old text'; assert.notDeepEqual(stripBeechCourse(changed), before.getLearningModule(addition.courseId));
  const data = structuredClone(load('data/learning-expansion-ecology-2026-10-16.json')); data.evidence.at(-1).claims[0].claim += ' drift'; assert.throws(() => stripBeechDataset(data));
  const altered = structuredClone(cards); altered.find(value => value.id === newCardId).answer += ' drift'; assert.throws(() => stripBeechCards(altered));
  const orphan = structuredClone(before.getLearningModule(addition.courseId)); orphan.questions.push(course.questions.at(-1)); assert.throws(() => stripBeechCourse(orphan));
  assert.equal(stripBeechCourse(before.getLearningModule(addition.courseId)), before.getLearningModule(addition.courseId)); assertExact(lesson, expectedHashes.preparedLesson, 'Frozen prepared lesson');
});

test('The mounted native course quiz offers four blind choices and reveals feedback only after each of four answer paths', async () => {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), { createRoot } = local('react-dom/client'), question = course.questions.at(-1);
  for (const option of question.answers) {
    const address = `/kurse/${addition.courseId}#lesson-${addition.lessonId}`, dom = new JSDOM('<div id="root"></div>', { url: `https://isolated.invalid${address}`, pretendToBeVisual: true });
    const saved = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {}; dom.window.scrollTo = () => {};
    const router = { isReady: true, query: {}, asPath: address }, link = ({ href, children, prefetch, scroll, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children);
    const native = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: link }, 'next/image': image, './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) }, './PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} }, './ExamProfileSummary': { __esModule: true, default: () => null }, '../hooks/useCourseProgress': { __esModule: true, default: () => ({}) }, './CourseProgressNotice': { __esModule: true, default: () => null }, '../hooks/useSelectionPageStart': { __esModule: true, default: () => ({ focusSelection() {}, cancelSelectionFocus() {} }) }, '../lib/daily-review': { REVIEW_STORAGE_KEY: 'isolated-beech-only', recordReviewAnswer() {} } });
    let ui;
    try {
      ui = createRoot(dom.window.document.getElementById('root')); await React.act(async () => ui.render(React.createElement(native('components/LearningCourse.js').default, { module: course, flashcards: tools.getFlashcardLessonSummary(addition.courseId) })));
      const doc = dom.window.document, practice = doc.querySelector('[data-course-lesson-practice]'); assert.equal(practice.dataset.courseLessonPractice, addition.lessonId); assert.equal(practice.disabled, false); assert.equal(doc.getElementById('quellen').open, false);
      await React.act(async () => practice.click()); const panel = doc.getElementById('wissenscheck'); assert.equal(panel.open, true); assert.equal(doc.getElementById('current-question').textContent, question.q);
      const choices = [...panel.querySelectorAll('[role="group"] button')]; assert.equal(choices.length, 4); assert.equal(panel.querySelector('[role="status"]'), null); assert.equal(panel.textContent.includes(question.explain), false); assert.equal(choices.some(value => value.textContent.includes('Richtige Antwort')), false);
      await React.act(async () => choices.find(value => value.textContent === option.text).click()); assert.ok(panel.querySelector('[role="status"]').textContent.includes(question.explain)); assert.equal([...panel.querySelectorAll('[role="group"] button')].every(value => value.disabled), true); assert.equal([...panel.querySelectorAll('[role="group"] button')].filter(value => value.textContent.includes('Richtige Antwort')).length, 1);
      const sources = doc.getElementById('quellen'); assert.equal(sources.open, false); assert.ok(addition.urls.every(url => [...sources.querySelectorAll('a[href]')].some(value => value.getAttribute('href') === url)));
      for (const paragraph of lesson.paragraphs) { const node = [...doc.querySelectorAll('p')].find(value => value.textContent === paragraph); assert.ok(node); assert.ok(node.compareDocumentPosition(sources) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING); }
    } finally { if (ui) await React.act(async () => ui.unmount()); dom.window.close(); for (const [key, value] of saved) if (value) Object.defineProperty(globalThis, key, value); else delete globalThis[key]; }
  }
});

// Positive full-object preservation and actual adapters. Scientific review is
// separately documented; no real account, provider, network or device is used.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createLoader: createProjectLoader, root, local } = require('./helpers/project-module.cjs');
const { baselineCommit, addition, expectedHashes, newQuestionId, newCardId, hash, assertExact,
  stripMedullaCourse, stripMedullaDataset, stripMedullaCards, approvedLearningFixture,
  medullaBaselineFixture, createMedullaHistoricalLoader } = require('./helpers/medullary-bone-addition-dec06.cjs');
const { beechBaselineFixture } = require('./helpers/beech-sun-shade-addition-dec12.cjs');
const createLoader = overrides => createProjectLoader(beechBaselineFixture(approvedLearningFixture(overrides)));
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const image = ({ priority, fill, ...props }) => React.createElement('img', props);
const load = createLoader({ 'next/image': image });
const dataFile = 'data/learning-expansion-biology-2026-10-16.json';
const raw = load(dataFile), curriculum = load('lib/learning-curriculum.js');
const course = curriculum.getLearningModule(addition.courseId), lesson = course.lessons.at(-1);
const tools = load('lib/learning-flashcards.js'), cards = tools.getFlashcards();
const card = cards.find(value => value.id === newCardId);

function previousLoader() {
  const cache = new Map();
  return function read(relative) {
    const filename = path.resolve(root, relative), name = path.relative(root, filename).replaceAll('\\', '/');
    assert.ok(name && !name.startsWith('../') && !path.isAbsolute(name));
    if (cache.has(filename)) return cache.get(filename).exports;
    // Every original, including the protected Afternoon JSON, comes from the
    // actual published commit. Never use physical foreign working-file bytes.
    const baselineRoot = process.env.JAGDLATEIN_MEDULLA_BASELINE_ROOT;
    const source = baselineRoot ? fs.readFileSync(path.join(baselineRoot, name), 'utf8')
      : execFileSync('git', ['show', `${baselineCommit}:${name}`], { cwd: root, encoding: 'utf8', maxBuffer: 30000000 });
    if (name === 'data/learning-expansion-afternoon-2026-10-16.json') {
      const { createHash } = require('node:crypto');
      assert.equal(createHash('sha256').update(source).digest('hex'), '7f9764ac4d41ba85c5a471e1a5a1d0923d25aa3fd60c8ce33821479b4180e2e6');
    }
    const module = { exports: {} }; cache.set(filename, module);
    if (name.endsWith('.json')) { module.exports = JSON.parse(source.replace(/^\uFEFF/, '')); return module.exports; }
    const { code } = local('next/dist/build/swc').transformSync(source, { filename, disableNextSsg: true, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
    new Function('require', 'module', 'exports', code)(id => {
      if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) };
      if (id === 'next/image') return image;
      return id.startsWith('.') ? read(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id);
    }, module, module.exports);
    return module.exports;
  };
}
const old = previousLoader(), before = old('lib/learning-curriculum.js');

test('The complete published biology dataset and all198 ordered full courses and2797 old questions remain exact, including Leaf', () => {
  const beforeRaw = old(dataFile);
  assertExact(beforeRaw, 'abdc8fb2d5c96ac9ae0e154eb35bfc7f13391526efba3e50bbcf3ed448bbcb2d', 'Independent frozen raw baseline');
  assert.deepEqual(stripMedullaDataset(raw), beforeRaw);
  assert.deepEqual(curriculum.learningModules.map(stripMedullaCourse), before.learningModules);
  assertExact(before.learningModules, '683428525290f924bdc342fecf94fdc9853d0057e262c0343a465fdfa645541a', 'Independent full published course baseline');
  assertExact(before.learningQuestions, 'be8701e58bdefb170b879c34b358ecce295d0ed8087b9545f14aa54ca9d82b5a', 'All original rotated questions');
  assert.deepEqual(curriculum.learningQuestions.filter(value => value.id !== newQuestionId), before.learningQuestions);
  assert.deepEqual(before.learningCounts, { modules: 198, lessons: 908, questions: 2797 });
  assert.deepEqual(curriculum.learningCounts, { modules: 198, lessons: 909, questions: 2798 });
  assert.deepEqual(curriculum.learningModules.filter(value => value.id !== addition.courseId), before.learningModules.filter(value => value.id !== addition.courseId));
  assert.ok(curriculum.getLearningModule('wissen-ausbau-oekologie-blattfunktion-2026').lessons.some(value => value.id === 'blattabwurf'));
  assert.equal(raw.reviewedOn, '2026-10-16'); assert.equal(course.reviewedOn, '2026-10-16');
  assert.deepEqual(course.lessons.slice(0, -1), before.getLearningModule(addition.courseId).lessons);
  assert.deepEqual(course.questions.slice(0, -1), before.getLearningModule(addition.courseId).questions);
  assert.deepEqual(course.sources.slice(0, -3), before.getLearningModule(addition.courseId).sources);
});

test('All1805 complete normal and practice cards and all116 starter objects preserve exact content and relative order', () => {
  const previous = old('lib/learning-flashcards.js').getFlashcards();
  const practice = tools.getFlashcardExport(null, { withChoices: true }).cards;
  const previousPractice = old('lib/learning-flashcards.js').getFlashcardExport(null, { withChoices: true }).cards;
  assert.equal(previous.length, 1805); assert.equal(cards.length, 1806);
  assertExact(previous, '1a2501987890304b4b60eb8289dca421ca24bcec3057397432a7c930ed00d883', 'Published complete cards');
  assertExact(previousPractice, '2c3bc567ac4ada32f79dcb2e3742cb834cc5c47099c90e80ce81782f0d0aa59a', 'Published practice choices');
  assert.deepEqual(stripMedullaCards(cards), previous);
  assert.deepEqual(stripMedullaCards(practice, { withChoices: true }), previousPractice);
  assert.deepEqual(cards.slice(0, 116), previous.slice(0, 116));
  assert.deepEqual(practice.slice(0, 116), previousPractice.slice(0, 116));
  assertExact(cards.slice(0, 116), '54163a2927f5c3f0e57c2075cea70bd26fe05c4b999620a8f82be93ffd7e2ef9', 'All116 starter objects');
  assertExact(practice.slice(0, 116), '280dec28dbae35de20868fc0f4bbc4a86dd11d6c50387c0e74a17ecd6e93bd04', 'All116 original starter choices');
});

test('The sixth121-word lesson immediately states the hen model, reserve route and species limits with one own paper exercise', () => {
  assert.deepEqual([course.lessons.length, course.questions.length, course.sources.length], [6, 34, 17]);
  assert.equal(lesson.id, addition.lessonId); assert.equal(lesson.title, 'Calcium fürs Ei');
  assert.equal(lesson.reviewedOn, addition.date); assert.equal(lesson.flashcardExpansion, true);
  assert.equal(lesson.paragraphs.join(' ').split(/\s+/).length, 121);
  assert.match(lesson.paragraphs[0], /^Beim Huhn als Lehrmodell bildet sich vor und während der Legephase/);
  for (const text of ['rasch verfügbarer Calciumspeicher', 'über das Blut zur Schalendrüse', 'verschiedene Stationen']) assert.ok(lesson.paragraphs[0].includes(text));
  assert.match(lesson.paragraphs[1], /selbst Knochengewebe, nicht einfach weiches Knochenmark und keine luftgefüllte Höhle/);
  assert.match(lesson.paragraphs[2], /nicht auf alle Wildvögel gleich übertragen/);
  assert.match(lesson.paragraphs[2], /weder gleiche Mengen noch gleiche Knochenorte/);
  assert.match(lesson.exercise, /^Eigene Papierübung:/); assert.match(lesson.exercise, /Speicher, Transport und Bildungsort/);
  assert.doesNotMatch(lesson.paragraphs.join(' '), /\d|nachts|Stunden|Prozent|Therapie|Fütterung/i);
  assert.equal(lesson.image, undefined); assert.equal(lesson.diagram, undefined); assert.equal(lesson.video, undefined);
  assertExact(lesson, expectedHashes.preparedLesson, 'Exact independently approved lesson');
});

test('Actual dual source review is narrow, new sources never broaden old lessons and all old dates remain exact', () => {
  const review = load('data/reviews/medullary-bone-learning-2026-12-06.json');
  assert.equal(review.baselineCommit, baselineCommit); assert.equal(review.reviewedOn, addition.date);
  assert.equal(review.approvedCandidateSha256, '94c7ee391c3090fedbbc54d41c4cda910da272c12053d77ae86a2a9daee16059');
  assert.equal(review.independentReview.rootReadExactSourcesAndWords, true); assert.equal(review.independentReview.reviewerReadExactSourcesAndWords, true);
  assert.equal(review.wordCount, 121); assert.equal(review.claims.length, 4);
  assert.deepEqual(review.sources.map(value => value.url), addition.urls);
  assert.ok(review.sources.every(value => value.actuallyRead && value.sections && value.supports && value.exclude && value.readOn === addition.date));
  assert.match(review.sourceLimits, /fünf Femora/); assert.match(review.sourceLimits, /keine dritte Originalmessreihe/);
  assert.equal(review.media.newPhotosVideosOrCopiedFigures, false); assert.equal(review.media.newDiagramAsset, false);
  assert.equal(lesson.evidence.length, 4);
  assert.deepEqual(course.sources.slice(-3).map(value => value.url), addition.urls);
  assert.ok(course.sources.slice(-3).every(value => value.checkedOn === addition.date && JSON.stringify(value.lessonIds) === '["medulla"]'));
  const prior = before.getLearningModule(addition.courseId);
  for (const previous of prior.lessons) {
    assert.deepEqual(course.lessons.find(value => value.id === previous.id), previous);
    const applicable = source => !source.lessonIds || source.lessonIds.includes(previous.id);
    assert.deepEqual(course.sources.filter(applicable), prior.sources.filter(applicable));
  }
});

test('One own four-answer question generates one exact dated card and one shared quiz entry per CH/AT/DE', () => {
  const selected = course.questions.filter(value => value.lessonId === addition.lessonId);
  assert.equal(selected.length, 1); const [question] = selected;
  assert.equal(question.id, newQuestionId); assert.equal(question.answers.length, 4); assert.equal(new Set(question.answers.map(value => value.text)).size, 4); assert.equal(question.correct.length, 1);
  assert.equal(curriculum.learningQuestions.filter(value => value.q === question.q).length, 1);
  assert.equal(cards.filter(value => value.id === newCardId || value.moduleId === addition.courseId && value.lessonId === addition.lessonId).length, 1);
  assert.equal(card.question, question.q); assert.equal(card.answer, question.answers.find(value => question.correct.includes(value.id)).text);
  assert.equal(card.explanation, question.explain); assert.equal(card.reviewedOn, addition.date); assert.equal(card.sourceScope, 'lesson');
  assert.deepEqual(card.sources.map(value => value.url), addition.urls);
  assert.equal(card.courseHref, `/kurse/${addition.courseId}#lesson-${addition.lessonId}`); assert.equal(card.learningHref, card.courseHref);
  const all = load('data/questions-full.js').QUESTIONS, { quizLearningPool } = load('lib/quiz-learning-scope.js');
  for (const country of ['CH', 'AT', 'DE']) assert.equal(quizLearningPool(all, { country, topic: 'Wildkunde' }).filter(value => value.id === newQuestionId).length, 1);
});

test('Existing course/category/search/daily reading and digital/print selections connect the same complete lesson', () => {
  const props = load('pages/kurse/[slug].js').getStaticProps({ params: { slug: addition.courseId } }).props;
  assert.deepEqual(props.module.lessons.at(-1), lesson); assert.equal(props.flashcards.lessons[addition.lessonId], 1); assert.equal(props.lessonPhotos[addition.lessonId], undefined);
  assert.deepEqual(load('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId), old('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId));
  const result = load('lib/learning-search.js').searchLearning({ query: 'medullärer Knochen', type: 'course' }).results.find(value => value.id === `course:${addition.courseId}`);
  assert.ok(result); assert.equal(result.href, card.courseHref); assert.equal(Object.hasOwn(result, 'correct'), false);
  const overview = load('lib/learning-overview-server.js').getLearningOverviewData('wildkunde');
  assert.ok(overview.modules.find(value => value.id === addition.courseId).topics.some(value => value.href === card.courseHref));
  const daily = load('lib/daily-review-pool.js').getDailyReviewPool().find(value => value.id === newQuestionId);
  assert.ok(daily); assert.deepEqual(daily.reading.paragraphs, lesson.paragraphs); assert.equal(daily.reading.exercise, lesson.exercise);
  assert.deepEqual(daily.sources.map(value => value.url), addition.urls);
  const deck = tools.getFlashcardExport({ courseId: addition.courseId, lessonId: addition.lessonId }, { withChoices: true });
  assert.equal(deck.cards.length, 1); assert.equal(deck.cards[0].choices.length, 4); assert.equal(deck.selection.returnHref, card.courseHref);
  assert.deepEqual(load('pages/lernen/lernkarten-drucken.js').getPrintSourceIndex([card]).sourceList.map(value => value.url), addition.urls);
});

test('Protected cards API and actual print component preserve exact choice payload, answer, source scope and actual lesson date', async () => {
  const route = createLoader({ '../../../../lib/account-access': { getSignedAccountAccess: async () => ({ paid: true }) } })('app/api/lernen/lernkarten/route.js');
  const response = await route.GET(new Request(`https://isolated.invalid/api/lernen/lernkarten?kurs=${addition.courseId}&lektion=${addition.lessonId}&choices=1`));
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.equal(response.headers.get('vary'), 'Cookie');
  const deck = load('lib/flashcard-payload.js').unpackFlashcards(await response.json());
  assert.equal(deck.cards.length, 1);
  assert.deepEqual(deck.cards[0], tools.getFlashcardExport({ courseId: addition.courseId, lessonId: addition.lessonId }, { withChoices: true }).cards[0]);
  const Print = createLoader({ 'next/router': { useRouter: () => ({ isReady: true, query: {} }) },
    '../../components/useFlashcardDeck': { __esModule: true, default: () => ({ ...deck, incomplete: false }) },
    '../../components/LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) },
    '../../components/PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} } })('pages/lernen/lernkarten-drucken.js').default;
  const html = renderToStaticMarkup(React.createElement(Print)), boundary = html.indexOf('id="lernkarten-quellen"');
  assert.ok(boundary > 0); assert.ok(html.indexOf(card.answer) < boundary); assert.ok(html.indexOf(card.explanation) < boundary);
  assert.ok(addition.urls.every(url => html.slice(boundary).includes(url))); assert.match(html, /Stand der Ausgangslektion: 6\.12\.2026/);
});

test('A signed isolated expiring offline pack preserves every old/new lesson and renders new full text before closed sources', () => {
  const saved = process.env.JL_SESSION_SECRET; process.env.JL_SESSION_SECRET = 'isolated-medulla-test-only';
  try {
    const now = Date.parse('2026-12-06T18:00:00Z');
    const pack = load('lib/offline-learning-server.js').createOfflinePack({ courseIds: [addition.courseId], sounds: false }, { email: 'medulla-fixture@example.invalid', paidUntil: '2026-12-08T18:00:00Z' }, now);
    const validate = load('lib/offline-learning.js').validateOfflinePack;
    assert.equal(validate(pack, now), true); assert.equal(validate(pack, pack.expiresAt), false);
    assert.deepEqual(pack.courses[0].lessons, course.lessons); assert.deepEqual(pack.courses[0].questions, course.questions);
    assert.equal(pack.courses[0].reviewedOn, '2026-10-16');
    const filename = path.join(root, 'components/OfflineLearning.js'), source = fs.readFileSync(filename, 'utf8') + '\nexport { OfflineCourse };';
    const { code } = local('next/dist/build/swc').transformSync(source, { filename, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
    let cursor = 0;
    const hooks = { ...React, useState(initial) { return [cursor++ === 1 ? 5 : typeof initial === 'function' ? initial() : initial, () => {}]; }, useRef(initial) { return { current: initial }; }, useEffect() {} };
    const child = createLoader({ react: hooks }), module = { exports: {} };
    new Function('require', 'module', 'exports', code)(id => id === 'react' ? hooks : id.endsWith('.module.css') ? { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) } : id.startsWith('.') ? child(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id), module, module.exports);
    const html = renderToStaticMarkup(React.createElement(module.exports.OfflineCourse, { course: pack.courses[0], expiresAt: pack.expiresAt, onExpired() {} }));
    for (const paragraph of lesson.paragraphs) assert.ok(html.includes(paragraph) && html.indexOf(paragraph) < html.indexOf('Quellen und Prüfstand'));
    const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), dom = new JSDOM(html);
    try {
      const sources = [...dom.window.document.querySelectorAll('details')].find(value => value.querySelector('summary')?.textContent === 'Quellen und Prüfstand');
      assert.ok(sources); assert.equal(sources.open, false);
      const urls = [...sources.querySelectorAll('a[href]')].map(value => value.getAttribute('href')); assert.ok(addition.urls.every(url => urls.includes(url)));
    } finally { dom.window.close(); }
  } finally { if (saved === undefined) delete process.env.JL_SESSION_SECRET; else process.env.JL_SESSION_SECRET = saved; }
});

test('Only exact named new objects can be projected; reordered, orphaned, changed or unrelated material never disappears', () => {
  for (const mutate of [value => value.lessons.push({ id: 'other' }), value => value.lessons.reverse(), value => value.lessons.push(structuredClone(lesson)), value => { value.lessons.at(-1).paragraphs[0] += ' drift'; }, value => { value.lessons.at(-1).reviewedOn = '2026-10-16'; }, value => { value.questions.at(-1).answers.reverse(); }, value => { value.questions.at(-1).explain += ' drift'; }, value => { value.sources.at(-1).lessonIds = ['eiaufbau']; }, value => value.sources.reverse(), value => value.lessons.pop()]) {
    const changed = structuredClone(course); mutate(changed); assert.throws(() => stripMedullaCourse(changed));
  }
  const changedOld = structuredClone(course); changedOld.lessons[0].paragraphs[0] += ' old drift';
  assert.notDeepEqual(stripMedullaCourse(changedOld), before.getLearningModule(addition.courseId));
  for (const mutate of [value => { value.evidence.at(-1).claims[0].claim += ' drift'; }, value => value.evidence.reverse(), value => value.modules.find(item => item.id === addition.courseId).lessons.pop()]) { const changed = structuredClone(raw); mutate(changed); assert.throws(() => stripMedullaDataset(changed)); }
  for (const mutate of [value => { value.answer += ' drift'; }, value => { value.id += '-renamed'; }, value => { value.lessonId = 'eiaufbau'; }]) { const altered = structuredClone(cards); mutate(altered.find(value => value.id === newCardId)); assert.throws(() => stripMedullaCards(altered)); }
  const alteredPractice = tools.getFlashcardExport(null, { withChoices: true }).cards.map(value => structuredClone(value)); alteredPractice.find(value => value.id === newCardId).choices.reverse();
  assert.throws(() => stripMedullaCards(alteredPractice, { withChoices: true }));
  assert.equal(stripMedullaCourse(before.getLearningModule(addition.courseId)), before.getLearningModule(addition.courseId));
});

test('Historical compatibility is explicit and identical for imports/direct JSON while the normal loader retains the new full lesson', () => {
  const historical = createMedullaHistoricalLoader(createProjectLoader, beechBaselineFixture()), oldRaw = historical(dataFile);
  assert.deepEqual(oldRaw, old(dataFile));
  assert.deepEqual(historical('lib/learning-curriculum.js').learningModules, before.learningModules);
  assert.deepEqual(createLoader(medullaBaselineFixture())('lib/learning-curriculum.js').learningModules, before.learningModules);
  assert.equal(load('lib/learning-curriculum.js').getLearningModule(addition.courseId).lessons.length, 6);
});

test('Actual mounted course quiz offers four blind choices and reveals feedback only after each correct or incorrect choice', async () => {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), { createRoot } = local('react-dom/client');
  const question = course.questions.find(value => value.id === newQuestionId);
  for (const option of question.answers) {
    const address = `/kurse/${addition.courseId}#lesson-${addition.lessonId}`, dom = new JSDOM('<div id="root"></div>', { url: `https://isolated.invalid${address}`, pretendToBeVisual: true });
    const saved = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {}; dom.window.scrollTo = () => {};
    const router = { isReady: true, query: {}, asPath: address }, link = ({ href, children, prefetch, scroll, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children);
    const native = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: link }, 'next/image': image,
      './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) }, './PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} }, './ExamProfileSummary': { __esModule: true, default: () => null }, '../hooks/useCourseProgress': { __esModule: true, default: () => ({}) }, './CourseProgressNotice': { __esModule: true, default: () => null }, '../hooks/useSelectionPageStart': { __esModule: true, default: () => ({ focusSelection() {}, cancelSelectionFocus() {} }) }, '../lib/daily-review': { REVIEW_STORAGE_KEY: 'isolated-medulla-only', recordReviewAnswer() {} } });
    let ui;
    try {
      ui = createRoot(dom.window.document.getElementById('root')); await React.act(async () => ui.render(React.createElement(native('components/LearningCourse.js').default, { module: course, flashcards: tools.getFlashcardLessonSummary(addition.courseId) })));
      const doc = dom.window.document, practice = doc.querySelector('[data-course-lesson-practice]'); assert.equal(practice.dataset.courseLessonPractice, addition.lessonId); assert.equal(doc.getElementById('quellen').open, false);
      await React.act(async () => practice.click()); const panel = doc.getElementById('wissenscheck'); assert.equal(panel.open, true); assert.equal(doc.getElementById('current-question').textContent, question.q);
      const choices = [...panel.querySelectorAll('[role="group"] button')]; assert.equal(choices.length, 4); assert.equal(panel.querySelector('[role="status"]'), null); assert.equal(panel.textContent.includes(question.explain), false); assert.equal(choices.some(value => value.textContent.includes('Richtige Antwort')), false);
      await React.act(async () => choices.find(value => value.textContent === option.text).click()); assert.ok(panel.querySelector('[role="status"]').textContent.includes(question.explain));
      assert.equal([...panel.querySelectorAll('[role="group"] button')].every(value => value.disabled), true); assert.equal([...panel.querySelectorAll('[role="group"] button')].filter(value => value.textContent.includes('Richtige Antwort')).length, 1);
      const sources = doc.getElementById('quellen'); assert.equal(sources.open, false);
      const urls = [...sources.querySelectorAll('a[href]')].map(value => value.getAttribute('href')); assert.ok(addition.urls.every(url => urls.includes(url)));
      for (const paragraph of lesson.paragraphs) { const node = [...doc.querySelectorAll('p')].find(value => value.textContent === paragraph); assert.ok(node); assert.ok(node.compareDocumentPosition(sources) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING); }
    } finally { if (ui) await React.act(async () => ui.unmount()); dom.window.close(); for (const [key, value] of saved) if (value) Object.defineProperty(globalThis, key, value); else delete globalThis[key]; }
  }
});

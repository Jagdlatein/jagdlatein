// Whole-object preservation and actual reader/quiz/export integration.
// Scientific source reading has separate evidence. No network, accounts or device.
const { owlCombBaselineFixture } = require('./helpers/owl-comb-addition-dec12.cjs');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const { addition, newQuestionId, newCardId, expectedHashes, assertExact, stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards, frankiaBaselineFixture } = require('./helpers/black-alder-frankia-addition-dec12.cjs');
const baseline = '46ebf372db39d434e42c4ad7765edfc4a5841ad7';
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const image = ({ priority, fill, ...props }) => React.createElement('img', props);
const load = createLoader(owlCombBaselineFixture({ 'next/image': image }));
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
const cardUrls = [...addition.urls];

test('Only the exact Frankia append changes the raw dataset; all 198 full ordered courses and old dates remain exact', () => {
  const file = 'data/learning-expansion-ecology-2026-10-16.json';
  assert.deepEqual(stripFrankiaDataset(load(file)), old(file));
  assert.deepEqual(curriculum.learningModules.map(stripFrankiaCourse), before.learningModules);
  assert.deepEqual(createLoader(frankiaBaselineFixture())('lib/learning-curriculum.js').learningModules, before.learningModules);
  assert.deepEqual(before.learningCounts, { modules:198, lessons:910, questions:2799 });
  assert.deepEqual(curriculum.learningCounts, { modules:198, lessons:911, questions:2800 });
  const previous=before.getLearningModule(addition.courseId);
  assert.deepEqual(course.lessons.slice(0,-1),previous.lessons); assert.equal(previous.lessons.length,4);
  assert.deepEqual(course.questions.slice(0,-1),previous.questions); assert.equal(previous.questions.length,32);
  assert.deepEqual(course.sources.slice(0,-3),previous.sources); assert.equal(previous.sources.length,9);
  assert.equal(course.reviewedOn,'2026-10-16'); assert.equal(load(file).reviewedOn,'2026-10-16'); assert.equal(lesson.reviewedOn,addition.date);
});

test('The 123-word lesson keeps the narrow Frankia basis separate from the expressly attributed single-study limit', () => {
  assert.equal(lesson.id,addition.lessonId); assert.equal(lesson.flashcardExpansion,true);
  const text=lesson.paragraphs.join(' '); assert.equal(text.split(/\s+/).length,123);
  for(const term of ['Alnus glutinosa','Frankia','Luftstickstoff N2','Rhizobien','keine feste Fixierungsmenge','Originalversuch von Nickel und Kollegen','kontrollierten Bedingungen','keine allgemeine Mengenangabe für jedes Revier','keine Düngungs- oder Bewirtschaftungsempfehlung']) assert.ok(text.includes(term),term);
  assert.doesNotMatch(text,/immer ausreichend|kg|Prozent|Mykorrhiza|Replikation|alle Erlen/);
  assert.equal(lesson.diagram,undefined); assert.equal(lesson.image,undefined); assert.ok(lesson.exercise&&lesson.takeaway);
  assert.equal(lesson.evidence.length,1);
  assert.equal(lesson.evidence[0].claim,'Die Schwarzerle (Alnus glutinosa) kann mit Bakterien der Gattung Frankia stickstofffixierende Wurzelknöllchen bilden.');
  assert.deepEqual(lesson.evidence[0].sources.map(value=>value.url),cardUrls);
});

test('Three read sources are scoped only to the new lesson; the review does not inflate the single original experiment', () => {
  const sources=course.sources.slice(-3),review=load('data/reviews/black-alder-frankia-learning-2026-12-12.json');
  assert.deepEqual(sources.map(value=>value.url),addition.urls); assert.equal(new Set(sources.map(value=>value.organization)).size,3);
  assert.ok(sources.every(value=>value.checkedOn===addition.date&&JSON.stringify(value.lessonIds)===JSON.stringify([addition.lessonId])));
  for(const prior of course.lessons.slice(0,-1)) assert.deepEqual(course.sources.filter(value=>!value.lessonIds||value.lessonIds.includes(prior.id)),before.getLearningModule(addition.courseId).sources.filter(value=>!value.lessonIds||value.lessonIds.includes(prior.id)));
  assert.equal(review.baselineCommit,baseline); assert.equal(review.reviewedOn,addition.date); assert.equal(review.wordCount,123);
  assert.deepEqual(review.sources.map(value=>value.url),addition.urls); assert.equal(review.chatEvidence.length,1);
  assert.ok(review.sources.every(value=>value.actuallyRead&&value.supports&&value.exclude));
  assert.equal(review.claims[2].sourceUrls.length,1); assert.deepEqual(review.claims[2].sourceUrls,[addition.urls[0]]);
  assert.match(review.claims[2].role,/kein eigenständiger Mehrquellen-Chatclaim/); assert.match(review.sourceLimits,/nicht als unabhängige experimentelle Replikation/);
  assert.equal(review.media.newPhotosVideosOrCopiedFigures,false); assert.equal(review.media.newDiagram,false);
  assert.ok(review.sources[1].title.includes('V1.0.1 / 08.01.2024')); assert.ok(review.sources[1].url.includes('1.0.1_binder'));
});

test('Exactly one original four-choice question derives one dated card; all 1807 old cards and 116 starters remain full-object exact and ordered', () => {
  const previous = old('lib/learning-flashcards.js').getFlashcards(); assert.equal(previous.length, 1807); assert.equal(cards.length, 1808);
  assert.deepEqual(stripFrankiaCards(cards), previous); assert.deepEqual(cards.slice(0, 116), previous.slice(0, 116));
  const question = course.questions.at(-1); assert.equal(question.id, newQuestionId); assert.equal(question.answers.length, 4);
  assert.equal(new Set(question.answers.map(value => value.text)).size, 4); assert.equal(question.correct.length, 1);
  assert.equal(card.question, question.q); assert.equal(card.answer, question.answers.find(value => question.correct.includes(value.id)).text); assert.equal(card.explanation, question.explain);
  assert.equal(card.reviewedOn, addition.date); assert.equal(card.sourceScope, 'lesson'); assert.deepEqual(card.sources.map(value => value.url), cardUrls);
  const raw = load('data/learning-expansion-ecology-2026-10-16.json').modules.find(value => value.id === addition.courseId).questions.at(-1);
  assert.equal(raw.answer, 1); assert.equal(Object.hasOwn(raw, 'correct'), false); assert.equal(before.learningModules.flatMap(value => value.questions).some(value => value.q === question.q), false);
  const all = load('data/questions-full.js').QUESTIONS, { quizLearningPool } = load('lib/quiz-learning-scope.js');
  for (const country of ['CH', 'AT', 'DE']) assert.equal(quizLearningPool(all, { country, topic: course.topic }).filter(value => value.id === newQuestionId).length, 1);
});

test('Existing category, course, search, daily reading and digital/print exports resolve the same complete new lesson', () => {
  const props = load('pages/kurse/[slug].js').getStaticProps({ params: { slug: addition.courseId } }).props;
  assert.deepEqual(props.module.lessons.at(-1), lesson); assert.equal(props.flashcards.lessons[addition.lessonId], 1); assert.equal(props.lessonPhotos[addition.lessonId], undefined);
  assert.deepEqual(load('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId), old('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId));
  const overview = load('lib/learning-overview-server.js').getLearningOverviewData('landwirtschaft-lebensraeume'); assert.ok(overview.modules.find(value => value.id === addition.courseId).topics.some(value => value.href === card.learningHref));
  const result = load('lib/learning-search.js').searchLearning({ query: 'Schwarzerle Frankia', type: 'course' }).results.find(value => value.id === `course:${addition.courseId}`); assert.ok(result); assert.equal(result.href, card.learningHref); assert.equal(Object.hasOwn(result, 'correct'), false);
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
  const saved = process.env.JL_SESSION_SECRET; process.env.JL_SESSION_SECRET = 'isolated-frankia-append-test-only';
  try {
    const now = Date.parse('2026-12-12T11:00:00Z'), pack = load('lib/offline-learning-server.js').createOfflinePack({ courseIds: [addition.courseId], sounds: false }, { email: 'frankia-fixture@example.invalid', paidUntil: '2026-12-14T12:00:00Z' }, now);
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

test('Named-append guards reject raw and prepared drift, orphans, extra append objects and falsely broadened evidence', () => {
  for(const input of [course,load('data/learning-expansion-ecology-2026-10-16.json').modules.find(value=>value.id===addition.courseId)]) {
    for(const mutate of [value=>value.lessons.push({id:'other'}),value=>{value.lessons.at(-1).paragraphs[0]+=' drift';},value=>{value.lessons.at(-1).reviewedOn='2026-10-16';},value=>{const q=value.questions.at(-1);if(q.answers)q.answers.reverse();else q.options.reverse();},value=>{value.questions.at(-1).explain+=' drift';},value=>{value.sources.at(-1).lessonIds=['symbiose'];},value=>{value.sources.at(-1).label+=' drift';}]) { const changed=structuredClone(input);mutate(changed);assert.throws(()=>stripFrankiaCourse(changed)); }
  }
  const changed=structuredClone(course);changed.lessons[0].paragraphs[0]+=' unapproved old text';assert.notDeepEqual(stripFrankiaCourse(changed),before.getLearningModule(addition.courseId));
  for(const mutate of [value=>{value.evidence.at(-1).claims[0].claim+=' unsupported amount';},value=>value.evidence.push({moduleId:'other'}),value=>value.modules.find(item=>item.id===addition.courseId).lessons.pop()]) {const data=structuredClone(load('data/learning-expansion-ecology-2026-10-16.json'));mutate(data);assert.throws(()=>stripFrankiaDataset(data));}
  const altered=structuredClone(cards);altered.find(value=>value.id===newCardId).answer+=' drift';assert.throws(()=>stripFrankiaCards(altered));
  const orphan=structuredClone(before.getLearningModule(addition.courseId));orphan.questions.push(course.questions.at(-1));assert.throws(()=>stripFrankiaCourse(orphan));
  assert.equal(stripFrankiaCourse(before.getLearningModule(addition.courseId)),before.getLearningModule(addition.courseId));assertExact(lesson,expectedHashes.preparedLesson,'Frozen prepared lesson');
});

test('Actual chat returns only the multiply supported Frankia basis and does not cite the experimental limit as three-source evidence', () => {
  const chat=load('lib/jagdlatein-chat-learning.js');
  const result=chat.answerJagdlateinLearningQuestion('Schwarzerle Frankia');
  assert.equal(result.kind,'lesson');assert.equal(result.text,lesson.evidence[0].claim);
  assert.equal(result.links[0].href,card.learningHref);assert.deepEqual(result.links.slice(1).map(value=>value.href),cardUrls);
  assert.doesNotMatch(result.text,/Population|Bedingung|Menge|Nickel/);
  const experimental=chat.answerJagdlateinLearningQuestion('Schwarzerle Population Fixierungsmenge');
  assert.equal(experimental.kind,'clarify'); assert.doesNotMatch(experimental.text,/Populationen.*Leistung|feste Fixierungsmenge/);
});

test('The mounted native course quiz offers four blind choices and reveals feedback only after each of four answer paths', async () => {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), { createRoot } = local('react-dom/client'), question = course.questions.at(-1);
  for (const option of question.answers) {
    const address = `/kurse/${addition.courseId}#lesson-${addition.lessonId}`, dom = new JSDOM('<div id="root"></div>', { url: `https://isolated.invalid${address}`, pretendToBeVisual: true });
    const saved = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {}; dom.window.scrollTo = () => {};
    const router = { isReady: true, query: {}, asPath: address }, link = ({ href, children, prefetch, scroll, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children);
    const native = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: link }, 'next/image': image, './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) }, './PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} }, './ExamProfileSummary': { __esModule: true, default: () => null }, '../hooks/useCourseProgress': { __esModule: true, default: () => ({}) }, './CourseProgressNotice': { __esModule: true, default: () => null }, '../hooks/useSelectionPageStart': { __esModule: true, default: () => ({ focusSelection() {}, cancelSelectionFocus() {} }) }, '../lib/daily-review': { REVIEW_STORAGE_KEY: 'isolated-frankia-only', recordReviewAnswer() {} } });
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


test('Historical compatibility delegates through the pinned Frankia appendix while retaining every entire old helper and test assertion', () => {
  const helperFile='scripts/helpers/beech-sun-shade-addition-dec12.cjs',testFile='scripts/test-beech-sun-shade-learning-dec12.cjs';
  const original=file=>execFileSync('git',['show',baseline+':'+file],{cwd:root,encoding:'utf8'}).replace(/\r\n/g,'\n');
  let helper=fs.readFileSync(path.join(root,helperFile),'utf8').replace(/\r\n/g,'\n');
  helper=helper.replace("const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');\n",'').replace("  overrides = owlCombBaselineFixture(overrides);\n",'');
  helper=helper.replace("const { stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards } = require('./black-alder-frankia-addition-dec12.cjs');\n",'');
  for(const [name,input] of [['stripFrankiaCourse','course'],['stripFrankiaDataset','data'],['stripFrankiaCards','cards']]) helper=helper.replace('  '+input+' = '+name+'('+input+');\n','');
  assert.equal(helper,original(helperFile));
  const historical=fs.readFileSync(path.join(root,testFile),'utf8').replace(/\r\n/g,'\n').replace("const { frankiaBaselineFixture } = require('./helpers/black-alder-frankia-addition-dec12.cjs');\n",'').replace("const load = createLoader(frankiaBaselineFixture({ 'next/image': image }));","const load = createLoader({ 'next/image': image });");
  assert.equal(historical,original(testFile));
  const guarded=require('./helpers/beech-sun-shade-addition-dec12.cjs'),oldGuarded=old(helperFile),file='data/learning-expansion-ecology-2026-10-16.json';
  assert.deepEqual(guarded.stripBeechDataset(load(file)),oldGuarded.stripBeechDataset(old(file)));
  const beechId='wissen-ausbau-oekologie-blattfunktion-2026';
  for(const mutate of [value=>{value.modules.find(item=>item.id===beechId).lessons.at(-1).paragraphs[0]+=' old pin drift';},value=>{value.evidence.find(item=>item.moduleId===beechId&&item.lessonId==='sonnen-schattenblaetter').claims[0].claim+=' drift';},value=>{value.modules.find(item=>item.id===addition.courseId).questions.at(-1).answer=0;}]) {const changed=structuredClone(load(file));mutate(changed);assert.throws(()=>guarded.stripBeechDataset(changed));}
});

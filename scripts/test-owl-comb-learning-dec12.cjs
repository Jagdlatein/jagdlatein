// Whole-object preservation and actual reader/quiz/export integration.
// Scientific source reading has separate evidence. No network, accounts or device.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createLoader, root, local } = require('./helpers/project-module.cjs');
const { addition, newQuestionId, newCardId, expectedHashes, assertExact, stripOwlCombCourse, stripOwlCombDataset, stripOwlCombCards, owlCombBaselineFixture } = require('./helpers/owl-comb-addition-dec12.cjs');
const baseline = 'd61cac106fda579f89c1f2848b03be51a173830c';
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const image = ({ priority, fill, ...props }) => React.createElement('img', props);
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
const load = createLoader({ 'next/image': image, '../data/learning-expansion-afternoon-2026-10-16.json': old('data/learning-expansion-afternoon-2026-10-16.json') });
const curriculum = load('lib/learning-curriculum.js'), course = curriculum.getLearningModule(addition.courseId), lesson = course.lessons.at(-1);
const tools = load('lib/learning-flashcards.js'), cards = tools.getFlashcards(), card = cards.find(value => value.id === newCardId);
const cardUrls = [...addition.urls];


test('Only the exact Owl-comb append changes the raw dataset; all 198 ordered full courses and old dates remain exact', () => {
  const file='data/learning-expansion-wildlife-dogs-2026-10-16.json';
  assert.deepEqual(stripOwlCombDataset(load(file)),old(file));
  assert.deepEqual(curriculum.learningModules.map(stripOwlCombCourse),before.learningModules);
  assert.deepEqual(createLoader(owlCombBaselineFixture())('lib/learning-curriculum.js').learningModules,before.learningModules);
  assert.deepEqual(before.learningCounts,{modules:198,lessons:911,questions:2800});
  assert.deepEqual(curriculum.learningCounts,{modules:198,lessons:912,questions:2801});
  const previous=before.getLearningModule(addition.courseId);
  assert.deepEqual(course.lessons.slice(0,-1),previous.lessons);assert.equal(previous.lessons.length,11);
  assert.deepEqual(course.questions.slice(0,-1),previous.questions);assert.equal(previous.questions.length,27);
  assert.deepEqual(course.sources.slice(0,-3),previous.sources);assert.equal(previous.sources.length,17);
  assert.equal(course.reviewedOn,'2026-10-16');assert.equal(load(file).reviewedOn,'2026-10-16');assert.equal(lesson.reviewedOn,addition.date);
});

test('The 112-word anatomy lesson keeps the individual experimental boundary visible and separate from morphology', () => {
  assert.equal(lesson.id,addition.lessonId);assert.equal(lesson.flashcardExpansion,true);
  const text=lesson.paragraphs.join(' ');assert.equal(text.split(/\s+/).length,112);
  for(const term of ['amerikanischen Schleiereulen','Federäste','Aussenfahne','nach oben biegen','fransigen Hinterrändern','samtigen Federoberfläche','Geyer und Kollegen','präparierte Schleiereulenflügel','kleinen geräuschmindernden Kammbeitrag','stark angestellten Flügeln','nicht in allen Vergleichen gleich','weder völlige Lautlosigkeit','feste Wirkung für jede Art und Flugsituation'])assert.ok(text.includes(term),term);
  assert.doesNotMatch(text,/dB|Prozent|Replikation|geräuschlose Jagd|alle Eulen fliegen/);
  assert.equal(lesson.diagram,undefined);assert.equal(lesson.image,undefined);assert.ok(lesson.exercise&&lesson.takeaway);
  assert.equal(lesson.evidence.length,2);
  assert.equal(lesson.evidence[0].claim,'Die Kammstrukturen an der Flügelvorderkante der Schleiereule werden von Federästen gebildet.');
  assert.deepEqual(lesson.evidence[0].sources.map(value=>value.url),addition.urls.slice(0,2));
  assert.deepEqual(lesson.evidence[1].sources.map(value=>value.url),addition.urls.slice(1));
});

test('Three actually read sources remain scoped to the new lesson and do not inflate the one acoustic experiment', () => {
  const sources=course.sources.slice(-3),review=load('data/reviews/owl-comb-learning-2026-12-12.json');
  assert.deepEqual(sources.map(value=>value.url),addition.urls);assert.equal(new Set(sources.map(value=>value.organization)).size,3);
  assert.ok(sources.every(value=>value.checkedOn===addition.date&&JSON.stringify(value.lessonIds)===JSON.stringify([addition.lessonId])));
  for(const prior of course.lessons.slice(0,-1))assert.deepEqual(course.sources.filter(value=>!value.lessonIds||value.lessonIds.includes(prior.id)),before.getLearningModule(addition.courseId).sources.filter(value=>!value.lessonIds||value.lessonIds.includes(prior.id)));
  assert.equal(review.baselineCommit,baseline);assert.equal(review.reviewedOn,addition.date);assert.equal(review.wordCount,112);
  assert.deepEqual(review.sources.map(value=>value.url),addition.urls);assert.equal(review.chatEvidence.length,2);
  assert.ok(review.sources.every(value=>value.actuallyRead&&value.supports&&value.exclude));
  assert.deepEqual(review.claims[2].sourceUrls,[addition.urls[1]]);assert.match(review.claims[2].role,/kein eigenständiger Mehrquellen-Chatclaim/);
  assert.match(review.sourceLimits,/keine drei unabhängigen akustischen Wiederholungen/);assert.match(review.sources[1].title,/Markus \(2016\)/);
  assert.equal(review.media.newPhotosVideosOrCopiedFigures,false);assert.equal(review.media.newDiagram,false);
});

test('Exactly one original four-choice anatomical question derives one dated card; all 1808 old cards and 116 starters remain full-object exact and ordered', () => {
  const previous = old('lib/learning-flashcards.js').getFlashcards(); assert.equal(previous.length, 1808); assert.equal(cards.length, 1809);
  assert.deepEqual(stripOwlCombCards(cards), previous); assert.deepEqual(cards.slice(0, 116), previous.slice(0, 116));
  const question = course.questions.at(-1); assert.equal(question.id, newQuestionId); assert.equal(question.answers.length, 4);
  assert.equal(new Set(question.answers.map(value => value.text)).size, 4); assert.equal(question.correct.length, 1);
  assert.equal(card.question, question.q); assert.equal(card.answer, question.answers.find(value => question.correct.includes(value.id)).text); assert.equal(card.explanation, question.explain);
  assert.equal(card.reviewedOn, addition.date); assert.equal(card.sourceScope, 'lesson'); assert.deepEqual(card.sources.map(value => value.url), cardUrls);
  const raw = load('data/learning-expansion-wildlife-dogs-2026-10-16.json').modules.find(value => value.id === addition.courseId).questions.at(-1);
  assert.equal(raw.answer, 0); assert.equal(Object.hasOwn(raw, 'correct'), false); assert.equal(before.learningModules.flatMap(value => value.questions).some(value => value.q === question.q), false);
  const all = load('data/questions-full.js').QUESTIONS, { quizLearningPool } = load('lib/quiz-learning-scope.js');
  for (const country of ['CH', 'AT', 'DE']) assert.equal(quizLearningPool(all, { country, topic: course.topic }).filter(value => value.id === newQuestionId).length, 1);
});

test('Existing category, course, search, daily reading and digital/print exports resolve the same complete new lesson', () => {
  const props = load('pages/kurse/[slug].js').getStaticProps({ params: { slug: addition.courseId } }).props;
  assert.deepEqual(props.module.lessons.at(-1), lesson); assert.equal(props.flashcards.lessons[addition.lessonId], 1); assert.equal(props.lessonPhotos[addition.lessonId], undefined);
  assert.deepEqual(load('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId), old('lib/learning-topic-tree.js').getLearningTopicLocation(addition.courseId));
  const overview = load('lib/learning-overview-server.js').getLearningOverviewData('wildkunde'); assert.ok(overview.modules.find(value => value.id === addition.courseId).topics.some(value => value.href === card.learningHref));
  const result = load('lib/learning-search.js').searchLearning({ query: 'Eulenschwingen Kamm', type: 'course' }).results.find(value => value.id === `course:${addition.courseId}`); assert.ok(result); assert.equal(result.href, card.learningHref); assert.equal(Object.hasOwn(result, 'correct'), false);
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
  const saved = process.env.JL_SESSION_SECRET; process.env.JL_SESSION_SECRET = 'isolated-owl-comb-append-test-only';
  try {
    const now = Date.parse('2026-12-12T11:00:00Z'), pack = load('lib/offline-learning-server.js').createOfflinePack({ courseIds: [addition.courseId], sounds: false }, { email: 'owl-comb-fixture@example.invalid', paidUntil: '2026-12-14T12:00:00Z' }, now);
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
  for(const input of [course,load('data/learning-expansion-wildlife-dogs-2026-10-16.json').modules.find(value=>value.id===addition.courseId)]) {
    for(const mutate of [value=>value.lessons.push({id:'other'}),value=>{value.lessons.at(-1).paragraphs[0]+=' drift';},value=>{value.lessons.at(-1).reviewedOn='2026-10-16';},value=>{const q=value.questions.at(-1);if(q.answers)q.answers.reverse();else q.options.reverse();},value=>{value.questions.at(-1).explain+=' drift';},value=>{value.sources.at(-1).lessonIds=['feinbau'];},value=>{value.sources.at(-1).label+=' drift';}]) { const changed=structuredClone(input);mutate(changed);assert.throws(()=>stripOwlCombCourse(changed)); }
  }
  const changed=structuredClone(course);changed.lessons[0].paragraphs[0]+=' unapproved old text';assert.notDeepEqual(stripOwlCombCourse(changed),before.getLearningModule(addition.courseId));
  for(const mutate of [value=>{value.evidence.at(-1).claims[0].claim+=' unsupported amount';},value=>value.evidence.push({moduleId:'other'}),value=>value.modules.find(item=>item.id===addition.courseId).lessons.pop()]) {const data=structuredClone(load('data/learning-expansion-wildlife-dogs-2026-10-16.json'));mutate(data);assert.throws(()=>stripOwlCombDataset(data));}
  const altered=structuredClone(cards);altered.find(value=>value.id===newCardId).answer+=' drift';assert.throws(()=>stripOwlCombCards(altered));
  const orphan=structuredClone(before.getLearningModule(addition.courseId));orphan.questions.push(course.questions.at(-1));assert.throws(()=>stripOwlCombCourse(orphan));
  assert.equal(stripOwlCombCourse(before.getLearningModule(addition.courseId)),before.getLearningModule(addition.courseId));assertExact(lesson,expectedHashes.preparedLesson,'Frozen prepared lesson');
});

test('Actual isolated chat retrieval returns only the specifically multi-source anatomy and leaves performance unasserted', () => {
  const chat=load('lib/jagdlatein-chat-learning.js');
  for(const [query,index]of [['Schleiereule Federäste',0],['Kammartiger Vorderrand',1]]){
    const result=chat.answerJagdlateinLearningQuestion(query);assert.equal(result.kind,'lesson');assert.equal(result.text,lesson.evidence[index].claim);
    assert.equal(result.links[0].href,card.learningHref);assert.deepEqual(result.links.slice(1).map(value=>value.href),lesson.evidence[index].sources.map(value=>value.url));
    assert.doesNotMatch(result.text,/Windkanal|kleinen geräuschmindernden|stark angestellten|zwei Präparate/);
  }
  const experimental=chat.answerJagdlateinLearningQuestion('Schleiereule Windkanal Schallminderung');
  assert.equal(experimental.kind,'clarify');assert.doesNotMatch(experimental.text,/geräuschmindernden Kammbeitrag/);
  assert.equal(chat.answerJagdlateinLearningQuestion('Vorderrand fransige Ränder samtige Oberfläche').kind,'clarify','Existing long-query clarification boundary is preserved');
});

test('The mounted native course quiz offers four blind choices and reveals feedback only after each of four answer paths', async () => {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom'), { createRoot } = local('react-dom/client'), question = course.questions.at(-1);
  for (const option of question.answers) {
    const address = `/kurse/${addition.courseId}#lesson-${addition.lessonId}`, dom = new JSDOM('<div id="root"></div>', { url: `https://isolated.invalid${address}`, pretendToBeVisual: true });
    const saved = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {}; dom.window.scrollTo = () => {};
    const router = { isReady: true, query: {}, asPath: address }, link = ({ href, children, prefetch, scroll, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children);
    const native = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: link }, 'next/image': image, './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) }, './PageMenu': { __esModule: true, default: ({ children }) => React.createElement('aside', null, children), closePageMenu() {} }, './ExamProfileSummary': { __esModule: true, default: () => null }, '../hooks/useCourseProgress': { __esModule: true, default: () => ({}) }, './CourseProgressNotice': { __esModule: true, default: () => null }, '../hooks/useSelectionPageStart': { __esModule: true, default: () => ({ focusSelection() {}, cancelSelectionFocus() {} }) }, '../lib/daily-review': { REVIEW_STORAGE_KEY: 'isolated-owl-comb-only', recordReviewAnswer() {} } });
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

test('The mounted native flashcard asks the same four-way question before revealing its solution on every answer path', async () => {
  const { JSDOM }=require(process.env.JAGDLATEIN_TEST_DOM||'jsdom'),{createRoot}=local('react-dom/client');
  const deck=tools.getFlashcardExport({courseId:addition.courseId,lessonId:addition.lessonId},{withChoices:true});
  for(const answer of deck.cards[0].choices){
    const query={kurs:addition.courseId,lektion:addition.lessonId,karte:newCardId},address='/lernen/lernkarten?'+new URLSearchParams(query),dom=new JSDOM('<div id="root"></div>',{url:'https://isolated.invalid'+address,pretendToBeVisual:true});
    const saved=new Map(['window','document','navigator','IS_REACT_ACT_ENVIRONMENT'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
    for(const[key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true}))Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    dom.window.HTMLElement.prototype.scrollIntoView=()=>{};dom.window.scrollTo=()=>{};dom.window.requestAnimationFrame=()=>0;dom.window.cancelAnimationFrame=()=>{};
    const storage=new Map();dom.window.Storage.prototype.getItem=key=>storage.get(key)||null;dom.window.Storage.prototype.setItem=(key,value)=>storage.set(key,value);
    const router={isReady:true,pathname:'/lernen/lernkarten',asPath:address,query,events:{on(){},off(){}},push:async()=>false,replace:async()=>false};
    const link=({href,children,prefetch,scroll,...props})=>React.createElement('a',{...props,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query||{})},children);
    const native=createLoader({'next/router':{useRouter:()=>router},'next/link':{__esModule:true,default:link},'next/image':image,'./LearningToolLayout':{__esModule:true,default:({children})=>React.createElement('main',null,children)},'./PageMenu':{__esModule:true,default:({children})=>React.createElement('aside',null,children),closePageMenu(){}},'../hooks/useSelectionPageStart':{__esModule:true,default:()=>({focusSelection(){},cancelSelectionFocus(){}})}});
    let ui;
    try{
      ui=createRoot(dom.window.document.getElementById('root'));await React.act(async()=>ui.render(React.createElement(native('components/LearningFlashcards.js').default,deck)));
      const doc=dom.window.document,choices=[...doc.querySelectorAll('[aria-label="Antwort wählen"] button')],solution=doc.getElementById('lernkarten-antwort');
      assert.equal(doc.getElementById('lernkarten-frage').textContent,card.question);assert.equal(choices.length,4);assert.equal(choices.every(value=>!value.disabled),true);
      assert.equal(solution.hidden,true);assert.equal(solution.textContent,'');assert.equal(choices.some(value=>value.textContent.includes('Richtige Antwort')),false);
      const choice=choices.find(value=>value.textContent===answer);assert(choice);await React.act(async()=>choice.click());
      assert.equal(solution.hidden,false);assert.ok(solution.textContent.includes(card.answer));assert.ok(solution.textContent.includes(card.explanation));
      assert.equal([...doc.querySelectorAll('[aria-label="Antwort wählen"] button')].every(value=>value.disabled),true);
      assert.equal([...doc.querySelectorAll('[aria-label="Antwort wählen"] button')].filter(value=>value.textContent.includes('Richtige Antwort')).length,1);
      const sources=[...doc.querySelectorAll('details')].find(value=>value.querySelector('summary')?.textContent==='Quellen der Ausgangslektion und Prüfstand');
      assert.ok(sources);assert.equal(sources.open,false);assert.deepEqual([...sources.querySelectorAll('a[href]')].map(value=>value.getAttribute('href')),addition.urls);
    }finally{if(ui)await React.act(async()=>ui.unmount());dom.window.close();for(const[key,value]of saved)if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}
  }
});

test('Only the exact named Owl append enters historical views; all six old files and assertions remain exact and mutations stay blocked', () => {
  const steps=[
  {
    "path": "scripts/helpers/medullary-bone-addition-dec06.cjs",
    "edits": [
      [
        "const assert = require('node:assert/strict');",
        "const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');\nconst assert = require('node:assert/strict');"
      ],
      [
        "  return { ...overrides, [afternoonKey]: structuredClone(approvedAfternoon) };",
        "  return owlCombBaselineFixture({ ...overrides, [afternoonKey]: structuredClone(approvedAfternoon) });"
      ],
      [
        "    if (filename === path.join(root, 'data/learning-expansion-afternoon-2026-10-16.json')) return fixtures[afternoonKey];",
        "    if (filename === path.join(root, 'data/learning-expansion-afternoon-2026-10-16.json')) return fixtures[afternoonKey];\n    if (filename === path.join(root, 'data/learning-expansion-wildlife-dogs-2026-10-16.json')) return fixtures['../data/learning-expansion-wildlife-dogs-2026-10-16.json'];"
      ]
    ]
  },
  {
    "path": "scripts/helpers/black-alder-frankia-addition-dec12.cjs",
    "edits": [
      [
        "const assert = require('node:assert/strict');",
        "const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');\nconst assert = require('node:assert/strict');"
      ],
      [
        "function frankiaBaselineFixture(overrides = {}) {",
        "function frankiaBaselineFixture(overrides = {}) {\n  overrides = owlCombBaselineFixture(overrides);"
      ]
    ]
  },
  {
    "path": "scripts/helpers/alula-addition-nov15.cjs",
    "edits": [
      [
        "const courseId = 'wissen-ausbau-federaufbau-funktion-2026';",
        "const { stripOwlCombCourse, stripOwlCombDataset } = require('./owl-comb-addition-dec12.cjs');\nconst courseId = 'wissen-ausbau-federaufbau-funktion-2026';"
      ],
      [
        "function stripAlulaAddition(module) {",
        "function stripAlulaAddition(module) {\n  module = stripOwlCombCourse(module);"
      ],
      [
        "function stripAlulaDataset(dataset) {",
        "function stripAlulaDataset(dataset) {\n  dataset = stripOwlCombDataset(dataset);"
      ]
    ]
  },
  {
    "path": "scripts/helpers/beech-sun-shade-addition-dec12.cjs",
    "edits": [
      [
        "const assert = require('node:assert/strict');",
        "const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');\nconst assert = require('node:assert/strict');"
      ],
      [
        "function beechBaselineFixture(overrides = {}) {",
        "function beechBaselineFixture(overrides = {}) {\n  overrides = owlCombBaselineFixture(overrides);"
      ]
    ]
  },
  {
    "path": "scripts/test-alula-learning.cjs",
    "edits": [
      [
        "const test = require('node:test'), assert = require('node:assert/strict');",
        "const { stripOwlCombDataset } = require('./helpers/owl-comb-addition-dec12.cjs');\nconst test = require('node:test'), assert = require('node:assert/strict');"
      ],
      [
        "const raw = JSON.parse(fs.readFileSync(path.join(root, rawPath), 'utf8'));",
        "const raw = stripOwlCombDataset(JSON.parse(fs.readFileSync(path.join(root, rawPath), 'utf8')));"
      ]
    ]
  },
  {
    "path": "scripts/test-black-alder-frankia-learning-dec12.cjs",
    "edits": [
      [
        "const test = require('node:test'), assert = require('node:assert/strict');",
        "const { owlCombBaselineFixture } = require('./helpers/owl-comb-addition-dec12.cjs');\nconst test = require('node:test'), assert = require('node:assert/strict');"
      ],
      [
        "\nconst load = createLoader({ 'next/image': image });",
        "\nconst load = createLoader(owlCombBaselineFixture({ 'next/image': image }));"
      ],
      [
        "  helper=helper.replace(\"const { stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards } = require('./black-alder-frankia-addition-dec12.cjs');\\n\",'');",
        "  helper=helper.replace(\"const { owlCombBaselineFixture } = require('./owl-comb-addition-dec12.cjs');\\n\",'').replace(\"  overrides = owlCombBaselineFixture(overrides);\\n\",'');\n  helper=helper.replace(\"const { stripFrankiaCourse, stripFrankiaDataset, stripFrankiaCards } = require('./black-alder-frankia-addition-dec12.cjs');\\n\",'');"
      ]
    ]
  }
];
  const parser=local('next/dist/compiled/babel/parser');
  function calls(source){const out=[];function walk(node){if(!node||typeof node!=='object')return;if(node.type==='CallExpression'&&node.callee?.type==='MemberExpression'&&node.callee.object?.name==='assert')out.push({at:node.start,text:source.slice(node.start,node.end)});for(const value of Object.values(node))if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')walk(value);}walk(parser.parse(source,{sourceType:'script'}));return out.sort((a,b)=>a.at-b.at).map(value=>value.text);}
  for(const item of steps){const before=execFileSync('git',['show',baseline+':'+item.path],{cwd:root,encoding:'utf8'}).replaceAll('\r\n','\n'),source=fs.readFileSync(path.join(root,item.path),'utf8').replaceAll('\r\n','\n');let inverse=source;for(const[from,to]of [...item.edits].reverse()){assert.equal(inverse.split(to).length-1,1);inverse=inverse.replace(to,from);}assert.equal(inverse,before);assert.deepEqual(calls(source),calls(before));}
  const data=load('data/learning-expansion-wildlife-dogs-2026-10-16.json'),key='../data/learning-expansion-wildlife-dogs-2026-10-16.json';
  const alula=require('./helpers/alula-addition-nov15.cjs'),frankia=require('./helpers/black-alder-frankia-addition-dec12.cjs'),beech=require('./helpers/beech-sun-shade-addition-dec12.cjs'),medulla=require('./helpers/medullary-bone-addition-dec06.cjs');
  const oldAlula=old('scripts/helpers/alula-addition-nov15.cjs');assert.deepEqual(alula.stripAlulaDataset(data),oldAlula.stripAlulaDataset(old('data/learning-expansion-wildlife-dogs-2026-10-16.json')));
  for(const project of[frankia.frankiaBaselineFixture,beech.beechBaselineFixture,medulla.approvedLearningFixture])assert.deepEqual(project({[key]:data})[key],old('data/learning-expansion-wildlife-dogs-2026-10-16.json'));
  const targets=[value=>alula.stripAlulaDataset(value),value=>frankia.frankiaBaselineFixture({[key]:value}),value=>beech.beechBaselineFixture({[key]:value}),value=>medulla.approvedLearningFixture({[key]:value})];
  for(const project of targets)for(const mutate of[value=>{value.modules.find(item=>item.id===addition.courseId).lessons.at(-1).paragraphs[0]+=' drift';},value=>{value.modules.find(item=>item.id===addition.courseId).sources.at(-1).supports+=' drift';},value=>{value.evidence.at(-1).claims[0].claim+=' unsupported universal noise claim';}]){const changed=structuredClone(data);mutate(changed);assert.throws(()=>project(changed));}
  const saved=structuredClone(data);alula.stripAlulaDataset(data);frankia.frankiaBaselineFixture({[key]:data});beech.beechBaselineFixture({[key]:data});medulla.approvedLearningFixture({[key]:data});assert.deepEqual(data,saved);
  const changed=structuredClone(data);changed.modules.find(item=>item.id===addition.courseId).lessons[0].paragraphs[0]+=' old text drift';assert.notDeepEqual(frankia.frankiaBaselineFixture({[key]:changed})[key],old('data/learning-expansion-wildlife-dogs-2026-10-16.json'));
});

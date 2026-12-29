// Synthetic course, real ReactDOM, PageMenu and focus events, as in
// test-course-lesson-alerts-dec27.cjs. No browser profile or server writes.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const countries = ['DE', 'AT', 'CH'];
const course = {
  id: 'course-steps', title: 'Testkurs', category: 'Wildkunde', description: 'Synthetische Testdaten.',
  countryNotes: Object.fromEntries(countries.map(code => [code, 'Testdaten.'])), countries,
  sources: [], objectives: ['Testaufgabe'],
  lessons: ['eins', 'zwei', 'drei'].map(id => ({
    id, title: 'Lektion ' + id, paragraphs: ['Lesetext ' + id], takeaway: 'Merksatz', exercise: 'Testübung',
  })),
  // Mixed round: errors 1 and 3 share a lesson. Error 2 is question 3.
  questions: ['eins', 'drei', 'zwei', 'eins'].map((lessonId, i) => ({
    id: 'q' + (i + 1), q: 'Testfrage ' + (i + 1), lessonId, explain: 'Erklärung ' + (i + 1),
    countries: i ? countries : ['AT'], topic: i ? 'Wildkunde' : 'Recht', correct: ['a'],
    answers: ['a', 'b', 'c', 'd'].map(id => ({ id, text: 'Wahl ' + id })),
  })),
};
const base = '/kurse/' + course.id;
const find = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const button = label => all('button').find(node => node.textContent === label);
const rows = () => all('[aria-labelledby="course-mistakes-title"] li');
const nav = () => find('[data-course-mistake-nav]');
const held = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))].onClick;
const focusId = () => document.activeElement.id;

async function fixture(t, data = course) {
  const dom = new JSDOM('<!doctype html><div id="root"></div><nav id="nav"><details id="menu"><summary>Menü</summary><div data-navigation-view><div id="jl-page-menu"></div></div></details></nav>',
    { url: 'https://example.invalid' + base + '#wissenscheck' });
  const saved = new Map(), progress = [], records = [], calls = [], writes = [], scrolls = [];
  const win = dom.window;
  win.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this.id); };
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 900, bottom: 944, height: 44, left: 0, right: 320, width: 320 });
  win.scrollTo = () => {};
  for (const method of ['setItem', 'removeItem', 'clear']) {
    win.Storage.prototype[method] = (...args) => writes.push([method, ...args]);
  }
  for (const [key, value] of Object.entries({ window: win, document: win.document, navigator: win.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const router = { isReady: true, asPath: base + '#wissenscheck', query: {}, replace(href) {
    return new Promise(resolve => calls.push({ href, resolve }));
  } };
  const wrap = value => ({ __esModule: true, default: value });
  const load = createLoader({
    'next/router': { useRouter: () => router },
    'next/link': ({ children, href }) => React.createElement('a', { href }, children),
    './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)),
    '../lib/learning-media': { getLearningMedia: () => null },
    '../hooks/useCourseProgress': (id, state) => { progress.push({ ...state }); return {}; },
    '../lib/daily-review': { recordReviewAnswer: (...args) => records.push(args) },
    './CourseProgressNotice': wrap(() => null),
  });
  const Course = load('components/LearningCourse.js').default;
  const cleanup = load('lib/single-view-navigation.js').installSingleViewNavigation(find('#nav'), find('#menu'));
  const root = local('react-dom/client').createRoot(find('#root'));
  const act = fn => React.act(async () => { fn(); });
  const render = () => act(() => root.render(React.createElement(Course, { module: data })));
  t.after(async () => {
    await act(() => root.unmount());
    cleanup(); dom.window.close();
    for (const [key, previous] of saved) {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    }
  });
  const click = target => act(() => {
    const node = typeof target === 'string' ? button(target) : target;
    assert.ok(node, String(target));
    assert.ok(!node.disabled && !node.closest('details:not([open]) > :not(summary), [inert], [hidden]'));
    node.click();
  });
  const finish = async (answers = 'babc') => {
    await click('Wissen prüfen');
    for (const [index, answer] of [...answers].entries()) {
      await click('Wahl ' + answer);
      await click(index + 1 === answers.length ? 'Ergebnis ansehen' : 'Nächste Frage');
    }
  };
  const state = () => ({
    progress: progress.at(-1), records: [...records], calls: calls.map(call => call.href), writes: [...writes],
    address: win.location.href, history: win.history.length, score: find('#wissenscheck .resultScore')?.textContent,
  });
  await render();
  return { act, render, click, finish, state, scrolls, records, progress, calls, router, writes };
}

test('Start, answer, next and result focus the new step once, including jurisdiction and category', async t => {
  const h = await fixture(t);
  assert.equal(focusId(), 'quiz-heading');
  h.scrolls.length = 0;
  await h.click('Wissen prüfen');
  assert.equal(focusId(), 'course-question-block');
  const block = document.activeElement;
  assert.equal(block.tabIndex, -1);
  assert.match(block.textContent, /Geltungsbereich dieser Frage: Österreich/);
  assert.match(block.querySelector('[data-quiz-category]').textContent, /Jagdrecht/);
  assert.equal(block.querySelector('#current-question').textContent, 'Testfrage 1');
  assert.equal(find('#course-feedback-title'), null);
  assert.equal(all('[aria-labelledby="current-question"] button').length, 4);
  await h.click('Wahl b');
  assert.equal(focusId(), 'course-feedback-title');
  assert.match(find('#wissenscheck .feedback').textContent, /Erklärung 1/);
  const next = button('Nächste Frage');
  next.focus(); await h.render();
  assert.ok(document.activeElement === next);
  assert.deepEqual(h.scrolls, ['course-question-block', 'course-feedback-title']);
  for (const answer of ['a', 'b', 'c']) {
    await h.click('Nächste Frage');
    assert.equal(focusId(), 'course-question-block');
    assert.equal(find('#course-feedback-title'), null);
    await h.click('Wahl ' + answer);
    assert.equal(focusId(), 'course-feedback-title');
  }
  await h.click('Ergebnis ansehen');
  assert.equal(focusId(), 'course-result-title');
  assert.match(h.state().score, /1 von 4 richtig/);
  assert.deepEqual(h.records, [['q1', false], ['q2', true], ['q3', false], ['q4', false]]);
  assert.equal(h.calls.length + h.writes.length, 0);
});

test('Each lesson points to its first error and each row returns to the score without navigation or writes', async t => {
  const h = await fixture(t);
  await h.finish();
  const before = h.state();
  assert.ok(nav());
  const jumps = [...nav().querySelectorAll('button')];
  assert.equal(jumps.length, 2);
  assert.deepEqual(rows().map(row => row.querySelector('h5').textContent), ['Testfrage 1', 'Testfrage 3', 'Testfrage 4']);
  for (const [title, count, index] of [['Lektion eins', 2, 1], ['Lektion zwei', 1, 2]]) {
    const jump = jumps.find(node => node.textContent.includes(title));
    assert.ok(jump, title);
    assert.ok(jump.textContent.includes(String(count)));
    await h.click(jump);
    assert.equal(focusId(), 'course-mistake-' + index);
    await h.click(rows()[index - 1].querySelector('[data-course-mistake-back]'));
    assert.equal(focusId(), 'course-result-title');
    assert.deepEqual(h.state(), before);
  }
  assert.equal(all('[data-course-mistake-back]').length, 3);
  assert.equal(before.calls.length + before.writes.length, 0);
  assert.equal(before.history, 1);
  assert.equal(window.location.hash, '#wissenscheck');
});

test('Only errors is offered above the recap and an old jump cannot hijack the new practice round', async t => {
  const h = await fixture(t);
  await h.finish();
  const retry = button('Nur Fehler üben (3)'), completed = h.progress.at(-1);
  assert.ok(retry.compareDocumentPosition(find('#course-mistakes-title')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const jump = held(nav().querySelector('button')), back = held(find('[data-course-mistake-back]'));
  await h.click(retry);
  assert.equal(focusId(), 'course-question-block');
  const before = h.state(), count = h.scrolls.length;
  await h.act(() => { jump(); back(); });
  assert.deepEqual(h.state(), before);
  assert.equal(h.scrolls.length, count);
  for (const number of [1, 3, 4]) {
    assert.equal(find('#current-question').textContent, 'Testfrage ' + number);
    await h.click('Wahl a');
    await h.click(number === 4 ? 'Ergebnis ansehen' : 'Nächste Frage');
  }
  assert.match(h.state().score, /3 von 3 richtig/);
  assert.deepEqual(h.progress.at(-1), completed);
  assert.deepEqual(h.records.slice(4), [['q1', true], ['q3', true], ['q4', true]]);
  assert.ok(!nav() && !find('#course-mistakes-title') && !find('[data-course-mistake-back]'));
  assert.equal(h.calls.length + h.writes.length, 0);
});

test('Reading the third mistake still returns to its own row, even when it shares the first lesson', async t => {
  const h = await fixture(t);
  await h.finish();
  await h.click(rows()[2].querySelector('a[href="#lesson-eins"]'));
  assert.equal(h.calls.length, 1);
  const [request] = h.calls;
  assert.equal(request.href, base + '#lesson-eins');
  h.router.asPath = request.href;
  window.history.replaceState(null, '', request.href);
  await h.render(); await h.act(() => request.resolve(true));
  const before = h.state();
  await h.click(find('[data-course-quiz-return]'));
  assert.equal(focusId(), 'course-mistake-3');
  await h.click(rows()[2].querySelector('[data-course-mistake-back]'));
  assert.equal(focusId(), 'course-result-title');
  assert.deepEqual(h.state(), before);
});

test('Menu practice keeps panel focus and a single lesson needs no jump list', async t => {
  const h = await fixture(t);
  await h.click(find('#menu summary'));
  await React.act(async () => new Promise(resolve => window.setTimeout(resolve, 15)));
  await h.click(find('[data-course-lesson-practice]'));
  assert.equal(focusId(), 'quiz-heading');
  assert.equal(find('#menu').open, false);
  for (const number of [1, 4]) {
    assert.equal(find('#current-question').textContent, 'Testfrage ' + number);
    await h.click('Wahl b');
    await h.click(number === 4 ? 'Ergebnis ansehen' : 'Nächste Frage');
  }
  assert.ok(!nav() && !find('[data-course-mistake-back]'));
  assert.equal(rows().length, 2);
  await h.click('Nur Fehler üben (2)');
  assert.equal(focusId(), 'course-question-block');
  assert.match(find('#wissenscheck').textContent, /Fehlertraining: Lektion eins/);
  assert.equal(h.progress.at(-1).started, false);
});

test('An unmatched lesson keeps its explanation and never creates a second lesson shortcut', async t => {
  const questions = course.questions.map(item => item.id === 'q3' ? { ...item, lessonId: 'unknown' } : item);
  const h = await fixture(t, { ...course, questions });
  await h.finish();
  assert.ok(!nav() && !find('[data-course-mistake-back]'));
  assert.match(rows()[1].textContent, /Erklärung 3/);
  assert.equal(rows()[1].querySelector('a'), null);
});

test('The question, recap and retry all use the same curated jurisdiction as the quiz', async t => {
  const cases = [
    ['wissen-ausbau-wildkameras-datenschutzlaender-2', 'Jagdpraxis', 'Schweiz'],
    ['wissen-ausbau-wildkameras-bilderzugriff-1', 'Jagdpraxis', 'Schweiz'],
    ['wissen-ausbau-rechtsquellen-regionen-1', 'Recht', 'Schweiz'],
    ['wissen-ausbau-rechtsquellen-grund-1', 'Recht', 'Schweiz'],
    ['wissen-ausbau-rechtsquellen-person-2', 'Recht', 'Österreich'],
  ];
  const questions = cases.map(([id, topic], i) => ({
    ...course.questions[i % 4], id, topic, countries, q: 'Eigene Frage ' + i,
  }));
  const h = await fixture(t, { ...course, questions });
  await h.click('Wissen prüfen');
  for (const [i, [, , country]] of cases.entries()) {
    const block = find('#course-question-block');
    assert.equal(block.querySelector('.countryNote').textContent, 'Geltungsbereich dieser Frage: ' + country);
    assert.match(block.querySelector('[data-quiz-category]').textContent, /Jagdrecht/);
    assert.equal(find('#course-feedback-title'), null);
    await h.click('Wahl b');
    await h.click(i === cases.length - 1 ? 'Ergebnis ansehen' : 'Nächste Frage');
  }
  assert.deepEqual(rows().map(row => row.querySelector('.countryNote').textContent),
    cases.map(([, , country]) => 'Geltungsbereich dieser Frage: ' + country));
  await h.click('Nur Fehler üben (5)');
  assert.equal(focusId(), 'course-question-block');
  assert.match(document.activeElement.textContent, /Fehlertraining/);
  assert.equal(document.activeElement.querySelector('.countryNote').textContent, 'Geltungsbereich dieser Frage: Schweiz');
  assert.equal(h.records.length, cases.length);
});

test('A hash change during feedback focus cancels the later scroll without recording twice', async t => {
  const h = await fixture(t);
  await h.click('Wissen prüfen');
  h.scrolls.length = 0;
  document.addEventListener('focusin', event => {
    if (event.target.id === 'course-feedback-title') window.history.replaceState(null, '', base + '#quellen');
  });
  await h.click('Wahl b');
  assert.equal(window.location.hash, '#quellen');
  assert.deepEqual(h.scrolls, []);
  assert.deepEqual(h.records, [['q1', false]]);
  assert.equal(h.calls.length + h.writes.length, 0);
});

// Real React effects and an isolated DOM. No real saved package, account,
// browser, network request or user storage is read or changed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createLoader, local, root: repo } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const settle = async () => { for (let n = 0; n < 6; n++) await Promise.resolve(); };
const clone = value => JSON.parse(JSON.stringify(value));
const notes = { CH: 'Eigenes Testmodell.', DE: 'Eigenes Testmodell.', AT: 'Eigenes Testmodell.' };
const model = {
  id: 'offline-feedback-model', title: 'Isolierter Kurs', description: 'Nur eigene Testdaten.', category: 'Wildkunde',
  countries: ['CH', 'DE', 'AT'], countryNotes: notes, objectives: ['Vorhandene Lektion lesen'], sources: [],
  lessons: ['anfang', 'passend', 'andere'].map(id => ({ id, title: `Lektion ${id}`, paragraphs: [`Vollständiger Text ${id}`], takeaway: `Merksatz ${id}`, exercise: `Übung ${id}` })),
  questions: ['eins', 'zwei'].map((id, index) => ({ id, q: `Frage ${id}`, lessonId: index === 0 ? 'passend' : 'andere',
    answers: [{ id: 'ja', text: `Richtig ${id}` }, { id: 'nein', text: `Falsch ${id}` }], correct: ['ja'], explain: `Erklärung ${id}`, countries: ['CH', 'DE', 'AT'] })),
};

function loadReader() {
  const filename = path.join(repo, 'components/OfflineLearning.js');
  const { code } = local('next/dist/build/swc').transformSync(fs.readFileSync(filename, 'utf8') + '\nexport { OfflineCourse };', {
    filename, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' },
  });
  const module = { exports: {} }, load = createLoader();
  new Function('require', 'module', 'exports', code)(id => {
    if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) };
    return id.startsWith('.') ? load(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id);
  }, module, module.exports);
  return module.exports.OfflineCourse;
}

async function fixture(t, original = clone(model)) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://offline.invalid/lernen/offline-rucksack#vorher' });
  const saved = new Map(), requests = [], scrolls = [], expirations = [], clock = { now: Date.parse('2026-10-29T18:00:00Z') };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true, fetch: (...args) => { requests.push(args); throw new Error('No request permitted'); } })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const now = Date.now; Date.now = () => clock.now;
  dom.window.scrollTo = options => scrolls.push(options);
  const Component = loadReader();
  let layoutJob = null, revision = 0, visible = true, course = original, expiresAt = clock.now + 60000;
  const onExpired = () => expirations.push('expired');
  function Scene() {
    React.useLayoutEffect(() => { const job = layoutJob; layoutJob = null; job?.(); }, [revision]);
    return React.createElement('main', null, React.createElement('h1', { tabIndex: -1, 'data-learning-page-start': true }, 'Offline-Kurse'),
      visible && React.createElement(Component, { course, expiresAt, onExpired }));
  }
  let root = local('react-dom/client').createRoot(document.getElementById('root'));
  const act = action => React.act(async () => { action(); await settle(); });
  const render = patch => act(() => {
    if (patch?.course) course = patch.course;
    if (patch?.expiresAt !== undefined) expiresAt = patch.expiresAt;
    if (patch?.visible !== undefined) visible = patch.visible;
    layoutJob = patch?.beforePassive || null; revision++; root.render(React.createElement(Scene));
  });
  const props = element => { assert.ok(element); return element[Object.keys(element).find(key => key.startsWith('__reactProps$'))]; };
  const button = label => [...document.querySelectorAll('button')].find(node => node.textContent === label);
  const click = label => act(() => { const node = button(label); assert.ok(node, label); node.click(); });
  const heading = () => document.querySelector('[data-offline-lesson-heading]');
  const read = () => document.querySelector('[data-offline-feedback-lesson]');
  const quiz = () => [...document.querySelectorAll('details')].find(node => node.querySelector('summary')?.textContent === 'Offline-Wissenscheck zum Kurs');
  const select = () => [...document.querySelectorAll('label')].find(node => node.textContent.startsWith('Lektion')).querySelector('select');
  const chooseLesson = index => act(() => props(select()).onChange({ target: { value: String(index) } }));
  async function unmount() { if (!root) return; await act(() => root.unmount()); root = null; }
  t.after(async () => { try { await unmount(); } finally { Date.now = now; dom.window.close(); for (const [key, descriptor] of saved) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]; } });
  await render();
  return { act, render, props, click, heading, read, quiz, select, chooseLesson, unmount, scrolls, requests, expirations, clock,
    answer: (id = 'eins', correct = true) => click(`${correct ? 'Richtig' : 'Falsch'} ${id}`) };
}

for (const correct of [true, false]) test(`Explicit reading keeps the ${correct ? 'correct' : 'incorrect'} answer and round while focusing the committed H3 at page top`, async t => {
  const h = await fixture(t), address = window.location.href;
  assert.equal(h.read(), null); assert.equal(h.heading().textContent, 'Lektion anfang');
  await h.answer('eins', correct); assert.ok(h.read()); assert.equal(h.read().textContent, 'Passende Lektion lesen');
  const before = h.quiz().textContent;
  await h.click('Passende Lektion lesen');
  assert.equal(h.heading().textContent, 'Lektion passend'); assert.equal(document.activeElement, h.heading());
  assert.deepEqual(h.scrolls.at(-1), { left: 0, top: 0, behavior: 'instant' });
  assert.equal(h.quiz().textContent, before); assert.equal(window.location.href, address);
  assert.ok([...h.quiz().querySelectorAll('button')].filter(node => node.textContent.startsWith('Richtig') || node.textContent.startsWith('Falsch')).every(node => node.disabled));
  await h.click('Passende Lektion lesen'); assert.equal(h.quiz().textContent, before); assert.equal(h.heading().textContent, 'Lektion passend');
  assert.deepEqual(h.requests, []); assert.deepEqual(h.expirations, []);
});

for (const binding of [undefined, '', 'not-a-lesson', ['passend']]) test(`Invalid lesson binding ${JSON.stringify(binding)} never invents a reading action`, async t => {
  const data = clone(model); data.questions[0].lessonId = binding;
  const h = await fixture(t, data); await h.answer(); assert.equal(h.read(), null);
});

test('An older feedback handler is blocked immediately after Next and after the next question is answered', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  await h.act(() => { h.props([...h.quiz().querySelectorAll('button')].find(node => node.textContent === 'Nächste Frage')).onClick(); old(); });
  assert.equal(h.heading().textContent, 'Lektion anfang'); assert.match(h.quiz().textContent, /Frage 2 von 2 · 1 richtig/); assert.equal(h.scrolls.length, 0);
  await h.answer('zwei'); await h.act(old); assert.equal(h.heading().textContent, 'Lektion anfang');
  await h.click('Passende Lektion lesen'); assert.equal(h.heading().textContent, 'Lektion andere'); assert.match(h.quiz().textContent, /2 von 2 richtig/);
});

test('Repetition invalidates the old action even when it returns to the identical question object', async t => {
  const data = clone(model); data.questions = [data.questions[0]];
  const h = await fixture(t, data); await h.answer(); const old = h.props(h.read()).onClick;
  await h.act(() => { h.props([...h.quiz().querySelectorAll('button')].find(node => node.textContent === 'Noch einmal üben')).onClick(); old(); });
  assert.equal(h.read(), null); assert.equal(h.heading().textContent, 'Lektion anfang'); assert.equal(h.scrolls.length, 0);
  await h.answer(); await h.act(old); assert.equal(h.heading().textContent, 'Lektion anfang');
});

test('Expired feedback cannot change the reading selection or focus and uses the existing expiry callback', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  h.clock.now += 60001; await h.act(old);
  assert.equal(h.heading().textContent, 'Lektion anfang'); assert.equal(h.scrolls.length, 0); assert.deepEqual(h.expirations, ['expired']);
});

test('An unmounted feedback handler neither changes state nor fires expiry or focus', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  await h.unmount(); h.clock.now += 60001; await h.act(old);
  assert.equal(h.scrolls.length, 0); assert.deepEqual(h.expirations, []); assert.equal(document.querySelector('main'), null);
});

test('Course replacement rejects its old action in the commit before passive cleanup', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  const next = clone(model); next.id = 'replacement-course'; next.lessons[0].title = 'Neuer Kursanfang';
  await h.render({ course: next, beforePassive: old });
  assert.equal(h.heading().textContent, 'Neuer Kursanfang'); assert.equal(h.scrolls.length, 0); assert.deepEqual(h.expirations, []);
});

test('A changed package expiry rejects its previous handler before passive effects', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  await h.render({ expiresAt: h.clock.now + 120000, beforePassive: old });
  assert.equal(h.heading().textContent, 'Lektion anfang'); assert.equal(h.scrolls.length, 0); assert.deepEqual(h.expirations, []);
});

test('Replacing the question object alone invalidates its retained handler before passive effects', async t => {
  const data = clone(model), h = await fixture(t, data); await h.answer(); const old = h.props(h.read()).onClick;
  data.questions[0] = { ...data.questions[0], q: 'Neu übernommene Frage' };
  await h.render({ beforePassive: old });
  assert.equal(h.heading().textContent, 'Lektion anfang'); assert.equal(h.scrolls.length, 0);
  await h.click('Passende Lektion lesen'); assert.equal(h.heading().textContent, 'Lektion passend');
});

test('Removing the connected lesson heading blocks an old callback before unmount cleanup', async t => {
  const h = await fixture(t); await h.answer(); const old = h.props(h.read()).onClick;
  await h.render({ visible: false, beforePassive: old });
  assert.equal(h.heading(), null); assert.equal(h.scrolls.length, 0); assert.deepEqual(h.expirations, []);
});

test('Ordinary same-course rerenders and unrelated browser history keep the local reading choice and answered round', async t => {
  const h = await fixture(t); await h.answer(); await h.click('Passende Lektion lesen'); await h.chooseLesson(2);
  const before = h.quiz().textContent, scrollCount = h.scrolls.length;
  window.history.replaceState(null, '', '/lernen/offline-rucksack?test=local#anderer-kontext'); await h.render();
  assert.equal(h.heading().textContent, 'Lektion andere'); assert.equal(h.quiz().textContent, before); assert.equal(h.scrolls.length, scrollCount);
  const address = window.location.href; await h.click('Passende Lektion lesen');
  assert.equal(h.heading().textContent, 'Lektion passend'); assert.equal(h.quiz().textContent, before); assert.equal(window.location.href, address);
});

test('A later local selection cancels pending reading focus and does not reawaken it later', async t => {
  const h = await fixture(t); await h.answer(); const choose = h.props(h.select()).onChange, old = h.props(h.read()).onClick;
  await h.act(() => { old(); choose({ target: { value: '2' } }); });
  assert.equal(h.heading().textContent, 'Lektion andere'); assert.equal(h.scrolls.length, 0);
  await h.chooseLesson(1); assert.equal(h.heading().textContent, 'Lektion passend'); assert.equal(h.scrolls.length, 0);
});

const backToFeedback = () => document.querySelector('[data-offline-feedback-back]');
const feedbackTitle = h => h.quiz()?.querySelector('strong[data-offline-feedback-title]');
const toggleQuiz = h => h.act(() => h.quiz().querySelector('summary').click());

for (const [height, below] of [[580, true], [860, false]]) {
  test('Reading from a scrolled quiz places the lesson and return above navigation at height ' + height, async t => {
    const h = await fixture(t), jumps = [];
    await toggleQuiz(h);
    await h.answer();
    Object.defineProperty(window, 'visualViewport', { value: { height }, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 1200, configurable: true });
    h.heading().getBoundingClientRect = () => ({ top: -720, bottom: -680, height: 40 });
    window.HTMLElement.prototype.scrollIntoView = function (options) { jumps.push([this, options]); };
    await h.click('Passende Lektion lesen');
    assert.ok(document.activeElement === h.heading());
    assert.equal(h.heading().textContent, 'Lektion passend');
    assert.ok(backToFeedback());
    assert.equal(jumps.length, Number(below));
    if (below) {
      assert.ok(jumps[0][0] === backToFeedback());
      assert.deepEqual(jumps[0][1], { block: 'start', behavior: 'instant' });
    }
    assert.deepEqual(h.scrolls, below ? [] : [{ left: 0, top: 0, behavior: 'instant' }]);
    await h.click('Zurück zur Erklärung');
    assert.ok(document.activeElement === feedbackTitle(h));
    assert.ok(jumps.at(-1)[0] === feedbackTitle(h));
    assert.deepEqual(h.requests, []);
  });
}

async function readFromQuiz(h, correct = false) {
  assert.equal(backToFeedback(), null);
  await toggleQuiz(h);
  await h.answer('eins', correct);
  assert.equal(backToFeedback(), null);
  await h.click('Passende Lektion lesen');
  const back = backToFeedback();
  assert.ok(back?.matches('button[type="button"]'), 'The selected lesson offers a local return');
  assert.equal(back.textContent, 'Zurück zur Erklärung');
  assert.ok(h.heading().previousElementSibling?.contains(back));
  assert.ok(document.activeElement === h.heading());
  return h.props(back).onClick;
}

function watchReturn(h) {
  const writes = [], jumps = [];
  for (const method of ['setItem', 'removeItem', 'clear']) {
    window.Storage.prototype[method] = (...args) => writes.push([method, ...args]);
  }
  window.HTMLElement.prototype.scrollIntoView = function () { jumps.push(this); };
  const count = h.scrolls.length, address = window.location.href, history = window.history.length;
  return {
    jumps,
    local() {
      assert.equal(window.location.href, address);
      assert.equal(window.history.length, history);
      assert.equal(h.scrolls.length, count, 'A return must not repeat the lesson page-top scroll');
      assert.deepEqual(h.requests, []);
      assert.deepEqual(writes, []);
    },
    inactive() {
      this.local();
      assert.equal(h.quiz().open, false);
      assert.equal(jumps.length, 0);
      assert.ok(!document.activeElement?.matches('[data-offline-feedback-title]'));
    },
  };
}

for (const correct of [true, false]) test('Return to the same ' + (correct ? 'correct' : 'incorrect') + ' explanation reopens only the original quiz and keeps its score', async t => {
  const h = await fixture(t);
  const quiz = h.quiz();
  await readFromQuiz(h, correct);
  const title = feedbackTitle(h), before = quiz.textContent, watch = watchReturn(h);
  assert.equal(title.textContent, correct ? 'Richtig.' : 'Diese Antwort passt nicht.');
  assert.match(title.closest('[role="status"]').textContent, /Erklärung eins/);
  await toggleQuiz(h);
  assert.equal(quiz.open, false);
  await h.render();
  assert.equal(quiz.open, false);
  await h.click('Zurück zur Erklärung');
  assert.ok(h.quiz() === quiz && quiz.open);
  assert.ok(feedbackTitle(h) === title && document.activeElement === title);
  assert.equal(title.closest('details:not([open]), [hidden], [inert]'), null);
  assert.equal(quiz.textContent, before);
  assert.ok([...quiz.querySelectorAll('.choices button')].every(node => node.disabled));
  assert.equal(document.querySelectorAll('details[open]').length, 1);
  assert.ok(watch.jumps.every(node => node === title));
  assert.equal(h.heading().textContent, 'Lektion passend');
  watch.local();
  await h.click('Nächste Frage');
  assert.equal(backToFeedback(), null);
  assert.ok(quiz.textContent.includes('Frage 2 von 2 · ' + Number(correct) + ' richtig'));
});

test('A manual lesson selection cancels the return immediately and revisiting the same lesson does not recreate it', async t => {
  const h = await fixture(t), old = await readFromQuiz(h);
  await toggleQuiz(h);
  const watch = watchReturn(h), choose = h.props(h.select()).onChange;
  await h.act(() => { choose({ target: { value: '2' } }); old(); });
  assert.equal(backToFeedback(), null);
  assert.equal(h.heading().textContent, 'Lektion andere');
  watch.inactive();
  await h.chooseLesson(1);
  await h.act(old);
  assert.equal(backToFeedback(), null);
  assert.equal(h.heading().textContent, 'Lektion passend');
  watch.inactive();
});

test('A captured return cannot reach a new question, and the final explanation can be revisited before repeating', async t => {
  const h = await fixture(t), old = await readFromQuiz(h);
  const next = h.props([...h.quiz().querySelectorAll('button')].find(node => node.textContent === 'Nächste Frage')).onClick;
  await toggleQuiz(h);
  const watch = watchReturn(h);
  await h.act(() => { next(); old(); });
  assert.equal(backToFeedback(), null);
  watch.inactive();
  await toggleQuiz(h);
  await h.answer('zwei');
  await h.click('Passende Lektion lesen');
  assert.equal(h.heading().textContent, 'Lektion andere');
  const last = h.props(backToFeedback()).onClick;
  await toggleQuiz(h);
  const final = watchReturn(h);
  await h.act(old);
  final.inactive();
  await h.click('Zurück zur Erklärung');
  assert.ok(document.activeElement === feedbackTitle(h));
  assert.match(h.quiz().textContent, /Erklärung zwei/);
  assert.match(h.quiz().textContent, /1 von 2 richtig/);
  await h.click('Noch einmal üben');
  assert.equal(backToFeedback(), null);
  await toggleQuiz(h);
  const repeated = watchReturn(h);
  await h.act(last);
  repeated.inactive();
});

test('Country changes invalidate the return even when both countries share a question', async t => {
  const data = clone(model);
  data.category = 'Jagdrecht';
  const h = await fixture(t, data), old = await readFromQuiz(h);
  const country = [...document.querySelectorAll('label')].find(label => label.textContent.startsWith('Land')).querySelector('select');
  const change = h.props(country).onChange;
  await toggleQuiz(h);
  const watch = watchReturn(h);
  await h.act(() => { change({ target: { value: 'DE' } }); old(); });
  assert.equal(country.value, 'DE');
  assert.equal(backToFeedback(), null);
  watch.inactive();
  await toggleQuiz(h);
  await h.answer('eins');
  await toggleQuiz(h);
  await h.act(old);
  watch.inactive();
});

test('An expired return never opens the quiz or moves focus', async t => {
  const h = await fixture(t), old = await readFromQuiz(h);
  await toggleQuiz(h);
  const watch = watchReturn(h);
  h.clock.now += 60001;
  await h.act(old);
  watch.inactive();
  assert.deepEqual(h.expirations, ['expired']);
});

test('Replacing only the question object rejects its former return before passive cleanup', async t => {
  const data = clone(model), h = await fixture(t, data), old = await readFromQuiz(h);
  await toggleQuiz(h);
  const watch = watchReturn(h);
  data.questions[0] = { ...data.questions[0], q: 'Neue Frage mit gleicher Kennung' };
  await h.render({ beforePassive: old });
  await h.act(old);
  assert.equal(backToFeedback(), null);
  watch.inactive();
});

// Measure only the display, leaving real focus, native details and React effects intact.
const stepButton = (h, label) => [...h.quiz().querySelectorAll('button')].find(node => node.textContent === label);
const questionTitle = h => h.quiz().querySelector('[data-offline-question-title]');
function watchSteps(visible) {
  const focus = window.HTMLElement.prototype.focus, focused = [], scrolled = [];
  window.innerHeight = 640;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const top = visible ? 120 : this.matches('[data-offline-feedback-title]') ? 740 : -90;
    return { top, bottom: top + 60, height: 60, left: 8, right: 312, width: 304 };
  };
  window.HTMLElement.prototype.focus = function (options) {
    if (this.matches('[data-offline-question-title], [data-offline-feedback-title]')) {
      focused.push({ node: this, preventScroll: options?.preventScroll });
    }
    focus.call(this, options);
  };
  window.HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this); };
  return { focused, scrolled };
}

for (const visible of [true, false]) test('Offline quiz steps focus only the new target when it is ' + (visible ? 'visible' : 'offscreen'), async t => {
  const data = clone(model);
  data.questions[1].countries = ['AT'];
  const h = await fixture(t, data), watch = watchSteps(visible), address = window.location.href;
  assert.ok(document.activeElement === document.body);
  const summary = h.quiz().querySelector('summary');
  summary.focus();
  await toggleQuiz(h);
  await h.render();
  assert.ok(document.activeElement === summary);
  const steps = [
    ['Falsch eins', feedbackTitle, 'Diese Antwort passt nicht.'],
    ['Nächste Frage', questionTitle, 'Frage zwei'],
    ['Richtig zwei', feedbackTitle, 'Richtig.'],
    ['Noch einmal üben', questionTitle, 'Frage eins'],
  ];
  for (const [index, [label, destination, text]] of steps.entries()) {
    const trigger = stepButton(h, label);
    assert.ok(trigger && !trigger.disabled, label);
    trigger.focus();
    await h.act(() => trigger.click());
    const target = destination(h);
    assert.ok(target && document.activeElement === target, label);
    assert.ok(target.textContent.includes(text), text);
    assert.equal(target.tabIndex, -1);
    assert.equal(watch.focused.length, index + 1);
    assert.ok(watch.focused[index].node === target && watch.focused[index].preventScroll);
    assert.equal(watch.scrolled.length, visible ? 0 : index + 1);
    if (!visible) assert.ok(watch.scrolled[index] === target);
    if (destination === questionTitle) {
      assert.equal(feedbackTitle(h), null);
      assert.match(target.querySelector('[data-quiz-category]').textContent, /Wildkunde/);
      if (index === 1) {
        assert.match(target.textContent, /Frage 2 von 2 · 0 richtig/);
        assert.match(target.textContent, /Geltungsbereich dieser Frage: Österreich/);
      } else assert.match(target.textContent, /Frage 1 von 2 · 0 richtig/);
    }
    h.select().focus();
    await h.render();
    assert.ok(document.activeElement === h.select());
    assert.equal(watch.focused.length, index + 1);
    assert.equal(watch.scrolled.length, visible ? 0 : index + 1);
  }
  assert.deepEqual(h.scrolls, []);
  assert.deepEqual(h.requests, []);
  assert.equal(window.location.href, address);
});

test('Actions in a collapsed offline quiz cannot focus it now or when it is opened later', async t => {
  const h = await fixture(t), watch = watchSteps(false);
  h.select().focus();
  assert.equal(h.quiz().open, false);
  await h.answer();
  await h.click('Nächste Frage');
  await h.answer('zwei');
  await h.click('Noch einmal üben');
  assert.equal(h.quiz().open, false);
  await toggleQuiz(h);
  await h.render();
  assert.ok(document.activeElement === h.select());
  assert.equal(watch.focused.length + watch.scrolled.length + h.scrolls.length, 0);
});

test('Closing the open quiz before React commits cancels the requested feedback focus', async t => {
  const h = await fixture(t), watch = watchSteps(false);
  await toggleQuiz(h);
  const answer = h.props(stepButton(h, 'Richtig eins')).onClick;
  await h.act(() => { answer(); h.quiz().open = false; });
  assert.equal(h.quiz().open, false);
  await toggleQuiz(h);
  await h.render();
  assert.equal(watch.focused.length + watch.scrolled.length + h.scrolls.length, 0);
});

test('Choosing a different country and replaying older quiz callbacks leave focus on the country selector', async t => {
  const data = clone(model);
  data.category = 'Jagdrecht';
  const h = await fixture(t, data);
  await toggleQuiz(h);
  const answer = h.props(stepButton(h, 'Richtig eins')).onClick;
  await h.answer();
  const next = h.props(stepButton(h, 'Nächste Frage')).onClick;
  const country = [...document.querySelectorAll('label')].find(node => node.textContent.startsWith('Land')).querySelector('select');
  const watch = watchSteps(false);
  country.focus();
  await h.act(() => { country.value = 'DE'; country.dispatchEvent(new window.Event('change', { bubbles: true })); });
  await h.act(() => { answer(); next(); });
  assert.equal(country.value, 'DE');
  assert.ok(document.activeElement === country);
  assert.equal(feedbackTitle(h), null);
  assert.match(h.quiz().textContent, /Frage 1 von 2 · 0 richtig/);
  assert.equal(watch.focused.length + watch.scrolled.length + h.scrolls.length, 0);
});

test('Expiry before advancing cannot focus a new question or scroll', async t => {
  const h = await fixture(t);
  await toggleQuiz(h);
  await h.answer();
  const watch = watchSteps(false), next = stepButton(h, 'Nächste Frage');
  next.focus();
  h.clock.now += 60001;
  await h.act(() => next.click());
  assert.deepEqual(h.expirations, ['expired']);
  assert.ok(document.activeElement === next);
  assert.equal(watch.focused.length + watch.scrolled.length + h.scrolls.length, 0);
});

test('Focus moving away during an offline answer cancels the pending scroll', async t => {
  const h = await fixture(t), watch = watchSteps(false);
  await toggleQuiz(h);
  document.addEventListener('focusin', event => {
    if (event.target === feedbackTitle(h)) h.select().focus();
  });
  await h.answer();
  assert.ok(document.activeElement === h.select());
  await h.render();
  assert.equal(watch.focused.length, 1);
  assert.equal(watch.scrolled.length + h.scrolls.length, 0);
});

test('Collapsing a quiz with focus inside returns it to the visible summary without stealing outside focus', async t => {
  const h = await fixture(t), watch = watchSteps(true), summary = h.quiz().querySelector('summary');
  await toggleQuiz(h);
  await h.answer();
  assert.ok(document.activeElement === feedbackTitle(h));
  await toggleQuiz(h);
  assert.ok(!h.quiz().open && document.activeElement === summary);
  await toggleQuiz(h);
  await h.click('Nächste Frage');
  assert.ok(document.activeElement === questionTitle(h));
  await toggleQuiz(h);
  assert.ok(!h.quiz().open && document.activeElement === summary);
  await toggleQuiz(h);
  h.select().focus();
  await toggleQuiz(h);
  assert.ok(document.activeElement === h.select());
  assert.equal(watch.scrolled.length + h.scrolls.length, 0);
});

test('A visible heading with its explanation or first choice under the navigation scrolls once per step', async t => {
  const h = await fixture(t), watch = watchSteps(true);
  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'Seitennavigation');
  document.body.append(bar);
  bar.getBoundingClientRect = () => ({ top: 540, bottom: 640, left: 0, right: 320 });
  const measure = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.matches('[data-offline-feedback-title] + p, .choices button:first-child')) {
      return { top: 505, bottom: 558, height: 53, left: 8, right: 312 };
    }
    return measure.call(this);
  };
  await toggleQuiz(h);
  await h.answer();
  assert.ok(watch.scrolled.length === 1 && watch.scrolled[0] === feedbackTitle(h));
  await h.click('Nächste Frage');
  assert.ok(watch.scrolled.length === 2 && watch.scrolled[1] === questionTitle(h));
  assert.deepEqual(h.scrolls, []);
});

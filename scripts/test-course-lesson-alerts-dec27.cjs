// Same ReactDOM + real PageMenu portal as test-course-quiz-anchor-dec12.cjs.
// Synthetic lessons only. The router, progress and review history stay in memory.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const countries = ['CH', 'DE', 'AT'];
const course = {
  id: 'alert-fixture', title: 'Testkurs', category: 'Wildkunde', description: 'Eigene Testdaten.',
  countries, countryNotes: Object.fromEntries(countries.map(code => [code, 'Testdaten.'])),
  sources: [], reviewedOn: '2026-10-04', objectives: ['Testaufgabe'],
  lessons: ['eins', 'zwei'].map(id => ({ id, title: 'Lektion ' + id, paragraphs: ['Lesetext ' + id], takeaway: 'Kernaussage', exercise: 'Übung' })),
  // Two errors with the very same lesson target must not share the alert.
  questions: [1, 2, 3].map(n => ({
    id: 'q' + n, lessonId: n === 3 ? 'eins' : 'zwei', countries, q: 'Testfrage ' + n,
    answers: ['a', 'b', 'c', 'd'].map(id => ({ id, text: 'Wahl ' + id })),
    correct: ['a'], explain: 'Erklärung ' + n,
  })),
};
const base = '/kurse/' + course.id;
const find = selector => document.querySelector(selector);
const alerts = () => [...document.querySelectorAll('[role="alert"]')];
const mistakeRows = () => [...document.querySelectorAll('[aria-labelledby="course-mistakes-title"] li')];

async function fixture(t, hash = '#wissenscheck') {
  const dom = new JSDOM('<!doctype html><div id="root"></div><nav id="nav"><details id="menu"><summary>Menü</summary><div data-navigation-view><div id="jl-page-menu"></div></div></details></nav>', { url: 'https://example.invalid' + base + hash });
  const saved = new Map(), progress = [], records = [], calls = [], scrolls = [];
  dom.window.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this.id); };
  dom.window.scrollTo = () => {};
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const router = { isReady: true, asPath: base + hash, query: {}, replace(href) {
    return new Promise((resolve, reject) => calls.push({ href, resolve, reject }));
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
  const menu = find('#menu');
  const cleanup = load('lib/single-view-navigation.js').installSingleViewNavigation(find('#nav'), menu);
  const root = local('react-dom/client').createRoot(find('#root'));
  const act = fn => React.act(async () => { fn(); await Promise.resolve(); });
  t.after(async () => {
    await act(() => root.unmount());
    cleanup(); dom.window.close();
    for (const [key, previous] of saved) {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    }
  });
  const render = () => act(() => root.render(React.createElement(Course, { module: course })));
  const click = target => act(() => {
    const node = typeof target === 'string' ? [...document.querySelectorAll('button')].find(btn => btn.textContent === target) : target;
    assert.ok(node, String(target));
    assert.ok(!node.disabled);
    assert.equal(node.closest('details:not([open]) > :not(summary), [inert], [hidden]'), null);
    node.click();
  });
  async function wrong(result = false) {
    await click('Wissen prüfen');
    assert.equal(find('#wissenscheck').open, true);
    assert.equal(document.querySelectorAll('#wissenscheck [role="group"] button').length, 4);
    await click('Wahl b');
    assert.ok(find('#wissenscheck .feedback').textContent.includes('Erklärung 1'));
    if (result) {
      await click('Nächste Frage'); await click('Wahl c'); await click('Nächste Frage');
      await click('Wahl a'); await click('Ergebnis ansehen');
      assert.equal(mistakeRows().length, 2);
      assert.match(find('#wissenscheck').textContent, /1 von 3 richtig/);
    }
  }
  const state = () => ({ progress: progress.at(-1), records: [...records], question: find('#current-question')?.textContent,
    choice: find('#wissenscheck [aria-pressed="true"]')?.textContent, mistakes: mistakeRows().map(row => row.querySelector('h5').textContent) });
  const fail = (type, call = calls.at(-1)) => act(() => {
    assert.ok(call);
    if (type === 'false') call.resolve(false);
    else call.reject(Object.assign(new Error('synthetic failure'), { cancelled: type === 'cancel' }));
  });
  async function commit(call) {
    router.asPath = call.href;
    window.history.replaceState(null, '', call.href);
    await render();
    await act(() => call.resolve(true));
  }
  await render();
  return { menu, calls, click, wrong, state, fail, commit, router, act, render, scrolls };
}

function visibleAlert(container) {
  assert.equal(alerts().length, 1, 'Only the affected control has a navigation error');
  const [alert] = alerts();
  assert.ok(container.contains(alert), 'The alert must be in the active view');
  assert.equal(alert.closest('details:not([open]), [inert], [hidden], [aria-hidden="true"]'), null);
  assert.match(alert.textContent, /Lektion/);
  assert.doesNotMatch(alert.textContent, /synthetic failure/);
}

for (const result of [false, true]) for (const failure of ['false', 'reject']) {
  test(`${result ? 'Mistake row' : 'Answer feedback'} shows ${failure} inline and can retry without another answer`, async t => {
    const h = await fixture(t);
    await h.wrong(result);
    const target = () => result ? mistakeRows()[1] : find('#wissenscheck .feedback');
    const before = h.state();
    await h.click(target().querySelector('a[href="#lesson-zwei"]'));
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].href, base + '#lesson-zwei');
    await h.fail(failure);
    visibleAlert(target());
    assert.equal(h.menu.open, false);
    assert.equal(h.menu.querySelector('[role="alert"]'), null);
    assert.equal(window.location.hash, '#wissenscheck');
    assert.equal(find('#current-lesson-heading').textContent, 'Lektion eins');
    assert.deepEqual(h.state(), before);
    await h.click(target().querySelector('a[href="#lesson-zwei"]'));
    assert.equal(h.calls.length, 2);
    assert.equal(h.calls[1].href, h.calls[0].href);
    assert.equal(alerts().length, 0);
    await h.commit(h.calls[1]);
    assert.equal(find('#current-lesson-heading').textContent, 'Lektion zwei');
    assert.equal(alerts().length, 0);
    assert.deepEqual(h.state(), before);
  });
}

for (const result of [false, true]) {
  test(`Late failure cannot leak into the next ${result ? 'practice round' : 'question'} even for the same lesson`, async t => {
    const h = await fixture(t);
    await h.wrong(result);
    const source = result ? mistakeRows()[0] : find('#wissenscheck .feedback');
    await h.click(source.querySelector('a[href="#lesson-zwei"]'));
    await h.click(result ? 'Nur Fehler üben (2)' : 'Nächste Frage');
    await h.click('Wahl d');
    const before = h.state();
    assert.equal(before.question, result ? 'Testfrage 1' : 'Testfrage 2');
    await h.fail('reject');
    assert.equal(alerts().length, 0);
    assert.deepEqual(h.state(), before);
  });
}

test('Cancellation is silent and a second mistake row supersedes a pending request for the same destination', async t => {
  const h = await fixture(t);
  await h.wrong(true);
  const link = index => mistakeRows()[index].querySelector('a[href="#lesson-zwei"]');
  await h.click(link(0)); await h.fail('cancel');
  assert.equal(alerts().length, 0);
  await h.click(link(0)); await h.click(link(1));
  assert.equal(h.calls.length, 3);
  await h.fail('reject', h.calls[1]);
  assert.equal(alerts().length, 0);
  await h.fail('false', h.calls[2]);
  visibleAlert(mistakeRows()[1]);
});

test('The lower menu owns failures of its own lesson selection while the quiz is open', async t => {
  const h = await fixture(t);
  await h.wrong();
  const before = h.state();
  await h.click(h.menu.querySelector('summary'));
  await React.act(async () => new Promise(resolve => window.setTimeout(resolve, 15)));
  assert.ok(h.menu.open);
  assert.ok(find('#root').hasAttribute('inert'));
  await h.click(find('#lesson-selection [data-menu-choice="1"]'));
  await h.fail('reject');
  visibleAlert(find('#jl-page-menu'));
  assert.equal(find('main [role="alert"]'), null);
  assert.deepEqual(h.state(), before);
});

for (const [current, next, label] of [['eins', 'zwei', 'Nächste Lektion'], ['zwei', 'eins', 'Vorherige Lektion']]) {
  test(`${label} reports a failed page turn in the reading view, outside the menu and quiz`, async t => {
    const h = await fixture(t, '#lesson-' + current);
    await h.click(label);
    assert.equal(h.calls[0].href, base + '#lesson-' + next);
    await h.fail('false');
    visibleAlert(find('main'));
    assert.equal(find('#wissenscheck [role="alert"]'), null);
    assert.equal(find('#current-lesson-heading').textContent, 'Lektion ' + current);
    assert.equal(window.location.hash, '#lesson-' + current);
    assert.deepEqual(h.state().records, []);
  });
}

const back = () => find('[data-course-quiz-return]');
const lessonLink = () => find('#wissenscheck .feedback a[href^="#lesson-"]');
const held = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))].onClick;

test('Only a committed visit offers a return, at the exact explanation even if the quiz was collapsed', async t => {
  const h = await fixture(t);
  await h.click('Wissen prüfen');
  assert.ok(!back() && !lessonLink());
  assert.ok(!find('#course-feedback-title'));
  await h.click('Wahl b');
  const answered = h.state();
  await h.click(lessonLink());
  await h.act(() => h.calls[0].resolve(true));
  assert.ok(!back());
  await h.commit(h.calls[0]);
  assert.equal(back().textContent, 'Zurück zur Erklärung');
  assert.ok(find('article').contains(back()));
  assert.ok(!find('article a[href="#wissenscheck"]'));
  const stale = held(back());
  await h.click(find('#wissenscheck summary'));
  await React.act(async () => new Promise(resolve => window.setTimeout(resolve, 15)));
  assert.equal(find('#wissenscheck').open, false);
  await h.click(back());
  assert.equal(find('#wissenscheck').open, true);
  assert.equal(document.activeElement.id, 'course-feedback-title');
  assert.equal(h.scrolls.at(-1), 'course-feedback-title');
  assert.deepEqual(h.state(), answered);
  assert.equal(window.location.hash, '#lesson-zwei');
  assert.equal(window.history.length, 1);
  assert.equal(h.calls.length, 1);
  await h.click('Nächste Frage');
  const count = h.scrolls.length;
  await h.act(stale);
  assert.equal(h.scrolls.length, count);
  assert.ok(!back() && !lessonLink());
  assert.equal(h.state().question, 'Testfrage 2');
  assert.ok(find('article a[href="#wissenscheck"]'));
  assert.equal(h.state().records.length, 1);
});

test('Two mistakes on one lesson return to their own rows, including a same-URL reselection', async t => {
  const h = await fixture(t);
  await h.wrong(true);
  const result = h.state();
  await h.click(mistakeRows()[1].querySelector('a'));
  await h.commit(h.calls[0]);
  assert.equal(back().textContent, 'Zurück zu Fehler 2 von 2');
  await h.click(back());
  assert.ok(document.activeElement === mistakeRows()[1].querySelector('h5'));
  await h.click(mistakeRows()[0].querySelector('a'));
  assert.equal(h.calls.length, 1);
  assert.equal(back().textContent, 'Zurück zu Fehler 1 von 2');
  await h.click(back());
  assert.ok(document.activeElement === mistakeRows()[0].querySelector('h5'));
  assert.deepEqual(h.state(), result);
  assert.equal(window.history.length, 1);
  await h.click('Nur Fehler üben (2)');
  assert.ok(!back());
  assert.equal(h.state().records.length, 3);
  assert.equal(document.querySelectorAll('#wissenscheck .answer').length, 4);
  assert.ok(!find('#course-feedback-title'));
});

test('A native hash commit on an already displayed lesson works without a new router render', async t => {
  const h = await fixture(t);
  await h.wrong();
  await h.click('Nächste Frage'); await h.click('Wahl a');
  await h.click('Nächste Frage'); await h.click('Wahl a');
  await h.click(lessonLink());
  const setHash = href => h.act(() => {
    window.history.replaceState(null, '', href);
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  });
  await setHash(h.calls[0].href);
  assert.equal(find('#current-lesson-heading').textContent, 'Lektion eins');
  assert.equal(document.activeElement.id, 'current-lesson-heading');
  await h.click(back());
  assert.equal(document.activeElement.id, 'course-feedback-title');
  await h.commit(h.calls[0]);
  assert.ok(back(), 'The router catching up with a native hash cannot discard the reading context');
  await setHash(base + '#quellen');
  assert.ok(!back());
  await setHash(h.calls[0].href);
  assert.ok(!back());
});

for (const change of ['raw hash', 'query', 'account']) {
  test('A delayed rejection and captured reading action are ignored after changing ' + change, async t => {
    const h = await fixture(t);
    await h.wrong();
    const old = held(lessonLink());
    await h.click(lessonLink());
    if (change === 'raw hash') window.history.replaceState(null, '', base + '#quellen');
    if (change === 'query') h.router.query = { context:'other' };
    if (change === 'account') await h.act(() => window.dispatchEvent(new window.Event('jagdlatein-account-deleted')));
    await h.fail('reject');
    await h.act(() => old({ preventDefault() {} }));
    assert.equal(h.calls.length, 1);
    assert.equal(alerts().length, 0);
    assert.ok(!back());
    assert.equal(h.state().records.length, 1);
  });
}

test('No retained reading context after an unrelated lesson change or an account reset', async t => {
  const h = await fixture(t);
  await h.wrong();
  await h.click(lessonLink());
  await h.commit(h.calls[0]);
  const old = held(back());
  await h.click('Vorherige Lektion');
  await h.commit(h.calls[1]);
  assert.ok(!back());
  await h.click('Nächste Lektion');
  await h.commit(h.calls[2]);
  const count = h.scrolls.length;
  await h.act(old);
  assert.equal(h.scrolls.length, count);
  assert.ok(!back());
  await h.click(lessonLink());
  assert.ok(back());
  await h.act(() => window.dispatchEvent(new window.Event('jagdlatein-account-deleted')));
  assert.ok(!back());
  assert.equal(h.calls.length, 3);
});

for (const fromMenu of [true, false]) {
  test('Starting a practice round retires a pending ' + (fromMenu ? 'menu switch' : 'page turn'), async t => {
    const h = await fixture(t, '#lesson-eins');
    if (!fromMenu) await h.click('Nächste Lektion');
    await h.click(h.menu.querySelector('summary'));
    await React.act(async () => new Promise(resolve => window.setTimeout(resolve, 15)));
    if (fromMenu) await h.click(find('#lesson-selection [data-menu-choice="1"]'));
    await h.click(find('[data-course-lesson-practice]'));
    await h.fail('reject');
    assert.equal(h.calls.length, 1);
    assert.equal(h.state().question, 'Testfrage 3');
    assert.equal(alerts().length, 0);
    assert.ok(!back());
  });
}

test('A router notification before the window address cannot commit a stale lesson or forget the request', async t => {
  const h = await fixture(t);
  await h.wrong(true);
  await h.click(mistakeRows()[1].querySelector('a'));
  h.router.asPath = h.calls[0].href;
  await h.render();
  assert.equal(find('#current-lesson-heading').textContent, 'Lektion eins');
  assert.ok(!back());
  await h.commit(h.calls[0]);
  assert.equal(find('#current-lesson-heading').textContent, 'Lektion zwei');
  await h.click(back());
  assert.equal(document.activeElement.id, 'course-mistake-2');
});

test('A held return for the same URL cannot close the sources or open an obsolete mistake', async t => {
  const h = await fixture(t);
  await h.wrong(true);
  await h.click(mistakeRows()[0].querySelector('a'));
  await h.commit(h.calls[0]);
  const old = held(back());
  await h.click(mistakeRows()[1].querySelector('a'));
  await h.click(find('#wissenscheck summary'));
  await h.click(find('#quellen summary'));
  await React.act(async () => new Promise(resolve => window.setTimeout(resolve, 15)));
  const count = h.scrolls.length;
  await h.act(old);
  assert.equal(h.scrolls.length,count);
  assert.equal(find('#wissenscheck').open,false);
  assert.equal(find('#quellen').open,true);
  await h.click(back());
  assert.equal(find('#quellen').open,false);
  assert.equal(document.activeElement.id,'course-mistake-2');
});

for (const cause of ['inert','hash','deletion']) {
  test('No return scroll into a retired or inaccessible course on ' + cause, async t => {
    const h = await fixture(t);
    await h.wrong(true);
    await h.click(mistakeRows()[0].querySelector('a'));
    await h.commit(h.calls[0]);
    const action = held(back());
    if (cause === 'inert') find('main').setAttribute('inert','');
    else find('#course-mistake-1').addEventListener('focus', () => {
      if (cause === 'hash') window.history.replaceState(null, '', base + '#quellen');
      else window.dispatchEvent(new window.Event('jagdlatein-account-deleted'));
    }, { once:true });
    const count = h.scrolls.length;
    await h.act(action);
    assert.equal(h.scrolls.length,count);
    assert.equal(h.calls.length,1);
    assert.equal(h.state().records.length,3);
  });
}

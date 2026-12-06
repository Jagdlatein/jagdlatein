// Real React/DOM lifecycle with synthetic questions and isolated browser doubles.
// No account, live network, real browser storage or maintained subject data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const review = createLoader()('lib/daily-review.js');
const questions = ['one', 'two'].map((suffix, index) => ({
  id: `review-lifetime-${suffix}`, category: 'wildkunde', q: `Synthetic question ${index + 1}?`,
  answers: ['a', 'b', 'c', 'd'].map(id => ({ id, text: `Synthetic ${suffix} ${id}` })),
  correct: ['a'], explain: `Hidden synthetic explanation ${suffix}`,
  courseTitle: 'Synthetic course', href: '/kurse/synthetic-course', sources: [],
}));
const pool = questions.map(({ id, category }) => ({ id, category }));
const settle = async () => { for (let index = 0; index < 8; index++) await Promise.resolve(); };
const handler = node => { assert.ok(node); return node[Object.keys(node).find(key => key.startsWith('__reactProps$'))].onClick; };
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

async function fixture(t) {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'https://jagdlatein.invalid/lernen/fuenf-minuten' });
  const saved = new Map(), values = new Map(), storage = [], records = [], requests = [], navigations = [], focus = [], menu = [];
  Object.defineProperty(dom.window, 'localStorage', { configurable: true, value: {
    getItem(key) { storage.push({ operation: 'get', key }); return values.get(key) ?? null; },
    setItem(key, value) { storage.push({ operation: 'set', key, value }); values.set(key, value); },
    removeItem(key) { storage.push({ operation: 'remove', key }); values.delete(key); },
  } });
  dom.window.HTMLElement.prototype.scrollIntoView = function() { focus.push({ operation: 'scroll', id: this.id }); };
  dom.window.scrollTo = () => focus.push({ operation: 'scroll-window' });
  const realFocus = dom.window.HTMLElement.prototype.focus;
  dom.window.HTMLElement.prototype.focus = function(options) { focus.push({ operation: 'focus', id: this.id }); return realFocus.call(this, options); };
  const router = { isReady: true, query: {}, asPath: '/lernen/fuenf-minuten', push(href) {
    const operation = { href, ...deferred() }; navigations.push(operation); return operation.promise;
  } };
  const fetcher = (url, options) => {
    assert.match(url, /^\/api\/lernen\/wiederholung\?ids=/);
    const operation = { url, options, ...deferred() }; requests.push(operation); return operation.promise;
  };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, fetch: fetcher, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const wrap = value => ({ __esModule: true, default: value });
  const Component = createLoader({
    'next/router': { useRouter: () => router },
    'next/link': ({ children, href }) => React.createElement('a', { href }, children),
    './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)),
    './PageMenu': { ...wrap(({ children }) => React.createElement('aside', null, children)), openPageMenu() { menu.push('open'); }, closePageMenu() { menu.push('close'); } },
    '../lib/daily-review': { ...review, recordReviewAnswer(...args) { records.push(args); return review.recordReviewAnswer(...args); } },
  })('components/DailyReview.js').default;
  let root = local('react-dom/client').createRoot(document.getElementById('root'));
  function Owner({ visible, afterRemoval }) {
    React.useLayoutEffect(() => { if (!visible) afterRemoval?.(); }, [visible, afterRemoval]);
    return visible ? React.createElement(Component, { pool }) : React.createElement('div', { id: 'successor' }, 'New view');
  }
  const act = action => React.act(async () => { action(); await settle(); });
  const render = (visible = true, afterRemoval) => act(() => root.render(React.createElement(React.StrictMode, null, React.createElement(Owner, { visible, afterRemoval }))));
  const button = text => [...document.querySelectorAll('button')].find(node => node.textContent === text);
  const choice = (id, value) => document.querySelector(`#${id} button[data-menu-choice="${value}"]`);
  const answerButtons = () => [...document.querySelectorAll('#review-content button')].filter(node => /^Synthetic (one|two) [a-d]$/.test(node.textContent));
  const click = text => act(() => { assert.ok(button(text), text); button(text).click(); });
  const ids = (request = requests.at(-1)) => new URL(request.url, 'https://example.invalid').searchParams.get('ids').split(',');
  async function respond(request = requests.at(-1), status = 200) {
    await act(() => request.resolve({ ok: status === 200, status, json: async () => status === 200
      ? { questions: ids(request).map(id => questions.find(item => item.id === id)) }
      : { message: 'Synthetic temporary failure' } }));
  }
  async function finish() {
    for (const [index, id] of ids().entries()) {
      await click(questions.find(item => item.id === id).answers.find(item => item.id === 'b').text);
      await click(index === questions.length - 1 ? 'Runde abschließen' : 'Nächste Frage');
    }
  }
  const effects = () => ({ storage: storage.length, records: records.length, requests: requests.length, navigations: navigations.length, focus: focus.length, menu: menu.length });
  const removed = () => {
    assert.equal(document.getElementById('review-content'), null);
    assert.ok(document.getElementById('successor'));
  };
  async function removeAndInvoke(actions) {
    await render(false, () => {
      removed(); const before = effects();
      actions.forEach(action => action());
      assert.deepEqual(effects(), before);
    });
  }
  async function unmount() { if (root) { await act(() => root.unmount()); root = null; } }
  t.after(async () => {
    await unmount(); dom.window.close();
    for (const [key, descriptor] of saved) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key];
  });
  await render();
  return { dom, router, act, render, button, choice, answerButtons, click, ids, respond, finish, effects, removeAndInvoke, storage, records, requests, navigations, values, unmount };
}

test('a connected StrictMode round keeps four neutral choices and records one explicit answer', async t => {
  const h = await fixture(t); await h.respond();
  assert.equal(h.answerButtons().length, 4); assert.equal(h.records.length, 0);
  assert.ok(h.answerButtons().every(node => !node.disabled));
  assert.equal(document.body.textContent.includes('Hidden synthetic explanation'), false);
  const answer = handler(h.answerButtons()[0]); await h.act(() => { answer(); answer(); });
  assert.equal(h.records.length, 1); assert.equal(h.storage.filter(item => item.operation === 'set').length, 1);
  assert.equal(document.body.textContent.includes('Hidden synthetic explanation'), true);
});

test('old answer/next callbacks cannot answer or skip the next question', async t => {
  const h = await fixture(t); await h.respond();
  const answer = handler(h.answerButtons()[0]); await h.act(answer);
  const next = handler(h.button('Nächste Frage')); await h.act(() => { next(); next(); answer(); });
  assert.equal(h.records.length, 1); assert.equal(h.answerButtons().length, 4);
  assert.equal(document.body.textContent.includes('Hidden synthetic explanation'), false);
});

test('parent layout removal blocks answer, history clearing and both navigation/focus menu paths', async t => {
  const h = await fixture(t); await h.respond();
  await h.removeAndInvoke([handler(h.answerButtons()[0]), handler(h.button('Wiederholungsverlauf entfernen')),
    handler(h.choice('review-mode', 'gemischt')), handler(h.choice('review-mode', 'fehler'))]);
});

test('the detached view gate runs before live router getters', async t => {
  const h = await fixture(t); await h.respond();
  const answer = handler(h.answerButtons()[0]), select = handler(h.choice('review-mode', 'fehler'));
  await h.render(false, () => {
    Object.defineProperty(h.router, 'asPath', { configurable: true, get() { throw new Error('Detached action read the router'); } });
    const before = h.effects(); assert.doesNotThrow(() => { answer(); select(); }); assert.deepEqual(h.effects(), before);
  });
});

test('a disconnected but retained content node cannot write, clear, fetch, navigate or focus', async t => {
  const h = await fixture(t); await h.respond();
  const actions = [handler(h.answerButtons()[0]), handler(h.button('Wiederholungsverlauf entfernen')), handler(h.choice('review-mode', 'gemischt')), handler(h.choice('review-mode', 'fehler'))];
  const node = document.getElementById('review-content'), parent = node.parentNode, next = node.nextSibling;
  await h.act(() => {
    node.remove(); assert.equal(node.isConnected, false); const before = h.effects();
    try { actions.forEach(action => action()); assert.deepEqual(h.effects(), before); }
    finally { parent.insertBefore(node, next); }
  });
});

test('layout removal blocks both completed-round restart and repeat-mistakes actions', async t => {
  const h = await fixture(t); await h.respond(); await h.finish();
  assert.equal(h.records.length, 2);
  await h.removeAndInvoke([handler(h.button('Neue kurze Runde')), handler(h.button('Diese Fehler üben')), handler(h.button('Wiederholungsverlauf entfernen'))]);
});

test('layout removal blocks the load-error retry', async t => {
  const h = await fixture(t); await h.respond(h.requests.at(-1), 503);
  await h.removeAndInvoke([handler(h.button('Erneut versuchen'))]);
});

test('layout removal blocks the cleared-history start action', async t => {
  const h = await fixture(t); await h.respond();
  await h.act(() => window.dispatchEvent(new h.dom.window.StorageEvent('storage', { key: review.REVIEW_STORAGE_KEY, newValue: null })));
  await h.removeAndInvoke([handler(h.button('Neue kurze Runde'))]);
});

test('a pending load resolved during layout removal cannot repaint, focus or record and is aborted', async t => {
  const h = await fixture(t), request = h.requests.at(-1), before = h.effects();
  await h.render(false, () => request.resolve({ ok: true, status: 200, json: async () => ({ questions: h.ids(request).map(id => questions.find(item => item.id === id)) }) }));
  assert.equal(request.options.signal.aborted, true);
  assert.deepEqual(h.effects(), before); assert.equal(document.querySelector('main'), null);
});

test('a pending menu navigation resolved during layout removal cannot focus or restart', async t => {
  const h = await fixture(t); await h.respond();
  await h.act(() => h.choice('review-mode', 'fehler').click());
  assert.equal(h.navigations.length, 1); const before = h.effects();
  await h.render(false, () => h.navigations[0].resolve(true));
  assert.deepEqual(h.effects(), before); assert.equal(document.querySelector('main'), null);
});

test('a connected completed round can repeat mistakes, while old completed controls cannot replace it', async t => {
  const h = await fixture(t); await h.respond(); await h.finish();
  const restart = handler(h.button('Neue kurze Runde')), repeat = handler(h.button('Diese Fehler üben'));
  const before = h.requests.length; await h.act(repeat); assert.equal(h.requests.length, before + 1);
  await h.act(() => { repeat(); restart(); }); assert.equal(h.requests.length, before + 1);
  await h.respond(); assert.equal(h.answerButtons().length, 4);
  assert.equal(document.body.textContent.includes('Hidden synthetic explanation'), false);
});

test('ordinary history clearing can reload and a new mounted owner can answer after the old owner leaves', async t => {
  const h = await fixture(t); await h.respond();
  const oldAnswer = handler(h.answerButtons()[0]);
  await h.click('Wiederholungsverlauf entfernen'); assert.equal(h.storage.filter(item => item.operation === 'remove').length, 1);
  await h.respond(); assert.equal(h.answerButtons().length, 4);
  await h.render(false); await h.render(); await h.respond();
  await h.act(oldAnswer); assert.equal(h.records.length, 0);
  await h.act(handler(h.answerButtons()[0])); assert.equal(h.records.length, 1);
});

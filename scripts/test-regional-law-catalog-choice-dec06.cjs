// Native React/DOM checks with synthetic legal text, routing and network only.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react'), { createRoot } = local('react-dom/client');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const { answerOrder } = createLoader()('lib/answer-order.js');
const base = '/jagdrecht/ch?region=SG&ansicht=fragen';
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const propsOf = node => { const key = Object.keys(node).find(key => key.startsWith('__reactProps$')); assert.ok(key); return node[key]; };
function bundle(code = 'SG') {
  const article = { id: 'synthetic-article', topic: 'pruefung', regionCode: code, regionName: code,
    title: 'Synthetic norm', lawTitle: `Synthetic ${code} law`, citation: 'Art. 1', officialTextCitation: 'Art. 1 Abs. 1',
    officialText: `Synthetic ${code} official excerpt.`, learningReviewed: true, summary: 'Synthetic learning text.', reviewedOn: '2026-10-23',
    sources: [{ title: 'Synthetic original source', publisher: 'Synthetic publisher', kind: 'law', url: 'https://example.invalid/original' }] };
  return { country: 'CH', region: { code, name: code, officialUrl: 'https://example.invalid/law', lawTitle: article.lawTitle }, articles: [article],
    questions: [1, 2].map(index => ({ id: `synthetic-question-${index}`, articleId: article.id, topic: 'pruefung', regionCode: code,
      prompt: `Synthetic question ${index}?`, context: `Synthetic scope ${code}`, format: 'single',
      options: [{ id: 'a', text: 'Synthetic first option' }, { id: 'b', text: 'Synthetic second option' }, { id: 'c', text: 'Synthetic third option' }, { id: 'd', text: 'Synthetic fourth option' }],
      correctIds: ['b'], explanation: `Synthetic explanation ${index}.`, sourceIds: [] })), sources: [] };
}
async function fixture(t) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid' + base, pretendToBeVisual: true });
  const restore = new Map(), requests = [], writes = [], pushes = [], preferenceWrites = [];
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })) {
    restore.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  restore.set('fetch', Object.getOwnPropertyDescriptor(globalThis, 'fetch'));
  globalThis.fetch = (url, options) => {
    assert.match(url, /^\/api\/jagdrecht\/region\?/);
    let resolve; const promise = new Promise(done => { resolve = done; }); requests.push({ url, options, resolve }); return promise;
  };
  dom.window.Storage.prototype.getItem = () => null;
  dom.window.Storage.prototype.setItem = (key, value) => preferenceWrites.push({ key, value });
  dom.window.scrollTo = () => {};
  const router = { isReady: true, asPath: base, query: { region: 'SG', ansicht: 'fragen' }, push(href) { pushes.push(href); return Promise.resolve(false); } };
  const empty = { __esModule: true, default: () => null };
  const hooks = { ...React, useState(initial) { const [value, setValue] = React.useState(initial); return [value, next => { writes.push(next); setValue(next); }]; } };
  const load = createLoader({ react: hooks, 'next/router': { useRouter: () => router }, './Seo': empty, './ExamProfileSummary': empty,
    '../lib/use-exam-profile': { useExamProfile: () => ({ profile: null, ready: true }) },
    './PageMenu': { ...empty, openPageMenu() {}, closePageMenu() {}, resetPageMenuPosition() {} } });
  const Component = load('components/RegionalLawLearning.js').default, host = dom.window.document.getElementById('root'), root = createRoot(host);
  const props = { country: 'CH', name: 'Schweiz', regionLabel: 'Kanton', regions: [{ code: 'SG', name: 'SG' }, { code: 'ZH', name: 'ZH' }] };
  let probe = null, mounted = true;
  function Wrapper() { React.useLayoutEffect(() => { const action = probe; probe = null; action?.(); }); return React.createElement(Component, props); }
  async function render(beforeCleanup) { probe = beforeCleanup || null; await React.act(async () => { root.render(React.createElement(Wrapper)); await tick(); }); }
  async function respond(index, value) { await React.act(async () => { requests[index].resolve({ ok: true, json: async () => value }); await tick(); }); }
  async function route(href, beforeCleanup) {
    dom.window.history.pushState({}, '', href); router.asPath = href;
    router.query = Object.fromEntries(new URL(href, 'https://example.invalid').searchParams);
    await render(beforeCleanup);
  }
  const questions = () => [...host.querySelectorAll('section[aria-labelledby="law-catalog-heading"] > details')];
  const options = row => [...row.querySelectorAll(':scope > [role="group"] > button')];
  const option = (row, id) => { const node = options(row).find(node => node.textContent === bundle().questions[0].options.find(item => item.id === id).text); assert.ok(node); return node; };
  const solution = row => row.querySelector(':scope > details');
  const neutral = row => {
    assert.equal(options(row).length, 4); assert.equal(solution(row), null);
    assert.ok(options(row).every(node => node.getAttribute('aria-pressed') === 'false' && node.getAttribute('aria-disabled') === 'false'));
    assert.doesNotMatch(row.textContent, /Richtige Antwort|Lösung anzeigen|Synthetic explanation|official excerpt/);
  };
  const click = async node => React.act(async () => { node.click(); await tick(); });
  async function unmount() { if (mounted) { mounted = false; await React.act(async () => root.unmount()); } }
  t.after(async () => { await unmount(); dom.window.close(); for (const [key, descriptor] of restore) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; });
  const data = bundle(); await render(); await respond(0, data);
  return { dom, host, router, data, requests, writes, pushes, preferenceWrites, questions, options, option, solution, neutral, click, render, respond, route, unmount };
}

test('Each catalog question withholds solution, explanation and excerpt until its own native choice', async t => {
  const s = await fixture(t), [first, second] = s.questions();
  s.neutral(first); s.neutral(second);
  assert.deepEqual(s.options(first).map(node => node.textContent), answerOrder(bundle().questions[0].options, bundle().questions[0].id).map(index => bundle().questions[0].options[index].text));
  assert.ok(s.host.textContent.includes('Synthetic scope SG'));
  const sources = [...s.host.querySelectorAll('details')].find(node => node.querySelector(':scope > summary')?.textContent === 'Ergänzende Quellen, Rechtsstand und Umfang');
  assert.ok(sources); assert.equal(sources.open, false); assert.ok(sources.querySelector('a[href="https://example.invalid/original"]'));
  const boundary = [...s.host.querySelectorAll('p')].find(node => node.textContent.includes('noch nicht sämtliche Gesetze'));
  assert.ok(boundary); assert.equal(boundary.closest('details'), null);
  first.querySelector(':scope > summary').click();
  const wrong = s.option(first, 'a'), staleCorrect = propsOf(s.option(first, 'b')).onClick, duplicate = propsOf(wrong).onClick;
  wrong.focus(); const before = s.writes.length;
  await React.act(async () => { wrong.click(); staleCorrect(); duplicate(); assert.equal(s.writes.length, before + 1, 'One synchronous answer transition'); await tick(); });
  assert.equal(s.dom.window.document.activeElement, wrong);
  assert.equal(first.querySelector('[role="status"]').textContent, 'Deine Antwort ist falsch.');
  assert.equal(first.querySelectorAll('[aria-pressed="true"]').length, 1); assert.equal(wrong.getAttribute('aria-pressed'), 'true');
  assert.ok(s.options(first).every(node => node.getAttribute('aria-disabled') === 'true'));
  const solution = s.solution(first); assert.ok(solution); assert.equal(solution.open, false);
  await s.click(solution.querySelector(':scope > summary'));
  assert.ok(solution.textContent.includes('Synthetic second option')); assert.ok(solution.textContent.includes('Synthetic explanation 1.'));
  assert.equal(solution.querySelector('blockquote').textContent, bundle().articles[0].officialText);
  assert.ok(solution.textContent.includes(bundle().articles[0].officialTextCitation));
  s.neutral(second); second.querySelector(':scope > summary').click();
  await s.click(s.option(second, 'b'));
  assert.equal(second.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
  assert.ok(s.solution(second)); assert.equal(s.solution(second).open, false);
  await s.render();
  assert.equal(first.querySelector('[role="status"]').textContent, 'Deine Antwort ist falsch.');
  assert.equal(second.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
  assert.deepEqual(s.pushes, []); assert.equal(s.requests.length, 1);
});

test('Parent selection changes retire captured catalog choices before passive cleanup and new questions stay neutral', async t => {
  const s = await fixture(t), oldRow = s.questions()[0], oldChoose = propsOf(s.option(oldRow, 'b')).onClick;
  let writesBeforeProbe;
  await s.route('/jagdrecht/ch?region=SG&artikel=synthetic-article', () => { writesBeforeProbe = s.writes.length; oldChoose(); assert.equal(s.writes.length, writesBeforeProbe); });
  assert.equal(s.questions().length, 0);
  assert.ok(s.host.textContent.includes('Synthetic learning text.'));
  assert.ok(s.host.textContent.includes('Synthetic SG official excerpt.'));
  await s.route(base); const first = s.questions()[0]; s.neutral(first);
  const stale = propsOf(s.option(first, 'a')).onClick;
  await s.route('/jagdrecht/ch?region=ZH&ansicht=fragen', () => { const before = s.writes.length; stale(); oldChoose(); assert.equal(s.writes.length, before); });
  assert.equal(s.questions().length, 0); assert.equal(s.requests.length, 2);
  await s.respond(1, bundle('ZH'));
  const replacement = s.questions()[0]; s.neutral(replacement); assert.ok(replacement.textContent.includes('Synthetic scope ZH'));
  const before = s.writes.length;
  await React.act(async () => { stale(); oldChoose(); await tick(); });
  assert.equal(s.writes.length, before); s.neutral(replacement);
  await s.click(s.option(replacement, 'b')); assert.equal(replacement.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
  assert.equal(s.solution(replacement).querySelector('blockquote').textContent, 'Synthetic ZH official excerpt.');
  assert.deepEqual(s.pushes, []);
});

test('Actual catalog unmount blocks retained native choices before any state setter is called', async t => {
  const s = await fixture(t), row = s.questions()[0], choose = propsOf(s.option(row, 'b')).onClick;
  await s.unmount(); const before = s.writes.length;
  await React.act(async () => { choose(); choose(); await tick(); });
  assert.equal(s.writes.length, before); assert.equal(s.host.textContent, ''); assert.deepEqual(s.pushes, []);
});

test('Replacing a same-ID question retires its old choices while another question keeps its own answer', async t => {
  const s = await fixture(t), [first, second] = s.questions();
  const stale = propsOf(s.option(first, 'b')).onClick;
  await s.click(s.option(first, 'a')); await s.click(s.option(second, 'b'));
  s.data.articles.push({ ...s.data.articles[0], id: 'synthetic-revised-article', officialText: 'Synthetic revised official excerpt.' });
  s.data.questions[0] = { ...s.data.questions[0], prompt: 'Synthetic revised question?', articleId: 'synthetic-revised-article', correctIds: ['d'], explanation: 'Synthetic revised explanation.' };
  await s.render(() => { const before = s.writes.length; stale(); assert.equal(s.writes.length, before); });
  s.neutral(first); assert.ok(first.textContent.includes('Synthetic revised question?'));
  assert.equal(second.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
  await s.click(s.option(first, 'd'));
  assert.equal(first.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
  assert.equal(s.solution(first).querySelector('blockquote').textContent, 'Synthetic revised official excerpt.');
  assert.ok(s.solution(first).textContent.includes('Synthetic revised explanation.'));
  const before = s.writes.length; await React.act(async () => { stale(); await tick(); }); assert.equal(s.writes.length, before);
});

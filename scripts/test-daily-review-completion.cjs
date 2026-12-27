// Actual React/DOM lifecycle and isolated localStorage/fetch doubles only.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const review = createLoader()('lib/daily-review.js');
const questions = Array.from({ length: 12 }, (_, index) => ({
  id: `wissen-completion-${index}`, category: index < 9 ? 'wildkunde' : 'hundewesen', q: `Vollständige eigene Testfrage ${index}?`,
  answers: ['a', 'b', 'c', 'd'].map(id => ({ id, text: `Antwort ${index}/${id}` })), correct: index % 2 === 0 ? ['a', 'c'] : ['a'],
  explain: `Vollständige vorhandene Erklärung ${index}: Erster Satz. Zweiter Satz mit einem eigenen Beispiel und einer Grenze.`,
  courseTitle: `Vorhandener Kurs ${index}`, href: `/kurse/testkurs-${index}#lesson-testlektion-${index}`,
  sources: [{ url: `https://sources.example.invalid/original-${index}`, label: `Originalquelle ${index}` }, { url: `https://sources.example.invalid/review-${index}`, title: `Einordnung ${index}` }],
  sourceScope: index % 2 === 0 ? 'lesson' : 'course', reviewedOn: '2026-10-12',
  ...(index % 2 === 0 ? { reading: { title: `Vorhandener Wissensabsatz ${index}`, paragraph: `Der vollständige Absatz ${index} bleibt mit allen Details und Grenzen unverändert lesbar.` } } : {}),
}));
const pool = questions.map(({ id, category }) => ({ id, category }));
const settle = async () => { for (let index = 0; index < 8; index++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const handler = node => { assert.ok(node); return node[Object.keys(node).find(key => key.startsWith('__reactProps$'))].onClick; };

async function fixture(t) {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'https://jagdlatein.invalid/lernen/fuenf-minuten' });
  const saved = new Map(), values = new Map(), writes = [], records = [], requests = [], navigations = [], menus = [];
  const storage = { getItem: key => values.get(key) ?? null, setItem(key, value) { values.set(key, value); writes.push({ key, value }); }, removeItem: key => values.delete(key) };
  Object.defineProperty(dom.window, 'localStorage', { value: storage, configurable: true });
  dom.window.HTMLElement.prototype.scrollIntoView = function() {}; dom.window.scrollTo = () => {};
  const router = { isReady: true, query: {}, asPath: '/lernen/fuenf-minuten', push(href) { const pending = { href, ...deferred() }; navigations.push(pending); return pending.promise; } };
  const fetcher = (url, options) => { const pending = { url, options, ...deferred() }; requests.push(pending); return pending.promise; };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, fetch: fetcher, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const wrap = value => ({ __esModule: true, default: value });
  const Component = createLoader({
    'next/router': { useRouter: () => router }, 'next/link': ({ href, children, prefetch, target, 'aria-label': label }) =>
      React.createElement('a', { href, target, 'aria-label': label, 'data-no-prefetch': prefetch === false ? 'true' : undefined }, children),
    './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)),
    './PageMenu': { ...wrap(({ children }) => React.createElement('aside', null, children)), openPageMenu(id) { menus.push(id); }, closePageMenu() {} },
    '../lib/daily-review': { ...review, recordReviewAnswer(...args) { records.push(args); return review.recordReviewAnswer(...args); } },
  })('components/DailyReview.js').default;
  let reactRoot = local('react-dom/client').createRoot(document.getElementById('root'));
  const act = action => React.act(async () => { action(); await settle(); });
  const render = () => act(() => reactRoot.render(React.createElement(Component, { pool })));
  const button = text => [...document.querySelectorAll('button')].find(node => node.textContent === text);
  const click = async text => { assert.ok(button(text), text); await act(() => button(text).click()); };
  const roundIds = (index = requests.length - 1) => new URL(requests[index].url, 'https://example.invalid').searchParams.get('ids').split(',');
  async function resolve(index = requests.length - 1, project = question => question) {
    const ids = roundIds(index);
    await act(() => requests[index].resolve({ ok: true, status: 200, json: async () => ({ questions: ids.map(id => questions.find(question => question.id === id)).map(project).reverse() }) }));
    return ids;
  }
  async function finish(wrong = new Set()) {
    const ids = roundIds();
    for (const [index, id] of ids.entries()) {
      const question = questions.find(item => item.id === id), chosen = wrong.has(id) ? 'b' : 'a';
      await click(question.answers.find(answer => answer.id === chosen).text);
      await click(index + 1 === ids.length ? 'Runde abschließen' : 'Nächste Frage');
    }
    return ids;
  }
  async function route(query, hash = '') {
    router.query = query; router.asPath = '/lernen/fuenf-minuten' + (Object.keys(query).length ? '?' + new URLSearchParams(query) : '') + hash;
    dom.window.history.replaceState(null, '', router.asPath); await render();
  }
  async function unmount() { if (reactRoot) { await React.act(async () => reactRoot.unmount()); reactRoot = null; } }
  t.after(async () => { await unmount(); dom.window.close(); for (const [key, value] of saved) value ? Object.defineProperty(globalThis, key, value) : delete globalThis[key]; });
  await render();
  return { requests, navigations, menus, writes, records, values, act, render, button, click, roundIds, resolve, finish, route, unmount, text: () => document.querySelector('main').textContent };
}

function finalSources() { return [...document.querySelectorAll('#review-content > details')].find(node => /^Quellen (?:zur beantworteten Frage|zu den nachgelesenen Fragen)$/.test(node.querySelector('summary')?.textContent || '')); }

test('Daily review starts with the question and four choices. The short instruction disappears after answering, the schedule stays available below.', async t => {
  const h = await fixture(t);
  const ids = await h.resolve();
  const first = questions.find(item => item.id === ids[0]);
  const content = document.getElementById('review-content');
  const card = content.firstElementChild;
  assert.equal(card.querySelector('#review-question-title').textContent, first.q);
  assert.equal(card.querySelectorAll('[role="group"][aria-labelledby="review-question-title"] button').length, 4);
  assert.match(card.textContent, /Wähle eine Antwort\. Es gibt kein Zeitlimit\./);
  assert.ok(!card.textContent.includes(first.explain));
  const method = content.querySelector('details');
  assert.equal(method.open, false);
  assert.match(method.textContent, /bis zu acht Fragen/);
  assert.match(method.textContent, /nach zehn Minuten/);
  assert.match(method.textContent, /1, 3, 7, 14 und 30 Tage/);
  assert.match(method.textContent, /bleiben auf dem Gerät/);
  await h.click(first.answers[0].text);
  assert.ok(card.textContent.includes(first.explain));
  assert.doesNotMatch(card.textContent, /Wähle eine Antwort/);
  await h.click('Nächste Frage');
  assert.doesNotMatch(content.textContent, /Wähle eine Antwort/);
  assert.equal(finalSources(), undefined);
});

test('Each verdict follows the actual four options, then a single advance action precedes the uncut reading', async t => {
  const h = await fixture(t);
  const scrolls = [];
  window.HTMLElement.prototype.scrollIntoView = function (options) { scrolls.push([this, options.block]); };
  const ids = await h.resolve();
  const card = document.getElementById('review-content').firstElementChild;
  const before = (first, last) => assert.ok(first.compareDocumentPosition(last) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  for (const [index, id] of ids.entries()) {
    const item = questions.find(q => q.id === id);
    const context = card.querySelector('#review-question-context');
    assert.ok(context.textContent.includes(`Frage ${index + 1} von ${ids.length}`));
    assert.equal(document.activeElement.getAttribute('aria-describedby'), context.id);
    assert.deepEqual(scrolls.at(-1), [context, 'start']);
    const answers = [...card.querySelectorAll('[role="group"] button')];
    assert.equal(answers.length, 4);
    assert.ok(answers.every(button => !button.disabled && !button.querySelector('span')));
    assert.equal(card.querySelector('[role="status"], a'), null);
    const chosen = index % 2 ? 'a' : 'b';
    const actual = item.answers.map(answer => [answer, h.button(answer.text)]);
    await h.click(item.answers.find(answer => answer.id === chosen).text);
    for (const [answer, button] of actual) {
      assert.ok(button.disabled);
      const label = button.querySelector('span')?.textContent;
      assert.equal(label, item.correct.includes(answer.id)
        ? (chosen === answer.id ? 'Richtig gewählt' : 'Richtige Antwort')
        : (chosen === answer.id ? 'Deine Antwort · falsch' : undefined));
    }
    const feedback = card.querySelector('[role="status"]');
    assert.ok(feedback.textContent.includes(item.explain));
    if (chosen === 'b') for (const answer of item.answers.filter(answer => item.correct.includes(answer.id))) {
      assert.ok(feedback.textContent.includes(answer.text), 'The status announces all correct answers on a miss');
    }
    assert.deepEqual(scrolls.at(-1), [feedback.querySelector('h3'), 'nearest']);
    const action = index + 1 === ids.length ? 'Runde abschließen' : 'Nächste Frage';
    assert.equal([...card.querySelectorAll('button')].filter(b => b.textContent === action).length, 1);
    before(feedback, h.button(action));
    if (item.reading) {
      const reading = document.getElementById('reading-' + item.id);
      before(h.button(action), reading);
      assert.ok(reading.parentNode.textContent.includes(item.reading.paragraph));
    }
    before(h.button(action), card.querySelector('a'));
    await h.click(action);
  }
  assert.equal(h.writes.length, ids.length);
  assert.equal(h.requests.length, 1);
  assert.equal(h.navigations.length, 0);
  assert.equal(document.activeElement.id, 'review-question-title');
  for (const label of ['Diese Fehler üben', 'Neue kurze Runde']) {
    assert.equal([...document.querySelectorAll('#review-content button')].filter(b => b.textContent === label).length, 1);
    before(document.activeElement, h.button(label));
    before(h.button(label), document.getElementById('review-mistakes-title'));
  }
  await h.click('Diese Fehler üben');
  before(document.querySelector('#review-content [role="status"]'), h.button('Diese Fehler üben'));
  await h.act(() => h.requests[1].reject(new Error('Testfehler')));
  before(document.querySelector('#review-content [role="alert"]'), h.button('Diese Fehler üben'));
  assert.equal(h.writes.length, ids.length);
});

test('A completed mixed round shows every actual mistake, selected ID text, all correct answers and full existing teaching content', async t => {
  const h = await fixture(t); const ids = await h.resolve(), wrong = new Set([ids[0], ids[2]]); await h.finish(wrong);
  assert.match(h.text(), /6 von 8 richtig/); assert.equal(h.records.length, 8);
  const articles = [...document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article')]; assert.equal(articles.length, 2);
  for (const [index, id] of [...wrong].entries()) {
    const question = questions.find(item => item.id === id), text = articles[index].textContent;
    assert.ok(text.includes(question.q) && text.includes(question.answers.find(answer => answer.id === 'b').text));
    for (const id of question.correct) assert.ok(text.includes(question.answers.find(answer => answer.id === id).text));
    assert.ok(text.includes(question.explain));
    if (question.reading) assert.ok(text.includes(question.reading.title) && text.includes(question.reading.paragraph));
    assert.equal(articles[index].querySelector('a').getAttribute('href'), question.href);
    assert.ok(!articles[index].querySelector('details'));
  }
  for (const id of ids.filter(id => !wrong.has(id))) assert.ok(!articles.some(article => article.textContent.includes(questions.find(item => item.id === id).q)));
  assert.equal(document.activeElement.id, 'review-question-title');
});

test('Sources for feedback and all final mistakes appear once in a closed final block after teaching and round controls', async t => {
  const h = await fixture(t); const ids = await h.resolve(); const first = questions.find(item => item.id === ids[0]);
  assert.equal(finalSources(), undefined); await h.click(first.answers.find(answer => answer.id === 'b').text);
  let sources = finalSources(); assert.ok(sources); assert.equal(sources.open, false); assert.equal(sources, document.getElementById('review-content').lastElementChild);
  assert.ok(h.text().indexOf(first.explain) < h.text().indexOf('Quellen zur beantworteten Frage'));
  assert.equal(sources.querySelectorAll('a').length, first.sources.length);
  await h.click('Nächste Frage'); assert.equal(finalSources(), undefined);
  const remaining = ids.slice(1);
  for (const [index, id] of remaining.entries()) { const question = questions.find(item => item.id === id); await h.click(question.answers.find(answer => answer.id === (index === 0 ? 'b' : 'a')).text); await h.click(index + 1 === remaining.length ? 'Runde abschließen' : 'Nächste Frage'); }
  sources = finalSources(); assert.equal(sources.open, false); assert.equal(sources, document.getElementById('review-content').lastElementChild);
  const reviewed = ids.slice(0, 2).map(id => questions.find(item => item.id === id));
  assert.deepEqual([...sources.querySelectorAll('a')].map(link => link.href), reviewed.flatMap(question => question.sources.map(source => source.url)));
  assert.ok(h.text().indexOf('Neue kurze Runde') < h.text().indexOf('Quellen zu den nachgelesenen Fragen'));
  assert.ok(sources.textContent.includes('Quellen zur passenden Lektion') || sources.textContent.includes('Quellen der Lerneinheit'));
});

test('An all-correct round has a clear short result without an empty mistake section or answer-source block', async t => {
  const h = await fixture(t); await h.resolve(); await h.finish();
  assert.match(h.text(), /8 von 8 richtig/); assert.match(h.text(), /Alle Antworten dieser Runde sind richtig/);
  assert.equal(document.getElementById('review-mistakes-title'), null); assert.equal(finalSources(), undefined);
  assert.ok(h.button('Neue kurze Runde')); assert.equal(h.records.length, 8);
});

test('A deliberately opened question source stays open on the same question but completion starts its own closed source block', async t => {
  const h = await fixture(t); const ids = await h.resolve();
  for (const id of ids.slice(0, -1)) { const question = questions.find(item => item.id === id); await h.click(question.answers.find(answer => answer.id === 'a').text); await h.click('Nächste Frage'); }
  const last = questions.find(item => item.id === ids.at(-1)); await h.click(last.answers.find(answer => answer.id === 'b').text);
  const questionSources = finalSources(); questionSources.open = true;
  await h.render(); assert.equal(finalSources(), questionSources); assert.equal(questionSources.open, true);
  await h.click('Runde abschließen');
  assert.notEqual(finalSources(), questionSources); assert.equal(questionSources.isConnected, false); assert.equal(finalSources().open, false);
  assert.equal(finalSources().querySelector('h3').textContent, last.q);
});

test('Answer IDs remain only in the local round: storage schema and outgoing request fields stay exact', async t => {
  const h = await fixture(t); const ids = await h.resolve(); await h.finish(new Set(ids));
  assert.equal(h.records.length, 8); assert.ok(h.records.every(args => args.length === 2 && typeof args[0] === 'string' && typeof args[1] === 'boolean'));
  assert.equal(h.requests.length, 1); assert.deepEqual([...new URL(h.requests[0].url, 'https://example.invalid').searchParams.keys()], ['ids']);
  for (const write of h.writes) {
    assert.equal(write.key, review.REVIEW_STORAGE_KEY); const saved = JSON.parse(write.value); assert.deepEqual(Object.keys(saved).sort(), ['entries', 'version']);
    for (const entry of Object.values(saved.entries)) assert.deepEqual(Object.keys(entry).sort(), ['due', 'lastEvent', 'lastSeen', 'mistakes', 'seen', 'streak']);
    for (const question of questions) for (const answer of question.answers) assert.ok(!write.value.includes(answer.text));
  }
  assert.equal(h.navigations.length, 0); assert.equal(document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article').length, 8);
});

test('Rapid duplicate/stale answers and advances cannot duplicate either history or the final mistake entry', async t => {
  const h = await fixture(t); const ids = await h.resolve(), first = questions.find(item => item.id === ids[0]);
  const answer = handler(h.button(first.answers.find(item => item.id === 'b').text)); await h.act(() => { answer(); answer(); });
  assert.equal(h.records.length, 1); const next = handler(h.button('Nächste Frage')); await h.act(() => { next(); next(); answer(); }); assert.equal(h.records.length, 1);
  for (const [index, id] of ids.slice(1).entries()) { const question = questions.find(item => item.id === id); await h.click(question.answers.find(item => item.id === 'a').text); await h.click(index === ids.length - 2 ? 'Runde abschließen' : 'Nächste Frage'); }
  await h.act(() => { answer(); next(); });
  assert.equal(h.records.length, 8); assert.equal(document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article').length, 1);
});

test('Restart clears only the temporary mistake view and old finished controls cannot replace the new round', async t => {
  const h = await fixture(t); const ids = await h.resolve(); await h.finish(new Set([ids[0]])); const restart = handler(h.button('Neue kurze Runde'));
  const before = h.writes.length; await h.act(restart); assert.equal(document.getElementById('review-mistakes-title'), null); assert.equal(finalSources(), undefined);
  assert.equal(h.requests.length, 2); await h.act(restart); assert.equal(h.requests.length, 2); assert.equal(h.writes.length, before);
  await h.resolve(); const question = questions.find(item => item.id === h.roundIds()[0]); await h.click(question.answers.find(item => item.id === 'a').text);
  assert.equal(h.records.length, 9); assert.equal(h.writes.length, before + 1);
});

test('Committed filters replace the temporary completion view while stale old actions and unmounted callbacks stay blocked', async t => {
  const h = await fixture(t); const ids = await h.resolve(); await h.finish(new Set([ids[0]])); const restart = handler(h.button('Neue kurze Runde'));
  const before = h.writes.length; await h.route({ kategorie: 'hundewesen' }); assert.equal(document.getElementById('review-mistakes-title'), null);
  await h.act(restart); assert.equal(h.requests.length, 2); await h.resolve();
  assert.ok(h.roundIds().every(id => questions.find(item => item.id === id).category === 'hundewesen'));
  const answer = handler(h.button(questions.find(item => item.id === h.roundIds()[0]).answers.find(item => item.id === 'b').text));
  await h.unmount(); await h.act(() => { answer(); restart(); }); assert.equal(h.writes.length, before); assert.equal(h.requests.length, 2);
});

const cardLinks = (root = document) => [...root.querySelectorAll('a[href^="/lernen/lernkarten"]')];
const withCards = item => ({ ...item, cardCount: 2 });
function checkReading(root, question) {
  const reading = [...root.querySelectorAll('a')].find(a => a.getAttribute('href') === question.href);
  assert.equal(reading?.textContent, `In „${question.courseTitle}“ weiterlesen`);
}

test('Only completed misses offer the matching cards in addition to reading, without data, menu or history side effects', async t => {
  const h = await fixture(t);
  const ids = await h.resolve(0, (item, i) => {
    if (i === 0) return { ...item, cardCount: 1, reading: { title: 'Die erste Lektion', paragraph: 'Ein eigener Lernabsatz.' } };
    if (i === 5) return { ...item, cardCount: 2, reading: null };
    return i === 3 ? item : withCards(item);
  });
  const misses = [0, 3, 5];
  for (const [i, id] of ids.entries()) {
    const item = questions.find(q => q.id === id);
    assert.equal(cardLinks().length, 0);
    await h.click(item.answers.find(a => a.id === (misses.includes(i) ? 'b' : 'a')).text);
    checkReading(document.getElementById('review-content'), item);
    assert.equal(cardLinks().length, 0, 'Feedback is still part of the round');
    assert.equal(h.writes.length, i + 1);
    await h.click(i + 1 === ids.length ? 'Runde abschließen' : 'Nächste Frage');
  }
  await h.render();
  const articles = document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article');
  assert.equal(articles.length, misses.length);
  assert.equal(cardLinks().length, 2);
  for (const [position, i] of misses.entries()) {
    const item = questions.find(q => q.id === ids[i]), article = articles[position];
    checkReading(article, item);
    const cards = cardLinks(article);
    assert.equal(cards.length, i === 3 ? 0 : 1);
    if (i === 3) continue;
    const number = questions.indexOf(item);
    assert.equal(cards[0].getAttribute('href'), `/lernen/lernkarten?kurs=testkurs-${number}&lektion=testlektion-${number}`);
    const label = i === 0 ? '1 Lernkarte' : '2 Lernkarten';
    assert.equal(cards[0].textContent.trim(), `${label} zur Lektion`);
    assert.equal(cards[0].getAttribute('aria-label'), `${label} zur Lektion ${i === 0 ? 'Die erste Lektion' : item.courseTitle}`);
    assert.equal(cards[0].getAttribute('data-no-prefetch'), 'true');
    assert.notEqual(cards[0].target, '_blank');
  }
  assert.equal(finalSources(), document.getElementById('review-content').lastElementChild);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.navigations, []); assert.deepEqual(h.menus, []);
  assert.equal(window.history.length, 1);
  assert.equal(window.location.href, 'https://jagdlatein.invalid/lernen/fuenf-minuten');
  assert.equal(h.records.length, ids.length); assert.equal(h.writes.length, ids.length);
  await h.click('Neue kurze Runde');
  assert.equal(cardLinks().length, 0);
  await h.resolve(1, withCards);
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 2); assert.equal(h.writes.length, ids.length);
  await h.finish();
  assert.match(h.text(), /Alle Antworten dieser Runde sind richtig/);
  assert.equal(cardLinks().length, 0);
});

test('Missing or invalid counts cannot turn a normal reading link into a card link', async t => {
  const h = await fixture(t);
  const counts = [undefined, 0, -1, 1.5, '2', true, null, Number.MAX_SAFE_INTEGER + 1];
  const ids = await h.resolve(0, (item, i) => i === 0 ? item : { ...item, cardCount: counts[i] });
  assert.equal(ids.length, counts.length);
  await h.finish(new Set(ids));
  const articles = document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article');
  assert.equal(articles.length, ids.length);
  ids.forEach((id, i) => checkReading(articles[i], questions.find(q => q.id === id)));
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 1); assert.equal(h.writes.length, ids.length);
});

test('Malformed JSON card counts cannot crash completion or hide a valid card next to them', async t => {
  const h = await fixture(t);
  const ids = await h.resolve(0, (item, i) => ({ ...item, cardCount: i === 0 ? { toString: null } : i === 1 ? [2] : 1 }));
  await h.finish(new Set(ids.slice(0, 3)));
  const articles = [...document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article')];
  assert.deepEqual(articles.map(article => cardLinks(article).length), [0, 0, 1]);
  articles.forEach((article, i) => checkReading(article, questions.find(q => q.id === ids[i])));
  assert.equal(h.requests.length, 1); assert.equal(h.writes.length, ids.length);
});

test('Card counts cannot supply missing lesson IDs or smuggle paths, query parameters or fragments into the card URL', async t => {
  const h = await fixture(t);
  const hrefs = [
    '/kurse/kurs', '/kurse/kurs#lesson-', '/kurse/#lesson-test', '/kurse/kurs/path#lesson-test',
    '/kurse/kurs?x=y#lesson-test', '/kurse/kurs#lesson-test#next', '/kurse/kurs#lesson-test&kurs=other',
    '/kurse/kurs#lesson-test%26lektion%3Dother',
  ];
  const ids = await h.resolve(0, (item, i) => ({ ...item, href: hrefs[i], cardCount: 1 }));
  assert.equal(ids.length, hrefs.length);
  await h.finish(new Set(ids));
  assert.equal(document.querySelectorAll('[aria-labelledby="review-mistakes-title"] > article').length, ids.length);
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 1); assert.equal(h.writes.length, ids.length);
});

test('Pending and active repeats, route changes and stale response bodies never leave cards from a previous completion on screen', async t => {
  const h = await fixture(t);
  const ids = await h.resolve(0, withCards);
  const wrong = new Set([ids[0], ids[2]]);
  await h.finish(wrong);
  assert.equal(cardLinks().length, 2);
  await h.click('Diese Fehler üben');
  assert.deepEqual(h.roundIds(), [...wrong]);
  assert.equal(cardLinks().length, 0);
  await h.resolve(1, withCards);
  assert.equal(cardLinks().length, 0);
  assert.equal(h.writes.length, ids.length);
  await h.finish(wrong);
  assert.equal(cardLinks().length, 2);
  const count = ids.length + wrong.size;
  await h.click('Diese Fehler üben');
  const delayed = deferred();
  let reading = false;
  await h.act(() => h.requests[2].resolve({ ok: true, status: 200, json: () => { reading = true; return delayed.promise; } }));
  assert.equal(reading, true);
  assert.equal(cardLinks().length, 0);
  await h.route({ kategorie: 'hundewesen' });
  assert.equal(h.requests[2].options.signal.aborted, true);
  assert.equal(cardLinks().length, 0);
  await h.resolve(3, withCards);
  const title = document.getElementById('review-question-title').textContent;
  await h.act(() => delayed.resolve({ questions: questions.filter(item => wrong.has(item.id)).map(withCards) }));
  assert.equal(document.getElementById('review-question-title').textContent, title);
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 4); assert.equal(h.records.length, count); assert.equal(h.writes.length, count);
  assert.deepEqual(h.menus, []); assert.deepEqual(h.navigations, []);
});

test('A pending category switch hides completed card actions before either router acceptance or URL commit', async t => {
  const h = await fixture(t);
  const ids = await h.resolve(0, withCards);
  await h.finish(new Set([ids[0]]));
  assert.equal(cardLinks().length, 1);
  await h.act(() => document.querySelector('#review-category [data-menu-choice="hundewesen"]').click());
  assert.equal(h.navigations.length, 1);
  assert.equal(cardLinks().length, 0);
  const pending = h.navigations[0];
  await h.act(() => pending.resolve(true));
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 1);
  await h.route(pending.href.query, '#' + pending.href.hash);
  assert.equal(cardLinks().length, 0);
  await h.resolve(1, withCards);
  assert.equal(cardLinks().length, 0);
  assert.equal(h.requests.length, 2); assert.equal(h.records.length, ids.length); assert.equal(h.writes.length, ids.length);
  assert.deepEqual(h.menus, []);
});

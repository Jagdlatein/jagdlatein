// Search/UI regression only. Existing teaching text, sources and review dates
// are consumed unchanged. Browser, routing and storage are isolated doubles.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const React = local('react'), { createRoot } = local('react-dom/client');
const { renderToStaticMarkup } = local('react-dom/server');
const load = createLoader();
const { filterFlashcards, normalizeFlashcardSearch } = load('components/LearningFlashcards.js');
const data = load('lib/learning-flashcards.js').getFlashcardExport(null, { withChoices: true });
const ids = cards => cards.map(card => card.id);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const tick = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };
const queryFor = href => Object.fromEntries(new URL(href, 'https://isolated.invalid').searchParams);
const hrefFor = q => '/lernen/lernkarten?' + new URLSearchParams({ kategorie: 'wildkunde', modus: 'alle', ...(q ? { q } : {}) });
function nativeHandler(node, name) {
  assert.ok(node, `Mounted DOM node for ${name}`);
  const key = Object.keys(node).find(key => key.startsWith('__reactProps'));
  assert.ok(key, 'Actual React DOM properties');
  return node[key][name];
}
async function fixture(href, { print = false, props = data } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://isolated.invalid' + href });
  const saved = new Map(), calls = [], timers = new Map(), writes = [], events = new Map();
  let sequence = 0, mounted = true;
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(global, key));
    Object.defineProperty(global, key, { configurable: true, writable: true, value });
  }
  dom.window.Storage.prototype.getItem = () => null;
  dom.window.Storage.prototype.setItem = (key, value) => writes.push({ key, value });
  dom.window.requestAnimationFrame = () => ++sequence;
  dom.window.cancelAnimationFrame = () => {};
  dom.window.scrollTo = () => {};
  dom.window.setInterval = () => ++sequence;
  dom.window.clearInterval = () => {};
  const emit = (name, ...args) => { for (const fn of [...(events.get(name) || [])]) fn(...args); };
  const router = { isReady: true, pathname: print ? '/lernen/lernkarten-drucken' : '/lernen/lernkarten', asPath: href, query: queryFor(href), events: {
    on(name, fn) { const set = events.get(name) || new Set(); set.add(fn); events.set(name, set); },
    off(name, fn) { events.get(name)?.delete(fn); },
  } };
  for (const kind of ['push', 'replace']) router[kind] = destination => {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    calls.push({ kind, href: destination, resolve, reject });
    emit('routeChangeStart', destination, { shallow: true });
    return promise;
  };
  const navigation = load('lib/flashcard-navigation.js');
  const Layout = ({ children }) => React.createElement('main', {}, React.createElement('h1', { 'data-learning-page-start': true, tabIndex: -1 }, print ? 'Lernkarten drucken' : 'Lernkarten'), children);
  const Menu = ({ children }) => React.createElement(React.Fragment, {}, children);
  const Link = ({ href, children, prefetch, ...linkProps }) => React.createElement('a', { ...linkProps, href: typeof href === 'string' ? href : href.pathname + (Object.keys(href.query || {}).length ? '?' + new URLSearchParams(href.query) : '') }, children);
  const loader = createLoader({
    'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: Link },
    './LearningToolLayout': { __esModule: true, default: Layout }, '../../components/LearningToolLayout': { __esModule: true, default: Layout },
    './PageMenu': { __esModule: true, default: Menu, closePageMenu() {} }, '../../components/PageMenu': { __esModule: true, default: Menu, closePageMenu() {} },
    '../lib/flashcard-navigation': { ...navigation, createFlashcardURLSync: options => navigation.createFlashcardURLSync({ ...options,
      setTimer(fn) { const id = ++sequence; timers.set(id, fn); return id; }, clearTimer(id) { timers.delete(id); },
    }) },
  });
  const Component = loader(print ? 'pages/lernen/lernkarten-drucken.js' : 'components/LearningFlashcards.js').default;
  const host = dom.window.document.getElementById('root'), root = createRoot(host);
  const render = async () => { await React.act(async () => { root.render(React.createElement(Component, props)); await tick(); }); };
  await render();
  return { dom, host, router, calls, writes, render,
    question: () => host.querySelector('#lernkarten-frage')?.textContent || null,
    async search(value) { await React.act(async () => { nativeHandler(host.querySelector('input[type="search"]'), 'onChange')({ target: { value } }); await tick(); }); },
    async commit(index = 0) { const request = calls[index]; assert.ok(request, 'A real router request exists'); await React.act(async () => {
      dom.window.history.pushState({}, '', request.href); router.asPath = request.href; router.query = queryFor(request.href);
      request.resolve(true); emit('routeChangeComplete', request.href); await tick();
    }); await render(); },
    async flush() { await React.act(async () => { const jobs = [...timers.values()]; timers.clear(); jobs.forEach(fn => fn()); await tick(); }); },
    async unmount() { if (mounted) { await React.act(async () => root.unmount()); mounted = false; } },
    async cleanup() { if (mounted) await React.act(async () => root.unmount()); dom.window.close(); for (const [key, value] of saved) if (value) Object.defineProperty(global, key, value); else delete global[key]; },
  };
}

test('Actual umlaut and keyboard spellings find the same existing cards without changing the content bank', () => {
  const before = digest(data);
  for (const variants of [['Gämse', 'Gaemse', 'Ga\u0308mse', 'Gamse', 'GＡＥＭＳＥ'], ['Körper', 'Koerper', 'Ko\u0308rper', 'Korper'], ['prüfen', 'pruefen', 'pru\u0308fen', 'prufen'], ['Groß', 'Gross', 'GROSS']]) {
    const expected = filterFlashcards(data.cards, 'all', variants[0]);
    assert.ok(expected.length > 0, `Existing card text contains ${variants[0]}`);
    for (const term of variants) assert.deepEqual(ids(filterFlashcards(data.cards, 'all', term)), ids(expected), term);
    assert.ok(expected.every(card => data.cards.includes(card)), 'Search returns the original card objects');
  }
  assert.ok(data.cards.every(card => card.choices.length === 4), 'The actual digital bank already provides four existing answers');
  assert.equal(digest(data), before, 'Question, answers, explanation, sources, dates and links remain unchanged');
});

test('Synthetic Rehböcke spelling fixture preserves categories, lesson scope and every-word matching', () => {
  const base = { id: 'synthetic-umlaut', categoryId: 'wildkunde', moduleId: 'synthetic-kurs', lessonId: 'synthetic-lektion', question: 'Rehböcke: reine Such-Fixture', answer: 'Synthetische Antwort', explanation: 'Keine fachliche Aussage.', moduleTitle: 'Synthetischer Kurs' };
  const cards = [base, { ...base, id: 'synthetic-keyboard', question: 'Rehboecke: reine Such-Fixture' }, { ...base, id: 'synthetic-category', categoryId: 'hundewesen' }, { ...base, id: 'synthetic-lesson', lessonId: 'synthetic-andere-lektion' }];
  const selection = { courseId: base.moduleId, lessonId: base.lessonId };
  for (const term of ['Rehböcke', 'Rehboecke', 'Rehbo\u0308cke']) assert.deepEqual(ids(filterFlashcards(cards, 'wildkunde', term + ' Such-Fixture', selection)), ['synthetic-umlaut', 'synthetic-keyboard']);
  assert.deepEqual(ids(filterFlashcards(cards, 'wildkunde', '  ', selection)), ['synthetic-umlaut', 'synthetic-keyboard'], 'Empty search preserves the category and lesson filters');
  assert.deepEqual(filterFlashcards(cards, 'wildkunde', 'Rehboecke fehlendeswort', selection), []);
  assert.deepEqual(filterFlashcards(cards, 'wildkunde', 'Rehboecke', { invalid: true }), []);
  assert.deepEqual(filterFlashcards(cards, 'wildkunde', 'Rehboecke', { courseId: 'synthetic-fremd' }), []);
});

test('Ordinary ae/oe/ue words keep their letters and old accent-insensitive positive matches remain', () => {
  const card = (id, question) => ({ id, question, categoryId: 'wildkunde' });
  const cards = [card('synthetic-mauer', 'Mauer'), card('synthetic-maur', 'Maur'), card('synthetic-neue', 'neue'), card('synthetic-neu', 'neu'), card('synthetic-aesthetik', 'Aesthetik'), card('synthetic-asthetik', 'Asthetik'), card('synthetic-akzent', 'Café Größe')];
  for (const [term, expected] of [['Mauer', 'synthetic-mauer'], ['neue', 'synthetic-neue'], ['Aesthetik', 'synthetic-aesthetik'], ['Cafe Grosse', 'synthetic-akzent'], ['cafe groesse', 'synthetic-akzent']]) assert.deepEqual(ids(filterFlashcards(cards, 'all', term)), [expected]);
  assert.deepEqual(ids(filterFlashcards(cards, 'all', 'Mäuer')), ['synthetic-mauer'], 'The existing accent-insensitive match is retained');
  assert.deepEqual(filterFlashcards(cards, 'all', 'Gämse'), []);
  assert.equal(normalizeFlashcardSearch('  ÄÖÜ · Straße / Café  '), 'aou strasse cafe', 'The published legacy normalizer remains unchanged');
});

test('The real digital DOM opens Gaemse cards with four answers and reveals the original link only after an answer', async () => {
  const s = await fixture(hrefFor('Gaemse'));
  try {
    const card = data.cards.find(card => card.id === 'flash-photo-gamswild');
    assert.equal(s.question(), card.question);
    const answer = s.host.querySelector('#lernkarten-antwort');
    assert.equal(answer.hidden, true); assert.equal(answer.textContent, '');
    const buttons = [...s.host.querySelectorAll('[aria-label="Antwort wählen"] button')];
    assert.equal(buttons.length, 4); assert.ok(buttons.every(node => !node.disabled));
    assert.equal(s.host.querySelector('a[href="/wildkunde/gamswild"]'), null, 'No answer-bearing portrait link before the deliberate choice');
    const writes = s.writes.length;
    await React.act(async () => { buttons.find(node => node.textContent.trim() === card.answer).click(); await tick(); });
    assert.equal(answer.hidden, false); assert.ok(answer.textContent.includes(card.explanation));
    assert.equal(s.host.querySelector('.feedbackTitle').textContent, 'Richtig beantwortet');
    assert.equal(s.host.querySelector('a[href="/wildkunde/gamswild"]').textContent, card.moduleTitle);
    assert.equal(s.writes.length, writes, 'Answering does not rate the card');
    assert.equal(s.router.query.q, 'Gaemse', 'The original query spelling stays in the URL');
  } finally { await s.cleanup(); }
});

test('A native keyboard-spelling search waits for the actual commit and preserves the print query', async () => {
  const s = await fixture(hrefFor());
  try {
    const first = s.question(), writes = s.writes.length;
    await s.search('Gaemse');
    assert.equal(s.question(), first); assert.equal(s.calls.length, 0, 'Debounce has not written a URL');
    await s.flush();
    assert.equal(s.calls.length, 1); assert.equal(s.calls[0].kind, 'replace');
    assert.equal(s.question(), first, 'Pending search does not replace committed content');
    await s.commit();
    assert.equal(s.question(), data.cards.find(card => card.id === 'flash-photo-gamswild').question);
    assert.equal(s.host.querySelector('#lernkarten-antwort').hidden, true);
    const print = s.host.querySelector('a[aria-label="Diese Auswahl drucken"]');
    const target = new URL(print.href);
    assert.equal(target.pathname, '/lernen/lernkarten-drucken'); assert.equal(target.searchParams.get('q'), 'Gaemse');
    assert.equal(target.searchParams.get('kategorie'), 'wildkunde'); assert.equal(target.searchParams.get('modus'), 'alle');
    assert.equal(s.writes.length, writes, 'Search and committing a filter do not rate cards');
  } finally { await s.cleanup(); }
});

test('The print DOM uses the same keyboard spelling and links back to the exact digital selection', async () => {
  const s = await fixture(hrefFor('Gaemse').replace('/lernen/lernkarten?', '/lernen/lernkarten-drucken?'), { print: true });
  try {
    const expected = filterFlashcards(data.cards, 'wildkunde', 'Gämse');
    assert.equal(s.host.querySelectorAll('.printPair').length, expected.length);
    assert.equal(s.host.querySelector('.printPair h2').textContent, expected[0].question);
    assert.equal(s.host.querySelector('.printPair .printAnswer').textContent, expected[0].answer);
    const back = [...s.host.querySelectorAll('a')].find(node => node.textContent.includes('Digital wiederholen'));
    const target = new URL(back.href);
    assert.equal(target.pathname, '/lernen/lernkarten'); assert.equal(target.searchParams.get('q'), 'Gaemse');
    assert.equal(target.searchParams.get('kategorie'), 'wildkunde'); assert.equal(target.searchParams.get('modus'), 'alle');
    assert.equal(s.calls.length, 0, 'Rendering the print selection does not navigate');
  } finally { await s.cleanup(); }
});

test('An obsolete native search cannot write after a raw browser-origin change or real unmount', async () => {
  const s = await fixture(hrefFor('Gaemse'));
  try {
    const stale = nativeHandler(s.host.querySelector('input[type="search"]'), 'onChange');
    s.dom.window.history.pushState({}, '', hrefFor('Koerper'));
    await React.act(async () => { stale({ target: { value: 'pruefen' } }); await tick(); });
    await s.flush(); assert.equal(s.calls.length, 0);
    s.dom.window.history.replaceState({}, '', hrefFor('Gaemse'));
    await s.unmount();
    await React.act(async () => { stale({ target: { value: 'pruefen' } }); await tick(); });
    await s.flush(); assert.equal(s.calls.length, 0);
  } finally { await s.cleanup(); }
});

test('Server rendering finds the original Gams photo with keyboard spelling while withholding its solution', () => {
  const href = hrefFor('Gaemse');
  const Component = createLoader({
    'next/router': { useRouter: () => ({ isReady: true, asPath: href, query: queryFor(href) }) },
    'next/link': { __esModule: true, default: ({ href, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children) },
    './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', {}, children) },
    './PageMenu': { __esModule: true, default: () => null, closePageMenu() {} },
  })('components/LearningFlashcards.js').default;
  const html = renderToStaticMarkup(React.createElement(Component, data));
  assert.match(html, /Welche Wildart zeigt dieses Foto/);
  const dom = new JSDOM(html);
  try { assert.equal(dom.window.document.querySelectorAll('[aria-label="Antwort wählen"] button.choice').length, 4); }
  finally { dom.window.close(); }
  assert.match(html, /id="lernkarten-antwort" hidden=""><\/div>/);
  assert.doesNotMatch(html, /Richtig beantwortet|Richtige Antwort|Freiwillige Selbsteinschätzung|Keine passenden Karten/);
});

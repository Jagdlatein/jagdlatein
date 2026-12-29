// Read-only, real React/native DOM probes with isolated cards/router/storage.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const React = local('react'), { createRoot } = local('react-dom/client');
const categories = [{ id: 'wildkunde', title: 'Wildkunde', count: 2 }, { id: 'hundewesen', title: 'Hundewesen', count: 1 }];
const card = (id, title, categoryId = 'wildkunde') => ({ id, question: `${title}: isolierte Frage?`, answer: `${title}: richtige Antwort`, explanation: `${title}: isolierte Erklärung.`, choices: [`${title}: richtige Antwort`, 'Isolierte Alternative B', 'Isolierte Alternative C', 'Isolierte Alternative D'], categoryId, categoryTitle: categories.find(item => item.id === categoryId).title, moduleId: 'isolierter-kurs', moduleTitle: 'Isolierter Kurs', lessonId: id, courseHref: '/kurse/isolierter-kurs', sources: [], reviewedOn: '2026-10-13' });
const cards = [card('audit-reh', 'Reh'), card('audit-gams', 'Gams'), card('audit-hund', 'Hund', 'hundewesen')];
const base = '/lernen/lernkarten?kategorie=wildkunde&modus=alle&karte=audit-reh';
const query = href => { const out = {}; for (const [key, value] of new URL(href, 'https://isolated.invalid').searchParams) out[key] = Object.hasOwn(out, key) ? [].concat(out[key], value) : value; return out; };
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function nativeHandler(node, name) { const key = Object.keys(node).find(key => key.startsWith('__reactProps')); assert.ok(key, 'Actual mounted React DOM props exist'); return node[key][name]; }
async function fixture(href = base, extraProps = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="probe"></div><details id="menu"><summary>Menü</summary><div data-navigation-view><div id="jl-page-menu"></div></div></details></body></html>', { url: 'https://isolated.invalid' + href });
  const saved = new Map(), writes = [], calls = [], events = new Map(), frames = new Map(), timers = new Map(); let frameId = 0, mounted = true;
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, MutationObserver: dom.window.MutationObserver, IS_REACT_ACT_ENVIRONMENT: true })) { saved.set(key, Object.getOwnPropertyDescriptor(global, key)); Object.defineProperty(global, key, { configurable: true, writable: true, value }); }
  dom.window.Storage.prototype.getItem = () => null;
  dom.window.Storage.prototype.setItem = (key, value) => writes.push({ key, value: JSON.parse(value) });
  dom.window.requestAnimationFrame = fn => { const id = ++frameId; frames.set(id, fn); return id; };
  dom.window.cancelAnimationFrame = id => frames.delete(id); dom.window.scrollTo = () => {};
  dom.window.setTimeout = fn => { const id = ++frameId; timers.set(id, fn); return id; };
  dom.window.clearTimeout = id => timers.delete(id);
  dom.window.setInterval = () => ++frameId; dom.window.clearInterval = () => {};
  const emit = (name, ...args) => { for (const fn of [...(events.get(name) || [])]) fn(...args); };
  const router = { pathname: '/lernen/lernkarten', isReady: true, asPath: href, query: query(href), events: { on(name, fn) { const set = events.get(name) || new Set(); set.add(fn); events.set(name, set); }, off(name, fn) { events.get(name)?.delete(fn); } } };
  for (const kind of ['push', 'replace']) router[kind] = href => { const task = deferred(); calls.push({ kind, href, task }); emit('routeChangeStart', href, { shallow: true }); return task.promise; };
  const navigation = createLoader()('lib/flashcard-navigation.js');
  const Link = ({ href, children, onClick, prefetch, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname, onClick: event => {
    onClick?.(event);
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
    if (!event.defaultPrevented) { event.preventDefault(); router.push(href); }
  } }, children);
  const load = createLoader({ 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: Link }, './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', {}, React.createElement('h1', { 'data-learning-page-start': true, tabIndex: -1 }, 'Lernkarten'), children) }, '../lib/flashcard-navigation': { ...navigation, createFlashcardURLSync: options => navigation.createFlashcardURLSync({ ...options, setTimer: dom.window.setTimeout, clearTimer: dom.window.clearTimeout }) } });
  const Component = load('components/LearningFlashcards.js').default, host = dom.window.document.getElementById('probe'), root = createRoot(host);
  async function render() { await React.act(async () => { root.render(React.createElement(Component, { cards, categories, ...extraProps })); await tick(); }); }
  await render();
  const question = () => host.querySelector('#lernkarten-frage')?.textContent || null;
  const answer = () => { const node = host.querySelector('#lernkarten-antwort'); return node ? { hidden: node.hidden, text: node.textContent } : null; };
  const button = label => { const node = [...dom.window.document.querySelectorAll('button')].find(item => item.textContent.trim() === label); assert.ok(node, label); return node; };
  const click = async label => { const node = button(label); assert.equal(node.disabled, false, label); await React.act(async () => { node.click(); await tick(); }); };
  const answerButton = () => { const node = host.querySelector('[aria-label="Antwort wählen"] button'); assert.ok(node, 'Current answer choice'); return node; };
  const chooseAnswer = async () => { const node = answerButton(); assert.equal(node.disabled, false); await React.act(async () => { node.click(); await tick(); }); };
  const setBrowser = href => dom.window.history.pushState({}, '', href);
  const setRouter = href => { router.asPath = href; router.query = query(href); dom.window.document.getElementById('jl-page-menu').setAttribute('data-page-menu-route', new URL(href, 'https://isolated.invalid').pathname + new URL(href, 'https://isolated.invalid').search); };
  const complete = async index => { const request = calls[index]; assert.ok(request); await React.act(async () => { setBrowser(request.href); setRouter(request.href); request.task.resolve(true); emit('routeChangeComplete', request.href); await tick(); }); await render(); };
  const history = async href => { await React.act(async () => { setBrowser(href); setRouter(href); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await tick(); }); await render(); };
  return { dom, host, router, writes, calls, question, answer, button, click, answerButton, chooseAnswer, render, setBrowser, setRouter, emit, complete, history, nativeHandler, timers,
    async chooseCategory(value) {
      if (!host.querySelector('[data-practice-directory]')) await React.act(async () => host.querySelector('.categorySwitch').click());
      const button = host.querySelector(`button[data-practice-value="${value}"]`);
      assert.ok(button);
      assert.equal(button.disabled, false);
      await React.act(async () => { button.click(); await tick(); });
    },
    async changeMode() { const mode = dom.window.document.querySelector('input[type="checkbox"]'); assert.ok(mode); await React.act(async () => { mode.click(); await tick(); }); },
    async browserFirst(href, nextStarted = false) { await React.act(async () => { if (nextStarted) emit('routeChangeStart', href, { shallow: true }); setBrowser(href); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await tick(); }); await render(); },
    async commit(index) { const request = calls[index]; assert.ok(request); await React.act(async () => { setBrowser(request.href); setRouter(request.href); emit('routeChangeComplete', request.href); await tick(); }); await render(); },
    async accept(index, value = true) { await React.act(async () => { calls[index].task.resolve(value); await tick(); }); },
    async reject(index) { await React.act(async () => { const error = new Error('isolated rejection'); calls[index].task.reject(error); emit('routeChangeError', error, calls[index].href); await tick(); }); },
    async search(value) { const input = dom.window.document.querySelector('input[type="search"]'); assert.ok(input && !input.disabled); await React.act(async () => { nativeHandler(input, 'onChange')({ target: { value } }); await tick(); }); },
    async flushTimers() { await React.act(async () => { const jobs = [...timers.values()]; timers.clear(); jobs.forEach(fn => fn()); await tick(); }); },
    async unmount() { if (mounted) { await React.act(async () => root.unmount()); mounted = false; } },
    async cleanup() { if (mounted) await React.act(async () => root.unmount()); dom.window.close(); for (const [key, value] of saved) if (value) Object.defineProperty(global, key, value); else delete global[key]; },
  };
}

const target = '/lernen/lernkarten?kategorie=hundewesen&modus=alle&karte=audit-hund';
const blind = s => assert.deepEqual(s.answer(), { hidden: true, text: '' });

const choiceButtons = s => [...s.host.querySelectorAll('[aria-label="Antwort wählen"] button')];
const readingDeck = cards.map(item => ({ ...item, courseHref: item.courseHref + '#lesson-' + item.lessonId }));
const lessonLink = s => s.host.querySelector('#lernkarten-antwort a.courseLink');
const lessonAlert = s => s.host.querySelector('#lernkarten-antwort a.courseLink + [role="alert"]');
const lessonButtons = ['Noch üben', 'Gewusst', 'Weiter ohne Bewertung'];
const lessonLocked = (s, locked) => {
  for (const label of lessonButtons) assert.equal(s.button(label).disabled, locked, label);
};
async function openLesson(s) {
  assert.ok(lessonLink(s));
  await React.act(async () => { lessonLink(s).click(); await tick(); });
}
function choiceOrder(s, item) {
  // Read the option text independently of the feedback appended after selection.
  const order = choiceButtons(s).map(button => button.firstElementChild.textContent);
  assert.equal(order.length, 4);
  assert.deepEqual([...order].sort(), [...item.choices].sort());
  return order;
}
function checkRepeat(s, item, previous) {
  blind(s);
  const next = choiceOrder(s, item);
  assert.notDeepEqual(next, previous, 'The full order must change, not necessarily the correct position');
  assert.ok(choiceButtons(s).every(node => !node.disabled && node.getAttribute('aria-pressed') === 'false'));
  return next;
}

for (const failure of ['rejection', 'cancelled', 'false']) test(`A lesson ${failure} restores all card actions and reports the failure at its link`, async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length, initial = choiceOrder(s, cards[0]);
    blind(s);
    assert.equal(lessonLink(s), null);
    await s.click(cards[0].choices[1]);
    const before = s.answer().text;
    assert.equal(lessonLink(s).getAttribute('href'), readingDeck[0].courseHref);
    await openLesson(s);
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].href, readingDeck[0].courseHref);
    lessonLocked(s, true);
    assert.equal(lessonAlert(s), null);
    if (failure === 'rejection') await s.reject(0);
    else {
      if (failure === 'cancelled') s.emit('routeChangeError', { cancelled: true }, s.calls[0].href);
      await s.accept(0, false);
    }
    lessonLocked(s, false);
    assert.equal(s.host.querySelectorAll('[role="alert"]').length, 1);
    assert.match(lessonAlert(s).textContent, /nicht geöffnet.*erneut/);
    assert.ok(s.answer().text.startsWith(before));
    assert.deepEqual(choiceOrder(s, cards[0]), initial);
    assert.equal(choiceButtons(s).find(b => b.getAttribute('aria-pressed') === 'true').firstElementChild.textContent, cards[0].choices[1]);
    assert.equal(s.router.asPath, base);
    assert.equal(s.writes.length, writes);
    await s.click('Weiter ohne Bewertung');
    assert.equal(lessonAlert(s), null);
    assert.equal(s.calls.length, 2);
    await s.complete(1);
    assert.equal(s.question(), cards[1].question);
    blind(s);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('A lesson retry clears the old alert, ignores a delayed error event for the same link and permits one rating after recovery', async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].answer);
    await openLesson(s);
    await s.accept(0, false);
    assert.ok(lessonAlert(s));
    await openLesson(s);
    assert.equal(lessonAlert(s), null);
    assert.equal(s.calls[1].href, s.calls[0].href);
    await React.act(async () => { s.emit('routeChangeError', new Error('late'), s.calls[0].href); await tick(); });
    await s.render();
    lessonLocked(s, true);
    assert.equal(lessonAlert(s), null);
    await s.reject(1);
    assert.ok(lessonAlert(s));
    const rate = nativeHandler(s.button('Gewusst'), 'onClick');
    await React.act(async () => { rate(); rate(); await tick(); });
    assert.equal(s.writes.length, writes + 1);
    assert.equal(s.calls.length, 3);
    await s.complete(2);
    assert.equal(s.question(), cards[1].question);
    blind(s);
    assert.equal(s.writes.length, writes + 1);
  } finally { await s.cleanup(); }
});

test('A lesson failure after the scoped card URL flush preserves its one-card selection and a blind ungraded retry', async () => {
  const initial = '/lernen/lernkarten?kurs=isolierter-kurs&lektion=audit-reh';
  const s = await fixture(initial, { cards: [readingDeck[0]], selection: { courseId: 'isolierter-kurs', lessonId: 'audit-reh' } });
  try {
    const writes = s.writes.length, before = choiceOrder(s, cards[0]);
    await s.click(cards[0].choices[2]);
    await openLesson(s);
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].kind, 'replace');
    assert.equal(s.calls[0].href, initial + '&karte=audit-reh');
    await s.commit(0);
    await s.accept(0);
    assert.equal(s.calls[1].href, readingDeck[0].courseHref);
    await s.reject(1);
    assert.ok(lessonAlert(s));
    assert.deepEqual(choiceOrder(s, cards[0]), before);
    await s.click('Noch einmal ohne Bewertung');
    checkRepeat(s, cards[0], before);
    assert.equal(s.host.querySelector('[role="alert"]'), null);
    assert.equal(s.calls.length, 2);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('Native History A-B-A retires the first lesson attempt even when a fresh one has the same source and destination', async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].choices[1]);
    await openLesson(s);
    await s.history(target);
    blind(s);
    await s.history(base);
    blind(s);
    await s.click(cards[0].choices[3]);
    await openLesson(s);
    await s.reject(0);
    await s.render();
    assert.equal(lessonAlert(s), null);
    lessonLocked(s, true);
    await s.accept(1, false);
    assert.ok(lessonAlert(s));
    lessonLocked(s, false);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

for (const same of [false, true]) test(`An independent navigation supersedes a lesson even for the ${same ? 'same' : 'other'} address`, async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    await s.click(cards[0].choices[1]);
    await openLesson(s);
    const other = same ? s.calls[0].href : '/lernen';
    await React.act(async () => { s.emit('routeChangeStart', other); await tick(); });
    await s.reject(0);
    await s.render();
    lessonLocked(s, true);
    assert.equal(lessonAlert(s), null);
    await React.act(async () => { s.emit('routeChangeError', new Error('other'), other); await tick(); });
    lessonLocked(s, false);
    assert.equal(lessonAlert(s), null);
    assert.equal(s.calls.length, 1);
  } finally { await s.cleanup(); }
});

test('A lesson cancellation before a same-address external start consumes only its own failure event', async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].choices[1]);
    await openLesson(s);
    const destination = s.calls[0].href;
    await React.act(async () => {
      s.emit('routeChangeError', { cancelled: true }, destination);
      s.emit('routeChangeStart', destination);
      await tick();
    });
    lessonLocked(s, true);
    await React.act(async () => { s.emit('routeChangeError', new Error('independent failure'), destination); await tick(); });
    lessonLocked(s, false);
    assert.equal(lessonAlert(s), null);
    await s.accept(0, false);
    lessonLocked(s, false);
    assert.equal(lessonAlert(s), null);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

for (const mismatch of ['browser', 'router', 'hash', 'readiness']) test(`A temporary ${mismatch} mismatch during a failed lesson does not strand the original card`, async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].choices[1]);
    const before = s.answer();
    await openLesson(s);
    if (mismatch === 'browser') s.setBrowser(s.calls[0].href);
    if (mismatch === 'router') s.setRouter(s.calls[0].href);
    if (mismatch === 'hash') s.setBrowser(base + '#temporarily-away');
    if (mismatch === 'readiness') s.router.isReady = false;
    await s.render();
    await s.accept(0, false);
    assert.equal(lessonAlert(s), null);
    s.setBrowser(base);
    s.setRouter(base);
    s.router.isReady = true;
    await s.render();
    lessonLocked(s, false);
    assert.deepEqual(s.answer(), before);
    assert.equal(lessonAlert(s), null);
    assert.equal(s.writes.length, writes);
    assert.equal(s.calls.length, 1);
  } finally { await s.cleanup(); }
});

for (const failure of ['delayed start', 'false without start', 'throw without start']) test(`The lesson link locks ratings and repeat taps before the router event (${failure})`, async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].answer);
    const rate = nativeHandler(s.button('Gewusst'), 'onClick');
    const next = nativeHandler(s.button('Weiter ohne Bewertung'), 'onClick');
    s.router.push = href => {
      const task = deferred();
      s.calls.push({ href, task });
      rate(); next();
      if (failure === 'throw without start') throw new Error('synthetic failure');
      return task.promise;
    };
    await openLesson(s);
    if (failure !== 'throw without start') {
      lessonLocked(s, true);
      await openLesson(s);
      await React.act(async () => { rate(); next(); await tick(); });
      if (failure === 'delayed start') {
        await React.act(async () => { s.emit('routeChangeStart', s.calls[0].href); await tick(); });
        await s.reject(0);
      } else await s.accept(0, false);
    }
    assert.equal(s.calls.length, 1);
    assert.equal(s.writes.length, writes);
    lessonLocked(s, false);
    assert.ok(lessonAlert(s));
  } finally { await s.cleanup(); }
});

test('Modified lesson clicks keep native anchor semantics and stale links cannot navigate a new card', async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    await s.click(cards[0].choices[1]);
    const fire = nativeHandler(lessonLink(s), 'onClick');
    const event = { ctrlKey: true, preventDefault() { this.defaultPrevented = true; } };
    await React.act(async () => { fire(event); await tick(); });
    assert.equal(Boolean(event.defaultPrevented), false);
    assert.equal(lessonLink(s).getAttribute('href'), readingDeck[0].courseHref);
    lessonLocked(s, false);
    assert.equal(s.calls.length, 0);
    await s.history(target);
    const stale = { preventDefault() { this.defaultPrevented = true; } };
    await React.act(async () => { fire(stale); await tick(); });
    assert.equal(stale.defaultPrevented, true);
    assert.equal(s.calls.length, 0);
    blind(s);
  } finally { await s.cleanup(); }
});

for (const exit of ['raw-url', 'unmount']) test(`Lesson failures after ${exit} do not publish an alert or expose the old answer`, async () => {
  const s = await fixture(base, { cards: readingDeck });
  try {
    const writes = s.writes.length;
    await s.click(cards[0].answer);
    const answer = s.answer();
    await openLesson(s);
    if (exit === 'raw-url') s.setBrowser(target);
    else await s.unmount();
    await s.reject(0);
    assert.equal(lessonAlert(s), null);
    if (exit === 'raw-url') {
      assert.equal(s.answer(), null);
      s.setBrowser(base);
      await s.render();
      assert.deepEqual(s.answer(), answer);
      lessonLocked(s, false);
    }
    else assert.equal(s.host.childElementCount, 0);
    assert.equal(s.calls.length, 1);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

for (const failure of ['reject', 'false']) test(`One-card retry keeps the four choices stable through ${failure} and shuffles only on commit`, async () => {
  const item = cards[0];
  const s = await fixture('/lernen/lernkarten?kurs=isolierter-kurs&lektion=audit-reh',
    { cards: [item], selection: { courseId: item.moduleId, lessonId: item.lessonId } });
  try {
    const before = s.writes.length, initial = choiceOrder(s, item);
    await s.render();
    assert.deepEqual(choiceOrder(s, item), initial);
    const held = nativeHandler(s.answerButton(), 'onClick');
    await s.click(item.choices[1]);
    assert.match(s.answer().text, /Das ist noch nicht richtig/);
    assert.deepEqual(choiceOrder(s, item), initial);
    const rate = nativeHandler(s.button('Noch üben'), 'onClick');
    await s.click('Noch üben');
    assert.equal(s.writes.length, before + 1);
    const recorded = s.writes.slice();
    assert.deepEqual(choiceOrder(s, item), initial);
    if (failure === 'reject') await s.reject(0); else await s.accept(0, false);
    assert.deepEqual(choiceOrder(s, item), initial);
    await s.click('Karte wiederholen');
    await s.accept(1);
    await s.render();
    assert.equal(s.answer().hidden, false);
    assert.deepEqual(choiceOrder(s, item), initial);
    await s.commit(1);
    const next = checkRepeat(s, item, initial);
    await React.act(async () => { held(); rate(); await tick(); });
    blind(s);
    await s.click(item.answer);
    assert.match(s.answer().text, /Richtig beantwortet/);
    assert.deepEqual(choiceOrder(s, item), next);
    assert.deepEqual(s.writes, recorded);
    assert.equal(s.calls.length, 2);
  } finally { await s.cleanup(); }
});

test('Consecutive local single-card attempts change order once each, preserving answer identity and rating guards', async () => {
  const s = await fixture(target), item = cards[2];
  try {
    const writes = s.writes.length;
    let previous = choiceOrder(s, item);
    for (let round = 0; round < 5; round++) {
      const held = nativeHandler(s.answerButton(), 'onClick');
      const correct = round % 2 === 0;
      await s.click(correct ? item.answer : item.choices[2]);
      assert.match(s.answer().text, correct ? /Richtig beantwortet/ : /Das ist noch nicht richtig/);
      assert.equal(choiceButtons(s).find(node => node.textContent.includes('Richtige Antwort')).firstElementChild.textContent, item.answer);
      assert.deepEqual(choiceOrder(s, item), previous);
      const repeat = nativeHandler(s.button('Noch einmal ohne Bewertung'), 'onClick');
      const rate = nativeHandler(s.button('Gewusst'), 'onClick');
      await s.click(round === 4 ? 'Gewusst' : 'Noch einmal ohne Bewertung');
      previous = checkRepeat(s, item, previous);
      await React.act(async () => { held(); repeat(); rate(); await tick(); });
      await s.render(); blind(s);
      assert.deepEqual(choiceOrder(s, item), previous);
      assert.equal(s.writes.length, writes + Number(round === 4));
      assert.equal(s.calls.length, 0);
    }
  } finally { await s.cleanup(); }
});

test('An interrupted single lesson repeats via one tap, without rating twice or opening another page', async () => {
  const path = '/lernen/lernkarten?kurs=isolierter-kurs&lektion=audit-reh&ref=uebung#lernkarten-frage';
  const s = await fixture(path, { cards: [cards[0]], selection: { courseId: 'isolierter-kurs', lessonId: 'audit-reh' } });
  try {
    const before = s.writes.length;
    blind(s);
    await s.chooseAnswer();
    await s.click('Noch üben');
    await s.reject(0);
    const saved = s.writes.at(-1);
    assert.equal(s.writes.length, before + 1);
    assert.equal(saved.value.cards['audit-reh'].rating, 'again');
    assert.match(s.answer().text, /Reh: isolierte Erklärung/);
    const retry = s.button('Karte wiederholen');
    assert.deepEqual([...s.host.querySelectorAll('article button:enabled')], [retry]);
    const held = nativeHandler(retry, 'onClick');
    await React.act(async () => { retry.click(); held(); await tick(); });
    assert.equal(s.calls.length, 2);
    assert.equal(s.calls[1].href, path.replace('#', '&karte=audit-reh#'));
    await s.accept(1);
    assert.equal(s.answer().hidden, false);
    assert.equal(s.host.querySelectorAll('article button:enabled').length, 0);
    await s.commit(1);
    blind(s);
    assert.equal(s.host.querySelectorAll('[aria-label="Antwort wählen"] button:enabled').length, 4);
    await s.chooseAnswer();
    const repeat = nativeHandler(s.button('Noch einmal ohne Bewertung'), 'onClick');
    const grade = nativeHandler(s.button('Gewusst'), 'onClick');
    await React.act(async () => { repeat(); grade(); held(); repeat(); await tick(); });
    blind(s);
    assert.equal(s.calls.length, 2);
    assert.equal(s.writes.length, before + 1);
    assert.equal(s.writes.at(-1), saved);
  } finally { await s.cleanup(); }
});

test('In all-cards mode a local single-card repeat does not promise a later return', async () => {
  const s = await fixture('/lernen/lernkarten?kategorie=hundewesen&modus=alle&karte=audit-hund');
  try {
    const writes = s.writes.length;
    await s.chooseAnswer();
    await s.click('Gewusst');
    blind(s);
    assert.equal(s.host.querySelector('[role="status"]').textContent, 'Als gewusst bewertet.');
    assert.equal(s.calls.length, 0);
    assert.equal(s.writes.length, writes + 1);
  } finally { await s.cleanup(); }
});

test('A rating from a partial deck cannot send the learner back to the same card after more choices arrive', async () => {
  const props = { cards: [cards[0]], incomplete: true };
  const s = await fixture('/lernen/lernkarten?kategorie=wildkunde', props);
  try {
    await s.chooseAnswer();
    const oldRate = nativeHandler(s.button('Noch üben'), 'onClick');
    const oldRepeat = nativeHandler(s.button('Noch einmal ohne Bewertung'), 'onClick');
    const writes = s.writes.length;
    Object.assign(props, { cards, incomplete: false });
    await s.render();
    await React.act(async () => { oldRate(); oldRepeat(); await tick(); });
    assert.equal(s.writes.length, writes);
    assert.equal(s.calls.length, 0);
    assert.equal(s.answer().hidden, false);
    await s.click('Noch üben');
    await s.complete(0);
    assert.equal(s.question(), cards[1].question);
    blind(s);
    assert.equal(s.writes.length, writes + 1);
  } finally { await s.cleanup(); }
});

test('A disabled rating during an unrated repeat stays inactive after failure, even if the same card is retained', async () => {
  const s = await fixture('/lernen/lernkarten?kategorie=hundewesen');
  try {
    const writes = s.writes.length;
    await s.chooseAnswer();
    await s.click('Noch einmal ohne Bewertung');
    assert.equal(s.button('Gewusst').disabled, true);
    const held = nativeHandler(s.button('Gewusst'), 'onClick');
    await s.accept(0, false);
    await React.act(async () => { held(); await tick(); });
    assert.equal(s.writes.length, writes);
    assert.equal(s.calls.length, 1);
    assert.equal(s.answer().hidden, false);
    await s.click('Noch einmal ohne Bewertung');
    await s.complete(1);
    blind(s);
    assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('Native topic choices wait for the correct cards, remember the selected topic and retire stale answers on a sibling switch', async () => {
  const load = createLoader();
  const seed = load('lib/flashcard-page-data.js').getFlashcardPageData(null, { withChoices: true });
  const full = load('lib/learning-flashcards.js').getFlashcardExport(null, { withChoices: true });
  const props = { ...load('lib/flashcard-payload.js').unpackFlashcards(seed.deck), topicCounts: seed.topicCounts, incomplete: true };
  const s = await fixture('/lernen/lernkarten', props);
  try {
    const writes = s.writes.length;
    const late = 'hundewesen/lernen-ausbildung';
    const { filterFlashcards } = load('components/LearningFlashcards.js');
    const expected = filterFlashcards(full.cards, late);
    assert.ok(expected.length > 1); assert.equal(filterFlashcards(props.cards, late).length, 0);
    await s.chooseCategory(late);
    assert.deepEqual(query(s.calls[0].href), { kategorie: 'hundewesen', bereich: 'lernen-ausbildung' });
    await s.complete(0); assert.equal(s.question(), null);
    Object.assign(props, full, { incomplete: false }); await s.render();
    assert.equal(s.question(), expected[0].question); blind(s);
    await s.click('Weiter ohne Bewertung'); await s.complete(1);
    assert.equal(s.question(), expected[1].question); blind(s);
    const previous = s.router.asPath;
    await s.chooseAnswer();
    await s.chooseCategory(late);
    assert.equal(s.calls.length, 2);
    assert.equal(s.answer().hidden, false);
    assert.equal(s.dom.window.document.activeElement, s.host.querySelector('[data-learning-page-start]'));
    const oldRating = nativeHandler(s.button('Gewusst'), 'onClick');
    await React.act(async () => s.host.querySelector('.categorySwitch').click());
    assert.equal(s.question(), null);
    assert.equal(s.host.querySelector('[data-practice-value][aria-pressed="true"]').dataset.practiceValue, late);
    const sibling = 'hundewesen/koerper-sinne';
    await s.chooseCategory(sibling); await s.complete(2);
    assert.equal(s.question(), filterFlashcards(full.cards, sibling)[0].question); blind(s);
    await React.act(async () => { oldRating(); await tick(); });
    assert.equal(s.calls.length, 3); assert.equal(s.writes.length, writes);
    await s.history(previous); assert.equal(s.question(), expected[1].question); blind(s);
  } finally { await s.cleanup(); }
});

for (const correct of [true, false]) test(`Four native choices withhold explanation and rating until a ${correct ? 'correct' : 'wrong'} answer is chosen`, async () => {
  const s = await fixture(base, { cards: [{ ...cards[0], sources: [{ label: 'Isolierte Quellenangabe', url: 'https://example.invalid/source' }] }, ...cards.slice(1)] });
  try {
    const group = () => s.host.querySelector('[aria-label="Antwort wählen"]');
    const options = () => [...group().querySelectorAll('button')];
    blind(s);
    assert.equal(options().length, 4);
    assert.ok(options().every(node => node.getAttribute('aria-pressed') === 'false' && !node.disabled));
    assert.equal(s.host.querySelector('.correctChoice,.wrongChoice,.rating,.sources'), null);
    assert.equal([...s.host.querySelectorAll('button')].some(node => /Antwort zeigen|Antwort ausblenden|Gewusst|Noch üben/.test(node.textContent)), false);
    assert.doesNotMatch(s.host.textContent, /Reh: isolierte Erklärung|Richtige Antwort|Auflösung|Isolierte Quellenangabe/);
    const chosen = s.button(correct ? cards[0].answer : 'Isolierte Alternative B');
    const staleOther = nativeHandler(s.button(correct ? 'Isolierte Alternative B' : cards[0].answer), 'onClick');
    const duplicate = nativeHandler(chosen, 'onClick'), writes = s.writes.length;
    await React.act(async () => { chosen.click(); staleOther(); duplicate(); await tick(); });
    assert.equal(s.answer().hidden, false);
    assert.ok(s.answer().text.includes(cards[0].explanation));
    assert.equal(s.host.querySelector('.feedbackTitle').textContent, correct ? 'Richtig beantwortet' : 'Das ist noch nicht richtig');
    assert.equal(s.dom.window.document.activeElement, s.host.querySelector('.feedbackTitle'));
    assert.equal(group().querySelectorAll('[aria-pressed="true"]').length, 1);
    assert.equal(group().querySelector('[aria-pressed="true"] span').textContent, correct ? cards[0].answer : 'Isolierte Alternative B');
    assert.ok(options().every(node => node.disabled));
    assert.equal(s.host.querySelector('.correctChoice span').textContent, cards[0].answer);
    assert.equal(s.host.querySelectorAll('.wrongChoice').length, correct ? 0 : 1);
    assert.equal(s.button('Gewusst').disabled, false);
    assert.equal(s.writes.length, writes, 'An answer is separate from the optional local self-rating');
    assert.equal(s.host.querySelector('.sources').open, false);
    assert.ok(s.host.textContent.includes('Isolierte Quellenangabe'));
    await s.click('Weiter ohne Bewertung'); await s.complete(0);
    assert.equal(s.question(), cards[1].question); blind(s);
    assert.equal(group().querySelectorAll('[aria-pressed="true"]').length, 0);
    await React.act(async () => { staleOther(); duplicate(); await tick(); });
    blind(s); assert.equal(s.writes.length, writes); assert.equal(s.calls.length, 1);
  } finally { await s.cleanup(); }
});

test('Native text cards can still reveal and hide; a retained reveal cannot open a successor four-choice card', async () => {
  const legacy = { ...cards[0] }; delete legacy.choices;
  const props = { cards: [legacy, ...cards.slice(1)] }, s = await fixture(base, props);
  try {
    blind(s); assert.equal(s.host.querySelector('[aria-label="Antwort wählen"]'), null);
    const reveal = nativeHandler(s.button('Antwort zeigen'), 'onClick');
    await s.click('Antwort zeigen'); assert.equal(s.answer().hidden, false);
    assert.ok(s.answer().text.includes(legacy.explanation));
    await s.click('Antwort ausblenden'); blind(s);
    props.cards = cards; await s.render();
    assert.equal(s.host.querySelectorAll('[aria-label="Antwort wählen"] button').length, 4);
    const writes = s.writes.length;
    await React.act(async () => { reveal(); await tick(); });
    blind(s); assert.equal(s.host.querySelector('.rating'), null); assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('Full origin identity includes all query values and browser hash; invalid fields can still have a repairable origin', async () => {
  const s = await fixture();
  try {
    const { flashcardRouteOriginIsCurrent: current, flashcardRouteIsReady: ready } = createLoader()('lib/flashcard-navigation.js');
    assert.equal(current(s.router), true);
    s.setBrowser(base + '#anderer-kontext'); assert.equal(current(s.router), false);
    s.setRouter(base + '#anderer-kontext'); assert.equal(current(s.router), true);
    s.setBrowser(base + '&ref=neu&ref=zweiter#anderer-kontext'); s.setRouter(base + '&ref=neu&ref=zweiter#anderer-kontext'); assert.equal(current(s.router), true);
    s.router.query.ref = ['neu', 'fremd']; assert.equal(current(s.router), false);
    const invalid = '/lernen/lernkarten?kategorie=&q=Reh&q=Gams'; s.setBrowser(invalid); s.setRouter(invalid); assert.equal(current(s.router), true); assert.equal(ready(s.router, categories), false);
  } finally { await s.cleanup(); }
});

test('Native category, mode, card and browser-history commits keep each newly selected question blind', async () => {
  const s = await fixture();
  try {
    blind(s); await s.chooseAnswer(); assert.equal(s.answer().hidden, false);
    await s.chooseCategory('hundewesen'); assert.equal(s.calls[0].kind, 'push'); assert.equal(s.question(), 'Reh: isolierte Frage?'); assert.equal(s.answer().hidden, false);
    await s.complete(0); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s);
    await s.chooseAnswer(); await s.history(base); assert.equal(s.question(), 'Reh: isolierte Frage?'); blind(s);
    await s.chooseAnswer(); const writes = s.writes.length; await s.changeMode(); assert.equal(s.answer().hidden, false); await s.complete(1); assert.equal(s.question(), 'Reh: isolierte Frage?'); blind(s);
    await s.chooseAnswer(); await s.click('Weiter ohne Bewertung'); await s.complete(2); assert.equal(s.question(), 'Gams: isolierte Frage?'); blind(s); assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

for (const outcome of ['false', 'reject']) test(`A ${outcome} category push under its unchanged confirmed address preserves the deliberate answer`, async () => {
  const s = await fixture();
  try {
    await s.chooseAnswer(); const answer = s.answer(), writes = s.writes.length; await s.chooseCategory('hundewesen');
    if (outcome === 'false') await s.accept(0, false); else await s.reject(0);
    assert.equal(s.router.asPath, base); assert.equal(s.question(), 'Reh: isolierte Frage?'); assert.deepEqual(s.answer(), answer); assert.equal(s.writes.length, writes); assert.match(s.host.textContent, /konnte nicht geöffnet werden/);
  } finally { await s.cleanup(); }
});

for (const nextStarted of [false, true]) test(`Browser-first history withholds old content and actions${nextStarted ? ' after Next route start too' : ''}`, async () => {
  const s = await fixture();
  try {
    await s.chooseAnswer(); const oldRate = nativeHandler(s.button('Gewusst'), 'onClick'), oldNext = nativeHandler(s.button('Weiter ohne Bewertung'), 'onClick');
    const oldCategory = nativeHandler(s.host.querySelector('.categorySwitch'), 'onClick'), writes = s.writes.length;
    await s.browserFirst(target, nextStarted); assert.equal(s.question(), null); assert.equal(s.answer(), null); assert.equal(s.host.querySelector('[data-practice-value="wildkunde"]').disabled, true);
    await React.act(async () => { oldRate(); oldNext(); oldCategory(); await tick(); });
    assert.equal(s.calls.length, 0); assert.equal(s.writes.length, writes);
    await s.history(target); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); assert.equal(s.calls.length, 0); assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('Router-first adoption also withholds the new card until the browser adopts the exact URL', async () => {
  const s = await fixture();
  try {
    await s.chooseAnswer(); const writes = s.writes.length; s.setRouter(target); await s.render(); assert.equal(s.question(), null); assert.equal(s.answer(), null);
    s.setBrowser(target); await s.render(); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); assert.equal(s.writes.length, writes); assert.equal(s.calls.length, 0);
  } finally { await s.cleanup(); }
});

test('A raw/query mismatch in an otherwise unchanged foreign query field cannot reveal or rate a card', async () => {
  const s = await fixture(base + '&ref=ursprung');
  try {
    const reveal = nativeHandler(s.answerButton(), 'onClick'), writes = s.writes.length; s.router.query.ref = 'anderer-wert'; await s.render(); assert.equal(s.question(), null);
    await React.act(async () => { reveal(); await tick(); }); assert.equal(s.answer(), null); assert.equal(s.writes.length, writes);
    s.router.query.ref = 'ursprung'; await s.render(); assert.equal(s.question(), 'Reh: isolierte Frage?'); blind(s);
  } finally { await s.cleanup(); }
});

test('Explicit empty, repeated or unknown category/mode fields remain repairable when the complete address agrees', async () => {
  for (const suffix of ['kategorie=', 'kategorie=unknown', 'kategorie=wildkunde&kategorie=wildkunde', 'kategorie=wildkunde&modus=offen']) {
    const s = await fixture('/lernen/lernkarten?' + suffix);
    try { assert.equal(s.question(), null); assert.equal(s.host.querySelector('[data-practice-value="hundewesen"]').disabled, false); await s.chooseCategory('hundewesen'); assert.equal(s.calls.length, 1); await s.complete(0); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); }
    finally { await s.cleanup(); }
  }
});

test('Invalid course selection can use only its explicit ordinary All-cards escape; a stale address blocks that escape', async () => {
  const s = await fixture('/lernen/lernkarten?kurs=unbekannter-kurs', { selection: { invalid: true } });
  try {
    assert.equal(s.question(), null); const link = [...s.dom.window.document.querySelectorAll('a')].find(node => node.textContent === 'Alle Lernkarten'); assert.ok(link);
    await React.act(async () => { link.click(); await tick(); }); assert.equal(s.calls.length, 1); assert.equal(s.calls[0].kind, 'push'); assert.equal(s.calls[0].href, '/lernen/lernkarten?kategorie=all');
  } finally { await s.cleanup(); }
  const stale = await fixture('/lernen/lernkarten?kurs=unbekannter-kurs', { selection: { invalid: true } });
  try {
    const link = [...stale.dom.window.document.querySelectorAll('a')].find(node => node.textContent === 'Alle Lernkarten'); stale.setBrowser(target);
    await React.act(async () => { link.click(); await tick(); }); assert.equal(stale.calls.length, 0); assert.equal(stale.question(), null);
  } finally { await stale.cleanup(); }
});

for (const adoptRouterToo of [false, true]) test(`Debounced search cannot overwrite another browser context without a render${adoptRouterToo ? ', even when its router is already current' : ''}`, async () => {
  const s = await fixture();
  try {
    const writes = s.writes.length; await s.search('Reh'); assert.equal(s.timers.size, 1); s.setBrowser(target); if (adoptRouterToo) s.setRouter(target);
    await s.flushTimers(); assert.equal(s.calls.length, 0); assert.equal(s.writes.length, writes);
    if (adoptRouterToo) { assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); } else assert.equal(s.question(), null);
  } finally { await s.cleanup(); }
});

for (const adoptRouterToo of [false, true]) test(`A pending accepted request cannot replay its queued mode over a later foreign browser URL${adoptRouterToo ? ' and ready router' : ''}`, async () => {
  const s = await fixture();
  try {
    const writes = s.writes.length; await s.search('Reh'); await s.flushTimers(); assert.equal(s.calls.length, 1); await s.commit(0); await s.changeMode(); assert.equal(s.calls.length, 1);
    s.setBrowser(target); if (adoptRouterToo) s.setRouter(target); await s.accept(0); assert.equal(s.calls.length, 1); assert.equal(s.writes.length, writes);
    await s.history(target); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); assert.equal(s.calls.length, 1);
  } finally { await s.cleanup(); }
});

test('An owned browser-first target may finish when its matching router really catches up', async () => {
  const s = await fixture();
  try {
    await s.chooseAnswer(); const writes = s.writes.length; await s.chooseCategory('hundewesen'); const href = s.calls[0].href; s.setBrowser(href); await s.render(); assert.equal(s.question(), null);
    await s.accept(0); assert.equal(s.question(), null); s.setRouter(href); await s.render(); assert.equal(s.question(), 'Hund: isolierte Frage?'); blind(s); assert.equal(s.answerButton().disabled, false); assert.equal(s.writes.length, writes);
  } finally { await s.cleanup(); }
});

test('A rejected mixed-phase rating navigation keeps its already recorded rating and duplicate-action guard on rollback', async () => {
  const href = base.replace('&modus=alle', ''), s = await fixture(href);
  try {
    await s.chooseAnswer(); await s.click('Gewusst'); assert.equal(s.calls.length, 1); const writes = s.writes.length;
    s.setBrowser(s.calls[0].href); await s.render(); assert.equal(s.question(), null); await s.accept(0, false);
    s.setBrowser(href); await s.render(); assert.equal(s.question(), 'Reh: isolierte Frage?'); assert.equal(s.answer().hidden, false); assert.equal(s.button('Gewusst').disabled, true);
    await React.act(async () => { nativeHandler(s.button('Gewusst'), 'onClick')(); await tick(); }); assert.equal(s.writes.length, writes); assert.equal(s.calls.length, 1);
    await s.click('Weiter ohne Bewertung'); await s.complete(1); assert.equal(s.question(), 'Gams: isolierte Frage?'); blind(s);
  } finally { await s.cleanup(); }
});

test('Actual unmount blocks captured native answer, rating, next, category, search and form callbacks', async () => {
  const s = await fixture();
  try {
    const reveal = nativeHandler(s.answerButton(), 'onClick'), category = nativeHandler(s.host.querySelector('.categorySwitch'), 'onClick');
    const search = nativeHandler(s.dom.window.document.querySelector('input[type="search"]'), 'onChange'), submit = nativeHandler(s.dom.window.document.querySelector('form'), 'onSubmit');
    await s.chooseAnswer(); const rate = nativeHandler(s.button('Gewusst'), 'onClick'), next = nativeHandler(s.button('Weiter ohne Bewertung'), 'onClick'), writes = s.writes.length;
    await s.unmount(); await React.act(async () => { reveal(); rate(); next(); category(); search({ target: { value: 'Hund' } }); submit({ preventDefault() {} }); await tick(); });
    assert.equal(s.calls.length, 0); assert.equal(s.writes.length, writes); assert.equal(s.timers.size, 0);
  } finally { await s.cleanup(); }
});

test('Reload remains available for its current error, while a captured native retry is inert after browser drift or unmount', async () => {
  for (const boundary of ['browser', 'unmount']) {
    let reloads = 0; const s = await fixture(base, { loadError: 'Isolierter Ladefehler.', onReload: () => reloads++ });
    try {
      const retry = nativeHandler(s.button('Erneut laden'), 'onClick'); await s.click('Erneut laden'); assert.equal(reloads, 1);
      if (boundary === 'browser') s.setBrowser(target); else await s.unmount();
      await React.act(async () => { retry(); await tick(); }); assert.equal(reloads, 1, boundary);
    } finally { await s.cleanup(); }
  }
});

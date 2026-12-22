const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { createRoot } = local('react-dom/client');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const seed = 'isolated_ui_seed', revision = '0123456789abcdef';
const highscoreKey = 'jagdlatein-revierduell-highscore-v1';
const topics = createLoader()('lib/learning-categories.js').learningCategoryDetails.filter(item => item.slug !== 'jagdrecht').map((item, index) => ({ slug: item.slug, title: item.title, count: 7 + index }));
const questions = Array.from({ length: 7 }, (_, i) => ({
  id: `fixture-${i}`, categorySlug: `thema-${i}`, courseTitle: `Lernkontext ${i + 1}`,
  prompt: `Isolierte Testfrage ${i + 1}?`, options: ['a', 'b', 'c', 'd'].map(id => ({ id, text: `Antwort ${id.toUpperCase()}` })),
  correctIds: ['a'], explanation: `Unveränderte Erklärung ${i + 1}.`, sourceScope: i % 2 ? 'course' : 'lesson',
  reviewedOn: '2026-10-04', sources: [{ id: 'shared-source-id', title: `Originalnachweis ${i + 1}`, url: `https://example.invalid/original-${i}` }],
  href: `/kurse/isolierter-kurs-${i}#lesson-fixture-${i}`,
}));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function reactHandler(node, name = 'onClick') { const key = Object.keys(node).find(value => value.startsWith('__reactProps$')); assert.ok(key, 'real React DOM props exist'); return node[key][name]; }

async function harness({ path = `/revierduell?duell=${seed}&v=${revision}`, ready = true, overrides = {}, storage, consent, analyticsEnabled = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://jagdlatein.de' + path });
  const descriptors = new Map();
  const assign = (key, value) => { descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  let time = 1000, timerId = 0, blocked = false, currentConsent = consent || { known: false, enabled: false, accountKey: null, consentVersion: null };
  const timers = new Map(), subscribers = new Set(), events = [], pushes = [], pushCalls = [], scrolls = [], writes = [];
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'KeyboardEvent']) assign(key, dom.window[key]);
  assign('IS_REACT_ACT_ENVIRONMENT', true);
  const originalPerformance = globalThis.performance;
  assign('performance', new Proxy(originalPerformance, { get: (target, key) => key === 'now' ? () => time : typeof Reflect.get(target, key, target) === 'function' ? Reflect.get(target, key, target).bind(target) : Reflect.get(target, key, target) }));
  assign('setInterval', (callback, delay) => { assert.equal(delay, 250); const id = ++timerId; timers.set(id, callback); return id; });
  assign('clearInterval', id => timers.delete(id));
  dom.window.HTMLElement.prototype.scrollIntoView = function(options) { scrolls.push({ id: this.id, options }); };
  dom.window.scrollTo = options => scrolls.push({ window: true, options });
  if (storage) Object.defineProperty(dom.window, 'localStorage', { configurable: true, get: () => storage });
  const storageObject = dom.window.localStorage;
  if (!storage && storageObject) {
    const original = storageObject.setItem.bind(storageObject);
    Object.defineProperty(storageObject, 'setItem', { configurable: true, value: (key, value) => { writes.push([key, value]); original(key, value); } });
  }
  const queryFor = raw => { const query = {}; for (const [key, value] of new URL(raw, 'https://jagdlatein.de').searchParams) query[key] = Object.hasOwn(query, key) ? [...(Array.isArray(query[key]) ? query[key] : [query[key]]), value] : value; return query; };
  const router = { isReady: ready, asPath: path, pathname: '/revierduell', query: queryFor(path), push: async (value, as, options) => { pushes.push(value); pushCalls.push({ value, as, options }); return false; } };
  const engine = createLoader()('lib/revierduell.js');
  const requestSelection = query => ({ seedQuery: engine.normaliseDuellSeed(query.duell), targetQuery: engine.parseDuellTarget(query.ziel), revisionQuery: engine.normaliseDuellRevision(query.v), topicQuery: engine.normaliseDuellTopic(query.thema) });
  let props = { seed, revision, target: null, topic: engine.normaliseDuellTopic(router.query.thema), topics, questions, unavailable: false, analyticsEnabled, requestSelection: requestSelection(router.query), initialRawPath: path.split('#')[0], ...overrides };
  const load = createLoader({
    'next/router': { useRouter: () => router },
    'next/link': { __esModule: true, default: ({ children, href, prefetch, ...other }) => React.createElement('a', { href, 'data-prefetch': String(prefetch), ...other }, children) },
    './LearningToolLayout': { __esModule: true, default: ({ children, title, headingOnly, hideCommunity, className }) => React.createElement('main', { className, 'data-heading-only': String(headingOnly), 'data-hide-community': String(hideCommunity) }, React.createElement('h1', {}, title), children) },
    '../lib/usage-analytics': { usagePreferenceClient: { getSnapshot: () => currentConsent, isBlocked: () => blocked, subscribe: callback => { subscribers.add(callback); return () => subscribers.delete(callback); } } },
    '../lib/revierduell-analytics': { emitDuellAnalytics: (name, options) => { if (options.enabled && options.isCurrent()) { events.push({ name, options }); return true; } return false; } },
  });
  const Component = load('components/RevierDuell.js').default, root = createRoot(dom.window.document.getElementById('root'));
  const act = fn => React.act(async () => { await fn?.(); await Promise.resolve(); await Promise.resolve(); });
  const render = async extra => { props = { ...props, ...extra }; await act(() => root.render(React.createElement(Component, props))); };
  const text = () => dom.window.document.body.textContent;
  const button = label => [...dom.window.document.querySelectorAll('button')].find(node => node.textContent.trim() === label);
  const click = async node => { assert.ok(node, 'button exists'); await act(() => node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }))); };
  const key = async (value, options = {}, target = dom.window) => act(() => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...options })));
  const settle = async fn => act(fn);
  const setPath = raw => { dom.window.history.replaceState(null, '', raw); router.asPath = raw; router.query = queryFor(raw); };
  const changeTopic = value => act(() => { const select = dom.window.document.getElementById('revierduell-topic'); assert.ok(select); select.value = value; select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
  const commit = async (raw, extra = {}) => { dom.window.history.pushState(null, '', raw); router.asPath = raw; router.query = queryFor(raw); await render({ initialRawPath: raw.split('#')[0], requestSelection: requestSelection(router.query), ...extra }); };
  const traverse = async (direction, extra = {}) => act(async () => {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { dom.window.removeEventListener('popstate', moved); reject(Error('Synthetic history did not move')); }, 2000);
      const moved = () => { clearTimeout(timer); const raw = dom.window.location.pathname + dom.window.location.search + dom.window.location.hash; router.asPath = raw; router.query = queryFor(raw); props = { ...props, initialRawPath: raw.split('#')[0], requestSelection: requestSelection(router.query), ...extra }; root.render(React.createElement(Component, props)); resolve(); };
      dom.window.addEventListener('popstate', moved, { once: true }); dom.window.history[direction]();
    });
  });
  const answerButtons = () => [...dom.window.document.querySelectorAll('[role="group"] button')];
  const finish = async () => { if (button('Duell starten')) await click(button('Duell starten')); for (let i = 0; i < 7; i++) { await key('1'); await key('Enter'); } assert.ok(dom.window.document.getElementById('revierduell-result')); };
  const close = async () => { await act(() => root.unmount()); dom.window.close(); for (const [key, descriptor] of descriptors) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; };
  await render();
  return { dom, router, render, act, settle, text, button, click, key, setPath, changeTopic, commit, traverse, answerButtons, finish, close, events, pushes, pushCalls, scrolls, timers, writes,
    setTime: value => { time = value; }, time: () => time,
    tick: () => act(() => { for (const callback of [...timers.values()]) callback(); }),
    consent: value => act(() => { currentConsent = value; for (const callback of subscribers) callback(); }),
    blocked: value => { blocked = value; }, props: () => props, selection: () => requestSelection(router.query),
  };
}

async function finishMixed(h, wrong = [1], timeouts = [4]) {
  await h.click(h.button('Duell starten'));
  for (let index = 0; index < 7; index++) {
    if (timeouts.includes(index)) { h.setTime(h.time() + 16000); await h.tick(); }
    else await h.key(wrong.includes(index) ? '2' : '1');
    await h.key('Enter');
  }
  assert.ok(h.dom.window.document.getElementById('revierduell-result'));
}

test('Revierduell DOM: seven questions, four answers, manual feedback, sources last and unchanged inherited dates', async () => {
  const h = await harness({ path: `/revierduell?duell=${seed}&ziel=0&v=${revision}`, overrides: { target: 0 } });
  try {
    assert.equal(h.dom.window.document.querySelector('main').dataset.headingOnly, 'true');
    assert.equal(h.dom.window.document.querySelector('main').dataset.hideCommunity, 'true');
    assert.match(h.text(), /0 Punkte schlagen/); assert.equal(h.dom.window.document.getElementById('revierduell-quellen'), null);
    await h.click(h.button('Duell starten'));
    for (let i = 0; i < 7; i++) {
      assert.equal(h.dom.window.document.getElementById('revierduell-question').textContent, `Isolierte Testfrage ${i + 1}?`);
      assert.equal(h.answerButtons().length, 4); assert.equal(h.dom.window.document.activeElement.id, 'revierduell-question');
      assert.match(h.text(), new RegExp(`Lernkontext ${i + 1}`));
      await h.key('1'); assert.ok(h.answerButtons().every(node => node.disabled));
      assert.match(h.text(), /Deine richtige Antwort/); assert.match(h.text(), new RegExp(`Unveränderte Erklärung ${i + 1}`));
      const link = h.dom.window.document.querySelector(`a[href="${questions[i].href}"]`); assert.equal(link.dataset.prefetch, 'false');
      h.setTime(h.time() + 20000); await h.tick(); assert.match(h.text(), new RegExp(`Frage ${i + 1} von 7`), 'feedback never auto-advances');
      await h.key('Enter');
    }
    assert.match(h.text(), /Wissensfuchs/); assert.match(h.text(), /8['’]330 Punkte/); assert.match(h.text(), /7 von 7/); assert.match(h.text(), /Challenge gewonnen/);
    const details = h.dom.window.document.getElementById('revierduell-quellen'); assert.equal(details.open, false); assert.equal(details.querySelectorAll('section').length, 7);
    assert.equal(details.querySelectorAll('time[datetime="2026-10-04"]').length, 7); assert.match(details.textContent, /keine zusätzliche Einzelzuordnung/);
    assert.equal(details.querySelectorAll('a[rel="noopener noreferrer"]').length, 7); assert.equal(h.dom.window.document.querySelector('[data-revierduell-reader]').lastElementChild, details);
    assert.equal(h.dom.window.localStorage.getItem(highscoreKey), '8330'); assert.equal(h.dom.window.document.activeElement.id, 'revierduell-result');
    assert.equal(h.events.length, 0, 'default has no analytics');
  } finally { await h.close(); }
});

test('Revierduell DOM: readiness, exact raw identity, SSR selection and initial hash semantics', async () => {
  const h = await harness({ ready: false });
  try {
    const staleStart = reactHandler(h.button('Duell starten')); await h.act(() => staleStart()); assert.equal(h.dom.window.document.getElementById('revierduell-question'), null);
    h.router.isReady = true; await h.render(); await h.click(h.button('Duell starten')); assert.match(h.text(), /Frage 1 von 7/);
    const oldAnswer = reactHandler(h.answerButtons()[0]); h.setPath(`/revierduell?duell=${seed}&v=${revision}&q=changed`);
    await h.act(() => oldAnswer()); assert.equal(h.dom.window.document.querySelector('.feedback'), null);
    await h.render(); assert.equal(h.dom.window.document.querySelector('[data-revierduell-reader]').hidden, true);
    h.setPath(`/revierduell?duell=${seed}&v=${revision}#oberer-rand`);
    await h.render({ initialRawPath: `/revierduell?duell=${seed}&v=${revision}` }); assert.equal(h.dom.window.document.querySelector('[data-revierduell-reader]').hidden, false);
    const hashAnswer = reactHandler(h.answerButtons()[0]); h.dom.window.history.replaceState(null, '', `/revierduell?duell=${seed}&v=${revision}#anderer-rand`);
    await h.act(() => hashAnswer()); assert.equal(h.dom.window.document.querySelector('.feedback'), null);
  } finally { await h.close(); }
});

test('Revierduell DOM: bare and explicitly invalid seeds retain fresh SSR round without URL replacement', async () => {
  for (const path of ['/revierduell', '/revierduell?duell=&ziel=700', '/revierduell?duell=a&duell=b&ziel=10']) {
    const h = await harness({ path });
    try { assert.equal(h.dom.window.document.querySelector('[data-revierduell-reader]').hidden, false); await h.click(h.button('Duell starten')); assert.match(h.text(), /Frage 1 von 7/); assert.equal(h.pushes.length, 0); assert.equal(h.dom.window.location.pathname + h.dom.window.location.search, path); }
    finally { await h.close(); }
  }
});

test('Revierduell DOM: delayed visibility/focus timers expire once, keep feedback and reset streak', async () => {
  const h = await harness();
  try {
    await h.click(h.button('Duell starten')); await h.key('1'); await h.key('Enter'); assert.match(h.text(), /Serie 1/);
    const lateAnswer = reactHandler(h.answerButtons()[0]); h.setTime(h.time() + 16000);
    await h.act(() => h.dom.window.document.dispatchEvent(new h.dom.window.Event('visibilitychange')));
    assert.match(h.text(), /Zeit abgelaufen/); assert.match(h.text(), /Serie 0/); assert.match(h.text(), /\+0 Punkte/);
    await h.act(() => lateAnswer()); await h.tick(); await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));
    assert.match(h.text(), /Frage 2 von 7/); assert.equal(h.dom.window.document.querySelectorAll('.feedback').length, 1);
    await h.key('Enter'); const next = reactHandler(h.answerButtons()[0]); h.setTime(h.time() + 16001); await h.act(() => next()); assert.match(h.text(), /Zeit abgelaufen/);
  } finally { await h.close(); }
});

test('Revierduell DOM: sixteen-second text, timer and progress agree; answers remain possible after twelve seconds', async () => {
  const h = await harness();
  try {
    assert.match(h.text(), /Du hast 16 Sekunden je Frage/); assert.match(h.text(), /16 s je Frage/); assert.doesNotMatch(h.text(), /12 Sekunden|12 s|zwölf Sekunden/); assert.match(h.text(), /höchstens 420 Zeitpunkte/);
    await h.click(h.button('Duell starten')); const start = h.time();
    assert.equal(h.dom.window.document.querySelector('[role="timer"]').textContent, '16 s');
    assert.equal(h.dom.window.document.querySelector('progress[aria-label="Verbleibende Antwortzeit"]').max, 16000);
    h.setTime(start + 12000); await h.tick();
    assert.equal(h.dom.window.document.querySelector('[role="timer"]').textContent, '4 s');
    assert.ok(h.answerButtons().every(node => !node.disabled)); assert.doesNotMatch(h.text(), /Zeit abgelaufen/);
    h.setTime(start + 15999); await h.key('1'); assert.match(h.text(), /Deine richtige Antwort/); assert.match(h.text(), /\+500 Punkte/);
    await h.key('Enter'); h.setTime(h.time() + 16000); await h.tick();
    assert.match(h.text(), /Keine Antwort innerhalb der 16 Sekunden/); assert.ok(h.answerButtons().every(node => node.disabled));
  } finally { await h.close(); }
});

test('Revierduell DOM: keyboard ignores repeats, modifiers and editable fields; wrong answer remains explicit', async () => {
  const h = await harness();
  try {
    await h.click(h.button('Duell starten')); await h.key('1', { repeat: true }); await h.key('1', { ctrlKey: true }); await h.key('1', { altKey: true }); await h.key('1', { metaKey: true });
    const input = h.dom.window.document.createElement('input'); h.dom.window.document.body.append(input); await h.key('1', {}, input);
    for (const tag of ['button', 'a', 'summary']) { const outside = h.dom.window.document.createElement(tag); h.dom.window.document.body.append(outside); await h.key('1', {}, outside); outside.remove(); }
    const dialog = h.dom.window.document.createElement('div'); dialog.setAttribute('role', 'dialog'); h.dom.window.document.body.append(dialog); await h.key('1', {}, dialog); dialog.remove();
    assert.ok(h.answerButtons().every(node => !node.disabled)); await h.key('2');
    assert.match(h.text(), /Deine Antwort/); assert.match(h.text(), /Richtige Antwort/); assert.match(h.text(), /\+0 Punkte/);
    assert.equal(h.answerButtons().length, 4); assert.equal(h.dom.window.document.querySelector('.feedback h3').getAttribute('role'), 'status');
    await h.key('Enter', { repeat: true }); assert.match(h.text(), /Frage 1 von 7/); await h.key('Enter'); assert.match(h.text(), /Frage 2 von 7/);
  } finally { await h.close(); }
});

test('Revierduell DOM: retained answer/next handlers and final controls cannot act in another round', async () => {
  const h = await harness();
  try {
    await h.click(h.button('Duell starten')); const answer = reactHandler(h.answerButtons()[0]); await h.key('1'); const next = reactHandler(h.button('Nächste Frage')); await h.key('Enter');
    await h.act(() => { answer(); next(); }); assert.match(h.text(), /Frage 2 von 7/); assert.ok(h.answerButtons().every(node => !node.disabled));
    for (let i = 1; i < 7; i++) { await h.key('1'); await h.key('Enter'); }
    const oldNew = reactHandler(h.button('Neue Runde')), oldRestart = reactHandler(h.button('Diese Runde nochmals'));
    await h.click(h.button('Diese Runde nochmals')); await h.act(() => { oldNew(); oldRestart(); });
    assert.ok(h.button('Duell starten')); assert.equal(h.pushes.length, 0); assert.equal(h.dom.window.localStorage.getItem(highscoreKey), '8330');
  } finally { await h.close(); }
});

test('Revierduell DOM: native-share cancellation never copies; failed share leaves a manual read-only URL', async () => {
  const h = await harness();
  try {
    await h.finish(); let copied = 0, shared;
    Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async () => copied++ } });
    Object.defineProperty(h.dom.window.navigator, 'share', { configurable: true, value: async value => { shared = value; throw Object.assign(new Error('cancel'), { name: 'AbortError' }); } });
    await h.click(h.button('Challenge teilen')); assert.equal(copied, 0); assert.match(h.text(), /Teilen abgebrochen/);
    const url = new URL(shared.url); assert.equal(url.searchParams.get('duell'), seed); assert.equal(url.searchParams.get('v'), revision); assert.equal(url.searchParams.get('ziel'), '8330');
    assert.equal(h.dom.window.document.querySelector('input[readonly]').value, shared.url);
    Object.defineProperty(h.dom.window.navigator, 'share', { configurable: true, value: async () => { throw Error('blocked'); } });
    await h.click(h.button('Challenge teilen')); assert.equal(copied, 0); assert.match(h.text(), /Du kannst ihn unten kopieren/);
    await h.click(h.button('Link kopieren')); assert.equal(copied, 1); assert.match(h.text(), /Challenge-Link kopiert/);
  } finally { await h.close(); }
});

test('Revierduell DOM: share promise owners block parallel/stale controls and ignore replaced payloads', async () => {
  const h = await harness({ analyticsEnabled: true, consent: { known: true, enabled: true, accountKey: 'fixture-account', consentVersion: 'fixture-v1' } });
  try {
    await h.finish(); const share = deferred(); let copied = 0;
    Object.defineProperty(h.dom.window.navigator, 'share', { configurable: true, value: () => share.promise });
    Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async () => copied++ } });
    const oldShare = reactHandler(h.button('Challenge teilen')), oldRestart = reactHandler(h.button('Diese Runde nochmals')), oldNew = reactHandler(h.button('Neue Runde'));
    await h.act(() => { oldShare(); oldRestart(); oldNew(); oldShare(); });
    assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.pushes.length, 0);
    const changed = questions.map((question, index) => index === 0 ? { ...question, prompt: 'Neu übernommene Frage?' } : question);
    await h.render({ questions: changed }); assert.ok(h.button('Duell starten'));
    await h.settle(() => share.resolve()); assert.equal(copied, 0); assert.doesNotMatch(h.text(), /Challenge geteilt/); assert.equal(h.events.filter(event => event.name === 'revierduell_share').length, 0);
    await h.act(() => oldNew()); assert.equal(h.pushes.length, 0);
  } finally { await h.close(); }
});

test('Revierduell DOM: successful delayed share and clipboard survive same-owner parent renders', async () => {
  const h = await harness({ analyticsEnabled: true, consent: { known: true, enabled: true, accountKey: 'isolated-account', consentVersion: 'v1' } });
  try {
    await h.finish(); const share = deferred(), copy = deferred();
    Object.defineProperty(h.dom.window.navigator, 'share', { configurable: true, value: () => share.promise });
    Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: () => copy.promise } });
    await h.click(h.button('Challenge teilen')); assert.equal(h.button('Challenge teilen').disabled, true);
    await h.render({ linkNotice: 'Isolierte Statusänderung.' }); assert.equal(h.button('Challenge teilen').disabled, true); assert.ok(h.dom.window.document.querySelector('input[readonly]'));
    await h.settle(() => share.resolve()); assert.match(h.text(), /Challenge geteilt/); assert.equal(h.button('Challenge teilen').disabled, false);
    assert.equal(h.events.filter(event => event.name === 'revierduell_share').length, 1);
    await h.click(h.button('Link kopieren')); await h.render({ linkNotice: '' }); assert.equal(h.button('Link kopieren').disabled, true);
    await h.settle(() => copy.resolve()); assert.match(h.text(), /Challenge-Link kopiert/); assert.equal(h.button('Link kopieren').disabled, false);
    assert.equal(h.events.filter(event => event.name === 'revierduell_copy').length, 1);
    assert.equal(h.events.filter(event => event.name === 'revierduell_view').length, 1, 'same owner rerenders do not duplicate views');
  } finally { await h.close(); }
});

test('Revierduell DOM: clipboard fallback, unavailable clipboard and after-unmount promise continuations', async () => {
  const h = await harness(); let closed = false;
  try {
    await h.finish(); await h.click(h.button('Challenge teilen')); assert.match(h.text(), /Kopiere den Link aus dem Feld/);
    const copy = deferred(); Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: () => copy.promise } });
    const oldNew = reactHandler(h.button('Neue Runde')); await h.click(h.button('Link kopieren'));
    await h.close(); closed = true; await h.settle(() => { copy.resolve(); oldNew(); }); assert.equal(h.pushes.length, 0);
  } finally { if (!closed) await h.close(); }
});

test('Revierduell DOM: new-round push failures are visible and never optimistically replace selection', async () => {
  const h = await harness();
  try {
    await h.finish(); const push = deferred(); h.router.push = value => { h.pushes.push(value); return push.promise; };
    const oldShare = reactHandler(h.button('Challenge teilen')); await h.click(h.button('Neue Runde')); await h.act(() => oldShare());
    assert.match(h.pushes[0], /^\/revierduell\?duell=d1_[a-f0-9]{32}$/); assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.dom.window.document.querySelector('input[readonly]'), null);
    await h.settle(() => push.resolve(false)); assert.match(h.text(), /Neue Runde konnte nicht geladen werden/i); assert.ok(!h.button('Neue Runde').disabled);
    h.router.push = async () => { throw Error('route rejected'); }; await h.click(h.button('Neue Runde')); assert.match(h.text(), /Bitte versuche es erneut/);
  } finally { await h.close(); }
});

test('Revierduell DOM: old route new-round rejection cannot write to the newer committed round', async () => {
  const h = await harness();
  try {
    await h.finish(); const push = deferred(); h.router.push = () => push.promise; await h.click(h.button('Neue Runde'));
    h.setPath(`/revierduell?duell=new_seed&v=${revision}`); await h.render({ seed: 'new_seed', initialRawPath: h.router.asPath, requestSelection: h.selection() });
    await h.settle(() => push.reject(Error('old rejection'))); assert.ok(h.button('Duell starten')); assert.doesNotMatch(h.text(), /konnte nicht geladen/);
  } finally { await h.close(); }
});

test('Revierduell DOM: source mismatch notice has no engine initialization; secure-random failure stays visible', async () => {
  const h = await harness({ overrides: { unavailable: true, questions: [], target: null } });
  try {
    assert.match(h.text(), /Challenge ist nicht mehr verfügbar/); assert.equal(h.button('Duell starten'), undefined);
    Object.defineProperty(h.dom.window.crypto, 'getRandomValues', { configurable: true, value: () => { throw Error('denied'); } });
    await h.click(h.button('Neue Runde starten')); assert.match(h.text(), /sichere neue Runde ist hier nicht verfügbar/); assert.equal(h.pushes.length, 0);
  } finally { await h.close(); }
});

test('Revierduell DOM: storage denial never prevents play, invalid stored scores cannot become a record', async () => {
  const denied = await harness({ storage: { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } } });
  try { assert.match(denied.text(), /Bestwert ist hier nicht dauerhaft verfügbar/); await denied.finish(); assert.match(denied.text(), /8['’]330 Punkte/); } finally { await denied.close(); }
  const invalid = await harness({ storage: { getItem: () => '99999', setItem: (key, value) => { assert.equal(key, highscoreKey); assert.equal(value, '8330'); } } });
  try { assert.doesNotMatch(invalid.text(), /99.?999/); await invalid.finish(); } finally { await invalid.close(); }
});

test('Revierduell DOM: existing higher valid record remains and only owned highscore key is written', async () => {
  const writes = [], h = await harness({ storage: { getItem: key => { assert.equal(key, highscoreKey); return '8330'; }, setItem: (...value) => writes.push(value) } });
  try { await h.click(h.button('Duell starten')); for (let i = 0; i < 7; i++) { await h.key('2'); await h.key('Enter'); } assert.equal(writes.length, 0); assert.match(h.text(), /8['’]330 Punkte/); assert.match(h.text(), /0 von 7/); } finally { await h.close(); }
});

test('Revierduell DOM: named analytics require flag plus current account consent, view resumes after opt-in', async () => {
  const h = await harness({ analyticsEnabled: true });
  try {
    assert.equal(h.events.length, 0); await h.click(h.button('Duell starten')); assert.equal(h.events.length, 0);
    const consent = { known: true, enabled: true, accountKey: 'isolated-account', consentVersion: 'fixture-v1' }; await h.consent(consent);
    assert.deepEqual(h.events.map(event => event.name), ['revierduell_view']); await h.consent(consent); assert.equal(h.events.length, 1);
    await h.key('1'); assert.deepEqual(h.events.map(event => event.name), ['revierduell_view', 'revierduell_answer']);
    assert.deepEqual(Object.keys(h.events[0].options).sort(), ['enabled', 'isCurrent']);
    await h.consent({ ...consent, enabled: false }); assert.ok(h.events.every(event => event.options.isCurrent() === false));
    await h.consent(consent); assert.equal(h.events.filter(event => event.name === 'revierduell_view').length, 2);
    await h.key('Enter'); assert.equal(h.events.filter(event => event.name === 'revierduell_question_view').length, 1);
    h.setPath(`/revierduell?duell=${seed}&v=${revision}#changed`); assert.ok(h.events.every(event => event.options.isCurrent() === false));
  } finally { await h.close(); }
});

test('Revierduell DOM: anonymous or migration-disabled analytics emit nothing even with complete play', async () => {
  for (const options of [{ analyticsEnabled: false, consent: { known: true, enabled: true, accountKey: 'fixture', consentVersion: 'v1' } }, { analyticsEnabled: true, consent: { known: true, enabled: true, accountKey: null, consentVersion: 'v1' } }]) {
    const h = await harness(options); try { await h.finish(); assert.equal(h.events.length, 0); } finally { await h.close(); }
  }
});

test('Revierduell DOM: one simple topic select follows existing categories and reports the actual supplied pool size', async () => {
  const h = await harness();
  try {
    const select = h.dom.window.document.getElementById('revierduell-topic');
    assert.equal(h.dom.window.document.querySelectorAll('select').length, 1);
    assert.equal(h.dom.window.document.querySelector('label[for="revierduell-topic"]').textContent, 'Thema');
    assert.deepEqual([...select.options].map(option => [option.value, option.textContent]), [['', 'Gemischt'], ...topics.map(item => [item.slug, item.title])]);
    assert.ok(select.closest('[data-usage-private]')); assert.equal(select.getAttribute('aria-describedby'), 'revierduell-topic-count');
    assert.match(h.dom.window.document.getElementById('revierduell-topic-count').textContent, new RegExp(`${topics.reduce((sum, item) => sum + item.count, 0)} Fragen verfügbar`));
    assert.equal(h.dom.window.document.activeElement.id, 'revierduell-intro'); assert.deepEqual(h.scrolls.at(-1), { window: true, options: { top: 0, left: 0, behavior: 'auto' } });
    const stale = reactHandler(select, 'onChange'); await h.click(h.button('Duell starten'));
    assert.equal(h.dom.window.document.querySelector('select'), null); await h.act(() => stale({ target: { value: 'wildkunde' } })); assert.equal(h.pushes.length, 0);
  } finally { await h.close(); }
});

test('Revierduell DOM: topic navigation keeps context, waits for the actual SSR commit and starts only on request', async () => {
  const path = `/revierduell?duell=${seed}&ziel=0&v=${revision}&ref=guide&ref=second#overview`, h = await harness({ path, overrides: { target: 0 } });
  try {
    const push = deferred(), calls = []; h.router.push = (value, as, options) => { h.pushes.push(value); calls.push({ value, as, options }); return push.promise; };
    const oldSelect = reactHandler(h.dom.window.document.getElementById('revierduell-topic'), 'onChange'), oldStart = reactHandler(h.button('Duell starten')), previousScrolls = h.scrolls.length;
    await h.changeTopic('wildkunde'); assert.equal(h.pushes.length, 1);
    const url = new URL(h.pushes[0], 'https://jagdlatein.de'); assert.match(url.searchParams.get('duell'), /^d1_[a-f0-9]{32}$/); assert.equal(url.searchParams.get('thema'), 'wildkunde'); assert.equal(url.searchParams.has('ziel'), false); assert.equal(url.searchParams.has('v'), false); assert.deepEqual(url.searchParams.getAll('ref'), ['guide', 'second']); assert.equal(url.hash, '#overview'); assert.deepEqual(calls[0].options, { scroll: false });
    assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, ''); assert.equal(h.dom.window.document.getElementById('revierduell-topic').disabled, true); assert.match(h.text(), /0 Punkte schlagen/); assert.equal(h.scrolls.length, previousScrolls);
    await h.settle(() => push.resolve(true)); await h.act(() => { oldStart(); oldSelect({ target: { value: 'hundewesen' } }); });
    assert.equal(h.pushes.length, 1); assert.equal(h.dom.window.document.getElementById('revierduell-question'), null); assert.equal(h.button('Duell starten').disabled, true);
    const themed = questions.map(question => ({ ...question, categorySlug: 'wildkunde' }));
    await h.commit(h.pushes[0], { seed: url.searchParams.get('duell'), revision: 'fedcba9876543210', topic: 'wildkunde', target: null, questions: themed });
    assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, 'wildkunde'); assert.match(h.dom.window.document.getElementById('revierduell-topic-count').textContent, /7 Fragen verfügbar/); assert.ok(!h.button('Duell starten').disabled); assert.equal(h.dom.window.document.getElementById('revierduell-question'), null); assert.equal(h.dom.window.document.activeElement.id, 'revierduell-intro'); assert.deepEqual(h.scrolls.at(-1), { window: true, options: { top: 0, left: 0, behavior: 'auto' } });
    await h.act(() => oldSelect({ target: { value: 'hundewesen' } })); assert.equal(h.pushes.length, 1);
    await h.finish(); assert.equal(h.dom.window.document.querySelectorAll('select').length, 1); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, 'wildkunde');
    let copied; Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
    await h.click(h.button('Link kopieren')); const shared = new URL(copied); assert.equal(shared.searchParams.get('thema'), 'wildkunde'); assert.equal(shared.searchParams.get('v'), 'fedcba9876543210'); assert.equal(shared.searchParams.get('duell'), url.searchParams.get('duell')); assert.equal(shared.searchParams.get('ziel'), '8330');
    h.router.push = async value => { h.pushes.push(value); return false; }; await h.click(h.button('Neue Runde')); const next = new URL(h.pushes.at(-1), 'https://jagdlatein.de'); assert.equal(next.searchParams.get('thema'), 'wildkunde'); assert.notEqual(next.searchParams.get('duell'), url.searchParams.get('duell')); assert.deepEqual(next.searchParams.getAll('ref'), ['guide', 'second']); assert.equal(next.searchParams.has('ziel'), false); assert.equal(next.searchParams.has('v'), false);
  } finally { await h.close(); }
});

test('Revierduell DOM: topic changes and Gemischt remain distinct real history entries with ready rounds on back and forward', async () => {
  const h = await harness();
  try {
    h.router.push = async value => { h.pushes.push(value); return true; };
    await h.changeTopic('wildkunde'); const topicPath = h.pushes[0], topicSeed = new URL(topicPath, 'https://jagdlatein.de').searchParams.get('duell');
    const themed = questions.map(question => ({ ...question, categorySlug: 'wildkunde' })), topicProps = { seed: topicSeed, topic: 'wildkunde', revision: '1111111111111111', target: null, questions: themed };
    await h.commit(topicPath, topicProps); await h.finish(); await h.changeTopic(''); const mixedPath = h.pushes[1], mixedSeed = new URL(mixedPath, 'https://jagdlatein.de').searchParams.get('duell');
    assert.equal(new URL(mixedPath, 'https://jagdlatein.de').searchParams.has('thema'), false);
    const mixedProps = { seed: mixedSeed, topic: null, revision, target: null, questions };
    await h.commit(mixedPath, mixedProps); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, '');
    await h.traverse('back', topicProps); assert.equal(h.router.asPath, topicPath); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, 'wildkunde'); assert.ok(h.button('Duell starten')); assert.equal(h.dom.window.document.getElementById('revierduell-result'), null);
    await h.traverse('forward', mixedProps); assert.equal(h.router.asPath, mixedPath); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, ''); assert.ok(h.button('Duell starten')); assert.equal(h.dom.window.document.activeElement.id, 'revierduell-intro');
  } finally { await h.close(); }
});

test('Revierduell DOM: failed or cancelled topic push leaves current selection, challenge and round usable', async () => {
  const h = await harness({ path: `/revierduell?duell=${seed}&ziel=0&v=${revision}`, overrides: { target: 0 } });
  try {
    const before = h.scrolls.length; await h.changeTopic('wildkunde'); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, ''); assert.equal(h.dom.window.document.getElementById('revierduell-topic').disabled, false); assert.match(h.text(), /neue Runde konnte nicht geladen/); assert.match(h.text(), /0 Punkte schlagen/); assert.equal(h.scrolls.length, before);
    await h.changeTopic(''); assert.equal(h.pushes.length, 1, 'choosing the committed topic does not create a round');
    h.router.push = async value => { h.pushes.push(value); throw Error('rejected topic'); }; await h.changeTopic('hundewesen'); assert.equal(h.pushes.length, 2); assert.match(h.text(), /Bitte versuche es erneut/); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, '');
    await h.click(h.button('Duell starten')); assert.match(h.text(), /Frage 1 von 7/);
  } finally { await h.close(); }
});

test('Revierduell DOM: stale topic callbacks after raw-origin drift or unmount never navigate', async () => {
  const h = await harness(); let closed = false;
  try {
    const oldSelect = reactHandler(h.dom.window.document.getElementById('revierduell-topic'), 'onChange'); h.setPath(`/revierduell?duell=${seed}&v=${revision}&context=changed`);
    await h.act(() => oldSelect({ target: { value: 'wildkunde' } })); assert.equal(h.pushes.length, 0);
    await h.render({ initialRawPath: h.router.asPath, requestSelection: h.selection() }); const currentSelect = reactHandler(h.dom.window.document.getElementById('revierduell-topic'), 'onChange');
    await h.close(); closed = true; await h.settle(() => currentSelect({ target: { value: 'hundewesen' } })); assert.equal(h.pushes.length, 0);
  } finally { if (!closed) await h.close(); }
});

test('Revierduell DOM: late topic rejection cannot replace committed content; metadata revision invalidates old controls', async () => {
  const h = await harness();
  try {
    const push = deferred(); h.router.push = value => { h.pushes.push(value); return push.promise; }; await h.changeTopic('wildkunde');
    const path = h.pushes[0], nextSeed = new URL(path, 'https://jagdlatein.de').searchParams.get('duell'); await h.commit(path, { seed: nextSeed, topic: 'wildkunde', target: null, questions: questions.map(question => ({ ...question, categorySlug: 'wildkunde' })) });
    await h.settle(() => push.reject(Error('stale rejection'))); assert.doesNotMatch(h.text(), /konnte nicht geladen/); assert.equal(h.dom.window.document.getElementById('revierduell-topic').disabled, false);
    await h.click(h.button('Duell starten')); const oldAnswer = reactHandler(h.answerButtons()[0]);
    await h.render({ topics: topics.map(item => item.slug === 'wildkunde' ? { ...item, count: 19 } : item) }); assert.ok(h.button('Duell starten')); assert.match(h.dom.window.document.getElementById('revierduell-topic-count').textContent, /19 Fragen verfügbar/);
    await h.act(() => oldAnswer()); assert.equal(h.dom.window.document.getElementById('revierduell-question'), null);
  } finally { await h.close(); }
});

test('Revierduell DOM: invalid or undersized categories cannot navigate or manufacture a question count', async () => {
  const limited = topics.map(item => item.slug === 'wildkunde' ? { ...item, count: 6 } : item), h = await harness({ overrides: { topics: limited } });
  try {
    const select = h.dom.window.document.getElementById('revierduell-topic'), handler = reactHandler(select, 'onChange'); assert.equal(select.querySelector('option[value="wildkunde"]').disabled, true); assert.equal(select.querySelector('option[value="jagdrecht"]'), null);
    for (const value of ['jagdrecht', 'unknown', ['wildkunde'], 'wildkunde']) await h.act(() => handler({ target: { value } })); assert.equal(h.pushes.length, 0); assert.equal(select.value, '');
  } finally { await h.close(); }
});

test('Revierduell page identity includes the chosen topic and supplied topic metadata', () => {
  const Page = createLoader({ '../lib/revierduell-server': { getDuellPageProps: () => { throw Error('No server or bank needed for identity'); } } })('pages/revierduell.js').default;
  const props = { seed, revision, target: null, initialRawPath: '/revierduell', topic: null, topics };
  const key = Page(props).key; assert.notEqual(Page({ ...props, topic: 'wildkunde' }).key, key); assert.notEqual(Page({ ...props, topics: topics.map(item => ({ ...item, count: item.count + 1 })) }).key, key); assert.equal(Page({ ...props, linkNotice: 'unchanged owner' }).key, key);
});

test('Revierduell review DOM: only original wrong and timeout questions, blind choices, untimed manual explanations and unchanged result', async () => {
  let stored = null; const writes = [], h = await harness({ path: `/revierduell?duell=${seed}&ziel=0&v=${revision}&thema=wildkunde`, overrides: { topic: 'wildkunde', target: 0 }, analyticsEnabled: true, consent: { known: true, enabled: true, accountKey: 'isolated-account', consentVersion: 'v1' }, storage: { getItem: () => stored, setItem: (key, value) => { writes.push([key, value]); stored = value; } } });
  try {
    await finishMixed(h); const originalScore = h.dom.window.document.querySelector('.score').textContent, originalEvents = h.events.map(event => event.name), originalQuestions = JSON.stringify(h.props().questions), originalWrites = [...writes];
    assert.equal(h.button('Fehler ohne Zeitdruck üben (2)').disabled, false); await h.click(h.button('Fehler ohne Zeitdruck üben (2)'));
    const card = () => h.dom.window.document.querySelector('[data-duell-review]');
    assert.equal(h.dom.window.document.getElementById('revierduell-result'), null); assert.equal(h.dom.window.document.querySelector('[role="timer"]'), null); assert.equal(h.dom.window.document.querySelector('.score'), null); assert.equal(h.dom.window.document.querySelector('select'), null); assert.equal(h.timers.size, 0);
    assert.equal(h.dom.window.document.activeElement.id, 'revierduell-review-question'); assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[1].prompt); assert.equal(h.answerButtons().length, 4); assert.deepEqual(h.answerButtons().map(button => button.textContent), ['1Antwort A', '2Antwort B', '3Antwort C', '4Antwort D']); assert.doesNotMatch(card().textContent, /Deine Antwort|Richtige Antwort|Unveränderte Erklärung/);
    const details = h.dom.window.document.getElementById('revierduell-quellen'); assert.equal(details.open, false); assert.equal(details.querySelectorAll('section').length, 7); assert.equal(h.dom.window.document.querySelector('[data-revierduell-reader]').lastElementChild, details);
    h.setTime(h.time() + 1000000); await h.tick(); await h.act(() => h.dom.window.dispatchEvent(new h.dom.window.Event('focus'))); assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[1].prompt);
    await h.key('2'); assert.match(card().textContent, /Deine Antwort/); assert.match(card().textContent, /Richtige Antwort/); assert.ok(h.answerButtons().every(button => button.disabled)); assert.match(card().textContent, /Unveränderte Erklärung 2\./); const lesson = card().querySelector(`a[href="${questions[1].href}"]`); assert.equal(lesson.dataset.prefetch, 'false'); assert.equal(h.dom.window.document.activeElement.tagName, 'H3');
    h.setTime(h.time() + 1000000); await h.tick(); assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[1].prompt); await h.key('Enter');
    assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[4].prompt); assert.doesNotMatch(card().textContent, /Deine Antwort|Richtige Antwort|Unveränderte Erklärung/); await h.key('1'); assert.match(card().textContent, /Deine richtige Antwort/); assert.match(card().textContent, /Unveränderte Erklärung 5\./); await h.click(h.button('Zur Auswertung'));
    assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.dom.window.document.querySelector('.score').textContent, originalScore); assert.match(h.text(), /5 von 7/); assert.match(h.text(), /Challenge gewonnen/); assert.equal(h.dom.window.document.getElementById('revierduell-topic').value, 'wildkunde'); assert.deepEqual(writes, originalWrites); assert.equal(stored, originalWrites[0][1]); assert.deepEqual(h.events.map(event => event.name), originalEvents); assert.equal(JSON.stringify(h.props().questions), originalQuestions); assert.equal(h.dom.window.document.activeElement.id, 'revierduell-result'); assert.equal(details.open, false);
    let copied; Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } }); await h.click(h.button('Link kopieren')); const challenge = new URL(copied); assert.equal(challenge.searchParams.get('ziel'), stored); assert.equal(challenge.searchParams.get('duell'), seed); assert.equal(challenge.searchParams.get('thema'), 'wildkunde'); assert.equal(challenge.searchParams.get('v'), revision); assert.deepEqual(h.events.map(event => event.name), [...originalEvents, 'revierduell_copy']); assert.deepEqual(writes, originalWrites);
  } finally { await h.close(); }
});

test('Revierduell review DOM: perfect rounds expose no error-practice button', async () => {
  const h = await harness(); try { await h.finish(); assert.equal([...h.dom.window.document.querySelectorAll('button')].some(button => button.textContent.startsWith('Fehler ohne Zeitdruck üben')), false); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null); } finally { await h.close(); }
});

test('Revierduell review DOM: interaction tickets block retained result actions before commit and after returning', async () => {
  const h = await harness();
  try {
    await finishMixed(h); let shares = 0, copies = 0; Object.defineProperty(h.dom.window.navigator, 'share', { configurable: true, value: async () => shares++ }); Object.defineProperty(h.dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async () => copies++ } });
    const oldReview = reactHandler(h.button('Fehler ohne Zeitdruck üben (2)')), oldShare = reactHandler(h.button('Challenge teilen')), oldCopy = reactHandler(h.button('Link kopieren')), oldNew = reactHandler(h.button('Neue Runde')), oldRestart = reactHandler(h.button('Diese Runde nochmals')), oldSelect = reactHandler(h.dom.window.document.getElementById('revierduell-topic'), 'onChange');
    const oldResultActions = () => { oldReview(); oldShare(); oldCopy(); oldNew(); oldRestart(); oldSelect({ target: { value: 'wildkunde' } }); };
    await h.act(() => { oldReview(); oldResultActions(); }); assert.ok(h.dom.window.document.querySelector('[data-duell-review]')); assert.equal(h.pushes.length, 0); assert.equal(shares, 0); assert.equal(copies, 0);
    const oldCancel = reactHandler(h.button('Üben beenden')); await h.act(() => { oldCancel(); oldResultActions(); }); assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null); assert.equal(h.pushes.length, 0); assert.equal(shares, 0); assert.equal(copies, 0);
    await h.act(() => oldResultActions()); assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.pushes.length, 0); assert.equal(shares, 0); assert.equal(copies, 0);
    await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); await h.act(() => oldCancel()); assert.ok(h.dom.window.document.querySelector('[data-duell-review]')); await h.click(h.button('Üben beenden')); await h.click(h.button('Link kopieren')); assert.equal(copies, 1, 'newly rendered result controls remain usable');
  } finally { await h.close(); }
});

test('Revierduell review DOM: old review answer, Next and Cancel cannot cross feedback, question or session boundaries', async () => {
  const h = await harness();
  try {
    await finishMixed(h); await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); const oldAnswer = reactHandler(h.answerButtons()[0]), askingCancel = reactHandler(h.button('Üben beenden'));
    await h.act(() => { oldAnswer(); oldAnswer(); askingCancel(); }); assert.ok(h.button('Nächster Fehler')); assert.match(h.text(), /Unveränderte Erklärung 2/);
    const next = reactHandler(h.button('Nächster Fehler')), feedbackCancel = reactHandler(h.button('Üben beenden')); await h.act(() => { next(); next(); feedbackCancel(); oldAnswer(); });
    assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[4].prompt); assert.ok(h.answerButtons().every(button => !button.disabled)); assert.doesNotMatch(h.dom.window.document.querySelector('[data-duell-review]').textContent, /Unveränderte Erklärung/);
    const secondCancel = reactHandler(h.button('Üben beenden')); await h.click(h.button('Üben beenden')); await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); await h.act(() => { secondCancel(); next(); feedbackCancel(); oldAnswer(); }); assert.equal(h.dom.window.document.getElementById('revierduell-review-question').textContent, questions[1].prompt); assert.ok(h.answerButtons().every(button => !button.disabled));
  } finally { await h.close(); }
});

test('Revierduell review DOM: pending share and clipboard keep practice blocked until their current completion', async () => {
  for (const mode of ['share', 'copy']) {
    const h = await harness();
    try {
      await finishMixed(h); const pending = deferred(), review = reactHandler(h.button('Fehler ohne Zeitdruck üben (2)'));
      Object.defineProperty(h.dom.window.navigator, mode === 'share' ? 'share' : 'clipboard', { configurable: true, value: mode === 'share' ? () => pending.promise : { writeText: () => pending.promise } });
      await h.click(h.button(mode === 'share' ? 'Challenge teilen' : 'Link kopieren')); await h.act(() => review()); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null); assert.equal(h.button('Fehler ohne Zeitdruck üben (2)').disabled, true);
      await h.settle(() => pending.resolve()); await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); assert.ok(h.dom.window.document.querySelector('[data-duell-review]'));
    } finally { await h.close(); }
  }
});

test('Revierduell review DOM: pending navigation blocks practice and a committed new round rejects old review entry', async () => {
  const h = await harness();
  try {
    await finishMixed(h); const review = reactHandler(h.button('Fehler ohne Zeitdruck üben (2)')), pending = deferred(); h.router.push = value => { h.pushes.push(value); return pending.promise; }; await h.click(h.button('Neue Runde')); await h.act(() => review()); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null);
    await h.settle(() => pending.resolve(true)); await h.act(() => review()); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null);
    const next = h.pushes[0]; await h.commit(next, { seed: new URL(next, 'https://jagdlatein.de').searchParams.get('duell'), target: null }); await h.act(() => review()); assert.ok(h.button('Duell starten')); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null);
  } finally { await h.close(); }
});

test('Revierduell review DOM: raw-origin, SSR replacement and unmount stop retained review actions and lesson links', async () => {
  const h = await harness(); let closed = false;
  try {
    await finishMixed(h); await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); await h.key('1'); const next = reactHandler(h.button('Nächster Fehler')), cancel = reactHandler(h.button('Üben beenden')), link = reactHandler(h.dom.window.document.querySelector('[data-duell-review] a')); let prevented = 0;
    h.setPath(`/revierduell?duell=${seed}&v=${revision}&origin=changed`); await h.act(() => { next(); cancel(); link({ preventDefault: () => prevented++ }); }); assert.equal(prevented, 1); assert.match(h.dom.window.document.querySelector('[data-duell-review]').textContent, /Unveränderte Erklärung 2/);
    await h.render({ initialRawPath: h.router.asPath, requestSelection: h.selection() }); assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.equal(h.dom.window.document.querySelector('[data-duell-review]'), null);
    await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); await h.key('1'); const unmountNext = reactHandler(h.button('Nächster Fehler')), unmountCancel = reactHandler(h.button('Üben beenden')); await h.close(); closed = true; await h.settle(() => { unmountNext(); unmountCancel(); next(); cancel(); }); assert.equal(h.pushes.length, 0);
  } finally { if (!closed) await h.close(); }
  const replacement = await harness();
  try { await finishMixed(replacement); await replacement.click(replacement.button('Fehler ohne Zeitdruck üben (2)')); const oldAnswer = reactHandler(replacement.answerButtons()[0]), oldCancel = reactHandler(replacement.button('Üben beenden')); await replacement.render({ questions: questions.map((question, index) => index === 0 ? { ...question, prompt: 'Neu übernommene Frage?' } : question) }); await replacement.act(() => { oldAnswer(); oldCancel(); }); assert.ok(replacement.button('Duell starten')); assert.equal(replacement.dom.window.document.querySelector('[data-duell-review]'), null); } finally { await replacement.close(); }
});

test('Revierduell review DOM: practice keyboard ignores repeat, modifiers and editing; consent changes cannot record practice answers', async () => {
  const consent = { known: true, enabled: true, accountKey: 'isolated-account', consentVersion: 'v1' }, h = await harness({ analyticsEnabled: true, consent });
  try {
    await finishMixed(h); const scored = h.events.filter(event => !event.name.endsWith('_view')).map(event => event.name); await h.click(h.button('Fehler ohne Zeitdruck üben (2)')); await h.key('1', { repeat: true }); await h.key('1', { ctrlKey: true }); await h.key('1', { altKey: true }); await h.key('1', { metaKey: true }); const input = h.dom.window.document.createElement('input'); h.dom.window.document.body.append(input); await h.key('1', {}, input); input.remove(); assert.ok(h.answerButtons().every(button => !button.disabled));
    await h.consent({ ...consent, enabled: false }); await h.key('1'); await h.key('Enter'); await h.consent(consent); await h.key('1'); await h.key('Enter'); assert.ok(h.dom.window.document.getElementById('revierduell-result')); assert.deepEqual(h.events.filter(event => !event.name.endsWith('_view')).map(event => event.name), scored);
  } finally { await h.close(); }
});

test('A mixed duel shows the category belonging to each question and to its unscored review', async () => {
  const mixed = questions.map((q, index) => ({ ...q, categorySlug: topics[index].slug }));
  const h = await harness({ overrides: { questions: mixed } });
  try {
    await h.click(h.button('Duell starten'));
    const context = id => h.dom.window.document.getElementById(id).previousElementSibling.textContent;
    for (let i = 0; i < mixed.length; i++) {
      assert.equal(context('revierduell-question'), topics[i].title + ' · ' + mixed[i].courseTitle);
      await h.key(i === 1 || i === 4 ? '2' : '1');
      await h.key('Enter');
    }
    await h.click(h.button('Fehler ohne Zeitdruck üben (2)'));
    assert.equal(context('revierduell-review-question'), topics[1].title + ' · ' + mixed[1].courseTitle);
  } finally { await h.close(); }
});

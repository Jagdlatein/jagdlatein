// Real ReactDOM and native details, buttons and media events. The cases,
// router and media properties are synthetic. No video is fetched or played.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const base = '/lernen/wildtier-videofaelle';
const moment = 'Beobachtungsmoment anhalten', back = 'Zurück zur Frage';
const cases = ['eins', 'zwei'].map(id => ({
  id, title: 'Testfall ' + id, species: 'Testmotiv', location: 'Testort', duration: 20,
  src: '/synthetic/' + id + '.webm', poster: '/synthetic/' + id + '.jpg', modifications: 'Isolierter Test.',
  transcript: 'Testbeschreibung ' + id, observations: ['Beispiel'], tags: [], course: '/testkurs',
  author: 'Test', license: 'Test', licenseUrl: '/test-lizenz', source: '/test-quelle',
  questions: [3.75, 8].map((at, index) => ({
    id: 'frage-' + index, question: 'Testfrage ' + id + ' ' + index, at, answer: 0,
    choices: ['Wahl A', 'Wahl B', 'Wahl C', 'Wahl D'], explanation: 'Testauflösung ' + id + ' ' + index,
  })),
}));

async function fixture(t) {
  const address = id => base + '?eintrag=' + id + '#video-fall';
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://video.invalid' + address(cases[0].id) });
  const win = dom.window, saved = new Map(), calls = [], scrolls = [], media = new WeakMap();
  const state = player => {
    if (!media.has(player)) media.set(player, { time: 0, duration: NaN, loads: 0, pauses: 0, plays: 0, seeks: [] });
    return media.get(player);
  };
  Object.defineProperties(win.HTMLMediaElement.prototype, {
    duration: { get() { return state(this).duration; } },
    readyState: { get() { return Number.isFinite(this.duration) ? 1 : 0; } },
    currentTime: { get() { return state(this).time; }, set(value) { state(this).time = value; state(this).seeks.push(value); } },
    load: { value() { state(this).loads++; } },
    pause: { value() { state(this).pauses++; } },
    play: { value() { state(this).plays++; return Promise.resolve(); } },
  });
  win.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this); };
  for (const [key, value] of Object.entries({ window: win, document: win.document, navigator: win.navigator,
    HTMLMediaElement: win.HTMLMediaElement, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const router = {
    isReady: true, asPath: address(cases[0].id), query: { eintrag: cases[0].id },
    async push(href) {
      calls.push(href);
      router.query = href.query;
      router.asPath = address(href.query.eintrag);
      win.history.replaceState(null, '', router.asPath);
      return true;
    },
  };
  const wrap = value => ({ __esModule: true, default: value });
  const load = createLoader({
    'next/router': { useRouter: () => router },
    'next/link': ({ href, children }) => React.createElement('a', { href }, children),
    './LearningToolLayout': wrap(({ children }) => React.createElement('main', null, children)),
    './PageMenu': { ...wrap(({ children }) => React.createElement('aside', null, children)), openPageMenu() {}, closePageMenu() {} },
    './MediaExamLawLink': wrap(() => null),
    '../lib/learning-video-links': { learningVideoLinks: [] },
    '../lib/wildlife-video-cases': { wildlifeVideoCases: cases, wildlifeVideoQuestionCount: 4, videoCaseMatches: () => true },
  });
  const Component = load('components/WildlifeVideoCases.js').default;
  const root = local('react-dom/client').createRoot(document.getElementById('root'));
  const act = action => React.act(async () => { action(); });
  const render = () => act(() => root.render(React.createElement(Component)));
  t.after(async () => {
    try { await act(() => root.unmount()); }
    finally {
      dom.window.close();
      for (const [key, previous] of saved) {
        if (previous) Object.defineProperty(globalThis, key, previous);
        else delete globalThis[key];
      }
    }
  });
  const button = label => [...document.querySelectorAll('button')].find(node => node.textContent.trim() === label);
  const click = label => act(() => {
    const node = button(label);
    assert.ok(node && !node.disabled && !node.closest('details:not([open]), [hidden], [inert]'), label);
    node.focus();
    node.click();
  });
  const read = async () => {
    await act(() => document.querySelector('#video-textfassung summary').click());
    await click('Textfassung gelesen – Fragen öffnen');
  };
  const player = () => document.querySelector('video');
  const title = () => document.querySelector('h3[data-video-question-title]');
  const metadata = video => act(() => {
    state(video).duration = 20;
    video.dispatchEvent(new win.Event('loadedmetadata'));
  });
  await render();
  return { calls, scrolls, state, player, title, button, click, read, metadata, render };
}

test('Reading the transcript focuses the first question and enables its choices without loading media', async t => {
  const h = await fixture(t), video = h.player(), first = cases[0].questions[0];
  assert.equal(video.preload, 'none');
  assert.equal(video.autoplay, false);
  assert.ok(!h.button(back));
  assert.ok(first.choices.every(choice => h.button(choice).disabled));
  await h.read();
  assert.equal(h.title()?.textContent, first.question);
  assert.ok(document.activeElement === h.title());
  assert.equal(h.title().getAttribute('aria-describedby'), null);
  assert.equal(document.getElementById('video-rueckmeldung'), null);
  assert.ok(first.choices.every(choice => !h.button(choice).disabled));
  assert.equal(h.state(video).loads, 0);
  assert.equal(h.state(video).plays, 0);
  assert.deepEqual(h.state(video).seeks, []);
  assert.deepEqual(h.calls, []);
});

test('An unloaded moment focuses the player, loads it once and seeks only on the first metadata event', async t => {
  const h = await fixture(t), video = h.player(), media = h.state(video);
  await h.read();
  await h.click(moment);
  assert.ok(document.activeElement === video);
  assert.ok(h.button(back));
  assert.equal(media.loads, 1);
  assert.deepEqual(media.seeks, []);
  await h.metadata(video);
  assert.deepEqual(media.seeks, [cases[0].questions[0].at]);
  assert.ok(media.pauses > 0);
  await h.click(back);
  assert.ok(document.activeElement === h.title());
  const count = h.scrolls.length;
  await h.metadata(video);
  await h.render();
  assert.deepEqual(media.seeks, [cases[0].questions[0].at]);
  assert.ok(document.activeElement === h.title());
  assert.equal(h.scrolls.length, count);
  assert.equal(media.loads, 1);
  assert.equal(media.plays, 0);
  assert.deepEqual(h.calls, []);
});

test('Returning before the metadata arrives cancels the requested moment', async t => {
  const h = await fixture(t), video = h.player(), media = h.state(video);
  await h.read();
  const title = h.title();
  await h.click(moment);
  assert.equal(media.loads, 1);
  await h.click(back);
  assert.ok(document.activeElement === title);
  const count = h.scrolls.length;
  await h.metadata(video);
  assert.deepEqual(media.seeks, []);
  assert.equal(media.plays, 0);
  assert.equal(h.scrolls.length, count);
  assert.ok(document.activeElement === title);
});

test('An already loaded moment pauses immediately and returning keeps the same question, answer and score', async t => {
  const h = await fixture(t), video = h.player(), media = h.state(video), address = window.location.href;
  const first = cases[0].questions[0];
  await h.metadata(video);
  assert.deepEqual(media.seeks, []);
  await h.read();
  await h.click(first.choices[1]);
  const title = h.title(), score = () => document.querySelector('progress').value;
  const feedback = () => document.querySelector('[role="status"]').textContent;
  const before = feedback(), pauses = media.pauses;
  assert.ok(before.includes(first.explanation) && before.includes(first.choices[0]));
  assert.equal(score(), 1);
  await h.click(moment);
  assert.ok(document.activeElement === video);
  assert.ok(media.pauses > pauses);
  assert.deepEqual(media.seeks, [first.at]);
  assert.equal(media.loads, 0);
  const returning = h.button(back);
  assert.ok(returning && video.compareDocumentPosition(returning) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(returning.compareDocumentPosition(title) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  await h.click(back);
  assert.ok(document.activeElement === title && h.title() === title);
  assert.equal(feedback(), before);
  assert.equal(document.getElementById(title.getAttribute('aria-describedby')).textContent, before);
  assert.ok(before.includes('Du hast «' + first.choices[1] + '» gewählt.'));
  assert.equal(score(), 1);
  assert.ok(first.choices.every(choice => h.button(choice).disabled));
  assert.equal(media.plays, 0);
  assert.equal(window.location.href, address);
  assert.deepEqual(h.calls, []);
  await h.click('Nächste Frage');
  assert.ok(document.activeElement === h.title());
  assert.equal(h.title().getAttribute('aria-describedby'), null);
  assert.ok(!document.getElementById('video-rueckmeldung'));
  assert.ok(!document.body.textContent.includes(first.explanation));
  await h.click('Vorige Frage');
  assert.ok(document.activeElement === h.title());
  assert.equal(document.getElementById(h.title().getAttribute('aria-describedby')).textContent, before);
  assert.equal(score(), 1);
});

test('A case change removes the return and late metadata cannot move the new player or steal focus', async t => {
  const h = await fixture(t), original = h.player();
  await h.read();
  await h.click(moment);
  assert.ok(h.button(back));
  await h.click(cases[1].title);
  await h.render();
  const current = h.player(), focus = document.activeElement, count = h.scrolls.length;
  assert.ok(current !== original && !original.isConnected);
  assert.equal(h.title().textContent, cases[1].questions[0].question);
  assert.ok(!h.button(back));
  await h.metadata(original);
  await h.metadata(current);
  assert.ok(!h.button(back));
  assert.ok(document.activeElement === focus);
  assert.equal(h.scrolls.length, count);
  assert.equal(h.state(current).loads, 0);
  assert.deepEqual(h.state(current).seeks, []);
  assert.equal(h.state(original).plays + h.state(current).plays, 0);
  assert.equal(h.calls.length, 1);
});

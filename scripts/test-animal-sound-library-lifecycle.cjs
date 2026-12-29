// Real parent React lifetimes; all router/audio events are isolated doubles.
// This does not claim URL-owned library filters or quiz mode, device playback,
// a browser profile, persistent storage, or a new factual audio review.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), runtime = local('react/jsx-runtime');
const data = createLoader(), sounds = data('lib/animal-sounds.js').animalSounds;
const { animalSoundById: byId, soundFeedback } = data('lib/animal-sounds.js');
const { filterAnimalSounds } = data('lib/animal-sound-learning.js');
const base = '/lernen/tierstimmen';

async function fixture({ realPlayers = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://jagdlatein.test' + base });
  const saved = new Map(), handlers = new WeakMap(), players = new Map(), writes = [], pauses = [];
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  dom.window.HTMLMediaElement.prototype.pause = function () { pauses.push(this); };
  let mounted = true;
  const router = { isReady: true, query: {}, asPath: base };
  const intercept = method => (type, attributes, key) => {
    if (['button', 'input', 'select'].includes(type)) {
      const ref = attributes.ref;
      return runtime[method](type, { ...attributes, ref(element) {
        if (element) handlers.set(element, attributes);
        if (typeof ref === 'function') ref(element); else if (ref) ref.current = element;
      } }, key);
    }
    return runtime[method](type, attributes, key);
  };
  function Player(props) {
    players.set(props.sound.id, props);
    return React.createElement('audio', { controls: true, preload: 'none', 'data-sound-id': props.sound.id,
      'data-quiz': typeof props.reveal === 'boolean' ? 'true' : undefined, onPlay: props.onPlay });
  }
  const load = createLoader({
    react: { ...React, useState(initial) {
      const [value, setValue] = React.useState(initial);
      return [value, next => { writes.push({ afterUnmount: !mounted }); setValue(next); }];
    } },
    'react/jsx-runtime': { ...runtime, jsx: intercept('jsx'), jsxs: intercept('jsxs') },
    'next/router': { useRouter: () => router },
    'next/link': ({ href, children, prefetch, ...props }) => React.createElement('a', { ...props, href }, children),
    './LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) },
    ...(!realPlayers && { './AnimalSoundPlayer': { SoundPlayer: Player, SoundCredit: ({ sound }) =>
      React.createElement('a', { href: sound.sourceUrl, 'data-credit': sound.id }, sound.author) } }),
  });
  const Library = load('components/AnimalSounds.js').default;
  const { createRoot } = local('react-dom/client'), root = createRoot(dom.window.document.getElementById('root'));
  const f = {
    router, writes, pauses,
    get document() { return dom.window.document; },
    get text() { return dom.window.document.body.textContent; },
    get audio() { return dom.window.document.querySelector('audio[data-quiz="true"]'); },
    get questionId() { return this.audio?.dataset.soundId; },
    visibleIds() { return [...dom.window.document.querySelectorAll('audio[data-sound-id]')].map(element => element.dataset.soundId); },
    element(id) { const element = dom.window.document.getElementById(id); assert.ok(element, id); return element; },
    handler(element) { const props = handlers.get(element); assert.ok(props, 'Captured native attributes'); return props; },
    button(label) {
      const element = [...dom.window.document.querySelectorAll('button')].find(button => button.textContent === label);
      assert.ok(element, 'Button: ' + label); return element;
    },
    playProps(element = this.audio) { assert.ok(element); return players.get(element.dataset.soundId); },
    async act(fn) { await React.act(async () => { fn(); }); },
    async render() {
      const app = React.createElement(Library);
      await React.act(async () => root.render(realPlayers ? React.createElement(React.StrictMode, null, app) : app));
    },
    async click(label) { const button = this.button(label); assert.equal(button.disabled, false, label); await this.act(() => this.handler(button).onClick()); },
    async change(id, value) { const element = this.element(id); await this.act(() => this.handler(element).onChange({ target: { value } })); },
    async play() { const audio = this.audio, props = this.playProps(audio); await this.act(() => props.onPlay({ currentTarget: audio })); },
    depart(kind) {
      if (kind === 'query') router.query = { stimme: 'fasan' };
      else if (kind === 'ready') router.isReady = false;
      else {
        router.asPath = base + (kind === 'hash' ? '#audit-new-context' : '?audit=changed');
        dom.window.history.replaceState(null, '', router.asPath);
      }
    },
    async unmount() { if (!mounted) return; mounted = false; await React.act(async () => root.unmount()); },
    async dispose() {
      await this.unmount(); dom.window.close();
      for (const [name, previous] of saved) {
        if (previous) Object.defineProperty(globalThis, name, previous); else delete globalThis[name];
      }
    },
  };
  await f.render(); return f;
}

function captureLibraryActions(f) {
  const start = f.handler(f.button('Hörquiz starten')).onClick;
  const open = f.handler(f.button('Stimmen entdecken')).onClick;
  const search = f.handler(f.element('sound-search')).onChange;
  const group = f.handler(f.element('sound-group')).onChange;
  const size = f.handler(f.element('sound-round-size')).onChange;
  const reset = f.handler(f.button('Filter zurücksetzen')).onClick;
  const page = f.handler(f.button('Nächste Seite')).onClick;
  const audio = f.document.querySelector('audio'), play = f.playProps(audio).onPlay;
  return { audio, run() {
    start(); open(); search({ target: { value: 'Fasan' } }); group({ target: { value: 'mammals' } });
    size({ target: { value: 'all' } }); reset(); page(); play({ currentTarget: audio });
  } };
}

test('Local library filters, pages and ten/all round sizes remain useful without rewriting the URL', async () => {
  const f = await fixture();
  try {
    assert.equal(f.visibleIds().length, 12);
    await f.click('Nächste Seite'); assert.match(f.text, /Seite 2 von/);
    await f.change('sound-search', 'Fasan');
    const matching = filterAnimalSounds({ query: 'Fasan' }).map(sound => sound.id);
    assert.deepEqual(f.visibleIds(), matching); assert.match(f.text, /Die Hörrunde verwendet deine Auswahl/);
    await f.change('sound-group', 'mammals');
    assert.equal(f.visibleIds().length, 0);
    await f.click('Filter zurücksetzen'); assert.equal(f.visibleIds().length, 12);
    assert.equal(f.router.asPath, base);
    await f.click('Hörquiz starten'); assert.match(f.text, /Aufnahme 1 von 10/);
    await f.click('Stimmen entdecken');
    await f.change('sound-round-size', 'all'); await f.click('Hörquiz starten');
    assert.ok(f.text.includes(`Aufnahme 1 von ${sounds.length}`));
    assert.equal(f.router.asPath, base);
  } finally { await f.dispose(); }
});

test('Tapping the already open library never disables its filters, player or quiz start', async () => {
  const f = await fixture();
  try {
    await f.click('Stimmen entdecken');
    await f.click('Stimmen entdecken');
    await f.change('sound-search', byId.fasan.scientificName);
    assert.deepEqual(f.visibleIds(), ['fasan']);
    const audio = f.document.querySelector('audio');
    await f.act(() => f.playProps(audio).onPlay({currentTarget:audio}));
    assert.ok(!f.pauses.includes(audio));
    await f.click('Hörquiz starten');
    assert.ok(f.pauses.includes(audio));
    assert.equal(f.questionId, 'fasan');
    assert.ok(f.button(byId.fasan.name).disabled);
  } finally { await f.dispose(); }
});

test('A queued current start uses the latest combined search/group/size edits before React redraws', async () => {
  const f = await fixture();
  try {
    const search = f.handler(f.element('sound-search')).onChange;
    const group = f.handler(f.element('sound-group')).onChange;
    const size = f.handler(f.element('sound-round-size')).onChange;
    const start = f.handler(f.button('Hörquiz starten')).onClick;
    const expected = filterAnimalSounds({ query: 'Fasan', group: 'gamebirds' }).map(sound => sound.id);
    await f.act(() => {
      search({ target: { value: 'Fasan' } }); group({ target: { value: 'gamebirds' } });
      size({ target: { value: 'all' } }); start();
    });
    assert.ok(f.text.includes(`Aufnahme 1 von ${expected.length}`)); assert.ok(expected.includes(f.questionId));
    assert.equal(f.router.asPath, base);
  } finally { await f.dispose(); }
});

test('Current library playback pauses the preceding element, and real unmount pauses the current captured element', async () => {
  const f = await fixture();
  try {
    const [first, second] = [...f.document.querySelectorAll('audio')];
    await f.act(() => f.playProps(first).onPlay({ currentTarget: first }));
    await f.act(() => f.playProps(second).onPlay({ currentTarget: second }));
    assert.ok(f.pauses.includes(first));
    await f.unmount(); assert.ok(f.pauses.includes(second));
  } finally { await f.dispose(); }
});

test('Retained library start/open/filter/reset/round-size/page/play actions are inert after actual unmount', async () => {
  const f = await fixture();
  try {
    const actions = captureLibraryActions(f); await f.unmount(); const writes = f.writes.length;
    await f.act(() => actions.run());
    assert.equal(f.writes.length, writes); assert.ok(f.pauses.includes(actions.audio));
  } finally { await f.dispose(); }
});

test('Before-render raw URL, query, hash and readiness departures block old library actions at their first boundary', async () => {
  for (const kind of ['address', 'query', 'hash', 'ready']) {
    const f = await fixture();
    try {
      const actions = captureLibraryActions(f), before = f.text, writes = f.writes.length;
      f.depart(kind);
      await f.act(() => actions.run());
      assert.equal(f.writes.length, writes, kind); assert.equal(f.text, before, kind);
      assert.ok(f.pauses.includes(actions.audio), kind + ': stale play pauses its own target');
      // Observed A→B→A cannot make these captured actions current again.
      f.router.isReady = true; f.router.query = {}; f.router.asPath = base;
      f.document.defaultView.history.replaceState(null, '', base);
      await f.act(() => actions.run()); assert.equal(f.writes.length, writes, kind + ': no revival');
    } finally { await f.dispose(); }
  }
});

test('A new round invalidates retained library actions while the current round remains playable', async () => {
  const f = await fixture();
  try {
    const actions = captureLibraryActions(f);
    await f.change('sound-search', byId.fasan.scientificName); await f.click('Hörquiz starten');
    assert.equal(f.questionId, 'fasan'); const writes = f.writes.length, before = f.text;
    await f.act(() => actions.run());
    assert.equal(f.writes.length, writes); assert.equal(f.text, before);
    await f.play();
    const correct = f.button(byId.fasan.name); assert.equal(correct.disabled, false);
    await f.click(byId.fasan.name); assert.match(f.text, /Richtig erkannt/);
  } finally { await f.dispose(); }
});

test('Heard/answered/index guards retain single answers and reject old question play, answer and double-next callbacks', async () => {
  const f = await fixture();
  try {
    await f.click('Hörquiz starten');
    const first = f.questionId, audio = f.audio, play = f.playProps().onPlay;
    const firstAnswer = f.handler(f.button(byId[first].name)).onClick;
    const beforeHeard = f.writes.length;
    await f.act(firstAnswer); assert.equal(f.writes.length, beforeHeard);
    await f.play(); await f.act(() => { firstAnswer(); firstAnswer(); });
    assert.match(f.text, /1 richtig erkannt/);
    const next = f.handler(f.button('Nächste Aufnahme')).onClick;
    await f.act(() => { next(); next(); }); assert.match(f.text, /Aufnahme 2 von 10/);
    const count = f.writes.length;
    await f.act(() => { firstAnswer(); play({ currentTarget: audio }); next(); });
    assert.equal(f.writes.length, count); assert.ok(f.pauses.includes(audio));
    assert.ok([...f.document.querySelectorAll('[aria-label="Antwortmöglichkeiten"] button')].every(button => button.disabled));
  } finally { await f.dispose(); }
});

test('Quiz play/skip/answer/next and open/start callbacks cannot mutate after unmount or an unrendered URL/hash departure', async () => {
  for (const departure of ['unmount', 'query', 'hash']) {
    const f = await fixture();
    try {
      const oldStart = f.handler(f.button('Hörquiz starten')).onClick;
      await f.change('sound-search', byId.fasan.scientificName); await f.click('Hörquiz starten');
      const audio = f.audio, play = f.playProps().onPlay;
      const skip = f.handler(f.button('Ich weiß es noch nicht / Aufnahme überspringen')).onClick;
      const answer = f.handler(f.button(byId.fasan.name)).onClick;
      await f.play(); await f.act(answer);
      const next = f.handler(f.button('Ergebnis ansehen')).onClick, open = f.handler(f.button('Stimmen entdecken')).onClick;
      if (departure === 'unmount') await f.unmount(); else f.depart(departure);
      const count = f.writes.length;
      await f.act(() => { play({ currentTarget: audio }); skip(); answer(); next(); open(); oldStart(); });
      assert.equal(f.writes.length, count, departure); assert.ok(f.pauses.includes(audio), departure);
    } finally { await f.dispose(); }
  }
});

test('A complete filtered round preserves explanations and repeats only its uncertain voices with a fresh generation', async () => {
  const f = await fixture();
  try {
    await f.change('sound-search', 'Fasan');
    const pool = filterAnimalSounds({ query: 'Fasan' }).map(sound => sound.id);
    await f.click('Hörquiz starten');
    const visited = [], skipped = f.questionId;
    for (let i = 0; i < pool.length; i++) {
      const id = f.questionId; visited.push(id);
      if (i === 0) await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
      else { await f.play(); await f.click(byId[id].name); assert.ok(f.text.includes(byId[id].explanation)); }
      await f.click(i + 1 === pool.length ? 'Ergebnis ansehen' : 'Nächste Aufnahme');
    }
    assert.deepEqual([...visited].sort(), [...pool].sort());
    assert.ok(f.text.includes(`${pool.length - 1} von ${pool.length} Stimmen erkannt`));
    const oldRepeat = f.handler(f.button('Unsichere Stimmen wiederholen')).onClick;
    await f.act(oldRepeat); assert.equal(f.questionId, skipped); assert.match(f.text, /Aufnahme 1 von 1/);
    await f.play(); const count = f.writes.length;
    await f.act(oldRepeat); assert.equal(f.writes.length, count, 'Old result callbacks cannot reset this new round');
    await f.click(byId[skipped].name); await f.click('Ergebnis ansehen');
    assert.match(f.text, /1 von 1 Stimmen erkannt/);
  } finally { await f.dispose(); }
});

// The order is random. Fix the outcome per recording, never per button position.
const reviewPool = filterAnimalSounds({ query: 'Fasan', group: 'gamebirds' }).map(sound => sound.id);
const reviewButton = (f, id) => f.document.querySelector('button[data-sound-review="' + id + '"]');
const reviewPanels = f => [...f.document.querySelectorAll('[data-sound-review-panel]')];
const toggleReview = (f, id) => f.act(() => reviewButton(f, id).click());
async function finishMixedRound(f) {
  await f.change('sound-search', 'Fasan');
  await f.change('sound-group', 'gamebirds');
  await f.change('sound-round-size', 'all');
  await f.click('Hörquiz starten');
  const visited = [];
  for (let i = 0; i < reviewPool.length; i++) {
    const id = f.questionId;
    visited.push(id);
    assert.equal(f.document.querySelectorAll('[aria-label="Antwortmöglichkeiten"] button').length, 4);
    if (id === 'rebhuhn') await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
    else {
      await f.play();
      await f.click(byId[id === 'fasan' ? 'kuckuck' : id].name);
    }
    await f.click(i + 1 === reviewPool.length ? 'Ergebnis ansehen' : 'Nächste Aufnahme');
  }
  assert.deepEqual(visited.sort(), [...reviewPool].sort());
  assert.ok(f.text.includes(`${reviewPool.length - 2} von ${reviewPool.length} Stimmen erkannt`));
  assert.equal(f.document.querySelectorAll('button[data-sound-review]').length, 2);
  assert.equal(reviewPanels(f).length, 0);
  assert.deepEqual(f.visibleIds(), []);
}

test('Wrong and skipped voices can be heard individually, keeping the score, learning links and credits in the result', async () => {
  const f = await fixture();
  try {
    await finishMixedRound(f);
    const initial = f.text;
    for (const id of ['fasan', 'rebhuhn']) {
      const sound = byId[id], button = reviewButton(f, id);
      assert.equal(button.getAttribute('aria-expanded'), 'false');
      assert.match(button.textContent, /Noch einmal hören/);
      await toggleReview(f, id);
      assert.equal(reviewButton(f, id).getAttribute('aria-expanded'), 'true');
      assert.match(reviewButton(f, id).textContent, /Schliessen/);
      assert.deepEqual(reviewPanels(f).map(panel => panel.dataset.soundReviewPanel), [id]);
      const [panel] = reviewPanels(f), audio = panel.querySelector('audio');
      assert.deepEqual(f.visibleIds(), [id]);
      assert.equal(audio.autoplay, false);
      assert.ok(panel.textContent.includes(sound.cue));
      assert.ok(panel.textContent.includes(sound.confusion));
      assert.equal(panel.textContent.includes(byId.kuckuck.name), id === 'fasan');
      const lesson = panel.querySelector('a[href="' + sound.lessonUrl + '"]');
      assert.ok(lesson);
      const credit = panel.querySelector('[data-credit="' + id + '"]');
      assert.ok(credit);
      const sources = credit.closest('details');
      assert.equal(sources.open, false);
      assert.ok(lesson.compareDocumentPosition(sources) & f.document.defaultView.Node.DOCUMENT_POSITION_FOLLOWING);
      await f.act(() => f.playProps(audio).onPlay({ currentTarget: audio }));
      assert.ok(f.text.includes(`${reviewPool.length - 2} von ${reviewPool.length} Stimmen erkannt`));
      assert.equal(f.router.asPath, base);
      await toggleReview(f, id);
      assert.ok(f.pauses.includes(audio)); assert.deepEqual(f.visibleIds(), []);
      assert.equal(f.text, initial);
    }
  } finally { await f.dispose(); }
});

test('A → B → A review switches invalidate stale clicks and player events synchronously, even before React renders', async () => {
  const f = await fixture();
  try {
    await finishMixedRound(f);
    const open = f.handler(reviewButton(f, 'fasan')).onClick;
    await f.act(() => { open(); open(); });
    const first = f.document.querySelector('audio'), play = f.playProps(first).onPlay;
    await f.act(() => play({ currentTarget: first }));
    const close = f.handler(reviewButton(f, 'fasan')).onClick;
    const change = f.handler(reviewButton(f, 'rebhuhn')).onClick;
    await f.act(() => {
      change();
      const before = f.writes.length, paused = f.pauses.length;
      close(); change(); play({ currentTarget: first });
      assert.equal(f.writes.length, before);
      assert.ok(f.pauses.slice(paused).includes(first));
    });
    assert.deepEqual(f.visibleIds(), ['rebhuhn']);
    const second = f.document.querySelector('audio');
    await f.act(() => f.playProps(second).onPlay({ currentTarget: second }));
    await toggleReview(f, 'fasan');
    assert.ok(f.pauses.includes(second));
    const current = f.document.querySelector('audio');
    assert.notEqual(current, first);
    await f.act(() => f.playProps(current).onPlay({ currentTarget: current }));
    const before = f.writes.length, paused = f.pauses.length;
    await f.act(() => { close(); change(); open(); play({ currentTarget: first }); });
    assert.equal(f.writes.length, before);
    assert.ok(f.pauses.slice(paused).includes(first));
    assert.ok(!f.pauses.slice(paused).includes(current));
    assert.deepEqual(f.visibleIds(), ['fasan']);
    await toggleReview(f, 'fasan');
    assert.ok(f.pauses.includes(current));
  } finally { await f.dispose(); }
});

test('Leaving an open review preserves filters and restarting repeats only the uncertain voices with fresh hearing gates', async () => {
  for (const action of ['Unsichere Stimmen wiederholen', 'Neue Runde mit meiner Auswahl', 'Zur Stimmenbibliothek']) {
    const f = await fixture();
    try {
      await finishMixedRound(f); await toggleReview(f, 'rebhuhn');
      const audio = f.document.querySelector('audio'), play = f.playProps(audio).onPlay;
      const stale = f.handler(reviewButton(f, 'fasan')).onClick;
      await f.act(() => play({ currentTarget: audio }));
      await f.click(action);
      assert.ok(f.pauses.includes(audio)); assert.equal(reviewPanels(f).length, 0);
      const count = f.writes.length;
      await f.act(() => { stale(); play({ currentTarget: audio }); });
      assert.equal(f.writes.length, count);
      if (action === 'Zur Stimmenbibliothek') {
        assert.equal(f.element('sound-search').value, 'Fasan');
        assert.equal(f.element('sound-group').value, 'gamebirds');
        assert.equal(f.element('sound-round-size').value, 'all');
        assert.deepEqual(f.visibleIds(), reviewPool);
      } else {
        const expected = action === 'Unsichere Stimmen wiederholen' ? ['fasan', 'rebhuhn'] : reviewPool;
        const seen = [];
        for (let i = 0; i < expected.length; i++) {
          const id = f.questionId; seen.push(id);
          assert.equal(f.button(byId[id].name).disabled, true);
          await f.play(); await f.click(byId[id].name);
          await f.click(i + 1 === expected.length ? 'Ergebnis ansehen' : 'Nächste Aufnahme');
        }
        assert.deepEqual(seen.sort(), [...expected].sort());
        assert.ok(f.text.includes(`${expected.length} von ${expected.length} Stimmen erkannt`));
        assert.equal(f.document.querySelector('[data-sound-review]'), null);
      }
    } finally { await f.dispose(); }
  }
});

test('Unmount and unrendered address changes block captured result controls and stop late review audio', async () => {
  for (const departure of ['unmount', 'address', 'query', 'hash', 'ready']) {
    const f = await fixture();
    try {
      await finishMixedRound(f); await toggleReview(f, 'fasan');
      const audio = f.document.querySelector('audio'), play = f.playProps(audio).onPlay;
      await f.act(() => play({ currentTarget: audio }));
      const close = f.handler(reviewButton(f, 'fasan')).onClick, change = f.handler(reviewButton(f, 'rebhuhn')).onClick;
      const repeat = f.handler(f.button('Unsichere Stimmen wiederholen')).onClick;
      if (departure === 'unmount') { await f.unmount(); assert.ok(f.pauses.includes(audio)); }
      else f.depart(departure);
      const count = f.writes.length, paused = f.pauses.length;
      await f.act(() => { change(); close(); repeat(); play({ currentTarget: audio }); });
      assert.equal(f.writes.length, count, departure);
      assert.ok(f.pauses.slice(paused).includes(audio), departure);
    } finally { await f.dispose(); }
  }
});

// Exercise the real player, credits and parent together. Only the media device,
// route and layout are doubles. No recording is requested, decoded or uploaded.
const fire = (f, node, type) => f.act(() => node.dispatchEvent(new f.document.defaultView.Event(type)));
const audioFor = (f, sound) => {
  const audio = f.document.querySelectorAll('audio');
  assert.equal(audio.length, 1);
  assert.equal(audio[0].preload, 'none');
  assert.equal(audio[0].autoplay, false);
  assert.equal(audio[0].querySelector('source').getAttribute('src'), sound.src);
  return audio[0];
};
async function finishWrong(f, pool) {
  await f.change('sound-round-size', 'all');
  await f.click('Hörquiz starten');
  const wrong = new Map();
  for (let i = 0; i < pool.length; i++) {
    const url = f.document.querySelector('audio source').getAttribute('src');
    const sound = pool.find(item => item.src === url);
    assert.ok(sound && !wrong.has(sound.id));
    const buttons = [...f.document.querySelectorAll('[aria-label="Antwortmöglichkeiten"] button')];
    assert.equal(buttons.length, 4);
    assert.equal(new Set(buttons.map(btn => btn.textContent)).size, 4);
    assert.ok(buttons.every(btn => btn.disabled));
    assert.ok(!f.document.querySelector('[data-sound-review]'));
    await fire(f, audioFor(f, sound), 'play');
    const other = byId[sound.options.find(id => id !== sound.id)];
    wrong.set(sound.id, other);
    await f.click(other.name);
    await f.click(i + 1 === pool.length ? 'Ergebnis ansehen' : 'Nächste Aufnahme');
  }
  assert.equal(f.document.querySelectorAll('[data-sound-review]').length, pool.length);
  assert.equal(f.document.querySelectorAll('audio').length, 0);
  assert.equal(f.document.activeElement.id, 'sound-result');
  return wrong;
}
const listenButton = (f, id) => f.document.querySelector('[data-review-listen="' + id + '"]');

// JSDOM has no layout. Leave its zero rectangles intact unless a test supplies
// a position, and keep the real focus events so navigation can interrupt them.
function watchQuiz(f, position) {
  const win = f.document.defaultView, proto = win.HTMLElement.prototype;
  const scrolls = [];
  win.innerHeight = 640;
  if (position) proto.getBoundingClientRect = function () {
    const top = position(this);
    return { top, bottom: top + 44, height: 44, left: 0, right: 320, width: 320 };
  };
  proto.scrollIntoView = function (options) { scrolls.push([this.id, options?.block]); };
  return scrolls;
}

test('Visible and unmeasured questions and feedback take focus without scrolling', async () => {
  for (const position of [null, () => 120]) {
    const f = await fixture();
    try {
      const scrolls = watchQuiz(f, position);
      await f.click('Hörquiz starten');
      assert.equal(f.document.activeElement.id, 'sound-question');
      await f.play(); await f.click(byId[f.questionId].name);
      assert.equal(f.document.activeElement.id, 'sound-feedback');
      await f.click('Nächste Aufnahme');
      assert.equal(f.document.activeElement.id, 'sound-question');
      await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
      assert.equal(f.document.activeElement.id, 'sound-feedback');
      assert.deepEqual(scrolls, []);
    } finally { await f.dispose(); }
  }
});

test('Offscreen quiz headings scroll once per transition without stealing focus on play or redraw', async () => {
  const f = await fixture();
  try {
    const scrolls = watchQuiz(f, node => node.id === 'sound-question' ? -60 : 700);
    await f.click('Hörquiz starten');
    assert.deepEqual(scrolls, [['sound-question', 'start']]);
    f.audio.tabIndex = 0;
    f.audio.focus();
    assert.ok(f.document.activeElement === f.audio);
    await f.play(); await f.render();
    assert.ok(f.document.activeElement === f.audio);
    assert.equal(scrolls.length, 1);
    await f.click(byId[f.questionId].name);
    assert.equal(f.document.activeElement.id, 'sound-feedback');
    assert.deepEqual(scrolls[1], ['sound-feedback', 'start']);
    const next = f.button('Nächste Aufnahme');
    next.focus();
    await f.play(); await f.render();
    assert.ok(f.document.activeElement === next);
    assert.equal(scrolls.length, 2);
    await f.click('Nächste Aufnahme');
    assert.equal(f.document.activeElement.id, 'sound-question');
    assert.deepEqual(scrolls.slice(2), [['sound-question', 'start']]);
  } finally { await f.dispose(); }
});

test('A visible heading still needs scrolling if the bottom navigation covers the player or next action', async () => {
  const f = await fixture();
  try {
    const bar = f.document.body.appendChild(f.document.createElement('nav'));
    bar.setAttribute('aria-label', 'Seitennavigation');
    bar.style.position = 'fixed';
    bar.getBoundingClientRect = () => ({ top: 560, bottom: 640, height: 80, left: 0, right: 320, width: 320 });
    const scrolls = watchQuiz(f, node => node.matches('audio, [data-sound-next]') ? 560 : 440);
    await f.click('Hörquiz starten');
    assert.deepEqual(scrolls, [['sound-question', 'start']]);
    await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
    assert.deepEqual(scrolls.slice(1), [['sound-feedback', 'start']]);
  } finally { await f.dispose(); }
});

test('A departure, menu, inert ancestor or focus change during quiz focus cancels the pending scroll', async () => {
  for (const id of ['sound-question', 'sound-feedback']) for (const reason of ['hash', 'menu', 'inert', 'focus-moved']) {
    const f = await fixture();
    try {
      if (id === 'sound-feedback') await f.click('Hörquiz starten');
      const doc = f.document, scrolls = watchQuiz(f, () => 700);
      let interrupted = false;
      doc.addEventListener('focusin', event => {
        if (event.target.id !== id) return;
        interrupted = true;
        if (reason === 'hash') f.depart('hash');
        if (reason === 'menu') doc.body.appendChild(doc.createElement('nav')).dataset.singleMenuView = '';
        if (reason === 'inert') event.target.parentElement.setAttribute('inert', '');
        if (reason === 'focus-moved') f.button('Stimmen entdecken').focus();
      });
      await f.click(id === 'sound-question' ? 'Hörquiz starten' : 'Ich weiß es noch nicht / Aufnahme überspringen');
      assert.ok(interrupted, id + ' ' + reason);
      await f.render();
      assert.deepEqual(scrolls, [], id + ' ' + reason);
    } finally { await f.dispose(); }
  }
});

function checkSoundSources(container, sound, scope = container) {
  const details = container.lastElementChild;
  assert.ok(details.matches('details') && !details.open && details.querySelector('summary'), sound.id);
  for (const text of [sound.author, sound.license, sound.recording, sound.modifications]) {
    assert.ok(details.textContent.includes(text), sound.id + ' ' + text);
  }
  for (const href of [sound.sourceUrl, sound.licenseUrl, sound.factsUrl]) {
    const links = [...scope.querySelectorAll('a')].filter(link => link.getAttribute('href') === href);
    assert.equal(links.length, 1, href);
    assert.ok(details.contains(links[0]), href);
  }
}

test('Real library cards keep the full recording and factual sources together after the learning material', async () => {
  const f = await fixture({ realPlayers: true });
  try {
    const cards = [...f.document.querySelectorAll('article')];
    assert.equal(cards.length, 12);
    for (const card of cards) {
      const src = card.querySelector('audio source').getAttribute('src');
      const sound = sounds.find(item => item.src === src);
      assert.ok(sound && card.textContent.includes(sound.cue) && card.textContent.includes(sound.confusion));
      checkSoundSources(card, sound);
    }
  } finally { await f.dispose(); }
});

test('Quiz credits defer species-revealing Commons links until the answer but keep generic Creative Commons links', async () => {
  const f = await fixture({ realPlayers: true });
  try {
    for (const sound of [byId.amsel, byId.ringeltaube, byId.elster, byId.nebelkraehe, byId.fasan]) {
      // "Pica pica" alone also matches the substring in "Rupicapra".
      await f.change('sound-search', sound.name + ' ' + sound.scientificName);
      await f.click('Hörquiz starten');
      const quiz = f.element('sound-question').closest('section');
      const checkCredit = () => {
        assert.ok(quiz.textContent.includes(sound.author) && quiz.textContent.includes(sound.license), sound.id);
        assert.ok(!quiz.textContent.includes(sound.recording) && !quiz.textContent.includes(sound.modifications), sound.id);
        const links = [...quiz.querySelectorAll('a[href^="http"]')].map(link => link.getAttribute('href'));
        assert.deepEqual(links, sound === byId.fasan ? [sound.licenseUrl] : [], sound.id);
      };
      checkCredit();
      await fire(f, audioFor(f, sound), 'play');
      checkCredit();
      await f.click(sound.name);
      checkSoundSources(f.element('sound-feedback').parentElement, sound, quiz);
      await f.click('Stimmen entdecken');
    }
  } finally { await f.dispose(); }
});

test('Real quiz players gate four answers and reveal the correct cue, next action, explanation, lesson and sources in order', async () => {
  const f = await fixture({ realPlayers: true });
  try {
    await f.click('Hörquiz starten');
    for (const outcome of ['wrong', 'correct', 'skipped']) {
      const quiz = f.element('sound-question').closest('section');
      const src = quiz.querySelector('audio source').getAttribute('src');
      const sound = sounds.find(item => item.src === src);
      const options = () => [...quiz.querySelectorAll('[aria-label="Antwortmöglichkeiten"] button')];
      const checkHidden = () => {
        assert.ok(!quiz.querySelector('#sound-feedback, h3'), 'No solution heading before a choice');
        assert.ok(![...quiz.querySelectorAll('a')].some(link => [sound.sourceUrl, sound.factsUrl].includes(link.getAttribute('href'))));
        assert.ok(!quiz.textContent.includes(sound.cue) && !quiz.textContent.includes(sound.explanation));
        assert.equal(options().length, 4);
      };
      checkHidden();
      assert.ok(options().every(button => button.disabled));
      let selected = null;
      if (outcome !== 'skipped') {
        await fire(f, audioFor(f, sound), 'play');
        checkHidden();
        assert.ok(options().every(button => !button.disabled));
        selected = outcome === 'correct' ? sound.id : sound.options.find(id => id !== sound.id);
        await f.click(byId[selected].name);
      } else await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
      const heading = f.element('sound-feedback'), box = heading.parentElement;
      assert.ok(heading.matches('h3') && heading.textContent.includes(sound.name));
      assert.ok(f.document.activeElement === heading);
      const next = f.button('Nächste Aufnahme');
      const lesson = [...box.querySelectorAll('a')].find(link => link.getAttribute('href') === sound.lessonUrl);
      assert.ok(box.contains(next) && lesson && !lesson.closest('details'));
      const text = box.textContent, cue = text.indexOf(sound.cue), action = text.indexOf(next.textContent);
      const explanation = text.indexOf(soundFeedback(sound, selected));
      assert.ok(cue >= 0 && cue < action && action < explanation && explanation < text.indexOf(lesson.textContent), outcome);
      assert.ok(text.includes(sound.confusion));
      checkSoundSources(box, sound, quiz);
      await f.click('Nächste Aufnahme');
    }
  } finally { await f.dispose(); }
});

test('A focus-time departure or a menu covering the result must not cause a late page jump', async () => {
  for (const reason of ['visible','hash','inert','menu','focus-moved']) {
    const f = await fixture();
    try {
      const doc = f.document, win = doc.defaultView, scrolled = [];
      win.HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this.id || this.dataset.soundReview); };
      doc.addEventListener('focusin', e => {
        if (e.target.id !== 'sound-result') return;
        if (reason === 'hash') f.depart('hash');
        if (reason === 'inert') e.target.parentNode.setAttribute('inert','');
        if (reason === 'menu') doc.body.appendChild(doc.createElement('nav')).dataset.singleMenuView = '';
        if (reason === 'focus-moved') f.button('Stimmen entdecken').focus();
      });
      await f.change('sound-search', byId.fasan.scientificName);
      await f.click('Hörquiz starten');
      await f.click('Ich weiß es noch nicht / Aufnahme überspringen');
      await f.click('Ergebnis ansehen');
      assert.deepEqual(scrolled,reason === 'visible' ? ['sound-result'] : [],reason);
      if (reason === 'focus-moved') continue;
      await toggleReview(f,'fasan');
      assert.deepEqual(scrolled,reason === 'visible' ? ['sound-result','fasan'] : [],reason);
      assert.equal(reviewPanels(f).length,reason === 'visible' ? 1 : 0);
    } finally { await f.dispose(); }
  }
});

test('All four-choice recordings offer a direct comparison, the original lesson and both full credits without changing the result', async () => {
  const f = await fixture({ realPlayers: true });
  try {
    const wrong = await finishWrong(f, sounds);
    const result = f.element('sound-result').closest('section');
    const score = result.querySelector('p').textContent;
    assert.equal(score, '0 von ' + sounds.length + ' Stimmen erkannt');
    for (const sound of sounds) {
      const other = wrong.get(sound.id);
      await toggleReview(f, sound.id);
      const panels = reviewPanels(f);
      assert.equal(panels.length, 1);
      const panel = panels[0];
      assert.equal(panel.id, reviewButton(f, sound.id).getAttribute('aria-controls'));
      assert.equal(panel.querySelectorAll('[data-review-listen]').length, 2);
      assert.equal(panel.querySelector('a[href^="/"]').getAttribute('href'), sound.lessonUrl);
      assert.ok(panel.textContent.includes(sound.explanation) && panel.textContent.includes(sound.confusion));
      const credits = panel.lastElementChild;
      assert.ok(credits.matches('details') && !credits.open);
      for (const voice of [sound, other]) {
        assert.ok(credits.textContent.includes(voice.author));
        for (const href of [voice.sourceUrl, voice.licenseUrl, voice.factsUrl]) {
          assert.ok([...credits.querySelectorAll('a')].some(a => a.getAttribute('href') === href));
        }
        const btn = listenButton(f, voice.id);
        if (voice === other) await f.act(() => btn.click());
        assert.equal(btn.getAttribute('aria-pressed'), 'true');
        assert.equal(panel.querySelectorAll('[aria-pressed="true"]').length, 1);
        const player = audioFor(f, voice);
        assert.ok(player.getAttribute('aria-label').includes(voice.name));
        assert.ok(panel.querySelector('[aria-live="polite"]').textContent.includes(voice.cue));
        assert.equal(result.querySelector('p').textContent, score);
      }
    }
    assert.equal(f.router.asPath, base);
  } finally { await f.dispose(); }
});

test('Comparison pauses before switching, rejects callbacks from A → B → A, and isolates media retry from the next round', async () => {
  const f = await fixture({ realPlayers: true });
  try {
    await f.change('sound-search', byId.fasan.scientificName);
    const wrong = await finishWrong(f, [byId.fasan]), other = wrong.get('fasan');
    await toggleReview(f, 'fasan');
    const first = audioFor(f, byId.fasan), compare = f.handler(listenButton(f, other.id)).onClick;
    await fire(f, first, 'play');
    const before = f.pauses.length;
    await f.act(() => { compare(); compare(); });
    assert.ok(f.pauses.slice(before).includes(first));
    const second = audioFor(f, other);
    await fire(f, second, 'error');
    assert.ok(f.document.querySelector('[role="alert"]'));
    const retry = f.handler(f.button('Noch einmal laden')).onClick;
    await f.act(() => listenButton(f, 'fasan').click());
    const current = audioFor(f, byId.fasan);
    assert.ok(current !== first && !f.document.querySelector('[role="alert"]'));
    await fire(f, current, 'play');
    const writes = f.writes.length, paused = f.pauses.length;
    await f.act(() => { compare(); retry(); });
    await fire(f, second, 'error');
    assert.equal(f.writes.length, writes);
    assert.ok(!f.pauses.slice(paused).includes(current));
    assert.ok(audioFor(f, byId.fasan) === current);
    await fire(f, current, 'error');
    await f.click('Noch einmal laden');
    const replaced = audioFor(f, byId.fasan);
    assert.ok(replaced !== current && !f.document.querySelector('[role="alert"]'));
    await fire(f, replaced, 'play');
    const stale = f.handler(listenButton(f, other.id)).onClick;
    await f.click('Unsichere Stimmen wiederholen');
    await f.act(stale);
    assert.ok(f.pauses.includes(replaced));
    assert.equal(reviewPanels(f).length, 0);
    assert.ok(f.button(byId.fasan.name).disabled);
    assert.ok(audioFor(f, byId.fasan) !== replaced);
  } finally { await f.dispose(); }
});

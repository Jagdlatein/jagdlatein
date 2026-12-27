// Real React transitions with in-memory DOM, navigation, storage and quiz responses.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { createRoot } = local('react-dom/client');
const catalog = createLoader();
const practiceTopics = catalog('lib/practice-topics-server.js').getPracticeTopics();
const { getFlashcardExport } = catalog('lib/learning-flashcards.js');
const { cards, categories } = getFlashcardExport(null, { withChoices: true });
const card = cards.find(c => c.moduleId === 'wissen-rehwild-jahreslauf' && c.choices?.length === 4);
const topic = 'Wildkunde › Schalenwild';
const setup = '/quiz-app?topic=' + encodeURIComponent(topic);
const reading = '/lernen/wildkunde?bereich=schalenwild#learning-modules';
const pending = '/lernen/lernkarten?kategorie=wildkunde&bereich=schalenwild';
const deck = pending + '&modus=alle';

function fixture(t, path) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://isolated.invalid' + path });
  const host = dom.window.document.querySelector('#root');
  const saved = new Map(), requests = [], destinations = [];
  const fetch = (url, options) => new Promise(resolve => {
    requests.push({ url, body: options.body && JSON.parse(options.body), resolve });
  });
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true, fetch,
  })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  dom.window.scrollTo = () => {};
  const root = createRoot(host);
  t.after(async () => {
    try { await React.act(async () => root.unmount()); }
    finally {
      dom.window.close();
      for (const [key, desc] of saved) {
        if (desc) Object.defineProperty(globalThis, key, desc);
        else delete globalThis[key];
      }
    }
  });
  const params = new URLSearchParams(dom.window.location.search);
  const router = {
    isReady: true, asPath: path, query: Object.fromEntries(params),
    async push(url) { destinations.push(url); return true; },
    async replace(url) { throw Error('Unexpected replacement ' + url); },
  };
  const load = createLoader({
    'next/navigation': { useRouter: () => router, useSearchParams: () => params },
    'next/router': { useRouter: () => router },
    'next/link': ({ href, prefetch, onClick, ...props }) => React.createElement('a', {
      ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query),
      onClick(event) {
        onClick?.(event);
        if (!event.defaultPrevented) { event.preventDefault(); router.push(href); }
      },
    }),
    '../../../lib/use-exam-profile': () => ({ ready: true, profile: { country: 'CH', region: 'SG' } }),
    './LearningToolLayout': ({ children }) => children,
    './PageMenu': { __esModule: true, default: () => null, closePageMenu() {} },
  });
  const links = prefix => [...host.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => h.startsWith(prefix));
  const click = async element => {
    assert.ok(element && !element.disabled);
    await React.act(async () => element.click());
  };
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent === label);
  const render = (file, props = {}) => React.act(async () => {
    root.render(React.createElement(load(file).default, { practiceTopics, ...props }));
  });
  async function reply(url, data) {
    const request = requests.shift();
    assert.equal(request?.url, '/api/quiz/' + url);
    await React.act(async () => request.resolve({ ok: true, json: async () => ({ success: true, ...data }) }));
  }
  async function start(expectedTopic, country = 'DE') {
    await render('app/quiz-app/run/QuizClient.jsx');
    await reply('register', { identity: { username: 'isolated', country: 'AT' } });
    const body = requests[0].body;
    assert.equal(body.topic, expectedTopic);
    assert.equal(body.country, country);
    return { roundId: body.requestId, topic: expectedTopic, country, index: 0, total: 1,
      points: 0, correctAnswers: 0, timedOutAnswers: 0, serverNow: '2026-12-27T07:00:00Z' };
  }
  return { host, links, click, button, render, start, reply, requests, destinations, router };
}

const complete = round => ({ ...round, phase: 'complete', finishedAt: '2026-12-27T07:00:04Z' });
test('Only the completed round links to this exact reading group and its full card deck', async t => {
  const f = fixture(t, '/quiz-app/run?topic=' + encodeURIComponent(topic));
  const base = await f.start(topic);
  const question = { id: 'synthetic-question', q: 'Isolierte Frage?',
    answers: ['a', 'b', 'c', 'd'].map(id => ({ id, text: 'Antwort ' + id })) };
  const noShortcuts = () => assert.deepEqual(f.links('/lernen/'), []);
  await f.reply('round', { round: { ...base, phase: 'asking', finishedAt: null,
    question, deadlineAt: '2026-12-27T07:00:30Z' } });
  assert.equal(f.host.querySelectorAll('[aria-label="Eine Antwort wählen"] button').length, 4);
  noShortcuts();
  await f.click(f.button('Antwort b'));
  noShortcuts();
  await f.reply('round/answer', { round: { ...base, question, phase: 'feedback', finishedAt: null,
    feedback: { questionId: question.id, correct: false, timedOut: false, selectedAnswerId: 'b',
      correctAnswerIds: ['a'], answeredAt: '2026-12-27T07:00:03Z', explain: 'Isolierte Erklärung.',
      source: null, earnedPoints: 0 } } });
  assert.match(f.host.textContent, /Isolierte Erklärung/);
  noShortcuts();
  await f.click(f.button('Ergebnis anzeigen'));
  noShortcuts();
  await f.reply('round/next', { round: complete(base) });
  assert.ok(f.host.querySelector('#ranked-result-title'));
  assert.deepEqual(f.links('/lernen/').sort(), [deck, reading].sort());
  assert.ok(f.links('/quiz-app').includes(setup));
  assert.equal(f.requests.length, 0);
  assert.deepEqual(f.destinations, []);
  await f.click(f.button('Neue Runde starten'));
  noShortcuts();
});

for (const [key, country] of [['Recht', 'CH'], ['Jagdrecht › Rechtsquellen & Fallprüfung', 'CH'], ['Rehwild', 'DE']]) {
  test('No generic practice links for a narrower or regional round — ' + key, async t => {
    const f = fixture(t, '/quiz-app/run?topic=' + encodeURIComponent(key));
    const round = await f.start(key, country);
    await f.reply('round', { round: complete(round) });
    assert.ok(f.host.querySelector('#ranked-result-title'));
    assert.deepEqual(f.links('/lernen/'), []);
    assert.ok(f.links('/quiz-app').includes('/quiz-app?' + (country === 'CH' ? 'country=CH&' : '') + 'topic=' + encodeURIComponent(key)));
  });
}

test('A quiz group without cards still offers its own reading, never an empty or broader deck', async t => {
  const key = 'Natur & Revier › Wetter & Orientierung';
  const f = fixture(t, '/quiz-app/run?topic=' + encodeURIComponent(key));
  const round = await f.start(key);
  await f.reply('round', { round: complete(round) });
  assert.deepEqual(f.links('/lernen/'), ['/lernen/natur-revier?bereich=wetter-orientierung#learning-modules']);
});

async function study(t, url, selection = null) {
  const f = fixture(t, url);
  assert.ok(card);
  await f.render('components/LearningFlashcards.js', { cards: [card], categories, selection });
  assert.equal(f.host.querySelector('#lernkarten-frage').textContent, card.question);
  assert.deepEqual(f.links('/quiz-app'), []);
  await f.click(f.button(card.answer));
  assert.equal(f.host.querySelector('#lernkarten-antwort').hidden, false);
  return f;
}

test('An answered card returns to exact quiz setup without starting a round or forwarding a card ID', async t => {
  const f = await study(t, deck + '&karte=' + card.id);
  assert.deepEqual(f.links('/quiz-app'), [setup]);
  await f.click(f.host.querySelector('a[href^="/quiz-app"]'));
  assert.deepEqual(f.destinations, [setup]);
  assert.equal(f.requests.length, 0);
});

test('A new deck saves the active card in its own history entry before leaving for the quiz', async t => {
  const f = await study(t, deck);
  const history = [];
  f.router.replace = async (href, as, options) => {
    history.push({ href, as, options, pushes: f.destinations.length });
    window.history.replaceState({}, '', href);
    f.router.asPath = href;
    f.router.query = Object.fromEntries(new URLSearchParams(window.location.search));
    return true;
  };
  await f.click(f.host.querySelector('a[href^="/quiz-app"]'));
  assert.deepEqual(history, [{ href: deck + '&karte=' + card.id, as: undefined,
    options: { shallow: true, scroll: false }, pushes: 0 }]);
  assert.deepEqual(f.destinations, [setup]);
  assert.equal(f.requests.length, 0);
});

test('After the last due card is marked known the topic quiz remains accessible', async t => {
  const f = await study(t, pending);
  await f.click(f.button('Gewusst'));
  assert.match(f.host.querySelector('#lernkarten-leer').textContent, /wiederholt/);
  assert.equal(f.host.querySelector('#lernkarten-frage'), null);
  assert.deepEqual(f.links('/quiz-app'), [setup]);
});

test('An answered search hit does not silently expand the search to a topic quiz', async t => {
  const f = await study(t, deck + '&q=Rehwild');
  assert.deepEqual(f.links('/quiz-app'), []);
  assert.deepEqual(f.destinations, []);
});

test('Cards reached from one lesson never link to an unrelated mixed quiz', async t => {
  const scope = { courseId: card.moduleId, lessonId: card.lessonId };
  const { selection } = getFlashcardExport(scope);
  const f = await study(t, '/lernen/lernkarten?kurs=' + scope.courseId + '&lektion=' + scope.lessonId, selection);
  assert.deepEqual(f.links('/quiz-app'), []);
  assert.deepEqual(f.destinations, []);
});

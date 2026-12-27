// Real QuizClient and review interaction. Only synthetic answers, in-memory
// requests and the isolated DOM are used, including for country transitions.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { createRoot } = local('react-dom/client');
const now = '2026-12-27T09:10:00Z';
const lesson = '/kurse/wissen-rehwild-jahreslauf#lesson-fruehjahr';
const source = 'https://quelle.invalid/nachweis';

function item(id, timedOut = false, law = false) {
  const answers = ['a', 'b', 'c', 'd'].map(key => ({ id: key, text: 'Option ' + id + '-' + key }));
  return {
    question: { id, q: 'Testfrage ' + id + '?', answers,
      category: law ? 'Jagdrecht' : 'Wildkunde', subcategory: law ? 'Zuständigkeiten' : 'Rehwild' },
    feedback: { questionId: id, correct: false, timedOut, correctAnswerIds: [timedOut ? 'c' : 'b'],
      explain: 'Begründung für ' + id, source: timedOut ? null : source,
      sourceTitle: timedOut ? null : 'Isolierter Nachweis', sourceCheckedAt: timedOut ? null : '2026-12-26',
      sourceScope: timedOut ? null : 'Beispielgrenze', learningHref: timedOut ? lesson : null },
  };
}

async function fixture(t, query = 'topic=Wildkunde') {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://isoliert.invalid/quiz-app/run?' + query });
  const host = dom.window.document.getElementById('root');
  const requests = [], writes = [], buttons = [], frames = [], params = new URLSearchParams(query);
  const fetch = (url, options = {}) => new Promise(resolve => {
    requests.push({ url, body: options.body && JSON.parse(options.body), resolve });
  });
  const saved = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document,
    navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true, fetch })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  window.fetch = fetch;
  window.scrollTo = () => {};
  for (const method of ['setItem', 'removeItem', 'clear']) {
    const storage = window.Storage.prototype, original = storage[method];
    storage[method] = function (...args) { writes.push([method, ...args]); return original.apply(this, args); };
  }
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
  const jsx = local('react/jsx-runtime');
  const monitor = name => (type, props, key) => {
    if (type === 'button') buttons.push(props);
    return jsx[name](type, props, key);
  };
  const router = { push: path => writes.push(['push', path]) };
  const load = createLoader({
    'react/jsx-runtime': { ...jsx, jsx: monitor('jsx'), jsxs: monitor('jsxs') },
    'next/navigation': { useRouter: () => router, useSearchParams: () => params },
    'next/link': ({ href, prefetch, ...props }) => React.createElement('a', { href, ...props }),
    '../../../lib/use-exam-profile': () => {
      React.useLayoutEffect(() => { frames.push(host.textContent); });
      return { ready: true, profile: { country: 'CH', region: 'SG' } };
    },
    '../../../lib/daily-review': { recordReviewAnswer: (...args) => writes.push(['record', ...args]) },
  });
  const Client = load('app/quiz-app/run/QuizClient.jsx').default;
  const render = () => React.act(async () => root.render(React.createElement(Client)));
  const review = () => host.querySelector('[data-quiz-review]');
  const button = label => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === label);
  async function click(label) {
    const b = button(label);
    assert.ok(b && !b.disabled, 'Expected active button ' + label);
    await React.act(async () => b.click());
  }
  let consumed = 0;
  async function reply(endpoint, data) {
    const request = requests[consumed++];
    assert.equal(request?.url, '/api/quiz/' + endpoint);
    await React.act(async () => request.resolve({ ok: true, json: async () => ({ success: true, ...data }) }));
  }
  async function identity() {
    await reply('register', { identity: { username: 'synthetic', country: 'AT' } });
    const body = requests[consumed].body;
    return { roundId: body.requestId, topic: body.topic, country: body.country, serverNow: now };
  }
  async function complete(review, overrides = {}) {
    const base = await identity();
    const total = (review?.length || 0) + 1;
    const round = { ...base, phase: 'complete', question: null, feedback: null, finishedAt: now,
      review, total, index: total - 1, correctAnswers: 1, timedOutAnswers: review?.filter(r => r.feedback.timedOut).length || 0,
      points: 290, ...overrides };
    await reply('round', { round });
    assert.ok(host.querySelector('#ranked-result-title'));
    return round;
  }
  function capture(label) {
    const text = v => Array.isArray(v) ? v.map(text).join('') : v?.props ? text(v.props.children) : String(v ?? '');
    const handler = buttons.findLast(props => text(props.children).trim() === label)?.onClick;
    assert.equal(typeof handler, 'function', 'Missing JSX action ' + label);
    return handler;
  }
  function checkLocal() {
    const before = [requests.length, writes.length];
    const timers = [globalThis, window].flatMap(target => ['setTimeout', 'setInterval'].map(name => t.mock.method(target, name)));
    return () => {
      assert.deepEqual([requests.length, writes.length], before, 'No ranked actions, progress, navigation or storage writes');
      assert.equal(host.querySelector('[role="timer"]'), null);
      const delays = timers.flatMap(timer => timer.mock.calls.map(c => c.arguments[1])).filter(ms => ms >= 250);
      assert.deepEqual(delays, [], 'No answer clock or transport deadline during practice');
    };
  }
  await render();
  return { host, review, button, click, reply, identity, complete, capture, checkLocal, params, render, frames, requests };
}

function unanswered(f, entry) {
  const panel = f.review();
  assert.ok(panel?.textContent.includes(entry.question.q));
  assert.ok(panel.textContent.includes(entry.question.subcategory));
  assert.equal(panel.querySelectorAll('[aria-label="Eine Antwort wählen"] button').length, 4);
  assert.equal(panel.querySelector('#ranked-question-title'), document.activeElement);
  for (const option of entry.question.answers) {
    const button = f.button(option.text);
    assert.ok(button && panel.contains(button) && !button.disabled);
    assert.doesNotMatch(button.className, /correct|wrong|selected/i);
  }
  assert.doesNotMatch(f.host.textContent, /Begründung für|Beispielgrenze|Richtige Antwort|Isolierter Nachweis/);
  assert.equal(panel.querySelector('details, a[href^="/kurse/"], [role="timer"]'), null);
  assert.equal(f.button('Weiter'), undefined);
  assert.equal(f.button('Auswertung'), undefined);
}

test('Wrong and timed-out questions are practised locally, with sources last and another pass for just the remaining miss', async t => {
  const f = await fixture(t);
  const first = item('miss'), second = item('late', true);
  await f.complete([first, second]);
  assert.doesNotMatch(f.host.textContent, /Testfrage|Begründung für/);
  const unchanged = f.checkLocal();
  const revealed = [];
  window.HTMLElement.prototype.scrollIntoView = function (options) {
    if (this.closest('[role="status"]')) revealed.push([this.textContent, options.block]);
  };
  await f.click('Fehler üben (2)');
  unanswered(f, first);
  assert.deepEqual(revealed, []);
  assert.match(f.review().textContent, /Frage 1 von 2/);
  assert.notDeepEqual([...f.review().querySelectorAll('[aria-label="Eine Antwort wählen"] button')].map(b => b.textContent),
    first.question.answers.map(o => o.text), 'The ranked answer layout is not reused');
  assert.ok(!f.host.textContent.includes(second.question.q));
  await f.click('Option miss-a');
  assert.deepEqual(revealed, [['Leider falsch.', 'nearest']]);
  const panel = f.review();
  assert.match(panel.textContent, /Begründung für miss/);
  assert.match(panel.textContent, /Beispielgrenze/);
  assert.match(panel.textContent, /Richtige Antwort/);
  const details = panel.querySelector('details');
  assert.ok(details && !details.open);
  assert.ok(f.button('Weiter').compareDocumentPosition(details) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const link = details.querySelector('a');
  assert.equal(link.getAttribute('href'), source);
  assert.match(link.textContent, /Isolierter Nachweis/);
  assert.match(details.textContent, /26\.12\.2026/);
  await f.click('Weiter');
  unanswered(f, second);
  assert.match(f.review().textContent, /Frage 2 von 2/);
  assert.ok(!f.host.textContent.includes(first.question.q));
  await f.click('Option late-c');
  assert.deepEqual(revealed, [['Leider falsch.', 'nearest'], ['Richtig!', 'nearest']]);
  assert.match(f.review().textContent, /Richtig!/);
  assert.doesNotMatch(f.review().textContent, /Zeit abgelaufen/);
  assert.ok(f.review().textContent.includes(second.feedback.explain));
  assert.ok(f.review().querySelector('a[href="' + lesson + '"]'));
  await f.click('Auswertung');
  assert.match(f.review().textContent, /1 von 2 richtig/);
  await f.click('Nochmals üben (1)');
  unanswered(f, first);
  assert.match(f.review().textContent, /Frage 1 von 1/);
  await f.click('Option miss-b');
  await f.click('Auswertung');
  assert.match(f.review().textContent, /Alles richtig!/);
  assert.doesNotMatch(f.host.textContent, /Nochmals üben \(1\)|Begründung für/);
  await f.click('Zurück zum Ergebnis');
  assert.equal(f.review(), null);
  assert.match(f.host.textContent, /290\s*Punkte/);
  assert.match(f.host.textContent, /1 von 3 Fragen richtig/);
  assert.match(f.host.textContent, /Zeit abgelaufen bei 1 Frage/);
  unchanged();
});

test('Ranked feedback stays separate until the result, and a fresh ranked round never inherits the practice session', async t => {
  const { publicRound } = createLoader()('lib/ranked-quiz-server.js');
  const f = await fixture(t);
  const entry = item('ranked'), { correctAnswerIds, explain, source, sourceTitle, sourceScope, sourceCheckedAt } = entry.feedback;
  const base = { ...await f.identity(), index: 0, correctAnswers: 0, timedOutAnswers: 0, points: 0,
    questions: [{ ...entry.question, correct: correctAnswerIds, explain, source, sourceTitle, sourceScope, sourceCheckedAt }] };
  await f.reply('round', { round: publicRound({ ...base, phase: 'asking', finishedAt: null,
    deadlineAt: '2026-12-27T09:10:30Z' }) });
  assert.doesNotMatch(f.host.textContent, /Fehler üben|Begründung für/);
  await f.click('Option ranked-a');
  const feedback = { ...entry.feedback, selectedAnswerId: 'a', answeredAt: now, earnedPoints: 0 };
  const stored = { ...base, phase: 'feedback', finishedAt: now, feedback, answers: [feedback] };
  await f.reply('round/answer', { round: publicRound(stored) });
  assert.match(f.host.textContent, /Begründung für ranked/);
  assert.equal(f.button('Fehler üben (1)'), undefined);
  await f.click('Ergebnis anzeigen');
  await f.reply('round/next', { round: publicRound({ ...stored, phase: 'complete' }) });
  await f.click('Fehler üben (1)');
  unanswered(f, entry);
  await f.click('Zurück zum Ergebnis');
  await f.click('Neue Runde starten');
  const next = await f.complete([]);
  assert.notEqual(next.roundId, base.roundId);
  assert.doesNotMatch(f.host.textContent, /Fehler üben|Testfrage|Begründung für/);
  assert.equal(f.requests.length, 6);
});

test('Retained answer and next handlers cannot change the following question or a new attempt', async t => {
  const f = await fixture(t);
  const entry = item('one'), next = item('two');
  await f.complete([entry, next]);
  const unchanged = f.checkLocal();
  await f.click('Fehler üben (2)');
  const success = f.capture('Option one-b'), mistake = f.capture('Option one-a');
  await React.act(async () => { success(); mistake(); });
  const forward = f.capture('Weiter');
  await React.act(async () => { forward(); forward(); });
  unanswered(f, next);
  await React.act(async () => { mistake(); forward(); });
  unanswered(f, next);
  await f.click('Option two-b');
  await f.click('Auswertung');
  assert.match(f.review().textContent, /2 von 2 richtig/);
  assert.doesNotMatch(f.host.textContent, /Nochmals üben \([12]\)/);
  await f.click('Zurück zum Ergebnis');
  await f.click('Fehler üben (2)');
  await React.act(async () => { success(); forward(); });
  unanswered(f, entry);
  unchanged();
});

test('Switching from Swiss to German law in the same client drops old practice before passive effects', async t => {
  const f = await fixture(t, 'topic=Recht');
  const swiss = item('CH', false, true), german = item('DE', false, true);
  assert.equal((await f.complete([swiss])).country, 'CH');
  await f.click('Fehler üben (1)');
  unanswered(f, swiss);
  assert.match(f.review().textContent, /Schweiz/);
  const old = f.capture('Option CH-a');
  const frame = f.frames.length;
  f.params.set('country', 'DE');
  await f.render();
  assert.equal(f.review(), null);
  assert.equal((await f.complete([german])).country, 'DE');
  await f.click('Fehler üben (1)');
  await React.act(async () => old());
  unanswered(f, german);
  assert.match(f.review().textContent, /Deutschland/);
  assert.ok(f.frames.slice(frame).every(text => !/Testfrage CH|Option CH-|Schweiz/.test(text)));
  assert.equal(f.requests.length, 4);
});

test('Results without review material remain usable and cannot offer a made-up repeat', async t => {
  const f = await fixture(t);
  await f.complete(undefined, { correctAnswers: 0, points: 0 });
  assert.ok(f.button('Neue Runde starten'));
  assert.equal(f.review(), null);
  assert.doesNotMatch(f.host.textContent, /Fehler üben|Testfrage/);
});

test('A mismatched answer or a duplicate question disables the whole optional repeat, preserving the ranked result', async t => {
  const f = await fixture(t);
  const entry = item('old');
  const variants = [
    [entry, entry],
    [{ ...entry, feedback: { ...entry.feedback, questionId: 'other' } }],
    [{ ...entry, feedback: { ...entry.feedback, correctAnswerIds: ['x'] } }],
    [{ ...entry, question: { ...entry.question, answers: entry.question.answers.slice(1) } }],
  ];
  for (const [i, rows] of variants.entries()) {
    if (i) await f.click('Neue Runde starten');
    await f.complete(rows);
    assert.match(f.host.textContent, /290\s*Punkte/);
    assert.doesNotMatch(f.host.textContent, /Fehler üben|Testfrage|Begründung für/);
  }
});

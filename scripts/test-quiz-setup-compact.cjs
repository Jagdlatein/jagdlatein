const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');

function setup(initialTopic, { ready = true, total = 32 } = {}) {
  const load = createLoader({
    '../lib/use-exam-profile': { useExamProfile: () => ({ ready, profile: ready ? { country: 'AT', region: 'T' } : null }) },
  });
  const QuizSetup = load('components/QuizSetup.js').default;
  return JSDOM.fragment(renderToStaticMarkup(React.createElement(QuizSetup, {
    initialTopic, initialCountry: 'DE',
    commonOptions: { total, topics: [{ name: 'Wildkunde', count: 6 }] },
    countryOptions: [{ code: 'DE', name: 'Deutschland', count: 16 }, { code: 'AT', name: 'Österreich', count: 11 }],
  })));
}

test('The quiz is ready to start above inline category buttons, with the round terms in view', () => {
  const page = setup('Wildkunde');
  assert.equal(page.getElementById('quiz-topic').textContent, 'Wildkunde');
  assert.ok(page.querySelector('[data-practice-value="Wildkunde"][aria-pressed="true"] svg'));
  assert.equal(page.querySelector('fieldset, select, dialog, [role="dialog"], details'), null);
  const start = page.querySelector('a');
  assert.equal(start.getAttribute('href'), '/quiz-app/run?topic=Wildkunde');
  const descriptions = start.getAttribute('aria-describedby').split(' ').map(id => page.getElementById(id).textContent).join(' ');
  assert.match(descriptions, /6 Fragen · 30 Sekunden pro Frage/);
  assert.match(descriptions, /Deutschland, Österreich und die Schweiz/);
  assert.match(page.textContent, /öffentlichen Quiznamen/);
  assert.ok(page.querySelector('a[href="/lernen/pruefungsplan"]'));
});

test('The public Revierduell is one direct link between the ranked start and the full directory', () => {
  const { DUELL_QUESTION_COUNT } = createLoader()('lib/revierduell.js');
  for (const topic of ['Alle', 'Wildkunde', 'Recht']) {
    const page = setup(topic);
    const links = page.querySelectorAll('a[href="/revierduell"]');
    assert.equal(links.length, 1);
    const duel = links[0];
    assert.equal(duel.closest('dialog, details, [role="dialog"], [hidden], [inert], [target="_blank"]'), null);
    assert.equal(duel.querySelector('strong').textContent, 'Revierduell spielen');
    assert.ok(duel.textContent.includes(`${DUELL_QUESTION_COUNT} Fragen ohne Rangliste`));
    assert.match(duel.textContent, /Fordere Freunde per Link heraus/);
    assert.ok(duel.querySelector('svg[aria-hidden="true"]'));
    const following = duel.DOCUMENT_POSITION_FOLLOWING;
    assert.ok(page.querySelector('a[href^="/quiz-app/run"]').compareDocumentPosition(duel) & following);
    assert.ok(duel.compareDocumentPosition(page.querySelector('[data-practice-directory]')) & following);
  }
});

test('Country selection and the legal scope precede the ranked start, with the regional exercise kept separate', () => {
  const page = setup('Recht');
  assert.match(page.querySelector('fieldset button[aria-pressed="true"]').textContent, /Österreich/);
  assert.match(page.getElementById('quiz-scope').textContent, /keine Prüfungssimulation/);
  assert.match(page.getElementById('quiz-round').textContent, /10 Fragen · 30 Sekunden pro Frage/);
  assert.deepEqual([...page.querySelectorAll('a')].slice(0, 2).map(a => a.getAttribute('href')), [
    '/quiz-app/run?country=AT&topic=Recht', '/jagdrecht/at?region=T&ansicht=uebung',
  ]);
});

test('A pending law profile or an empty pool gives a status instead of an invalid start link', () => {
  const loading = setup('Recht', { ready: false });
  assert.equal(loading.querySelector('fieldset, a[href^="/quiz-app/run"]'), null);
  assert.match(loading.querySelector('[role="status"]').textContent, /Prüfungsprofil wird geladen/);
  const empty = setup('Alle', { total: 0 });
  assert.equal(empty.querySelector('a[href^="/quiz-app/run"]'), null);
  assert.match(empty.querySelector('[role="status"]').textContent, /keine Fragen verfügbar/);
});

test('A group without questions remains visible and cannot start a broader round', () => {
  const load = createLoader({ '../lib/use-exam-profile': { useExamProfile: () => ({ ready: true, profile: null }) } });
  const { quizLearningOptions } = load('lib/quiz-learning-scope.js');
  const questions = load('data/questions-full.js').QUESTIONS.filter(q => q.learningHref === '/kurse/wissen-rehwild-jahreslauf');
  const options = quizLearningOptions(questions);
  const category = options.commonOptions.topics.find(topic => topic.name === 'Wildkunde');
  const empty = category.groups.find(group => group.title === 'Federwild');
  assert.ok(category.count > 0 && empty.count === 0);
  const page = JSDOM.fragment(renderToStaticMarkup(React.createElement(load('components/QuizSetup.js').default, {
    ...options, initialCountry: 'DE', initialTopic: empty.value,
  })));
  const button = page.querySelector(`[data-practice-value="${empty.value}"]`);
  assert.ok(button.disabled);
  assert.match(button.textContent, /Keine Fragen/);
  assert.equal(page.querySelector('a[href^="/quiz-app/run"]'), null);
  assert.match(page.getElementById('quiz-round').textContent, /keine Fragen/);
});

test('Actual category and group buttons choose the exact round inline, return focus to the top and keep country separate', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.invalid/quiz-app' });
  const { window } = dom, { document } = window;
  const scrolls = [];
  window.scrollTo = options => scrolls.push(options.top);
  const previous = new Map();
  for (const [key, value] of Object.entries({ document, window, IS_REACT_ACT_ENVIRONMENT: true })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const root = local('react-dom/client').createRoot(document.getElementById('root'));
  t.after(async () => {
    await React.act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of previous) {
      if (value) Object.defineProperty(globalThis, key, value);
      else delete globalThis[key];
    }
  });
  const load = createLoader({
    'next/link': ({ href, children, prefetch, ...props }) => React.createElement('a', { href, ...props }, children),
    './ExamProfileSummary': () => null,
    '../lib/use-exam-profile': { useExamProfile: () => ({ ready: true, profile: { country: 'AT', region: 'T' } }) },
  });
  const Page = load('app/quiz-app/page.jsx').default;
  const page = await Page({});
  assert.doesNotMatch(JSON.stringify(page.props), /"answers"|"questions"|"correct"|"explain"|"learningHref"|"moduleIds"/);
  const { commonOptions, countryOptions } = page.props;
  const austria = countryOptions.find(country => country.code === 'AT');
  const { learningTopicTree } = load('lib/learning-topic-tree.js');
  const { getLearningCategory } = load('lib/learning-categories.js');
  const start = () => document.querySelector('a[href^="/quiz-app/run"]').getAttribute('href');
  const select = async (value, label, count, country) => {
    const button = document.querySelector(`[data-practice-value="${value}"]`);
    assert.ok(button && !button.disabled && button.querySelector('svg'), label);
    assert.equal(button.querySelector('span').textContent, label);
    const n = scrolls.length;
    await React.act(async () => button.click());
    assert.ok(scrolls.length > n && scrolls.at(-1) === 0);
    assert.equal(document.activeElement, document.querySelector('h1'));
    assert.equal(document.querySelectorAll('[data-practice-value][aria-pressed="true"]').length, 1);
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    const topic = value === 'all' ? 'Alle' : value;
    assert.equal(start(), `/quiz-app/run?${country ? 'country=' + country + '&' : ''}topic=${encodeURIComponent(topic)}`);
    assert.ok(document.getElementById('quiz-topic').textContent.includes(label));
    assert.ok(document.getElementById('quiz-round').textContent.includes(`aus ${count} verfügbaren Fragen`));
    assert.equal(Boolean(document.querySelector('fieldset')), Boolean(country));
  };
  await React.act(async () => root.render(page));
  assert.equal(start(), '/quiz-app/run?topic=Alle');
  assert.equal(document.querySelector('select, details, dialog, [role="dialog"]'), null);
  for (const { categorySlug, groups } of learningTopicTree) {
    const { title } = getLearningCategory(categorySlug);
    const law = categorySlug === 'jagdrecht';
    const option = law ? austria : commonOptions.topics.find(item => item.name === title);
    await select(law ? 'Recht' : title, title, option.count, law && 'AT');
    for (const [index, group] of groups.entries()) {
      const { value, count } = option.groups[index];
      await select(value, group.title, count, law && 'AT');
    }
  }
  const lawGroup = austria.groups.find(group => group.id === 'rechtsquellen-fallpruefung');
  await select(lawGroup.value, lawGroup.title, lawGroup.count, 'AT');
  const germany = [...document.querySelectorAll('fieldset button')].find(button => button.textContent === 'Deutschland');
  await React.act(async () => germany.click());
  const count = countryOptions.find(country => country.code === 'DE').groups.find(group => group.id === lawGroup.id).count;
  assert.ok(document.getElementById('quiz-round').textContent.startsWith(`${count} Fragen`));
  assert.equal(start(), `/quiz-app/run?country=DE&topic=${encodeURIComponent(lawGroup.value)}`);
  const restored = await Page({ searchParams: Object.fromEntries(new URL(start(), window.location.href).searchParams) });
  assert.equal(restored.props.initialTopic, lawGroup.value);
  assert.equal(restored.props.legacyTopic, null);
  await React.act(async () => root.render(restored));
  await select(lawGroup.value, lawGroup.title, count, 'DE');
  await select('all', 'Alle Kategorien ohne Jagdrecht', commonOptions.total);
  assert.equal(window.location.pathname, '/quiz-app');
});

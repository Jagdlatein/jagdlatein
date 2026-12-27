const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const load = createLoader({
  'next/link': ({ href, prefetch, ...props }) => React.createElement('a', { href, ...props }),
  '../lib/use-exam-profile': { useExamProfile: () => ({ ready: true, profile: null }) },
});
const { getPracticeTopics } = load('lib/practice-topics-server.js');
const { getLearningOverviewData } = load('lib/learning-overview-server.js');
const { learningCategoryDetails } = load('lib/learning-categories.js');
const { QUESTIONS } = load('data/questions-full.js');
const { quizLearningPool } = load('lib/quiz-learning-scope.js');
const { readFlashcardRoute } = load('lib/flashcard-navigation.js');
const { getFlashcards, flashcardCategories } = load('lib/learning-flashcards.js');
const { filterFlashcards } = load('components/LearningFlashcards.js');
const Links = load('components/TopicPracticeLinks.js').default;
const setup = load('app/quiz-app/page.jsx').default;
const topics = getPracticeTopics();
const cards = getFlashcards();
const render = element => JSDOM.fragment(renderToStaticMarkup(element));
const hrefs = node => [...node.querySelectorAll('a')].map(link => link.getAttribute('href'));
const links = (entry, from) => hrefs(render(React.createElement(Links, { entry, from })));

test('Every topic with quiz questions matches the actual reader, including groups without cards', () => {
  const expected = [{ key: 'all', topic: 'Alle', cardCount: cards.length }];
  for (const { slug, title } of learningCategoryDetails) {
    const data = getLearningOverviewData(slug);
    if (slug === 'jagdrecht') {
      assert.deepEqual(data.practiceTopics, []);
      continue;
    }
    const entries = [];
    for (const group of [null, ...data.topicGroups]) {
      const key = group ? slug + '/' + group.id : slug;
      const topic = group ? title + ' › ' + group.title : title;
      const questions = quizLearningPool(QUESTIONS, { topic });
      if (!questions.length) continue;
      const entry = { key, topic, cardCount: filterFlashcards(cards, key).length };
      expected.push(entry);
      if (group) {
        assert.ok(group.moduleIds.length);
        assert.ok(questions.every(q => group.moduleIds.includes(q.learningHref.split('/').at(-1))), key);
        entries.push(entry);
      }
    }
    assert.deepEqual(data.practiceTopics, entries);
  }
  assert.deepEqual(topics, expected);
  assert.equal(new Set(topics.map(item => item.topic)).size, topics.length);
  assert.ok(topics.some(entry => !entry.cardCount));
});

test('Every quiz link opens the exact deck and every return reaches setup with the same topic', async () => {
  for (const entry of topics) {
    const { key, topic, cardCount } = entry;
    const [slug, group] = key.split('/');
    const forward = links(entry, 'quiz');
    if (key !== 'all') {
      assert.equal(forward.shift(), '/lernen/' + slug + (group ? '?bereich=' + group + '#learning-modules' : ''));
    }
    assert.equal(forward.length, cardCount ? 1 : 0, key);
    if (cardCount) {
      const url = new URL(forward[0], 'https://isolated.invalid');
      assert.equal(url.pathname, '/lernen/lernkarten');
      const route = readFlashcardRoute(url.searchParams, flashcardCategories);
      assert.equal(route.valid, true);
      assert.deepEqual(route.navigation, { category: key, mode: 'all', query: '', cardId: null });
      assert.equal(filterFlashcards(cards, route.navigation.category).length, cardCount);
    }
    const quiz = '/quiz-app?topic=' + encodeURIComponent(topic);
    if (group) assert.deepEqual(links(entry, 'reading'), [...forward, quiz]);
    if (cardCount) assert.deepEqual(links(entry, 'cards'), [quiz]);
    const page = await setup({ searchParams: { topic } });
    assert.equal(page.props.initialTopic, topic);
    const html = render(page);
    assert.equal(html.querySelector('a[href^="/quiz-app/run"]').getAttribute('href'), quiz.replace('app?', 'app/run?'));
    const nav = html.querySelector('[data-practice-links]');
    if (key === 'all') assert.equal(nav, null);
    else {
      assert.equal(nav.dataset.practiceLinks, key);
      assert.deepEqual(hrefs(nav), links(entry, 'quiz'));
      assert.ok([...nav.querySelectorAll('a')].every(link => link.querySelector('svg') && link.getAttribute('aria-label').includes(topic)));
    }
  }
});

test('Regional and legacy quiz setup never broadens a specific topic', async () => {
  for (const country of ['CH', 'DE', 'AT']) {
    for (const topic of ['Jagdrecht', 'Jagdrecht › Rechtsquellen & Fallprüfung', 'Rehwild']) {
      const page = await setup({ searchParams: { country, topic } });
      const html = render(page);
      assert.equal(html.querySelector('[data-practice-links]'), null);
      const run = new URL(html.querySelector('a[href^="/quiz-app/run"]').getAttribute('href'), 'https://isolated.invalid');
      assert.equal(run.searchParams.get('topic'), topic === 'Jagdrecht' ? 'Recht' : topic);
      assert.equal(run.searchParams.get('country'), topic === 'Rehwild' ? null : country);
    }
  }
});

test('Only the small interactive seed receives the public index, outside protected lesson and print selections', () => {
  const { getFlashcardPageData } = load('lib/flashcard-page-data.js');
  const data = getFlashcardPageData(null, { withChoices: true });
  assert.deepEqual(data.practiceTopics, topics);
  assert.equal(data.deck.cards.length, 24);
  assert.ok(Buffer.byteLength(JSON.stringify(data)) <= 64 * 1024);
  assert.ok(topics.every(item => Object.keys(item).sort().join() === 'cardCount,key,topic'));
  assert.equal(getFlashcardPageData().practiceTopics, undefined);
  const card = cards.find(c => c.lessonId);
  const scoped = getFlashcardPageData({ courseId: card.moduleId, lessonId: card.lessonId }, { withChoices: true });
  assert.equal(scoped.practiceTopics, undefined);
  assert.equal(getFlashcardPageData({ invalid: true }, { withChoices: true }).practiceTopics, undefined);
});

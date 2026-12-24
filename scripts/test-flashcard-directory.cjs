const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const router = { isReady: true, query: {} };
const Menu = { __esModule: true, default: ({ children }) => React.createElement('aside', {}, children), closePageMenu() {} };
const Link = ({ href, prefetch, ...props }) => React.createElement('a', {
  ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query),
});
const load = createLoader({
  'next/router': { useRouter: () => router }, 'next/link': Link, 'next/head': () => null,
  './PageMenu': Menu, '../../components/PageMenu': Menu,
});
const { learningTopicTree } = load('lib/learning-topic-tree.js');
const { dachWildlifeBySlug } = load('lib/dach-wildlife.js');
const { getFlashcardExport } = load('lib/learning-flashcards.js');
const { getFlashcardPageData } = load('lib/flashcard-page-data.js');
const { readFlashcardRoute, flashcardNavigationURL } = load('lib/flashcard-navigation.js');
const { filterFlashcards } = load('components/LearningFlashcards.js');
const bank = getFlashcardExport(null, { withChoices: true });
const seed = getFlashcardPageData(null, { withChoices: true });
const page = load('pages/lernen/lernkarten.js').default;
const print = load('pages/lernen/lernkarten-drucken.js').default;
const render = (type, props, query = {}) => {
  router.query = query;
  return JSDOM.fragment(renderToStaticMarkup(React.createElement(type, props)));
};
const params = link => Object.fromEntries(new URL(link.getAttribute('href'), 'https://isolated.invalid').searchParams);
const value = (element, key) => element.querySelector(`button[data-practice-value="${key}"]`);

test('The initial 24-card response offers every real category and topic inline, with exact counts and icons', () => {
  assert.equal(seed.deck.cards.length, 24);
  const root = render(page, seed);
  const directory = root.querySelector('[data-practice-directory]');
  const hidden = 'details, dialog, [role="dialog"], [hidden], [inert], aside, [popover]';
  assert.equal(directory.closest(hidden), null);
  assert.equal(root.querySelector('article, select, [aria-label="Antwort wählen"]'), null);
  assert.deepEqual([...directory.querySelectorAll('[data-practice-category]')].map(item => item.dataset.practiceCategory),
    learningTopicTree.map(item => item.categorySlug));
  assert.ok(value(directory, 'all').querySelector('svg'));
  const assigned = [];
  for (const { categorySlug: slug, groups } of learningTopicTree) {
    const cards = bank.cards.filter(card => card.categoryId === slug);
    const button = value(directory, slug);
    assert.ok(button.querySelector('svg'));
    assert.equal(button.disabled, !cards.length, slug);
    assert.equal(button.closest(hidden), null);
    assert.deepEqual(filterFlashcards(bank.cards, slug), cards);
    for (const group of groups) {
      const key = slug + '/' + group.id;
      const expected = cards.filter(card => {
        if (card.kind !== 'photo') return group.moduleIds.includes(card.moduleId);
        const record = dachWildlifeBySlug[card.courseHref.split('/').at(-1)];
        return group.id === ({ Schalenwild: 'schalenwild', Raubtiere: 'hasen-raubsaeuger' })[record.group];
      });
      const target = value(directory, key);
      assert.equal(target.closest(hidden), null, key);
      assert.ok(target.querySelector('svg'), key);
      assert.equal(target.disabled, expected.length === 0, key);
      assert.equal(target.textContent.includes('Keine Karten'), !expected.length, key);
      assert.equal(seed.topicCounts[key] || 0, expected.length, key);
      const selected = filterFlashcards(bank.cards, key);
      assert.deepEqual(selected.map(card => card.id), expected.map(card => card.id), key);
      assert.ok(selected.every((card, i) => card === expected[i]));
      assigned.push(...selected.map(card => card.id));
      if (!expected.length) continue;
      const query = { kategorie: slug, bereich: group.id, modus: 'alle', karte: selected[0].id };
      const { navigation, valid } = readFlashcardRoute(query, bank.categories);
      assert.ok(valid); assert.equal(navigation.category, key);
      const address = flashcardNavigationURL('/lernen/lernkarten', navigation, bank.categories);
      assert.deepEqual(Object.fromEntries(new URL(address, 'https://isolated.invalid').searchParams), query);
    }
  }
  assert.deepEqual(assigned.sort(), bank.cards.map(card => card.id).sort(), 'Every published card belongs to exactly one topic');
});

test('A group survives the print and digital round trip without including adjacent topics', () => {
  const cards = filterFlashcards(bank.cards, 'wildkunde/federwild');
  const query = { kategorie: 'wildkunde', bereich: 'federwild', q: 'Wildkunde', modus: 'alle', karte: cards.at(-1).id };
  const digital = render(page, bank, query);
  assert.equal(digital.querySelector('#lernkarten-frage').textContent, cards.at(-1).question);
  assert.deepEqual(params(digital.querySelector('[aria-label="Diese Auswahl drucken"]')), query);
  const printed = render(print, getFlashcardExport(), query);
  assert.match(printed.querySelector('.printHeading').textContent, /Wildkunde · Federwild/);
  assert.deepEqual([...printed.querySelectorAll('article h2')].map(heading => heading.textContent), cards.map(card => card.question));
  assert.deepEqual(params(printed.querySelector('a[href^="/lernen/lernkarten?"]')), query);
});

test('A missing, duplicate, mismatched or unknown topic never widens to its parent in the digital or print view', () => {
  for (const query of [
    { bereich: 'schalenwild' }, { kategorie: 'all', bereich: 'schalenwild' },
    { kategorie: 'wildkunde', bereich: '' }, { kategorie: 'wildkunde', bereich: 'unbekannt' },
    { kategorie: 'hundewesen', bereich: 'schalenwild' }, { kategorie: 'wildkunde', bereich: ['schalenwild', 'schalenwild'] },
  ]) {
    assert.equal(readFlashcardRoute(query, bank.categories).valid, false);
    for (const type of [page, print]) {
      const root = render(type, bank, query);
      assert.equal(root.querySelector('article'), null);
      assert.equal(root.querySelector('[aria-label="Diese Auswahl drucken"]'), null);
      assert.ok(value(root, 'wildkunde/schalenwild'));
    }
  }
  const scoped = { courseId: 'wissen-federwild-beobachtung', lessonId: '' };
  assert.equal(readFlashcardRoute({ kurs: scoped.courseId, kategorie: 'wildkunde', bereich: 'schalenwild' }, bank.categories, scoped).valid, false);
  for (const category of ['wildkunde/', 'wildkunde/schalenwild/extra', 'wildkunde/koerper-sinne', 'all/schalenwild']) {
    assert.equal(flashcardNavigationURL('/lernen/lernkarten', { category, query: '' }, bank.categories), null);
  }
});

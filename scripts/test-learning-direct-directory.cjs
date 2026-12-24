const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const router = { isReady: true, query: {}, asPath: '/lernen' };
const load = createLoader({
  'next/router': { useRouter: () => router },
  'next/head': () => null, 'next/image': () => null,
  'next/link': ({ href, prefetch, scroll, shallow, ...props }) =>
    React.createElement('a', { ...props, href, 'data-shallow': shallow || undefined }),
});
const index = load('pages/lernen/index.js');
const subject = load('pages/lernen/[category].js');
const AppIcon = load('components/AppIcon.js').default;
const { learningCategoryDetails: categories } = load('lib/learning-categories.js');
const { learningModules } = load('lib/learning-curriculum.js');
const { getLearningTopicGroups } = load('lib/learning-topic-tree.js');
const { learningTopicIcon } = load('lib/learning-topic-icons.js');
const { legalCountries } = load('lib/regional-law-core.js');
const fragment = (component, props) => JSDOM.fragment(renderToStaticMarkup(React.createElement(component, props)));
const props = index.getStaticProps().props;
const root = fragment(index.default, props);
const list = root.querySelector('[data-category-list]');
const hidden = 'details, dialog, [role="dialog"], [popover], [hidden], [inert], [aria-hidden="true"]';
const href = link => link.getAttribute('href');

test('The single learning search precedes twelve immediately visible subject headings', () => {
  assert.equal(root.querySelectorAll('input[type="search"]').length, 1);
  const search = root.querySelector('#lernen-suche input[type="search"]');
  assert.equal(search.closest(hidden), null);
  assert.equal(root.querySelectorAll('[data-category-list]').length, 1);
  assert.ok(search.compareDocumentPosition(list) & search.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(list.closest(hidden), null);
  assert.equal(list.querySelector('details, dialog, [role="dialog"], [popover], button, select'), null);
  assert.equal(list.children.length, 12);
  const headings = [...list.querySelectorAll(':scope > li h3 a.cardLink')];
  assert.deepEqual(headings.map(href), categories.map(c => '/lernen/' + c.slug));
  headings.forEach((link, i) => {
    assert.equal(link.closest(hidden), null);
    assert.ok(link.textContent.includes(categories[i].title));
    assert.ok(link.querySelector('svg'));
  });
});

test('Direct links match the live curriculum and each subject page before practice, in order', () => {
  assert.deepEqual(legalCountries.map(country => country.code).sort(), ['AT', 'CH', 'DE']);
  for (const [i, { slug }] of categories.entries()) {
    const base = '/lernen/' + slug;
    const groups = getLearningTopicGroups(slug, learningModules);
    const targets = [];
    if (slug === 'wildkunde') targets.push({ href: '/lernen/wildjahr', title: 'Wildjahr', icon: 'calendar' });
    if (slug === 'jagdrecht') {
      targets.push({ href: '/jagdrecht', title: 'Land & Region', icon: 'foldedMap' });
      for (const country of legalCountries) targets.push({
        href: '/jagdrecht/' + country.slug, title: country.name, icon: 'flag-' + country.code,
      });
    }
    for (const group of groups) targets.push({
      href: base + '?bereich=' + encodeURIComponent(group.id) + '#learning-modules',
      title: group.title, icon: learningTopicIcon(slug, group.id),
    });

    router.asPath = base;
    router.query = { category: slug };
    const page = fragment(subject.default, subject.getStaticProps({ params: router.query }).props);
    assert.equal(page.querySelector('#lernen-suche, input[type="search"]'), null, slug);
    const section = page.querySelector('#learning-modules');
    const boundary = section.querySelector('nav[aria-label="In dieser Kategorie üben"], [data-category-transfer]');
    const links = [...section.querySelectorAll('a')].filter(link =>
      !boundary || (link.compareDocumentPosition(boundary) & link.DOCUMENT_POSITION_FOLLOWING));
    assert.deepEqual(links.map(href), targets.map(item => item.href), slug);
    const [heading, ...direct] = list.children[i].querySelectorAll('a');
    assert.equal(href(heading), base);
    assert.deepEqual(direct.map(href), links.map(href), slug);
    for (const [j, link] of direct.entries()) {
      const target = targets[j];
      assert.equal(link.closest(hidden), null, target.href);
      assert.equal(link.hasAttribute('data-shallow'), false, target.href);
      assert.equal(link.textContent.trim(), target.title, target.href);
      const svg = link.querySelector('svg[aria-hidden="true"]');
      assert.ok(svg, target.href);
      assert.equal(svg.innerHTML, fragment(AppIcon, { name: target.icon }).querySelector('svg').innerHTML, target.href);
    }
  }
});

test('The overview sends summaries without lesson data, exercises or answer keys', () => {
  assert.equal(root.querySelector('[data-topic-course], a[href*="#lesson-"]'), null);
  const { counts, ...data } = props.data;
  assert.equal(counts.modules, learningModules.length);
  assert.ok(Number.isInteger(counts.lessons) && Number.isInteger(counts.questions));
  // Only report the offending field, never the entire serialized curriculum.
  const privateField = JSON.stringify(data).match(/"(lessons|topics|paragraphs|exercise|practice|questions|answers|correct|correctIndex|explain)"\s*:/);
  assert.equal(privateField?.[1], undefined);
});

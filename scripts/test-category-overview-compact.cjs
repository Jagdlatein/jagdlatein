const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const router = { isReady: true, query: {}, asPath: '/lernen' };
const wrap = fn => ({ __esModule: true, default: fn });
const load = createLoader({
  'next/router': { useRouter: () => router },
  'next/head': () => null, 'next/image': () => null,
  'next/link': ({ href, prefetch, scroll, shallow, ...props }) => React.createElement('a', { ...props, href }),
  '../hooks/useAccountExamProfile': wrap(() => ({ ready: true, profile: null })),
  '../lib/account-exam-profile-client': { loadAccountExamProfile: () => {} },
});
const { getLearningOverviewData } = load('lib/learning-overview-server.js');
const { learningCategoryDetails: categories } = load('lib/learning-categories.js');
const Home = load('components/HomeKnowledgeNavigation.js').default;
const Overview = load('components/LearningOverview.js').default;
const overview = getLearningOverviewData();
const subjects = categories.map(category => getLearningOverviewData(category.slug));
const fragment = (Component, props) => JSDOM.fragment(renderToStaticMarkup(React.createElement(Component, props)));
const hrefs = (node, selector = 'a') => Array.from(node.querySelectorAll(selector), a => a.getAttribute('href'));

test('Home and learning use the same twelve direct category headings, without a picker or a second category list', () => {
  assert.equal(categories.length, 12);
  for (const root of [fragment(Home), fragment(Overview, { data: overview })]) {
    assert.equal(root.querySelectorAll('[data-category-list]').length, 1);
    const list = root.querySelector('[data-category-list]');
    assert.equal(list.closest('details, dialog, [role="dialog"]'), null);
    assert.equal(list.querySelector('details, select, button'), null);
    const primary = root.querySelector('#lernen-suche') ? ':scope > li > h3 > a' : 'a';
    assert.deepEqual(hrefs(list, primary), categories.map(c => '/lernen/' + c.slug));
    assert.deepEqual(Array.from(list.querySelectorAll(primary + ' strong'), a => a.textContent), categories.map(c => c.title));
    assert.equal(root.querySelectorAll('input[type="search"]').length, 1);
  }
});

test('Starter paths remain on the overview and open inline without another level of choices', () => {
  const paths = overview.paths.filter(item => !item.advanced);
  assert.equal(paths.length, 5);
  const root = fragment(Overview, { data: overview });
  const rows = [...root.querySelectorAll('details[data-learning-path]')];
  assert.deepEqual(rows.map(row => row.dataset.learningPath), paths.map(p => p.id));
  rows.forEach((row, i) => {
    assert.equal(row.open, false);
    assert.equal(row.getAttribute('name'), 'learning-directory');
    assert.equal(row.querySelector('details'), null);
    assert.deepEqual(hrefs(row), paths[i].moduleIds.map(id => '/kurse/' + id));
  });
});

test('Each subject offers each destination once, with practice scoped to the current subject', () => {
  for (const data of subjects) {
    const { slug, title } = data.categoryInfo;
    const root = fragment(Overview, { data });
    const urls = hrefs(root).filter(href => href.startsWith('/'));
    assert.equal(new Set(urls).size, urls.length, slug);
    for (const item of [...data.resources, ...data.subcategoryTools]) assert.ok(urls.includes(item.href), item.href);
    const practice = root.querySelector('nav[aria-label="In dieser Kategorie üben"]');
    if (slug === 'jagdrecht') {
      assert.equal(practice, null);
      assert.equal(root.querySelectorAll('[aria-label="Jagdrecht nach Land und Region"] a').length, 3);
    } else {
      assert.ok(practice);
      assert.equal(practice.closest('details, dialog'), null);
      assert.deepEqual(hrefs(practice), ['/lernen/lernkarten?kategorie=' + slug, '/quiz-app?topic=' + encodeURIComponent(title)]);
    }
    assert.equal(root.querySelector('details[open], details details, dialog, [role="dialog"]'), null);
  }
});

test('A selected branch shows only its courses, with one direct way back to its parent', () => {
  try {
    for (const data of subjects) {
      for (const group of data.topicGroups) {
        router.query = { bereich: group.id };
        const root = fragment(Overview, { data });
        assert.deepEqual(hrefs(root, 'a.allTopics'), ['/lernen/' + data.categoryInfo.slug]);
        assert.equal(root.querySelector('#learning-resources, #learning-featured, [data-learning-path], [data-category-transfer], dialog'), null);
        assert.equal(root.querySelector('details, summary'), null);
        const rows = [...root.querySelectorAll('article[data-topic-course]')];
        assert.equal(rows.length, group.moduleIds.length);
        for (const [i, row] of rows.entries()) {
          assert.equal(row.dataset.topicCourse, group.moduleIds[i]);
          assert.equal(row.querySelector('h3').id, 'thema-' + group.moduleIds[i]);
          const mod = data.modules.find(item => item.id === group.moduleIds[i]);
          assert.deepEqual(hrefs(row, '.lessonLinks a'), mod.topics.map(item => item.href));
        }
      }
    }
  } finally { router.query = {}; }
});

async function withPage(run) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://jagdlatein.invalid/lernen' });
  const globals = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const host = document.getElementById('root');
  let root;
  try {
    await run(host, instance => { root = instance; });
  } finally {
    if (root) await React.act(async () => root.unmount());
    dom.window.close();
    router.asPath = '/lernen';
    for (const [key, descriptor] of globals) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key];
  }
}

test('Opening a path before hydration still shows its courses on the first tap', () =>
  withPage(async (host, mounted) => {
    const data = subjects.find(item => item.categoryInfo.slug === 'wildkunde');
    router.asPath = '/lernen/wildkunde';
    const tree = React.createElement(Overview, { data });
    host.innerHTML = local('react-dom/server').renderToString(tree);
    const row = host.querySelector('details[data-learning-path]');
    const toggled = new Promise(resolve => row.addEventListener('toggle', resolve, { once: true }));
    row.querySelector('summary').click();
    await toggled;
    assert.equal(row.open, true);
    await React.act(async () => mounted(local('react-dom/client').hydrateRoot(host, tree)));
    assert.equal(host.querySelector('details[data-learning-path]'), row);
    assert.equal(row.open, true);
    assert.deepEqual(hrefs(row), data.paths[0].moduleIds.map(id => '/kurse/' + id));
  }));

test('Each advanced path opens its own course links and switching subjects clears the previous view', () =>
  withPage(async (host, mounted) => {
    const root = local('react-dom/client').createRoot(host);
    mounted(root);
    const seen = new Set();
    for (const data of subjects) {
      router.asPath = '/lernen/' + data.categoryInfo.slug;
      await React.act(async () => root.render(React.createElement(Overview, { data })));
      assert.equal(host.querySelector('details[open]'), null);
      const [path] = data.paths;
      const row = host.querySelector('details[data-learning-path]');
      assert.equal(row.dataset.learningPath, path.id);
      assert.deepEqual(hrefs(row), []);
      await React.act(async () => {
        const toggled = new Promise(resolve => row.addEventListener('toggle', resolve, { once: true }));
        row.querySelector('summary').click();
        await toggled;
      });
      assert.equal(row.open, true);
      assert.deepEqual(hrefs(row), path.moduleIds.map(id => '/kurse/' + id));
      seen.add(path.id);
      host.querySelector('#learning-resources').closest('details').open = true;
    }
    assert.deepEqual(seen, new Set(overview.paths.filter(p => p.advanced).map(p => p.id)));
  }));

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const { createLoader, local } = require('./helpers/project-module.cjs');

const React = local('react');
const route = { isReady: true, query: {} };
const load = createLoader({
  'next/router': { useRouter: () => route },
  'next/link': ({ href, prefetch, shallow, scroll, ...props }) => React.createElement('a', { href, ...props }),
  'next/image': ({ unoptimized, ...props }) => React.createElement('img', props),
});
const Reading = load('components/LearningTopicReading.js').default;
const Tree = load('components/LearningTopicTree.js').default;
const { getLearningOverviewData } = load('lib/learning-overview-server.js');
const { getLearningTopicReading } = load('lib/learning-topic-reading-server.js');
const { getLearningModule } = load('lib/learning-curriculum.js');
const { getLearningNavigationLabel } = load('lib/learning-navigation-labels.js');
const hrefs = (node, selector = 'a') => Array.from(node.querySelectorAll(selector), link => link.getAttribute('href'));
const ids = host => Array.from(host.querySelectorAll('[data-topic-course]'), article => article.dataset.topicCourse);
const response = data => ({ ok: true, status: 200, json: async () => data });

function branch(category, group) {
  const data = getLearningOverviewData(category);
  const outline = data.topicGroups.find(item => item.id === group).moduleIds.map(id => data.modules.find(m => m.id === id));
  return { category, group, outline, body: getLearningTopicReading(category, group) };
}
const deer = branch('wildkunde', 'schalenwild');
const hare = branch('wildkunde', 'hasen-raubsaeuger');
const law = branch('jagdrecht', 'berechtigung-dach');

async function page(run) {
  const dom = new JSDOM('<main></main>', { url: 'https://jagdlatein.invalid/lernen/wildkunde?bereich=schalenwild' });
  const globals = new Map();
  const calls = [], writes = [];
  const rejectFetch = () => { writes.push('network'); throw new Error('Unexpected global request'); };
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, fetch: rejectFetch, IS_REACT_ACT_ENVIRONMENT: true })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const host = document.querySelector('main');
  const root = local('react-dom/client').createRoot(host);
  for (const key of ['setItem', 'removeItem', 'clear']) window.Storage.prototype[key] = () => writes.push(key);
  window.fetch = (url, options) => new Promise((resolve, reject) => {
    calls.push({ url, options, resolve, reject });
  });
  const render = ({ category, group, outline }, current) => React.act(async () => {
    root.render(React.createElement(Reading, { key: category + '/' + group, category, group, outline, current }));
  });
  const answer = (call, value) => React.act(async () => { call.resolve(value); });
  const retry = () => React.act(async () => { host.querySelector('[role="alert"] button').click(); });
  try {
    await run({ host, calls, render, answer, retry, root, leave: () => React.act(async () => root.render(null)) });
    assert.deepEqual(writes, [], 'Reading must not write local progress');
    for (const { url, options } of calls) {
      assert.match(url, /^\/api\/lernen\/unterkategorie\?kategorie=[a-z-]+&bereich=[a-z-]+$/);
      assert.equal(options.method || 'GET', 'GET');
      assert.equal(options.body, undefined);
      assert.equal(options.cache, 'no-store');
      assert.equal(options.credentials, 'same-origin');
    }
  } finally {
    await React.act(async () => root.unmount());
    route.isReady = true;
    route.query = {};
    dom.window.close();
    for (const [key, descriptor] of globals) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key];
  }
}

test('Real tree only fetches committed branches, reuses their results and jumps within a single page', () =>
  page(async ({ host, calls, answer, root }) => {
    const data = getLearningOverviewData('wildkunde');
    const visit = (query, ready = true) => React.act(async () => {
      route.query = query;
      route.isReady = ready;
      root.render(React.createElement(Tree, { category: data.categoryInfo, modules: data.modules, groups: data.topicGroups, practiceTopics: data.practiceTopics }));
    });
    await visit({ bereich: deer.group }, false);
    await visit({ bereich: [deer.group, hare.group] });
    await visit({ bereich: law.group });
    await visit({});
    assert.equal(calls.length, 0);
    const target = deer.outline.at(-1);
    await visit({ bereich: deer.group, kurs: target.id });
    assert.equal(ids(host)[0], target.id);
    await visit({ bereich: hare.group });
    assert.equal(calls[0].options.signal.aborted, true);
    await visit({ bereich: deer.group, kurs: law.outline[0].id });
    assert.equal(host.querySelector('[data-practice-links]'), null);
    assert.equal(calls[1].options.signal.aborted, true);
    assert.deepEqual(ids(host), deer.outline.map(item => item.id));
    await answer(calls[2], response(deer.body));
    await answer(calls[1], response(hare.body));
    await answer(calls[0], { ok: false, status: 401 });
    assert.equal(host.querySelector('[role="alert"]'), null);
    assert.ok(host.textContent.includes(deer.body.modules[0].lessons[0].paragraphs[0]));
    const practice = host.querySelector('[data-practice-links="wildkunde/schalenwild"]');
    assert.deepEqual(hrefs(practice), [
      '/lernen/lernkarten?kategorie=wildkunde&bereich=schalenwild&modus=alle',
      '/quiz-app?topic=' + encodeURIComponent('Wildkunde › Schalenwild'),
    ]);
    const sources = host.querySelector('#quellen');
    assert.ok(practice.compareDocumentPosition(sources) & window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(sources.hasAttribute('open'), false);
    await visit({ bereich: deer.group, kurs: target.id, q: 'Test' });
    assert.equal(calls.length, 3);
    assert.equal(ids(host)[0], target.id);
    const links = host.querySelectorAll('a[href^="#thema-"]');
    assert.equal(links.length, deer.outline.length);
    const scrolled = [];
    const location = window.location.href;
    for (const link of links) {
      const heading = document.getElementById(link.hash.slice(1));
      assert.equal(heading.textContent, link.textContent);
      heading.scrollIntoView = () => scrolled.push(heading.id);
      await React.act(async () => link.click());
      assert.equal(document.activeElement, heading);
      assert.equal(scrolled.at(-1), heading.id);
    }
    assert.equal(window.location.href, location);
    assert.equal(calls.length, 3);
    await visit({});
    assert.equal(host.querySelector('article, #quellen'), null);
  }));

test('Full lessons, limits, media, attribution and practice are directly available with sources only at the end', () =>
  page(async ({ host, calls, render, answer }) => {
    for (const selection of [deer, hare, law]) {
      await render(selection);
      const call = calls.at(-1);
      assert.equal(call.url, '/api/lernen/unterkategorie?kategorie=' + selection.category + '&bereich=' + selection.group);
      assert.deepEqual(hrefs(host, '.lessonLinks a'), selection.outline.flatMap(m => m.topics.map(topic => topic.href)));
      await answer(call, response(selection.body));
      assert.deepEqual(ids(host), selection.outline.map(entry => entry.id));
      assert.equal(host.querySelector('dialog, [role="dialog"], [role="alert"], [role="status"], article details, article button, input'), null);
      const unique = Array.from(host.querySelectorAll('[id]'), n => n.id);
      assert.equal(new Set(unique).size, unique.length, 'Lesson ids can recur in different courses of one branch');
      const sources = host.querySelector('details#quellen');
      assert.equal(sources, host.lastElementChild);
      assert.equal(sources.open, false);
      assert.equal(host.querySelectorAll('details').length, 1);
      assert.equal(host.querySelectorAll('article a[href^="https:"]').length, 0);
      for (const [index, article] of [...host.querySelectorAll('[data-topic-course]')].entries()) {
        const entry = selection.outline[index], module = selection.body.modules[index];
        assert.equal(article.querySelector('h3').textContent, getLearningNavigationLabel(entry));
        const source = sources.children[index + 1];
        assert.equal(source.getAttribute('aria-label'), module.title);
        const links = hrefs(source);
        for (const item of module.sources) assert.ok(links.includes(item.url), item.url);
        for (const note of Object.values(module.countryNotes)) assert.ok(article.textContent.includes(note));
        const lessons = article.querySelectorAll('section.lesson');
        assert.equal(lessons.length, module.lessons.length);
        for (const [i, lesson] of module.lessons.entries()) {
          const node = lessons[i];
          assert.equal(node.querySelector('h4').textContent, lesson.title);
          assert.deepEqual(hrefs(node, '.lessonLink'), [entry.topics[i].href]);
          for (const paragraph of [...lesson.paragraphs, lesson.takeaway, lesson.exercise]) assert.ok(node.textContent.includes(paragraph), lesson.id);
          if (lesson.diagram) assert.ok(node.textContent.includes(lesson.diagram.title));
          for (const evidence of lesson.evidence || []) {
            assert.ok(source.textContent.includes(evidence.claim));
            for (const ref of evidence.sources) assert.ok(links.includes(ref.url), ref.url);
          }
          const photos = module.lessonPhotos[lesson.id] || [];
          const cover = module.cover?.coursePhotoUse.lessonId === lesson.id ? [module.cover] : [];
          assert.deepEqual(Array.from(node.querySelectorAll('img'), image => image.getAttribute('src')), [...photos, ...cover].map(p => p.src));
          for (const photo of photos) {
            const figure = node.querySelector('[data-lesson-photo="' + photo.id + '"]');
            assert.equal(figure.parentElement.previousElementSibling.textContent, lesson.paragraphs[photo.afterParagraph]);
            assert.ok(figure.textContent.includes(photo.limit));
            assert.ok(links.includes(photo.sourceUrl) && links.includes(photo.licenseUrl));
          }
          for (const photo of cover) assert.ok(links.includes(photo.creditUrl));
        }
        assert.deepEqual(hrefs(article, '[data-category-course-practice] a'), [entry.practice.quizHref, entry.practice.cardHref].filter(Boolean));
        for (const question of getLearningModule(entry.id).questions) {
          assert.ok(!article.textContent.includes(question.q) && !article.textContent.includes(question.explain), question.id);
        }
      }
    }
    assert.equal(calls.length, 3);
  }));

test('A legacy course opens first and changing just the course reuses the same response', () =>
  page(async ({ host, calls, render, answer }) => {
    const course = deer.outline.at(-1);
    await render(deer, course);
    assert.equal(ids(host)[0], course.id);
    await answer(calls[0], response(deer.body));
    assert.equal(host.querySelector('[aria-current="true"]').dataset.topicCourse, course.id);
    assert.equal(host.querySelector('h4').textContent, course.topics[0].title);
    await render({ ...deer, outline: [...deer.outline] }, deer.outline[1]);
    assert.equal(ids(host)[0], deer.outline[1].id);
    await render(deer);
    assert.deepEqual(ids(host), deer.outline.map(m => m.id));
    assert.equal(calls.length, 1);
  }));

test('A to B to A and unmount discard late fetch and JSON completions, even if transport ignores abort', () =>
  page(async ({ host, calls, render, answer, leave }) => {
    let releaseBody;
    await render(deer);
    await answer(calls[0], { ok: true, json: () => new Promise(resolve => { releaseBody = resolve; }) });
    await render(hare);
    assert.equal(calls[0].options.signal.aborted, true);
    await render(deer);
    assert.equal(calls[1].options.signal.aborted, true);
    await answer(calls[2], response(deer.body));
    const text = host.textContent;
    assert.ok(text.includes(deer.body.modules[0].lessons[0].paragraphs[0]));
    await React.act(async () => releaseBody(hare.body));
    await answer(calls[1], { ok: false, status: 401 });
    assert.equal(host.textContent, text);
    await render(law);
    let consumed = false;
    await leave();
    assert.equal(calls[3].options.signal.aborted, true);
    await answer(calls[3], { ok: true, json: () => { consumed = true; return law.body; } });
    assert.equal(consumed, false);
    assert.equal(host.innerHTML, '');
  }));

test('Access errors, network failure and invalid JSON preserve direct links and retry the same branch only on request', () =>
  page(async ({ host, calls, render, answer, retry }) => {
    await render(deer);
    for (const [status, message] of [[401, /anmeld|melde dich/i], [403, /Zugang/i], [503, /geladen/i]]) {
      let consumed = false;
      await answer(calls.at(-1), { ok: false, status, json: () => { consumed = true; return deer.body; } });
      assert.equal(consumed, false);
      assert.match(host.querySelector('[role="alert"]').textContent, message);
      assert.deepEqual(hrefs(host, '.lessonLinks a'), deer.outline.flatMap(m => m.topics.map(topic => topic.href)));
      await retry();
    }
    await React.act(async () => calls.at(-1).reject(new TypeError('offline')));
    assert.ok(host.querySelector('[role="alert"]'));
    await retry();
    await answer(calls.at(-1), { ok: true, json: () => { throw new SyntaxError('invalid JSON'); } });
    assert.ok(host.querySelector('[role="alert"]'));
    await retry();
    await answer(calls.at(-1), response(deer.body));
    assert.equal(calls.length, 6);
    assert.equal(new Set(calls.map(call => call.url)).size, 1);
    assert.ok(host.querySelector('#quellen'));
    assert.equal(host.querySelector('[role="alert"]'), null);
  }));

test('Stale category, group, course, order or lesson identities cannot be paired with fresh links', () =>
  page(async ({ host, calls, render, answer, retry }) => {
    await render(deer);
    for (const alter of [
      body => { body.category = 'hundewesen'; }, body => { body.group = hare.group; },
      body => { delete body.modules[0].countryNotes; }, body => { body.modules[0].sources = [null]; },
      body => { body.modules[0].lessons[0].paragraphs = [{}]; },
      body => { body.modules[0].lessonPhotos = { bad: {} }; },
      body => body.modules.reverse(), body => body.modules.pop(),
      body => { body.modules[0].title = 'Veraltet'; },
      body => { body.modules[0].lessons[0].id = 'fremd'; },
      body => { body.modules[0].lessons[0].title = 'Falsche Lektion'; },
    ]) {
      const invalid = structuredClone(deer.body);
      alter(invalid);
      await answer(calls.at(-1), response(invalid));
      assert.ok(host.querySelector('[role="alert"]'));
      assert.equal(host.querySelector('section.lesson, #quellen'), null);
      await retry();
    }
  }));

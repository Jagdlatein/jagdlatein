const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');

function nodes(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
function harness(query = {}, saved = null, exam = { profile: null, ready: true }) {
  const originalWindow = global.window, originalFetch = global.fetch;
  const slots = [], effects = [], requests = [], pushes = [], replacements = [], menuOpenCalls = [];
  let cursor = 0, dirty = false, tree, focusCount = 0, scrollCount = 0;
  const window = { location: { hash: '' }, localStorage: { getItem: () => saved && JSON.stringify(saved), setItem(_key, value) { saved = JSON.parse(value); } } };
  const router = { isReady: true, query, push(href) { pushes.push(href); return Promise.resolve(true); }, replace(href) { replacements.push(href); } };
  const hooks = { ...React,
    useState(initial) { const i = cursor++; slots[i] ||= { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; dirty = true; }]; },
    useRef(initial) { const i = cursor++; slots[i] ||= { value: { current: initial } }; return slots[i].value; },
    useEffect(callback, deps) {
      const i = cursor++, previous = slots[i];
      if (!previous || !deps || deps.some((dep, j) => dep !== previous.deps?.[j])) {
        slots[i] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = callback(); });
      }
    },
  };
  const Link = ({ href, children, shallow, scroll, prefetch, ...props }) => React.createElement('a', { href, ...props }, children);
  const PageMenu = () => null;
  const load = createLoader({ react: hooks, 'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: Link },
    '../lib/use-exam-profile': { useExamProfile: () => exam },
    './ExamProfileSummary': { __esModule: true, default: () => null },
    './Seo': { __esModule: true, default: () => null },
    './PageMenu': { __esModule: true, default: PageMenu, openPageMenu: id => menuOpenCalls.push(id), closePageMenu: () => {}, resetPageMenuPosition: () => {} },
    './ResearchQuestionRound': { __esModule: true, default: ({ questions }) => React.createElement('div', { 'data-practice': questions.map(q => q.id).join(',') }, 'Practice') },
  });
  const Component = load('components/RegionalLawLearning.js').default;
  const regions = [{ code: 'SG', name: 'St. Gallen' }, { code: 'ZH', name: 'Zürich' }, { code: 'BUND', name: 'Bundesrecht' }];
  global.window = window;
  global.fetch = (url, options) => new Promise(resolve => { requests.push({ url, signal: options.signal, resolve }); });
  function render() {
    cursor = 0; dirty = false;
    tree = Component({ country: 'CH', name: 'Schweiz', regionLabel: 'Kanton', regions });
    for (const node of nodes(tree, node => node.props?.ref)) node.props.ref.current = { focus() { focusCount++; }, scrollIntoView() { scrollCount++; } };
    return tree;
  }
  function flush() { let guard = 0; do { render(); effects.splice(0).forEach(effect => effect()); } while (dirty && ++guard < 12); return tree; }
  flush();
  return { requests, pushes, replacements, menuOpenCalls, get tree() { return tree; }, get saved() { return saved; }, get focusCount() { return focusCount; }, get scrollCount() { return scrollCount; },
    html: () => renderToStaticMarkup(tree),
    menuHtml: () => renderToStaticMarkup(nodes(tree, node => node.type === PageMenu)[0].props.children),
    route(value) { router.query = value; flush(); },
    profile(value) { Object.assign(exam, value); flush(); },
    async respond(index, data, status = 200) { requests[index].resolve({ ok: status === 200, status, json: async () => data }); for (let i = 0; i < 6; i++) await Promise.resolve(); flush(); },
    close() { for (const slot of slots) slot?.cleanup?.(); global.window = originalWindow; global.fetch = originalFetch; },
    select(label) { const field = nodes(tree, node => node.type === 'label' && node.props.children?.[0] === label)[0]; return nodes(field, node => node.type === 'select')[0]; },
    search(value) { nodes(tree, node => node.type === 'input' && node.props.type === 'search')[0].props.onChange({ target: { value } }); flush(); },
  };
}
const norm = { id: 'sg-one', topic: 'pruefung', title: 'Synthetic norm', lawTitle: 'Synthetic law', citation: 'Art. 1–3', officialTextCitation: 'Art. 2 Abs. 1',
  officialText: 'Synthetic official text for component tests only.', learningReviewed: true, summary: 'Synthetic reviewed explanation.', reviewedOn: '2026-10-23',
  regionCode: 'SG', regionName: 'St. Gallen', sources: [{ title: 'Synthetic source', kind: 'law', publisher: 'Synthetic publisher', url: 'https://example.invalid/law' }] };
function bundle(code = 'SG') { return { country: 'CH', region: { code, name: code === 'SG' ? 'St. Gallen' : 'Zürich', officialUrl: 'https://example.invalid', lawTitle: 'Synthetic law' },
  articles: [{ ...norm, regionCode: code, regionName: code }], questions: [{ id: `${code}-q`, topic: 'pruefung', articleId: norm.id, regionCode: code }], sources: [] }; }

test('Regional scope remains visible before the closed final source panel', async () => {
  const s = harness({ region: 'SG', thema: 'pruefung', artikel: 'sg-one' });
  try {
    await s.respond(0, bundle());
    const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || require('node:path').join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
    const dom = new JSDOM(s.html()), document = dom.window.document;
    try {
      const notice = [...document.querySelectorAll('p')].find(p => p.textContent.includes('Sie bilden noch nicht sämtliche Gesetze, Verordnungen und Prüfungsanforderungen der Region ab.'));
      const panel = [...document.querySelectorAll('details')].find(d => d.querySelector('summary')?.textContent === 'Ergänzende Quellen, Rechtsstand und Umfang');
      assert.ok(notice); assert.equal(notice.closest('details'), null, 'Essential scope is readable without opening sources');
      assert.ok(panel); assert.equal(panel.hasAttribute('open'), false);
      assert.ok(notice.compareDocumentPosition(panel) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    } finally { dom.window.close(); }
  } finally { s.close(); }
});

test('Catalog answers work independently and preserve the separate solution and official excerpt', async () => {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || require('node:path').join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
  const asPath = '/jagdrecht/ch?region=SG&ansicht=fragen';
  const dom = new JSDOM('<div id="root"></div>', { url: `https://jagdlatein.test${asPath}`, pretendToBeVisual: true });
  const { document } = dom.window;
  const saved = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(global, key));
    Object.defineProperty(global, key, { configurable: true, writable: true, value });
  }
  dom.window.scrollTo = () => {};
  const value = bundle();
  const item = {
    ...value.questions[0],
    prompt: 'Synthetic exam question?',
    context: 'Synthetic jurisdiction',
    options: [{ id: 'a', text: 'First option' }, { id: 'b', text: 'Second option' }],
    correctIds: ['b'],
    explanation: 'Synthetic answer explanation.',
  };
  value.questions = [item, { ...item, id: 'sg-q-two', prompt: 'Another exam question?' }];
  const oldFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => value });
  const pushes = [];
  const router = { isReady: true, asPath, query: { region: 'SG', ansicht: 'fragen' }, push(href) { pushes.push(href); return Promise.resolve(false); } };
  const emptyComponent = { __esModule: true, default: () => null };
  const load = createLoader({ 'next/router': { useRouter: () => router }, './Seo': emptyComponent, './ExamProfileSummary': emptyComponent,
    '../lib/use-exam-profile': { useExamProfile: () => ({ profile: null, ready: true }) },
    './PageMenu': { ...emptyComponent, openPageMenu: () => {}, closePageMenu: () => {}, resetPageMenuPosition: () => {} } });
  const Component = load('components/RegionalLawLearning.js').default;
  const root = local('react-dom/client').createRoot(document.getElementById('root'));

  try {
    await React.act(async () => {
      root.render(React.createElement(Component, { country: 'CH', name: 'Schweiz', regionLabel: 'Kanton', regions: [{ code: 'SG', name: 'St. Gallen' }] }));
    });
    const catalog = document.querySelector('section[aria-labelledby="law-catalog-heading"]');
    const [question, anotherQuestion] = catalog.querySelectorAll(':scope > details');
    assert.equal(question.open, false);
    assert.equal(question.querySelector(':scope > details'), null);

    question.querySelector(':scope > summary').click();
    assert.equal(question.open, true);
    const options = [...question.querySelectorAll(':scope > [role="group"] > button')];
    assert.deepEqual(options.map(option => option.textContent).sort(), ['First option', 'Second option']);
    assert.ok(options.every(option => option.getAttribute('aria-pressed') === 'false' && option.getAttribute('aria-disabled') === 'false'));
    assert.equal(question.querySelector('[role="status"]').textContent, '');
    assert.equal(question.querySelector(':scope > details'), null);
    assert.doesNotMatch(question.textContent, /Richtige Antwort|Synthetic answer explanation|Synthetic official text/);

    const wrong = options.find(option => option.textContent === 'First option');
    const correct = options.find(option => option.textContent === 'Second option');
    wrong.focus();
    await React.act(async () => wrong.click());
    const solution = question.querySelector(':scope > details');
    assert.ok(solution);
    assert.equal(document.activeElement, wrong);
    assert.equal(wrong.getAttribute('aria-pressed'), 'true');
    assert.match(wrong.textContent, /Deine Antwort/);
    assert.match(correct.textContent, /Richtige Antwort/);
    assert.equal(question.querySelector('[role="status"]').textContent, 'Deine Antwort ist falsch.');
    assert.ok(options.every(option => option.getAttribute('aria-disabled') === 'true'));
    await React.act(async () => correct.click());
    assert.equal(wrong.getAttribute('aria-pressed'), 'true');
    assert.equal(solution.open, false);
    assert.equal(anotherQuestion.open, false);
    assert.deepEqual(pushes, []);

    solution.querySelector(':scope > summary').click();
    assert.equal(solution.open, true);
    assert.match(solution.textContent, /Richtige Antwort:\s*Second option/);
    assert.match(solution.textContent, /Synthetic answer explanation/);
    assert.equal(solution.querySelector('blockquote').textContent, norm.officialText);

    anotherQuestion.querySelector(':scope > summary').click();
    assert.equal(anotherQuestion.querySelector(':scope > details'), null, 'A separate question withholds its solution until its own answer');
    const anotherCorrect = [...anotherQuestion.querySelectorAll('[role="group"] > button')].find(option => option.textContent === 'Second option');
    assert.equal(anotherCorrect.getAttribute('aria-pressed'), 'false');
    await React.act(async () => anotherCorrect.click());
    const anotherSolution = anotherQuestion.querySelector(':scope > details');
    assert.ok(anotherSolution); assert.equal(anotherSolution.open, false);
    anotherSolution.querySelector(':scope > summary').click();
    assert.equal(anotherSolution.open, true);
    assert.equal(anotherQuestion.querySelector('[role="status"]').textContent, 'Richtig gewählt.');
    assert.equal(question.querySelector('[role="status"]').textContent, 'Deine Antwort ist falsch.');
  } finally {
    await React.act(async () => root.unmount());
    global.fetch = oldFetch;
    dom.window.close();
    for (const [key, previous] of saved) { if (previous) Object.defineProperty(global, key, previous); else delete global[key]; }
  }
});

test('The personal exam target restores a bare country page before a different last-viewed region', () => {
  const exam = { ready: true, profile: { country: 'CH', region: 'ZH' } };
  const s = harness({}, { country: 'CH', region: 'SG' }, exam);
  try {
    assert.deepEqual(s.replacements, ['/jagdrecht/ch?region=ZH']);
    assert.equal(s.requests.length, 0, 'No law text changes before the actual URL commit');
    assert.deepEqual(exam.profile, { country: 'CH', region: 'ZH' });
    s.route({ region: 'SG' });
    assert.deepEqual(exam.profile, { country: 'CH', region: 'ZH' }, 'Browsing another canton cannot change the exam target');
    assert.equal(s.replacements.length, 1);
  } finally { s.close(); }
});

test('Explicit law selections, including invalid selections, always outrank a saved exam target', () => {
  for (const region of ['SG', '', 'XX', ['SG', 'ZH']]) {
    const s = harness({ region }, null, { ready: true, profile: { country: 'CH', region: 'ZH' } });
    try { assert.equal(s.replacements.length, 0); assert.equal(s.requests.length, region === 'SG' ? 1 : 0); }
    finally { s.close(); }
  }
});

test('Profile hydration is separate from route readiness and never replaces an explicit other-country route', () => {
  const s = harness({}, { country: 'CH', region: 'SG' }, { ready: false, profile: null });
  try {
    assert.equal(s.replacements.length, 0);
    s.profile({ ready: true, profile: { country: 'DE', region: 'BY' } });
    assert.equal(s.replacements.length, 0, 'An explicit Swiss route must not become Bavaria or the legacy Swiss choice');
    assert.equal(s.requests.length, 0);
  } finally { s.close(); }
});

test('A saved exam target is read only for the initial missing selection, not reapplied after history or profile changes', () => {
  const s = harness({ region: 'SG' }, null, { ready: true, profile: { country: 'CH', region: 'ZH' } });
  try {
    s.route({});
    s.profile({ profile: { country: 'CH', region: 'SG' } });
    assert.equal(s.replacements.length, 0);
  } finally { s.close(); }
});

test('A late response from another canton is hidden and cannot replace the current learning region', async () => {
  const s = harness({ region: 'SG' });
  try {
    assert.equal(s.requests.length, 1);
    s.route({ region: 'ZH' }); assert.equal(s.requests[0].signal.aborted, true);
    await s.respond(1, bundle('ZH')); assert.match(s.html(), /<strong>Zürich<\/strong>/);
    await s.respond(0, bundle('SG')); assert.match(s.html(), /<strong>Zürich<\/strong>/); assert.doesNotMatch(s.html(), /<strong>St\. Gallen<\/strong>/);
    s.route({ region: 'SG' }); assert.match(s.html(), /werden geladen/); assert.doesNotMatch(s.html(), /<strong>Zürich<\/strong>/);
  } finally { s.close(); }
});

test('Filtering the lower-menu choices cannot erase the legal text already selected for reading', async () => {
  const s = harness({ region: 'SG', thema: 'pruefung', artikel: norm.id });
  try {
    await s.respond(0, bundle());
    const focused = s.focusCount;
    s.search('Kein Treffer fuer diesen Suchbegriff');
    assert.match(s.html(), /Synthetic reviewed explanation/);
    assert.doesNotMatch(s.html(), /Kein Treffer in dieser Auswahl/);
    assert.match(s.menuHtml(), /Kein Treffer\. Ändere deinen Suchbegriff/);
    assert.equal(s.focusCount, focused, 'Typing in a filter does not interrupt reading');
  } finally { s.close(); }
});

test('A remembered canton restores only an empty choice and never overrides an explicit region or country', () => {
  for (const [query, saved, expected] of [[{}, { country: 'CH', region: 'SG' }, 1], [{ region: 'ZH' }, { country: 'CH', region: 'SG' }, 0],
    [{}, { country: 'DE', region: 'BY' }, 0], [{}, { country: 'CH', region: 'XX' }, 0]]) {
    const s = harness(query, saved);
    try { assert.equal(s.replacements.length, expected); if (expected) assert.equal(s.replacements[0], '/jagdrecht/ch?region=SG'); } finally { s.close(); }
  }
});

test('Topic selection lives in the lower menu while the page shows only the chosen norm and its exact excerpt citation', async () => {
  const s = harness({ region: 'SG' });
  try {
    await s.respond(0, bundle());
    const link = nodes(s.tree, node => node.props?.href === '/jagdrecht/ch?region=SG&thema=pruefung')[0];
    link.props.onClick({ button: 0 });
    s.route({ region: 'SG', thema: 'pruefung' });
    await new Promise(resolve => setTimeout(resolve, 1));
    assert.ok(s.menuOpenCalls.includes('regional-law-topics'));
    assert.equal(s.focusCount, 0); assert.equal(s.scrollCount, 0);
    assert.doesNotMatch(s.html(), /<select|type="search"|aria-label="Rechtsthemen"|aria-label="Gesetzesstellen"/);
    assert.match(s.menuHtml(), /Aktuelle Auswahl/); assert.doesNotMatch(s.menuHtml(), /<select/);
    s.route({ region: 'SG', thema: 'pruefung', artikel: norm.id });
    assert.match(s.html(), /Art\. 2 Abs\. 1/); assert.match(s.html(), /Synthetic reviewed explanation/);
    assert.equal((s.html().match(/<article/g) || []).length, 1); assert.equal(s.requests.length, 1, 'Topic and reading form changes reuse the selected region response.');
    s.route({ region: 'SG', thema: 'pruefung', artikel: 'foreign' }); assert.match(s.html(), /gehört nicht zur aktuellen Auswahl/); assert.doesNotMatch(s.html(), /Synthetic reviewed explanation/);
  } finally { s.close(); }
});

test('An original-only norm stays clearly distinct from released learning explanations', async () => {
  const s = harness({ region: 'SG', thema: 'pruefung', artikel: norm.id });
  try {
    const value = bundle(); value.articles[0] = { ...norm, learningReviewed: false, summary: '' }; value.questions = [];
    await s.respond(0, value);
    assert.match(s.html(), /ergänzende Abgleich.*noch offen/); assert.doesNotMatch(s.html(), /Verständlich erklärt|Lerninhalt abgeglichen/);
    assert.match(s.html(), /Synthetic official text/); assert.match(s.html(), /Amtlichen Wortlaut eingesehen/);
  } finally { s.close(); }
});

test('Expired access offers a safe login return and malformed region responses do not show foreign content', async () => {
  const s = harness({ region: 'SG', ansicht: 'uebung' });
  try {
    await s.respond(0, { message: 'Anmeldung erforderlich' }, 401);
    assert.match(s.html(), /\/login\?next=%2Fjagdrecht%2Fch%3Fregion%3DSG%26ansicht%3Duebung/);
    s.route({ region: 'ZH', ansicht: 'uebung' }); await s.respond(1, bundle('SG'));
    assert.match(s.html(), /Antwort gehört nicht zur gewählten Lernregion/); assert.doesNotMatch(s.html(), /data-practice/);
  } finally { s.close(); }
});

test('Originals view labels a sample as a sample, separates requirements and does not display authored practice as official material', async () => {
  const s=harness({region:'SG',ansicht:'originale'});
  try {
    const value=bundle();value.region.examResources=[
      {title:'Synthetic official sample',publisher:'Synthetic authority',url:'https://example.invalid/sample',kind:'official-sample',reviewedOn:'2026-10-23',notes:'Only a sample.'},
      {title:'Synthetic requirements',publisher:'Synthetic authority',url:'https://example.invalid/rules',kind:'exam-rules',reviewedOn:'2026-10-23'},
    ];
    await s.respond(0,value);
    assert.match(s.html(),/Offizielles Muster \/ Beispiel/); assert.match(s.html(),/Anforderungen und zuständige Prüfungsstelle/);
    assert.doesNotMatch(s.html(),/data-practice|Synthetic reviewed explanation|Rechtsfragen zum Nachlesen/);
    assert.ok(s.html().includes('href="https://example.invalid/sample"'));
  } finally {s.close();}
});

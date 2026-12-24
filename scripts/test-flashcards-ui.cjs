// UI/persistence checks only; the existing card source content is reviewed separately.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const pr = createRequire(path.join(root, 'package.json'));
const swc = pr('next/dist/build/swc');
const React = pr('react');
const { renderToStaticMarkup } = pr('react-dom/server');
const css = new Proxy({}, { get: (_, key) => String(key) });
const source = [{ label: 'Belegte Ausgangslektion', url: 'https://example.org/lesson' }, { label: 'Unabhängige Quelle', url: 'https://example.net/knowledge' }];
const cards = [
  { id: 'flash-photo-example', categoryId: 'wildkunde', categoryTitle: 'Wildkunde', moduleTitle: 'Wildarten erkennen', question: 'Welche Wildart zeigt dieses Foto?', answer: 'Beispielart', explanation: 'Dokumentiertes Motiv aus dem vorhandenen Bildnachweis.', sources: source, sourceScope: 'photo', reviewedOn: '2026-10-04', courseHref: '/wildkunde/beispiel', image: { src: '/wildkunde/nachweise-2026/example.jpg', width: 1280, height: 853, author: 'Fotograf', creditUrl: 'https://example.org/photo', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', alt: 'Tierfoto für diese Bestimmungskarte' } },
  { id: 'flash-example-two', categoryId: 'hundewesen', categoryTitle: 'Hundewesen', moduleTitle: 'Hunde verstehen', context: 'Hunde verstehen', lessonTitle: 'Vorhandene Lektion', question: 'Wie wird die nächste Frage sinnvoll beantwortet?', answer: 'Zweite Antwort', explanation: 'Zweite vorhandene Erklärung.', sources: source, sourceScope: 'lesson', reviewedOn: '2026-10-16', courseHref: '/kurse/beispiel-hunde#lektion-eins' },
  { id: 'flash-example-three', categoryId: 'wildkunde', categoryTitle: 'Wildkunde', moduleTitle: 'Wildwissen', question: 'Was gehört zum dritten Beispiel?', answer: 'Dritte Antwort', explanation: 'Dritte vorhandene Erklärung.', sources: source, sourceScope: 'course', reviewedOn: '2026-10-16', courseHref: '/kurse/beispiel-wild#lektion-eins' },
];
const categories = [{ id: 'wildkunde', title: 'Wildkunde', count: 2 }, { id: 'hundewesen', title: 'Hundewesen', count: 1 }];
function load(relative, overrides = {}, cache = new Map()) {
  const filename = path.join(root, relative);
  if (cache.has(filename)) return cache.get(filename);
  if (filename.endsWith('.json')) return JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
  const mod = { exports: {} };
  cache.set(filename, mod.exports);
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename, disableNextSsg: true, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  function req(id) {
    if (Object.hasOwn(overrides, id)) return overrides[id];
    if (id === 'next/router') return { useRouter: () => ({ query: {}, isReady: true }) };
    if (id === 'next/link') return ({ href, children, ...props }) => React.createElement('a', { href: typeof href === 'string' ? href : href.pathname + (Object.keys(href.query || {}).length ? '?' + new URLSearchParams(href.query) : ''), ...props }, children);
    if (id === 'next/head') return ({ children }) => children;
    if (id.endsWith('.module.css')) return { __esModule: true, default: css };
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), path.extname(id) ? id : id + '.js')), overrides, cache);
    return pr(id);
  }
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  return mod.exports;
}
function words(node) { if (node == null || typeof node === 'boolean') return ''; if (Array.isArray(node)) return node.map(words).join(' '); return typeof node === 'object' ? words(node.props?.children) : String(node); }
function find(node, predicate) { if (Array.isArray(node)) { for (const child of node) { const result = find(child, predicate); if (result) return result; } return null; } if (!node || typeof node !== 'object') return null; return predicate(node) ? node : find(node.props?.children, predicate); }
function engine() {
  const slots = []; let cursor = 0; let effects = [];
  return {
    hooks: { ...React,
      useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; }]; },
      useRef(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: { current: initial } }; return slots[i].value; },
      useMemo(callback, deps) { const i = cursor++; const prev = slots[i]; if (!prev || !deps || deps.some((value, j) => value !== prev.deps?.[j])) slots[i] = { deps, value: callback() }; return slots[i].value; },
      useEffect(callback, deps) { const i = cursor++; const prev = slots[i]; if (!prev || !deps || deps.some((value, j) => value !== prev.deps?.[j])) { slots[i] = { deps, cleanup: prev?.cleanup }; effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = callback(); }); } },
    }, render(fn) { cursor = 0; return fn(); }, flush() { const pending = effects; effects = []; pending.forEach(fn => fn()); }, unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}
function setup({ stored = null, blocked = false, query = { kategorie: 'all' }, studyCards = cards } = {}) {
  const e = engine(); let value = stored; let writes = 0;
  const previousWindow = global.window; const originalNow = Date.now; let tick = 0;
  Date.now = () => 1792137600000 + tick++;
  const initial = new URL('/lernen/lernkarten?' + new URLSearchParams(query), 'https://jagdlatein.de');
  global.window = { location: { pathname: initial.pathname, search: initial.search, hash: initial.hash }, localStorage: { getItem() { if (blocked) throw new Error('blocked'); return value; }, setItem(key, next) { if (blocked) throw new Error('blocked'); writes++; value = next; } }, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {}, requestAnimationFrame(fn) { fn(); }, scrollTo() {} };
  const router = { query: { ...query }, isReady: true, asPath: initial.pathname + initial.search };
  const commit = href => { const url = new URL(href, 'https://jagdlatein.de'); router.asPath = url.pathname + url.search + url.hash; router.query = Object.fromEntries(url.searchParams); Object.assign(window.location, { pathname: url.pathname, search: url.search, hash: url.hash }); return Promise.resolve(true); };
  router.push = commit; router.replace = commit;
  const Component = load('components/LearningFlashcards.js', { react: e.hooks, 'next/router': { useRouter: () => router } }).default;
  let tree;
  const render = () => { tree = e.render(() => Component({ cards: studyCards, categories })); };
  render();
  return { get tree() { return tree; }, get saved() { return value; }, get writes() { return writes; }, render,
    flush() { e.flush(); render(); },
    async settle() { for (let i = 0; i < 5; i++) { e.flush(); render(); for (let j = 0; j < 8; j++) await Promise.resolve(); } },
    async applySearch() { find(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} }); render(); await this.settle(); },
    button(label) { const node = find(tree, item => item.type === 'button' && words(item).trim() === label); assert.ok(node, label); return node; },
    click(label) { const button = this.button(label); assert.ok(!button.props.disabled, label); button.props.onClick(); render(); },
    cleanup() { e.unmount(); global.window = previousWindow; Date.now = originalNow; },
  };
}

test('SSR shows the question and photo attribution while withholding the answer and content sources', () => {
  const Component = load('components/LearningFlashcards.js', { 'next/router': { useRouter: () => ({ query: { kategorie: 'all' }, isReady: true }) } }).default;
  const html = renderToStaticMarkup(React.createElement(Component, { cards, categories }));
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.match(html, /Welche Wildart zeigt dieses Foto/);
  assert.match(html, /Tierfoto für diese Bestimmungskarte/);
  assert.match(html, /Fotograf/);
  assert.match(html, /aria-expanded="false" aria-controls="lernkarten-antwort">Antwort zeigen/);
  assert.match(html, /<div id="lernkarten-antwort" hidden=""><\/div>/);
  assert.match(html, /Bildnachweis/);
  assert.doesNotMatch(html, /Beispielart|Dokumentiertes Motiv aus dem vorhandenen Bildnachweis|Artenporträt|https:\/\/example.org\/lesson/);
  assert.doesNotMatch(html, /Zweite Antwort|Dritte Antwort|Freiwillige Selbsteinschätzung/);
  assert.match(html, /Weiter ohne Bewertung/);
  assert.match(html, /nur in diesem Browser auf diesem Gerät/);
  assert.doesNotMatch(html, /lernkarten-drucken|PDF-Starterset/, 'Export navigation belongs to the lower main menu');
});

test('Seeing and browsing cards does not rate them or write learning progress', async () => {
  const s = setup();
  try {
    assert.doesNotMatch(words(s.tree), /Beispielart/);
    s.click('Antwort zeigen');
    assert.match(words(s.tree), /Beispielart/);
    assert.equal(s.button('Gewusst').props.disabled, true);
    s.button('Gewusst').props.onClick(); s.render();
    s.flush(); s.flush();
    const writes = s.writes;
    const stale = s.button('Weiter ohne Bewertung');
    s.click('Antwort ausblenden');
    const staleReveal = s.button('Antwort zeigen');
    s.click('Weiter ohne Bewertung');
    await s.settle();
    assert.match(words(s.tree), /Wie wird die nächste Frage/);
    assert.doesNotMatch(words(s.tree), /Zweite Antwort|Zweite vorhandene Erklärung|Hunde verstehen|Vorhandene Lektion/);
    stale.props.onClick(); s.render();
    staleReveal.props.onClick(); s.render();
    assert.match(words(s.tree), /Wie wird die nächste Frage/);
    assert.doesNotMatch(words(s.tree), /Zweite Antwort|Beispielart/);
    s.click('Weiter ohne Bewertung');
    await s.settle();
    assert.match(words(s.tree), /Was gehört zum dritten Beispiel/);
    assert.doesNotMatch(words(s.tree), /Dritte Antwort/);
    s.click('Weiter ohne Bewertung');
    await s.settle();
    assert.match(words(s.tree), /Welche Wildart zeigt dieses Foto/);
    assert.doesNotMatch(words(s.tree), /Beispielart/);
    s.flush();
    assert.doesNotMatch(words(s.tree), /in dieser Sitzung bewertet/);
    assert.deepEqual(JSON.parse(s.saved).cards, {});
    assert.equal(s.writes, writes, 'browsing does not persist a new review state');
  } finally { s.cleanup(); }
});

test('Both card changes focus the committed question and return the whole page to the top', async () => {
  const s = setup();
  const frames = [], actions = [];
  global.window.requestAnimationFrame = callback => frames.push(callback);
  global.window.scrollTo = options => actions.push(['page', 'scroll', options]);
  const attachHeading = label => {
    find(s.tree, node => node.type === 'h2' && node.props.id === 'lernkarten-frage').props.ref.current = {
      focus(options) { actions.push([label, 'focus', options]); },
      scrollIntoView(options) { actions.push([label, 'scroll', options]); },
    };
  };
  try {
    s.flush();
    attachHeading('first');
    s.click('Weiter ohne Bewertung');
    attachHeading('second');
    await s.settle();
    assert.equal(frames.length, 1);
    frames.shift()();
    s.click('Antwort zeigen');
    s.click('Gewusst');
    attachHeading('third');
    await s.settle();
    assert.equal(frames.length, 1);
    frames.shift()();
    assert.deepEqual(actions, [
      ['second', 'focus', { preventScroll: true }],
      ['page', 'scroll', { left: 0, top: 0, behavior: 'instant' }],
      ['page', 'scroll', { left: 0, top: 0, behavior: 'instant' }],
      ['third', 'focus', { preventScroll: true }],
      ['page', 'scroll', { left: 0, top: 0, behavior: 'instant' }],
      ['page', 'scroll', { left: 0, top: 0, behavior: 'instant' }],
    ]);
    assert.match(words(s.tree), /Was gehört zum dritten Beispiel/);
    assert.doesNotMatch(words(s.tree), /Dritte Antwort/);
    s.flush();
    assert.deepEqual(Object.keys(JSON.parse(s.saved).cards), ['flash-example-two']);
  } finally { s.cleanup(); }
});

test('Visible answers retain the correct source scope and an explicit rating persists locally', async () => {
  const s = setup();
  try {
    s.flush();
    s.click('Antwort zeigen');
    assert.equal(s.button('Antwort ausblenden').props['aria-expanded'], true);
    assert.match(words(s.tree), /Beispielart/);
    assert.match(words(s.tree), /Bildnachweis und Artenporträt/);
    assert.match(words(s.tree), /Bildnachweis geprüft/);
    const sourcePanel = find(s.tree, node => node.type === 'details' && node.props.className === 'sources');
    assert.ok(sourcePanel && !sourcePanel.props.open);
    assert.equal(find(sourcePanel, node => node.props?.className === 'answer'), null, 'The learning answer never requires opening sources');
    assert.ok(find(s.tree, node => node.props?.className === 'courseLink'), 'The full existing lesson remains directly reachable');
    const stale = s.button('Gewusst');
    s.click('Antwort ausblenden');
    stale.props.onClick(); s.render();
    assert.doesNotMatch(words(s.tree), /Beispielart|in dieser Sitzung bewertet/);
    s.click('Antwort zeigen');
    s.click('Gewusst');
    await s.settle();
    assert.match(words(s.tree), /Wie wird die nächste Frage/);
    assert.doesNotMatch(words(s.tree), /Zweite Antwort|Hunde verstehen|Vorhandene Lektion/);
    s.click('Antwort zeigen');
    assert.match(words(s.tree), /Hunde verstehen/);
    assert.match(words(s.tree), /Vorhandene Lektion/);
    assert.match(words(s.tree), /Zweite Antwort/);
    assert.match(words(s.tree), /Zweite vorhandene Erklärung/);
    assert.match(words(s.tree), /Quellen der Ausgangslektion/);
    assert.match(words(s.tree), /Stand der Ausgangslektion/);
    stale.props.onClick(); s.render();
    assert.match(words(s.tree), /1 in dieser Sitzung bewertet/);
    s.flush();
    const stored = JSON.parse(s.saved);
    assert.equal(stored.cards['flash-photo-example'].rating, 'known');
    assert.equal(stored.cards['flash-photo-example'].intervalDays, 1);
    assert.equal(Object.keys(stored.cards).length, 1);
    assert.ok(s.writes > 0);
  } finally { s.cleanup(); }
});

test('A card with options checks a single answer, focuses feedback and records only the explicit rating', async () => {
  const studyCards = [
    { ...cards[0], choices: ['Andere Art', 'Beispielart', 'Dritte Art'] },
    { ...cards[1], answer: 'A/a.', choices: ['A/a.', 'A/A.', 'a/a.'] },
    { ...cards[2], answer: 'Ein einzelnes A', choices: ['Ein einzelnes a', 'Ein einzelnes A'] },
  ];
  const s = setup({ studyCards });
  try {
    s.flush(); s.flush();
    const writes = s.writes;
    const group = () => find(s.tree, node => node.props?.['aria-label'] === 'Antwort wählen');
    const optionOrder = group().props.children.map(option => words(option).trim());
    const { answerOrder } = load('lib/answer-order.js');
    assert.deepEqual(optionOrder, answerOrder(studyCards[0].choices, studyCards[0].id).map(index => studyCards[0].choices[index]));
    assert.doesNotMatch(words(s.tree), /Richtige Antwort|Dokumentiertes Motiv|Gewusst/);
    const staleCorrect = s.button('Beispielart');
    s.click('Andere Art');
    const feedback = find(s.tree, node => node.type === 'h3' && node.props?.className === 'feedbackTitle');
    let focused = 0;
    feedback.props.ref.current = { focus() { focused++; } };
    s.flush();
    assert.equal(focused, 1);
    assert.match(words(s.tree), /Das ist noch nicht richtig/);
    assert.match(words(s.tree), /Dokumentiertes Motiv/);
    assert.match(words(group()), /Richtige Antwort/);
    assert.match(words(group()), /Deine Antwort/);
    assert.equal(group().props.children.find(option => option.key === 'Andere Art').props['aria-pressed'], true);
    assert.ok(group().props.children.every(option => option.props.disabled));
    staleCorrect.props.onClick(); s.render();
    assert.match(words(s.tree), /Das ist noch nicht richtig/);
    assert.equal(s.writes, writes);
    s.click('Noch üben'); await s.settle();
    assert.equal(JSON.parse(s.saved).cards[studyCards[0].id].rating, 'again');
    assert.doesNotMatch(words(s.tree), /Richtige Antwort|Deine Antwort|Zweite vorhandene Erklärung/);
    staleCorrect.props.onClick(); s.render();
    assert.doesNotMatch(words(s.tree), /Richtige Antwort|Richtig beantwortet/);
    assert.deepEqual(new Set(group().props.children.map(option => option.key)), new Set(['A/a.', 'A/A.', 'a/a.']));
    s.click('A/a.');
    assert.match(words(s.tree), /Richtig beantwortet/);
    s.click('Weiter ohne Bewertung');
    await s.settle();
    s.click('Ein einzelnes a');
    assert.match(words(s.tree), /Das ist noch nicht richtig/);
    assert.equal(group().props.children.find(option => option.key === 'Ein einzelnes A').props['aria-pressed'], false);
  } finally { s.cleanup(); }
});

test('Flashcards guide the current action without giving away a solution or prompting a second answer', async () => {
  const s = setup({ studyCards: [{ ...cards[0], choices: ['Andere Art', 'Beispielart'] }, cards[1]] });
  try {
    await s.settle();
    const initialWrites = s.writes;
    assert.deepEqual(JSON.parse(s.saved).cards, {});
    const card = () => find(s.tree, node => node.type === 'article');
    assert.match(words(card()), /Antwort auswählen/);
    assert.doesNotMatch(words(card()), /Erst selbst überlegen|Richtige Antwort|Gewusst/);
    s.click('Andere Art');
    assert.doesNotMatch(words(card()), /Antwort auswählen/);
    assert.match(words(card()), /Richtige Antwort/);
    assert.ok(find(card(), node => node.props?.role === 'group' && node.props['aria-label'] === 'Freiwillige Selbsteinschätzung'));
    s.click('Weiter ohne Bewertung');
    await s.settle();
    assert.match(words(card()), /Erst selbst überlegen/);
    assert.doesNotMatch(words(card()), /Antwort auswählen|Zweite Antwort|Gewusst/);
    s.click('Antwort zeigen');
    assert.doesNotMatch(words(card()), /Erst selbst überlegen/);
    s.click('Antwort ausblenden');
    assert.match(words(card()), /Erst selbst überlegen/);
    assert.doesNotMatch(words(card()), /Zweite Antwort|Gewusst/);
    await s.settle();
    assert.equal(s.writes, initialWrites, 'Changing hints must not record an assessment');
    assert.deepEqual(JSON.parse(s.saved).cards, {});
  } finally { s.cleanup(); }
});

test('Options require a choice while malformed options retain the flashcard flow', async () => {
  const valid = { ...cards[0], choices: ['Andere Art', 'Beispielart'] };
  const duplicate = { ...cards[1], choices: ['Zweite Antwort', ' Zweite Antwort ', 'Andere Antwort'] };
  const s = setup({ studyCards: [valid, duplicate] });
  try {
    s.flush();
    assert.equal(find(s.tree, node => node.type === 'button' && words(node).trim() === 'Antwort zeigen'), null);
    assert.doesNotMatch(words(s.tree), /Auflösung|Richtige Antwort|Gewusst|Freiwillige Selbsteinschätzung/);
    s.click('Beispielart');
    assert.match(words(s.tree), /Richtig beantwortet|Richtige Antwort/);
    assert.doesNotMatch(words(s.tree), /Auflösung|Das ist noch nicht richtig|Deine Antwort/);
    s.click('Weiter ohne Bewertung');
    await s.settle();
    assert.equal(find(s.tree, node => node.props?.['aria-label'] === 'Antwort wählen'), null);
    assert.doesNotMatch(words(s.tree), /Zweite Antwort|Zweite vorhandene Erklärung/);
    s.click('Antwort zeigen');
    assert.match(words(s.tree), /Zweite Antwort/);
    s.click('Antwort ausblenden');
    assert.doesNotMatch(words(s.tree), /Zweite Antwort/);
  } finally { s.cleanup(); }
});

test('Noch üben moves the card after the remaining cards and known cards leave the pending round', async () => {
  const s = setup();
  try {
    s.flush(); s.click('Antwort zeigen'); s.click('Noch üben'); await s.settle();
    assert.match(words(s.tree), /Wie wird die nächste Frage/);
    s.click('Antwort zeigen'); s.click('Gewusst'); await s.settle();
    assert.match(words(s.tree), /Was gehört zum dritten Beispiel/);
    s.click('Antwort zeigen'); s.click('Gewusst'); await s.settle();
    assert.match(words(s.tree), /Welche Wildart zeigt dieses Foto/);
    assert.doesNotMatch(words(s.tree), /Beispielart/);
    s.click('Antwort zeigen'); s.click('Gewusst'); await s.settle();
    assert.match(words(s.tree), /Für jetzt ist deine Auswahl wiederholt/);
    assert.match(words(s.tree), /Selbsteinschätzung/);
  } finally { s.cleanup(); }
});

test('Filter changes reject previous-card handlers and keep committed search/category on the print link', async () => {
  const s = setup();
  try {
    s.flush(); s.click('Antwort zeigen'); const stale = s.button('Gewusst'); const staleNext = s.button('Weiter ohne Bewertung');
    find(s.tree, node => node.type === 'button' && words(node).includes('Auswahl ändern')).props.onClick(); s.render();
    const directory = find(s.tree, node => node.type?.name === 'PracticeDirectory');
    find(directory.type(directory.props), node => node.props?.['data-practice-value'] === 'hundewesen').props.onClick(); s.render();
    stale.props.onClick(); s.render();
    staleNext.props.onClick(); s.render();
    await s.settle();
    assert.match(words(s.tree), /Wie wird die nächste Frage/);
    assert.doesNotMatch(words(s.tree), /Zweite Antwort/);
    assert.doesNotMatch(words(s.tree), /in dieser Sitzung bewertet/);
    const input = find(s.tree, node => node.type === 'input' && node.props.type === 'search');
    input.props.onChange({ target: { value: 'nächste' } }); s.render();
    await s.applySearch();
    const link = find(s.tree, node => node.props?.href?.pathname === '/lernen/lernkarten-drucken');
    assert.deepEqual(link.props.href.query, { kategorie: 'hundewesen', q: 'nächste', karte: cards[1].id });
  } finally { s.cleanup(); }
});

test('Stored local ratings survive a new session, and blocked storage remains usable', () => {
  const review = load('lib/flashcard-review.js');
  const state = review.rateFlashcardReview(null, cards[0].id, 'known', 1792137600000);
  const s = setup({ stored: JSON.stringify(state), query: { kategorie: 'hundewesen' } });
  try { s.flush(); assert.match(words(s.tree), /Wie wird die nächste Frage/); assert.doesNotMatch(words(s.tree), /Welche Wildart/); } finally { s.cleanup(); }
  const blocked = setup({ blocked: true });
  try { blocked.flush(); blocked.click('Antwort zeigen'); blocked.click('Gewusst'); assert.match(words(blocked.tree), /nur für diese geöffnete Sitzung/); assert.equal(blocked.writes, 0); } finally { blocked.cleanup(); }
});

test('Print view keeps compact numbered source references and lists every full URL once in an appendix', () => {
  const printModule = load('pages/lernen/lernkarten-drucken.js', { '../../lib/learning-flashcards': { getFlashcardExport: () => ({ cards, categories }) } });
  const Page = printModule.default;
  const html = renderToStaticMarkup(React.createElement(Page, { cards, categories }));
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.match(html, /einseitig drucken/);
  assert.match(html, /Mittellinie falten/);
  assert.match(html, /Beispielart/);
  assert.match(html, /Hunde verstehen · Vorhandene Lektion/);
  assert.match(html, /https:\/\/example.org\/lesson/);
  assert.match(html, /Links im Quellenverzeichnis/);
  assert.doesNotMatch(html, /Digital wiederholen|Starterset als PDF/, 'The print preview has no upper navigation');
  assert.match(html, /Quellenverzeichnis/);
  const { sourceList, sourceByUrl } = printModule.getPrintSourceIndex(cards);
  assert.equal(sourceList.length, new Set(sourceList.map(item => item.url)).size);
  for (const { url } of sourceList) {
    const ref = sourceByUrl.get(url).id;
    assert.match(html, new RegExp(`href="#lernkarten-quelle-${ref}"`));
    assert.match(html, new RegExp(`id="lernkarten-quelle-${ref}"`));
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.equal((html.match(new RegExp(`class="appendixUrl"[^>]*>${escaped}<`, 'g')) || []).length, 1);
  }
  const cardHtml = html.slice(html.indexOf('class="printList"'), html.indexOf('class="sourceAppendix"'));
  assert.doesNotMatch(cardHtml, /https:\/\/example.org\/lesson/);
  assert.equal((html.match(/id="lernkarten-quelle-\d+"/g) || []).length, sourceList.length);
  assert.match(html, /Bildnachweis geprüft/);
  assert.match(html, /Stand der Ausgangslektion/);
  assert.doesNotMatch(html, /Inhaltlich geprüft/);
  assert.match(html, /Quelle|Quellen/);
  const cssText = fs.readFileSync(path.join(root, 'styles/LearningFlashcards.module.css'), 'utf8');
  assert.match(cssText, /@page\s*\{\s*size:\s*A4 portrait/);
  assert.match(cssText, /break-inside:\s*avoid/);
  assert.match(cssText, /object-fit:\s*contain/);
  assert.match(cssText, /Seitennavigation/);
});

test('Flashcard export and selection links are owned by the existing page-menu outlet', () => {
  const s = setup();
  try {
    const menu = find(s.tree, node => node.props?.title === 'Lernkarten drucken und speichern');
    assert.ok(menu, 'The print/export choices remain available in the lower menu');
    assert.ok(find(menu, node => node.props?.href?.pathname === '/lernen/lernkarten-drucken'));
    assert.ok(find(menu, node => node.type === 'a' && node.props.download === true));
    const { FlashcardSelectionNotice } = load('components/LearningFlashcards.js');
    const notice = FlashcardSelectionNotice({ selection: { title: 'Gewählte Lektion', returnHref: '/kurse/beispiel#lektion' } });
    const selectionMenu = find(notice, node => node.props?.title === 'Lernkartenauswahl');
    assert.ok(find(selectionMenu, node => node.props?.href === '/kurse/beispiel#lektion'));
    assert.ok(find(selectionMenu, node => node.props?.href === '/lernen/lernkarten?kategorie=all'));
  } finally { s.cleanup(); }
});

test('Packed print props retain a changed category and search across repeated renders/effects', () => {
  const e = engine();
  const { packFlashcards } = load('lib/flashcard-payload.js');
  const deck = packFlashcards({ version: 1, title: 'Testdeck', cards, categories });
  const Page = load('pages/lernen/lernkarten-drucken.js', {
    react: e.hooks,
    'next/router': { useRouter: () => ({ query: {}, isReady: true }) },
    '../../lib/learning-flashcards': { getFlashcardExport: () => ({ cards, categories }) },
  }).default;
  let tree;
  const render = () => { tree = e.render(() => Page({ deck })); };
  const settle = () => { render(); e.flush(); render(); e.flush(); render(); };
  try {
    settle();
    const change = () => find(tree, node => node.type === 'button' && words(node).includes('Auswahl ändern'));
    change().props.onClick(); settle();
    const directory = find(tree, node => node.type?.name === 'PracticeDirectory');
    find(directory.type(directory.props), node => node.props?.['data-practice-value'] === 'hundewesen').props.onClick();
    settle();
    assert.equal(change().props.value, 'hundewesen');
    find(tree, node => node.type === 'input' && node.props.type === 'search').props.onChange({ target: { value: 'nächste' } });
    settle();
    assert.equal(change().props.value, 'hundewesen');
    assert.equal(find(tree, node => node.type === 'input' && node.props.type === 'search').props.value, 'nächste');
    assert.match(words(tree), /1\s+Karte\s+drucken/);
    assert.match(words(tree), /Wie wird die nächste Frage/);
    assert.doesNotMatch(words(tree), /Welche Wildart zeigt dieses Foto/);
    const back = find(tree, node => node.props?.href?.pathname === '/lernen/lernkarten');
    assert.deepEqual(back.props.href.query, { kategorie: 'hundewesen', q: 'nächste' });
  } finally { e.unmount(); }
});

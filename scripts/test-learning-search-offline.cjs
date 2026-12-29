const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const requireProject = createRequire(path.join(root, 'package.json'));
const swc = requireProject('next/dist/build/swc');
function load(relative, overrides = {}, cache = new Map(), expose = '') {
  const filename = path.join(root, relative);
  if (filename.endsWith(".json")) return JSON.parse(fs.readFileSync(filename, "utf8"));
  if (cache.has(filename)) return cache.get(filename);
  const mod = { exports: {} }; cache.set(filename, mod.exports);
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename, jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2020', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  function requireLocal(id) { if (Object.hasOwn(overrides, id)) return overrides[id]; if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) }; if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), (path.extname(id) ? id : id + '.js'))), overrides, cache); return requireProject(id); }
  new Function('require', 'module', 'exports', code + expose)(requireLocal, mod, mod.exports); cache.set(filename, mod.exports); return mod.exports;
}
test('Search covers courses, species, terms and all tools; results contain summaries only', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const { learningExperiences } = load('lib/learning-experiences.js');
  const { learningToolCatalog } = load('lib/learning-tool-catalog.js');
  const expectedTools = new Set([...learningToolCatalog, ...learningExperiences].map(tool => tool.href));
  const tools = searchLearning({ type: 'tool' }); assert.equal(tools.total, expectedTools.size);
  const foundTools = new Set(Array.from({ length: tools.pages }, (_, index) => searchLearning({ type: 'tool', page: index + 1 }).results).flat().map(item => item.href));
  assert.deepEqual(foundTools, expectedTools);
  for (const [query, type] of [['Rehwild', 'course'], ['Rehwild', 'species'], ['Abschussplan', 'glossary'], ['Kühlkette', 'entry'], ['Ansitz', 'practice']]) assert.ok(searchLearning({ query, type }).total > 0, query + ':' + type);
  assert.deepEqual(searchLearning({ query: 'Münsterländer' }), searchLearning({ query: 'Muensterlaender' }));
  for (const item of searchLearning({ type: 'entry' }).results) { assert.ok(!('text' in item) && !('questions' in item) && !('correct' in item)); assert.ok(item.href.startsWith('/lernen/') || /^\/community\?fall=[a-z-]+#community-wochenfall$/.test(item.href)); }
  assert.equal(searchLearning({ query: 'zzznichtvorhanden' }).total, 0);
  assert.throws(() => searchLearning({ category: 'fake' })); assert.throws(() => searchLearning({ page: -1 }));
});
test('Search pagination preserves counts and country filters apply to legal courses', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const first = searchLearning({ type: 'course' }), second = searchLearning({ type: 'course', page: 2 });
  const detailedCount = load('lib/learning-curriculum.js').learningModules.length;
  const miniCount = load('lib/course-catalog.js').miniCourses.length;
  assert.equal(first.total, detailedCount + miniCount); assert.equal(first.results.length, 30); assert.equal(second.results.length, 30); assert.equal(first.total, second.total);
  assert.ok(!first.results.some(item => second.results.some(other => other.id === item.id)));
  const de = searchLearning({ category: 'jagdrecht', country: 'DE', type: 'course' });
  assert.ok(de.results.some(item => item.href === '/kurse/wissen-jagdrecht-de')); assert.ok(!de.results.some(item => item.href === '/kurse/wissen-jagdrecht-at'));
  assert.deepEqual(searchLearning({ category: 'wildkunde', country: 'DE' }), searchLearning({ category: 'wildkunde', country: 'CH' }));
});

test('Search recovers clear spelling mistakes without broadening a valid or unrelated query', () => {
  const { searchLearning } = load('lib/learning-search.js');
  for (const [query, expected, id] of [['Rehwidl', 'Rehwild', 'species:rehwild'], ['Drahthar', 'Drahthaar', 'breed:drahthaar'], ['Kühlkete', 'Kühlkette', 'course:wissen-wildbrethygiene']]) {
    const result = searchLearning({ query });
    assert.equal(result.suggestion, expected, query);
    assert.ok(result.results.some(item => item.id === id), query);
  }
  assert.equal(searchLearning({ query: 'Rehwild' }).suggestion, undefined);
  for (const query of ['zzznichtvorhanden', 'Gams Drahthaar', 'abc', 'xyzq']) {
    const result = searchLearning({ query }); assert.equal(result.total, 0, query); assert.equal(result.suggestion, undefined, query);
  }
  assert.ok(searchLearning({ query: 'Reh' }).results.some(item => item.id === 'species:rehwild'));
  assert.ok(searchLearning({ query: 'HEV' }).results.some(item => item.id === 'course:wissen-ausbau-hepatitis-e-2026'));
  assert.equal(searchLearning({ query: 'Rehwidl', category: 'hundewesen' }).total, 0, 'A spelling suggestion cannot escape category selection');
  assert.throws(() => searchLearning({ type: '__proto__' }), /Ungültige/);
});

test('Search opens each indexed hunting breed directly and recognises common alternate breed names', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const { dogBreeds } = load('lib/dog-compass.js');
  for (const breed of dogBreeds) {
    const match = searchLearning({ query: breed.name, category: 'hundewesen', type: 'entry' }).results.find(item => item.id === `breed:${breed.id}`);
    assert.ok(match, breed.name);
    const href = new URL(match.href, 'https://test.invalid');
    assert.equal(href.pathname, `/lernen/jagdhunde/${breed.id}`); assert.equal(href.search, ''); assert.equal(href.hash, '#rasse-erkennen');
  }
  assert.equal(searchLearning({ query: 'Dackel', category: 'hundewesen' }).results[0].id, 'breed:teckel');
  assert.ok(searchLearning({ query: 'Muensterlaender', type: 'entry' }).results.filter(item => item.id.startsWith('breed:')).length >= 2);
});

test('Course search shows the matching lesson passage and deep link, with quiz data absent from the search index', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const result = searchLearning({ query: 'Kühlkette', type: 'course' });
  const match = result.results.find(item => item.id === 'course:wissen-wildbrethygiene');
  assert.ok(match); assert.equal(match.href, '/kurse/wissen-wildbrethygiene#lesson-kuehlen');
  assert.equal(match.lessonTitle, 'Kühlung ist ein kontrollierter Prozess');
  assert.match(match.description, /Kühlkette/); assert.ok(match.description.length <= 260);
  const fixtures = [{ id: 'search-fixture', title: 'Fixture', description: 'Neutral', category: 'Wildkunde', countries: ['DE'], lessons: [{ id: 'safe', title: 'Sichere Lektion', paragraphs: ['Öffentlicher Lehrtext über Merkmale.'], takeaway: 'Merkmale prüfen.', exercise: 'Merkmale nennen.', questions: [{ q: 'SecretProbe', options: ['SecretProbe'], explain: 'SecretProbe' }] }], questions: [{ q: 'SecretProbe', correct: ['SecretProbe'] }] }];
  const isolated = load('lib/learning-search.js', { './learning-curriculum': { learningModules: fixtures }, './exam-transfer-goals-server': { getExamTransferGoals: () => [] } });
  assert.equal(isolated.searchLearning({ query: 'SecretProbe', type: 'course' }).total, 0, 'Only selected teaching fields are searchable');
});
test('Search API rejects unauthenticated and unpaid access and never caches account results', async () => {
  for (const [access, status] of [[null, 401], [{ paid: false }, 403], [{ paid: true }, 200]]) {
    const route = load('app/api/lernen/suche/route.js', { '../../../../lib/account-access': { getSignedAccountAccess: async () => access }, '../../../../lib/learning-search': { searchLearning: () => ({ results: [], total: 0 }) } });
    const response = await route.GET(new Request('https://jagdlatein.example/api/lernen/suche?q=test')); assert.equal(response.status, status); assert.match(response.headers.get('cache-control'), /no-store/);
  }
});
test('Every detailed course creates a valid offline pack; trials cap expiry and selection stays bounded', () => {
  process.env.JL_SESSION_SECRET = 'unit-test-offline-key-never-used-for-auth';
  const { createOfflinePack } = load('lib/offline-learning-server.js'); const { validateOfflinePack } = load('lib/offline-learning.js');
  const { learningModules } = load('lib/learning-curriculum.js'); const now = Date.now(); const access = { email: 'test@example.invalid', paidUntil: new Date(now + 3600000).toISOString() };
  const soundCount = load('lib/animal-sounds.js').animalSounds.length;
  for (const course of learningModules) { const pack = createOfflinePack({ courseIds: [course.id], sounds: true }, access, now); assert.ok(validateOfflinePack(pack, now), course.id); assert.equal(pack.expiresAt, now + 3600000); assert.equal(pack.sounds.length, soundCount); assert.ok(!JSON.stringify(pack).includes('test@example.invalid')); }
  const body = { courseIds: [learningModules[0].id], sounds: false }; const pack = createOfflinePack(body, access, now);
  const alpine = createOfflinePack({ courseIds: ['wissen-gams-steinbock'], sounds: false }, access, now); assert.deepEqual(alpine.photos.map(photo => photo.src), ['/wildkunde/nachweise-2026/gamswild.jpg', '/wildkunde/nachweise-2026/steinwild.jpg']);
  assert.equal(validateOfflinePack(pack, pack.expiresAt), false); assert.equal(validateOfflinePack({ ...pack, expiresAt: now + 8 * 86400000 }, now), false);
  assert.throws(() => createOfflinePack({ ...body, courseIds: Array(9).fill(learningModules[0].id) }, access, now)); assert.throws(() => createOfflinePack({ ...body, courseIds: ['fake'] }, access, now));
  assert.equal(validateOfflinePack({ ...pack, courses: [{ ...pack.courses[0], questions: [{ ...pack.courses[0].questions[0], correct: ['evil'] }] }] }, now), false);
  const recordings = createOfflinePack({ ...body, sounds: true }, access, now);
  assert.equal(validateOfflinePack({ ...recordings, sounds: [...recordings.sounds, recordings.sounds[0]] }, now), false);
  assert.equal(validateOfflinePack({ ...recordings, sounds: [{ ...recordings.sounds[0], src: '/lernen/stimmen/erfundene-datei.mp3' }] }, now), false);
});
test('Offline download requires same origin, active account and JSON without any writes', async () => {
  const route = load('app/api/lernen/offline/route.js', { '../../../../lib/account-access': { requirePaidAccount: async () => { throw Object.assign(new Error('Bitte anmelden.'), { status: 401 }); } }, '../../../../lib/offline-learning-server': { createOfflinePack: () => assert.fail('Unauthenticated pack created') } });
  const url = 'https://jagdlatein.example/api/lernen/offline';
  assert.equal((await route.POST(new Request(url, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' }))).status, 403);
  const response = await route.POST(new Request(url, { method: 'POST', headers: { origin: 'https://jagdlatein.example', 'content-type': 'application/json' }, body: '{}' })); assert.equal(response.status, 401); assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal((await route.GET(new Request(url))).status, 401);
});
test('Individually selected offline recordings retain linked licenses, origin and disclosed source processing', () => {
  process.env.JL_SESSION_SECRET = 'unit-test-offline-key-never-used-for-auth';
  const { createOfflinePack } = load('lib/offline-learning-server.js');
  const pack = createOfflinePack({ courseIds: ['wissen-gams-steinbock'], sounds: true }, { email: 'test@example.invalid', paidUntil: new Date(Date.now() + 3600000).toISOString() });
  const React = requireProject('react'); let stateIndex = 0; const slots = [];
  const hooks = { ...React, useState(initial) { const i = stateIndex++; if (!(i in slots)) slots[i] = i === 0 ? pack : typeof initial === 'function' ? initial() : initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; }, useEffect() {}, useRef(value) { return { current: value }; } };
  const OfflineLearning = load('components/OfflineLearning.js', { react: hooks, './LearningToolLayout': { __esModule: true, default: ({ children }) => children } }).default;
  const text = node => node == null || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(text).join('') : typeof node === 'object' ? text(node.props?.children) : String(node);
  function find(node, predicate) { if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean); if (!node || typeof node !== 'object') return null; return predicate(node) ? node : find(node.props?.children, predicate); }
  const render = () => { stateIndex = 0; return OfflineLearning({ courses: [] }); };
  const field = (tree, label) => find(find(tree, node => node.type === 'label' && text(node).startsWith(label)), node => node.type === 'select');
  let tree = render();
  assert.equal(find(tree, node => node.type === 'audio'), undefined);
  field(tree, 'Ansicht').props.onChange({ target: { value: 'stimmen' } }); tree = render();
  assert.equal(find(tree, node => node.type === 'audio'), undefined, 'Choosing a view does not start or preload a recording');
  for (const id of ['gams', 'murmeltier']) {
    const sound = pack.sounds.find(item => item.id === id); assert.ok(sound);
    field(tree, 'Stimme auswählen').props.onChange({ target: { value: id } }); tree = render();
    const audio = find(tree, node => node.type === 'audio');
    assert.equal(audio.props.src, sound.src); assert.equal(audio.props.preload, 'none'); assert.notEqual(audio.props.autoPlay, true);
    const html = requireProject('react-dom/server').renderToStaticMarkup(tree);
    assert.ok(html.includes(sound.licenseUrl), id + ' license link');
    assert.ok(html.includes(sound.sourceUrl.replaceAll('&', '&amp;')), id + ' recording source');
    assert.ok(html.includes(sound.recording.replaceAll('&', '&amp;')), id + ' recording context');
    assert.ok(html.includes(sound.modifications.replaceAll('&', '&amp;')), id + ' processing disclosure');
    if (id === 'murmeltier') assert.match(html, /Hintergrundgeräusche reduziert/);
  }
});
function offlineSupportHarness({ missing, saved = null } = {}) {
  const keys = ['window', 'navigator', 'indexedDB', 'caches', 'MessageChannel', 'document', 'fetch', 'setInterval', 'clearInterval'];
  const descriptors = Object.fromEntries(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const listeners = new Map();
  const events = { addEventListener(name, callback) { listeners.set(name, callback); }, removeEventListener(name) { listeners.delete(name); } };
  const globals = {
    window: { ...events, isSecureContext: true }, navigator: { onLine: true, serviceWorker: { register() {} } },
    indexedDB: { open() {} }, caches: { open() {} }, MessageChannel: function MessageChannel() {}, document: events,
    setInterval: () => 1, clearInterval() {},
  };
  if (missing === 'secure') globals.window.isSecureContext = false;
  else if (missing === 'worker') delete globals.navigator.serviceWorker;
  else if (missing && missing !== 'blockedCache') globals[missing] = undefined;
  const calls = { read: 0, fetch: 0, cache: 0, save: 0, remove: 0 };
  globals.fetch = async (_url, options) => { calls.fetch++; assert.equal(options.method, 'POST'); return { ok: true, json: async () => ({ pack: saved }) }; };
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  if (missing === 'blockedCache') Object.defineProperty(globalThis, 'caches', { configurable: true, get() { throw new Error('Storage disabled'); } });
  const React = requireProject('react'); let cursor = 0; const slots = []; let effects = [];
  const hooks = { ...React,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useEffect(callback) { effects.push(callback); },
  };
  const library = load('lib/offline-learning.js');
  const Component = load('components/OfflineLearning.js', {
    react: hooks, './LearningToolLayout': { __esModule: true, default: ({ children }) => children },
    '../lib/offline-learning': { ...library,
      async readOfflinePack() { calls.read++; return { pack: saved, expired: false, retiredPhotoPaths: [] }; },
      async prepareOfflineCache() { calls.cache++; }, async saveOfflinePack() { calls.save++; }, async clearOfflineLearning() { calls.remove++; },
    },
  }).default;
  const text = node => node == null || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(text).join('') : typeof node === 'object' ? text(node.props?.children) : String(node);
  function find(node, predicate) { if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean); if (!node || typeof node !== 'object') return null; return predicate(node) ? node : find(node.props?.children, predicate); }
  return { calls, listeners,
    render() { cursor = 0; effects = []; return Component({ courses: saved?.courses || [] }); },
    effect(index) { return effects[index](); },
    text, find, button(tree, title) { return find(tree, node => node.type === 'button' && text(node) === title); },
    restore() { for (const [key, descriptor] of Object.entries(descriptors)) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]; },
  };
}

function offlineSupportPack() {
  process.env.JL_SESSION_SECRET = 'unit-test-offline-key-never-used-for-auth';
  return load('lib/offline-learning-server.js').createOfflinePack({ courseIds: ['wissen-gams-steinbock'], sounds: false }, { email: 'test@example.invalid', paidUntil: new Date(Date.now() + 3600000).toISOString() });
}

test('Unsupported offline downloads explain the limitation before requesting a package on any device', async () => {
  for (const missing of ['secure', 'worker', 'indexedDB', 'caches', 'MessageChannel', 'blockedCache']) {
    const harness = offlineSupportHarness({ missing, saved: offlineSupportPack() });
    try {
      let tree = harness.render();
      assert.equal(harness.button(tree, 'Lernrucksack herunterladen').props.disabled, true, 'Disabled until the client capabilities are known');
      assert.match(harness.text(tree), /Offline-Downloads auf diesem Gerät prüfen/);
      harness.effect(0); await new Promise(resolve => setImmediate(resolve)); tree = harness.render();
      assert.match(harness.text(tree), /Neue Offline-Downloads sind in dieser Ansicht nicht verfügbar/, missing);
      const download = harness.button(tree, 'Auswahl neu herunterladen'); assert.equal(download.props.disabled, true, missing);
      assert.equal(download.props['aria-describedby'], 'offline-download-support');
      await download.props.onClick(); assert.equal(harness.calls.fetch, 0); assert.equal(harness.calls.cache, 0); assert.equal(harness.calls.save, 0);
    } finally { harness.restore(); }
  }
});

test('Supported browsers keep explicit offline downloads available without an installation requirement', async () => {
  const harness = offlineSupportHarness({ saved: offlineSupportPack() });
  try {
    harness.render(); harness.effect(0); await new Promise(resolve => setImmediate(resolve)); const tree = harness.render();
    const download = harness.button(tree, 'Auswahl neu herunterladen'); assert.equal(download.props.disabled, false);
    assert.doesNotMatch(harness.text(tree), /Neue Offline-Downloads sind in dieser Ansicht nicht verfügbar|Offline-Downloads auf diesem Gerät prüfen/);
    await download.props.onClick();
    assert.deepEqual(harness.calls, { read: 1, fetch: 1, cache: 1, save: 1, remove: 0 });
    assert.match(harness.text(harness.render()), /Dein Lernrucksack ist bereit/);
  } finally { harness.restore(); }
});

test('Missing download support preserves saved courses, expiry checks and explicit removal', async () => {
  const saved = offlineSupportPack(); const harness = offlineSupportHarness({ missing: 'worker', saved });
  try {
    harness.render(); harness.effect(0); await new Promise(resolve => setImmediate(resolve)); let tree = harness.render();
    assert.match(harness.text(tree), /Gespeicherte Kurse/);
    assert.ok(harness.find(tree, node => node.type === 'select' && node.props.value === saved.courses[0].id), 'The existing course viewer stays selectable');
    const remove = harness.button(tree, 'Downloads entfernen'); assert.equal(remove.props.disabled, false);
    const cleanup = harness.effect(1); saved.expiresAt = Date.now() - 1; harness.listeners.get('pageshow')(); cleanup();
    tree = harness.render(); assert.doesNotMatch(harness.text(tree), /Gespeicherte Kurse/); assert.match(harness.text(tree), /Der gespeicherte Zugang ist abgelaufen/);
    await harness.button(tree, 'Downloads entfernen').props.onClick(); assert.equal(harness.calls.remove, 1);
    assert.equal(harness.calls.fetch, 0); assert.equal(harness.calls.cache, 0); assert.equal(harness.calls.save, 0);
  } finally { harness.restore(); }
});

test('Offline legal questions follow the selected country; expired and double answers cannot change scores', () => {
  const React = requireProject('react'); let cursor = 0; const slots = [];
  // Mount the reader once so its live-round checks apply to the state harness.
  // Layout and focus effects run with real DOM refs in test-offline-feedback-lesson.
  let mount, unmount;
  const hooks = { ...React, useEffect(effect, deps) { if (deps?.length === 0) mount = effect; }, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], value => slots[i] = typeof value === 'function' ? value(slots[i]) : value]; }, useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; } };
  const { OfflineCourse } = load('components/OfflineLearning.js', { react: hooks, './LearningToolLayout': { default: () => null } }, new Map(), '\nexports.OfflineCourse = OfflineCourse;');
  const { learningModules } = load('lib/learning-curriculum.js'); const course = learningModules.find(item => item.category === 'Jagdrecht' && item.countries.length === 3);
  assert.ok(course, 'Known legal course fixture'); let expired = 0; let expiry = Date.now() + 60000;
  function render() {
    cursor = 0;
    const tree = OfflineCourse({ course, expiresAt: expiry, onExpired: () => expired++ });
    const heading = find(tree, node => node.props?.['data-offline-lesson-heading']);
    heading.props.ref.current = { isConnected: true };
    unmount ??= mount();
    return tree;
  }
  function find(node, predicate) { if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean); if (!node || typeof node !== 'object') return null; return predicate(node) ? node : find(node.props?.children, predicate); }
  const text = node => node == null || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(text).join('') : typeof node === 'object' ? text(node.props?.children) : String(node);
  let tree = render(); const country = find(tree, node => node.type === 'select' && node.props.value === 'DE'); assert.ok(country); assert.ok(text(tree).includes(course.countryNotes.DE));
  country.props.onChange({ target: { value: 'AT' } }); tree = render(); assert.ok(text(tree).includes(course.countryNotes.AT));
  const question = course.questions.find(item => item.countries.includes('AT')); assert.ok(text(tree).includes(question.q));
  const button = find(tree, node => node.type === 'button' && text(node) === question.answers[0].text); assert.ok(button); button.props.onClick(); button.props.onClick(); tree = render(); assert.ok(text(tree).includes(question.explain));
  assert.equal(slots[2].score, question.correct.includes(question.answers[0].id) ? 1 : 0);
  expiry = Date.now() - 1; tree = render(); const next = find(tree, node => node.type === 'button' && text(node) === 'Nächste Frage'); next.props.onClick(); assert.equal(expired, 1); assert.equal(slots[2].index, 0);
  unmount(); next.props.onClick(); assert.equal(expired, 1); assert.equal(slots[2].index, 0);
});
test('Offline worker excludes APIs/protected pages and supports cached audio byte ranges', async () => {
  const handlers = {}; const entries = new Map(); const cache = { match: async key => entries.get(key)?.clone(), put: async (key, response) => entries.set(key, response.clone()) };
  const context = { self: { location: { origin: 'https://jagdlatein.example' }, addEventListener: (name, fn) => handlers[name] = fn }, caches: { open: async () => cache }, URL, Response, Headers, Set, Array, fetch: async () => new Response('network') };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/lernen/offline-sw.js'), 'utf8'), context);
  for (const pathname of ['/api/auth/status', '/api/lernen/offline', '/lernen/wildkunde', '/konto', '/preise']) { let intercepted = false; handlers.fetch({ request: new Request('https://jagdlatein.example' + pathname), respondWith: () => intercepted = true }); assert.equal(intercepted, false, pathname); }
  entries.set('/lernen/stimmen/aufnahme-01.mp3', new Response(Uint8Array.from([1, 2, 3, 4, 5]), { headers: { 'Content-Type': 'audio/mpeg' } }));
  let result; handlers.fetch({ request: new Request('https://jagdlatein.example/lernen/stimmen/aufnahme-01.mp3', { headers: { range: 'bytes=1-3' } }), respondWith: promise => result = promise });
  const response = await result; assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), 'bytes 1-3/5'); assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [2, 3, 4]);
  let completion, message; handlers.message({ data: { type: 'PREPARE', assets: ['/konto'] }, source: { url: 'https://jagdlatein.example/lernen/offline-rucksack' }, ports: [{ postMessage: value => message = value }], waitUntil: promise => completion = promise }); await completion; assert.equal(message.ok, false); assert.match(message.message, /Unzulässige/);
});


test('All established learning shortcuts and legal country hubs are discoverable exactly once', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const { learningTools, legalLearningHubs, learningToolCatalog } = load('lib/learning-tool-catalog.js');
  const validCategories = new Set(load('lib/learning-categories.js').learningCategoryDetails.map(item => item.slug));
  assert.equal(learningTools.length, 13); assert.equal(legalLearningHubs.length, 3);
  assert.ok(searchLearning({ query: 'Prüfungsprofil', type: 'tool' }).results.some(item => item.href === '/lernen/pruefungsplan'));
  assert.equal(new Set(learningToolCatalog.map(item => item.href)).size, learningToolCatalog.length);
  for (const tool of learningToolCatalog) {
    const base = tool.href.split('?')[0];
    assert.ok(fs.existsSync(path.join(root, 'pages', base + '.js')) || fs.existsSync(path.join(root, 'pages', base, 'index.js')) || fs.existsSync(path.join(root, 'app', base, 'page.jsx')), tool.href);
    assert.ok(tool.categories.length && tool.categories.every(category => validCategories.has(category)), tool.href);
  }
  for (const [query, href] of [['Chatbot', '/lernen/jagdlatein-chat'], ['Quiz', '/quiz-app'], ['Rangliste', '/quiz-app/leaderboard'], ['Tagesquiz', '/tagesquiz'], ['Reviermoment', '/tagesquiz'], ['Fall des Tages', '/tagesquiz'], ['Ebook', '/ebook'], ['PDF', '/ebook'], ['Glossar', '/glossar'], ['Fotohelfer', '/fotohelfer'], ['Revierfoto', '/fotohelfer'], ['Spuren vergleichen', '/fotohelfer'], ['3D Kiefer', '/lernen/kiefer-3d'], ['Museumsscan', '/lernen/kiefer-3d'], ['Deutsches Jagdrecht', '/jagdrecht/de'], ['Österreichisches Jagdrecht', '/jagdrecht/at'], ['Schweizer Jagdrecht', '/jagdrecht/ch']]) {
    assert.ok(searchLearning({ query, type: 'tool' }).results.some(item => item.href === href), query);
  }
  const first = searchLearning({ type: 'tool' });
  const all = Array.from({ length: first.pages }, (_, index) => searchLearning({ type: 'tool', page: index + 1 }).results).flat();
  assert.equal(all.filter(item => item.href === '/wildkunde').length, 1, 'The atlas shortcut and atlas experience share one result');
  for (const query of ['Lernkarten', 'Karteikarten', 'Druckvorlage']) {
    const results = searchLearning({ query, type: 'tool' }).results;
    assert.equal(results.filter(item => item.href === '/lernen/lernkarten').length, 1, query);
  }
  assert.ok(!searchLearning({ query: 'Lernkarten', category: 'jagdrecht', type: 'tool' }).results.some(item => item.href === '/lernen/lernkarten'));
  for (const [country, href] of [['DE', '/jagdrecht/de'], ['AT', '/jagdrecht/at'], ['CH', '/jagdrecht/ch']]) {
    const results = searchLearning({ category: 'jagdrecht', country, type: 'tool' }).results;
    assert.ok(results.some(item => item.href === href));
    assert.ok(!results.some(item => legalLearningHubs.some(other => other.href === item.href && other.href !== href)));
  }
});

test('Practice exercises are found within their relevant learning categories without losing the practice index', () => {
  const { searchLearning } = load('lib/learning-search.js');
  const { practiceCatalog, practiceCategories } = load('lib/practice-catalog.js');
  const validCategories = new Set(load('lib/learning-categories.js').learningCategoryDetails.map(item => item.slug));
  assert.equal(Object.keys(practiceCategories).length, practiceCatalog.length);
  for (const [id, title] of practiceCatalog) {
    const categories = practiceCategories[id];
    assert.ok(categories && categories.includes('jagdpraxis') && categories.every(category => validCategories.has(category)), id);
    assert.equal(new Set(categories).size, categories.length, id);
    for (const category of categories) assert.ok(searchLearning({ query: title, type: 'practice', category }).results.some(item => item.href === `/jagdpraxis/${id}`), `${id}:${category}`);
  }
  for (const [query, category, href] of [['Waffenhandhabung', 'waffen-sicherheit', '/jagdpraxis/waffenhandhabung'], ['Krankes Wild', 'wildbret-gesundheit', '/jagdpraxis/krankeswild'], ['Nachsuche', 'hundewesen', '/jagdpraxis/nachsuche'], ['Optik', 'ausruestung-technik', '/jagdpraxis/optik'], ['Fährten', 'natur-revier', '/jagdpraxis/wildspuren']]) {
    assert.ok(searchLearning({ query, category, type: 'practice' }).results.some(item => item.href === href), `${query}:${category}`);
  }
});

test('Retired photo migration pairs replacement bytes and source records while preserving all learning and access data', () => {
  process.env.JL_SESSION_SECRET = 'unit-test-offline-key-never-used-for-auth';
  const { createOfflinePack } = load('lib/offline-learning-server.js');
  const { validateOfflinePack } = load('lib/offline-learning.js');
  const { normalizeOfflinePackPhotos, retiredOfflinePhotoReplacements } = load('lib/offline-photo-retirement.js');
  const reviewed = JSON.parse(fs.readFileSync(path.join(root, 'data/reviews/wildlife-photo-provenance-2026-10-04.json'), 'utf8')).assets;
  const expectedPaths = [...reviewed.map(photo => `/wildkunde/${path.posix.basename(photo.src)}`), '/marderhund.jpg'];
  assert.deepEqual(Object.keys(retiredOfflinePhotoReplacements).sort(), expectedPaths.sort());
  for (const photo of reviewed) {
    const replacement = retiredOfflinePhotoReplacements[`/wildkunde/${path.posix.basename(photo.src)}`];
    for (const key of ['src', 'credit', 'creditUrl', 'licenseUrl', 'author', 'license', 'sourcePage', 'sha256']) {
      const corrected = key === 'credit' && ['fasan','steinmarder','stockente'].includes(photo.slug) || key === 'author' && photo.slug === 'stockente';
      const expected = corrected ? load('lib/wildlife-photographs.js').wildlifePhotographs[photo.slug][key] : key === 'licenseUrl' ? photo[key].replace(/^http:/, 'https:') : photo[key];
      assert.equal(replacement[key], expected, `${photo.slug}:${key}`);
    }
  }
  assert.match(retiredOfflinePhotoReplacements['/wildkunde/stockente.jpg'].credit,/www\.avi-fauna\.info/);
  assert.match(retiredOfflinePhotoReplacements['/wildkunde/fasan.jpg'].credit,/gespiegelt.*aufgehellt/);
  assert.match(retiredOfflinePhotoReplacements['/wildkunde/steinmarder.jpg'].credit,/Focus-Stacking/);
  const current = createOfflinePack({ courseIds: ['wissen-gams-steinbock'], sounds: true }, { email: 'test@example.invalid', paidUntil: new Date(Date.now() + 3600000).toISOString() });
  const untouched = normalizeOfflinePackPhotos(current); assert.equal(untouched.pack, current); assert.deepEqual(untouched.retiredPhotoPaths, []);
  const legacy = { ...current, photos: [{ ...current.photos[0], src: '/wildkunde/gamswild.jpg', credit: 'Old photograph attribution', creditUrl: 'https://old.example.invalid/source', licenseUrl: 'https://old.example.invalid/license' }, current.photos[1]] };
  delete legacy.lessonPhotos; // Historical packs predate paragraph-bound explanation pictures.
  const original = JSON.stringify(legacy); assert.equal(validateOfflinePack(legacy), true);
  const result = normalizeOfflinePackPhotos(legacy);
  assert.equal(JSON.stringify(legacy), original, 'Migration must not mutate or persist the old pack');
  for (const key of Object.keys(legacy).filter(key => key !== 'photos')) assert.equal(result.pack[key], legacy[key], key);
  assert.equal(result.pack.photos[1], legacy.photos[1], 'A current photo remains unchanged');
  assert.equal(result.pack.photos[0].alt, 'Originalfotografie: Gämse', 'Old scene-specific alt text must not describe replacement bytes');
  assert.deepEqual(result.retiredPhotoPaths, ['/wildkunde/nachweise-2026/gamswild.jpg']);
  for (const [key, value] of Object.entries(retiredOfflinePhotoReplacements['/wildkunde/gamswild.jpg'])) assert.equal(result.pack.photos[0][key], value, key);
  assert.equal(JSON.stringify(result.pack).includes('old.example.invalid'), false);
  assert.equal(validateOfflinePack(result.pack), true);
  assert.equal(validateOfflinePack({ ...legacy, photos: [{ ...legacy.photos[0], src: '/wildkunde/unreviewed-photo.jpg' }] }), false);
  assert.equal(validateOfflinePack(result.pack, result.pack.expiresAt), false, 'Migration never renews access');
});

test('Reading an old saved pack normalizes photos without downloads, cache writes or IndexedDB writes', async () => {
  process.env.JL_SESSION_SECRET = 'unit-test-offline-key-never-used-for-auth';
  const { createOfflinePack } = load('lib/offline-learning-server.js');
  const { readOfflinePack } = load('lib/offline-learning.js');
  const current = createOfflinePack({ courseIds: ['wissen-gams-steinbock'], sounds: false }, { email: 'test@example.invalid', paidUntil: new Date(Date.now() + 3600000).toISOString() });
  const saved = { ...current, photos: [{ ...current.photos[0], src: '/wildkunde/gamswild.jpg', credit: 'Old attribution' }] };
  delete saved.lessonPhotos; // Preserve the actual old schema instead of a mismatched new picture map.
  const original = JSON.stringify(saved); const modes = [];
  const descriptors = Object.fromEntries(['indexedDB', 'fetch', 'caches'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  let closes = 0;
  try {
    globalThis.fetch = () => assert.fail('Reading a saved pack must not download anything');
    globalThis.caches = { open: () => assert.fail('Reading must not mutate or fetch cached media') };
    globalThis.indexedDB = { open() {
      const request = {};
      queueMicrotask(() => { request.result = { close() { closes++; }, transaction(name, mode) {
        assert.equal(name, 'packs'); modes.push(mode);
        const tx = { objectStore: () => ({ get(key) {
          assert.equal(key, 'current'); const result = {};
          queueMicrotask(() => { result.result = saved; result.onsuccess(); tx.oncomplete(); }); return result;
        } }) }; return tx;
      } }; request.onsuccess(); }); return request;
    } };
    const result = await readOfflinePack();
    assert.deepEqual(modes, ['readonly']); assert.equal(closes, 1);
    assert.equal(result.expired, false); assert.equal(result.pack.accountKey, saved.accountKey); assert.equal(result.pack.expiresAt, saved.expiresAt);
    assert.deepEqual(result.retiredPhotoPaths, ['/wildkunde/nachweise-2026/gamswild.jpg']);
    assert.equal(result.pack.photos[0].src, result.retiredPhotoPaths[0]); assert.equal(JSON.stringify(saved), original);
  } finally { for (const [key, descriptor] of Object.entries(descriptors)) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]; }
});

test('Migrated photos use only hash-matching existing replacement cache bytes and never fetch or cache old paths', async () => {
  const { readCachedRetiredPhoto } = load('lib/offline-learning.js');
  const src = '/wildkunde/nachweise-2026/gamswild.jpg';
  const bytes = fs.readFileSync(path.join(root, 'public', src)); let response = new Response(bytes, { headers: { 'Content-Type': 'image/jpeg' } });
  const matched = []; const descriptors = Object.fromEntries(['fetch', 'caches', 'crypto'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    globalThis.fetch = () => assert.fail('Migrated photos must not download automatically');
    Object.defineProperty(globalThis, 'crypto', { value: require('node:crypto').webcrypto, configurable: true });
    globalThis.caches = { async open(name) { assert.equal(name, 'jagdlatein-rucksack-v1'); return { async match(pathname) { matched.push(pathname); return response?.clone(); }, put: () => assert.fail('No automatic cache writes'), delete: () => assert.fail('No cache deletion during a read') }; } };
    const blob = await readCachedRetiredPhoto(src); assert.ok(blob instanceof Blob); assert.equal(blob.type, 'image/jpeg'); assert.deepEqual(Buffer.from(await blob.arrayBuffer()), bytes);
    response = new Response('unproven old bytes', { headers: { 'Content-Type': 'image/jpeg' } }); assert.equal(await readCachedRetiredPhoto(src), null);
    response = new Response(bytes, { headers: { 'Content-Type': 'text/html' } }); assert.equal(await readCachedRetiredPhoto(src), null);
    response = null; assert.equal(await readCachedRetiredPhoto(src), null);
    const count = matched.length;
    for (const path of ['/wildkunde/gamswild.jpg', '/marderhund.jpg', '/wildkunde/unreviewed-photo.jpg', '/api/account']) assert.equal(await readCachedRetiredPhoto(path), null);
    assert.equal(matched.length, count, 'Unlisted paths never reach the cache');
  } finally { for (const [key, descriptor] of Object.entries(descriptors)) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]; }
});

test('Offline migrated-photo placeholder omits the old image and attribution; current images keep their normal display', async () => {
  const React = requireProject('react'); const effects = []; let cachedUrl = null;
  const photo = load('lib/offline-photo-retirement.js').retiredOfflinePhotoReplacements['/wildkunde/gamswild.jpg'];
  let reads = 0; const revoked = [];
  const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
  const hooks = { ...React, useState() { return [cachedUrl, value => { cachedUrl = value; }]; }, useEffect(fn) { effects.push(fn); } };
  const { OfflinePhoto } = load('components/OfflineLearning.js', { react: hooks, '../lib/offline-learning': { async readCachedRetiredPhoto(src) { assert.equal(src, photo.src); reads++; return new Blob(['verified fixture']); } }, './LearningToolLayout': { default: () => null } }, new Map(), '\nexports.OfflinePhoto = OfflinePhoto;');
  const render = retired => requireProject('react-dom/server').renderToStaticMarkup(React.createElement(OfflinePhoto, { photo: { ...photo, alt: 'Gämse' }, retired }));
  try {
    URL.createObjectURL = () => 'blob:verified-replacement'; URL.revokeObjectURL = url => revoked.push(url);
    const pending = render(true); assert.match(pending, /Lade deine Auswahl mit Internetverbindung erneut herunter/); assert.equal(pending.includes('<img'), false); assert.equal(pending.includes(photo.credit), false); assert.equal(pending.includes(photo.src), false);
    const cleanup = effects.shift()(); await Promise.resolve(); await Promise.resolve();
    const available = render(true); assert.match(available, /src="blob:verified-replacement"/); assert.ok(available.includes(photo.credit)); assert.ok(available.includes(photo.creditUrl)); assert.equal(reads, 1); cleanup(); assert.deepEqual(revoked, ['blob:verified-replacement']);
    cachedUrl = null; const current = render(false); assert.ok(current.includes(`src="${photo.src}"`)); assert.ok(current.includes(photo.credit)); assert.equal(current.includes('Lade deine Auswahl'), false);
  } finally { URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke; }
});

test('Offline worker removes only the exact retired photos, preserves all other saved content and rejects their download', async () => {
  const handlers = {}; const deleted = []; let claims = 0; let network = 0;
  const entries = new Set(['/wildkunde/gamswild.jpg', '/marderhund.jpg', '/wildkunde/nachweise-2026/gamswild.jpg', '/lernen/stimmen/gams-01.mp3', '/lernen/offline-rucksack', '/_next/static/old-learning.js', '/wildkunde/unrelated.jpg']);
  const cache = { async delete(pathname) { deleted.push(pathname); return entries.delete(pathname); } };
  const context = { self: { location: { origin: 'https://jagdlatein.example' }, addEventListener: (name, fn) => handlers[name] = fn, clients: { async claim() { claims++; } } }, caches: { async open(name) { assert.equal(name, 'jagdlatein-rucksack-v1'); return cache; } }, URL, Response, Headers, Set, Array, fetch: async () => { network++; assert.fail('Retirement must not request media'); } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/lernen/offline-sw.js'), 'utf8'), context);
  let completion; handlers.activate({ waitUntil: promise => completion = promise }); await completion;
  const expected = Object.keys(load('lib/offline-photo-retirement.js').retiredOfflinePhotoReplacements);
  assert.deepEqual(deleted.sort(), expected.sort()); assert.equal(claims, 1); assert.equal(network, 0);
  assert.deepEqual([...entries].sort(), ['/wildkunde/nachweise-2026/gamswild.jpg', '/lernen/stimmen/gams-01.mp3', '/lernen/offline-rucksack', '/_next/static/old-learning.js', '/wildkunde/unrelated.jpg'].sort());
  for (const pathname of expected) {
    let intercepted = false; handlers.fetch({ request: new Request('https://jagdlatein.example' + pathname), respondWith: () => intercepted = true }); assert.equal(intercepted, false, pathname);
    let message; handlers.message({ data: { type: 'PREPARE', assets: [pathname] }, source: { url: 'https://jagdlatein.example/lernen/offline-rucksack' }, ports: [{ postMessage: value => message = value }], waitUntil: promise => completion = promise }); await completion;
    assert.equal(message.ok, false, pathname); assert.match(message.message, /Unzulässige/);
  }
  assert.equal(network, 0);
});

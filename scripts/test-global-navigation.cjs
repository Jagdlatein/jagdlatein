const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const requireProject = createRequire(path.join(root, 'package.json'));
const React = requireProject('react');
const swc = requireProject('next/dist/build/swc');
const { renderToStaticMarkup } = requireProject('react-dom/server');
const load = require('./helpers/project-module.cjs').createLoader();
function collectLinks(node) {
  if (Array.isArray(node)) return node.flatMap(collectLinks);
  if (!node || typeof node !== 'object') return [];
  return [...(node.props?.href ? [node] : []), ...collectLinks(node.props?.children)];
}

test('Course-directory Back retains category and format commits; unrelated query context remains one stop on that exact route only', () => {
  const base='/kurse',wild=base+'?kategorie=wildkunde',mini=wild+'&format=mini',dog=base+'?kategorie=hundewesen&format=mini';
  const s=setup('/lernen');s.route(base);s.route(wild);s.route(mini);s.route(dog);s.route(dog+'&ref=own-fixture');
  assert.deepEqual(s.history,['/lernen',base,wild,mini,dog+'&ref=own-fixture']);
  s.render().props.children[0].props.onClick();assert.equal(s.destination,mini);
  const native=setup(base,['/lernen']);native.route(wild);native.route(mini);native.route(wild);native.render().props.children[0].props.onClick();assert.equal(native.destination,base);
  const immediate=setup(base,['/lernen']);immediate.route(wild);immediate.navigateBeforeEffects(mini);immediate.render().props.children[0].props.onClick();assert.equal(immediate.destination,wild);
  const other=setup('/lernen');other.route('/community?kategorie=wildkunde');other.route('/community?kategorie=hundewesen&format=mini');assert.equal(other.history.length,2);
});

test('Flashcard dock Back retains category, mode and card choices while a search clearing the card stays one stop', () => {
  const base='/lernen/lernkarten', category=`${base}?kategorie=wildkunde`, all=`${category}&modus=alle`, first=`${all}&karte=reh-eins`, next=`${all}&karte=reh-zwei`;
  const s=setup('/lernen');s.route(base);s.route(category);s.route(all);s.route(first);s.route(next);
  assert.deepEqual(s.history,['/lernen',base,category,all,first,next]);
  s.route(`${all}&q=Reh`);s.route(`${all}&q=Hund`);
  assert.deepEqual(s.history,['/lernen',base,category,all,first,`${all}&q=Hund`]);
  s.render().props.children[0].props.onClick();assert.equal(s.destination,first);
});

test('Flashcard lesson and legacy category selections are scoped stops; native and immediate Back keep the prior entry', () => {
  const base='/lernen/lernkarten', first=`${base}?kurs=kurs-a&lektion=eins`, second=`${base}?kurs=kurs-a&lektion=zwei`;
  const s=setup('/lernen');s.route(base);s.route(first);s.route(second);s.route(second+'&ref=kurs');
  assert.equal(s.history.length,4);s.render().props.children[0].props.onClick();assert.equal(s.destination,first);
  const legacy=setup('/lernen');legacy.route(base);legacy.route(base+'?category=wildkunde');legacy.route(base+'?category=hundewesen');
  legacy.render().props.children[0].props.onClick();assert.equal(legacy.destination,base+'?category=wildkunde');
  const native=setup(base,['/lernen']);native.route(first);native.route(second);native.route(first);native.render().props.children[0].props.onClick();assert.equal(native.destination,base);
  const immediate=setup(base,['/lernen']);immediate.route(first);immediate.navigateBeforeEffects(second);immediate.render().props.children[0].props.onClick();assert.equal(immediate.destination,first);
  const other=setup('/lernen');other.route('/wildkunde?kategorie=wildkunde');other.route('/wildkunde?kategorie=hundewesen&karte=x');assert.equal(other.history.length,2);
});

function setup(pathname = '/login', history = [], appRouter = false, navigation = null, viewportSupported = true) {
  let state;
  const effects = [], cleanups = [], listeners = new Map(), windowListeners = new Map(), viewportListeners = new Map(), timers = new Map();
  let timerId = 0, stored = JSON.stringify(history), destination;
  const clientNavigations = [], documentNavigations = [];
  let summaryFocus = 0;
  let refCursor = 0;
  const refs = [];
  const menu = { open: false, contains: element => element?.insideMenu === true, querySelector: selector => selector === 'summary' ? { focus() { summaryFocus++; } } : null,
    getBoundingClientRect: () => ({ height: 64 }),
    style: { getPropertyValue: () => `${state?.bottom || 0}px` },
  };
  const document = { activeElement: null,
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name, callback) { if (listeners.get(name) === callback) listeners.delete(name); },
  };
  const viewport = { height: 800, offsetTop: 0, scale: 1,
    addEventListener(name, fn) { viewportListeners.set(name, fn); },
    removeEventListener(name, fn) { if (viewportListeners.get(name) === fn) viewportListeners.delete(name); },
  };
  const window = { innerHeight: 800, visualViewport: viewportSupported ? viewport : undefined, location: { pathname, search: '', hash: '', assign(value) { documentNavigations.push(value); destination = value; } },
    getComputedStyle: () => ({ bottom: `${(state?.bottom || 0) + 16}px` }),
    addEventListener(name, fn) { windowListeners.set(name, fn); }, removeEventListener(name, fn) { if(windowListeners.get(name)===fn) windowListeners.delete(name); },
    setTimeout(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  const sessionStorage = { getItem: () => stored, setItem: (_key, value) => { stored = value; } };
  const router = { asPath: pathname, push(value) { clientNavigations.push(value); destination = value; return navigation ? navigation(value) : Promise.resolve(true); } };
  const filename = path.join(root, 'components/GlobalHomeButton.js');
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2020', transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', 'window', 'document', 'sessionStorage', code)(id => {
    if (id === 'react') return { ...React, useState: initial => {
      if (state === undefined) state = initial;
      return [state, value => { state = typeof value === 'function' ? value(state) : value; }];
    }, useRef: initial => { const index = refCursor++; return refs[index] ||= { current: initial === null ? menu : initial }; }, useEffect: callback => effects.push(callback) };
    if (id === 'next/navigation') return { usePathname: () => pathname };
    if (id === 'next/compat/router') return { useRouter: () => appRouter ? null : router };
    if (id.endsWith('.module.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) };
    if (id === './AppIcon') return { __esModule: true, default: () => null };
    if (id === './PageMenu') return { PAGE_MENU_OUTLET_ID: 'jl-page-menu', PAGE_MENU_ROUTE_ATTRIBUTE: 'data-page-menu-route' };
    if (id === './AppUpdateStatus') return { __esModule: true, default: () => null };
    if (id === './WebCoursePlatformEntry') return load('components/WebCoursePlatformEntry.js');
    if (id === '../lib/brand-config') return load('lib/brand-config.js');
    if (id === '../lib/learning-categories') return load('lib/learning-categories.js');
    if (id === '../lib/category-navigation') return load('lib/category-navigation.js');
    if (id === '../lib/single-view-navigation') return load('lib/single-view-navigation.js');
    return requireProject(id);
  }, mod, mod.exports, window, document, sessionStorage);
  const render = () => { refCursor = 0; return mod.exports.default(); };
  const tree = render();
  effects.splice(0).forEach(callback => cleanups.push(callback()));
  return { tree, render, html: () => renderToStaticMarkup(render()), listeners, windowListeners, viewportListeners, timers, sessionStorage, menu, get summaryFocus() { return summaryFocus; },
    route(asPath) { const url = new URL(asPath, 'https://test.invalid'); pathname = url.pathname; router.asPath = asPath; window.location.pathname = url.pathname; window.location.search = url.search; window.location.hash = url.hash; render(); effects.splice(0).forEach(callback => cleanups.push(callback())); },
    navigateBeforeEffects(asPath) { const url = new URL(asPath, 'https://test.invalid'); window.location.pathname = url.pathname; window.location.search = url.search; window.location.hash = url.hash; },
    hash(value) { window.location.hash=value; windowListeners.get('hashchange')?.(); },
    focus(element) { document.activeElement = element; listeners.get('focusin')?.(); },
    blur(element = null) { document.activeElement = element; listeners.get('focusout')?.(); timers.forEach(callback => callback()); timers.clear(); },
    resizeViewport(height, offsetTop = 0, scale = 1) { Object.assign(viewport, { height, offsetTop, scale }); viewportListeners.get('resize')?.(); },
    get destination() { return destination; }, get history() { return JSON.parse(stored); }, clientNavigations, documentNavigations,
    unmount() { cleanups.forEach(callback => callback?.()); },
  };
}

test('Shared dock retains Back, learning, search, community and Start and adds account access', () => {
  const tree = setup('/lernen/wildkunde').tree;
  assert.equal(tree.props.children.length, 4);
  assert.equal(tree.props.children[3].type, 'details');
  assert.equal(tree.props.children[3].props.children[0].type, 'summary');
  const html = setup('/lernen/wildkunde').html();
  for (const href of ['/lernen', '/lernen#lernen-suche', '/community', '/', '/konto']) assert.ok(html.includes(`href="${href}"`), href);
  assert.match(html, /Zurück zur vorherigen Seite/);
  assert.match(html, /Konto und Abo öffnen/);
  assert.match(html, /aria-label="Zum Lernbereich" aria-current="true"/);
  assert.doesNotMatch(html, /aria-label="Konto und Abo öffnen" aria-current/);
  assert.match(setup('/').html(), /Seitennavigation/);
});

test('Dock links use client navigation without preloading private destinations on every page', () => {
  const s = setup('/konto');
  const children = s.tree.props.children;
  const links = collectLinks(children);
  assert.equal(links.length, 34, 'The existing dock destinations plus the separate Mein Revier entry');
  assert.equal(links.filter(link => link.props.href === '/mein-revier').length, 1);
  for (const link of links) {
    assert.notEqual(link.type, 'a');
    assert.equal(link.props.prefetch, false);
  }
  s.tree.props.children[0].props.onClick();
  assert.deepEqual(s.clientNavigations, ['/']);
  assert.deepEqual(s.documentNavigations, []);
});

test('Revier invitation fragments never enter dock history or Back destinations', () => {
  const secret = 'A'.repeat(43), path = '/mein-revier?ansicht=gruppe';
  const current = setup('/'); current.route(`${path}#gruppe-einladung=${secret}`);
  assert.deepEqual(current.history, ['/', path]); assert.doesNotMatch(JSON.stringify(current.history), new RegExp(secret));
  current.hash('#gruppe'); assert.deepEqual(current.history, ['/', path]);
  const old = setup('/konto', [`${path}#gruppe-einladung=${secret}`]);
  old.render().props.children[0].props.onClick(); assert.equal(old.destination, path);
  assert.doesNotMatch(JSON.stringify(old.history), new RegExp(secret));
});

test('Back falls back after a genuine router failure and never overrides a cancelled transition', async () => {
  const rejected = setup('/konto', ['/lernen'], false, () => Promise.reject(new Error('Chunk failed')));
  rejected.tree.props.children[0].props.onClick(); await Promise.resolve();
  assert.deepEqual(rejected.documentNavigations, ['/lernen']);
  const cancelled = setup('/konto', ['/lernen'], false, () => Promise.reject({ cancelled: true }));
  cancelled.tree.props.children[0].props.onClick(); await Promise.resolve();
  assert.deepEqual(cancelled.documentNavigations, []);
  const synchronous = setup('/konto', ['/lernen'], false, () => { throw new Error('Router failed'); });
  synchronous.tree.props.children[0].props.onClick();
  assert.deepEqual(synchronous.documentNavigations, ['/lernen']);
  const app = setup('/quiz-app', ['/lernen'], true);
  app.tree.props.children[0].props.onClick();
  assert.deepEqual(app.clientNavigations, []);
  assert.deepEqual(app.documentNavigations, ['/lernen']);
});

test('Dock Back retains the selected lesson fragment instead of sending the learner to the first lesson', () => {
  const s = setup('/lernen', ['/']);
  s.route('/kurse/wissen-vertiefung-hunde-vorstehrassen#lesson-vizsla');
  s.route('/kurse/wissen-vertiefung-hunde-vorstehrassen#lesson-setter');
  s.route('/lernen/jagdhund-kompass?rasse=pointer#dog-pointer');
  s.render().props.children[0].props.onClick();
  assert.equal(s.destination, '/kurse/wissen-vertiefung-hunde-vorstehrassen#lesson-setter');
});

test('Account grouping follows entry and pricing while records and leaderboard keep a single exact current destination', () => {
  for (const route of ['/login', '/registrieren', '/preise', '/konto']) {
    assert.match(setup(route).html(), /aria-label="Konto und Abo öffnen" aria-current="page"/, route);
  }
  for (const route of ['/meine-kurse', '/auswertungen', '/quiz-app/leaderboard']) {
    const links = collectLinks(setup(route).tree.props.children[3].props.children[1]);
    assert.deepEqual(links.filter(link => link.props['aria-current']).map(link => link.props.href), [route]);
  }
  assert.doesNotMatch(setup('/community-other').html(), /aria-label="Zur Community" aria-current/);
});

test('Menu exposes one expandable category branch and highlights the specific current learning tool', () => {
  const s = setup('/lernen/lernkarten');
  const details = s.tree.props.children[3];
  const links = collectLinks(details.props.children[1]);
  const categories = load('lib/learning-categories.js').learningCategoryDetails;
  assert.deepEqual(links.map(link => link.props.href), ['/', '/mein-revier', '/lernen', ...categories.map(c => `/lernen/${c.slug}`), '/lernen/pruefungsplan', '/wildkunde', '/fotohelfer', '/lernen/lernkarten', '/kurse', '/quiz-app', '/quiz-app/leaderboard', '/jagdpraxis', '/glossar', '/lernen/jagdlatein-chat', '/community', '/news', '/lernen/videos', '/konto', '/meine-kurse', '/auswertungen', '/hilfe']);
  assert.equal(new Set(links.map(link => link.props.href)).size, links.length);
  assert.equal(links.filter(link => link.props['aria-current']).length, 1);
  assert.equal(links.find(link => link.props['aria-current']).props.href, '/lernen/lernkarten');
  assert.equal(details.props.children[0].type, 'summary', 'Native menu summary keeps keyboard and expanded state behavior');
  assert.ok(links.every(link => link.type !== 'button' && link.props.prefetch === false));
  const categoryBranch = details.props.children[1].props.children.flat(Infinity).find(item => item.type === 'details');
  assert.ok(categoryBranch && !categoryBranch.props.open);
  for (const route of ['/wildkunde/rehwild', '/kurse/wissen-rehwild-jahreslauf', '/fotohelfer']) assert.match(setup(route).html(), /aria-label="Zum Lernbereich" aria-current="true"/);
  for (const route of ['/lernen/videos', '/lernen/wildtier-videofaelle', '/lernen/jagdhund-videos']) {
    const videoLinks = setup(route).tree.props.children[3].props.children[1].props.children.flat(Infinity);
    assert.equal(videoLinks.filter(link => link.props['aria-current']).length, 1);
    assert.equal(videoLinks.find(link => link.props['aria-current']).props.href, '/lernen/videos');
  }
});

test('Regional law belongs to its existing category without a second top-level menu destination', () => {
  for (const route of ['/lernen/jagdrecht', '/jagdrecht', '/jagdrecht/ch', '/jagdrecht/de', '/jagdrecht/at']) {
    const links = collectLinks(setup(route).tree.props.children[3].props.children[1]);
    assert.deepEqual(links.filter(link => link.props['aria-current']).map(link => link.props.href), ['/lernen/jagdrecht'], route);
    assert.equal(links.filter(link => link.props.href === '/jagdrecht').length, 0, 'The regional entry lives inside the Jagdrecht category');
    assert.equal(links.filter(link => link.props.href === '/lernen/jagdrecht').length, 1);
  }
  const prefix = collectLinks(setup('/jagdrecht-other').tree.props.children[3].props.children[1]);
  assert.equal(prefix.filter(link => link.props.href === '/lernen/jagdrecht' && link.props['aria-current']).length, 0);
});

test('Menu closes after a normal choice, Escape restores summary focus, and outside clicks or a new route dismiss it', () => {
  const s = setup('/lernen'); const details = s.tree.props.children[3];
  const first = collectLinks(details.props.children[1])[0];
  s.menu.open = true; first.props.onClick({ button: 0 }); assert.equal(s.menu.open, false);
  s.menu.open = true; first.props.onClick({ button: 0, ctrlKey: true }); assert.equal(s.menu.open, true, 'A new-tab choice retains native behavior');
  s.listeners.get('pointerdown')({ target: { insideMenu: true } }); assert.equal(s.menu.open, true);
  s.listeners.get('pointerdown')({ target: {} }); assert.equal(s.menu.open, false);
  s.menu.open = true; let prevented = false;
  details.props.onKeyDown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(s.menu.open, false); assert.equal(prevented, true); assert.equal(s.summaryFocus, 1);
  s.menu.open = true; s.route('/news'); assert.equal(s.menu.open, false); assert.equal(s.summaryFocus, 1, 'Route changes do not steal focus');
  s.unmount(); assert.equal(s.listeners.size, 0);
});

test('A shallow search update keeps a focused lower-menu field open, while actual navigation and non-editing choices close it', () => {
  const s = setup('/lernen/lernkarten');
  const field = { tagName: 'INPUT', type: 'search', insideMenu: true, closest: selector => selector === '#jl-page-menu' ? {} : null };
  s.menu.open = true; s.focus(field);
  s.route('/lernen/lernkarten?q=Gam');
  assert.equal(s.menu.open, true, 'The 220ms search URL update must not hide the focused input');
  s.route('/lernen/lernkarten?q=Gams');
  assert.equal(s.menu.open, true);
  s.route('/lernen');
  assert.equal(s.menu.open, false, 'A new page always closes the old page menu');
  s.menu.open = true; s.focus({ tagName: 'SELECT', insideMenu: true });
  s.route('/lernen?kategorie=wildkunde');
  assert.equal(s.menu.open, false, 'A deliberate selection keeps its existing dismissal behavior');
  s.menu.open = true; s.focus({ tagName: 'INPUT', type: 'search', insideMenu: false, closest: () => null });
  s.route('/lernen?q=Gams');
  assert.equal(s.menu.open, false, 'Only the shared page-menu field can preserve its menu');
  s.unmount();
});

test('The shared menu fills the page above the dock, scrolls vertically and keeps readable large touch targets', () => {
  const css = fs.readFileSync(path.join(root, 'styles/GlobalNavigation.module.css'), 'utf8');
  assert.match(css, /\.moreLinks\s*\{[^}]*position:\s*fixed[^}]*left:\s*0[^}]*right:\s*0[^}]*bottom:\s*var\(--navigation-panel-bottom/s);
  assert.match(css, /max-height:\s*var\(--navigation-menu-height,\s*none\)/); assert.match(css, /overflow-y:\s*auto/);
  assert.doesNotMatch(css, /min\(340px|70dvh/);
  assert.match(css, /\.moreLinks a\s*\{[^}]*min-height:\s*52px[^}]*font-size:\s*18px/s);
  assert.match(css, /@media\s*\(max-width:\s*620px\)[\s\S]*\.button\s*\{[^}]*font-size:\s*17px[^}]*min-height:\s*64px/s);
});

test('Email and code autofocus, selects and text editing keep every bottom destination available', () => {
  const s = setup();
  for (const field of [{ tagName: 'INPUT', type: 'email' }, { tagName: 'INPUT', type: 'password' }, { tagName: 'INPUT', type: 'text', inputMode: 'numeric' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { isContentEditable: true }]) {
    s.focus(field); assert.match(s.html(), /Seitennavigation/); assert.match(s.html(), /Menü/);
    assert.equal(s.render().props.style['--navigation-bottom-inset'], '0px');
    assert.doesNotMatch(s.html(), /editing/);
  }
  s.unmount(); assert.equal(s.listeners.size, 0); assert.equal(s.timers.size, 0); assert.equal(s.viewportListeners.size, 0);
});

test('A reduced visual viewport raises the dock and bounds its menu, including keyboard dismissal while a field stays focused', () => {
  const s = setup('/registrieren');
  s.focus({ tagName: 'INPUT', type: 'email' });
  s.resizeViewport(460, 20);
  assert.equal(s.render().props.style['--navigation-bottom-inset'], '320px');
  assert.equal(s.render().props.style['--navigation-menu-height'], '358px');
  assert.match(s.html(), /Menü/);
  s.blur({ tagName: 'SUMMARY' });
  assert.equal(s.render().props.style['--navigation-bottom-inset'], '320px', 'Closing keyboard transition must not drop the menu under the keyboard.');
  s.focus({ tagName: 'INPUT', type: 'text', inputMode: 'numeric' });
  s.resizeViewport(800);
  assert.equal(s.render().props.style['--navigation-bottom-inset'], '0px');
  assert.equal(s.render().props.style['--navigation-menu-height'], undefined);
  s.resizeViewport(730);
  assert.equal(s.render().props.style['--navigation-bottom-inset'], '0px', 'Browser chrome is not a keyboard-sized obstruction.');
  s.resizeViewport(400, 0, 2);
  assert.equal(s.render().props.style['--navigation-bottom-inset'], '0px', 'Pinch zoom must not reposition the dock.');
  for (const height of [NaN, Infinity, -1]) {
    s.resizeViewport(height);
    assert.equal(s.render().props.style['--navigation-bottom-inset'], '0px');
  }
  s.resizeViewport(150);
  assert.equal(s.render().props.style['--navigation-menu-height'], '48px', 'A landscape keyboard menu fits above the measured dock and safe-area gap.');
  s.resizeViewport(80);
  assert.equal(s.render().props.style['--navigation-menu-height'], '0px', 'A tiny viewport cannot force a minimum menu above the screen.');
  s.unmount(); assert.equal(s.windowListeners.size, 0); assert.equal(s.viewportListeners.size, 0);
});

test('Bottom navigation also covers home, document print stays clean and no touch-focus rule hides the menu', () => {
  for (const route of ['/', '/login', '/registrieren', '/preise', '/konto', '/quiz-app', '/wildkunde/rehwild']) assert.match(setup(route).html(), /Seitennavigation/);
  const css = fs.readFileSync(path.join(root, 'styles/GlobalNavigation.module.css'), 'utf8');
  assert.doesNotMatch(css, /\.editing\s*\{/);
  assert.match(css, /@media print\s*\{\s*\.nav\s*\{\s*display:\s*none/);
  const base = fs.readFileSync(path.join(root, 'styles/AppBase.css'), 'utf8');
  assert.match(base, /padding-bottom:\s*calc\(100px\s*\+\s*env\(safe-area-inset-bottom/);
  assert.match(base, /scroll-padding-bottom:/);
  const legacy = setup('/login', [], false, null, false);
  assert.match(legacy.html(), /Menü/);
  assert.equal(legacy.render().props.style['--navigation-bottom-inset'], '0px');
  legacy.unmount(); assert.equal(legacy.windowListeners.size, 0);
});

test('Back ignores unsafe stored routes and works when session storage is unavailable', () => {
  const s = setup('/lernen/wildkunde', ['//external.invalid', '/\\external.invalid', '/lernen']);
  s.tree.props.children[0].props.onClick();
  assert.equal(s.destination, '/lernen');
  const blocked = setup('/konto');
  blocked.sessionStorage.getItem = () => { throw new Error('Storage blocked'); };
  blocked.sessionStorage.setItem = () => { throw new Error('Storage blocked'); };
  blocked.tree.props.children[0].props.onClick();
  assert.equal(blocked.destination, '/');
});

test('Shallow search edits retain one history entry and dock Back returns from a result to the latest search', () => {
  const s = setup('/lernen', ['/']);
  s.route('/lernen?q=Gams'); s.route('/lernen?q=Steinbock&type=species');
  assert.deepEqual(s.history, ['/', '/lernen?q=Steinbock&type=species']);
  s.route('/wildkunde/steinwild');
  s.render().props.children[0].props.onClick();
  assert.equal(s.destination, '/lernen?q=Steinbock&type=species');
  assert.deepEqual(s.history, ['/', '/lernen?q=Steinbock&type=species']);
});

test('An immediate Back click after a same-page query edit skips that page and the App Router remains compatible', () => {
  const s = setup('/lernen', ['/']);
  s.navigateBeforeEffects('/lernen?q=Gams'); s.tree.props.children[0].props.onClick();
  assert.equal(s.destination, '/');
  const app = setup('/quiz-app', ['/lernen'], true);
  assert.match(app.html(), /Seitennavigation/);
  app.tree.props.children[0].props.onClick(); assert.equal(app.destination, '/lernen');
});


test('Back follows a selected category branch before leaving the category', () => {
  const s = setup('/lernen/wildkunde', ['/lernen']);
  s.route('/lernen/wildkunde?bereich=schalenwild#learning-modules');
  s.route('/kurse/wissen-rehwild-jahreslauf#lesson-1');
  s.tree.props.children[0].props.onClick();
  assert.equal(s.destination, '/lernen/wildkunde?bereich=schalenwild#learning-modules');
  const branch = setup('/lernen/wildkunde', ['/lernen']);
  branch.route('/lernen/wildkunde?bereich=schalenwild#learning-modules');
  branch.tree.props.children[0].props.onClick();
  assert.equal(branch.destination, '/lernen/wildkunde');
});

test('Back preserves the course choice as a separate tree level while search typing stays within that level', () => {
  const base = '/lernen/wildkunde';
  const branch = `${base}?bereich=schalenwild#learning-modules`;
  const course = `${base}?bereich=schalenwild&kurs=wissen-rehwild-jahreslauf#learning-modules`;
  const s = setup(base, ['/lernen']);
  s.route(branch); s.route(course);
  s.route('/kurse/wissen-rehwild-jahreslauf#lesson-reh-nachwuchs');
  s.render().props.children[0].props.onClick();
  assert.equal(s.destination, course);
  const choice = setup(base, ['/lernen']);
  choice.route(branch); choice.route(course);
  choice.render().props.children[0].props.onClick();
  assert.equal(choice.destination, branch);
  const search = setup(base, ['/lernen']);
  search.route(branch); search.route(course);
  search.route(`${base}?bereich=schalenwild&kurs=wissen-rehwild-jahreslauf&q=Reh`);
  search.route(`${base}?bereich=schalenwild&kurs=wissen-rehwild-jahreslauf&q=Kitz`);
  assert.equal(search.history.length, 4);
  search.render().props.children[0].props.onClick();
  assert.equal(search.destination, branch);
});


test('Native species topic links preserve each branch for dock Back, including browser history navigation', () => {
  const s=setup('/wildkunde/rehwild',['/lernen/wildkunde']);
  s.hash('#portrait-grundlagen');s.hash('#portrait-lebensraum');
  s.tree.props.children[0].props.onClick();assert.equal(s.destination,'/wildkunde/rehwild#portrait-grundlagen');
  const native=setup('/wildkunde/rehwild',['/lernen/wildkunde']);
  native.hash('#portrait-grundlagen');native.hash('#portrait-lebensraum');native.hash('#portrait-grundlagen');
  native.tree.props.children[0].props.onClick();assert.equal(native.destination,'/wildkunde/rehwild');
});

test('Breed profiles preserve the chosen working topic as a real lower-menu Back step', () => {
  const s = setup('/lernen/jagdhunde/drahthaar', ['/lernen/jagdhunde']);
  s.hash('#rassenprofil'); s.hash('#arbeitsprofil');
  s.tree.props.children[0].props.onClick(); assert.equal(s.destination, '/lernen/jagdhunde/drahthaar#rassenprofil');
});


test('Habitat reading fragments are also real Back stops without adding search typing stops', () => {
 const s=setup('/lernen/lebensraum-werkstatt',['/lernen/natur-revier']);
 s.hash('#habitat-lesen?baustein=wald&art=alle');s.hash('#habitat-lesen?baustein=wiese&art=rehwild');
 s.tree.props.children[0].props.onClick();assert.equal(s.destination,'/lernen/lebensraum-werkstatt#habitat-lesen?baustein=wald&art=alle');
});

test('Law navigation returns through statute, topic and region without mixing another jurisdiction', () => {
  const base = '/jagdrecht/ch';
  const canton = `${base}?region=SG`;
  const topic = `${canton}&thema=pruefung`;
  const norm = `${topic}&artikel=ch-sg-pruefung`;
  const s = setup(base, ['/jagdrecht']);
  s.route(canton); s.route(topic); s.route(norm);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, topic);
  s.route(topic); s.render().props.children[0].props.onClick(); assert.equal(s.destination, canton);
  s.route(canton); s.render().props.children[0].props.onClick(); assert.equal(s.destination, base);
  const practice = setup(canton, ['/jagdrecht', base]);
  practice.route(`${canton}&ansicht=uebung`);
  practice.route(`${canton}&ansicht=uebung&bund=0`);
  practice.render().props.children[0].props.onClick(); assert.equal(practice.destination, `${canton}&ansicht=uebung`);
  assert.match(practice.html(), /aria-label="Zum Lernbereich" aria-current="true"/);
  const browserBack = setup(base, ['/jagdrecht']);
  browserBack.route(canton); browserBack.route(topic); browserBack.route(norm); browserBack.route(topic);
  browserBack.render().props.children[0].props.onClick(); assert.equal(browserBack.destination, canton);
});

test('Dock Back preserves each committed topic, case, motif, season and review selection in focused learning tools', () => {
  const tools = [
    ['/lernen/tierstimmen', '?stimme=fasan', '?stimme=ringeltaube'],
    ['/lernen/videos', '?bereich=wild', '?bereich=hund'],
    ['/lernen/spurenwerkstatt', '?eintrag=biber-nagespur', '?eintrag=reh-schnee'],
    ['/lernen/wildbret-stuecke', '?eintrag=hals', '?eintrag=schulter'],
    ['/lernen/pflanzenatlas', '?eintrag=rotbuche&jahreszeit=sommer', '?eintrag=rotbuche&jahreszeit=winter'],
    ['/lernen/beobachtungswerkstatt', '?eintrag=kitz', '?eintrag=hintergrund'],
    ['/lernen/wildbret-fallwerkstatt', '?bereich=parasiten&thema=trichinellen', '?bereich=parasiten&thema=fuchsbandwurm'],
    ['/lernen/forschung-verstehen', '?datensatz=weissstorch-olea-2014', '?datensatz=temperatur'],
    ['/lernen/kleines-revierleben', '?thema=nahrungsnetz&motiv=spinne', '?thema=nahrungsnetz&motiv=laub'],
    ['/lernen/wildtier-details', '?thema=gebiss-und-schaedel', '?thema=geweih-und-horn'],
    ['/lernen/jagdhund-videos', '?eintrag=basset-faehrtenende', '?eintrag=labrador-signal'],
    ['/lernen/wissen-fuers-revier', '?thema=rehwild-fruehling', '?thema=wildkameras'],
    ['/lernen/wildjahr', '?art=rehwild&monat=7', '?art=rotwild&monat=7'],
    ['/lernen/wildjahr', '?art=rotwild&monat=7', '?art=rotwild&monat=9'],
    ['/lernen/wildtier-videofaelle', '?eintrag=fuchs', '?eintrag=rotwild'],
    ['/lernen/pruefungsgespraech', '?eintrag=baumwinter', '?eintrag=kitzfund'],
    ['/lernen/pruefungsgespraech', '?kategorie=wildkunde&eintrag=kitzfund', '?kategorie=hundewesen&eintrag=hundelernen'],
    ['/lernen/hundetraining-tagebuch', '?eintrag=pflege', '?eintrag=rueckruf'],
    ['/lernen/fuenf-minuten', '?modus=gemischt', '?modus=fehler'],
    ['/lernen/fuenf-minuten', '?modus=faellig&kategorie=wildkunde', '?modus=faellig&kategorie=hundewesen'],
    ['/lernen/anatomie', '?eintrag=schaedel', '?eintrag=unterkiefer'],
    ['/lernen/anatomie', '?eintrag=unterkiefer', '?bereich=verdauung&thema=wiederkaeuer-verdauung'],
  ];
  for (const [base, first, second] of tools) {
    const s = setup(base, ['/lernen']); s.route(base + first); s.route(base + second);
    s.render().props.children[0].props.onClick();
    assert.equal(s.destination, base + first, base); s.unmount();
  }
});

test('Video library Back distinguishes area selections while applied search context remains one menu stop', () => {
  const base='/lernen/videos', wild=`${base}?bereich=wild`, dogs=`${base}?bereich=hund`;
  const s=setup(base,['/lernen']);
  s.route(wild);s.route(dogs);s.route(`${dogs}&q=Spurlaut`);s.route(`${dogs}&q=Sichtlaut`);
  assert.deepEqual(s.history,['/lernen',base,wild,`${dogs}&q=Sichtlaut`]);
  s.render().props.children[0].props.onClick();assert.equal(s.destination,wild);
  const native=setup(base,['/lernen']);native.route(wild);native.route(dogs);native.route(wild);
  native.render().props.children[0].props.onClick();assert.equal(native.destination,base);
  const immediate=setup(base,['/lernen']);immediate.route(wild);immediate.navigateBeforeEffects(dogs);
  immediate.render().props.children[0].props.onClick();assert.equal(immediate.destination,wild);
  s.unmount();native.unmount();immediate.unmount();
});

test('Daily review Back follows only committed mode and category steps while context, native history and immediate Back keep their stop', () => {
  const base='/lernen/fuenf-minuten';
  const errors=`${base}?modus=fehler#review-question-title`;
  const wildlifeErrors=`${base}?modus=fehler&kategorie=wildkunde#review-question-title`;
  const wildlifeDue=`${base}?modus=faellig&kategorie=wildkunde#review-question-title`;
  const s=setup(base,['/lernen/pruefung-sprache']);
  s.route(errors);s.route(wildlifeErrors);s.route(wildlifeDue);
  s.route(`${base}?q=Wild&ref=suche&kategorie=wildkunde&modus=faellig#review-question-title`);
  assert.equal(s.history.length,5,'Search context edits do not invent additional learning selections');
  s.render().props.children[0].props.onClick();assert.equal(s.destination,wildlifeErrors);
  assert.match(s.html(),/aria-label="Zum Lernbereich" aria-current="true"/);
  const native=setup(base,['/lernen/pruefung-sprache']);
  native.route(errors);native.route(wildlifeErrors);native.route(wildlifeDue);native.route(wildlifeErrors);
  native.render().props.children[0].props.onClick();assert.equal(native.destination,errors);
  const immediate=setup(base,['/lernen/pruefung-sprache']);
  immediate.route(wildlifeErrors);immediate.navigateBeforeEffects(wildlifeDue);
  immediate.render().props.children[0].props.onClick();assert.equal(immediate.destination,wildlifeErrors);
  s.unmount();native.unmount();immediate.unmount();
});

test('Online course Back retains view, category, offer and live-session selections while unrelated context edits stay within one stop', () => {
  const base = '/online-kurse';
  const stages = [base, `${base}?ansicht=selbstlernen`, `${base}?ansicht=selbstlernen&kategorie=wildkunde`,
    `${base}?ansicht=angebote&angebot=11111111-1111-4111-8111-111111111111`,
    `${base}?ansicht=live&termin=22222222-2222-4222-8222-222222222222`];
  const s = setup(base, ['/lernen']);
  for (const route of stages.slice(1)) s.route(route);
  assert.deepEqual(s.history, ['/lernen', ...stages]);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, stages[3]);
  assert.match(s.html(), /aria-label="Zum Lernbereich" aria-current="true"/);
  const context = setup(stages[2], ['/lernen']);
  context.route(`${stages[2]}&quelle=menue`); context.route(`${stages[2]}&quelle=start`);
  assert.equal(context.history.length, 2);
  context.render().props.children[0].props.onClick(); assert.equal(context.destination, '/lernen');
  const nativeHistory = setup(base, ['/lernen']);
  nativeHistory.route(stages[1]); nativeHistory.route(stages[2]); nativeHistory.route(stages[1]);
  nativeHistory.render().props.children[0].props.onClick(); assert.equal(nativeHistory.destination, base);
  s.unmount(); context.unmount(); nativeHistory.unmount();
});

test('Online course Back retains committed learning-status filters without turning context edits into new steps', () => {
  const base = '/online-kurse';
  const all = `${base}?ansicht=kurse`;
  const started = `${all}&lernstand=begonnen`;
  const wildlife = `${started}&kategorie=wildkunde`;
  const completed = `${base}?ansicht=kurse&kategorie=wildkunde&lernstand=abgeschlossen`;
  const s = setup(all, ['/lernen']);
  s.route(started); s.route(wildlife); s.route(completed);
  s.route(`${completed}&ref=menue`); s.route(`${completed}&ref=start`);
  assert.equal(s.history.length, 5, 'Only actual view/category/status selections add a dock stop');
  s.render().props.children[0].props.onClick();
  assert.equal(s.destination, wildlife, 'Dock Back returns to the previously displayed learning-status selection');
  const native = setup(all, ['/lernen']);
  native.route(started); native.route(wildlife); native.route(started);
  native.render().props.children[0].props.onClick();
  assert.equal(native.destination, all, 'A real browser Back does not append the returned filter twice');
  const immediate = setup(all, ['/lernen']);
  immediate.route(started); immediate.navigateBeforeEffects(completed);
  immediate.render().props.children[0].props.onClick();
  assert.equal(immediate.destination, started, 'Immediate dock Back accounts for the newly committed URL');
  s.unmount(); native.unmount(); immediate.unmount();
});

test('Oral exam Back tracks only its category and question while context edits retain the chosen question', () => {
  const base = '/lernen/pruefungsgespraech';
  const first = base + '?kategorie=wildkunde&eintrag=kitzfund#exam-question-title';
  const second = base + '?kategorie=wildkunde&eintrag=rotte#exam-question-title';
  const s = setup(base, ['/lernen']); s.route(first); s.route(second);
  s.route(base + '?q=Rotte&ref=suche&eintrag=rotte&kategorie=wildkunde#exam-question-title');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, first);
  const native = setup(base, ['/lernen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(base, ['/lernen']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
});

test('Exam plan Back tracks its exact category choice and all-category return while context, native and immediate Back retain the prior stop', () => {
  const base = '/lernen/pruefungsplan';
  const first = `${base}?kategorie=wildkunde#exam-plan-learning`;
  const second = `${base}?kategorie=hundewesen#exam-plan-learning`;
  const s = setup(base, ['/lernen']); s.route(first); s.route(second);
  s.route(`${base}?q=Hund&quelle=suche&kategorie=hundewesen#exam-plan-learning`);
  assert.equal(s.history.length, 4, 'Unrelated context does not add another category stop');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, first);
  const all = setup(base, ['/lernen']); all.route(first); all.route(second); all.route(`${base}#exam-plan-learning`);
  all.render().props.children[0].props.onClick(); assert.equal(all.destination, second, 'Removing kategorie is an explicit return to all categories');
  const native = setup(base, ['/lernen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base, 'Native history truncates the returned category instead of duplicating it');
  const immediate = setup(base, ['/lernen']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first, 'Immediate dock Back observes the actual URL before its remember effect');
  const unrelated = setup('/lernen/pruefungsplan-other', ['/lernen']);
  unrelated.route('/lernen/pruefungsplan-other?kategorie=wildkunde'); unrelated.route('/lernen/pruefungsplan-other?kategorie=hundewesen');
  assert.equal(unrelated.history.length, 2, 'The concrete plan rule must not become a global query rule');
  unrelated.render().props.children[0].props.onClick(); assert.equal(unrelated.destination, '/lernen');
  for (const instance of [s, all, native, immediate, unrelated]) instance.unmount();
});

test('Exam plan Back keeps learning-state choices without saving every unrelated search edit', () => {
  const base = '/lernen/pruefungsplan';
  const all = `${base}?kategorie=wildkunde#exam-plan-learning`;
  const practice = `${base}?kategorie=wildkunde&stand=ueben#exam-plan-learning`;
  const open = `${base}?kategorie=wildkunde&stand=offen#exam-plan-learning`;
  const s = setup(all, ['/lernen']); s.route(practice); s.route(open);
  s.route(`${base}?q=Reh&kategorie=wildkunde&stand=offen#exam-plan-learning`);
  assert.equal(s.history.length, 4);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, practice);
  const reset = setup(practice, ['/lernen']); reset.route(all);
  reset.render().props.children[0].props.onClick(); assert.equal(reset.destination, practice);
  const immediate = setup(all, ['/lernen']); immediate.navigateBeforeEffects(practice);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, all);
  const other = setup('/lernen/anderes', ['/lernen']);
  other.route('/lernen/anderes?stand=ueben'); other.route('/lernen/anderes?stand=offen');
  assert.equal(other.history.length, 2, 'State selection is tracked only on its concrete route');
  for (const instance of [s, reset, immediate, other]) instance.unmount();
});

test('Exam plan Back keeps exact task choices and all-task return while unrelated context remains within one stop', () => {
  const base = '/lernen/pruefungsplan', group = `${base}?kategorie=wildkunde#exam-plan-learning`;
  const first = `${base}?kategorie=wildkunde&lernziel=wild-verdauungswege-transfer#exam-plan-learning`;
  const second = `${base}?kategorie=wildkunde&lernziel=wildkoerper#exam-plan-learning`;
  const history = setup(group, ['/lernen']); history.route(first); history.route(second);
  history.route(`${base}?q=Verdauung&quelle=suche&kategorie=wildkunde&lernziel=wildkoerper#exam-plan-learning`);
  assert.equal(history.history.length, 4); history.render().props.children[0].props.onClick(); assert.equal(history.destination, first);
  const reset = setup(first, ['/lernen']); reset.route(group); reset.render().props.children[0].props.onClick(); assert.equal(reset.destination, first);
  const native = setup(group, ['/lernen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, group);
  const immediate = setup(first, ['/lernen']); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  const unrelated = setup('/lernen/anderes', ['/lernen']); unrelated.route('/lernen/anderes?lernziel=one'); unrelated.route('/lernen/anderes?lernziel=two');
  assert.equal(unrelated.history.length, 2);
  for (const instance of [history, reset, native, immediate, unrelated]) instance.unmount();
});

test('Photo detective Back follows committed learning view and photograph while search context stays in the current photo stop', () => {
  const base = '/lernen/fotodetektiv', explore = `${base}?ansicht=merkmale#fotodetektiv-title`;
  const first = `${base}?ansicht=merkmale&art=gams#fotodetektiv-title`, second = `${base}?ansicht=merkmale&art=steinbock#fotodetektiv-title`;
  const history = setup(base, ['/lernen']); history.route(explore); history.route(first); history.route(second);
  history.route(`${base}?q=Horn&quelle=suche&ansicht=merkmale&art=steinbock#fotodetektiv-title`);
  assert.equal(history.history.length, 5); history.render().props.children[0].props.onClick(); assert.equal(history.destination, first);
  const quiz = setup(first, ['/lernen']); quiz.route(`${base}?ansicht=quiz#fotodetektiv-title`);
  quiz.render().props.children[0].props.onClick(); assert.equal(quiz.destination, first);
  const native = setup(explore, ['/lernen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, explore);
  const immediate = setup(first, ['/lernen']); immediate.navigateBeforeEffects(second); immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  const other = setup('/lernen/anderes', ['/lernen']); other.route('/lernen/anderes?ansicht=merkmale&art=gams'); other.route('/lernen/anderes?ansicht=merkmale&art=steinbock');
  assert.equal(other.history.length, 2, 'Photograph selection is specific to its real route');
  for (const instance of [history, quiz, native, immediate, other]) instance.unmount();
});

test('Dog journal Back follows exercise reading while search context, native Back and immediate Back retain their correct stop', () => {
  const base = '/lernen/hundetraining-tagebuch';
  const first = base + '?eintrag=pflege#exercise-title';
  const second = base + '?eintrag=rueckruf#exercise-title';
  const s = setup(base, ['/lernen/hundewesen']); s.route(first); s.route(second);
  s.route(base + '?q=Hund&ref=suche&eintrag=rueckruf#exercise-title');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, first);
  const native = setup(base, ['/lernen/hundewesen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(base, ['/lernen/hundewesen']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  s.unmount(); native.unmount(); immediate.unmount();
});

test('Anatomy Back follows each museum or digestion choice while query context stays with its current lesson', () => {
  const base = '/lernen/anatomie';
  const first = base + '?eintrag=schaedel#anatomie-modell';
  const second = base + '?eintrag=unterkiefer#anatomie-fragen';
  const digestive = base + '?bereich=verdauung&thema=schwarzwild-verdauung#anatomie-verdauung';
  const s = setup(base, ['/lernen/wildkunde']); s.route(first); s.route(second); s.route(digestive);
  s.route(base + '?q=Magen&ref=suche&thema=schwarzwild-verdauung&bereich=verdauung#anatomie-verdauung');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, second);
  const native = setup(base, ['/lernen/wildkunde']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(base, ['/lernen/wildkunde']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  s.unmount(); native.unmount(); immediate.unmount();
});

test('Jaw atlas Back retains explicit primary and comparison choices while search context is one stop', () => {
  const base = '/lernen/kiefer-3d', first = base + '?art=rehwild', compared = base + '?art=rehwild&vergleich=rotwild', changed = base + '?art=damwild&vergleich=rotwild';
  const s = setup(base, ['/lernen/wildkunde']); s.route(first); s.route(compared); s.route(changed);
  s.route(base + '?q=Gebiss&ref=suche&vergleich=rotwild&art=damwild');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, compared);
  const native = setup(base, ['/lernen/wildkunde']); native.route(first); native.route(compared); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(base, ['/lernen/wildkunde']); immediate.route(first); immediate.navigateBeforeEffects(compared);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  s.unmount(); native.unmount(); immediate.unmount();
});

test('Tool search/context edits stay in the chosen topic; native Back and immediate dock Back retain the correct prior step', () => {
  const base = '/lernen/wissen-fuers-revier', first = `${base}?thema=rehwild-fruehling#revierwissen-inhalt`;
  const second = `${base}?thema=wildkameras#revierwissen-fragen`;
  const s = setup(base, ['/lernen']); s.route(first); s.route(second);
  s.route(`${base}?thema=wildkameras&q=Kamera&ref=suche#revierwissen-fragen`);
  s.route(`${base}?q=Wildkamera&ref=menue&thema=wildkameras#revierwissen-fragen`);
  assert.equal(s.history.length, 4, 'Typing and parameter reordering do not add extra stops');
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, first);
  const native = setup(base, ['/lernen']); native.route(first); native.route(second); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base, 'Restored history cannot bounce back into the departed topic');
  const immediate = setup(base, ['/lernen']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  const plant = setup('/lernen/pflanzenatlas', ['/lernen/natur-revier']);
  plant.route('/lernen/pflanzenatlas?eintrag=buche'); plant.route('/lernen/pflanzenatlas?ansicht=quiz');
  plant.render().props.children[0].props.onClick(); assert.equal(plant.destination, '/lernen/pflanzenatlas?eintrag=buche');
});

test('Wildyear keeps species and month as separate Back steps while context edits stay in the same phase', () => {
  const base = '/lernen/wildjahr';
  const roeJuly = `${base}?art=rehwild&monat=7#wildjahr-current`;
  const redJuly = `${base}?art=rotwild&monat=7#wildjahr-current`;
  const redSeptember = `${base}?art=rotwild&monat=9#wildjahr-current`;
  const s = setup(base, ['/lernen/wildkunde']);
  s.route(roeJuly); s.route(redJuly); s.route(redSeptember);
  s.route(`${base}?monat=9&art=rotwild&q=Brunft&ref=suche#wildjahr-current`);
  assert.equal(s.history.length, 5);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, redJuly);
  const immediate = setup(base, ['/lernen/wildkunde']); immediate.route(roeJuly); immediate.navigateBeforeEffects(redJuly);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, roeJuly);
  s.unmount(); immediate.unmount();
});

test('Wildlife video Back returns to the prior committed scene while search context stays with its current scene', () => {
  const base = '/lernen/wildtier-videofaelle';
  const first = `${base}?eintrag=fuchs#video-fall`;
  const second = `${base}?eintrag=rotwild#video-textfassung`;
  const s = setup(base, ['/lernen/videos']);
  s.route(first); s.route(second); s.route(`${base}?ref=suche&eintrag=rotwild&q=Brunft#video-textfassung`);
  assert.equal(s.history.length, 4);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, first);
  const immediate = setup(base, ['/lernen/videos']); immediate.route(first); immediate.navigateBeforeEffects(second);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, first);
  s.unmount(); immediate.unmount();
});

test('The chat is a single text link inside the shared menu and the dock keeps search', () => {
  const chatPath = '/lernen/jagdlatein-chat';
  for (const [route, appRouter] of [['/', false], ['/jagdrecht/ch', false], ['/quiz-app', true], [chatPath, false]]) {
    const s = setup(route, [], appRouter);
    const dock = s.tree.props.children;
    assert.equal(dock.length, 4);
    assert.equal(dock[2].props.href, '/lernen#lernen-suche');
    const chat = collectLinks(dock[3]).find(link => link.props.href === chatPath);
    assert.ok(chat);
    assert.equal(chat.props.target, undefined);
    assert.equal(chat.props['aria-current'], route === chatPath ? 'page' : undefined);
    assert.match(s.html(), /href="\/lernen\/jagdlatein-chat"[^>]*>Jagdlatein-Chat<\/a>/);
    assert.equal(collectLinks(s.tree).filter(link => link.props.href === chatPath).length, 1);
    s.menu.open = true;
    chat.props.onClick({ button: 0 });
    assert.equal(s.menu.open, false);
    s.resizeViewport(470);
    assert.equal(s.render().props.style['--navigation-bottom-inset'], '330px');
    s.unmount();
  }
});

test('Revierduell Back retains committed seed, target and revision while UTM edits remain one stop on this exact page', () => {
  const base = '/revierduell', first = `${base}?duell=first`, target = `${first}&ziel=500`, version = `${target}&v=1234567890abcdef`;
  const s = setup(base, ['/']); s.route(first); s.route(target); s.route(version);
  s.route(`${version}&utm_source=revierduell&utm_medium=share`);
  assert.deepEqual(s.history, ['/', base, first, target, `${version}&utm_source=revierduell&utm_medium=share`]);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, target);
  const native = setup(base, ['/']); native.route(first); native.route(target); native.route(first);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(first, ['/']); immediate.route(target); immediate.navigateBeforeEffects(version);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, target);
  const neighbour = setup('/lernen'); neighbour.route('/revierduell/private?duell=first'); neighbour.route('/revierduell/private?duell=second&ziel=100');
  assert.equal(neighbour.history.length, 2);
  for (const instance of [s, native, immediate, neighbour]) instance.unmount();
});

test('Revierduell topic choices are scoped Back steps with native and immediate history preserved', () => {
  const base = '/revierduell?duell=fixed', wild = `${base}&thema=wildkunde`, dog = `${base}&thema=hundewesen`;
  const s = setup(base, ['/']); s.route(wild); s.route(dog); s.route(`${dog}&utm_source=revierduell`);
  assert.deepEqual(s.history, ['/', base, wild, `${dog}&utm_source=revierduell`]);
  s.render().props.children[0].props.onClick(); assert.equal(s.destination, wild);
  const native = setup(base, ['/']); native.route(wild); native.route(dog); native.route(wild);
  native.render().props.children[0].props.onClick(); assert.equal(native.destination, base);
  const immediate = setup(base, ['/']); immediate.route(wild); immediate.navigateBeforeEffects(dog);
  immediate.render().props.children[0].props.onClick(); assert.equal(immediate.destination, wild);
  const unrelated = setup('/lernen'); unrelated.route('/revierduell/unterseite?thema=wildkunde'); unrelated.route('/revierduell/unterseite?thema=hundewesen');
  assert.equal(unrelated.history.length, 2);
  for (const instance of [s, native, immediate, unrelated]) instance.unmount();
});

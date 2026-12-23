// Only local assets, isolated requests and a simulated scroll viewport. No live store or account.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const sharp = local('sharp');
const folder = '/stores/preview-2026-12/';
const files = ['wild', 'revier', 'karte', 'quiz', 'wildjahr', 'pflanze'].map(name => folder + name + '.webp');
const Head = ({ children }) => children;
const Page = createLoader({ 'next/head': Head })('pages/app.js').default;
const render = (component, props) => JSDOM.fragment(renderToStaticMarkup(React.createElement(component, props)));

test('The homepage links to both the preview and the pricing page without opening a new window', () => {
  const Empty = () => null;
  const Home = createLoader({
    'next/head': Head, 'next/link': ({ prefetch, ...props }) => React.createElement('a', props),
    '@capacitor/core': { Capacitor: { isNativePlatform: () => false } },
    '@capacitor/push-notifications': { PushNotifications: {} },
    '../lib/account-access': {}, '../lib/revier-moment-server': {}, '../lib/jagd-news-server': {},
    '../components/HomeNews': Empty, '../components/CommunityInvite': Empty,
    '../components/RevierMomentEntry': Empty, '../components/HomeKnowledgeNavigation': Empty,
  })('pages/index.js').default;
  for (const loggedIn of [false, true]) {
    const page = render(Home, { loggedIn });
    const preview = page.querySelector('a[href="/app#vorschau"]');
    assert.ok(preview);
    assert.match(preview.textContent, /Vorschau/i);
    assert.equal(preview.target, '');
    assert.equal(page.querySelector('a[href="/app"]').textContent.trim(), 'App-Infos & Preise');
  }
});

test('The public app page links to inline screenshots and prices before hydration', () => {
  const page = render(Page);
  assert.equal(page.querySelector('header img[src^="/branding/"]'), null);
  for (const id of ['vorschau', 'app-costs']) {
    assert.equal(page.querySelectorAll('#' + id).length, 1);
    assert.equal(page.querySelector('a[href="#' + id + '"]').target, '');
  }
  const preview = page.querySelector('section#vorschau');
  assert.ok(preview);
  assert.equal(preview.closest('dialog, [role="dialog"], details, [hidden]'), null);
  assert.equal(preview.querySelector('iframe, dialog, [role="dialog"]'), null);
  const images = [...preview.querySelectorAll('img')];
  assert.equal(images.length, files.length);
  assert.deepEqual(new Set(images.map(img => img.getAttribute('src'))), new Set(files));
  assert.equal(new Set(images.map(img => img.alt.trim())).size, files.length);
  for (const img of images) {
    assert.ok(img.closest('figure')?.querySelector('figcaption')?.textContent.trim());
    assert.ok(img.alt.trim());
    assert.equal(img.getAttribute('loading'), 'lazy');
    assert.equal(img.width, 720);
    assert.equal(img.height, 1280);
  }
  const footer = page.querySelector('footer');
  assert.match(footer.querySelector('a[href^="https://www.swisstopo.admin.ch/"]').textContent, /swisstopo/i);
  const authors = [...footer.querySelectorAll('a[href^="https://commons.wikimedia.org/wiki/File:"]')];
  for (const name of ['Luc Viatour', 'Giles Laurent', 'Bengt Nyman', 'AnRo0002']) {
    const source = authors.find(link => link.textContent.trim() === name);
    assert.ok(source, name);
    assert.ok(source.closest('li')?.querySelector('a[href^="https://creativecommons.org/"]'), name);
  }
});

test('The public preview files match their reserved dimensions and contain no EXIF location metadata', async () => {
  for (const file of files) {
    const meta = await sharp(path.join(root, 'public', file)).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 720, 1280], file);
    assert.equal(meta.exif, undefined, file);
  }
});

test('Only the intended preview files pass middleware anonymously', async () => {
  const { middleware } = createLoader()('middleware.js');
  const { NextRequest } = local('next/server');
  const request = route => middleware(new NextRequest('https://jagdlatein.test' + route));
  for (const route of files) {
    const response = await request(route);
    assert.equal(response.headers.get('x-middleware-next'), '1', route);
    assert.equal(response.headers.get('location'), null, route);
  }
  for (const route of [folder, folder + 'private.webp', files[0] + '.bak', files[1] + '/private',
    folder + 'wild.png', '/lernen/wildkunde?next=/app']) {
    const response = await request(route);
    assert.equal(response.status, 307, route);
    assert.equal(response.headers.get('x-middleware-next'), null, route);
    assert.equal(new URL(response.headers.get('location')).searchParams.get('next'), route);
  }
});

test('Preview buttons follow the visible figure after a swipe and respect the scroll limits after resizing', async () => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://jagdlatein.test/app#vorschau' });
  const { document } = window;
  const original = new Map();
  for (const [key, value] of Object.entries({ window, document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  let app;
  try {
    app = local('react-dom/client').createRoot(document.getElementById('root'));
    await React.act(async () => app.render(React.createElement(Page)));
    const previous = document.querySelector('#vorschau button[aria-label="Vorheriges Bild"]');
    const next = document.querySelector('#vorschau button[aria-label="Nächstes Bild"]');
    const strip = document.getElementById(next.getAttribute('aria-controls'));
    assert.equal(previous.getAttribute('aria-controls'), strip.id);
    assert.equal(strip.tabIndex, 0);
    const figures = [...strip.querySelectorAll('figure')];
    assert.equal(figures.length, files.length);

    // JSDOM has no layout engine. Simulate one visible image and the browser's scroll event.
    const step = 320, moves = [];
    let width = step;
    Object.defineProperties(strip, {
      clientWidth: { get: () => width }, scrollWidth: { value: figures.length * step },
    });
    function scrollTo(left) {
      strip.scrollLeft = left;
      strip.dispatchEvent(new window.Event('scroll'));
    }
    figures.forEach((figure, index) => {
      Object.defineProperty(figure, 'offsetLeft', { value: index * step });
      figure.scrollIntoView = () => assert.fail('Do not scroll the surrounding page');
    });
    strip.scrollTo = options => {
      assert.deepEqual(Object.keys(options), ['left']);
      moves.push(options.left);
      scrollTo(options.left);
    };
    const click = button => React.act(async () => button.click());
    const resize = () => React.act(async () => window.dispatchEvent(new window.Event('resize')));
    await resize();
    assert.equal(previous.getAttribute('aria-disabled'), 'true');
    await click(previous);
    assert.deepEqual(moves, []);
    await click(next);
    assert.deepEqual(moves.shift(), 1 * step);
    await click(previous);
    assert.deepEqual(moves.shift(), 0 * step);

    await React.act(async () => scrollTo(4 * step - 8));
    await click(next);
    assert.deepEqual(moves.shift(), 5 * step);
    assert.equal(next.getAttribute('aria-disabled'), 'true');
    await click(next);
    assert.deepEqual(moves, []);
    await click(previous);
    assert.deepEqual(moves.shift(), 4 * step);
    assert.equal(next.getAttribute('aria-disabled'), 'false');
    width = 2 * step;
    await resize();
    assert.equal(next.getAttribute('aria-disabled'), 'true');
    assert.equal(window.location.hash, '#vorschau');
  } finally {
    if (app) await React.act(async () => app.unmount());
    window.close();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

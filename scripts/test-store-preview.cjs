// Only local assets, isolated requests and a simulated scroll viewport. No live store or account.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const sharp = local('sharp');
const folder = '/stores/preview-2026-12/';
const files = ['wild', 'revier', 'quiz', 'karte', 'lernen', 'wildjahr', 'pflanze', 'themen'].map(name => folder + name + '.webp');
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
  const logo = page.querySelector('header a[href="/"] img');
  assert.equal(logo.getAttribute('src'), createLoader()('lib/brand-config.js').siteBranding.icon192);
  assert.equal(logo.alt, '');
  assert.equal(logo.parentElement.textContent.trim(), 'Jagdlatein');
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

    const sample = document.querySelector('section[aria-labelledby="photo-challenge"]');
    for (const option of sample.querySelectorAll('button')) {
      await React.act(async () => option.click());
      assert.equal(option.getAttribute('aria-pressed'), 'true');
      assert.equal(sample.querySelectorAll('[aria-pressed=true]').length, 1);
      const correct = sample.querySelector('[data-correct=true]');
      assert.equal(correct.textContent, '✓Gämse');
      assert.equal(sample.querySelector('[aria-live]').textContent.startsWith('Richtig'), option === correct);
      assert.equal(window.localStorage.length, 0);
    }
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

    const penultimate = figures.length - 2;
    await React.act(async () => scrollTo(penultimate * step - 8));
    await click(next);
    assert.deepEqual(moves.shift(), (penultimate + 1) * step);
    assert.equal(next.getAttribute('aria-disabled'), 'true');
    await click(next);
    assert.deepEqual(moves, []);
    await click(previous);
    assert.deepEqual(moves.shift(), penultimate * step);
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

test('The public offer is specific to the configured web trial, with renewal and cancellation next to it', () => {
  const key = 'NEXT_PUBLIC_PAYPAL_TRIAL_PLAN_ID', previous = process.env[key];
  try {
    for (const [value, configured] of [['', false], ['not-a-plan', false], ['P-EXAMPLEPLAN9', true]]) {
      process.env[key] = value;
      const landing = render(createLoader({ 'next/head': Head })('pages/app.js').default);
      const cta = landing.querySelector('a[aria-describedby="offer-detail"]');
      const expected = configured ? '/login?next=%2Fpreise' : '/preise';
      assert.equal(cta.getAttribute('href'), expected);
      const second = landing.querySelector('[aria-labelledby="app-costs"] a.priceLink');
      assert.equal(second.getAttribute('href'), expected);
      for (const link of [cta, second]) {
        assert.equal(link.target, '');
        assert.ok(landing.getElementById(link.getAttribute('aria-describedby')));
        if (configured) {
          const url = new URL(link.href, 'https://jagdlatein.de');
          assert.equal(url.pathname, '/login');
          assert.equal(url.searchParams.get('next'), '/preise');
          assert.equal(url.searchParams.has('reauth'), false);
        }
      }
      assert.equal(cta.textContent.includes('3 Tage kostenlos testen'), configured);
      assert.equal(landing.textContent.includes('3 Tage'), configured);
      assert.match(landing.querySelector('#offer-detail').textContent, /Webabo über PayPal.*10 € pro Monat.*kündbar/);
      assert.ok(landing.querySelector('#download nav a[href*="apple.com"]'));
      assert.ok(landing.querySelector('#download nav a[href*="play.google.com"]'));
      if (configured) {
        assert.match(landing.querySelector('#offer-detail').textContent, /sofern.*automatisch.*Vor Ablauf/);
        assert.match(landing.querySelector('section[aria-labelledby="app-costs"]').textContent, /Bestätigung bei PayPal.*ohne Kosten/);
      }
      for (const entry of landing.querySelectorAll('#vorschau figcaption')) {
        assert.ok(entry.textContent.length > entry.querySelector('strong').textContent.length + 30);
      }
    }
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});

test('The interactive photo is the published four-choice card, with the correct original attribution', () => {
  const landing = render(Page);
  const sample = landing.querySelector('section[aria-labelledby="photo-challenge"]');
  const card = createLoader()('lib/learning-flashcards.js').getFlashcardExport(null, { withChoices: true }).cards.find(item => item.id === 'flash-photo-gamswild');
  assert.equal(sample.querySelector('img').getAttribute('src'), card.image.src);
  assert.equal(sample.querySelector('h2').textContent, card.question);
  assert.deepEqual([...sample.querySelectorAll('button')].map(button => button.textContent.slice(1)).sort(), [...card.choices].sort());
  assert.equal(sample.querySelector('img').alt.includes(card.answer), false);
  assert.equal(sample.querySelector('[data-correct]'), null);
  assert.equal(sample.querySelector('form, iframe, a'), null);
  const source = landing.querySelector('footer a[href="' + card.sources[0].url + '"]');
  assert.ok(source.closest('li').querySelector('a[href="https://creativecommons.org/licenses/by-sa/4.0/"]'));
});

test('Web trial buttons keep the same account flow on phone and desktop, with a separate destination for the Apple app', async () => {
  const key = 'NEXT_PUBLIC_PAYPAL_TRIAL_PLAN_ID';
  const previous = process.env[key];
  try {
    process.env[key] = 'P-EXAMPLEPLAN9';
    const Landing = createLoader({ 'next/head': Head })('pages/app.js').default;
    for (const [ua, apple] of [['Android Chrome', false], ['iPhone Safari', false], ['iPhone WKWebView', true], ['Desktop Firefox', false]]) {
      const element = React.createElement(Landing);
      const dom = new JSDOM('<div id="root">' + local('react-dom/server').renderToString(element) + '</div>', { url: 'https://jagdlatein.de/app' });
      const { window } = dom;
      const { document } = window;
      const globals = new Map();
      const errors = [];
      let root;
      try {
        Object.defineProperty(window.navigator, 'userAgent', { value: ua });
        if (apple) Object.defineProperty(window, 'jagdlateinPhotoCapture', { value: true });
        for (const [key, value] of Object.entries({ window, document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
          globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
          Object.defineProperty(globalThis, key, { value, configurable: true });
        }
        await React.act(async () => {
          root = local('react-dom/client').hydrateRoot(document.querySelector('#root'), element, { onRecoverableError: e => errors.push(e) });
        });
        assert.deepEqual(errors, []);
        const actions = document.querySelectorAll('a[aria-describedby="offer-detail"], a[aria-describedby="trial-terms"]');
        assert.equal(actions.length, 2);
        for (const a of actions) {
          const url = new URL(a.href);
          assert.equal(url.origin, window.location.origin);
          assert.equal(url.pathname, '/login');
          assert.equal(url.searchParams.get('next'), apple ? '/konto#abo-und-zugang' : '/preise');
          assert.equal(a.target, '');
          assert.equal(a.textContent.trim(), apple ? 'Zum Jagdlatein-Konto' : '3 Tage kostenlos testen');
        }
        if (apple) assert.doesNotMatch(document.body.textContent, /3 Tage kostenlos testen/);
      } finally {
        if (root) await React.act(async () => root.unmount());
        for (const [key, value] of globals) value ? Object.defineProperty(globalThis, key, value) : delete globalThis[key];
        window.close();
      }
    }
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});

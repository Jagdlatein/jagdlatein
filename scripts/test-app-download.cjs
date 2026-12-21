// Exercise the public page and isolated browser doubles. Never open a store or share a message.
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const { createHash } = require('node:crypto');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react'), { renderToStaticMarkup } = local('react-dom/server');
const load = createLoader({ 'next/head': ({ children }) => children });
const Page = load('pages/app.js').default;
const url = 'https://jagdlatein.de/app';
const apple = country => 'https://apps.apple.com/' + country + '/app/jagdlatein/id6819820561';
const google = 'https://play.google.com/store/apps/details?id=de.jagdlatein.app&hl=de';
const doc = new JSDOM(renderToStaticMarkup(React.createElement(Page)), { url }).window.document;

const Empty = () => null;
const Home = createLoader({
  'next/head': ({ children }) => children,
  'next/link': ({ prefetch, ...props }) => React.createElement('a', props),
  '@capacitor/core': { Capacitor: { isNativePlatform: () => false } },
  '@capacitor/push-notifications': { PushNotifications: {} },
  '../lib/account-access': {}, '../lib/revier-moment-server': {}, '../lib/jagd-news-server': {},
  '../components/HomeNews': Empty, '../components/CommunityInvite': Empty,
  '../components/RevierMomentEntry': Empty, '../components/JagdakademiePromotion': Empty,
  '../components/HomeKnowledgeNavigation': () => React.createElement('section', { id: 'learning' }),
})('pages/index.js').default;

for (const loggedIn of [false, true]) {
  test('Homepage links straight to both apps before the learning section, loggedIn=' + loggedIn, () => {
    const html = renderToStaticMarkup(React.createElement(Home, { loggedIn }));
    const page = new JSDOM(html, { url: 'https://jagdlatein.de/' }).window.document;
    const links = [...page.querySelectorAll('main a[href*="apps.apple.com"], main a[href*="play.google.com"]')];
    assert.deepEqual(links.map(a => a.href), [apple('de'), google]);
    assert.deepEqual(links.map(a => a.textContent), ['iPhone und iPad', 'Android']);
    assert.deepEqual(links.map(a => a.querySelector('img').alt), ['Im App Store laden', 'Jetzt bei Google Play']);
    assert.deepEqual(links.map(a => a.querySelector('img').getAttribute('src')),
      ['/stores/app-store-de.svg', '/stores/google-play-de.png']);
    for (const link of links) {
      assert.ok(link.relList.contains('noreferrer'));
      assert.ok(link.compareDocumentPosition(page.getElementById('learning')) & page.DOCUMENT_POSITION_FOLLOWING);
    }
    assert.equal(page.querySelectorAll('a[href="/app"]').length, 1);
    assert.equal(page.querySelector('a[href="/app"]').textContent.trim(), 'App-Infos & Preise');
    assert.ok(page.querySelector(loggedIn ? 'a[href="/lernen"]' : 'a[href="/preise"]'));
    assert.ok(page.querySelector(loggedIn ? 'a[href="/konto"]' : 'a[href="/login?next=/"]'));
  });
}

test('Shared URL and both store destinations are available without JavaScript', async () => {
  assert.equal(doc.querySelector('link[rel=canonical]').href, url);
  assert.equal(doc.querySelector('meta[property="og:url"]').content, url);
  assert.match(doc.querySelector('meta[property="og:image"]').content, /^https:\/\/jagdlatein\.de\/branding\//);
  assert.equal(doc.querySelectorAll('h1').length, 1);
  const stores = Array.from(doc.querySelectorAll('nav[aria-label*="herunterladen"] a'));
  assert.deepEqual(stores.map(link => link.href), [apple('de'), google]);
  assert.deepEqual(stores.map(link => link.textContent), ['iPhone und iPad', 'Android']);
  for (const link of stores) assert.ok(link.relList.contains('noreferrer'));
  assert.equal(doc.querySelector('a.web').href, 'https://www.jagdlatein.de/');
  assert.equal(doc.querySelector('a.web').textContent.trim(), 'www.jagdlatein.de');
  assert.equal(doc.querySelector('form,script,iframe'), null);
  let xml = '';
  await load('pages/sitemap.xml.js').getServerSideProps({ res: { setHeader() {}, write: value => { xml += value; }, end() {} } });
  assert.equal(xml.split('<loc>' + (process.env.NEXT_PUBLIC_SITE_URL || 'https://jagdlatein.de') + '/app</loc>').length, 2);
});

test('Download, full learning access, country prices and renewal are distinguished before purchase', () => {
  const costs = doc.querySelector('section[aria-labelledby="app-costs"]');
  assert.match(costs.textContent, /Download und Konto sind kostenlos.*aktiven Zugang/);
  assert.match(costs.querySelector('h3').textContent, /pro Monat/);
  assert.deepEqual([...costs.querySelectorAll('dl div')].map(row => row.textContent),
    ['Android und Web10 €', 'iPhone und iPadCHF 10 (CH) 10 € (DE, AT)']);
  assert.match(costs.textContent, /automatisch.*PayPal oder Apple kündigst/);
  assert.ok(costs.querySelector('a[href="/hilfe#abo"]'));
  assert.ok(doc.querySelector('a[href="/impressum"]'));
  assert.ok(doc.querySelector('a[href="/datenschutz"]'));
});

test('All artwork is local, original badges are intact and the credited image is available', () => {
  for (const img of doc.images) {
    assert.equal(new URL(img.src).origin, 'https://jagdlatein.de');
    assert.ok(fs.statSync(path.join(root, 'public', img.getAttribute('src'))).size > 0);
  }
  const hashes = {
    'app-store-de.svg': '4f2967e1f642dd16eec36ac4022f07b7a881cab6301a13be3a4ccfcd3206a614',
    'google-play-de.png': '6760aac0db8d24da21f4fd803a06c6ef26c8849e0bd623420973a5666fd3a4c4',
    'jagdlatein-qr.svg': 'b54b12e39b645e52a739893a662396ebd5f825af4467704d10a326b18da7e303'
  };
  for (const [file, sha] of Object.entries(hashes)) {
    assert.ok(doc.querySelector('img[src="/stores/' + file + '"]'));
    const bytes = fs.readFileSync(path.join(root, 'public/stores', file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha);
  }
  assert.match(doc.querySelector('footer').textContent, /Luc Viatour.*CC BY-SA 3.0/);
});

for (const [language, country] of [['de-CH', 'ch'], ['de-AT', 'at'], ['de-DE', 'de'], ['en-US', 'de']]) {
  test(language + ' keeps both options and shares only the canonical address on demand', async () => {
    const { window } = new JSDOM('<div id="root"></div>', { url: url + '?utm_source=story#example' });
    const { document } = window;
    const shared = [], copied = [];
    const navigator = { language, userAgent: window.navigator.userAgent,
      share: async data => shared.push(data), clipboard: { writeText: async text => copied.push(text) } };
    const previous = new Map();
    for (const [key, value] of Object.entries({ window, document, navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
      previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, { configurable: true, value });
    }
    let app;
    try {
      app = local('react-dom/client').createRoot(document.getElementById('root'));
      await React.act(async () => app.render(React.createElement(Page)));
      assert.deepEqual(Array.from(document.querySelectorAll('nav[aria-label*="herunterladen"] a'), a => a.href), [apple(country), google]);
      const click = () => React.act(async () => document.querySelector('header button').click());
      assert.deepEqual(shared, []);
      assert.deepEqual(copied, []);
      await click();
      assert.deepEqual(shared, [{ title: 'Jagdlatein', url }]);
      navigator.share = async () => { throw new window.DOMException('cancelled', 'AbortError'); };
      await click();
      assert.deepEqual(copied, []);
      delete navigator.share;
      await click();
      assert.deepEqual(copied, [url]);
      assert.equal(document.querySelector('header button').textContent, 'Link kopiert');
      delete navigator.clipboard;
      await click();
      assert.equal(document.querySelector('[role=status] span').textContent, url);
    } finally {
      if (app) await React.act(async () => app.unmount());
      window.close();
      for (const [key, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    }
  });
}

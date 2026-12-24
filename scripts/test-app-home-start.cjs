// Exercise the real homepage, categories and shortcuts together. No personal
// data, external services, device permissions or store visits in these cases.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-map-provider-dom/node_modules/jsdom'));
const React = local('react');
const { renderToString } = local('react-dom/server');
const { learningCategoryDetails } = createLoader()('lib/learning-categories.js');
const home = createLoader({
  'next/head': () => null,
  'next/link': ({ href, prefetch, scroll, ...props }) => React.createElement('a', {
    ...props, href: typeof href === 'string' ? href : href.pathname,
  }),
  '@capacitor/core': { Capacitor: { isNativePlatform: () => false } },
  '@capacitor/push-notifications': { PushNotifications: {} },
  '../lib/account-access': { readRequestAccountSession: req => req.session },
  '../lib/jagd-news-server': { getInitialJagdNews: () => ({ items: [], sources: [] }) },
  '../lib/revier-moment-server': {
    getRevierMoment: () => ({}), getRevierMomentPreview: () => ({ prompt: 'Testfrage', topicTitle: 'Test' }),
  },
})('pages/index.js');

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const safari = iphone + ' Version/18.0 Safari/604.1';
const android = 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/133.0 Mobile Safari/537.36 JagdlateinMapLocationV1';
const view = async (userAgent, loggedIn) => {
  const { props } = await home.getServerSideProps({ req: { headers: { 'user-agent': userAgent }, session: loggedIn } });
  return React.createElement(home.default, props);
};
const links = node => [...node.querySelectorAll('a')].map(a => a.getAttribute('href'));
const one = (node, selector) => {
  const found = node.querySelectorAll(selector);
  assert.equal(found.length, 1, selector);
  return found[0];
};

function verifyHome(window, native, loggedIn) {
  const main = one(window.document, 'main');
  assert.equal(one(main, 'h1').textContent.trim(), 'Jagdlatein');
  const mark = one(main, 'h1 img');
  assert.equal(mark.alt, '');
  assert.equal(mark.getAttribute('src'), createLoader()('lib/brand-config.js').siteBranding.icon192);
  const account = one(main, loggedIn ? 'a[href="/konto"]' : 'a[href="/login?next=/"]');
  assert.equal(account.textContent.trim(), loggedIn ? 'Mein Konto' : 'Anmelden');
  assert.equal([...main.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Abmelden').length, Number(loggedIn));
  if (!loggedIn) one(main, 'a[href="/preise"]');
  for (const href of ['/mein-revier', '/fotohelfer', '/revierduell', '/tagesquiz']) one(main, 'a[href="' + href + '"]');
  const storeLinks = links(main).filter(url => /^https:\/\/(?:apps\.apple\.com|play\.google\.com)\//.test(url));
  if (native) {
    assert.deepEqual(storeLinks, []);
    assert.equal(main.querySelector('img[src^="/stores/"], a[href^="/app"], img[src$="/hirsch.jpg"]'), null);
    const launch = one(main, 'nav[aria-label="Schnellstart"]');
    assert.equal(launch.closest('header'), main.firstElementChild);
    assert.equal(main.querySelector('nav'), launch);
    assert.deepEqual(links(launch), ['/mein-revier', '/lernen']);
    assert.deepEqual([...launch.querySelectorAll('strong')].map(b => b.textContent), ['Mein Revier', 'Lernen']);
    for (const link of launch.querySelectorAll('a')) {
      one(main, 'a[href="' + link.getAttribute('href') + '"]');
      const symbol = one(link, 'svg[aria-hidden="true"]');
      assert.ok(Number(symbol.getAttribute('width')) >= 48 && Number(symbol.getAttribute('height')) >= 48);
      assert.equal(link.closest('details, dialog, [hidden], [inert]'), null);
    }
  } else {
    assert.equal(main.querySelector('nav[aria-label="Schnellstart"]'), null);
    assert.equal(storeLinks.length, 2);
    assert.ok(storeLinks.some(url => url.includes('/app/jagdlatein/id6819820561')));
    assert.ok(storeLinks.some(url => url.includes('/store/apps/details?id=de.jagdlatein.app')));
    one(main, 'a[href="/app#vorschau"]');
    one(main, 'a[href="/app"]');
    one(main, 'img[src$="/hirsch.jpg"]');
  }

  const social = one(main, 'nav[aria-label="Jagdlatein folgen"]');
  assert.equal(social.previousElementSibling, main.firstElementChild);
  assert.ok(main.firstElementChild.contains(account));
  assert.deepEqual(links(social), [
    'https://whatsapp.com/channel/0029VbBQe6jD8SDpuh6q2y2v',
    'https://www.facebook.com/share/1FRELdRuAP/',
    'https://instagram.com/jagdlatein',
  ]);
  for (const link of social.querySelectorAll('a')) {
    assert.equal(link.getAttribute('aria-label'), 'Jagdlatein auf ' + link.textContent.trim());
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'));
    one(link, 'svg[aria-hidden="true"]');
    assert.equal(link.closest('details, dialog, [hidden], [inert]'), null);
  }
  const directory = one(main, 'section[aria-labelledby="home-knowledge-heading"]');
  assert.ok(social.compareDocumentPosition(directory) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(directory.querySelector('details, summary, dialog, [role="dialog"], [hidden], [inert], select'), null);
  const categories = one(directory, '[data-category-list]');
  assert.equal(learningCategoryDetails.length, 12);
  assert.deepEqual(links(categories), learningCategoryDetails.map(c => '/lernen/' + c.slug));
  assert.deepEqual([...categories.querySelectorAll('strong')].map(el => el.textContent), learningCategoryDetails.map(c => c.title));
  const groups = one(directory, 'nav[aria-label="Wichtige Lernangebote"]');
  const shortcuts = [...groups.querySelectorAll('section')];
  assert.deepEqual(shortcuts.map(section => one(section, 'h3').textContent), ['Üben', 'Nachschlagen', 'Austauschen']);
  assert.deepEqual(shortcuts.map(links), [
    [...(native ? [] : ['/lernen']), '/lernen/lernkarten', '/quiz-app', '/lernen/pruefungsgespraech', '/jagdpraxis'],
    ['/wildkunde', '/lernen/tierstimmen', '/lernen/jagdhunde', '/glossar', '/lernen/videos', '/lernen/wissen-fuers-revier'],
    ['/community', '/news'],
  ]);
  assert.equal(new Set(links(directory)).size, links(directory).length);
  const form = one(main, 'form[role="search"]');
  const input = one(main, 'input[type="search"]');
  assert.equal(form.method, 'get');
  assert.equal(input.form, form);
  one(form, 'button[type="submit"]');
  input.value = 'Gämse & Reh';
  const url = new URL(form.action);
  url.search = new URLSearchParams(new window.FormData(form));
  assert.equal(url.href, 'https://example.invalid/lernen?q=G%C3%A4mse+%26+Reh#lernen-suche');
}

for (const [name, ua, native] of [['Android', android, true], ['iOS', iphone, true], ['mobile Safari', safari, false]]) {
  for (const signedIn of [false, true]) test(name + ' has one open directory and the correct first actions, signed in = ' + signedIn, async () => {
    const { window } = new JSDOM(renderToString(await view(ua, signedIn)), { url: 'https://example.invalid/' });
    try { verifyHome(window, native, signedIn); } finally { window.close(); }
  });
}

test('A native bridge discovered during hydration replaces the complete browser header and shortcuts, including after login', async () => {
  const guest = await view(safari, false);
  const { window } = new JSDOM('<div id="root">' + renderToString(guest) + '</div>', { url: 'https://example.invalid/' });
  const { document, navigator } = window;
  const errors = [], requests = [], previous = new Map();
  Object.defineProperty(navigator, 'userAgent', { value: safari });
  Object.defineProperty(window, 'jagdlateinPhotoCapture', { value: true });
  let root;
  try {
    for (const [key, value] of Object.entries({ window, document, navigator, IS_REACT_ACT_ENVIRONMENT: true, fetch: url => requests.push(url) })) {
      previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, { value, configurable: true });
    }
    verifyHome(window, false, false);
    await React.act(async () => {
      root = local('react-dom/client').hydrateRoot(document.getElementById('root'), guest, { onRecoverableError: e => errors.push(e) });
    });
    verifyHome(window, true, false);
    await React.act(async () => root.render(await view(safari, true)));
    verifyHome(window, true, true);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    if (root) await React.act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const { NextRequest } = local('next/server');
const origin = 'https://jagdlatein.de';
const pages = ['/', '/app', '/preise', '/hilfe', '/news', '/fotohelfer', '/revierduell', '/impressum', '/datenschutz'];
const router = { isReady: false };
const empty = () => null;
const load = createLoader({
  'next/head': ({ children }) => React.createElement(React.Fragment, null, children),
  'next/router': { useRouter: () => router },
  '../components/GlobalHomeButton': empty, '../components/UsageTelemetry': empty,
  '../styles/AppBase.css': {},
  './lib/account-session-edge': { JL_ACCOUNT_COOKIE: 'synthetic', readAccountSessionEdge: async () => null },
});

async function publicDocument(file, type) {
  let output = '', ended = 0;
  const headers = new Headers();
  await load('pages/' + file + '.js').getServerSideProps({
    req: { headers: { host: 'preview.invalid' } },
    res: { setHeader: (name, value) => headers.set(name, value), write: s => { output += s; }, end: () => { ended++; } },
  });
  assert.equal(ended, 1);
  assert.equal(headers.get('content-type'), type);
  return output;
}

test('The sitemap and crawler policy consistently point at the public host, even in a preview', async () => {
  const old = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://preview.invalid/';
    const xml = await publicDocument('sitemap.xml', 'application/xml');
    const robots = await publicDocument('robots.txt', 'text/plain');
    assert.deepEqual(Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]), pages.map(p => origin + p));
    assert.equal(robots, 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml');
    assert.doesNotMatch(xml, /preview\.invalid|\/login|\/quiz|\/glossar|\/mein-revier|\.html|utm_|#/);
  } finally {
    if (old === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = old;
  }
});

test('Every advertised address is anonymous and free of Next and Vercel redirects, while paid pages stay protected', async () => {
  const { middleware } = load('middleware.js');
  const rules = [...require('../vercel.json').redirects, ...await require('../next.config.js').redirects()];
  for (const p of pages) {
    const response = await middleware(new NextRequest(origin + p));
    assert.equal(response.headers.get('x-middleware-next'), '1', p);
    assert.equal(response.headers.get('location'), null, p);
    assert.equal(rules.some(r => r.source === p), false, p);
  }
  for (const p of ['/glossar', '/quiz-app/run', '/mein-revier']) {
    const response = await middleware(new NextRequest(origin + p));
    assert.equal(response.status, 307, p);
    assert.ok(['/login', '/preise'].includes(new URL(response.headers.get('location')).pathname), p);
  }
});

test('Layout canonicals are stable during hydration and never include queries, fragments or protected paths', () => {
  const App = load('pages/_app.js').default;
  const { layoutCanonical } = load('lib/public-search-pages.js');
  for (const pathname of pages) {
    for (const isReady of [false, true]) {
      Object.assign(router, { pathname, isReady, asPath: pathname + '?next=%2Fquiz&ref=example#anchor' });
      const html = renderToStaticMarkup(React.createElement(App, { Component: empty, pageProps: {} }));
      const links = html.match(/<link [^>]*rel="canonical"[^>]*>/g) || [];
      if (['/', '/app'].includes(pathname)) assert.equal(links.length, 0, 'Page already owns its canonical');
      else {
        assert.equal(links.length, 1);
        assert.ok(links[0].includes('href="' + origin + pathname + '"'));
        assert.doesNotMatch(links[0], /next=|ref=example|anchor/);
      }
    }
  }
  for (const path of ['/login', '/review-login', '/admin', '/konto', '/community/[id]', '/mein-revier', '/quiz', '/preise?x=1', '//example.invalid', undefined]) {
    assert.equal(layoutCanonical(path), null);
  }
});

test('The independent store document stays available and references the public privacy policy via HTTP', async () => {
  const headers = await require('../next.config.js').headers();
  const links = headers.flatMap(rule => rule.headers.filter(h => h.key.toLowerCase() === 'link').map(h => [rule.source, h.value]));
  assert.deepEqual(links, [['/datenschutzerklaerung.html', '<' + origin + '/datenschutz>; rel="canonical"']]);
  const { layoutCanonical } = load('lib/public-search-pages.js');
  assert.equal(layoutCanonical('/datenschutz'), origin + '/datenschutz');
});

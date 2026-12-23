const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { webcrypto } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const pr = createRequire(path.join(root, 'package.json'));
const swc = pr('next/dist/build/swc');
const sharp = pr('sharp');
const { NextRequest, NextResponse } = pr('next/server');
const cache = new Map();
const context = vm.createContext({ process: { env: { JL_SESSION_SECRET: 'isolated-public-paths-test-key-at-least-32-bytes' } },
  Buffer, Response, Request, Headers, crypto: webcrypto, TextEncoder, TextDecoder, atob, URL, AbortSignal, Date,
  fetch: () => { throw new Error('Tests must never call the network'); } });
function load(relative) {
  const filename = path.join(root, relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  // Real bundled JSON shares the module's realm. Parsing in the host realm
  // incorrectly fails the application's deliberate plain-record validation.
  if (filename.endsWith('.json')) return vm.runInContext(`JSON.parse(${JSON.stringify(fs.readFileSync(filename, 'utf8'))})`, context);
  const { code } = swc.transformSync(fs.readFileSync(filename, 'utf8'), { filename, disableNextSsg: true,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, target: 'es2022' }, module: { type: 'commonjs' } });
  const mod = { exports: {} }; cache.set(filename, mod);
  const req = id => {
    if (id === 'next/server') return { NextResponse };
    if (id === '@supabase/supabase-js') return { createClient: () => { throw new Error('Anonymous requests must not touch the database'); } };
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)));
    return pr(id);
  };
  vm.runInContext(`(function(require,module,exports){${code}\n})`, context)(req, mod, mod.exports);
  return mod.exports;
}
const { learningImagePaths } = load('lib/learning-image-paths.js');
const { middleware } = load('middleware.js');
const request = pathname => new NextRequest(`https://jagdlatein.test${pathname}`);

test('Only the eight exact public branding images and legacy social image bypass account checks', async () => {
  const { brandingAssetPaths } = load('lib/brand-config.js');
  assert.equal(brandingAssetPaths.length, 8);
  assert.equal(new Set(brandingAssetPaths).size, 8);
  for (const pathname of [...brandingAssetPaths, '/og.png']) {
    const bytes = fs.readFileSync(path.join(root, 'public', pathname));
    assert.equal((await sharp(bytes).metadata()).format, 'png');
    const response = await middleware(request(pathname));
    assert.equal(response.headers.get('x-middleware-next'), '1', pathname);
    assert.equal(response.headers.get('location'), null, pathname);
  }
  for (const pathname of ['/branding', '/branding/private.png', '/branding/private.json', '/branding/jagdlatein-2026-10-29.png.bak',
    '/branding/jagdlatein-2026-10-29.png/private', '/branding/JAGDLATEIN-2026-10-29.png', '/branding/og-2026-10-29.png/answers', '/og.png.bak']) {
    const response = await middleware(request(pathname));
    assert.equal(response.headers.get('x-middleware-next'), null, pathname);
    assert.equal(new URL(response.headers.get('location')).pathname, '/preise', pathname);
  }
});

const reviewedPhotos = JSON.parse(fs.readFileSync(path.join(root, 'data/reviews/wildlife-photo-provenance-2026-10-04.json'), 'utf8')).assets;
for (const pathname of [...reviewedPhotos.map(photo => `/wildkunde/${path.posix.basename(photo.src)}`), '/marderhund.jpg']) test(`Retired photograph ${pathname} is absent and has no public middleware exception`, async () => {
  assert.equal(learningImagePaths.includes(pathname), false);
  assert.equal(fs.existsSync(path.join(root, 'public', pathname)), false);
  const response = await middleware(request(pathname));
  assert.equal(response.headers.get('x-middleware-next'), null);
  assert.equal(new URL(response.headers.get('location')).pathname, '/preise');
});
test('Every reviewed wildlife photo decodes, has the recorded dimensions/hash and remains available without a paid account', async () => {
  assert.equal(reviewedPhotos.length, 47);
  assert.equal(new Set(reviewedPhotos.map(photo => photo.slug)).size, 47);
  const { createHash } = require('node:crypto');
  for (const photo of reviewedPhotos) {
    const bytes = fs.readFileSync(path.join(root, 'public', photo.src));
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'jpeg', photo.slug);
    assert.equal(metadata.width, photo.width, photo.slug); assert.equal(metadata.height, photo.height, photo.slug);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), photo.sha256, photo.slug);
    assert.ok(photo.author && photo.credit && photo.creditUrl && photo.license && photo.licenseUrl, photo.slug);
    assert.ok(photo.sourcePage.startsWith('https://commons.wikimedia.org/wiki/File:'), photo.slug);
    assert.ok(learningImagePaths.includes(photo.src), photo.slug);
    assert.equal((await middleware(request(photo.src))).headers.get('x-middleware-next'), '1', photo.slug);
    const route = photo.slug === 'hirsch' ? 'rotwild' : photo.slug;
    const page = fs.readFileSync(path.join(root, 'pages/wildkunde', `${route}.js`), 'utf8');
    assert.ok(page.includes(`<WildlifePhoto slug="${route}" />`), route);
  }
  const blackGrouse = reviewedPhotos.find(photo => photo.slug === 'birkhuhn');
  assert.ok(blackGrouse.sourcePage.includes('48203418512'), 'Actual photo replaces historical drawing');
  const hoodedCrow = reviewedPhotos.find(photo => photo.slug === 'nebelkraehe');
  assert.ok(hoodedCrow.sourcePage.includes('Kristiansand'), 'Species photo replaces documented hybrid');
});

test('Every published learning image path is exact, unique and backed by a real file', () => {
  assert.equal(new Set(learningImagePaths).size, learningImagePaths.length);
  assert.ok(learningImagePaths.every(pathname => /^\/(?:lernen|wildkunde)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.jpg$/.test(pathname)));
  assert.ok(learningImagePaths.every(pathname => fs.existsSync(path.join(root, 'public', pathname))));
});

test('Only the sixteen exact media attribution documents are public; neighboring files and learning access remain guarded', async () => {
  const { mediaExperienceDocumentationPaths } = load('lib/media-experience-asset-paths.js');
  assert.deepEqual(Array.from(mediaExperienceDocumentationPaths), [
    '/lernen/videos-2026-10-26/mediennachweise.json',
    '/lernen/videos-2026-10-26/MEDIEN-LIZENZEN.md',
    '/lernen/videos-2026-11-01/mediennachweise.json',
    '/lernen/videos-2026-11-01/MEDIEN-LIZENZEN.md',
    '/lernen/videos-pruefungswissen-2026-11-01/mediennachweise.json',
    '/lernen/videos-pruefungswissen-2026-11-01/MEDIEN-LIZENZEN.md',
    '/lernen/videos-wildarten-2026-11-01/mediennachweise.json',
    '/lernen/videos-wildarten-2026-11-01/MEDIEN-LIZENZEN.md',
    '/lernen/videos-wildkunde-2026-11-01/mediennachweise.json',
    '/lernen/videos-wildkunde-2026-11-01/MEDIEN-LIZENZEN.md',
    '/lernen/videos-2026-11-15/mediennachweise.json',
    '/lernen/videos-2026-11-15/MEDIEN-LIZENZEN.md',
    '/lernen/videos-saeugetiere-2026-11-15/mediennachweise.json',
    '/lernen/videos-saeugetiere-2026-11-15/MEDIEN-LIZENZEN.md',
    '/lernen/videos-2026-11-25/mediennachweise.json',
    '/lernen/videos-2026-11-25/MEDIEN-LIZENZEN.md',
  ]);
  for (const pathname of mediaExperienceDocumentationPaths) {
    assert.ok(fs.existsSync(path.join(root, 'public', pathname)));
    const response = await middleware(request(pathname));
    assert.equal(response.headers.get('x-middleware-next'), '1');
    assert.equal(response.headers.get('location'), null);
    for (const neighbor of [`${pathname}.bak`, `${pathname}/private`]) {
      const guarded = await middleware(request(neighbor));
      assert.equal(guarded.headers.get('x-middleware-next'), null, neighbor);
      assert.equal(new URL(guarded.headers.get('location')).pathname, '/preise', neighbor);
    }
  }
  for (const pathname of [
    '/lernen/videos-2026-11-25/private.json',
    '/lernen/videos-2026-11-25/loesungen.json',
    '/lernen/videos-2026-11-25/mediennachweise.json/extra',
    '/lernen/videos-2026-11-25/original.webm',
    '/lernen/videos-2026-11-25',
    '/lernen/videos-2026-10-26/private.json',
    '/lernen/videos-2026-10-26/mediennachweise.json.bak',
    '/lernen/videos-2026-10-26/mediennachweise.json/private',
    '/lernen/videos-2026-10-26/MEDIEN-LIZENZEN.md.bak',
    '/lernen/videos-2026-10-26/loesungen.json',
    '/lernen/videos-2026-11-01/private.json',
    '/lernen/videos-2026-11-01/mediennachweise.json.bak',
    '/lernen/videos-2026-11-01/mediennachweise.json/private',
    '/lernen/videos-2026-11-01/MEDIEN-LIZENZEN.md.bak',
    '/lernen/videos-2026-11-01/loesungen.json',
    '/lernen/videos-2026-11-01',
    '/lernen/videos-pruefungswissen-2026-11-01/private.json',
    '/lernen/videos-pruefungswissen-2026-11-01/mediennachweise.json.bak',
    '/lernen/videos-pruefungswissen-2026-11-01/mediennachweise.json/private',
    '/lernen/videos-pruefungswissen-2026-11-01/MEDIEN-LIZENZEN.md.bak',
    '/lernen/videos-pruefungswissen-2026-11-01/loesungen.json',
    '/lernen/videos-pruefungswissen-2026-11-01',
    '/lernen/videos-wildarten-2026-11-01/private.json',
    '/lernen/videos-wildarten-2026-11-01/mediennachweise.json.bak',
    '/lernen/videos-wildarten-2026-11-01/mediennachweise.json/private',
    '/lernen/videos-wildarten-2026-11-01/MEDIEN-LIZENZEN.md.bak',
    '/lernen/videos-wildarten-2026-11-01/loesungen.json',
    '/lernen/videos-wildarten-2026-11-01/graugans-auffliegen.mp4',
    '/lernen/videos-wildarten-2026-11-01',
    '/lernen/videos-wildkunde-2026-11-01/private.json',
    '/lernen/videos-wildkunde-2026-11-01/mediennachweise.json.bak',
    '/lernen/videos-wildkunde-2026-11-01/mediennachweise.json/private',
    '/lernen/videos-wildkunde-2026-11-01/MEDIEN-LIZENZEN.md.bak',
    '/lernen/videos-wildkunde-2026-11-01/loesungen.json',
    '/lernen/videos-wildkunde-2026-11-01',
    '/lernen/videos-2026-11-15/private.json',
    '/lernen/videos-2026-11-15/loesungen.json',
    '/lernen/videos-2026-11-15',
    '/lernen/videos-saeugetiere-2026-11-15/private.json',
    '/lernen/videos-saeugetiere-2026-11-15/loesungen.json',
    '/lernen/videos-saeugetiere-2026-11-15',
    '/lernen/pruefungswissen-2026-11-01/private.jpg',
    '/lernen/pruefungswissen-2026-11-01/blaesshuhn-schwimmlappen.jpg.bak',
    '/lernen/pruefungswissen-2026-11-01/private.json',
    '/lernen/videos-2026-10-26', '/lernen/wildtier-videofaelle', '/lernen/wildjahr',
    '/kurse/wissen-rehwild-jahreslauf', '/konto',
  ]) {
    const response = await middleware(request(pathname));
    assert.equal(response.headers.get('x-middleware-next'), null, pathname);
    assert.equal(new URL(response.headers.get('location')).pathname, pathname === '/konto' ? '/login' : '/preise', pathname);
  }
});

for (const pathname of ['/impressum', '/datenschutz', '/datenschutzerklaerung.html', '/robots.txt', '/sitemap.xml']) test(`${pathname} is available to a guest`, async () => {
  const response = await middleware(request(pathname)); assert.equal(response.headers.get('x-middleware-next'), '1');
});

test('Opening exact portraits and public documents never opens lessons, PDFs or unknown file paths', async () => {
  for (const pathname of ['/wildkunde/biber', '/wildkunde/private.jpg', '/wildkunde/biber.jpg/private', '/wildkunde/biber.json',
    '/wildkunde/BIBER.jpg', '/wildkunde/biber.jpg.bak', '/lernen/private.jpg', '/ebook.pdf', '/protected/ebook',
    '/lernen/lernkarten', '/lernen/lernkarten-drucken', '/lernen/lernkarten/jagdlatein-lernkarten.pdf',
    '/datenschutz/private', '/datenschutzerklaerung.html/private', '/datenschutzerklaerung.html.bak',
    '/private.html', '/impressum.pdf', '/robots.txt/private', '/sitemap.xml.bak']) {
    const response = await middleware(request(pathname)); const target = new URL(response.headers.get('location'));
    assert.equal(target.pathname, '/preise', pathname); assert.equal(target.searchParams.get('next'), pathname);
  }
});

for (const relative of ['account', 'community', 'lernen/offline', 'lernen/suche', 'lernen/lernkarten']) test(`Public media exceptions do not grant anonymous access to /api/${relative}`, async () => {
  // APIs use their own account guard, independent of static middleware exceptions.
  const response = await load(`app/api/${relative}/route.js`).GET(request(`/api/${relative}`));
  assert.equal(response.status, 401); assert.match(response.headers.get('cache-control'), /no-store/);
});

test('The SunCalc notice matches the installed distribution and is public only at the exact path', async () => {
  const route = '/licenses/suncalc.txt';
  const file = relative => fs.readFileSync(path.join(root, relative), 'utf8').replace(/\r\n/g, '\n').trim();
  assert.equal(file('public' + route), file('node_modules/suncalc/LICENSE'));
  const notice = await middleware(request(route));
  assert.equal(notice.headers.get('x-middleware-next'), '1');
  assert.equal(notice.headers.get('location'), null);
  for (const other of ['/licenses', '/licenses/suncalc.txt.bak', '/licenses/suncalc.txt/private', '/licenses/other.txt', '/mein-revier']) {
    const response = await middleware(request(other));
    assert.equal(response.headers.get('x-middleware-next'), null, other);
    assert.equal(new URL(response.headers.get('location')).pathname, other === '/mein-revier' ? '/login' : '/preise');
  }
});

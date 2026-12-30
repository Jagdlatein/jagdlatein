const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const Link = ({ href, children, ...props }) => React.createElement('a', { href, ...props, prefetch: undefined }, children);
const load = createLoader({ 'next/link': Link, './LearningCategoryMenu': { __esModule: true, default: () => React.createElement('nav', { 'aria-label': 'Bestehende Lernkategorien' }) } });
const catalog = load('lib/revier-sources.js');
const { examCountries } = load('lib/exam-profile.js');

test('Dedicated homepage entry precedes the open categories and direct shortcuts', () => {
  const Home = load('components/HomeKnowledgeNavigation.js').default;
  const html = renderToStaticMarkup(React.createElement(Home));
  const entry = html.indexOf('href="/mein-revier"');
  assert.ok(entry > 0);
  assert.doesNotMatch(html, /<details|<summary|<dialog/);
  assert.ok(entry < html.indexOf('aria-label="Bestehende Lernkategorien"'));
  assert.ok(entry < html.indexOf('aria-label="Wichtige Lernangebote"'));
  assert.match(html, /aria-label="Mein Revier öffnen"/);
  assert.match(html, /Revier · Meldungen · Google Earth/);
  assert.doesNotMatch(html.slice(entry, html.indexOf('</a>', entry)), /immer aktuell|Live|vollständig|garantiert/i);
  assert.match(html, /Bestehende Lernkategorien/);
});

test('All51 region choices distinguish selected source pilots from unavailable monitoring', () => {
  const pilots = new Set(['CH:ZH', 'CH:BE', 'AT:OOE', 'DE:BW']);
  let count = 0;
  for (const country of examCountries) for (const region of country.regions) {
    count++;
    const sources = catalog.getRevierSources(country.code, region.code);
    const coverage = catalog.getRevierCoverage(country.code, region.code);
    assert.equal(coverage.status, pilots.has(`${country.code}:${region.code}`) ? 'pilot' : 'unavailable');
    assert.equal(sources.length > 0, coverage.status === 'pilot');
    assert.ok(sources.every(source => source.country === country.code && source.region === region.code && source.scope === 'region'));
    assert.doesNotMatch(coverage.description, /vollständig erfasst|immer aktuell|Jagen erlaubt/);
    if (!sources.length) assert.equal(coverage.label, 'Noch keine geprüften Meldungsquellen eingerichtet');
  }
  assert.equal(count, 51);
});

test('Source registry is fixed, unique, HTTPS-only and isolated from caller mutations', () => {
  assert.equal(catalog.revierSources.length, 7);
  assert.equal(new Set(catalog.revierSources.map(source => source.id)).size, 7);
  const hosts = new Set(['www.zh.ch', 'www.weu.be.ch', 'www.land-oberoesterreich.gv.at', 'www.wildtierportal-bw.de']);
  for (const source of catalog.revierSources) {
    const url = new URL(source.url);
    assert.equal(url.protocol, 'https:'); assert.ok(hosts.has(url.hostname));
    assert.equal(url.username, ''); assert.equal(url.password, '');
    assert.ok(Object.isFrozen(source)); assert.ok(Object.isFrozen(source.extraction));
    assert.ok(source.extraction.startText.length > 5); assert.ok(source.extraction.endText.length > 5);
    assert.equal(source.gatewayCheckedOn, '2026-11-28');
    assert.equal(source.reviewedOn, undefined, 'Gateway verification cannot imply complete legal review');
  }
  const first = catalog.getRevierSources('CH', 'ZH'); first.pop();
  assert.equal(catalog.getRevierSources('CH', 'ZH').length, 3);
});

test('Invalid and mismatched selections never leak another region or synthesize a fallback feed', () => {
  for (const [country, region] of [[null, 'ZH'], ['ch', 'ZH'], ['CH', 'zh'], ['DE', 'ZH'], ['AT', 'BW'], ['https://evil.invalid', 'ZH'], ['CH', ['ZH']], ['CH', '__proto__']]) {
    assert.deepEqual(catalog.getRevierSources(country, region), []);
    assert.equal(catalog.getRevierCoverage(country, region).status, 'unavailable');
  }
});

test('Verified boundary service preserves the dated source and unconfirmed legal currency', () => {
  const zh = catalog.getRevierCoverage('CH', 'ZH').boundary;
  const historic = load('lib/revier-boundary-sources.js').getRevierBoundarySourceById('ch-zh-jagdreviere-20240909');
  assert.equal(historic.datasetDate, '2024-09-09'); assert.equal(historic.license, 'CC0 1.0');
  assert.match(historic.description, /Schutzgebietsobjekte/); assert.match(historic.description, /nicht bestätigt/);
  assert.equal(zh.status, 'available'); assert.equal(zh.datasetDate, '2026-12-03');
  assert.equal(zh.license, 'OGD – freie Nutzung und Weitergabe'); assert.equal(zh.serviceVerified, true);
  assert.match(zh.description, /Elf Objekte ohne Jagdbezirk/); assert.match(zh.description, /nicht bestätigt/);
  assert.equal(zh.url, 'https://geolion.zh.ch/geodatensatz/321');
  const bern = catalog.getRevierCoverage('CH', 'BE').boundary;
  assert.equal(bern.status, 'available'); assert.equal(bern.datasetDate, '2026-01-01');
  assert.match(bern.description, /keine privaten Pachtreviere/);
  for (const [country, region] of [['CH', 'UR'], ['AT', 'OOE'], ['DE', 'BW']]) {
    const boundary = catalog.getRevierCoverage(country, region).boundary;
    assert.equal(boundary.status, 'unavailable');
    assert.match(boundary.description, /eigene Angabe/);
  }
});

test('Main menu and lower history track only concrete Revier view selections', () => {
  const source = fs.readFileSync(path.join(root, 'components/GlobalHomeButton.js'), 'utf8');
  assert.match(source, /\{ href: "\/mein-revier", title: "Mein Revier", icon: "compass" \}/);
  assert.match(source, /"\/mein-revier": \["revier", "ansicht"\]/);
});

test('Registration offers a voluntary setup destination without changing authentication or requesting notification consent', () => {
  const loginLoad = createLoader({ 'next/link': Link, 'next/router': { useRouter: () => ({ query: { next: '/konto' } }) },
    '../components/LearningToolLayout': { __esModule: true, default: ({ children }) => React.createElement('main', null, children) } });
  const Login = loginLoad('pages/login.js').default;
  const html = renderToStaticMarkup(React.createElement(Login, { registration: true, allowRegistration: true }));
  assert.match(html, /href="\/registrieren\?next=%2Fmein-revier%3Feinrichten%3D1"/);
  assert.match(html, /Mein Revier einrichten/);
  assert.match(html, /type="email"/); assert.equal((html.match(/<form\b/g) || []).length, 1);
  assert.doesNotMatch(html, /type="checkbox"|checked|Benachrichtigungen aktiviert/);
  const ordinaryLogin = renderToStaticMarkup(React.createElement(Login, { allowRegistration: false }));
  assert.doesNotMatch(ordinaryLogin, /Mein Revier einrichten/);
  const source = fs.readFileSync(path.join(root, 'pages/login.js'), 'utf8');
  assert.match(source, /registrationMode && step === "email" &&/);
  assert.match(source, /href="\/registrieren\?next=%2Fmein-revier%3Feinrichten%3D1"/);
  assert.match(source, /freiwillig/);
  assert.match(source, /entscheidest separat über Benachrichtigungen/);
  assert.match(source, /body: JSON\.stringify\(verify \? \{ email: cleanEmail, code \} : \{ email: cleanEmail \}\)/);
  assert.doesNotMatch(source, /requestPermission|revierOptIn|notificationConsent/);
});

// Only rendered page fixtures. No sessions, network, store actions or personal data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');
const load = createLoader({
  'next/head': () => null,
  'next/link': ({ prefetch, scroll, shallow, ...props }) => React.createElement('a', props),
  '@capacitor/core': { Capacitor: { isNativePlatform: () => false } },
  '@capacitor/push-notifications': { PushNotifications: {} },
  '../lib/account-access': {}, '../lib/revier-moment-server': {}, '../lib/jagd-news-server': {},
  '../components/RevierMomentEntry': () => null,
});
function page(name, props) {
  const Page = load('pages/' + name + '.js').default;
  return JSDOM.fragment(renderToStaticMarkup(React.createElement(Page, props))).querySelector('main');
}

test('Home shows the three social links just below the title section, before stores and learning', () => {
  for (const loggedIn of [false, true]) {
    const main = page('index', { loggedIn, initialNews: { items: [], sources: [] } });
    const before = (a, b) => assert.ok(a.compareDocumentPosition(b) & a.DOCUMENT_POSITION_FOLLOWING);
    const study = main.querySelector('form[aria-label="Jagdwissen durchsuchen"]');
    const social = main.querySelector('nav[aria-label="Jagdlatein folgen"]');
    assert.equal(main.querySelector(loggedIn ? 'a[href="/lernen"]' : 'a[href="/preise"]').textContent.trim(), loggedIn ? 'Weiterlernen' : 'Abo ansehen');
    if (!loggedIn) assert.equal(main.querySelector('a[href="/login?next=/"]').textContent.trim(), 'Anmelden');
    before(main.querySelector('nav[aria-label*="herunterladen"]'), study);
    assert.equal(social.previousElementSibling, main.firstElementChild);
    before(main.querySelector('h1'), social);
    before(social, main.querySelector('nav[aria-label*="herunterladen"]'));
    before(social, study);
    assert.deepEqual([...social.querySelectorAll('a')].map(a => [a.textContent.trim(), new URL(a.href).hostname]), [
      ['WhatsApp', 'whatsapp.com'], ['Facebook', 'www.facebook.com'], ['Instagram', 'instagram.com'],
    ]);
    assert.match(main.querySelector('a[href="/revierduell"]').textContent, /7 Fragen/);
  }
});

test('Help keeps every old deep link and shows all nine destinations inline, including contact and sources', () => {
  const main = page('hilfe');
  const ids = ['anmelden', 'abo', 'geraete', 'kurse', 'offline', 'aktualisieren', 'community', 'kontakt', 'wissensquellen'];
  assert.equal(main.querySelector('details, dialog, [role="dialog"], [hidden]'), null);
  assert.deepEqual([...main.querySelectorAll('nav[aria-label="Hilfethemen"] a')].map(a => a.getAttribute('href')), ids.map(id => '#' + id));
  assert.deepEqual([...main.querySelectorAll('section')].map(s => s.id), ids);
  for (const id of ids) {
    assert.equal(main.querySelectorAll('#' + id).length, 1);
    const section = main.querySelector('#' + id);
    assert.equal(section.getAttribute('tabindex'), '-1');
    assert.equal(section.firstElementChild.tagName, 'H2');
    assert.match(section.firstElementChild.textContent, /\?$/);
  }
  const links = [...main.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(href => !href.startsWith('#'));
  assert.deepEqual(links.sort(), [
    '/konto', '/meine-kurse', '/lernen#lernen-suche', '/meine-kurse', '/lernen#lernen-suche', '/auswertungen',
    'mailto:info@jagdlatein.de', '/login?next=%2Fkonto', '/registrieren?next=%2Fkonto', '/preise', '/konto',
    '/lernen/offline-rucksack', 'mailto:info@jagdlatein.de?subject=Kontol%C3%B6schung', '/datenschutz',
    '/community', 'mailto:info@jagdlatein.de?subject=Hinweis%20zu%20einem%20Lerninhalt', '/lernen/fuenf-minuten',
  ].sort());
});

test('Shorter help keeps sign-in, subscription, safety and learning limits at their destinations', () => {
  const main = page('hilfe');
  function includes(id, ...parts) {
    const text = main.querySelector('#' + id).textContent;
    for (const part of parts) assert.ok(text.includes(part), id + ' – ' + part);
  }
  includes('anmelden', 'neuesten Code', 'zehn Minuten', 'Nach einer Minute', 'kein kostenpflichtiges Abo', 'Testumgebung');
  includes('abo', 'Apple-Aboübersicht', 'PayPal', 'Zugang erneut prüfen', 'verlängert sich automatisch', 'Käufe wiederherstellen', 'Abonnements');
  includes('kontakt', 'keine Passwörter, Anmeldecodes oder Zahlungsdaten', 'kündigt ein laufendes Apple- oder PayPal-Abo nicht automatisch', 'anderen Geräten');
  includes('kurse', 'alle Fragen beantwortet', 'bis zu acht Kursfragen', 'beim Abmelden gelöscht');
  includes('offline', 'Online-Prüfung', 'ersetzt kein gültiges Abo');
  includes('community', 'gewählte Prüfungsregion', 'amtlichen Originalquellen', 'keine fachliche Richtigkeit', 'Blockierte Nutzer');
  includes('wissensquellen', 'unabhängigen Fachquellen', 'geltende amtliche Grundlage', 'keine zweite Messung');
});

test('Public app page separates exam practice and map use without changing its store or subscription links', () => {
  const main = page('app');
  const intro = main.querySelector('#app-title').parentElement;
  const features = main.querySelector('section[aria-label="Das steckt in Jagdlatein"]');
  assert.deepEqual([...features.querySelectorAll('h3')].map(s => s.textContent), ['Deine Jagdprüfung', 'Wild am Ruf erkennen', 'Dein Tag im Revier']);
  assert.match(intro.textContent, /Schweiz.*Österreich.*Deutschland.*Lernkarten.*Quizfragen/);
  assert.match(features.textContent, /Kanton.*Bundesland.*Tierstimmen.*Beobachtungen/);
  const map = [...main.querySelectorAll('#vorschau figcaption')].find(s => s.querySelector('strong').textContent === 'Mein Revier');
  assert.match(map.textContent, /Hochsitze.*Sichtungen.*Karte/);
  const social = main.querySelector('header nav[aria-label="Jagdlatein folgen"]');
  assert.ok(social.compareDocumentPosition(main.querySelector('#app-title')) & social.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(main.querySelectorAll('nav[aria-label="Jagdlatein folgen"]').length, 1);
  const profiles = social.querySelectorAll('a');
  assert.deepEqual([...profiles].map(a => a.textContent.trim()), ['WhatsApp', 'Facebook', 'Instagram']);
  assert.deepEqual([...profiles].map(a => a.getAttribute('href')), [
    'https://whatsapp.com/channel/0029VbBQe6jD8SDpuh6q2y2v',
    'https://www.facebook.com/share/1FRELdRuAP/',
    'https://instagram.com/jagdlatein',
  ]);
  for (const link of profiles) {
    assert.equal(main.querySelectorAll('a[href="' + link.getAttribute('href') + '"]').length, 1);
    assert.equal(link.getAttribute('aria-label'), 'Jagdlatein auf ' + link.textContent.trim());
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noreferrer') && link.relList.contains('noopener'));
    assert.ok(link.querySelector('svg'));
  }
  assert.equal(intro.querySelectorAll('nav[aria-label*="herunterladen"] a').length, 2);
  assert.equal(main.querySelectorAll('a[href="/hilfe#abo"]').length, 1);
});

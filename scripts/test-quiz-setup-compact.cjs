const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || 'jsdom');
const { createLoader, local } = require('./helpers/project-module.cjs');
const React = local('react');
const { renderToStaticMarkup } = local('react-dom/server');

function setup(initialTopic, { ready = true, total = 32 } = {}) {
  const load = createLoader({
    '../lib/use-exam-profile': { useExamProfile: () => ({ ready, profile: ready ? { country: 'AT', region: 'T' } : null }) },
  });
  const QuizSetup = load('components/QuizSetup.js').default;
  return JSDOM.fragment(renderToStaticMarkup(React.createElement(QuizSetup, {
    initialTopic, initialCountry: 'DE',
    commonOptions: { total, topics: [{ name: 'Wildkunde', count: 6 }] },
    countryOptions: [{ code: 'DE', name: 'Deutschland', count: 16 }, { code: 'AT', name: 'Österreich', count: 11 }],
  })));
}

test('The quiz is ready to start before any profile links, with a single category field and the round terms in view', () => {
  const page = setup('Wildkunde');
  assert.equal(page.querySelectorAll('select').length, 1);
  assert.equal(page.querySelector('select').labels[0].textContent, 'Kategorie');
  assert.equal(page.querySelector('fieldset, button, dialog, [role="dialog"], details'), null);
  const start = page.querySelector('a');
  assert.equal(start.getAttribute('href'), '/quiz-app/run?topic=Wildkunde');
  const descriptions = start.getAttribute('aria-describedby').split(' ').map(id => page.getElementById(id).textContent).join(' ');
  assert.match(descriptions, /6 Fragen · 30 Sekunden pro Frage/);
  assert.match(descriptions, /Deutschland, Österreich und die Schweiz/);
  assert.match(page.textContent, /öffentlichen Quiznamen/);
  assert.ok(page.querySelector('a[href="/lernen/pruefungsplan"]'));
});

test('Country selection and the legal scope precede the ranked start, with the regional exercise kept separate', () => {
  const page = setup('Recht');
  assert.match(page.querySelector('fieldset button[aria-pressed="true"]').textContent, /Österreich/);
  assert.match(page.getElementById('quiz-scope').textContent, /keine Prüfungssimulation/);
  assert.match(page.getElementById('quiz-round').textContent, /10 Fragen · 30 Sekunden pro Frage/);
  assert.deepEqual([...page.querySelectorAll('a')].slice(0, 2).map(a => a.getAttribute('href')), [
    '/quiz-app/run?country=AT&topic=Recht', '/jagdrecht/at?region=T&ansicht=uebung',
  ]);
});

test('A pending law profile or an empty pool gives a status instead of an invalid start link', () => {
  const loading = setup('Recht', { ready: false });
  assert.equal(loading.querySelector('fieldset, a[href^="/quiz-app/run"]'), null);
  assert.match(loading.querySelector('[role="status"]').textContent, /Prüfungsprofil wird geladen/);
  const empty = setup('Alle', { total: 0 });
  assert.equal(empty.querySelector('a[href^="/quiz-app/run"]'), null);
  assert.match(empty.querySelector('[role="status"]').textContent, /keine Fragen verfügbar/);
});

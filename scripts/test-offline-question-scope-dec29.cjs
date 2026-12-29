// Use the actual offline reader and course snapshots without storage or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader();
const { getLearningModule } = load('lib/learning-curriculum.js');
const { validateOfflinePack } = load('lib/offline-learning.js');

const filename = path.join(__dirname, 'test-offline-feedback-lesson.cjs');
const source = fs.readFileSync(filename, 'utf8');
const end = source.indexOf('\nfor (const correct of [true, false]) test(');
assert.ok(end > 0 && !source.slice(0, end).includes('\ntest('));
const fixture = new Function('require', source.slice(0, end) + '\nreturn fixture;')(createRequire(filename));

const law = 'wissen-ausbau-rechtsquellen', camera = 'wissen-ausbau-wildkameras';
// Independent expected jurisdictions, including the old all-country tags.
const limits = {
  [law + '-regionen-1']: 'CH',
  [law + '-person-2']: 'AT',
  [law + '-grund-1']: 'CH',
  [camera + '-datenschutzlaender-2']: 'CH',
  [camera + '-bilderzugriff-1']: 'CH',
};
const names = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz' };
function savedCourses() {
  const now = Date.parse('2026-10-29T18:00:00Z');
  const pack = JSON.parse(JSON.stringify({
    version: 1, id: 'offline-scope-test', accountKey: 'isolated-test', createdAt: now, expiresAt: now + 60000,
    courses: [getLearningModule(law), getLearningModule(camera)], photos: [], sounds: [],
  }));
  assert.equal(validateOfflinePack(pack, now), true);
  const questions = pack.courses.flatMap(course => course.questions);
  for (const id of Object.keys(limits)) {
    assert.deepEqual(questions.find(q => q.id === id)?.countries, ['DE', 'AT', 'CH'], id);
  }
  return pack.courses;
}
const countryPicker = () => [...document.querySelectorAll('label')].find(l => l.textContent.startsWith('Land'))?.querySelector('select');
const scope = h => [...h.quiz().querySelectorAll('p')].find(p => p.textContent.startsWith('Geltungsbereich dieser Frage:'))?.textContent;

async function checkRound(h, course, country, count) {
  const questions = course.questions.filter(q => !country || !limits[q.id] || limits[q.id] === country);
  assert.equal(questions.length, count);
  const oldActions = [];
  let score = 0;
  for (const [i, q] of questions.entries()) {
    const quiz = h.quiz();
    const expected = limits[q.id] ? names[limits[q.id]] : country ? 'Deutschland · Österreich · Schweiz' : null;
    const notice = expected ? 'Geltungsbereich dieser Frage: ' + expected : undefined;
    assert.equal(quiz.querySelector('h3').textContent, q.q, q.id);
    assert.ok(quiz.textContent.includes(`Frage ${i + 1} von ${count} · ${score} richtig`), country || q.id);
    assert.equal(scope(h), notice, q.id);
    assert.equal(quiz.querySelector('[role="status"], [data-offline-feedback-lesson]'), null);
    assert.ok(!quiz.textContent.includes(q.explain));
    const options = [...quiz.querySelectorAll('.choices button')];
    assert.equal(options.length, 4);
    assert.ok(options.every(option => !option.disabled && !/correct|wrong/.test(option.className)));
    assert.deepEqual(options.map(option => option.textContent).sort(), q.answers.map(a => a.text).sort());
    const right = !limits[q.id];
    const choice = q.answers.find(a => q.correct.includes(a.id) === right);
    const button = options.find(option => option.textContent === choice.text);
    if (!i) oldActions.push(h.props(button).onClick);
    await h.act(() => button.click());
    if (right) score++;
    assert.ok(quiz.querySelector('[role="status"]').textContent.includes(q.explain));
    assert.equal(scope(h), notice, q.id);
    if (!i || limits[q.id]) {
      oldActions.push(h.props(h.read()).onClick);
      const before = quiz.textContent;
      await h.click('Passende Lektion lesen');
      await h.click('Passende Lektion lesen');
      assert.equal(h.heading().textContent, course.lessons.find(l => l.id === q.lessonId).title);
      assert.equal(quiz.textContent, before);
    }
    if (i + 1 < count) await h.click('Nächste Frage');
  }
  assert.ok(h.quiz().textContent.includes(`${score} von ${count} richtig.`));
  return oldActions;
}

test('Offline law uses only the selected country in original order and retires answered rounds on DE-AT-CH-DE switches', async t => {
  const [course] = savedCourses(), before = JSON.stringify(course);
  const h = await fixture(t, course), href = window.location.href;
  await h.act(() => { h.quiz().open = true; });
  assert.equal(countryPicker().value, 'DE');
  const held = [];
  for (const [country, count] of [['DE', 9], ['AT', 10], ['CH', 11], ['DE', 9]]) {
    if (held.length) {
      await h.act(() => {
        countryPicker().value = country;
        countryPicker().dispatchEvent(new window.Event('change', { bubbles: true }));
      });
      const scrolls = h.scrolls.length;
      await h.act(() => held.forEach(fn => fn()));
      assert.equal(h.scrolls.length, scrolls);
      assert.equal(countryPicker().value, country);
      assert.equal(h.read(), null);
    }
    held.push(...await checkRound(h, course, country, count));
  }
  assert.deepEqual(h.requests, []);
  assert.equal(window.location.href, href);
  assert.equal(JSON.stringify(course), before);
});

test('Offline camera practice keeps the full shared course and shows Switzerland only on its two jurisdiction questions', async t => {
  const [, course] = savedCourses(), before = JSON.stringify(course);
  const h = await fixture(t, course), href = window.location.href;
  assert.equal(countryPicker(), undefined);
  await h.act(() => { h.quiz().open = true; });
  const held = await checkRound(h, course, null, 12);
  await h.click('Noch einmal üben');
  await h.act(() => held.forEach(fn => fn()));
  assert.match(h.quiz().textContent, /Frage 1 von 12 · 0 richtig/);
  assert.equal(h.read(), null);
  assert.equal(countryPicker(), undefined);
  assert.deepEqual(h.requests, []);
  assert.equal(window.location.href, href);
  assert.equal(JSON.stringify(course), before);
});

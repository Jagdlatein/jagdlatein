// Fixed public city coordinates, never an account location. USNO one-day
// reference responses and timezone choices documented in data/reviews/revier-sky-2026-12-23.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const React = local('react');
const load = createLoader();
const { revierSky } = load('lib/revier-sky.js');
const RevierSky = load('components/RevierSky.js').default;
const zurich = Object.freeze([8.54, 47.37]), vienna = [16.37, 48.21], berlin = [13.41, 52.52];

function compareTimes(actual, expected) {
  if (expected === null) return assert.equal(actual, null);
  assert.match(actual, /^\d\d:\d\d$/);
  const mins = hhmm => Number(hhmm.slice(0,2)) * 60 + Number(hhmm.slice(3));
  assert.ok(Math.abs(mins(actual) - mins(expected)) <= 1, actual + ' versus ' + expected);
}

for (const [city, point, day, rise, set, moonrise, moonset, percent, phase] of [
  ['Zürich', zurich, '2026-12-23', '08:11', '16:39', '15:39', '07:52', 99, 'zunehmend'],
  ['Wien', vienna, '2026-06-21', '04:54', '20:59', '12:31', '00:26', 45, 'zunehmend'],
  ['Berlin', berlin, '2026-03-29', '06:48', '19:35', '15:22', '05:43', 86, 'zunehmend'],
  ['Berlin', berlin, '2026-10-25', '06:50', '16:50', '16:04', '05:54', 99, 'zunehmend'],
  ['Zürich', zurich, '2026-12-01', '07:52', '16:37', null, '13:00', 48, 'abnehmend'],
  ['Zürich', zurich, '2026-12-16', '08:07', '16:36', '12:06', null, 42, 'zunehmend'],
]) test('USNO ' + city + ' ' + day + ' including moon events belonging to the local day', () => {
  const sky = revierSky(point, day);
  assert.equal(sky.day, day);
  compareTimes(sky.sunrise, rise);
  compareTimes(sky.sunset, set);
  compareTimes(sky.moonrise, moonrise);
  compareTimes(sky.moonset, moonset);
  assert.equal(sky.moonPercent, percent);
  assert.equal(sky.moonPhase, phase);
});

test('Repeated October hours distinguish both sides of the change using the individual event', () => {
  const early = revierSky(zurich,'2024-10-27').moonrise;
  const late = revierSky(zurich,'2031-10-26').moonset;
  assert.match(early, / MESZ$/);
  assert.match(late, / MEZ$/);
  compareTimes(early.split(' ')[0], '02:37');
  compareTimes(late.split(' ')[0], '02:25');
});

test('No default position, reversed coordinates, impossible dates or silent rollovers', () => {
  for (const point of [null, undefined, [], [8], [47,8], [0,0], [9,Infinity], ['9',47], [NaN,48], [8,47,48], {lat:47,lon:8}]) {
    assert.equal(revierSky(point,'2026-12-23'), null);
  }
  for (const day of [null, undefined, '', ['2024-02-29'], '2026-02-29', '2024-02-30', '2026-1-02', '2100-01-01', '2026-01-01T00:00:00Z']) {
    assert.equal(revierSky(zurich,day), null);
  }
  assert.equal(revierSky(zurich,'2024-02-29').day, '2024-02-29');
});

test('Rounding to whole percentages does not label an exact new or full moon', () => {
  assert.equal(revierSky(zurich,'2026-12-09').moonPhase, 'nahe Neumond');
  assert.equal(revierSky(zurich,'2026-12-24').moonPhase, 'nahe Vollmond');
});

test('Browser timezone does not drive any calendar values', () => {
  const original = process.env.TZ;
  try {
    const atHome = revierSky(vienna,'2026-06-21');
    for (const tz of ['Pacific/Honolulu', 'Pacific/Kiritimati', 'UTC']) {
      process.env.TZ = tz;
      assert.deepEqual(revierSky(vienna,'2026-06-21'), atHome);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('The inline calendar changes day and resets on point and day replacement without GPS, storage, navigation or fetch', async t => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier' });
  const { window } = dom, { document } = window;
  const unexpected = () => assert.fail('No data request or storage operation expected');
  const originals = new Map();
  for (const [key, value] of Object.entries({ window, document, navigator: window.navigator, HTMLElement: window.HTMLElement, IS_REACT_ACT_ENVIRONMENT:true, fetch:unexpected })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable:true, writable:true });
  }
  for (const key of ['localStorage','sessionStorage']) Object.defineProperty(window, key, {get:unexpected});
  Object.defineProperty(window.navigator, 'geolocation', {get:unexpected});
  const host = document.getElementById('root');
  const root = local('react-dom/client').createRoot(host);
  t.after(async () => {
    await React.act(async () => root.unmount());
    window.close();
    for (const [key, old] of originals) {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    }
  });
  const render = (point, day) => React.act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(RevierSky, { point, day }))));
  const input = () => host.querySelector('input');
  const arrow = label => host.querySelector('button[aria-label="' + label + '"]');
  const click = button => React.act(async () => button.click());
  await render(zurich,'2026-12-01');
  assert.match(host.textContent, /keinen Mondaufgang/);
  assert.ok(host.textContent.includes('12 Uhr'));
  assert.match(host.querySelector('[aria-live] svg path').getAttribute('transform'), /scale\(-1/);
  assert.equal(host.querySelector('details').open, false);
  assert.ok(host.querySelector('details a[href="/licenses/suncalc.txt"]'));
  assert.equal(host.querySelector('[role=dialog],dialog'), null);
  await click(arrow('Vortag'));
  assert.equal(input().value,'2026-11-30');
  await click(arrow('Folgetag'));
  assert.equal(input().value,'2026-12-01');
  await React.act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), '2026-12-16');
    input().dispatchEvent(new window.Event('change', {bubbles:true}));
  });
  assert.equal(input().value,'2026-12-16');
  assert.match(host.textContent,/keinen Monduntergang/);
  assert.equal(host.querySelector('[aria-live] svg path').getAttribute('transform'),null);
  await click([...host.querySelectorAll('button')].find(b => b.textContent === 'Zurück zu heute'));
  assert.equal(input().value,'2026-12-01');
  await click(arrow('Folgetag'));
  await render(berlin,'2026-12-01');
  assert.equal(input().value,'2026-12-01');
  await render(berlin,'2026-12-23');
  assert.equal(input().value,'2026-12-23');
  await render(berlin,'2000-01-01');
  assert.equal(arrow('Vortag').disabled,true);
  await render(berlin,'2099-12-31');
  assert.equal(arrow('Folgetag').disabled,true);
  await render(null,'2026-12-23');
  assert.equal(host.querySelector('table'),null);
  assert.match(host.textContent,/Revier mit Grenze/);
  assert.equal(window.location.href,'https://example.invalid/mein-revier');
});

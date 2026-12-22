// Real Canvas, weather hook and day tabs. All locations, hourly MET-shaped
// data, the clock and the own-API responses are isolated test fixtures.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { normalizeRevierForecast, presentRevierForecast } = createLoader()('lib/revier-weather.js');

// Reuse the same StrictMode harness as test-revier-weather-points.cjs.
const file = path.join(__dirname, 'test-revier-weather-refresh.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, ACCOUNT, PREFIX, HOUR, burst } = new Function('require', '__dirname',
  source.slice(0, end) + '\nreturn {fixture,ACCOUNT,PREFIX,HOUR,burst};')(createRequire(file), __dirname);

const midnight = Date.parse('2026-12-04T23:00:00Z'); // 5 December, 00:00 Zurich
const dates = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'];
const iso = instant => new Date(instant).toISOString();
function response(job, warmerBy = 0) {
  const point = JSON.parse(job.request.body);
  const units = { air_temperature: 'celsius', wind_speed: 'm/s', wind_from_direction: 'degrees', precipitation_amount: 'mm' };
  // Every hour is explicitly supplied. No skipped hours or 6 h periods here.
  const timeseries = Array.from({ length: 120 }, (_, index) => {
    const day = Math.floor(index / 24), slot = index % 4;
    return { time: iso(midnight + index * HOUR), data: {
      instant: { details: {
        air_temperature: -5 + day * 3 + slot + warmerBy,
        wind_speed: (slot + 1) * 5, wind_from_direction: slot * 90,
      } },
      next_1_hours: {
        summary: { symbol_code: ['cloudy', 'lightsnow', 'rain', 'sleet'][slot] },
        details: { precipitation_amount: [0, 0.01, 2.5, 0.8][slot] },
      },
    } };
  });
  const raw = { type: 'Feature', geometry: { type: 'Point', coordinates: [point.lon, point.lat] },
    properties: { meta: { units, updated_at: iso(midnight - HOUR) }, timeseries } };
  const cached = normalizeRevierForecast(raw, point, midnight);
  return presentRevierForecast(cached, point, iso(midnight), iso(midnight + 3 * HOUR), midnight);
}

const panel = h => h.container.querySelector('[data-revier-map-weather]');
const section = h => panel(h).querySelector('[data-revier-forecast-days]');
const dayButton = (h, date) => section(h).querySelector('[data-weather-day="' + date + '"]');
const press = (h, button) => h.act(() => { button.focus(); button.click(); });
async function openWeather(t) {
  const h = await fixture(t, {}, { canvas: true, stored: new Map([[PREFIX + ACCOUNT, '0']]) });
  h.setNow(midnight);
  await h.click('Nur Grenzen anzeigen');
  await h.click('Wind & Wetter');
  assert.equal(h.jobs.length, 0);
  await h.click('Prognose laden');
  assert.equal(h.jobs.length, 1);
  await h.respond(h.jobs[0], response(h.jobs[0]));
  assert.deepEqual([...section(h).querySelectorAll('button[data-weather-day]')].map(node => node.dataset.weatherDay), dates);
  return h;
}

test('Every local day opens its own 24 hours in the same map panel, and Alle Tage restores focus without fetching', async t => {
  const h = await openWeather(t), original = section(h), weather = panel(h);
  const pathBefore = h.dom.window.location.href;
  for (const [day, date] of dates.entries()) {
    const button = dayButton(h, date);
    await press(h, button);
    assert.ok(panel(h) === weather && section(h) === original, 'Keep the same panel and day controls');
    assert.equal(h.container.querySelectorAll('[data-weather-hours]').length, 1);
    assert.equal(original.querySelectorAll('[data-weather-day][aria-expanded="true"]').length, 1);
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    const details = original.querySelector('[data-weather-hours]');
    assert.equal(details.dataset.weatherHours, date);
    assert.equal(button.getAttribute('aria-controls'), details.id);
    const table = details.querySelector('table');
    assert.ok(table.getAttribute('aria-label').includes(date.slice(8) + '.12.'));
    assert.deepEqual([...table.querySelectorAll('thead th[scope="col"]')].map(cell => cell.textContent),
      ['Zeit', 'Wetter', '°C', 'Wind auskm/h', 'Niederschlagmm']);
    const rows = [...table.querySelectorAll('tbody tr')];
    assert.equal(rows.length, 24);
    for (const [hour, row] of rows.entries()) {
      const slot = hour % 4, clock = row.querySelector('th[scope="row"] time');
      assert.equal(clock.textContent, String(hour).padStart(2, '0') + ':00');
      assert.equal(clock.dateTime, iso(midnight + (day * 24 + hour) * HOUR));
      const [symbol, temperature, wind, rain] = row.querySelectorAll('td');
      assert.equal(symbol.querySelector('svg[role="img"]').getAttribute('aria-label'), ['Bewölkt', 'Schneefall', 'Regen', 'Schneeregen'][slot]);
      assert.equal(temperature.textContent, String([-5, -2, 1, 4, 7][day] + slot) + '°');
      assert.equal(wind.querySelector('b').textContent, ['N', 'O', 'S', 'W'][slot]);
      assert.equal(wind.querySelector('small').textContent, ['18', '36', '54', '72'][slot]);
      assert.equal(rain.textContent, ['0', '<0.1', '2.5', '0.8'][slot]);
    }
    assert.equal(details.querySelectorAll('img,iframe,script[src],svg image').length, 0);
    assert.equal(h.jobs.length, 1);
  }
  await press(h, h.button('Alle Tage'));
  assert.ok(h.dom.window.document.activeElement === dayButton(h, dates[4]), 'Restore focus to the last selected day');
  assert.equal(original.querySelector('[data-weather-hours]'), null);
  assert.equal(original.querySelectorAll('[data-weather-day][aria-expanded="false"]').length, 5);
  assert.equal(original.querySelector('h3').textContent, '5-Tage-Prognose');
  assert.equal(h.dom.window.location.href, pathBefore);
  assert.equal(h.created.length + h.navigated.length, 0);
  assert.equal(h.jobs.length, 1);
});

test('The open day removes elapsed hours on wake and can be collapsed with the same button', async t => {
  const h = await openWeather(t), today = dayButton(h, dates[0]);
  await press(h, today);
  h.setNow(midnight + HOUR + 1);
  await burst(h);
  const rows = section(h).querySelectorAll('[data-weather-hours] tbody tr');
  assert.equal(rows.length, 22);
  assert.equal(rows[0].querySelector('time').textContent, '02:00');
  assert.equal(today.getAttribute('aria-expanded'), 'true');
  await press(h, today);
  assert.equal(section(h).querySelector('[data-weather-hours]'), null);
  assert.equal(today.getAttribute('aria-expanded'), 'false');
  assert.equal(h.jobs.length, 1);
});

test('Changing the forecast point retires the selected day and its values before the new response arrives', async t => {
  const h = await openWeather(t);
  let fix;
  Object.defineProperty(h.dom.window.navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(done) { fix = done; },
  } });
  await press(h, dayButton(h, dates[3]));
  const old = section(h).querySelector('[data-weather-hours]');
  assert.equal(old.querySelector('tbody tr').cells[2].textContent, '4°');
  await h.click('GPS-Punkt');
  assert.equal(h.jobs.length, 1);
  await h.act(() => fix({ coords: { latitude: 47.13332, longitude: 9.35571, accuracy: 6 }, timestamp: h.now }));
  assert.equal(h.jobs.length, 2);
  assert.deepEqual(JSON.parse(h.jobs[1].request.body), { lat: 47.13, lon: 9.36 });
  assert.equal(old.isConnected, false);
  assert.equal(section(h), null);
  await h.respond(h.jobs[1], response(h.jobs[1], 30));
  assert.equal(section(h).querySelector('[data-weather-hours]'), null);
  await press(h, dayButton(h, dates[3]));
  const rows = section(h).querySelectorAll('[data-weather-hours] tbody tr');
  assert.equal(rows.length, 24);
  assert.equal(rows[0].cells[2].textContent, '34°');
  assert.equal(rows[23].cells[2].textContent, '37°');
  assert.equal(h.jobs.length, 2);
  assert.deepEqual([...h.stored], [[PREFIX + ACCOUNT, '0']]);
});

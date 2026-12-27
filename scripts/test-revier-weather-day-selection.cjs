// Real Canvas, weather hook and day tabs. All locations, hourly MET-shaped
// data, the clock and the own-API responses are isolated test fixtures.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const { normalizeRevierForecast, presentRevierForecast, getRevierMapHour } = createLoader()('lib/revier-weather.js');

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
async function openWeather(t, props = {}) {
  const h = await fixture(t, props, { canvas: true, stored: new Map([[PREFIX + ACCOUNT, '0']]) });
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

const hourButton = (h, n) => section(h).querySelectorAll('button[aria-label*="auf Karte anzeigen"]')[n];
const mapStamp = h => h.container.querySelector('[data-map-forecast-time]');
const mapButton = h => h.container.querySelector('[data-revier-map-weather-control]');
const firstHour = h => panel(h)?.querySelector('[data-revier-first-hour]');
const dayWeather = h => [...h.container.querySelectorAll('[data-revier-day] button')]
  .find(button => button.querySelector('small')?.textContent.includes('Prognose'));
const savedClick = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))].onClick;
async function lastEvening(h) {
  await press(h,dayButton(h,dates[4]));
  await press(h,hourButton(h,23));
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 119 * HOUR));
}

test('Today opens exactly the advertised forecast, while browsing Today and using the weather tool keep the planned evening', async t => {
  const h = await openWeather(t, {onDayView: assert.fail});
  const before = h.dom.window.location.href, area = JSON.stringify(h.props.territory);
  await lastEvening(h);
  await h.click('Tagesüberblick öffnen');
  const old = savedClick(dayWeather(h));
  await h.click('Tagesüberblick schliessen');
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 119 * HOUR));
  await h.click('Wind & Wetter');
  assert.equal(panel(h).querySelector('select').value,iso(midnight + 119 * HOUR));
  await h.click('Kartenwetter schliessen');
  await h.click('Tagesüberblick öffnen');
  await h.act(() => old());
  assert.ok(!panel(h));
  const forecast = dayWeather(h);
  assert.match(forecast.textContent,/-5 °C · N 18 km\/h.*05\.12\., 00:00/);
  await press(h,forecast);
  assert.equal(panel(h).querySelector('select').value,iso(midnight));
  assert.ok(!h.container.querySelector('[data-revier-day]'));
  assert.ok(h.dom.window.document.activeElement===panel(h).querySelector('h2'));
  assert.match(mapButton(h).textContent,/-5°C/);
  assert.match(mapButton(h).getAttribute('aria-description'),/00:00: -5 Grad, Wind 18 Kilometer pro Stunde aus N/);
  assert.ok(!firstHour(h));
  await h.click('Kartenwetter schliessen');
  assert.ok(!mapStamp(h));
  assert.ok(h.dom.window.document.activeElement===mapButton(h));
  assert.equal(h.jobs.length,1);
  assert.equal(h.created.length+h.navigated.length,0);
  assert.equal(h.dom.window.location.href,before);
  assert.equal(JSON.stringify(h.props.territory),area);
  assert.ok(h.storageCalls.every(([action])=>action==='get'));
});

test('One tap returns a later forecast to the first available hour in the same panel and follows the clock again', async t => {
  const h = await openWeather(t);
  assert.ok(!firstHour(h));
  await lastEvening(h);
  await h.click('Wind & Wetter');
  const current = panel(h), select = current.querySelector('select');
  const row = current.querySelector('[aria-live="polite"]');
  Object.defineProperty(row,'offsetTop',{value:128});
  current.scrollTop = 220;
  assert.match(firstHour(h).textContent,/Zurück zu 05\.12\., 00:00/);
  await press(h,firstHour(h));
  assert.ok(panel(h)===current);
  assert.ok(!firstHour(h));
  assert.equal(select.value,iso(midnight));
  assert.ok(h.dom.window.document.activeElement===row);
  assert.equal(current.scrollTop,120);
  assert.match(current.querySelector('[data-revier-precipitation]').textContent,/ 0 mm/);
  assert.ok(!mapStamp(h));
  h.setNow(midnight+1);
  await h.runDue();
  assert.equal(select.value,iso(midnight+HOUR));
  assert.ok(!firstHour(h));
  assert.match(mapButton(h).textContent,/-4°C/);
  assert.equal(h.jobs.length,1);
});

test('Retired shortcuts cannot reset another hour, a refreshed forecast or a reopened weather panel', async t => {
  const h = await openWeather(t);
  await lastEvening(h);
  await h.click('Wind & Wetter');
  const select = panel(h).querySelector('select'), oldTime = savedClick(firstHour(h));
  const change = value => h.act(() => {
    select.value=value;
    select.dispatchEvent(new h.dom.window.Event('change',{bubbles:true}));
  });
  await change(iso(midnight+3*HOUR));
  await h.act(() => oldTime());
  assert.equal(select.value,iso(midnight+3*HOUR));
  const firstVisit = savedClick(firstHour(h));
  await change(iso(midnight+4*HOUR));
  await change(iso(midnight+3*HOUR));
  await h.act(() => firstVisit());
  assert.equal(select.value,iso(midnight+3*HOUR));
  const oldForecast = savedClick(firstHour(h));
  await h.click('Prognose laden');
  await h.respond(h.jobs[1],response(h.jobs[1],2));
  await h.act(() => oldForecast());
  assert.equal(select.value,iso(midnight+3*HOUR));
  const oldPanel = savedClick(firstHour(h));
  await h.click('Kartenwetter schliessen');
  await h.click('Wind & Wetter');
  await h.act(() => oldPanel());
  assert.equal(panel(h).querySelector('select').value,iso(midnight+3*HOUR));
  await press(h,firstHour(h));
  assert.equal(panel(h).querySelector('select').value,iso(midnight));
  assert.match(mapButton(h).textContent,/-3°C/);
  assert.equal(h.jobs.length,2);
});

test('A replaced first hour invalidates the old Today shortcut even when the forecast revision is unchanged', async t => {
  const h = await openWeather(t, {onDayView: assert.fail});
  await lastEvening(h);
  await h.click('Tagesüberblick öffnen');
  const old = savedClick(dayWeather(h));
  h.setNow(midnight+1);
  await h.runDue();
  assert.match(dayWeather(h).textContent,/-4 °C · O 36 km\/h.*05\.12\., 01:00/);
  await h.act(() => old());
  assert.ok(!panel(h));
  await press(h,dayWeather(h));
  assert.equal(panel(h).querySelector('select').value,iso(midnight+HOUR));
  assert.equal(h.jobs.length,1);
});

test('Without a forecast Today only opens the weather panel, keeping the manual setting and GPS untouched', async t => {
  const h = await fixture(t, {onDayView: assert.fail}, {canvas:true,stored:new Map([[PREFIX+ACCOUNT,'0']])});
  await h.click('Nur Grenzen anzeigen');
  await h.click('Tagesüberblick öffnen');
  const empty = [...h.container.querySelectorAll('[data-revier-day] button')].find(el=>el.textContent==='Wetter öffnen');
  await press(h,empty);
  assert.ok(panel(h));
  assert.ok(!panel(h).querySelector('select'));
  assert.ok(!firstHour(h));
  assert.equal(panel(h).querySelector('input[type=checkbox]').checked,false);
  assert.equal(h.jobs.length,0);
  assert.ok(h.storageCalls.every(([action])=>action==='get'));
});

test('The last evening opens the same map with its model hour, bearing, temperature and focus, without a map fit or request', async t => {
  const h = await openWeather(t), before = h.dom.window.location.href;
  await press(h,dayButton(h,dates[4]));
  assert.equal(hourButton(h,23).textContent,'23:00');
  await press(h,hourButton(h,23));
  assert.equal(panel(h),null);
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 119 * HOUR));
  assert.match(mapStamp(h).textContent,/09\.12\..*23:00/);
  assert.match(mapStamp(h).parentNode.textContent,/W · 72 km\/h/);
  assert.match(mapButton(h).textContent,/10°C/);
  assert.equal(h.dom.window.document.activeElement,mapButton(h));
  assert.equal(h.container.querySelector('[data-revier-wind-point]'),null);
  assert.equal(h.jobs.length,1);
  assert.equal(h.dom.window.location.href,before);
  await h.click('Wind & Wetter');
  assert.equal(panel(h).querySelector('select').value,iso(midnight + 119 * HOUR));
  assert.match(panel(h).querySelector('[data-revier-precipitation]').textContent,/0.8 mm/);
  await press(h,dayButton(h,dates[4]));
  assert.equal(hourButton(h,23).getAttribute('aria-pressed'),'true');
  await h.act(()=>section(h).querySelectorAll('tbody tr')[2].querySelectorAll('td')[1].click());
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 98 * HOUR));
  assert.match(mapButton(h).textContent,/9°C/);
  assert.equal(h.jobs.length,1);
});

test('Map estimates survive reopening with a mark, without turning precipitation into hourly amounts', async t => {
  const h = await openWeather(t);
  await h.click('Prognose laden');
  const value = response(h.jobs[1]);
  const keep = i => i < 60 || i % 6 === 0;
  value.daySamples = value.daySamples.filter((_,i)=>keep(i));
  value.hourDetails = value.hourDetails.filter((_,i)=>keep(i)).map(([stamp,bearing,symbol,rain,rainHours],i)=>
    i < 60 ? [stamp,bearing,symbol,rain,rainHours] : [stamp,i%2 ? 10 : 350,6,4.2,6]);
  delete value.days;
  await h.respond(h.jobs[1],value);
  await press(h,dayButton(h,dates[3]));
  const shared = section(h).querySelector('td[rowspan="6"]');
  assert.ok(shared);
  await h.act(()=>shared.click());
  assert.ok(panel(h));
  await press(h,hourButton(h,3));
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 75 * HOUR));
  assert.match(mapStamp(h).textContent,/geschätzt/);
  assert.match(mapStamp(h).parentNode.textContent,/≈N · 36 km\/h/);
  assert.match(mapButton(h).textContent,/≈5°C/);
  await h.click('Wind & Wetter');
  assert.equal(panel(h).querySelector('[data-revier-precipitation]'),null);
  assert.match(panel(h).textContent,/08\.12\..*03:00 · geschätzt/);
  await press(h,firstHour(h));
  assert.equal(panel(h).querySelector('select').value,iso(midnight));
  assert.ok(!firstHour(h));
  assert.match(mapButton(h).textContent,/-5°C/);
  assert.doesNotMatch(mapButton(h).getAttribute('aria-description'),/geschätzt/);
  assert.match(panel(h).querySelector('[data-revier-precipitation]').textContent,/ 0 mm/);
  assert.equal(h.jobs.length,2);
});

test('Expired hours and callbacks from a replaced day never close the panel or replace wind',async t=>{
  const h = await openWeather(t);
  const callback = node => node[Object.keys(node).find(key=>key.startsWith('__reactProps$'))].onClick;
  await press(h,dayButton(h,dates[0]));
  const expired=callback(hourButton(h,0)), old=callback(hourButton(h,2));
  h.setNow(midnight+1);
  await h.act(()=>expired());
  assert.ok(panel(h));
  await press(h,dayButton(h,dates[2]));
  await h.act(()=>old());
  assert.ok(panel(h));
  await press(h,hourButton(h,11));
  assert.equal(mapStamp(h).dataset.mapForecastTime,iso(midnight + 59 * HOUR));
  assert.equal(h.jobs.length,1);
});

test('A selected estimate becomes the real model value at the same instant, then enters the eight near hours', () => {
  const selected = iso(midnight + 75 * HOUR);
  const providerTime = selected.replace('.000Z', 'Z');
  const days = [{ date: dates[3] }];
  const forecast = { entries: [], days, daySamples: [[iso(midnight+72*HOUR), 2, 4, 'cloudy'],
    [iso(midnight+78*HOUR), 8, 6, 'cloudy']], hourDetails: [[iso(midnight+72*HOUR), 350, 6, 2, 6],
    [iso(midnight+78*HOUR), 10, 6, 2, 6]] };
  const first = getRevierMapHour(forecast, selected, midnight);
  assert.equal(first.estimated, true);
  assert.equal(first.temperature, 5);
  const refreshed = { entries: [], days, daySamples: [[providerTime, 6, 4, 'cloudy']],
    hourDetails: [[providerTime, 90, 1, 0, 1]] };
  const model = getRevierMapHour(refreshed, first.time, midnight + 24*HOUR);
  assert.equal(model.time, providerTime);
  assert.equal(model.estimated, false);
  assert.equal(model.temperature, 6);
  assert.equal(model.windDirection, 90);
  const near = { time: providerTime, windDirection: 120, temperature: 7, windSpeed: 3 };
  assert.equal(getRevierMapHour({ ...refreshed, entries: [near] }, first.time, midnight + 70*HOUR), near);
});

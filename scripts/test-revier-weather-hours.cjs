// Synthetic MET-style periods. No provider request, account, device location or storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const { normalizeRevierForecast, presentRevierForecast, getRevierDayReadings } = createLoader()('lib/revier-weather.js');
const { getRevierWindDisplay } = createLoader()('lib/revier-weather-display.js');
const point = { lat: 47.37, lon: 8.54 }, H = 3600000;
const start = Date.parse('2026-12-21T12:00Z');
const iso = ms => new Date(ms).toISOString();
function row(instant, options = {}) {
  const { temp = 2, speed = 4, direction = 350, period = 1, rain = 0, icon = 'cloudy' } = options;
  const details = { air_temperature: temp, wind_speed: speed };
  if (direction !== null) details.wind_from_direction = direction;
  const data = { instant: { details } };
  if (period) data['next_' + period + '_hours'] = {
    summary: { symbol_code: icon }, details: rain === null ? {} : { precipitation_amount: rain },
  };
  return { time: iso(instant), data };
}
function model(timeseries, now = start) {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [point.lon, point.lat] }, properties: {
    meta: { updated_at: iso(now - H), units: { air_temperature: 'celsius', wind_speed: 'm/s', wind_from_direction: 'degrees', precipitation_amount: 'mm' } },
    timeseries,
  } };
}
const present = (cache, now = start) => presentRevierForecast(cache, point, iso(now), iso(now + H), now);
const forecast = (series, now = start) => present(normalizeRevierForecast(model(series, now), point, now), now);
const readings = (data, date, now = start) => getRevierDayReadings(data, date, now);
function full() {
  const series = [];
  for (let h = 0; h <= 156; h += h < 60 ? 1 : 6) {
    series.push(row(start + h * H, h < 60 ? { rain: h / 100 } :
      { period: 6, temp: h - 90, speed: (h - 60) / 2 + 1, direction: h % 12 ? 10 : 350, rain: h / 10, icon: 'lightsnow' }));
  }
  return forecast(series.reverse());
}
function render(data, day, now) {
  const react = local('react');
  const load = createLoader({ react: { ...react, useState: () => [day, () => {}] } });
  const Component = load('components/RevierForecastDays.js').default;
  const old = Date.now;
  Date.now = () => now;
  try { return local('react-dom/server').renderToStaticMarkup(react.createElement(Component, { forecast: data })); }
  finally { Date.now = old; }
}
test('All five days include their remaining hours across a native-to-six-hour transition, including midnight', () => {
  const data = full(), before = structuredClone(data);
  assert.deepEqual(data.days.map(day => readings(data, day.date).length), [11, 24, 24, 24, 24]);
  const fourth = readings(data, '2026-12-24');
  assert.equal(fourth[0].time, iso(start + 59 * H));
  assert.equal(fourth[0].rain, 0.59);
  assert.equal(fourth[1].rainHours, 6);
  assert.equal(fourth[1].rain, 6);
  assert.equal(fourth[1].estimated, false);
  assert.equal(fourth[4].time, iso(start + 63 * H));
  assert.equal(fourth[4].temperature, -27);
  assert.equal(fourth[4].windSpeed, 2.5);
  assert.equal(fourth[4].windDirection, 0);
  assert.equal(getRevierWindDisplay(fourth[4]).from, 'N');
  assert.equal(fourth[4].estimated, true);
  assert.equal(fourth[4].rain, null);
  assert.equal(fourth[4].symbol, null);
  assert.deepEqual(fourth[4].period, { start: start + 60 * H, symbol: 'lightsnow', rain: 6 });
  assert.equal(fourth[7].windDirection, 10);
  assert.equal(fourth[10].windDirection, 0);
  const fifth = readings(data, '2026-12-25');
  assert.equal(fifth[0].estimated, true);
  assert.deepEqual(fifth[0].period, fourth.at(-1).period);
  assert.equal(fifth[0].rain, null);
  assert.equal(fifth.at(-1).estimated, true);
  assert.deepEqual(readings(data, '2026-12-26'), []);
  assert.deepEqual(data, before);
  assert.equal(readings(data, '2026-12-21', start + 1).length, 10);
});

test('Rain totals have one merged cell per period and the complete window even for a split day', () => {
  const data = full();
  const early = render(data, '2026-12-21', start);
  assert.doesNotMatch(early, /Geschätzt|Summe 6 h/);
  assert.match(early, /&lt;0.1/);
  const late = render(data, '2026-12-25', start);
  assert.match(late, /≈ Geschätzt/);
  assert.equal((late.match(/Summe 6 h/g) || []).length, 5);
  assert.equal((late.match(/data-estimated="true"/g) || []).length, 20);
  assert.equal((late.split('<tbody>')[1].match(/aria-label="Schneefall"/g) || []).length, 5);
  assert.equal((late.match(/19–01 Uhr/g) || []).length, 2);
  assert.match(late, /19–01 Uhr<br\/>ab 24.12./);
  assert.match(late, /19–01 Uhr<br\/>bis 26.12./);
  assert.match(late, /row[Ss]pan="6">8.4<small>01–07 Uhr/);
  assert.doesNotMatch(late, /row[Ss]pan="6">1.4</);
});

test('Six-hour fallback symbols never relabel a one-hour rain amount', () => {
  const first = row(start, {rain: 0.6, icon: 'unknown'});
  first.data.next_6_hours = row(start, {period: 6, rain: 15, icon: 'rain'}).data.next_6_hours;
  const data = forecast([first, row(start + H)]);
  const markup = render(data, data.days[0].date, start);
  assert.match(markup, /6 h<\/small><small>13–19 Uhr/);
  assert.match(markup, /class="rain" row[Ss]pan="1">0.6<\/td>/);
  assert.doesNotMatch(markup, /Summe 6 h/);
});

test('Direction remains unknown for opposite, absent or calm endpoints, with speed and temperature still usable', () => {
  for (const end of [{ direction: 170 }, { direction: null }, { speed: 0 }]) {
    const data = forecast([row(start, { period: 6 }), row(start + 6 * H, { ...end, temp: 8 })]);
    const middle = readings(data, data.days[0].date)[3];
    assert.equal(middle.windDirection, null);
    assert.equal(middle.temperature, 5);
    assert.ok(middle.windSpeed > 0);
  }
});
test('Do not fill unsourced gaps, extrapolate, or silently split missing amounts', () => {
  for (const [period, hours] of [[1,6], [6,5], [6,7], [null,6]]) {
    const data = forecast([row(start, { period, rain: null }), row(start + hours * H, { period: 6 })]);
    const rows = readings(data, data.days[0].date);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].rain, null);
    assert.equal(rows[1].rain, 0);
    assert.equal(rows[1].rainHours, 6);
  }
  const mixed = row(start, { rain: null });
  mixed.data.next_6_hours = row(start, {period:6, rain:12}).data.next_6_hours;
  const incoming = forecast([mixed, row(start + H)]);
  assert.equal(readings(incoming, incoming.days[0].date)[0].rain, null);
});
test('Missing details in an old cache can only use an exact hourly match', () => {
  const data = full();
  delete data.hourDetails;
  const saved = present(data);
  const rows = readings(saved, saved.days[0].date);
  assert.equal(rows[0].rain, 0);
  assert.equal(rows[7].windDirection, 350);
  assert.equal(rows[8].windDirection, null);
  assert.equal(rows[8].rain, null);
  assert.equal(readings(saved, '2026-12-25').length, 4);
});
test('Reject wrong instants, bearings, period lengths, bad amounts and misaligned detailed caches', () => {
  const data = full();
  for (const [i, value] of [[0,start+H],[1,361],[2,12],[3,-1],[3,Infinity],[4,3],[4,null]]) {
    const cache = structuredClone(data);
    cache.hourDetails[0][i] = value;
    assert.throws(() => present(cache), /Tagesprognose/);
  }
  const broken = structuredClone(data);
  broken.hourDetails.pop();
  assert.throws(() => present(broken), /Tagesprognose/);
  assert.throws(() => forecast([row(start, { period: 6, rain: -1 })]), /Niederschlagsmenge/);
  const raw = model([row(start, {period:6, rain:3})]);
  raw.properties.meta.units.precipitation_amount = 'in';
  assert.equal(normalizeRevierForecast(raw, point, start).hourDetails[0][3], null);
});
test('Interpolate in UTC across both Zurich clock changes and distinguish repeated times', () => {
  for (const [day, count] of [['2026-03-29',23], ['2026-10-25',25]]) {
    const now = Date.parse(day + 'T00:00Z') - 6 * H;
    const series = Array.from({length: 7}, (_, i) => row(now + 6 * i * H, {period:6}));
    const data = forecast(series, now), rows = readings(data, day, now);
    assert.equal(rows.length, count);
    assert.equal(new Set(rows.map(row => row.time)).size, count);
    const markup = render(data, day, now);
    if (count === 23) assert.doesNotMatch(markup, />02:00/);
    else { assert.match(markup, /UTC\+2/); assert.match(markup, /UTC\+1/); }
  }
});

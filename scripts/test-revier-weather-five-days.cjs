// Synthetic MET-shaped fixtures only. No network, account, GPS or persistent storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { normalizeRevierForecast, presentRevierForecast } = createLoader()('lib/revier-weather.js');
const POINT = { lat: 47.12, lon: 8.12 }, HOUR = 3600000;
const NOW = Date.parse('2026-12-29T21:00:00Z'); // 22:00 in Zurich
const iso = time => new Date(time).toISOString();
const period = code => ({ summary: { symbol_code: code } });
function sample(time, air_temperature = 3, wind_speed = 2, one, six) {
  const data = { instant: { details: { air_temperature, wind_speed } } };
  if (one !== undefined) data.next_1_hours = period(one);
  if (six !== undefined) data.next_6_hours = period(six);
  return { time: iso(time), data };
}
function model(timeseries, now = NOW) {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [POINT.lon, POINT.lat] }, properties: {
    meta: { updated_at: iso(now - HOUR), units: { air_temperature: 'celsius', wind_speed: 'm/s' } }, timeseries,
  } };
}
function mixedSeries() {
  const series = [];
  for (let hour = 0; hour <= 240; hour += hour < 60 ? 1 : 6) {
    series.push(sample(NOW + hour * HOUR, hour / 10, hour / 20, hour < 60 ? 'partlycloudy_day' : undefined, 'rain'));
  }
  return series;
}
const normalize = (value, now = NOW) => normalizeRevierForecast(value, POINT, now);
const present = (value, now = NOW) => presentRevierForecast(value, POINT, value.fetchedAt, iso(now + 3 * HOUR), now);
const dates = forecast => forecast.days.map(day => day.date);

test('Zurich calendar days use real instants, with the nearest local noon for wind and the MET period symbol', () => {
  const series = mixedSeries();
  series[1].data.next_6_hours.details = { air_temperature_min: -35, air_temperature_max: 60 };
  series.push(sample(NOW - HOUR, -40, 90, 'fog'));
  const raw = model(series.reverse()), original = structuredClone(raw);
  const cache = normalize(raw), shown = present(JSON.parse(JSON.stringify(cache)));
  assert.deepEqual(raw, original);
  assert.equal(cache.entries.length, 31);
  assert.equal(shown.entries.length, 8);
  assert.deepEqual(dates(shown), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(shown.days[0], { date: '2026-12-29', min: 0, max: 0.1, time: iso(NOW), windSpeed: 0, symbol: 'partlycloudy_day' });
  assert.deepEqual(shown.days[1], { date: '2026-12-30', min: 0.2, max: 2.5, time: iso(NOW + 14 * HOUR), windSpeed: 0.7, symbol: 'partlycloudy_day' });
  assert.deepEqual(shown.days[3], { date: '2027-01-01', min: 5, max: 7.2, time: iso(NOW + 60 * HOUR), windSpeed: 3, symbol: 'rain' });
  assert.deepEqual(present(shown), shown);
});

test('A cached forecast drops elapsed samples and keeps five available dates before and after midnight', () => {
  const raw = model(mixedSeries()), cache = normalize(raw), browser = present(cache);
  const finalHour = present(browser, NOW + HOUR);
  assert.deepEqual(finalHour.days[0], { date: '2026-12-29', min: 0.1, max: 0.1, time: iso(NOW + HOUR), windSpeed: 0.05, symbol: 'partlycloudy_day' });
  const expected = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  for (const time of [NOW + HOUR + 1, NOW + 2 * HOUR]) {
    for (const input of [cache, browser, normalize(raw, time)]) assert.deepEqual(dates(present(input, time)), expected);
  }
  assert.deepEqual(dates(browser)[0], '2026-12-29');
  assert.throws(() => present(cache, NOW + 23 * HOUR + 1), /nicht mehr gültig/);
});

test('Both Zurich DST changes group the full 23 or 25 hours and choose noon on the correct UTC offset', () => {
  for (const [start, date, hours, noon] of [
    ['2026-03-28T23:00:00Z', '2026-03-29', 23, 11],
    ['2026-10-24T22:00:00Z', '2026-10-25', 25, 13],
  ]) {
    const now = Date.parse(start);
    const series = Array.from({ length: hours + 1 }, (_, hour) => sample(now + hour * HOUR, hour, hour, 'cloudy'));
    const [today, tomorrow] = present(normalize(model(series, now), now), now).days;
    assert.deepEqual(today, { date, min: 0, max: hours - 1, time: iso(now + noon * HOUR), windSpeed: noon, symbol: 'cloudy' });
    assert.equal(tomorrow.min, hours);
    assert.equal(tomorrow.max, hours);
    if (hours === 25) {
      // Both 02:00 instants belong to the same date.
      series[2].data.instant.details.air_temperature = -7;
      series[3].data.instant.details.air_temperature = 33;
      const repeated = present(normalize(model(series, now), now), now).days[0];
      assert.equal(repeated.min, -7);
      assert.equal(repeated.max, 33);
    }
  }
});

test('Missing dates and codes remain absent, with no symbols copied across instants or inferred from other fields', () => {
  const first = sample(NOW, 0, 0), late = sample(NOW + HOUR, 2, 4, 'fog');
  first.data.next_12_hours = period('rain');
  first.data.next_6_hours = { details: { precipitation_amount: 3 } };
  const shown = present(normalize(model([first, late, sample(NOW + 48 * HOUR)])));
  assert.deepEqual(dates(shown), ['2026-12-29', '2026-12-31']);
  assert.equal(shown.days[0].symbol, null);
  assert.equal(shown.days[0].windSpeed, 0);
  assert.equal(shown.days[1].symbol, null);
  const legacy = normalize(model([first]));
  delete legacy.daySamples;
  assert.throws(() => present(legacy), /Tagesprognose/, 'Orphaned details cannot become another forecast');
  delete legacy.hourDetails;
  assert.deepEqual(present(legacy).entries, legacy.entries);
  assert.equal(Object.hasOwn(present(legacy), 'days'), false);
});

test('Only recognised MET symbols survive, preferring the one-hour over the six-hour summary', () => {
  const symbol = (one, six) => present(normalize(model([sample(NOW, 2, 3, one, six)]))).days[0].symbol;
  for (const code of ['cloudy', 'fog', 'lightsnow', 'heavysleetandthunder', 'clearsky_night', 'fair_day',
    'partlycloudy_polartwilight', 'rainshowers_day', 'lightssleetshowersandthunder_polartwilight', 'lightssnowshowersandthunder_night']) {
    assert.equal(symbol(code, 'rain'), code);
    assert.equal(symbol(undefined, code), code);
  }
  for (const code of [null, 1, ['rain'], {}, 'unknown', 'rain_day', 'clearsky', 'cloudy_night', 'fog.png', '<svg>', 'x'.repeat(8000)]) {
    assert.equal(symbol(code), null);
    assert.equal(symbol(code, 'snow'), 'snow');
  }
});

test('A malformed later instant, duplicate or oversize provider series never enters the shared cache', () => {
  for (const [key, bad] of [['air_temperature', null], ['air_temperature', '1'], ['air_temperature', Infinity],
    ['air_temperature', 70.1], ['wind_speed', -0.1], ['wind_speed', 151], ['wind_speed', false]]) {
    const series = mixedSeries();
    series[60].data.instant.details[key] = bad;
    assert.throws(() => normalize(model(series)), /ungültige Werte/);
  }
  const series = mixedSeries();
  assert.throws(() => normalize(model([...series, series[60]])), /doppelte/);
  assert.throws(() => normalize(model(Array(301).fill(series[0]))), /unvollständig/);
});

test('Cached and client day fields reject malformed times, order, values, symbols and shape', () => {
  const cache = normalize(model(mixedSeries())), browser = present(cache);
  const [first, second] = cache.daySamples;
  for (const daySamples of [null, {}, [null], [first, first], [second, first], [first.slice(0, 3)], [[...first, 1]],
    [[iso(NOW - 1), 2, 3, null]], [[iso(NOW + 7 * 24 * HOUR + 1), 2, 3, null]], [['2026-02-30T12:00:00Z', 2, 3, null]],
    [[first[0], '2', 3, null]], [[first[0], 2, -1, null]], [[first[0], 2, 3, 'rain_day']], Array(301).fill(first)]) {
    assert.throws(() => present({ ...cache, daySamples }), /Tagesprognose/);
  }
  const [day] = browser.days;
  for (const bad of [{ date: '2026-12-30' }, { time: 'bogus' }, { min: 2 }, { max: 71 }, { windSpeed: null }, { symbol: 'x' }, { extra: 1 }]) {
    assert.throws(() => present({ ...browser, days: [{ ...day, ...bad }] }), /Tagesprognose/);
  }
  for (const days of [null, [day, day], [...browser.days].reverse(), [...browser.days, day]]) {
    assert.throws(() => present({ ...browser, days }), /Tagesprognose/);
  }
});

function serverFixture(raw) {
  const calls = [], requests = [];
  const session = { accountGeneration: '11111111-1111-4111-8111-111111111111' };
  const database = { async rpc(name, args) {
    calls.push({ name, args });
    if (name === 'claim_revier_weather') return { data: {
      state: 'fetch', key: 'synthetic', lease: '22222222-2222-4222-8222-222222222222', leaseUntil: iso(NOW + 30000),
    } };
    if (name === 'reserve_revier_weather_expiry') return { data: null };
    assert.equal(name, 'finish_revier_weather');
    return { data: { payload: structuredClone(args.p_payload), checkedAt: iso(NOW), nextFetchAt: iso(NOW + 3 * HOUR) } };
  } };
  const fetcher = async url => { requests.push(url); return Response.json(raw); };
  const server = createLoader({ './course-progress-server': { async requireCurrentAccount() {} } })('lib/revier-weather-server.js');
  return { calls, requests, read: () => server.readRevierWeather(session, POINT, { database, fetcher }) };
}

test('One provider request yields five dates within the existing cache and browser limits even with 300 samples', async t => {
  t.mock.method(Date, 'now', () => NOW);
  const raw = model(Array.from({ length: 300 }, (_, index) => {
    const row = sample(NOW + index * HOUR / 2, -12.34567890123456, 2.34567890123456, 'lightssleetshowersandthunder_polartwilight');
    row.data.next_1_hours.details = { precipitation_amount: 0.125 };
    Object.assign(row.data.instant.details, { wind_from_direction: 135.5, wind_speed_of_gust: 10.75 });
    return row;
  }));
  Object.assign(raw.properties.meta.units, { precipitation_amount: 'mm', wind_from_direction: 'degrees', wind_speed_of_gust: 'm/s' });
  const fixture = serverFixture(raw), result = await fixture.read();
  assert.deepEqual(fixture.requests, ['https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.12&lon=8.12']);
  const cache = fixture.calls.find(call => call.name === 'finish_revier_weather').args.p_payload;
  assert.equal(cache.daySamples.length, 300);
  assert.equal(cache.entries.length, 32);
  assert.equal(result.days.length, 5);
  assert.equal(result.entries.length, 8);
  assert.equal(result.entries[0].precipitation.amount, 0.125);
  assert.ok(Buffer.byteLength(JSON.stringify(cache).replace(/[,:]/g, '$& ')) <= 65536);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 65536);
});

test('A small JSON input whose numbers would expand past the PostgreSQL limit is rejected before commit', async t => {
  t.mock.method(Date, 'now', () => NOW);
  const raw = model(Array.from({ length: 150 }, (_, hour) => sample(NOW + hour * HOUR, 1e-300, 1e-300)));
  const fixture = serverFixture(raw);
  assert.ok(Buffer.byteLength(JSON.stringify(raw)) < 65536);
  await assert.rejects(fixture.read(), { status: 503 });
  assert.deepEqual(fixture.calls.map(call => call.name), ['claim_revier_weather', 'reserve_revier_weather_expiry']);
});

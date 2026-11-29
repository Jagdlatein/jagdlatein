const test = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const { normalizeRevierForecast, presentRevierForecast, weatherUtc } = createLoader()('lib/revier-weather.js');

// Entirely synthetic public-model-shaped input; no provider, account or GPS access.
const NOW = Date.parse('2026-11-29T12:10:00.000Z');
const HOUR = 3600000;
const POINT = { lat: 47.12, lon: 8.12 };
const iso = value => new Date(value).toISOString();
const fields = [
  { source: 'wind_from_direction', key: 'windDirection', unit: 'degrees', value: 225.5, upper: 360 },
  { source: 'wind_speed_of_gust', key: 'windGust', unit: 'm/s', value: 6.4, upper: 150 },
];
function raw() {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [POINT.lon, POINT.lat, 500] }, properties: {
    meta: { updated_at: iso(NOW - HOUR), units: { air_temperature: 'celsius', wind_speed: 'm/s' } },
    timeseries: [1, 2, 3].map(hour => ({ time: iso(NOW + hour * HOUR), data: { instant: { details: { air_temperature: 4.3, wind_speed: 2.7 } } } })),
  } };
}
function addField(value, field, number = field.value, index = 0) {
  value.properties.meta.units[field.source] = field.unit;
  value.properties.timeseries[index].data.instant.details[field.source] = number;
  return value;
}
const normalize = value => normalizeRevierForecast(value, POINT, NOW);
const present = value => presentRevierForecast(value, POINT, iso(NOW), iso(NOW + 3 * HOUR), NOW);
const copy = value => JSON.parse(JSON.stringify(value));
function deepFreeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
}

test('Optional wind fields keep exact documented numbers and leave the provider response untouched', () => {
  const value = raw(); fields.forEach(field => addField(value, field));
  const before = copy(value); deepFreeze(value);
  const result = normalize(value);
  assert.deepEqual(result.entries[0], { time: iso(NOW + HOUR), temperature: 4.3, windSpeed: 2.7, windDirection: 225.5, windGust: 6.4 });
  assert.deepEqual(value, before);
  assert.equal(result.fetchedAt, iso(NOW));
  assert.equal(result.modelUpdatedAt, value.properties.meta.updated_at);
  assert.equal(result.deprecated, false);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) < 65536, 'Fits the unchanged JSONB cache payload limit');
});

test('Absent optional values stay absent in normalization and existing cached payloads', () => {
  const result = normalize(raw());
  assert.deepEqual(result.entries[0], { time: iso(NOW + HOUR), temperature: 4.3, windSpeed: 2.7 });
  const before = copy(result); deepFreeze(result);
  const shown = present(result);
  assert.deepEqual(shown.entries, before.entries);
  for (const entry of shown.entries) for (const field of fields) assert.equal(Object.hasOwn(entry, field.key), false, 'No invented north or zero gust');
  assert.deepEqual(result, before);
});

test('Direction and gust are independently optional, including real numeric zero', () => {
  for (const field of fields) {
    const result = normalize(addField(raw(), field, 0));
    assert.equal(result.entries[0][field.key], 0);
    assert.equal(Object.hasOwn(result.entries[0], fields.find(other => other !== field).key), false);
    assert.equal(present(result).entries[0][field.key], 0);
    assert.equal(Object.hasOwn(result.entries[1], field.key), false, 'No propagation into another forecast hour');
  }
});

test('Every supplied compass angle remains a FROM direction without a 180-degree reversal', () => {
  for (const direction of [0, 45, 90, 180, 225.5, 270, 359.9, 360]) {
    const result = normalize(addField(raw(), fields[0], direction));
    assert.equal(result.entries[0].windDirection, direction);
    assert.equal(present(result).entries[0].windDirection, direction);
  }
});

test('Optional provider fields require their own exact declared units', () => {
  for (const field of fields) for (const unit of [undefined, null, '', 'degree', 'radians', 'km/h', ['degrees']]) {
    const value = addField(raw(), field);
    if (unit === undefined) delete value.properties.meta.units[field.source]; else value.properties.meta.units[field.source] = unit;
    assert.throws(() => normalize(value), /Windwerte oder Einheiten/);
  }
});

test('Units for unavailable optional fields do not change the legacy payload contract', () => {
  const value = raw();
  value.properties.meta.units.wind_from_direction = 'degrees';
  value.properties.meta.units.wind_speed_of_gust = 'm/s';
  assert.deepEqual(normalize(value), normalize(raw()));
});

test('Invalid optional numbers are rejected both before caching and when reading cached JSON', () => {
  for (const field of fields) for (const number of [null, undefined, '', '0', '6.4', true, [], {}, NaN, Infinity, -Infinity, -0.001, field.upper + 0.001]) {
    const value = addField(raw(), field); value.properties.timeseries[0].data.instant.details[field.source] = number;
    assert.throws(() => normalize(value), /Windwerte oder Einheiten/);
    const cached = normalize(raw()); cached.entries[0][field.key] = number;
    assert.throws(() => present(cached), /Windwerte/);
  }
});

test('The compatibility bounds accept their endpoints without rounding or unit conversion', () => {
  for (const field of fields) for (const number of [0, 0.01, field.upper]) {
    const value = normalize(addField(raw(), field, number));
    assert.equal(value.entries[0][field.key], number);
    assert.equal(present(value).entries[0][field.key], number);
  }
});

test('JSON cache roundtrip preserves optional values, actual times and a deprecated-source warning', () => {
  const value = raw(); fields.forEach(field => addField(value, field));
  const normalized = normalizeRevierForecast(value, POINT, NOW, true);
  const result = present(copy(normalized));
  assert.equal(result.entries[0].windDirection, 225.5); assert.equal(result.entries[0].windGust, 6.4);
  assert.equal(result.modelUpdatedAt, iso(NOW - HOUR)); assert.equal(result.fetchedAt, iso(NOW));
  assert.equal(result.checkedAt, iso(NOW)); assert.equal(result.nextFetchAt, iso(NOW + 3 * HOUR)); assert.equal(result.deprecated, true);
});

test('Existing required temperature and wind-speed units and ranges remain mandatory', () => {
  for (const [field, unit] of [['air_temperature', 'fahrenheit'], ['wind_speed', 'km/h']]) {
    const value = raw(); value.properties.meta.units[field] = unit; assert.throws(() => normalize(value));
  }
  for (const [field, number] of [['air_temperature', -100.001], ['air_temperature', 70.001], ['wind_speed', -0.001], ['wind_speed', 150.001]]) {
    const value = raw(); value.properties.timeseries[0].data.instant.details[field] = number; assert.throws(() => normalize(value));
  }
});

test('UTC parsing accepts actual Z instants and rejects offsets, impossible dates and coercions', () => {
  for (const value of ['2026-11-29T12:10:00Z', '2026-11-29T12:10:00.1Z', '2026-11-29T12:10:00.12Z', '2026-11-29T12:10:00.123Z', '2024-02-29T00:00:00Z']) assert.equal(weatherUtc(value), true, value);
  for (const value of ['2026-11-29T13:10:00+01:00', '2026-11-29T12:10:00', '2026-11-29', '2026-02-29T12:00:00Z', '2026-02-30T12:00:00Z', '2026-11-29T24:00:00Z', '2026-11-29T12:10:00.1234Z', null, NOW, ['2026-11-29T12:10:00Z']]) assert.equal(weatherUtc(value), false, String(value));
});

test('Optional fields cannot make an expired or too-far-future model acceptable', () => {
  for (const updatedAt of [NOW - 24 * HOUR - 1, NOW + 300001]) {
    const value = addField(raw(), fields[0]); value.properties.meta.updated_at = iso(updatedAt);
    assert.throws(() => normalize(value), /veraltet/);
    const cached = normalize(addField(raw(), fields[0])); cached.modelUpdatedAt = iso(updatedAt);
    assert.throws(() => present(cached), /nicht mehr gültig/);
  }
  for (const updatedAt of [NOW - 24 * HOUR, NOW + 300000]) {
    const value = addField(raw(), fields[0]); value.properties.meta.updated_at = iso(updatedAt);
    assert.equal(present(normalize(value)).entries[0].windDirection, 225.5);
  }
});

test('Cached fetch/check timestamps still require UTC and reject excessive future skew', () => {
  const value = normalize(addField(raw(), fields[0]));
  for (const key of ['modelUpdatedAt', 'fetchedAt']) for (const bad of ['2026-02-30T12:00:00Z', '2026-11-29T13:10:00+01:00', iso(NOW + 300001)]) {
    assert.throws(() => present({ ...value, [key]: bad }));
  }
  for (const bad of ['2026-02-30T12:00:00Z', '2026-11-29T13:10:00+01:00', iso(NOW + 300001)]) assert.throws(() => presentRevierForecast(value, POINT, bad, iso(NOW + 3 * HOUR), NOW));
  assert.throws(() => presentRevierForecast(value, POINT, iso(NOW), '2026-11-29T16:10:00+01:00', NOW));
});

test('Hours are sorted, duplicate UTC instants rejected and optional data stays with its own hour', () => {
  const value = addField(raw(), fields[0], 270, 2); addField(value, fields[1], 7.1, 1);
  value.properties.timeseries.reverse();
  const result = normalize(value);
  assert.equal(result.entries[0].time, iso(NOW + HOUR)); assert.equal(Object.hasOwn(result.entries[0], 'windDirection'), false);
  assert.equal(result.entries[1].windGust, 7.1); assert.equal(result.entries[2].windDirection, 270);
  const duplicate = raw(); duplicate.properties.timeseries[1].time = duplicate.properties.timeseries[0].time; assert.throws(() => normalize(duplicate), /doppelte Zeitpunkte/);
  const unsortedCache = copy(result); unsortedCache.entries.reverse(); assert.throws(() => present(unsortedCache), /ungültig/);
});

test('Current-hour selection preserves the existing 24-hour horizon and eight-entry display limit', () => {
  const value = raw(), original = value.properties.timeseries[0];
  value.properties.timeseries = Array.from({ length: 35 }, (_, index) => ({ ...copy(original), time: iso(NOW + (index - 2) * HOUR) }));
  value.properties.timeseries.forEach(entry => { entry.data.instant.details.wind_from_direction = 90; }); value.properties.meta.units.wind_from_direction = 'degrees';
  const normalized = normalize(value), shown = present(normalized);
  assert.equal(normalized.entries.length, 31); assert.equal(shown.entries.length, 8);
  assert.equal(shown.entries[0].time, iso(NOW)); assert.equal(shown.entries.at(-1).time, iso(NOW + 7 * HOUR));
  assert.ok(shown.entries.every(entry => entry.windDirection === 90));
  const distant = raw(); distant.properties.timeseries = [{ ...original, time: iso(NOW + 6 * HOUR + 1) }]; assert.throws(() => normalize(distant), /nächsten Stunden/);
});

test('A local presentation with an elapsed cache expiry does not invent a fetch or refresh timestamp', () => {
  const cached = normalize(addField(raw(), fields[0]));
  const previous = global.fetch; let requests = 0;
  global.fetch = () => { requests++; throw new Error('No network allowed'); };
  try {
    const helper = createLoader()('lib/revier-weather.js');
    const result = helper.presentRevierForecast(cached, POINT, iso(NOW - HOUR), iso(NOW - 1), NOW);
    assert.equal(requests, 0); assert.equal(result.checkedAt, iso(NOW - HOUR)); assert.equal(result.nextFetchAt, iso(NOW - 1));
    assert.equal(result.fetchedAt, cached.fetchedAt); assert.equal(result.entries[0].windDirection, 225.5);
  } finally { global.fetch = previous; }
});

// Real MeinRevier, RevierMapCanvas, location and weather hooks in StrictMode.
// The shared fixture replaces the map surface, account, clock, GPS, storage and
// HTTP. No device location, external provider or real account is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const file = path.join(__dirname, 'test-revier-map-territory-choice.cjs');
const source = fs.readFileSync(file, 'utf8'), end = source.indexOf('\ntest(');
assert.ok(end > 0);
const { fixture, weatherCalls, forecast, puts, A, own } = new Function('require', source.slice(0, end) +
  '\nreturn { fixture, weatherCalls, forecast, puts, A, own };')(createRequire(file));

const start = Date.parse('2026-12-06T10:05:00Z');
const gps = 'Mein Standort anzeigen';
const fix = (longitude = 9.35571, latitude = 47.13332, timestamp = Date.now()) => ({
  coords: { longitude, latitude, accuracy: 6 }, timestamp,
});
const rounded = { lat: 47.13, lon: 9.36 };
const position = h => h.container.querySelector('.locationPoint');
const panel = h => h.container.querySelector('[data-revier-map-weather]');
const stamp = h => h.container.querySelector('[data-map-forecast-time]');
const control = h => h.container.querySelector('[data-revier-map-weather-control]');
const target = (h, kind) => panel(h).querySelector('[data-weather-target="' + kind + '"]').getAttribute('aria-pressed');
const body = call => JSON.parse(call.options.body);
const complete = (h, reading = fix()) => h.act(() => h.gps.at(-1).success(reading));
const press = (h, button) => h.act(() => button.click());
const center = h => h.google.view.center.map(degrees => Number(degrees.toFixed(7)));

async function setup(t, options = {}) {
  const h = await fixture(t, { main: true, automatic: true, granted: true, ...options });
  // The bare map may have started a request during mount. Leave its clock
  // unchanged so the synthetic fix is never older than the request.
  if (!h.gps.length) h.setNow(start);
  if (options.google === false) await h.click('Nur Grenzen anzeigen');
  const initialPath = h.router.asPath;
  t.after(() => {
    assert.equal(puts(h).length, 0);
    assert.equal(h.navigations.length, 0);
    assert.equal(h.router.asPath, initialPath);
  });
  return h;
}

// Both points offer the same future hour, so preserving an old hour by
// mistake would be visible even after the second valid response arrives.
function hourly(call, temperature) {
  const result = forecast(call, temperature);
  const first = Date.parse(result.entries[0].time);
  result.daySamples = Array.from({ length: 48 }, (_, i) => [
    new Date(first + i * 3600000).toISOString(), temperature + (i > 0 ? 5 : 0), 5, 'cloudy',
  ]);
  result.hourDetails = result.daySamples.map(([time]) => [Date.parse(time), 90, 1, 0, 1]);
  return result;
}

function changePreference(h, enabled) {
  const { window } = h.dom;
  const storage = window.localStorage;
  const value = enabled ? '1' : '0';
  storage.getItem = () => value;
  const event = new window.Event('storage');
  Object.defineProperties(event, {
    key: { value: 'jagdlatein:revier-weather-auto:v1:' + A },
    newValue: { value },
    storageArea: { value: storage },
  });
  window.dispatchEvent(event);
}

for (const google of [true, false]) test('A manual map fix updates weather once and resets the selected forecast day and hour on ' + (google ? 'Google' : 'the sketch'), async t => {
  const h = await setup(t, { google });
  assert.equal(h.gps.length, 0);
  const [area] = weatherCalls(h);
  await h.respond(area, hourly(area, 7));
  await h.click('Wind & Wetter');
  await press(h, panel(h).querySelector('[data-weather-day="2026-12-07"]'));
  await press(h, panel(h).querySelectorAll('button[aria-label*="auf Karte anzeigen"]')[15]);
  assert.equal(stamp(h).dataset.mapForecastTime, '2026-12-07T14:00:00.000Z');
  assert.match(control(h).textContent, /12°C/);
  assert.match(h.container.querySelector('button[aria-label="Mein Standort anzeigen"]').getAttribute('aria-description'), /gerundeten GPS-Punkt.*MET Norway/);
  await h.click(gps);
  assert.equal(h.gps.length, 1);
  assert.equal(weatherCalls(h).length, 1);
  assert.ok(stamp(h), 'Keep the hour until the location succeeds');
  await complete(h);
  assert.equal(weatherCalls(h).length, 2);
  const request = weatherCalls(h)[1];
  assert.deepEqual(body(request), rounded, 'Only rounded coordinates in the weather body');
  assert.equal(request.options.headers['X-Jagdlatein-Revier-Account'], A);
  assert.equal(request.options.mode, 'same-origin');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.cache, 'no-store');
  assert.equal(panel(h), null);
  assert.equal(stamp(h), null);
  assert.doesNotMatch(control(h).textContent, /12°C/);
  if (google) assert.deepEqual(center(h), [9.35571, 47.13332]);
  else assert.ok(position(h));
  const fresh = hourly(request, -4);
  await h.respond(request, fresh);
  assert.equal(stamp(h), null, 'The former day must not return with new data');
  assert.match(control(h).textContent, /-4°C/);
  await h.click('Wind & Wetter');
  assert.equal(target(h, 'gps'), 'true');
  assert.equal(target(h, 'area'), 'false');
  assert.equal(panel(h).querySelector('select').value, fresh.entries[0].time);
  assert.equal(panel(h).querySelector('[data-weather-hours]'), null);
  assert.doesNotMatch(panel(h).textContent, /9\.35571|47\.13332/);
  assert.equal(h.gps.length, 1, 'Do not request a second fix for weather');
  assert.equal(weatherCalls(h).length, 2);
});

test('A granted foreground fix on bare map open stays local. Only a subsequent button press updates weather', async t => {
  const h = await setup(t, { query: {} });
  assert.equal(h.gps.length, 1);
  assert.equal(h.canvases.at(-1).autoLocateGranted, true);
  const [area] = weatherCalls(h);
  await h.respond(area, forecast(area));
  await complete(h, fix(8.32981, 46.82156));
  assert.deepEqual(center(h), [8.32981, 46.82156]);
  assert.equal(weatherCalls(h).length, 1);
  await h.click('Wind & Wetter');
  assert.equal(target(h, 'area'), 'true');
  await h.click('Kartenwetter schliessen');
  await h.click(gps);
  assert.equal(h.gps.length, 2);
  await complete(h);
  assert.equal(h.gps.length, 2);
  assert.equal(weatherCalls(h).length, 2);
  assert.deepEqual(body(weatherCalls(h)[1]), rounded);
});

test('Disabled weather keeps a manual map fix local and leaves a separate deliberate weather lookup available', async t => {
  const h = await setup(t, { automatic: false });
  await h.click(gps);
  await complete(h);
  assert.deepEqual(center(h), [9.35571, 47.13332]);
  assert.equal(h.gps.length, 1);
  assert.equal(weatherCalls(h).length, 0);
  await h.click('Wind & Wetter');
  assert.equal(target(h, 'area'), 'true');
  await h.click('GPS-Punkt');
  assert.equal(h.gps.length, 2);
  assert.equal(weatherCalls(h).length, 0);
  await complete(h, fix(8.32981, 46.82156));
  assert.deepEqual(weatherCalls(h).map(body), [{ lat: 46.82, lon: 8.33 }]);
  assert.deepEqual(center(h), [9.35571, 47.13332]);
});

test('An error, stale reading or location just beyond the weather area cannot replace the forecast', async t => {
  const h = await setup(t);
  const [area] = weatherCalls(h);
  await h.respond(area, forecast(area));
  await h.click(gps);
  await h.act(() => h.gps[0].error({ code: 1 }));
  await h.click(gps);
  await complete(h, fix(9.35571, 47.13332, start - 31000));
  await h.click(gps);
  await complete(h, fix(4.99999, 47.13332));
  assert.equal(h.gps.length, 3);
  assert.equal(weatherCalls(h).length, 1, 'Validate before rounding a coordinate up into the permitted range');
  assert.match(control(h).textContent, /7°C/);
  await h.click('Wind & Wetter');
  assert.equal(target(h, 'area'), 'true');
});

test('A newer successful fix retires both the initial request and the superseded point, even when replies arrive backwards', async t => {
  const h = await setup(t);
  const [area] = weatherCalls(h);
  await h.click(gps);
  await complete(h);
  assert.equal(area.options.signal.aborted, true);
  await h.click(gps);
  await complete(h, fix(8.32981, 46.82156));
  const [, first, last] = weatherCalls(h);
  assert.equal(first.options.signal.aborted, true);
  assert.deepEqual(body(first), rounded);
  assert.deepEqual(body(last), { lat: 46.82, lon: 8.33 });
  await h.respond(last, forecast(last, 11));
  await h.respond(first, forecast(first, -3));
  await h.respond(area, forecast(area, 28));
  assert.match(control(h).textContent, /11°C/);
  assert.equal(h.gps.length, 2);
  assert.equal(weatherCalls(h).length, 3);
});

for (const withdrawFirst of [true, false]) test('A concurrent withdrawal cannot turn map GPS into a manual one-off (' + (withdrawFirst ? 'storage first' : 'fix first') + ')', async t => {
  const h = await setup(t);
  const [area] = weatherCalls(h);
  await h.respond(area, forecast(area));
  await h.click(gps);
  await h.act(() => {
    if (withdrawFirst) changePreference(h, false);
    h.gps[0].success(fix());
    if (!withdrawFirst) changePreference(h, false);
  });
  assert.equal(weatherCalls(h).length, 1);
  assert.equal(h.gps.length, 1);
  await h.click('Wind & Wetter');
  assert.equal(panel(h).querySelector('input[type="checkbox"]').checked, false);
});

for (const automatic of [true, false]) test('Weather must be enabled both when tapping and when the fix arrives, initially ' + (automatic ? 'on' : 'off'), async t => {
  const h = await setup(t, { automatic });
  await h.click(gps);
  await h.act(() => changePreference(h, !automatic));
  const [area] = weatherCalls(h);
  assert.ok(area);
  await complete(h);
  assert.deepEqual(center(h), [9.35571, 47.13332]);
  assert.equal(weatherCalls(h).length, 1);
  assert.notDeepEqual(body(area), rounded);
  await h.click('Wind & Wetter');
  assert.equal(target(h, 'area'), 'true');
  assert.equal(h.gps.length, 1);
});

test('An automatic weather refresh keeps the chosen rounded snapshot and never requests another location', async t => {
  const h = await setup(t);
  await h.click(gps);
  await complete(h);
  const request = weatherCalls(h)[1];
  const data = forecast(request);
  await h.respond(request, data);
  h.setNow(Date.parse(data.nextFetchAt));
  const { window } = h.dom;
  await h.act(() => {
    for (const type of ['focus', 'online', 'pageshow']) window.dispatchEvent(new window.Event(type));
  });
  assert.equal(weatherCalls(h).length, 3);
  assert.deepEqual(weatherCalls(h).slice(1).map(body), [rounded, rounded]);
  assert.equal(h.gps.length, 1);
});

test('Territory change before the GPS callback and actual unmount cannot submit old coordinates', async t => {
  const h = await setup(t, { main: false });
  await h.click(gps);
  await h.render({ territory: own({ id: 'other' }) }, () => h.gps[0].success(fix()));
  assert.equal(weatherCalls(h).length, 2, 'Initial and replacement area only');
  assert.deepEqual(body(weatherCalls(h)[0]), body(weatherCalls(h)[1]));
  await h.click(gps);
  await h.unmount();
  await complete(h);
  assert.equal(h.gps.length, 2);
  assert.equal(weatherCalls(h).length, 2);
});

test('Map GPS works without an area and two nearby fixes use the same rounded coordinates',async t=>{
  const h=await setup(t,{main:false,initial:{territory:own({boundary:null})}});
  assert.equal(weatherCalls(h).length,0);
  for(const delta of [0,.00001]){
    await h.click(gps);
    await complete(h,fix(9.35571+delta,47.13332+delta));
    const r=weatherCalls(h).at(-1);
    assert.deepEqual(body(r),rounded);
    await h.respond(r,forecast(r,delta?2:4));
    assert.match(control(h).textContent,delta?/2°C/:/4°C/);
  }
  assert.equal(h.gps.length,2);
  assert.equal(weatherCalls(h).length,2);
});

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

test('Late compass permission after pagehide waits for pageshow, even if the tab still reports visible', async t => {
  const h = await setup(t, { google: false, automatic: false });
  const w = h.dom.window;
  let resolve;
  const sensor = simulateCompass(h, () => new Promise(done => { resolve = done; }));
  await h.click(gps);
  await complete(h);
  await h.click('Kartenwerkzeuge');
  await h.click(compassButton);
  await h.act(() => {
    w.dispatchEvent(new w.Event('pagehide'));
    resolve('granted');
  });
  await h.act(() => {
    w.dispatchEvent(new w.Event('orientationchange'));
    sensor.read({ alpha: 10 });
  });
  assert.equal(sensor.listeners.size, 0);
  assert.equal(field(h), null);
  await h.act(() => w.dispatchEvent(new w.Event('pageshow')));
  assert.equal(sensor.listeners.size, 1);
  await h.act(() => sensor.read({ alpha: 10 }));
  assert.equal(field(h).getAttribute('transform'), 'rotate(350)');
  assert.equal(sensor.count(), 1);
  assert.equal(h.gps.length, 1);
});

const compassButton = 'Sichtfeld per Handykompass';
const compassStatus = h => h.container.querySelector('[data-revier-compass-status]')?.textContent;

// A synthetic compass with explicit frame and expiry timers. Never touch a
// physical sensor, system permission, account, camera, GPS or provider.
function simulateCompass(h, permission) {
  const w = h.dom.window;
  const orientation = new w.EventTarget();
  Object.defineProperty(w.screen, 'orientation', { configurable: true, value: orientation });
  orientation.angle = 0;
  let count = 0;
  w.DeviceOrientationEvent = permission ? { requestPermission(absolute) {
    assert.equal(absolute, true);
    count++;
    return permission();
  } } : class {};
  const add = w.addEventListener.bind(w), remove = w.removeEventListener.bind(w), listeners = new Set();
  w.addEventListener = (type, handler, ...args) => {
    if (type === 'deviceorientationabsolute') listeners.add(handler);
    add(type, handler, ...args);
  };
  w.removeEventListener = (type, handler, ...args) => {
    if (type === 'deviceorientationabsolute') listeners.delete(handler);
    remove(type, handler, ...args);
  };
  const later = w.setTimeout.bind(w), clear = w.clearTimeout.bind(w), tasks = new Map();
  w.setTimeout = (job, delay, ...args) => {
    if (![65, 4500, 15000].includes(delay)) return later(job, delay, ...args);
    const token = {};
    tasks.set(token, { job, delay });
    return token;
  };
  w.clearTimeout = token => { if (!tasks.delete(token)) clear(token); };
  const tick = (delay = 65) => {
    for (const [token, task] of tasks) if (task.delay === delay) { tasks.delete(token); task.job(); }
  };
  return {
    orientation, listeners, tick, count: () => count,
    read(values, type = 'deviceorientationabsolute') {
      const event = Object.assign(new w.Event(type), { alpha: 0, beta: 0, gamma: 0, absolute: true }, values);
      w.dispatchEvent(event);
      tick();
    },
  };
}

test('Android absolute compass rotates the local fan independently of wind, camera and screen orientation', async t => {
  const h = await setup(t), sensor = simulateCompass(h);
  await rotate(h, 90);
  await h.click(gps);
  await complete(h);
  const request = weatherCalls(h).at(-1);
  await h.respond(request, hourly(request, 4));
  assert.equal(sensor.listeners.size, 0);
  assert.equal(field(h), null);
  const calls = h.calls.length;
  await h.click('Kartenwerkzeuge');
  await h.click(compassButton);
  assert.equal(sensor.listeners.size, 1);
  await h.act(() => sensor.read({ alpha: 0, absolute: false }, 'deviceorientation'));
  assert.equal(field(h), null);
  await h.act(() => sensor.read({ alpha: 270 }));
  assert.equal(field(h)?.getAttribute('data-revier-gps-sight'), 'auto');
  assert.equal(field(h).getAttribute('transform'), 'rotate(0)');
  assert.equal(windAtFix(h).getAttribute('transform'), 'rotate(180)');
  await h.act(() => {
    sensor.orientation.angle = 90;
    sensor.orientation.dispatchEvent(new h.dom.window.Event('change'));
  });
  assert.equal(field(h), null);
  await h.act(() => sensor.read({ alpha: 270 }));
  assert.equal(field(h).getAttribute('transform'), 'rotate(90)');
  await h.act(() => sensor.read({ alpha: 270, beta: 88 }));
  assert.equal(field(h), null);
  assert.match(compassStatus(h), /flacher/);
  await h.act(() => sensor.read({ alpha: 0 }));
  assert.ok(field(h));
  await h.act(() => sensor.tick(15000));
  assert.equal(field(h), null);
  assert.equal(windAtFix(h).getAttribute('transform'), 'rotate(180)');
  assert.equal(h.calls.length, calls);
  assert.equal(h.gps.length, 1);
  await h.click('Kartenwerkzeuge');
  assert.equal(sensor.listeners.size, 0);
  await h.click(compassButton);
  await h.act(() => sensor.read({ alpha: 90 }));
  assert.equal(field(h), null);
  assert.equal(sensor.listeners.size, 0);
});

test('WebKit compass permission requires one tap and old sensor callbacks cannot survive hide, resume or unmount', async t => {
  const h = await setup(t, { google: false, automatic: false }), w = h.dom.window;
  const sensor = simulateCompass(h, () => Promise.resolve('granted'));
  await h.click(gps);
  await complete(h);
  await h.click('Kartenwerkzeuge');
  assert.equal(sensor.count(), 0);
  await h.click(compassButton);
  assert.equal(sensor.count(), 1);
  const [first] = sensor.listeners;
  const reading = { absolute: false, alpha: 80, beta: 0, gamma: 0, webkitCompassHeading: 310, webkitCompassAccuracy: 7 };
  await h.act(() => sensor.read(reading, 'deviceorientation'));
  assert.equal(field(h)?.getAttribute('transform'), 'rotate(310)');
  await h.act(() => sensor.read({ ...reading, webkitCompassAccuracy: -1 }, 'deviceorientation'));
  assert.equal(field(h), null);
  const change = phase => h.act(() => {
    Object.defineProperty(w.document, 'visibilityState', { configurable: true, value: phase });
    w.document.dispatchEvent(new w.Event('visibilitychange'));
  });
  await change('hidden');
  assert.equal(sensor.listeners.size, 0);
  await change('visible');
  await h.act(() => { first(reading); sensor.tick(); });
  assert.equal(field(h), null);
  await h.act(() => sensor.read({ ...reading, webkitCompassHeading: 0 }, 'deviceorientation'));
  assert.equal(field(h).getAttribute('transform'), 'rotate(0)');
  assert.equal(sensor.count(), 1);
  assert.equal(h.gps.length, 1);
  assert.equal(weatherCalls(h).length, 0);
  await h.unmount();
  assert.equal(sensor.listeners.size, 0);
});

for (const result of ['denied', 'late']) test('Compass permission ' + result + ' never invents a direction or requests GPS again', async t => {
  const h = await setup(t, { google: false, automatic: false });
  let resolve;
  const sensor = simulateCompass(h, () => new Promise(done => { resolve = done; }));
  await h.click(gps);
  await complete(h);
  await h.click('Kartenwerkzeuge');
  await h.click(compassButton);
  assert.equal(sensor.listeners.size, 0);
  if (result === 'late') {
    await h.click('Kartenwerkzeuge');
    await h.click(compassButton);
    await h.act(() => resolve('granted'));
  } else {
    await h.act(() => resolve('denied'));
    assert.match(compassStatus(h), /nicht erlaubt/);
  }
  assert.equal(sensor.listeners.size, 0);
  assert.equal(field(h), null);
  assert.equal(sensor.count(), 1);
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

const windAtFix = h => h.container.querySelector('[data-revier-gps-wind]');
const field = h => h.container.querySelector('[data-revier-gps-sight]');
const prompt = h => h.container.querySelector('[data-revier-sight-prompt]');
const rotate = (h, heading, known = true) => h.act(() => h.google.onOrientationChange({ heading, known, supported: known, view: h.google.view }));
async function beginSight(h) {
  await h.click('Kartenwerkzeuge');
  await h.click('Sichtfeld ausrichten');
  assert.ok(prompt(h));
}

for (const google of [true, false]) test('Wind at the blue dot follows the map fix and chosen hour only on ' + (google ? 'Google' : 'the sketch'), async t => {
  const h = await setup(t, { google });
  const area = weatherCalls(h)[0];
  await h.respond(area, hourly(area, 2));
  if (google) await rotate(h, 0);
  assert.equal(windAtFix(h), null);
  await h.click(gps);
  await complete(h);
  assert.equal(windAtFix(h), null);
  const request = weatherCalls(h).at(-1);
  assert.deepEqual(body(request), rounded);
  const result = hourly(request, 4);
  result.hourDetails.slice(12).forEach(row => { row[1] = 180; });
  await h.respond(request, result);
  assert.equal(windAtFix(h)?.getAttribute('transform'), 'rotate(270)');
  assert.match(windAtFix(h).getAttribute('aria-label'), /Windprognose am gerundeten GPS-Punkt.*aus O nach W.*18 km/);
  assert.equal(windAtFix(h).closest('.gpsDirections').style.left, position(h).style.left);
  assert.equal(windAtFix(h).closest('.gpsDirections').style.top, position(h).style.top);
  await h.click('Wind & Wetter');
  assert.equal(windAtFix(h), null);
  await press(h, panel(h).querySelector('[data-weather-day="2026-12-07"]'));
  await press(h, panel(h).querySelectorAll('button[aria-label*="auf Karte anzeigen"]')[15]);
  assert.equal(windAtFix(h)?.getAttribute('transform'), 'rotate(0)');
  assert.match(windAtFix(h).getAttribute('aria-label'), /aus S nach N/);
  if (google) {
    await rotate(h, 90);
    assert.equal(windAtFix(h).getAttribute('transform'), 'rotate(270)');
    await rotate(h, 0, false);
    assert.equal(windAtFix(h), null);
    await rotate(h, 0);
  }
  await h.click('Wind & Wetter');
  await press(h, panel(h).querySelector('[data-weather-target="area"]'));
  await h.click('Kartenwetter schliessen');
  assert.ok(position(h));
  assert.equal(windAtFix(h), null);
  assert.equal(h.gps.length, 1);
});

test('Viewing direction is a disposable local choice, independent of the forecast, zoom and map rotation', async t => {
  const h = await setup(t, { automatic: false });
  await rotate(h, 90);
  await h.click('Kartenwerkzeuge');
  assert.equal(h.container.querySelector('[aria-label="Sichtfeld ausrichten"]'), null);
  await h.click('Kartenwerkzeuge schliessen');
  await h.click(gps);
  await complete(h);
  await beginSight(h);
  assert.equal(h.google.measurement, null);
  await h.act(() => h.google.onPlace(center(h)));
  assert.match(prompt(h).textContent, /Weiter vom GPS-Punkt/);
  const old = h.google.onPlace;
  await h.act(() => h.google.onPlace([9.359, 47.13332]));
  assert.equal(prompt(h), null);
  assert.equal(field(h)?.getAttribute('transform'), 'rotate(0)');
  assert.match(field(h).getAttribute('aria-label'), /Blickrichtung O .*symbolisch/);
  await rotate(h, 180);
  assert.equal(field(h).getAttribute('transform'), 'rotate(270)');
  await beginSight(h);
  await h.act(() => old([9.35571, 47.14]));
  assert.ok(prompt(h));
  await press(h, [...prompt(h).querySelectorAll('button')].find(b => b.textContent === 'Abbrechen'));
  assert.equal(field(h).getAttribute('transform'), 'rotate(270)');
  await h.click('Kartenwerkzeuge');
  await press(h, [...h.container.querySelectorAll('button')].find(b => b.textContent === 'Sichtfeld entfernen'));
  assert.equal(field(h), null);
  await beginSight(h);
  await h.act(() => h.google.onPlace([9.35571, 47.14]));
  assert.equal(field(h).getAttribute('transform'), 'rotate(180)');
  await h.click(gps);
  await complete(h, fix(9.35572, 47.13333));
  assert.equal(field(h), null, 'even a second fix in the same weather cell resets the manual direction');
  assert.equal(h.gps.length, 2);
  assert.equal(weatherCalls(h).length, 0);
  assert.equal(windAtFix(h), null);
});

test('A calm forecast, an old fix or a separate weather lookup cannot put wind on the map fix', async t => {
  const h = await setup(t);
  await rotate(h, 0);
  await h.click(gps);
  await complete(h);
  const first = weatherCalls(h).at(-1);
  const calm = forecast(first);
  calm.entries[0].windSpeed = 0;
  await h.respond(first, calm);
  assert.ok(position(h));
  assert.match(control(h).textContent, /7°C/);
  assert.equal(windAtFix(h), null);
  await h.click(gps);
  await complete(h, fix(9.29, 47.14));
  const second = weatherCalls(h).at(-1);
  await h.respond(second, forecast(second));
  assert.ok(windAtFix(h));
  await h.click('Wind & Wetter');
  await h.click('GPS-Punkt');
  await complete(h, fix(9.290003, 47.140003));
  const third = weatherCalls(h).at(-1);
  assert.notEqual(third, second);
  assert.deepEqual(body(third), body(second));
  await h.respond(third, forecast(third));
  await h.click('Kartenwetter schliessen');
  assert.equal(windAtFix(h), null);
  assert.equal(h.gps.length, 3);
});

test('Losing orientation at zero heading retires even a pending tap in the same render turn', async t => {
  const h = await setup(t, { automatic: false });
  await rotate(h, 0);
  await h.click(gps);
  await complete(h);
  await beginSight(h);
  const old = h.google.onPlace, point = [9.359, 47.13332];
  await h.act(() => {
    h.google.onOrientationChange({ known: false, supported: false, heading: 0 });
    old(point);
  });
  assert.match(prompt(h).textContent, /Kartenausrichtung fehlt/);
  await rotate(h, 0);
  await h.act(() => old(point));
  assert.ok(prompt(h));
  assert.equal(field(h), null);
  await h.act(() => h.google.onPlace(point));
  assert.equal(field(h).getAttribute('transform'), 'rotate(90)');
  assert.equal(h.gps.length, 1);
});

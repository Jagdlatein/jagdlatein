const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const session = { email: 'learner@example.invalid', accountGeneration: '11111111-1111-4111-8111-111111111111' }, point = { lat: 47.12, lon: 8.12 };
const lease = { state: 'fetch', key: '47.12,08.12', lease: '22222222-2222-4222-8222-222222222222', payload: null, lastModified: null };
function raw(now = Date.now()) {
  const hour = Math.ceil(now / 3600000) * 3600000;
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [8.12, 47.12, 500] }, properties: { meta: { updated_at: new Date(now - 3600000).toISOString(), units: { air_temperature: 'celsius', wind_speed: 'm/s' } }, timeseries: Array.from({ length: 28 }, (_, index) => ({ time: new Date(hour + index * 3600000).toISOString(), data: { instant: { details: { air_temperature: 4 + index / 10, wind_speed: 2.5 } } } })) } };
}
function harness(options = {}) {
  const current = [], calls = [], requests = [];
  const loader = createLoader({ './course-progress-server': { getAccountDatabase() { return db; }, async requireCurrentAccount() { current.push(true); if (current.length === options.failIdentityAt) throw Object.assign(new Error('signed out'), { status: 401 }); } } });
  const helpers = loader('lib/revier-weather.js');
  const db = { async rpc(name, args) { calls.push({ name, args }); if (options.dbFail) return { error: { message: 'private db failure' } }; if (name === 'claim_revier_weather') return { data: options.claim || { ...lease, leaseUntil: new Date(Date.now() + 30000).toISOString() } }; if (name === 'pause_revier_weather' || name === 'reserve_revier_weather_expiry') return { data: null }; return { data: { payload: args.p_not_modified ? options.claim.payload : args.p_payload, checkedAt: new Date().toISOString(), nextFetchAt: new Date(Date.now() + 3 * 3600000).toISOString() } }; } };
  const fetcher = async (url, request) => { requests.push({ url, request }); if (options.fetcher) return options.fetcher(url, request); return Response.json(raw(), { headers: { Expires: new Date(Date.now() + 4 * 3600000).toUTCString(), 'Last-Modified': new Date(Date.now() - 3600000).toUTCString() } }); };
  return { api: loader('lib/revier-weather-server.js'), helpers, db, current, calls, requests, fetcher };
}

test('Provider receives only fixed URL roundedpoint and explicit application headers', async () => {
  const h = harness(); const result = await h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher });
  assert.equal(h.requests.length, 1); const request = h.requests[0];
  assert.equal(request.url, 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.12&lon=8.12');
  assert.equal(request.request.redirect, 'manual'); assert.equal(request.request.headers['User-Agent'], 'Jagdlatein/1.0 (https://jagdlatein.de/hilfe)');
  assert.deepEqual(Object.keys(request.request.headers).sort(), ['Accept', 'Accept-Encoding', 'User-Agent']);
  assert.doesNotMatch(JSON.stringify(request), /learner@|11111111|cookie|authorization|forwarded|territory|boundary/i);
  assert.ok(result.entries.length > 0); assert.equal(result.entries[0].windSpeed, 2.5); assert.equal(result.deprecated, false);
  assert.equal(h.calls[0].args.p_actor,require('node:crypto').createHash('sha256').update(`weather:${session.accountGeneration}:${new Date().toISOString().slice(0,10)}`).digest('hex'));
  assert.doesNotMatch(JSON.stringify(h.calls[0].args),/learner@|11111111/);
  assert.equal(h.current.length, 3); assert.equal(h.calls[1].name, 'reserve_revier_weather_expiry'); assert.equal(h.calls[2].name, 'finish_revier_weather');
});

test('Cache/database availability and current account are checked before any provider access', async () => {
  for (const options of [{ dbFail: true }, { claim: { state: 'waiting' } }, { failIdentityAt: 1 }, { failIdentityAt: 2 }]) {
    const h = harness(options); await assert.rejects(h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher })); assert.equal(h.requests.length, 0);
  }
  const h = harness(); for (const value of [{ ...point, email: session.email }, { lat: 47.12345, lon: 8.12345 }, { lat: 0, lon: 0 }]) await assert.rejects(h.api.readRevierWeather(session, value, { database: h.db, fetcher: h.fetcher }));
  assert.equal(h.calls.length, 0);
});

test('A daily quota response is explicit and cannot contact the provider',async()=>{
 const h=harness({claim:{state:'limited'}});
 await assert.rejects(h.api.readRevierWeather(session,point,{database:h.db,fetcher:h.fetcher}),error=>error.status===429&&/Tageslimit/.test(error.message));
 assert.equal(h.requests.length,0);
});

test('Shared cached forecasts perform no HTTP and preserve actual timestamps', async () => {
  const h = harness(), now = Date.now(), payload = h.helpers.normalizeRevierForecast(raw(now), point, now);
  const cached = harness({ claim: { state: 'cached', payload, checkedAt: new Date(now).toISOString(), nextFetchAt: new Date(now + 3600000).toISOString() } });
  const result = await cached.api.readRevierWeather(session, point, { database: cached.db, fetcher: cached.fetcher });
  assert.equal(cached.requests.length, 0); assert.equal(result.fetchedAt, payload.fetchedAt); assert.equal(result.modelUpdatedAt, payload.modelUpdatedAt);
});

test('Conditional304 preserves payload and sends the exact actual Last-Modified header', async () => {
  const normal = harness(), payload = normal.helpers.normalizeRevierForecast(raw(), point);
  const lastModified = new Date(Date.now() - 3600000).toUTCString();
  const h = harness({ claim: { ...lease, leaseUntil: new Date(Date.now() + 30000).toISOString(), payload, lastModified }, fetcher: () => new Response(null, { status: 304 }) });
  await h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher });
  assert.equal(h.requests[0].request.headers['If-Modified-Since'], lastModified); assert.equal(h.calls[2].args.p_not_modified, true);
});

test('Redirects, oversized responses, invalid UTF8, stale models and wrong units cannot become weather', async () => {
  const badUnits = raw(); badUnits.properties.meta.units.air_temperature = 'fahrenheit';
  const stale = raw(Date.now() - 30 * 3600000);
  const wrongLocation = raw(); wrongLocation.geometry.coordinates = [9, 48];
  const missingLocation = raw(); delete missingLocation.geometry;
  const cases = [() => new Response('', { status: 302, headers: { Location: 'https://evil.invalid' } }), () => new Response('x', { headers: { 'Content-Type': 'application/json', 'Content-Length': '999999' } }), () => new Response('x'.repeat(512 * 1024 + 1), { headers: { 'Content-Type': 'application/json' } }), () => new Response(new Uint8Array([0xff]), { headers: { 'Content-Type': 'application/json' } }), () => Response.json(stale), () => Response.json(badUnits), () => Response.json(wrongLocation), () => Response.json(missingLocation), () => new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } })];
  for (const fetcher of cases) { const h = harness({ fetcher }); await assert.rejects(h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher })); assert.equal(h.calls.length, 2); assert.equal(h.calls[1].name, 'reserve_revier_weather_expiry'); }
});

test('HTTP203 is surfaced as deprecated and429 pauses all point fetches', async () => {
  const old = harness({ fetcher: () => Response.json(raw(), { status: 203 }) });
  assert.equal((await old.api.readRevierWeather(session, point, { database: old.db, fetcher: old.fetcher })).deprecated, true);
  const limited = harness({ fetcher: () => new Response(null, { status: 429, headers: { 'Retry-After': '7200' } }) });
  await assert.rejects(limited.api.readRevierWeather(session, point, { database: limited.db, fetcher: limited.fetcher }));
  assert.equal(limited.calls[2].name, 'pause_revier_weather'); assert.ok(Date.parse(limited.calls[2].args.p_until) > Date.now() + 7100000);
});

test('Only bounded same-provider redirects with the exact approved roundedpoint may be followed', async () => {
  let step = 0;
  const h = harness({ fetcher: () => ++step === 1 ? new Response(null, { status: 302, headers: { Location: '/weatherapi/locationforecast/2.0/compact/?lat=47.12&lon=8.12' } }) : Response.json(raw()) });
  await h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher });
  assert.equal(h.requests.length, 2); assert.equal(new URL(h.requests[1].url).hostname, 'api.met.no');
  assert.equal(h.calls.filter(call => call.name === 'reserve_revier_weather_expiry').length, 2);
  for (const target of ['https://evil.invalid/?lat=47.12&lon=8.12', '/weatherapi/locationforecast/2.0/compact/?lat=47.12&lon=8.12&email=private', '/weatherapi/locationforecast/2.0/compact/?lat=47.12345&lon=8.12', 'http://api.met.no/weatherapi/locationforecast/2.0/compact/?lat=47.12&lon=8.12']) {
    const denied = harness({ fetcher: () => new Response(null, { status: 302, headers: { Location: target } }) });
    await assert.rejects(denied.api.readRevierWeather(session, point, { database: denied.db, fetcher: denied.fetcher })); assert.equal(denied.requests.length, 1);
  }
});

test('Delayed identity validation cannot start a provider request once its global lease budget is insufficient', async () => {
  for (const leaseUntil of [undefined, new Date(Date.now() + 13000).toISOString(), new Date(Date.now() - 1000).toISOString()]) {
    const h = harness({ claim: { ...lease, leaseUntil } });
    await assert.rejects(h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher })); assert.equal(h.requests.length, 0);
  }
});

test('A native pre-aborted request cannot enter identity checks or cache claims', async () => {
  const h = harness(), controller = new AbortController(); controller.abort();
  await assert.rejects(h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher, signal: controller.signal }), { status: 408 });
  assert.equal(h.current.length, 0); assert.equal(h.calls.length, 0); assert.equal(h.requests.length, 0);
});

test('Caller abort settles a stalled provider immediately without committing or returning a forecast', async () => {
  const controller = new AbortController(), h = harness({ fetcher: () => new Promise(() => {}) });
  const task = h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher, signal: controller.signal });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(h.requests.length, 1); controller.abort();
  await assert.rejects(task, { status: 408 }); assert.equal(h.calls.length, 1);
});

test('Actual route rejects origin/auth/account/body failures before the weather helper and returns private no-store', async () => {
  const account = createLoader()('lib/course-progress-server.js'), calls = [];
  const actualWeather = harness().api;
  const route = createLoader({
    '../../../../lib/course-progress-server': { ...account, requireAccountSession(req) { if (req.headers.get('x-test-session') !== 'yes') throw account.sessionRenewalRequired(); return session; } },
    '../../../../lib/revier-weather-server': { RevierWeatherError: actualWeather.RevierWeatherError, async readRevierWeather(actor, input) { calls.push({ actor, input }); return { synthetic: true }; } },
  })('app/api/revier/weather/route.js');
  function request({ origin = 'https://example.invalid', signed = true, token = session.accountGeneration, body = JSON.stringify(point), type = 'application/json' } = {}) {
    return new Request('https://example.invalid/api/revier/weather', { method: 'POST', headers: { origin, 'content-type': type, 'x-test-session': signed ? 'yes' : 'no', 'x-jagdlatein-revier-account': token }, body });
  }
  for (const [options, status] of [[{ origin: 'https://evil.invalid' }, 403], [{ signed: false }, 401], [{ token: 'different' }, 409], [{ body: '{' }, 400], [{ type: 'text/plain' }, 415], [{ body: ' '.repeat(513) }, 413]]) {
    const response = await route.POST(request(options)); assert.equal(response.status, status); assert.match(response.headers.get('cache-control'), /private.*no-store/); assert.equal(calls.length, 0);
  }
  const response = await route.POST(request()); assert.equal(response.status, 200); assert.equal(calls.length, 1); assert.deepEqual(calls[0].input, point);
});

test('Provider fetch and stalled body readers have one genuine12second total deadline', async () => {
  let cancelled = 0;
  const scenarios = [() => new Promise(() => {}), () => new Response(new ReadableStream({ pull() {}, cancel() { cancelled++; } }), { headers: { 'Content-Type': 'application/json' } })];
  const start = Date.now();
  await Promise.all(scenarios.map(async (fetcher, index) => { const h = harness({ fetcher }); await assert.rejects(h.api.readRevierWeather(session, point, { database: h.db, fetcher: h.fetcher }), /zu langsam/); assert.equal(h.calls.length, index === 0 ? 1 : 2); }));
  assert.ok(Date.now() - start >= 11900); assert.equal(cancelled, 1);
});

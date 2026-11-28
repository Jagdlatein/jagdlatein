// Independent regressions. Real isolated PostgreSQL and React effects; only
// synthetic forecast responses, coordinates and sessions. No external request.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createLoader, local } = require('./helpers/project-module.cjs');
const runtime = process.env.JL_PAYPAL_TEST_PGLITE_PATH || path.join(process.env.LOCALAPPDATA || '', 'Jagdlatein/paypal-sandbox/test-runtime/node_modules/@electric-sql/pglite');
if (!fs.existsSync(runtime)) throw Error('Set JL_PAYPAL_TEST_PGLITE_PATH to the existing isolated PGlite runtime.');
const { PGlite } = require(runtime);
const React = local('react'), accountKey = '11111111-1111-4111-8111-111111111111';
const point = { lat: 47.12, lon: 8.12 };
const territory = { id: 'synthetic', name: 'Private synthetic area', country: 'CH', boundary: { type: 'Polygon', coordinates: [[[8.12, 47.12], [8.121, 47.12], [8.121, 47.121], [8.12, 47.121], [8.12, 47.12]]] } };
const responseData = () => {
  const now = Date.now(); return { point, modelUpdatedAt: new Date(now - 3600000).toISOString(), fetchedAt: new Date(now).toISOString(),
    checkedAt: new Date(now).toISOString(), nextFetchAt: new Date(now + 3 * 3600000).toISOString(), deprecated: false,
    entries: [1, 2, 3].map(hour => ({ time: new Date(now + hour * 3600000).toISOString(), temperature: 4.3, windSpeed: 2.7 })) };
};

test('provider Expires remains durably honoured even when a received response cannot be used', async () => {
  const pg = new PGlite();
  try {
    await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await pg.exec(fs.readFileSync(path.resolve(__dirname, '../supabase/migrations/20261128140000_revier_weather_cache.sql'), 'utf8'));
    const db = { async rpc(name, args = {}) {
      assert.match(name, /^[a-z_]*revier_weather[a-z_]*$/);
      const keys = Object.keys(args); assert.ok(keys.every(key => /^p_[a-z_]+$/.test(key)));
      const sql = `select public."${name}"(${keys.map((key, index) => `"${key}" => $${index + 1}`).join(',')}) as result`;
      const values = keys.map(key => args[key] && typeof args[key] === 'object' ? JSON.stringify(args[key]) : args[key]);
      try { return { data: (await pg.query(sql, values)).rows[0].result, error: null }; }
      catch (error) { return { data: null, error: { message: error.message } }; }
    } };
    const server = createLoader({ './course-progress-server': { getAccountDatabase() { return db; }, async requireCurrentAccount() {} } })('lib/revier-weather-server.js');
    const expiry = new Date(Date.now() + 6 * 3600000).toUTCString();
    const responses = [
      () => new Response('{', { headers: { 'Content-Type': 'application/json', Expires: expiry } }),
      () => Response.json({ type: 'Feature', geometry: { type: 'Point', coordinates: [8.12, 47.12, 500] }, properties: { meta: { updated_at: new Date().toISOString(), units: { air_temperature: 'fahrenheit', wind_speed: 'm/s' } }, timeseries: [] } }, { headers: { Expires: expiry } }),
      () => new Response('{}', { headers: { 'Content-Type': 'application/json', 'Content-Length': String(512 * 1024 + 1), Expires: expiry } }),
      () => new Response(null, { status: 302, headers: { Location: 'https://foreign.invalid/', Expires: expiry } }),
    ];
    for (const makeResponse of responses) {
      await pg.exec("truncate public.revier_weather_cache; update public.revier_weather_gate set next_request_at='-infinity';");
      let requests = 0;
      await assert.rejects(server.readRevierWeather({ email: 'synthetic@example.invalid', accountGeneration: accountKey }, point, { database: db,
        fetcher: async url => { requests++; assert.equal(new URL(url).hostname, 'api.met.no'); return makeResponse(); } }));
      assert.equal(requests, 1);
      const row = (await pg.query('select next_fetch_at from public.revier_weather_cache')).rows[0];
      assert.ok(Date.parse(row.next_fetch_at) >= Date.parse(expiry), 'Known provider expiry must survive invalid JSON, rejected units, oversize and rejected redirects');
    }
  } finally { await pg.close(); }
});

test('a blocked upstream gate does not let waiting clients exhaust cache capacity with new points', async () => {
  const pg = new PGlite();
  try {
    await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await pg.exec(fs.readFileSync(path.resolve(__dirname, '../supabase/migrations/20261128140000_revier_weather_cache.sql'), 'utf8'));
    await pg.exec("update public.revier_weather_gate set next_request_at=clock_timestamp()+interval '1 hour'");
    for (let index = 0; index < 10; index++) {
      const result = (await pg.query('select public.claim_revier_weather($1,$2,$3) as value', [47 + index / 100, 8.12, 'a'.repeat(64)])).rows[0].value;
      assert.equal(result.state, 'waiting');
    }
    assert.equal((await pg.query('select count(*)::integer as total from public.revier_weather_cache')).rows[0].total, 0,
      'Only admitted upstream work may allocate a previously unseen point');
  } finally { await pg.close(); }
});

test('lost response-metadata acknowledgement durably blocks a retry after the ordinary three-hour reservation', async () => {
  const pg = new PGlite();
  try {
    await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await pg.exec(fs.readFileSync(path.resolve(__dirname, '../supabase/migrations/20261128140000_revier_weather_cache.sql'), 'utf8'));
    let failAcknowledgementAt = 1, acknowledgement = 0;
    const db = { async rpc(name, args = {}) {
      if (name === 'reserve_revier_weather_expiry' && ++acknowledgement === failAcknowledgementAt) return { data: null, error: { message: 'Synthetic unavailable metadata acknowledgement' } };
      assert.match(name, /^[a-z_]*revier_weather[a-z_]*$/);
      const keys = Object.keys(args); assert.ok(keys.every(key => /^p_[a-z_]+$/.test(key)));
      const values = keys.map(key => args[key] && typeof args[key] === 'object' ? JSON.stringify(args[key]) : args[key]);
      const sql = `select public."${name}"(${keys.map((key, index) => `"${key}" => $${index + 1}`).join(',')}) as result`;
      return { data: (await pg.query(sql, values)).rows[0].result, error: null };
    } };
    const server = createLoader({ './course-progress-server': { getAccountDatabase() { return db; }, async requireCurrentAccount() {} } })('lib/revier-weather-server.js');
    const actor = { email: 'synthetic@example.invalid', accountGeneration: accountKey };
    for (const failAt of [1, 2]) {
      failAcknowledgementAt = failAt; acknowledgement = 0;
      await pg.exec("truncate public.revier_weather_cache; update public.revier_weather_gate set next_request_at='-infinity'");
      let requests = 0;
      const options = { database: db, fetcher: async () => {
        requests++;
        if (failAt === 2 && requests === 1) return new Response(null, { status: 302, headers: {
          Location: 'https://api.met.no/weatherapi/locationforecast/2.0/compact/?lat=47.12&lon=8.12',
          Expires: new Date(Date.now() + 20 * 60000).toUTCString(),
        } });
        return new Response('{', { headers: { 'Content-Type': 'application/json', Expires: new Date(Date.now() + 6 * 3600000).toUTCString() } });
      } };
      await assert.rejects(server.readRevierWeather(actor, point, options)); assert.equal(requests, failAt);
      // Simulate the normal retry timestamps becoming due. The uncertainty flag
      // must still prohibit another request, including on a later redirect hop.
      await pg.exec("update public.revier_weather_cache set next_fetch_at=clock_timestamp()-interval '1 second',lease_until=clock_timestamp()-interval '1 second'; update public.revier_weather_gate set next_request_at='-infinity';");
      await assert.rejects(server.readRevierWeather(actor, point, options));
      assert.equal(requests, failAt, 'A different instance must not repeat a request with unknown unacknowledged response expiry');
    }
  } finally { await pg.close(); }
});

const nativeProps = node => node?.[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
async function view(t) {
  const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP, 'jagdlatein-page-menu-dom/node_modules/jsdom'));
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.invalid/mein-revier' });
  const descriptors = new Map(), calls = [];
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url, options) => new Promise(resolve => calls.push({ url, options, resolve })) })) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const Weather = createLoader()('components/RevierWeather.js').default, container = dom.window.document.getElementById('root');
  const root = local('react-dom/client').createRoot(container);
  let props = { territory, accountKey };
  await React.act(async () => root.render(React.createElement(Weather, props)));
  t.after(async () => { await React.act(async () => root.unmount()); for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } dom.window.close(); });
  return { dom, calls, container, click: () => nativeProps(container.querySelector('button')).onClick,
    rerender: next => React.act(async () => { props = { ...props, ...next }; root.render(React.createElement(Weather, props)); }),
    logout: () => dom.window.dispatchEvent(new dom.window.Event('jagdlatein-logout')) };
}

test('logout invalidates a retained weather click synchronously before React commits', async t => {
  const h = await view(t), oldClick = h.click();
  await React.act(async () => { h.logout(); oldClick(); assert.equal(h.calls.length, 0); });
  assert.equal(h.calls.length, 0);
});

test('logout aborts a pending forecast and prevents its values returning to the logged-out view', async t => {
  const h = await view(t), oldClick = h.click();
  await React.act(async () => { oldClick(); }); assert.equal(h.calls.length, 1);
  await React.act(async () => {
    h.logout(); assert.equal(h.calls[0].options.signal.aborted, true);
    h.calls[0].resolve(Response.json(responseData())); oldClick();
  });
  assert.equal(h.calls.length, 1);
  assert.doesNotMatch(h.container.textContent, /Modellstand|4[.,]3 °C/);
});

test('switching territory alone does not rearm a weather view after logout', async t => {
  const h = await view(t);
  await React.act(async () => { h.logout(); });
  await h.rerender({ territory: { ...territory, id: 'other-synthetic' } });
  assert.equal(Boolean(h.container.querySelector('button')), false);
  assert.match(h.container.textContent, /erneut anmelden/);
  assert.equal(h.calls.length, 0);
});

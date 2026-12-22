// Actual Canvas, server projection and client validation with isolated catalogues.
// No real map SDK, official provider, account, geocoder or GPS request.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const { createLoader } = require('./helpers/project-module.cjs');
const fixtureFile = path.join(__dirname, 'test-revier-google-direct.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8');
const fixtureEnd = fixtureSource.indexOf('\nconst placeResult=');
assert.ok(fixtureEnd > 0 && !fixtureSource.slice(0, fixtureEnd).includes('\ntest('));
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', fixtureSource.slice(0, fixtureEnd) + '\nmodule.exports = { fixture, propsOf, territory };\n')(
  createRequire(fixtureFile), fixtureModule, fixtureModule.exports);
const { fixture, propsOf, territory } = fixtureModule.exports;
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const STAMP = '2026-12-01T09:30:00.000Z';
const box = [8, 47, 8.01, 47.01];
const polygon = invalid => ({ type: 'Polygon', coordinates: [[
  [8,47], [8.01,47], [8.01,47.01], invalid ? [8.01,47] : [8,47.01], [8,47],
]] });
function catalogue(unsupported) {
  const load = createLoader(), source = load('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'SH');
  assert.ok(source);
  const features = Array.from({ length: unsupported + 1 }, (_, index) => {
    const nummer = String(index + 1), uuid = `00000000-0000-4000-8000-${nummer.padStart(12, '0')}`;
    return { type: 'Feature', id: 'sh.administrative_einteilungen.jagdreviere.' + uuid,
      bbox: [...box], properties: { nummer, uuid, name: 'Synthetisches SH-Revier ' + nummer }, geometry: polygon(index > 0) };
  });
  const parsed = load('lib/revier-boundaries-server.js').parseOfficialBoundaries(
    { type: 'FeatureCollection', bbox: [...box], features }, STAMP, source, { count: features.length });
  assert.equal(parsed.completeness.ready, 1); assert.equal(parsed.completeness.unsupported, unsupported);
  return { ...load('lib/revier-map-boundaries.js').createRevierMapBoundaryResponse(parsed, { country: 'CH', region: 'SH' }), accountKey: ACCOUNT };
}
async function ready(t, unsupported = null, singleSource = false) {
  const overview = { type: 'Polygon', coordinates: [[[5,46],[10,46],[10,54],[5,54],[5,46]]] };
  const h = await fixture(t, { catalogues: true, initial: { disabled: true, showAllAvailableBoundaries: !singleSource, territory: territory({ ...(singleSource ? { region: 'SH' } : {}), boundary: overview }) } });
  if (unsupported !== null) {
    const body = catalogue(unsupported), originalFetch = global.fetch;
    global.fetch = async (url, options) => {
      const response = await originalFetch(url, options);
      if (typeof url === 'string' && url.startsWith('/api/revier/boundaries?') &&
          new URL(url, 'https://example.invalid').searchParams.get('region') === 'SH') return Response.json(body);
      return response;
    };
  }
  await h.render({ disabled: false }); await h.finish();
  for (let turn = 0; turn < 4; turn++) await h.act();
  return h;
}
for (const missing of [1, 2]) test(`The incomplete geometry warning names ${missing + 1} excluded objects outside closed source details`, async t => {
  const h = await ready(t, missing), original = structuredClone(h.props.territory);
  const warning = h.container.querySelector('[aria-label="Grenzabdeckung"]');
  assert.ok(Boolean(warning)); assert.equal(warning.getAttribute('role'), 'status');
  assert.equal(warning.textContent, `${missing + 1} Grenzobjekte nicht darstellbar · Teilabdeckung`);
  assert.equal(Boolean(warning.closest('footer')), true); assert.equal(Boolean(warning.closest('details')), false);
  assert.equal(h.container.querySelector('footer details').open, false);
  assert.equal(Boolean(h.container.querySelector('aside[aria-label="Kartenebenen"], aside[aria-label="Kartenwerkzeuge"]')), false);
  assert.deepEqual(h.props.territory, original); assert.equal(h.created.length, 0);
  const officialShapes = [...h.sdk.layers.at(-1).features.values()].filter(feature => feature.getProperty('role') === 'official');
  assert.equal(officialShapes.length, 117, 'The overview draws the eleven existing supported originals, all 87 synthetic HE territory drawings and the 19 SN territories, never the separate reference or excluded SH geometries');
});
test('A fully supported SH catalogue does not show a missing-geometry warning', async t => {
  const h = await ready(t, null, true);
  assert.equal(Boolean(h.container.querySelector('[aria-label="Grenzabdeckung"]')), false);
  const calls = h.requests.filter(item => item.url.startsWith('/api/revier/boundaries?'));
  assert.equal(calls.length, 1, 'Enabling the prepared map reads only the one fully-supported SH source');
  assert.ok(calls.every(item => new URL(item.url, 'https://example.invalid').searchParams.get('region') === 'SH'));
  assert.equal([...h.sdk.layers.at(-1).features.values()].filter(feature => feature.getProperty('role') === 'official').length, 1);
});
test('Hiding the official layer immediately hides its warning and enabling it restores the current count', async t => {
  const h = await ready(t, 2), original = structuredClone(h.props.territory);
  assert.ok(Boolean(h.container.querySelector('[aria-label="Grenzabdeckung"]')));
  await h.click('Kartenwerkzeuge');
  const checkbox = [...h.container.querySelectorAll('input[type="checkbox"]')].find(input => input.parentElement.textContent.includes('Amtliche Grenzobjekte'));
  assert.ok(Boolean(checkbox));
  await h.act(() => propsOf(checkbox).onChange({ target: { checked: false } }));
  assert.equal(Boolean(h.container.querySelector('[aria-label="Grenzabdeckung"]')), false);
  await h.act(() => propsOf(checkbox).onChange({ target: { checked: true } }));
  for (let turn = 0; turn < 4; turn++) await h.act();
  const warning = h.container.querySelector('[aria-label="Grenzabdeckung"]');
  assert.ok(Boolean(warning)); assert.match(warning.textContent, /^3 Grenzobjekte /);
  assert.deepEqual(h.props.territory, original); assert.equal(h.created.length, 0);
});

test('All fourteen sources retain Berns one unsupported original when SH is fully supported', async t => {
  const h = await ready(t, 0);
  const warning = h.container.querySelector('[aria-label="Grenzabdeckung"]');
  assert.ok(warning); assert.equal(warning.textContent, '1 Grenzobjekt nicht darstellbar · Teilabdeckung');
  assert.equal(warning.closest('details'), null);
  const calls = h.requests.filter(item => item.url.startsWith('/api/revier/boundaries?'));
  assert.equal(calls.length, 14, 'Enabling the prepared map reads all fourteen sources once');
  assert.equal(new Set(calls.map(item => new URL(item.url, 'https://example.invalid').searchParams.get('region'))).size, 14);
});

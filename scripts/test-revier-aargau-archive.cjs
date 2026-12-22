// Local public AGIS archive, real server and synthetic account only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const { gunzipSync } = require('node:zlib');
const { createLoader, root } = require('./helpers/project-module.cjs');

const profile = { country: 'CH', region: 'AG' };
const sourceId = 'ch-ag-jagdreviere-20190101', fetchedAt = '2026-12-02T15:01:02.940Z';
const file = join(root, 'data/geodata/ag-jagdreviere-20190101.json.gz');
const account = '11111111-1111-4111-8111-111111111111';
const originalFetch = global.fetch;
let requests = 0;
test.before(() => { global.fetch = () => { requests++; throw Error('No provider access'); }; });
test.after(() => { global.fetch = originalFetch; assert.equal(requests, 0); });

test('The 2019–2026 archive preserves the exact original export, date, numbers and coordinates', async () => {
  const raw = gunzipSync(await fs.readFile(file));
  const start = raw.indexOf(',"features":') + Buffer.byteLength(',"features":');
  const geojson = raw.subarray(start, -2);
  assert.equal(createHash('sha256').update(geojson).digest('hex'), '5c11299a8472039c8d8ada9dbcd0d3d7c122f6f259879f79fad862d2e280dcd3');
  const originals = JSON.parse(geojson).features;
  let reads = 0;
  const load = createLoader({ 'node:fs/promises': { ...fs, open(path, flags) {
    assert.equal(path, file); assert.equal(flags, 'r'); reads++; return fs.open(path, flags);
  } } });
  const server = load('lib/revier-boundaries-server.js');
  const [map, list] = await Promise.all([
    server.getOfficialBoundaryResponse({ ...profile, mode: 'map' }),
    server.getOfficialBoundaryResponse(profile),
  ]);
  assert.equal(map.fetchedAt, fetchedAt); assert.equal(list.fetchedAt, fetchedAt);
  assert.equal(map.source.id, sourceId); assert.equal(map.source.datasetDate, '2019-01-01');
  assert.equal(map.entries.length, 180); assert.equal(list.entries.length, 180);
  assert.equal(map.completeness.ready, 180); assert.equal(map.completeness.territories, 178);
  assert.equal(map.completeness.protectedAreas, 2);
  assert.ok(list.entries.every(e => !Object.hasOwn(e, 'boundary')));
  const indexed = new Map(map.entries.map(e => [e.id, e]));
  for (const { properties, geometry } of originals) {
    const entry = indexed.get(String(properties.NUMMER));
    assert.equal(entry.name, properties.NAME);
    assert.deepEqual(entry.boundary, geometry);
    assert.equal(entry.kind, [301, 900].includes(properties.NUMMER) ? 'special-area' : 'territory');
  }
  const detail = await server.getOfficialBoundaryResponse({ ...profile, id: '71' });
  assert.equal(detail.entry.name, 'Mandach');
  assert.deepEqual(detail.boundarySource, { sourceId, datasetDate: '2019-01-01', featureId: '71', fetchedAt, changed: false });
  for (const id of ['301', '900']) await assert.rejects(server.getOfficialBoundaryResponse({ ...profile, id }),
    { status: 422, code: 'REVIER_BOUNDARY_PROTECTED' });
  assert.equal(reads, 1);
  let providerCalls = 0;
  await assert.rejects(server.fetchOfficialBoundaries({ ...profile, fetcher() { providerCalls++; throw Error('Isolated transport'); } }),
    { status: 503, code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  assert.ok(providerCalls > 0);
  assert.equal((await server.getOfficialBoundaryResponse(profile)).fetchedAt, fetchedAt);
  assert.equal(reads, 1);
});

test('Missing, truncated and altered archives cannot publish, poison the cache or fall back to the 2027 layer', async () => {
  const bytes = await fs.readFile(file);
  let attempts = 0, closed = 0;
  const server = createLoader({ 'node:fs/promises': { ...fs, async open(...args) {
    attempts++;
    if (attempts === 1) throw Error('Missing archive');
    if (attempts === 4) return fs.open(...args);
    return {
      stat: async () => ({ isFile: () => true, size: attempts === 2 ? bytes.length - 1 : bytes.length }),
      async readFile() { const bad = Buffer.from(bytes); bad[1200] ^= 1; return bad; },
      async close() { closed++; },
    };
  } } })('lib/revier-boundaries-server.js');
  for (let n = 0; n < 3; n++) await assert.rejects(server.fetchOfficialBoundaries(profile),
    { status: 503, code: 'REVIER_BOUNDARIES_UNAVAILABLE' });
  assert.equal(closed, 2);
  assert.equal((await server.fetchOfficialBoundaries(profile)).entries.length, 180);
  assert.equal(attempts, 4);
});

test('The Aargau route requires a current account before reading and again before returning the archive', async () => {
  let checks = 0, reads = 0, rejectAt = 1;
  const load = createLoader({
    'node:fs/promises': { ...fs, open(...args) { reads++; return fs.open(...args); } },
    '../../../../lib/course-progress-server': {
      requireAccountSession() { return { email: 'synthetic@example.invalid', accountGeneration: account }; },
      getAccountDatabase() { return {}; },
      async requireCurrentAccount() { if (++checks === rejectAt) throw Object.assign(Error('Expired'), { status: 401 }); },
    },
  });
  const route = load('app/api/revier/boundaries/route.js');
  const get = () => route.GET(new Request('https://example.invalid/api/revier/boundaries?country=CH&region=AG&id=71'));
  for (const phase of [1, 2]) {
    checks = 0; rejectAt = phase;
    const response = await get();
    assert.equal(response.status, 401); assert.equal(checks, phase); assert.equal(reads, phase - 1);
    assert.equal(Object.hasOwn(await response.json(), 'entry'), false);
  }
  checks = 0; rejectAt = 0;
  const response = await get(), body = await response.json();
  assert.equal(response.status, 200); assert.equal(checks, 2);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(body.accountKey, account); assert.equal(body.entry.name, 'Mandach');
  assert.equal(body.boundarySource.fetchedAt, fetchedAt);
});

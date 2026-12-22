const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createLoader, root } = require('./helpers/project-module.cjs');
const index = require('../lib/revier-regional-index.json');

const oldGeneration = process.env.ACCOUNT_GENERATION_ENABLED;
process.env.ACCOUNT_GENERATION_ENABLED = 'true';
test.after(() => {
  if (oldGeneration === undefined) delete process.env.ACCOUNT_GENERATION_ENABLED;
  else process.env.ACCOUNT_GENERATION_ENABLED = oldGeneration;
});
const real = createLoader();
const progress = real('lib/course-progress-server.js');
const revier = real('lib/revier-server.js');
const push = real('lib/push-registration.js');
const routeFile = 'app/api/revier/boundaries/regional/route.js';
const generationHeader = 'x-jagdlatein-account-generation';
const generation = '11111111-1111-4111-8111-111111111111';
const changed = '22222222-2222-4222-8222-222222222222';
const session = { email: 'isolated@example.invalid', accountGeneration: generation, admin: false, paid: false };
const profile = { email: session.email, account_generation: generation };
const sample = Buffer.from('[{"id":"1","name":"Prüfgebiet"}]\r\n');
const hash = body => createHash('sha256').update(body).digest('hex');
const cap = 2 * 1024 * 1024;

// Exercise real route, file reader, account-generation checks and interruption handling.
// Only the session, database rows and (except in the corpus test) files are simulated.
function fixture({ corpus = false, bytes = sample, pin = {} } = {}) {
  const controller = new AbortController();
  const h = { events: [], session, profile, bytes, size: bytes.length, regular: true, blockSize: Infinity };
  const event = name => {
    h.events.push(name);
    if (h.abort === name || (h.abort === 'finalAccount' && name === 'account' && h.events.includes('close'))) controller.abort();
  };
  const database = {
    from(table) {
      assert.equal(table, 'userprofile');
      return {
        select(fields) { assert.equal(fields, 'email,account_generation'); return this; },
        ilike(key, value) { assert.equal(key, 'email'); assert.equal(value, session.email); return this; },
        async maybeSingle() { event('account'); return { data: h.profile, error: null }; },
      };
    },
  };
  const auth = {
    requireAccountSession() {
      event('session');
      if (!h.session) throw progress.sessionRenewalRequired();
      return h.session;
    },
    getAccountDatabase(code, user) {
      assert.equal(code, 'REVIER_UNAVAILABLE');
      assert.equal(user, session);
      return database;
    },
    requireCurrentAccount: progress.requireCurrentAccount,
  };
  const overrides = {
    '../../../../../lib/course-progress-server': auth,
    '../../../../../lib/revier-server': revier,
    '../../../../../lib/push-registration': push,
    './revier-server': revier,
  };
  if (!corpus) {
    const record = { pages: [{ bytes: bytes.length, sha256: hash(bytes), ...pin }] };
    overrides['./revier-regional-index.json'] = { 'ch-test': record, '../bad': record };
    overrides['node:fs/promises'] = {
      async open(filename, mode) {
        event('open');
        assert.equal(filename, path.join(root, 'data/geodata/regional-v1/ch-test/0.json'));
        assert.equal(mode, 'r');
        if (h.missing) throw Error('ENOENT internal/path');
        return {
          async stat() { event('stat'); return { isFile: () => h.regular, size: h.size }; },
          async read(buffer, offset, remaining, position) {
            event('read');
            assert.equal(buffer.length, h.size + 1);
            assert.equal(offset, position);
            assert.equal(remaining, buffer.length - offset);
            const end = position + Math.min(remaining, h.blockSize);
            return { bytesRead: h.bytes.copy(buffer, offset, position, end) };
          },
          async close() {
            event('close');
            if (Object.hasOwn(h, 'afterRead')) h.profile = h.afterRead;
          },
        };
      },
    };
  }
  h.route = createLoader(overrides)(routeFile);
  h.headers = new Headers({ [generationHeader]: generation });
  h.get = (query = 'source=ch-test&page=0', method = 'GET') => h.route.GET(new Request(
    'https://example.invalid/api/revier/boundaries/regional?' + query,
    { headers: h.headers, signal: controller.signal, method },
  ));
  return h;
}

function checkHeaders(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control'), /private.*no-store/);
  assert.match(response.headers.get('vary'), /Cookie/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
}
async function denied(response, status) {
  checkHeaders(response, status);
  assert.equal(response.headers.get(generationHeader), null);
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ['code', 'message']);
  assert.doesNotMatch(JSON.stringify(data), /internal|ENOENT|Prüfgebiet|11111111|@example/);
}
async function payload(response, bytes) {
  checkHeaders(response, 200);
  assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(response.headers.get(generationHeader), generation);
  assert.equal(response.headers.get('content-length'), String(bytes));
  const body = Buffer.from(await response.arrayBuffer());
  assert.equal(body.length, bytes);
  return body;
}

test('normal account gets byte-identical UTF-8 and CRLF after two account checks', async () => {
  const h = fixture();
  h.blockSize = 7;
  assert.deepEqual(await payload(await h.get('page=0&source=ch-test'), sample.length), sample);
  assert.deepEqual(h.events.slice(0, 4), ['session', 'account', 'open', 'stat']);
  assert.ok(h.events.filter(name => name === 'read').length >= 3);
  assert.deepEqual(h.events.slice(-2), ['close', 'account']);
});

test('only GET can access the regional page store', async () => {
  const h = fixture();
  for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    assert.equal(h.route[method], undefined);
    const response = await h.get(undefined, method);
    assert.equal(response.headers.get('allow'), 'GET');
    await denied(response, 405);
  }
  assert.deepEqual(h.events, []);
});

test('exact known source and one canonical, in-range page are mandatory', async () => {
  const h = fixture();
  for (const query of [
    '', 'page=0', 'source=ch-test', 'source=ch-test&source=ch-test', 'page=0&page=0',
    'source=ch-test&page=0&name=x', 'source=ch-test&page=0&source=ch-test', 'source=ch-test&page=0&page=0',
    ...['', '01', '+0', '-0', '0.0', '1', '0x0', '1e0', '0%0a', '999999999999999999', '../0'].map(p => 'source=ch-test&page=' + p),
    ...['', 'CH-test', 'ch-unknown', '__proto__', 'constructor', 'ch-test%00', '../bad', '..%5Cbad'].map(s => 'source=' + s + '&page=0'),
  ]) await denied(await h.get(query), 400);
  assert.ok(h.events.every(e => e === 'session'));
});

test('anonymous, malformed or stale sessions do not open files', async () => {
  const h = fixture();
  for (const user of [null, { ...session, email: 'INVALID' }, { ...session, accountGeneration: 'bad' }]) {
    h.session = user;
    await denied(await h.get(), 401);
  }
  h.session = session;
  h.headers.delete(generationHeader);
  await denied(await h.get(), 409);
  h.headers.set(generationHeader, changed);
  await denied(await h.get(), 409);
  assert.deepEqual(h.events, Array(5).fill('session'));
});

test('deletion or account replacement before or during reading prevents disclosure', async () => {
  for (const invalid of [null, { ...profile, account_generation: changed }]) {
    const h = fixture();
    h.profile = invalid;
    await denied(await h.get(), 401);
    assert.deepEqual(h.events, ['session', 'account']);
    h.profile = profile;
    h.afterRead = invalid;
    await denied(await h.get(), 401);
    assert.deepEqual(h.events.slice(-2), ['close', 'account']);
  }
});

test('abort at every read boundary withholds data and closes opened files', async () => {
  for (const point of ['session', 'account', 'open', 'stat', 'read', 'close', 'finalAccount']) {
    const h = fixture();
    h.abort = point;
    await denied(await h.get(), 503);
    assert.equal(h.events.includes('open'), h.events.includes('close'));
    if (point === 'finalAccount') assert.deepEqual(h.events.slice(-2), ['close', 'account']);
    else assert.ok(!h.events.includes('open') || h.events.at(-1) === 'close');
  }
});

test('invalid length or digest in the manifest is blocked before file access', async () => {
  for (const pin of [{ bytes: 0 }, { bytes: 1.5 }, { bytes: cap + 1 }, { sha256: 'bad' }]) {
    const h = fixture({ pin });
    await denied(await h.get(), 503);
    assert.ok(!h.events.includes('open'));
  }
});

test('missing, non-file, changed, truncated and growing pages fail closed', async () => {
  for (const edit of [
    { missing: true }, { regular: false }, { size: cap + 1 },
    { bytes: Buffer.alloc(sample.length) }, { bytes: sample.subarray(1) },
    { bytes: Buffer.concat([sample, Buffer.from('x')]) },
  ]) {
    const h = Object.assign(fixture(), edit);
    await denied(await h.get(), 503);
    assert.equal(h.events.includes('close'), !edit.missing);
  }
});

test('the inclusive page limit is two MiB', async () => {
  const bytes = Buffer.from('[' + ' '.repeat(cap - 2) + ']');
  const h = fixture({ bytes });
  assert.deepEqual(await payload(await h.get(), cap), bytes);
});

test('all installed pages match their digests, ordered IDs and non-selectable records', async () => {
  const h = fixture({ corpus: true });
  assert.ok(Object.keys(index).length > 0);
  for (const [source, meta] of Object.entries(index)) {
    assert.match(source, /^[a-z0-9-]+$/);
    const ids = [], blocked = [];
    for (const [ordinal, pin] of meta.pages.entries()) {
      const body = await payload(await h.get('source=' + source + '&page=' + ordinal), pin.bytes);
      assert.equal(hash(body), pin.sha256);
      assert.deepEqual(body, await fs.readFile(path.join(root, 'data/geodata/regional-v1', source, ordinal + '.json')));
      const entries = JSON.parse(body);
      assert.equal(entries.length, pin.count);
      assert.equal(entries.filter(entry => entry.geometry).length, pin.ready);
      for (const row of entries) {
        ids.push(row.id);
        if (!row.geometry || row.kind !== 'territory') blocked.push(row.id);
      }
    }
    assert.deepEqual(ids, meta.ids);
    assert.deepEqual(blocked.sort(), [...meta.blocked].sort());
    await denied(await h.get('source=' + source + '&page=' + meta.pages.length), 400);
  }
});

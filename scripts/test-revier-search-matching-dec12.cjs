// Actual ReactDOM/StrictMode and boundary hook/normalizer. Public original
// Hessen identities with explicitly synthetic geometries; isolated fake
// account, HTTP, GPS and storage doubles. No provider or real account calls.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const fixtureFile = path.join(__dirname, 'test-revier-quick-choice.cjs');
const fixtureSource = fs.readFileSync(fixtureFile, 'utf8'), prefixEnd = fixtureSource.indexOf('\ntest(');
assert.ok(prefixEnd > 0 && !fixtureSource.slice(0, prefixEnd).includes('\ntest('));
const fixtureModule = { exports: {} };
new Function('require', 'module', 'exports', '__dirname', fixtureSource.slice(0, prefixEnd) + '\nmodule.exports={fixture,catalogue,nativeProps,own,loadData,A,B};')(
  createRequire(fixtureFile), fixtureModule, fixtureModule.exports, __dirname);
const { fixture, catalogue, nativeProps, own, loadData, B } = fixtureModule.exports;
const identities = loadData('lib/revier-hessen-catalogue.js').HESSEN_GG_CATALOGUE;
const body = () => catalogue({ country: 'DE', region: 'HE', rows: identities.map(row => ({ ...row, kind: 'territory', status: 'ready' })) });
const input = h => h.container.querySelector('input[aria-label="Revier suchen"]');
const names = h => [...h.container.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li strong')].map(node => node.textContent);
const row = (h, name) => [...h.container.querySelectorAll('ul[aria-label="Verfügbare Reviere"] li button')].find(node => node.getAttribute('aria-label') === `Revier ${name} öffnen`);
const filter = (h, value) => h.act(() => nativeProps(input(h)).onChange({ target: { value } }));
async function ready(t) {
  const h = await fixture(t, { territory: own({ country: 'DE', region: 'HE' }) });
  h.original = body(); await h.reply(h.requests.at(-1), h.original);
  assert.equal(names(h).length, 87, 'The complete validated original identity catalogue is present before filtering');
  return h;
}

test('Revier search finds the exact original mixed-case identifier and any letter case without altering its identity', async t => {
  const h = await ready(t), expected = identities[0], requests = h.requests.length;
  assert.equal(expected.id, 'KGG_KuB_JB_0001');
  for (const value of [expected.id, expected.id.toLowerCase(), expected.id.toUpperCase()]) {
    await filter(h, value); assert.deepEqual(names(h), [expected.name]);
  }
  await h.click(`Revier ${expected.name} öffnen`);
  assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, expected.id);
  assert.equal(h.chosen[0].entry.name, expected.name);
  assert.deepEqual(h.chosen[0].entry.boundarySource, h.original.entries[0].boundarySource);
  assert.deepEqual(h.chosen[0].entry.boundary, h.original.entries[0].boundary);
  assert.equal(h.requests.length, requests); assert.equal(h.created.length, 0);
});

test('Swiss ss and original sharp-s find the same published name while retaining its original spelling', async t => {
  const h = await ready(t), expected = 'Haßloch (69)', requests = h.requests.length;
  for (const value of ['Hassloch', 'Haßloch', 'HASSLOCH']) {
    await filter(h, value); assert.ok(names(h).includes(expected));
  }
  await h.click(`Revier ${expected} öffnen`);
  assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.name, expected);
  assert.equal(h.requests.length, requests); assert.equal(h.created.length, 0);
});

test('Accented and decomposed names remain searchable and an unmatched query exposes no row', async t => {
  const h = await ready(t), expected = 'Büttelborn I (33)', requests = h.requests.length;
  for (const value of ['BÜTTELBORN I', 'buttelborn i', 'bu\u0308ttelborn i']) {
    await filter(h, value); assert.ok(names(h).includes(expected));
  }
  await filter(h, 'No such original territory'); assert.deepEqual(names(h), []);
  assert.match(h.container.textContent, /Kein Revier mit diesem Namen gefunden/);
  assert.equal(h.requests.length, requests); assert.equal(h.chosen.length + h.created.length, 0);
});

test('A row captured before a query change cannot adopt an entry hidden by the new identifier query', async t => {
  const h = await ready(t), held = nativeProps(row(h, identities[0].name)).onClick;
  const next = identities[1], requests = h.requests.length, change = nativeProps(input(h)).onChange;
  await h.act(() => { change({ target: { value: next.id } }); held(); });
  assert.equal(h.chosen.length, 0); assert.deepEqual(names(h), [next.name]);
  await h.click(`Revier ${next.name} öffnen`);
  assert.equal(h.chosen.length, 1); assert.equal(h.chosen[0].entry.id, next.id);
  assert.equal(h.requests.length, requests); assert.equal(h.created.length, 0);
});

for (const transition of ['account', 'region', 'raw-url', 'unmount']) test(`A retained matching field and row are inert after ${transition}`, async t => {
  const h = await ready(t), change = nativeProps(input(h)).onChange, held = nativeProps(row(h, identities[0].name)).onClick;
  if (transition === 'account') await h.render({ accountKey: B });
  else if (transition === 'region') {
    const region = h.container.querySelector('select[aria-label="Region wählen"]');
    const source = loadData('lib/revier-boundary-sources.js').getRevierBoundarySource('CH', 'LU');
    await h.act(() => nativeProps(region).onChange({ target: { value: source.id } }));
  } else if (transition === 'raw-url') h.dom.window.history.replaceState({}, '', h.dom.window.location.pathname + h.dom.window.location.search + '#retired');
  else await h.unmount();
  const requests = h.requests.length; let reads = 0;
  await h.act(() => {
    change({ get target() { reads++; throw Error('A retired field must not read an event'); }, get currentTarget() { reads++; throw Error('A retired field must not read an event'); } });
    held();
  });
  assert.equal(reads, 0); assert.equal(h.chosen.length + h.created.length + h.cancelled.length, 0);
  assert.equal(h.requests.length, requests);
});

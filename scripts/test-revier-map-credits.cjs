// Pure local credits only: no source, account, map SDK or weather requests.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const load = createLoader(), sources = load('lib/revier-boundary-sources.js'), provenance = load('lib/revier-provenance.js');
const { getRevierMapRequiredCredits } = load('lib/revier-map-credits.js');
const LU = 'ch-lu-jagdrevx-20241003', TG = 'ch-tg-jagdreviere-20260106';
const DATE = new Date('2026-12-01T13:00:00.000Z');
const record = (id, featureId = '1', changed = false) => ({ sourceId: id, featureId, datasetDate: sources.getRevierBoundarySourceById(id).datasetDate, fetchedAt: '2026-12-01T13:00:00.000Z', changed });

test('Only a provenance array may produce an immutable visible-credit list', () => {
  for (const value of [undefined, null, false, '', {}, record(LU)]) { const result = getRevierMapRequiredCredits(value, DATE); assert.deepEqual(result, []); assert.ok(Object.isFrozen(result)); }
  assert.ok(Object.isFrozen(getRevierMapRequiredCredits([], DATE)));
});

test('LU retains the exact prescribed copyright and trusted public URLs', () => {
  const source = sources.getRevierBoundarySourceById(LU), original = record(LU), [credit] = getRevierMapRequiredCredits([original], DATE);
  assert.deepEqual(credit, { sourceId: LU, text: '© 2026, rawi Kanton Luzern', url: 'https://daten.geo.lu.ch/produkt/jagdrevx_col_v1', license: 'Open-By · Quellenangabe erforderlich', licenseUrl: 'https://daten.geo.lu.ch/download/jagdrevx_col_v1' });
  assert.equal(credit.text, provenance.getRevierBoundaryAttribution(original, DATE)); assert.equal(credit.url, source.url); assert.ok(Object.isFrozen(credit));
  assert.equal(getRevierMapRequiredCredits([original], new Date('2027-01-01T00:00:00.000Z'))[0].text, '© 2027, rawi Kanton Luzern');
});

test('TG has its visible short organisation and dataset credit plus canonical CC BY 4.0 link', () => {
  const [credit] = getRevierMapRequiredCredits([record(TG)], DATE);
  assert.deepEqual(credit, { sourceId: TG, text: 'Kanton Thurgau · Jagdreviere', url: 'https://data.tg.ch/explore/dataset/jagdreviere/', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' });
  assert.ok(Object.isFrozen(credit)); assert.deepEqual(Object.keys(credit).sort(), ['license', 'licenseUrl', 'sourceId', 'text', 'url']);
});

test('The four free-use or zero sources add no mandatory footer line and remain in the unchanged source registry', () => {
  const free = ['ch-zh-jagdreviere-20240909', 'de-nw-wesel-jagdbezirke-20261124', 'ch-sh-jagdreviere-20261125', 'ch-so-jagdreviere-20230301'];
  assert.deepEqual(getRevierMapRequiredCredits(free.map(id => record(id)), DATE), []);
  for (const id of free) { const notices = provenance.getRevierBoundaryNotices(record(id)); assert.ok(notices?.attribution); assert.ok(notices.url); assert.ok(notices.licenseUrl); assert.ok(notices.termsUrl); }
});

test('Required credits deduplicate by source identity across active, official and other-own boundary copies', () => {
  const input = [record(TG, '1'), record(LU, '1'), record(TG, '2', true), record(LU, '3', true), record(TG, '4')], before = structuredClone(input);
  const credits = getRevierMapRequiredCredits(input, DATE); assert.deepEqual(credits.map(item => item.sourceId), [TG, LU]); assert.deepEqual(input, before);
  assert.ok(Object.isFrozen(credits)); assert.ok(credits.every(Object.isFrozen));
});

test('Each required source also survives as the only active or other-own boundary when no official catalogue is supplied', () => {
  for (const id of [LU, TG]) for (const changed of [false, true]) { const credits = getRevierMapRequiredCredits([record(id, '17', changed)], DATE); assert.equal(credits.length, 1); assert.equal(credits[0].sourceId, id); }
});

test('Unknown, wrong-date, malformed, extra-field and incomplete provenance cannot supply visible text or URLs', () => {
  const base = record(TG), invalid = [null, [], {}, { ...base, sourceId: 'https://example.invalid/private' }, { ...base, datasetDate: '2026-12-01' }, { ...base, featureId: '../private' }, { ...base, changed: 'false' }, { ...base, fetchedAt: '2026-02-30T13:00:00.000Z' }, { ...base, fetchedAt: '2025-12-01T13:00:00.000Z' }, { ...base, url: 'https://example.invalid/private' }, { ...base, text: 'PRIVATE NAME' }, { sourceId: TG }];
  assert.deepEqual(getRevierMapRequiredCredits(invalid, DATE), []);
  const credits = getRevierMapRequiredCredits([...invalid, record(LU), record(TG)], DATE); assert.deepEqual(credits.map(item => item.sourceId), [LU, TG]); assert.doesNotMatch(JSON.stringify(credits), /example\.invalid|PRIVATE|featureId|fetchedAt/);
});

test('Accessors and hostile object traps do not run imported getters or prevent later valid credits', () => {
  let accessed = 0; const hostile = Object.defineProperty({}, 'sourceId', { enumerable: true, get() { accessed++; throw Error('Do not read imported accessor'); } });
  const proxy = new Proxy({}, { ownKeys() { throw Error('Invalid imported object'); } });
  assert.deepEqual(getRevierMapRequiredCredits([hostile, proxy, record(TG)], DATE).map(item => item.sourceId), [TG]); assert.equal(accessed, 0);
});

test('Private record identities and source-date values are never copied into the public credit fields', () => {
  const result = getRevierMapRequiredCredits([record(LU, '987654', true), record(TG, '654321', true)], DATE), serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /987654|654321|fetchedAt|datasetDate|changed|2026-12-01T13/);
  assert.equal(result[0].text, '© 2026, rawi Kanton Luzern'); assert.equal(result[1].licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
});

// Source-date roles and visible notices only. No provider, account or GPS call.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader, local } = require('./helpers/project-module.cjs');
const load = createLoader(), registry = load('lib/revier-boundary-sources.js'), provenance = load('lib/revier-provenance.js');
const React = local('react'), render = local('react-dom/server').renderToStaticMarkup;
const TG = 'ch-tg-jagdreviere-20260106';
const sourceRecord = (id, changed = false) => ({ sourceId: id, featureId: '1', datasetDate: registry.getRevierBoundarySourceById(id).datasetDate, fetchedAt: '2026-11-30T19:00:00.000Z', changed });

test('The registered TG date is a metadata date and never becomes a geometry review or retrieval date', () => {
  const source = registry.getRevierBoundarySourceById(TG);
  assert.ok(source); assert.equal(source.partial, true); assert.equal(source.datasetDate, '2026-01-06');
  assert.equal(provenance.getRevierBoundaryDateLabel(TG), 'Metadatenstand');
  assert.equal(provenance.getRevierBoundaryDateLabel(TG, 'Quellstand'), 'Metadatenstand');
  const notice = provenance.getRevierBoundaryNotices(sourceRecord(TG));
  assert.equal(notice.datasetDate, '2026-01-06'); assert.equal(notice.fetchedAt, '2026-11-30T19:00:00.000Z');
  assert.notEqual(notice.datasetDate, notice.fetchedAt.slice(0, 10));
  assert.match(provenance.getRevierBoundaryDateNotice(TG), /Katalogangaben/);
  assert.match(provenance.getRevierBoundaryDateNotice(TG), /Grenzlinien.*Pachtperiode.*nicht bestätigt/);
});

test('Existing source date roles and caller-specific labels remain exact', () => {
  for (const id of ['ch-zh-jagdreviere-20240909', 'ch-lu-jagdrevx-20241003', 'de-nw-wesel-jagdbezirke-20261124']) {
    for (const label of ['Datenstand', 'Quellstand', 'Stand', 'Angegebener Datenstand']) assert.equal(provenance.getRevierBoundaryDateLabel(id, label), label);
    assert.equal(provenance.getRevierBoundaryDateNotice(id), null);
  }
});

test('An imported label or unknown source cannot claim the registered metadata role', () => {
  const hostile = Object.defineProperty({}, 'sourceId', { get() { throw Error('Imported getters must not run'); } });
  for (const value of [null, undefined, [], {}, hostile, { sourceId: TG, dateLabel: 'Metadatenstand' }, 'unknown-source', 'https://example.invalid/source']) {
    assert.equal(provenance.getRevierBoundaryDateLabel(value), 'Datenstand');
    assert.equal(provenance.getRevierBoundaryDateNotice(value), null);
  }
});

test('TG metadata limits stay visible before closed sources for original and edited copies', () => {
  const Notice = load('components/RevierBoundaryNotice.js').default;
  for (const changed of [false, true]) {
    const html = render(React.createElement(Notice, { source: sourceRecord(TG, changed) }));
    assert.match(html, /Metadatenstand: 2026-01-06/); assert.doesNotMatch(html, /Datenstand: 2026-01-06/);
    assert.match(html, /Katalogangaben/); assert.match(html, /Grenzlinien.*Pachtperiode.*nicht bestätigt/);
    assert.ok(html.indexOf('Katalogangaben') < html.indexOf('<details>'));
    assert.doesNotMatch(html, /<details[^>]+open/);
    assert.match(html, /creativecommons.org\/licenses\/by\/4.0/);
    if (changed) assert.match(html, /Nach Übernahme bearbeitet/);
    else assert.match(html, /heute geltende Grenze separat prüfen/);
  }
});

test('Legacy notices retain their data label and reject an unknown provenance source', () => {
  const Notice = load('components/RevierBoundaryNotice.js').default;
  for (const id of ['ch-zh-jagdreviere-20240909', 'ch-lu-jagdrevx-20241003', 'de-nw-wesel-jagdbezirke-20261124']) {
    const html = render(React.createElement(Notice, { source: sourceRecord(id) }));
    assert.match(html, /Datenstand: /); assert.doesNotMatch(html, /Metadatenstand|Katalogangaben/);
  }
  assert.equal(render(React.createElement(Notice, { source: { ...sourceRecord(TG), sourceId: 'unknown' } })), '');
});

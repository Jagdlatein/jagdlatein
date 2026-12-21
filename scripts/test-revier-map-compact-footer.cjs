// Static React markup with a synthetic territory. No account, GPS, SDK or tile requests.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createLoader, local, root } = require('./helpers/project-module.cjs');
const { JSDOM } = require(process.env.JAGDLATEIN_TEST_DOM || path.join(process.env.TEMP || '', 'jagdlatein-page-menu-dom/node_modules/jsdom'));
const load = createLoader(), Canvas = load('components/RevierMapCanvas.js').default;
const { getRevierBoundarySource } = load('lib/revier-boundary-sources.js');
const css = fs.readFileSync(path.join(root, 'styles/RevierMapCanvas.module.css'), 'utf8');

function renderFooter(t, country, region, featureId) {
  const source = getRevierBoundarySource(country, region);
  const territory = {
    id: 'synthetic', name: 'Synthetic', country, region, facilities: [], observations: [],
    boundary: { type: 'Polygon', coordinates: [[[8,47],[8.01,47],[8.01,47.01],[8,47.01],[8,47]]] },
    boundarySource: { sourceId: source.id, featureId, datasetDate: source.datasetDate, fetchedAt: '2026-12-12T08:00:00.000Z', changed: false },
  };
  const markup = local('react-dom/server').renderToStaticMarkup(local('react').createElement(Canvas, {
    territory, accountKey: '11111111-1111-4111-8111-111111111111',
  }));
  const { window } = new JSDOM(`<style>${css}</style>${markup}`);
  t.after(() => window.close());
  const footer = window.document.querySelector('footer');
  assert.equal(footer.querySelectorAll('details').length, 1);
  assert.equal(footer.querySelector('details').open, false);
  return { source, footer, style: selector => window.getComputedStyle(footer.querySelector(selector)) };
}

for (const [region, id] of [['HE', 'KGG_KuB_JB_0001'], ['SN', '1']]) {
  test(`${region} shows the exact credit once with separate source and licence links`, t => {
    const { source, footer } = renderFooter(t, 'DE', region, id);
    const credits = footer.querySelector('.mapCredits');
    assert.equal(credits.closest('details'), null);
    assert.equal(credits.querySelector('.boundaryCredits').textContent.trim(), source.attribution);
    assert.deepEqual([...credits.querySelectorAll('a')].map(a => a.href), [source.url, source.licenseUrl]);
    assert.equal(credits.querySelector('a + a').textContent, 'dl-de/by-2-0');
  });
}

test('Credits and archive warning can share a line without clipping or shrinking the Info target', t => {
  const { footer, style } = renderFooter(t, 'CH', 'SG', '1');
  const credits = footer.querySelector('.mapCredits');
  assert.match(credits.textContent, /CC BY 4\.0\s+SG · Archiv 2024-08-19 · heute nicht bestätigt\.\s+Ohne Rechtswirkung/);
  assert.doesNotMatch(credits.textContent, /Produktprofil/);
  assert.match(footer.querySelector('details').textContent, /Produktprofil 2016–2024/);
  for (const selector of ['.boundaryCredits', '.compactCoverage']) {
    assert.equal(credits.querySelector(selector).tagName, 'SPAN');
    assert.doesNotMatch(style(selector).display, /block|flex|grid|none/);
  }
  assert.equal(style('.mapCredits').overflowWrap, 'anywhere');
  assert.doesNotMatch(style('.mapCredits').overflow, /hidden|clip/);
  assert.equal(style('.creditLine').minHeight, '44px');
  assert.ok(!style('.creditLine').paddingBlock || style('.creditLine').paddingBlock === '0px');
  assert.equal(style('summary').height, '44px');
  assert.equal(style('summary').width, '44px');
});

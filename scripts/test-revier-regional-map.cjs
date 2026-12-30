const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader();
const { REGIONAL_MAP_SOURCES, regionalIndex, BURGENLAND, ZUG, FREIBURG, HERNE, MUENSTER, MOENCHENGLADBACH_ARCHIVE } = load('lib/revier-regional-sources.js');
const { createRevierGoogleFeatures } = load('lib/revier-google-maps.js');
const { getRevierMapRequiredCredits } = load('lib/revier-map-credits.js');
const { normalizeRevierSettings, exportRevierKml, importRevierKml } = load('lib/revier-core.js');
const { mergeRevierBoundary } = load('lib/revier-import.js');

for (const source of REGIONAL_MAP_SOURCES) {
  const index = regionalIndex(source.id);
  const rows = index.pages.flatMap((_, page) => JSON.parse(fs.readFileSync(
    path.join(root, 'data/geodata/regional-v1', source.id, page + '.json'), 'utf8')));
  const provenance = entry => ({ sourceId: source.id, featureId: entry.id, datasetDate: source.datasetDate,
    fetchedAt: index.fetchedAt, changed: false });
  const territory = entry => ({ id: 'area-1', country: source.country, region: source.region,
    name: entry.name, boundary: entry.geometry, boundarySource: provenance(entry) });
  const settings = item => ({ version: 1, territories: [item], activeId: item.id, channels: { email: false, push: false } });
  test(source.area + ' · full Google map and source links keep separate roles', () => {
    const ready = rows.filter(e => e.geometry);
    const features = ready.map(entry => ({ key: 'official:' + source.id + ':' + entry.id, geometry: entry.geometry,
      role: entry.kind === 'reference-area' ? 'reference' : entry.kind === 'special-area' ? 'protected' : 'official' }));
    const result = createRevierGoogleFeatures(features);
    assert.equal(result.geojson.features.length, ready.length);
    for (const [i, feature] of result.geojson.features.entries()) {
      assert.deepEqual(feature.properties, { role: features[i].role });
      assert.equal(result.lookup.get(feature.id).key, features[i].key);
    }
    const credits = getRevierMapRequiredCredits(ready.map(provenance));
    assert.deepEqual(credits.map(c => [c.sourceId, c.text, c.url, c.licenseUrl]),
      [[source.id, source.attribution, source.url, source.licenseUrl]]);
    if (source.id === BURGENLAND || source.id === MOENCHENGLADBACH_ARCHIVE || source.id === MUENSTER || source.id === HERNE) {
      const reference = features.find(f => f.role === 'reference');
      assert.throws(() => createRevierGoogleFeatures([{ ...reference, role: 'official' }]));
    }
  });
  test(source.area + ' · save every available territory individually, reject other roles and preserve origin via KML', () => {
    const sample = rows.find(entry => entry.geometry && entry.kind === 'territory');
    const reference = new Map([
      [ZUG, ['CH', 'ZG', 6, 6]], [FREIBURG, ['CH', 'FR', 103, 100]],
      [MOENCHENGLADBACH_ARCHIVE, ['DE', 'NW', 30, 30]],
      [MUENSTER, ['DE', 'NW', 86, 86]],
      [HERNE, ['DE', 'NW', 24, 24]],
    ]).get(source.id);
    if (reference) {
      assert.equal(sample, undefined);
      assert.equal(source.referenceOnly, true);
      assert.deepEqual([source.country, source.region, rows.length,
        rows.filter(entry => entry.geometry).length], reference);
      const own = { id: 'own-area', country: source.country, region: source.region, name: 'Eigene Fläche', boundary: null };
      assert.ok(normalizeRevierSettings(settings(own)));
      const validOutline = rows.find(entry => entry.geometry).geometry;
      for (const entry of rows) {
        assert.equal(entry.kind, 'reference-area');
        const item = territory(entry);
        assert.equal(normalizeRevierSettings(settings(item)), null);
        assert.throws(() => exportRevierKml(item));
        if (entry.geometry) {
          assert.throws(() => mergeRevierBoundary(own, item));
        } else {
          // An import without an outline must leave the existing boundary alone.
          assert.equal(source.id, FREIBURG);
          assert.deepEqual(mergeRevierBoundary(own, item), { boundary: null });
          assert.deepEqual(mergeRevierBoundary({ ...own, boundary: validOutline }, item), { boundary: validOutline });
          const forged = { ...item, boundary: validOutline };
          assert.equal(normalizeRevierSettings(settings(forged)), null);
          assert.throws(() => mergeRevierBoundary(own, forged));
          assert.throws(() => exportRevierKml(forged));
        }
      }
      return;
    }
    for (const entry of rows) {
      const item = territory(entry);
      if (entry.geometry && entry.kind === 'territory') {
        const saved = normalizeRevierSettings(settings(item));
        assert.ok(saved, entry.id + ' ' + entry.name);
        assert.deepEqual(saved.territories[0].boundarySource, provenance(entry));
      } else {
        item.boundary = sample.geometry;
        assert.equal(normalizeRevierSettings(settings(item)), null);
        assert.throws(() => mergeRevierBoundary(territory(sample), item));
      }
    }
    const restored = importRevierKml(exportRevierKml(territory(sample)));
    assert.equal(restored.boundarySource.sourceId, source.id);
    assert.equal(restored.boundarySource.featureId, sample.id);
    const forged = territory(sample);
    forged.boundarySource.fetchedAt = '2027-02-02T00:00:00.000Z';
    assert.equal(normalizeRevierSettings(settings(forged)), null);
  });
}

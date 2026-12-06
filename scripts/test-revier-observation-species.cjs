const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { createLoader, root } = require('./helpers/project-module.cjs');
const load = createLoader(), core = load('lib/revier-observation-species.js');
const catalog = load('lib/european-wildlife.js').europeanWildlife;
const lightweight = load('lib/european-wildlife-discovery.js').europeanWildlife;
const projected = core.projectRevierObservationSpecies(catalog);
const match = core.createRevierObservationSpeciesMatcher(projected);

test('Projection contains exactly existing public names, aliases and route slugs, without source facts or account data', () => {
  const expected = catalog.map(({ slug, name, aliases }) => ({ slug, name, aliases }));
  assert.deepEqual(projected, expected);
  assert.deepEqual(projected, core.projectRevierObservationSpecies(lightweight));
  assert.equal(Object.isFrozen(projected), true);
  for (let index = 0; index < projected.length; index++) {
    const record = projected[index];
    assert.deepEqual(Object.keys(record), ['slug', 'name', 'aliases']);
    assert.equal(Object.isFrozen(record), true); assert.equal(Object.isFrozen(record.aliases), true);
    assert.notEqual(record, catalog[index]); assert.notEqual(record.aliases, catalog[index].aliases);
  }
  assert.doesNotMatch(JSON.stringify(projected), /accountKey|scientificName|identification|biologySources|observedAt|position|legal|https:\/\//);
});

test('Every existing canonical name and explicit alias links to its own unchanged portrait route', () => {
  for (const record of projected) {
    const expected = { slug: record.slug, name: record.name, href: `/wildkunde/${record.slug}` };
    for (const label of [record.name, ...record.aliases]) {
      assert.deepEqual(match(label), expected, label);
      assert.deepEqual(match('  ' + label.normalize('NFD').toLocaleLowerCase('de-CH') + '  '), expected, label);
      assert.equal(Object.isFrozen(match(label)), true);
    }
  }
});

test('Matching permits NFC composition, outer trim and German/Swiss case without expanding spelling or meaning', () => {
  for (const label of ['Reh', ' REH ', 'reh', 'Rehwild', 'rehwild']) assert.equal(match(label)?.slug, 'rehwild', label);
  for (const label of ['Gämse', 'GÄMSE', 'Ga\u0308mse', 'Gemse', 'gemse']) assert.equal(match(label)?.slug, 'gamswild', label);
  assert.equal(match('WILDSCHWEIN')?.slug, 'schwarzwild');
  assert.equal(match('WEIẞWANGENGANS')?.slug, 'weisswangengans');
  assert.equal(match('Blaessgans')?.slug, 'blessgans', 'Only the already catalogued transliteration is allowed');
  for (const label of ['Rehe', 'Reh?', 'Reh!', 'Reh.', 'Reh / Fuchs', 'Reh\nFuchs', 'Reh Bock', 'Bock', 'Ricke', 'Marder', 'Rotfuchs', 'Gamse', 'Gaemse', 'Weisswangengans', 'Schneehuhn', 'Mink', 'art-unbekannt']) assert.equal(match(label), null, label);
  assert.equal(match('Waldsaatgans')?.name, 'Saatgänse – Wald- und Tundrasaatgans', 'An existing grouped portrait keeps its exact canonical title');
  assert.equal(match('Tundrasaatgans')?.href, '/wildkunde/saatgans');
});

test('Normalized collisions fail closed permanently while unique keys and repeated same-record aliases remain usable', () => {
  const find = core.createRevierObservationSpeciesMatcher([
    { slug: 'eins', name: 'Art Eins', aliases: ['Gemeinsam', 'Gämse', 'Einmal', 'Einmal'] },
    { slug: 'zwei', name: 'Art Zwei', aliases: [' gemeinsam ', 'Ga\u0308mse'] },
    { slug: 'drei', name: 'Art Drei', aliases: ['GEMEINSAM'] },
  ]);
  assert.equal(find('Gemeinsam'), null); assert.equal(find('gämse'), null);
  assert.equal(find('Einmal')?.slug, 'eins');
  assert.equal(find('ART EINS')?.slug, 'eins'); assert.equal(find('Art Zwei')?.slug, 'zwei'); assert.equal(find('Art Drei')?.slug, 'drei');
  const canonicalCollision = core.createRevierObservationSpeciesMatcher([{ slug: 'eins', name: 'Name', aliases: [] }, { slug: 'zwei', name: 'NAME', aliases: [] }]);
  assert.equal(canonicalCollision('Name'), null);
});

test('Malformed catalogs and unsafe routes produce no links; arbitrary labels are never coerced', () => {
  const valid = { slug: 'eins', name: 'Art Eins', aliases: [] };
  for (const records of [null, {}, 'eins', [null], new Array(1), [{ ...valid, name: '' }], [{ ...valid, aliases: null }], [{ ...valid, aliases: [null] }], [{ ...valid, aliases: new Array(1) }], [{ ...valid, aliases: [' '] }], [valid, valid],
    ...['https://example.invalid', '//example.invalid', '../eins', 'eins?x', 'eins#x', 'eins%2fanderes', 'EINS', 'eins/anderes'].map(slug => [{ ...valid, slug }])]) {
    assert.deepEqual(core.projectRevierObservationSpecies(records), []);
    assert.equal(core.createRevierObservationSpeciesMatcher(records)('Art Eins'), null);
  }
  for (const label of [null, undefined, 1, [], {}, { toString() { throw Error('No coercion'); } }]) assert.equal(match(label), null);
  const evil = { get slug() { throw Error('Malformed metadata'); } };
  assert.deepEqual(core.projectRevierObservationSpecies([evil]), []);
  assert.equal(core.createRevierObservationSpeciesMatcher([evil])('Reh'), null);
});

test('Every generated link resolves to an existing static or dynamic portrait without adding routes or aliases', () => {
  const legacy = new Set(load('lib/dach-wildlife.js').legacyWildlifeSlugs);
  const { paths, fallback } = load('pages/wildkunde/[art].js').getStaticPaths();
  const dynamic = new Set(paths.map(item => item.params.art));
  assert.equal(fallback, false);
  for (const record of projected) {
    assert.equal(match(record.name)?.href, `/wildkunde/${record.slug}`);
    assert.equal(legacy.has(record.slug) ? fs.existsSync(path.join(root, 'pages/wildkunde', record.slug + '.js')) : dynamic.has(record.slug), true, record.slug);
  }
  assert.equal(legacy.size + dynamic.size, projected.length);
});

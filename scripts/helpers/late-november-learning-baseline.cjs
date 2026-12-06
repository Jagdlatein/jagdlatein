// Explicit historical views for the two early-November positive suites only.
// The current/live loader and its full 4f5f620 baseline never use this helper.
const fs = require('node:fs'), path = require('node:path');
const { root, local } = require('./project-module.cjs');
const { medullaBaselineFixture } = require('./medullary-bone-addition-dec06.cjs');
const { woodpeckerFootBaselineFixture } = require('./woodpecker-foot-addition-nov25.cjs');
const { insectRespirationBaselineFixture } = require('./insect-respiration-addition-nov25.cjs');
const { forestExamBaselineFixture } = require('./forest-exam-additions-nov17.cjs');
const { guttationBaselineFixture } = require('./guttation-addition-nov25.cjs');
const { fishGillBaselineFixture } = require('./fish-gill-addition-nov25.cjs');
const { redDeerFlehmenBaselineFixture } = require('./red-deer-flehmen-addition-nov25.cjs');
const { dogExtinctionBaselineFixture } = require('./dog-extinction-addition-nov17.cjs');
const { capercaillieToeBaselineFixture } = require('./capercaillie-toe-addition-nov17.cjs');
const { practiceMeasurementBaselineFixture } = require('./practice-measurement-additions-nov17.cjs');
const { alulaBaselineFixture } = require('./alula-addition-nov15.cjs');
const { trackPostureBaselineFixture } = require('./track-posture-addition-nov15.cjs');
const { restoreTransferSearchSource } = require('./category-transfer-contract-nov17.cjs');
const biologyKey = '../data/learning-expansion-biology-2026-10-16.json';

function lateNovemberBaselineFixture(overrides = {}) {
  // Newest same-dataset tails leave first. Every existing named helper checks
  // its own dates/IDs/sources before projection; no cutoff or unknown-ID filter.
  return [woodpeckerFootBaselineFixture, insectRespirationBaselineFixture,
    forestExamBaselineFixture, guttationBaselineFixture, fishGillBaselineFixture,
    redDeerFlehmenBaselineFixture, dogExtinctionBaselineFixture,
    capercaillieToeBaselineFixture, practiceMeasurementBaselineFixture]
    .reduce((value, project) => project(value), medullaBaselineFixture(overrides));
}

function historicalLoader(buildLoader, fixtures, projectTransferSearch) {
  const read = buildLoader(fixtures);
  let search;
  return relative => {
    const filename = path.resolve(root, relative);
    if (filename === path.join(root, 'data/learning-expansion-biology-2026-10-16.json')) return fixtures[biologyKey];
    if (!projectTransferSearch || filename !== path.join(root, 'lib/learning-search.js')) return read(relative);
    if (!search) {
      // The pre-transfer search must not resolve Nov17 cases against lessons
      // correctly absent in this older corpus. Existing guard validates exactly
      // the three authored import/entry blocks, each occurring once.
      const source = restoreTransferSearchSource(fs.readFileSync(filename, 'utf8'));
      const { code } = local('next/dist/build/swc').transformSync(source, { filename,
        jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' }, module: { type: 'commonjs' } });
      const module = { exports: {} };
      new Function('require', 'module', 'exports', code)(id => id.startsWith('.')
        ? read(path.resolve(path.dirname(filename), path.extname(id) ? id : `${id}.js`)) : local(id), module, module.exports);
      search = module.exports;
    }
    return search;
  };
}
function createBroodPatchHistoricalLoader(buildLoader, overrides = {}) {
  return historicalLoader(buildLoader, lateNovemberBaselineFixture(overrides), true);
}
function createDigestionHistoricalLoader(buildLoader, overrides = {}) {
  const fixtures = trackPostureBaselineFixture(alulaBaselineFixture(lateNovemberBaselineFixture(overrides)));
  return historicalLoader(buildLoader, fixtures, false);
}
module.exports = { lateNovemberBaselineFixture, createBroodPatchHistoricalLoader, createDigestionHistoricalLoader };

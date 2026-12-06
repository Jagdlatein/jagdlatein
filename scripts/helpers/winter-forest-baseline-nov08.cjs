// Historical assertions keep their original full-object baselines. The two
// independent narrow helpers validate and remove only the later appendices.
const { marmotHibernationBaselineFixture } = require('./marmot-hibernation-addition-nov08.cjs');
const { forestRegenerationBaselineFixture } = require('./forest-regeneration-additions-nov08.cjs');
const { stripForestExamCourse } = require('./forest-exam-additions-nov17.cjs');
function winterForestBaselineFixture(overrides = {}) {
  // Only the named later Haehersaat appendix in this nature view must precede
  // the earlier Forest tail check. Do not project unrelated habitat datasets.
  const key = './learning-expansion-nature';
  const nature = Object.hasOwn(overrides, key) ? overrides[key] : require('./project-module.cjs').createLoader(overrides)('lib/learning-expansion-nature.js');
  const forest = { ...overrides, [key]: { ...nature, natureExpansionModules: nature.natureExpansionModules.map(stripForestExamCourse) } };
  return forestRegenerationBaselineFixture(marmotHibernationBaselineFixture(forest));
}
module.exports = { winterForestBaselineFixture };

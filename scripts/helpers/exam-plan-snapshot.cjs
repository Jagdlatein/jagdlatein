// Integration fixture only. Rebuild the former all-region view from the
// actual split responses so historical full-object and SSR checks still run.
const assert = require('node:assert/strict');
function examPlanSnapshot(load) {
  const { data, goalIndex, examBlueprint, reviewSize } = load('pages/lernen/pruefungsplan.js').getStaticProps().props;
  const { getExamPlanDetails } = load('lib/exam-plan-transport-server.js');
  const { readExamPlanDetails } = load('lib/use-exam-plan-details.js');
  const countries = [], regions = [], learningCatalog = {};
  const { reviewCatalog } = readExamPlanDetails(getExamPlanDetails(null), null, goalIndex, reviewSize);
  for (const entry of load('lib/exam-profile.js').examCountries) {
    const rows = [];
    let federal = null;
    for (const region of entry.regions) {
      const profile = { country: entry.code, region: region.code };
      const loaded = readExamPlanDetails(getExamPlanDetails(profile), profile, goalIndex, reviewSize);
      const country = loaded.countries[0];
      if (federal) assert.deepEqual(country.federal, federal);
      federal = country.federal;
      rows.push(...country.regions);
      regions.push(...loaded.examAlignment.regions);
      Object.assign(learningCatalog, loaded.examAlignment.learningCatalog);
    }
    countries.push({ code: entry.code, federal, regions: rows });
  }
  return { data: { ...data, countries }, reviewCatalog, examAlignment: { regions, learningCatalog }, examBlueprint };
}
module.exports = { examPlanSnapshot };

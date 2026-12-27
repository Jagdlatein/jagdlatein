import { getExamAlignmentData } from "./exam-alignment-server";
import { getExamStudyPlanData } from "./exam-study-plan-server";
import { projectExamStudyPlanPageProps } from "./exam-study-plan-page-props";
import { getPackedDailyReviewCatalog } from "./daily-review-pool";

// The page needs every *ID* to keep marks for other profiles when saving.
// It does not need the legal and examination material of 50 other regions.
export function getExamPlanIndex() {
  const { regions } = getExamAlignmentData();
  return Object.fromEntries(regions.map(item => [
    `${item.country}:${item.region}`,
    (item.subjectAreas || []).flatMap(area => area.goals.map(goal => goal.id)),
  ]));
}

export function getExamPlanDetails(profile) {
  const base = { version: 1, release: process.env.NEXT_PUBLIC_JL_RELEASE_ID || "", reviewCatalog: getPackedDailyReviewCatalog() };
  if (!profile) return { ...base, country: null, alignment: null, learningCatalog: {} };
  const { data, examAlignment } = projectExamStudyPlanPageProps({
    data: getExamStudyPlanData(), examAlignment: getExamAlignmentData(),
  });
  const country = data.countries.find(item => item.code === profile.country);
  const region = country?.regions.find(item => item.code === profile.region);
  const alignment = examAlignment.regions.find(item => item.country === profile.country && item.region === profile.region);
  if (!region || !alignment) throw new Error("Prüfungsregion fehlt");
  const ids = new Set([...(alignment.moduleIds || []), ...(alignment.focus || []).flatMap(item => item.moduleIds)]);
  return {
    ...base,
    country: { code: country.code, federal: region.includesFederal ? country.federal : null, regions: [region] },
    alignment,
    learningCatalog: Object.fromEntries(Object.entries(examAlignment.learningCatalog).filter(([id]) => ids.has(id))),
  };
}

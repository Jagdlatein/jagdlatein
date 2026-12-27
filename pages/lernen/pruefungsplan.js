import ExamStudyPlan from "../../components/ExamStudyPlan";
import { getExamPlanIndex } from "../../lib/exam-plan-transport-server";
import { learningCategoryDetails } from "../../lib/learning-categories";
import { getExamBlueprintData } from "../../lib/exam-blueprint-server";
import { getDailyReviewCatalog } from "../../lib/daily-review-pool";

export default ExamStudyPlan;
export function getStaticProps() {
  const categories = learningCategoryDetails.map(({ slug, title, focus }) => ({ slug, title, focus: [...focus] }));
  return { props: { data: { categories, countries: [] }, examBlueprint: getExamBlueprintData(),
    goalIndex: getExamPlanIndex(), reviewSize: getDailyReviewCatalog().length } };
}

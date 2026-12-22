import { coursePrompts } from "../../lib/quiz-wording-server";
import LearningCourse from "../../components/LearningCourse";
import { getLearningModule, learningModules } from "../../lib/learning-curriculum";
import { getFlashcardLessonSummary } from "../../lib/learning-flashcards";
import { getCourseWildlifeLinks } from "../../lib/course-wildlife-links-server";
import { getCourseMiniLinks } from "../../lib/course-mini-links-server";
import { getCourseGlossaryLinks } from "../../lib/glossary-course-links-server";
import { getCourseOralExamLinks } from "../../lib/course-oral-exam-links-server";
import { getCoursePracticeLinks } from "../../lib/course-practice-links-server";
import { getCourseLessonPhotos } from "../../lib/lesson-photos-server";

export function getStaticPaths() {
  return { paths: learningModules.map(module => ({ params: { slug: module.id } })), fallback: false };
}

export function getStaticProps({ params }) {
  const module = getLearningModule(params.slug);
  return module ? { props: { module, questionTitles: coursePrompts(module.questions), flashcards: getFlashcardLessonSummary(module.id), wildlifeLinks: getCourseWildlifeLinks(module), miniCourseLinks: getCourseMiniLinks(module), glossaryLinks: getCourseGlossaryLinks(module), oralExamLinks: getCourseOralExamLinks(module), practiceLinks: getCoursePracticeLinks(module), lessonPhotos: getCourseLessonPhotos(module) } } : { notFound: true };
}

export default function LearningCoursePage({ module, questionTitles, flashcards, wildlifeLinks = [], miniCourseLinks = [], glossaryLinks = [], oralExamLinks = [], practiceLinks = [], lessonPhotos = {} }) {
  return <LearningCourse module={module} questionTitles={questionTitles} flashcards={flashcards} wildlifeLinks={wildlifeLinks} miniCourseLinks={miniCourseLinks} glossaryLinks={glossaryLinks} oralExamLinks={oralExamLinks} practiceLinks={practiceLinks} lessonPhotos={lessonPhotos} />;
}

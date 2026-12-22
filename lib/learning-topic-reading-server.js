import { getLearningModule, learningModules } from "./learning-curriculum";
import { getLearningTopicGroups } from "./learning-topic-tree";
import { getLearningMedia } from "./learning-media";
import { getCourseLessonPhotos } from "./lesson-photos-server";
import { isLearningReviewDate } from "./learning-review-date";

// Keep the same image placement as LearningCourse. A generic category image or
// a gallery is not a teaching photo for an individual lesson.
const coverFields = [
  "src", "width", "height", "fit", "objectPosition", "caption", "coursePhotoUse",
  "file", "name", "credit", "author", "license", "creditUrl", "licenseUrl", "sourceUrl",
  "originalUrl", "url", "modifications",
];

function readingModule(course) {
  const { id, title, countries, countryNotes, reviewedOn, sources, lessons } = course;
  const lessonPhotos = getCourseLessonPhotos(course);
  const media = getLearningMedia(course);
  const target = media?.coursePhotoUse?.lessonId;
  const showCover = target && !lessonPhotos[target]?.length && !(media.pictures?.length > 1) &&
    lessons.some(lesson => lesson.id === target);
  return {
    id, title, countries, countryNotes, reviewedOn, sources, lessonPhotos,
    ...(showCover ? { cover: {
      ...Object.fromEntries(coverFields.filter(key => media[key] !== undefined).map(key => [key, media[key]])),
      alt: media.alt || media.name || media.caption,
    } } : {}),
    // Lessons may also contain flashcard expansion data. Never project a whole course or lesson.
    lessons: lessons.map(({ id, title, paragraphs, takeaway, exercise, evidence, reviewedOn, diagram }) => ({
      id, title, paragraphs, takeaway, exercise,
      ...(evidence ? { evidence } : {}),
      ...(isLearningReviewDate(reviewedOn) ? { reviewedOn } : {}),
      ...(diagram ? { diagram } : {}),
    })),
  };
}

export function getLearningTopicReading(categorySlug, groupId) {
  if (typeof categorySlug !== "string" || typeof groupId !== "string") return null;
  const group = getLearningTopicGroups(categorySlug, learningModules).find(item => item.id === groupId);
  if (!group) return null;
  return { category: categorySlug, group: group.id, modules: group.moduleIds.map(id => readingModule(getLearningModule(id))) };
}

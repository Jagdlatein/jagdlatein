import { learningModules, learningPaths } from "./learning-curriculum";
import { getLearningCategory, learningCategoryDetails } from "./learning-categories";
import { learningExperiences } from "./learning-experiences";
import { learningFeaturedMedia } from "./learning-featured-media";
import { learningTools, legalLearningHubs } from "./learning-tool-catalog";
import { getLearningMedia } from "./learning-media";
import { practiceHighlights } from "./practice-catalog";
import { lessonHash } from "./learning-lesson-navigation";
import { getLearningTopicGroups } from "./learning-topic-tree";
import { categoryPracticeLinks, projectCategoryCoursePractice } from "./learning-category-practice-server";
import { getCategoryExamTransfer } from "./exam-transfer-goals-server";
import { getPracticeTopics } from "./practice-topics-server";

const coverFields = ["src", "width", "height", "fit", "objectPosition", "credit", "creditUrl", "licenseUrl", "categoryCover", "coursePhotoUse"];

// The full directory may use an assigned teaching motif; category reading lists
// need text and lesson links only. Galleries and diagrams stay in the courses.
function coverSummary(media) {
  return media ? { ...Object.fromEntries(coverFields.filter(field => media[field] !== undefined).map(field => [field, media[field]])), ...(media.modifications ? { modifications: true } : {}) } : null;
}

function subcategoryEntries(slug) {
  return learningExperiences.filter(tool => tool.subcategoryOf === slug)
    .map(({ href, title }) => ({ href, title }));
}

// Keep the directory on /lernen as small as possible. Reuse the subject order
// and only include branches that have available lessons.
function categoryDirectory(modules) {
  return Object.fromEntries(learningCategoryDetails.map(({ slug, title }) => {
    const courses = modules.filter(module => module.category === title);
    const groups = getLearningTopicGroups(slug, courses).map(({ id, title }) => ({ id, title }));
    return [slug, { groups, entries: subcategoryEntries(slug) }];
  }));
}

// Overview pages need summaries; lesson text and answer keys stay in the course pages.
export function getLearningOverviewData(categorySlug) {
  const categoryInfo = categorySlug ? getLearningCategory(categorySlug) : null;
  if (categorySlug && !categoryInfo) return null;
  const selected = (categoryInfo ? learningModules.filter(module => module.category === categoryInfo.title) : [...learningModules])
    .sort((left, right) => (right.contentAddedOn || "").localeCompare(left.contentAddedOn || ""));
  const covers = [], coverIndexes = new Map();
  const addCover = (module, courseOnly = false) => {
    const media = getLearningMedia(module);
    if (courseOnly && !media?.coursePhotoUse) return null;
    const cover = coverSummary(media);
    if (!cover) return null;
    const key = JSON.stringify(cover);
    if (!coverIndexes.has(key)) { coverIndexes.set(key, covers.length); covers.push(cover); }
    return coverIndexes.get(key);
  };
  const modules = selected.map(module => ({
    id: module.id, title: module.title, description: module.description,
    category: module.category, countries: module.countries, minutes: module.minutes, level: module.level,
    ...(module.contentAddedOn ? { contentAddedOn: module.contentAddedOn } : {}),
    lessonCount: module.lessons.length, questionCount: module.questions.length,
    ...(categoryInfo ? { topics: module.lessons.map(lesson => ({ title: lesson.title, href: `/kurse/${module.id}${lessonHash(lesson.id)}` })) } : {}),
    ...(categoryInfo ? { practice: projectCategoryCoursePractice(module) } : {}),
    coverIndex: categoryInfo ? null : addCover({ id: module.id, category: module.category }, true),
  }));
  const categoryCovers = {};
  const moduleIds = new Set(modules.map(module => module.id));
  const paths = learningPaths.filter(path => !categoryInfo || path.advanced)
    .map(path => ({ ...path, moduleIds: path.moduleIds.filter(id => moduleIds.has(id)) }))
    .filter(path => path.moduleIds.length);
  const practiceLinks = categoryInfo ? categoryPracticeLinks(categoryInfo) : {};
  const contextualResources = { "/kurse": categoryInfo ? `/kurse?kategorie=${encodeURIComponent(categoryInfo.slug)}` : undefined, "/lernen/lernkarten": practiceLinks.cardHref, "/lernen/fuenf-minuten": practiceLinks.reviewHref, "/quiz-app": practiceLinks.quizHref };
  const resources = categoryInfo ? [...practiceHighlights, ...learningExperiences, ...learningTools, ...(categoryInfo.slug === "jagdrecht" ? legalLearningHubs : [])]
    .filter(tool => tool.categories.includes(categoryInfo.slug))
    .filter(tool => tool.subcategoryOf !== categoryInfo.slug)
    .filter((tool, index, all) => all.findIndex(item => item.href === tool.href) === index)
    .map(({ href, icon, title, description, featured }) => ({ href: Object.hasOwn(contextualResources, href) ? contextualResources[href] : href, icon, title, description, ...(featured ? { featured: true } : {}) }))
    .filter(tool => typeof tool.href === "string") : [];
  const subcategoryTools = categoryInfo ? subcategoryEntries(categoryInfo.slug) : [];
  const categoryCounts = Object.fromEntries(learningModules.map(module => [module.category, 0]));
  for (const module of learningModules) categoryCounts[module.category] += 1;
  return {
    categoryInfo, modules, paths, categoryCounts, covers, categoryCovers, resources,
    ...(categoryInfo ? {
      examTransfer: getCategoryExamTransfer(categoryInfo.slug),
      practiceTopics: getPracticeTopics().filter(item => item.key.startsWith(`${categoryInfo.slug}/`)),
    } : { directory: categoryDirectory(modules) }),
    topicGroups: categoryInfo ? getLearningTopicGroups(categoryInfo.slug, modules) : [], subcategoryTools,
    featuredMedia: categoryInfo ? Object.fromEntries(learningExperiences
      .filter(tool => tool.featured && tool.categories.includes(categoryInfo.slug) && tool.subcategoryOf !== categoryInfo.slug && learningFeaturedMedia[tool.href]?.purpose)
      .map(tool => [tool.href, learningFeaturedMedia[tool.href]])) : {},
    counts: { modules: modules.length, lessons: selected.reduce((sum, module) => sum + module.lessons.length, 0), questions: selected.reduce((sum, module) => sum + module.questions.length, 0) },
  };
}

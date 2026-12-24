import { variedQuizPool } from "./quiz-question-variety";
import { getLearningCategory, learningCategories } from "./learning-categories";
import { learningTopicTree } from "./learning-topic-tree";

// The topic is also stored with the round and displayed in the score history.
// Keep it readable and distinct from old links (e.g. "Federwild") and from
// identically named groups in other categories. Only exact tree entries count.
const groupByTopic = new Map();
const topicByCourse = new Map();
for (const { categorySlug, groups } of learningTopicTree) {
  const { title: category } = getLearningCategory(categorySlug);
  const parent = categorySlug === "jagdrecht" ? "Recht" : category;
  for (const { id, title, moduleIds } of groups) {
    const value = `${category} › ${title}`;
    groupByTopic.set(value, { id, title, value, parent });
    for (const moduleId of moduleIds) topicByCourse.set(`/kurse/${moduleId}`, value);
  }
}

export function isQuizGroup(topic) {
  return groupByTopic.has(topic);
}

const legacyTopicCategories = {
  Biologie: "Wildkunde", Federwild: "Wildkunde", Gamswild: "Wildkunde", Raubwild: "Wildkunde", Rehwild: "Wildkunde", Rotwild: "Wildkunde", Schwarzwild: "Wildkunde", Steinwild: "Wildkunde",
  Waffen: "Waffen & Sicherheit", "Waffen & Schuss": "Waffen & Sicherheit",
  Hege: "Natur & Revier", "Hege/Naturschutz": "Natur & Revier", "Natur & Hege": "Natur & Revier", Ökologie: "Natur & Revier",
  Wildbrethygiene: "Wildbret & Gesundheit",
  Jägersprache: "Prüfung & Sprache", Prüfung: "Prüfung & Sprache", Prüfungsvorbereitung: "Prüfung & Sprache",
};
export function quizCategoryForTopic(topic) {
  return topic === "Jagdrecht" ? "Recht" : groupByTopic.get(topic)?.parent || legacyTopicCategories[topic] || topic;
}

export const QUIZ_LEARNING_COUNTRIES = [
  { code: "DE", name: "Deutschland" },
  { code: "AT", name: "Österreich" },
  { code: "CH", name: "Schweiz" },
];

// These questions test a specific jurisdiction although their original packs
// placed them in another topic or tagged them for all countries. Keep wording and IDs.
export const quizJurisdictionQuestions = {
  "DE-hygiene-trichinen": ["DE"],
  "wissen-waffensicherheit-4": ["DE"],
  "wissen-ausbau-wildkameras-datenschutzlaender-2": ["CH"],
  "wissen-ausbau-wildkameras-bilderzugriff-1": ["CH"],
  "wissen-ausbau-rechtsquellen-regionen-1": ["CH"],
  "wissen-ausbau-rechtsquellen-grund-1": ["CH"],
  "wissen-ausbau-rechtsquellen-person-2": ["AT"],
};

export function isCountryQuizTopic(topic) {
  return topic === "Recht" || topic === "Jagdrecht" || groupByTopic.get(topic)?.parent === "Recht";
}

export function quizQuestionTopic(question) {
  if (Object.hasOwn(quizJurisdictionQuestions, question.id) || isCountryQuizTopic(question.topic)) return "Recht";
  return quizCategoryForTopic(learningCategories.includes(question.learningCategory) ? question.learningCategory : question.topic);
}

// Keep the top level aligned with the menu. More specific labels are
// reviewed separately in quiz-subcategory, never copied from lesson titles.
export function quizCategoryLabel(topic) {
  if (typeof topic !== "string") return null;
  const title = isCountryQuizTopic(topic) ? "Jagdrecht" : quizCategoryForTopic(topic);
  return learningCategories.includes(title) ? title : null;
}

export function quizQuestionCategory(question, courseCategory) {
  return question ? quizCategoryLabel(quizQuestionTopic(question)) || quizCategoryLabel(courseCategory) : null;
}

export function quizQuestionCountries(question) {
  return Object.hasOwn(quizJurisdictionQuestions, question.id) ? quizJurisdictionQuestions[question.id] : question.countries;
}

export function quizLearningPool(questions, { country = "DE", topic = "Alle" } = {}) {
  const group = groupByTopic.get(topic);
  const scope = group?.parent || topic;
  const law = isCountryQuizTopic(scope);
  return variedQuizPool(questions.filter(question => {
    // Only curriculum questions have an assigned course. Apply both the
    // course and the existing jurisdiction constraints before deduplication.
    if (group && topicByCourse.get(question.learningHref) !== topic) return false;
    const questionTopic = quizQuestionTopic(question);
    if (law) {
      return questionTopic === "Recht" && quizQuestionCountries(question).includes(country);
    }
    return questionTopic !== "Recht" && (scope === "Alle" || questionTopic === scope
      // Existing direct links to a former topic remain valid; the setup shows
      // the same eleven shared categories as the rest of the learning area.
      || !learningCategories.includes(scope) && question.topic === scope);
  }));
}

export function quizLearningOptions(questions) {
  const common = quizLearningPool(questions);
  const topics = learningCategories.filter(category => category !== "Jagdrecht");
  function options(topic, country) {
    const count = value => quizLearningPool(questions, { country, topic: value }).length;
    return {
      count: count(topic),
      groups: [...groupByTopic.values()].filter(group => group.parent === topic)
        .map(({ id, title, value }) => ({ id, title, value, count: count(value) })),
    };
  }
  return {
    commonOptions: {
      total: common.length,
      topics: topics.map(name => ({ name, ...options(name) })),
    },
    countryOptions: QUIZ_LEARNING_COUNTRIES.map(country => ({
      ...country,
      ...options("Recht", country.code),
    })),
  };
}

export function quizLearningUrl(path, country, topic) {
  const parameters = isCountryQuizTopic(topic) ? `country=${encodeURIComponent(country)}&` : "";
  return `${path}?${parameters}topic=${encodeURIComponent(topic)}`;
}

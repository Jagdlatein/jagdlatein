import QuizSetup from "../../components/QuizSetup";
import { QUESTIONS, PACK_INFO } from "../../data/questions-full";
import { isQuizGroup, quizLearningPool, quizCategoryForTopic } from "../../lib/quiz-learning-scope";
import { getPracticeQuizOptions, getPracticeTopics } from "../../lib/practice-topics-server";
import { learningCategories } from "../../lib/learning-categories";

export default async function Page({ searchParams = {} }) {
  searchParams = (await searchParams) || {};
  const { commonOptions, countryOptions } = getPracticeQuizOptions();
  const requestedCountry = typeof searchParams.country === "string" ? searchParams.country.toUpperCase() : "DE";
  const initialCountry = countryOptions.some(country => country.code === requestedCountry) ? requestedCountry : "DE";
  const rawTopic = typeof searchParams.topic === "string" ? searchParams.topic : "Alle";
  const requestedTopic = rawTopic === "Jagdrecht" ? "Recht" : rawTopic;
  // Older entry links can select a narrower topic than the shared categories.
  // Keep that exact pool available without adding every legacy topic to the menu.
  let legacyTopic = null;
  if (requestedTopic !== "Alle" && requestedTopic !== "Recht" && PACK_INFO.topics.includes(requestedTopic)
    && !commonOptions.topics.some(topic => topic.name === requestedTopic)) {
    const count = quizLearningPool(QUESTIONS, { topic: requestedTopic }).length;
    if (count > 0) {
      const mapped = requestedTopic === "Waffensicherheit" ? "Waffen & Sicherheit" : quizCategoryForTopic(requestedTopic);
      legacyTopic = { name: requestedTopic, category: learningCategories.includes(mapped) ? mapped : "Alle", count };
    }
  }
  const initialTopic = requestedTopic === "Recht" || isQuizGroup(requestedTopic) || legacyTopic
    || commonOptions.topics.some(topic => topic.name === requestedTopic) ? requestedTopic : "Alle";

  return <QuizSetup key={JSON.stringify([searchParams.country ?? null, searchParams.topic ?? null])}
    commonOptions={commonOptions} countryOptions={countryOptions} practiceTopics={getPracticeTopics()}
    initialCountry={initialCountry} initialTopic={initialTopic} legacyTopic={legacyTopic}
    countryExplicit={Object.prototype.hasOwnProperty.call(searchParams, "country")} />;
}

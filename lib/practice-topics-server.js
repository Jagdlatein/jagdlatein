// Server only. Join by the same category and group IDs as the two selectors.
// No question, answer, course contents or personal progress enter this index.
import { QUESTIONS } from "../data/questions-full";
import { getLearningCategoryByTitle } from "./learning-categories";
import { flashcardCategories, getFlashcards } from "./learning-flashcards";
import { flashcardTopicCounts } from "./flashcard-topics";
import { quizLearningOptions } from "./quiz-learning-scope";

let options;
let topics;

export function getPracticeQuizOptions() {
  return options ??= quizLearningOptions(QUESTIONS);
}

export function getPracticeTopics() {
  if (topics) return topics;
  const { commonOptions } = getPracticeQuizOptions();
  const cards = getFlashcards();
  const counts = flashcardTopicCounts(cards);
  const result = [];
  function add(key, topic, questions, cardCount) {
    if (questions > 0) result.push({ key, topic, cardCount: cardCount || 0 });
  }
  // The mixed quiz excludes law, just like the shared flashcard bank.
  if (!cards.some(card => card.categoryId === "jagdrecht")) {
    add("all", "Alle", commonOptions.total, cards.length);
  }
  for (const category of commonOptions.topics) {
    const slug = getLearningCategoryByTitle(category.name)?.slug;
    if (!slug || slug === "jagdrecht") continue;
    add(slug, category.name, category.count, flashcardCategories.find(item => item.id === slug)?.count);
    for (const group of category.groups) {
      const key = `${slug}/${group.id}`;
      add(key, group.value, group.count, counts[key]);
    }
  }
  topics = result;
  return topics;
}

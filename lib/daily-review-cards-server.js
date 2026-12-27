import { getDailyReviewPool } from "./daily-review-pool";
import { getFlashcards } from "./learning-flashcards";
import { lessonHash } from "./learning-lesson-navigation";
import { readFlashcardSelection } from "./flashcard-selection";

// A lesson may also contain regional questions. Check every card the link
// would open against the effective shared pool, not just the course label.
function countEligibleCards() {
  const shared = new Map(getDailyReviewPool().map(question => [`flash-${question.id}`, question]));
  const counts = new Map();
  const seen = new Set();
  for (const card of getFlashcards()) {
    const selection = readFlashcardSelection({ kurs: card.moduleId, lektion: card.lessonId });
    if (!selection?.lessonId || selection.invalid) continue;
    const href = `/kurse/${selection.courseId}${lessonHash(selection.lessonId)}`;
    const source = shared.get(card.id);
    if (!source || seen.has(card.id) || source.href !== href || card.courseHref !== href ||
        card.learningHref !== href || card.categoryId !== source.category || card.question !== source.q) {
      // Never advertise a subset if the actual destination contains more.
      counts.set(href, 0);
    } else if (counts.get(href) !== 0) {
      counts.set(href, (counts.get(href) || 0) + 1);
    }
    seen.add(card.id);
  }
  return counts;
}

// Only the protected response receives a number. The catalog, question pool
// and local history keep their original shape and no card bodies are sent.
let counts;
export function withReviewCardCount(question) {
  if (!counts) counts = countEligibleCards();
  const cardCount = counts.get(question.href);
  return cardCount ? { ...question, cardCount } : question;
}

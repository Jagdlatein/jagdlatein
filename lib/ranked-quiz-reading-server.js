// Only the content revision goes into a new private round. Storing the whole
// lesson there would make every timed answer transfer it through the database.
import { createHash } from "node:crypto";
import { getDailyReviewPool } from "./daily-review-pool";
import { learningModules } from "./learning-curriculum";
import { lessonHash } from "./learning-lesson-navigation";
import { quizPrompt } from "./quiz-wording-server";
import { isCountryQuizTopic } from "./quiz-learning-scope";
import { quizReviewReading } from "./quiz-review";

let shared;
function sharedLessons() {
  if (shared) return shared;
  const byId = new Map();
  for (const entry of getDailyReviewPool()) {
    byId.set(entry.id, byId.has(entry.id) ? null : entry);
  }
  // The daily pool excludes regional questions. Also exclude their siblings
  // when the same lesson contains both general and country-specific material.
  for (const course of learningModules) {
    const mixed = new Set(course.questions.filter(q => !byId.get(q.id)).map(q => q.lessonId));
    for (const q of course.questions) {
      const entry = byId.get(q.id);
      if (entry && (mixed.has(q.lessonId) || entry.href !== `/kurse/${course.id}${lessonHash(q.lessonId)}`)) {
        byId.delete(q.id);
      }
    }
  }
  shared = byId;
  return shared;
}

function matchingReading(question, country, topic) {
  if (typeof question.learningHref !== "string" || !question.learningHref.includes("#lesson-") ||
      question.source != null || question.sourceScope != null || question.sourceTitle != null || question.sourceCheckedAt != null ||
      !["AT", "CH", "DE"].includes(country) || typeof topic !== "string" || isCountryQuizTopic(topic)) return null;
  const entry = sharedLessons().get(question.id);
  if (!entry?.reading || entry.href !== question.learningHref || !Array.isArray(entry.sources) ||
      quizPrompt(entry.id, entry.q) !== question.q || question.explain !== entry.explain ||
      !Array.isArray(entry.correct) || entry.correct.length !== 1 || question.correct.length !== 1 || question.correct[0] !== entry.correct[0] ||
      !Array.isArray(entry.answers) || entry.answers.length !== 4 || question.answers.length !== 4 ||
      !entry.answers.every(a => a && question.answers.some(b => a.id === b.id && a.text === b.text))) return null;
  const { title, paragraph, paragraphs, takeaway, exercise } = entry.reading;
  const content = {
    reading: { title, paragraph, paragraphs, takeaway, exercise },
    readingSources: entry.sources.map(source => ({ label: source?.label, url: source?.url })),
    readingScope: entry.sourceScope,
  };
  if (!quizReviewReading(question, { ...content, questionId: question.id, learningHref: entry.href })) return null;
  // Serialize explicit fields so JSONB object key order cannot change a match.
  const signature = JSON.stringify([country, topic, question.id, question.q, question.category, question.subcategory,
    question.answers.map(a => [a.id, a.text]), question.correct, question.explain, entry.href, content]);
  const version = createHash("sha256").update(signature).digest("base64url");
  return { version, content };
}

export function rankedReadingVersion(question, country, topic) {
  return matchingReading(question, country, topic)?.version;
}

// publicRound has already verified every grade and the final acknowledgement.
// Old rounds and changed editions keep just their original course destination.
export function includeMatchingReadings(state, round) {
  if (round.phase !== "complete" || !round.review) return;
  for (const { question, feedback } of round.review) {
    const stored = state.questions.find(item => item.id === question.id);
    if (!stored?.readingVersion) continue;
    const match = matchingReading(stored, state.country, state.topic);
    if (match && match.version === stored.readingVersion) Object.assign(feedback, match.content);
  }
}

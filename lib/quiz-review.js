import { reviewReadingParagraphs } from "./daily-review-reading";
import { quizFeedbackLearningHref } from "./quiz-feedback-learning-link";
import { quizCategoryLabel } from "./quiz-learning-scope";

function safeReviewSource(source) {
  if (typeof source?.label !== "string" || !source.label.trim() || source.label.length > 500 ||
      typeof source.url !== "string" || source.url.length > 2048 || !source.url.startsWith("https://") ||
      /[\s\\]/.test(source.url)) return false;
  try {
    const url = new URL(source.url);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

// Optional contents must never make an otherwise valid exercise unusable.
export function quizReviewReading(question, feedback) {
  const reading = feedback?.reading;
  const category = quizCategoryLabel(question?.category);
  if (!reading || !question?.id || question.id !== feedback.questionId || !category || category === "Jagdrecht" ||
      feedback.source != null || feedback.sourceScope != null || feedback.sourceTitle != null || feedback.sourceCheckedAt != null ||
      !quizFeedbackLearningHref(feedback.learningHref)?.includes("#lesson-") ||
      !["course", "lesson"].includes(feedback.readingScope) ||
      !Array.isArray(feedback.readingSources) || feedback.readingSources.length < 1 ||
      feedback.readingSources.length > 32 || !feedback.readingSources.every(safeReviewSource)) return null;
  const paragraphs = reviewReadingParagraphs(reading);
  if (!paragraphs || reading.title.length > 300) return null;
  return { title: reading.title, paragraphs, takeaway: reading.takeaway, exercise: reading.exercise,
    sources: feedback.readingSources, scope: feedback.readingScope };
}

// Shared by the server snapshot and the optional practice view. Old rounds
// still show their score if a full, unambiguous exercise cannot be formed.
export function validQuizPair(question, feedback) {
  const options = question?.answers;
  if (typeof question?.id !== "string" || !question.id || typeof question.q !== "string" || !question.q.trim()
    || !Array.isArray(options) || options.length !== 4
    || !options.every(item => typeof item?.id === "string" && item.id && typeof item.text === "string" && item.text.trim())
    || new Set(options.map(item => item.id)).size !== 4 || new Set(options.map(item => item.text.trim())).size !== 4) return false;
  return feedback?.questionId === question.id && typeof feedback.correct === "boolean" && typeof feedback.timedOut === "boolean"
    && Array.isArray(feedback.correctAnswerIds) && feedback.correctAnswerIds.length === 1
    && options.some(item => item.id === feedback.correctAnswerIds[0])
    && typeof feedback.explain === "string"
    && ["source", "sourceTitle", "sourceScope", "sourceCheckedAt"].every(key => feedback[key] == null || typeof feedback[key] === "string");
}

export function canReviewQuiz(round) {
  const items = round.review;
  return round.phase === "complete" && round.index === round.total - 1 && Array.isArray(items) && items.length > 0
    && items.length === round.total - round.correctAnswers
    && new Set(items.map(entry => entry?.question?.id)).size === items.length
    && items.filter(entry => entry?.feedback?.timedOut).length === round.timedOutAnswers
    && items.every(entry => validQuizPair(entry?.question, entry?.feedback) && !entry.feedback.correct);
}

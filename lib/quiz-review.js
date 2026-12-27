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

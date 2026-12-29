import { quizPrompt } from "./quiz-wording-server";
import { filterQuestions, PACK_INFO } from "../data/questions-full";
import { isQuizGroup, quizCategoryLabel, quizQuestionCategory } from "./quiz-learning-scope";
import { quizSubcategory, validQuizSubcategory } from "./quiz-subcategory";
import { quizDatabase } from "./quiz-api";
import { learningModules } from "./learning-curriculum";
import { lessonHash } from "./learning-lesson-navigation";
import { quizFeedbackLearningHref } from "./quiz-feedback-learning-link";
import { validQuizPair } from "./quiz-review";
import { rankedReadingVersion, includeMatchingReadings } from "./ranked-quiz-reading-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function quizId(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw Object.assign(new Error("Ungültige Rundenkennung."), { status: 400 });
  return value.toLowerCase();
}

export function requireQuizOrigin(req) {
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(req.url).origin ||
    (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json") {
    throw Object.assign(new Error("Ungültige Quizanfrage."), { status: 403 });
  }
}

// Resolve only while constructing a NEW private round snapshot. Old stored
// rounds keep their own URL; publicRound never consults the current catalog.
export function rankedQuestionLearningHref(question) {
  const fallback = quizFeedbackLearningHref(question?.learningHref);
  if (!fallback) return null;
  const owners = learningModules.flatMap(module => module.questions
    .filter(item => item.id === question.id).map(item => ({ module, item })));
  // Older non-catalog questions may retain their original course-root link.
  if (!owners.length) return fallback.includes("#") ? null : fallback;
  if (owners.length !== 1) return null;
  const { module, item } = owners[0];
  const courseHref = "/kurse/" + module.id;
  if (fallback.split("#")[0] !== courseHref) return null;
  const answers = value => Array.isArray(value) && value.every(answer => answer && typeof answer === "object" && typeof answer.id === "string" && typeof answer.text === "string") ? value.map(answer => [answer.id, answer.text]).sort((a, b) => a[0].localeCompare(b[0])) : null;
  const correct = value => Array.isArray(value) && value.every(item => typeof item === "string") ? [...value].sort() : null;
  const same = item.q === question.q && item.explain === question.explain && item.lessonId === question.lessonId
    && item.topic === question.topic && item.learningCategory === question.learningCategory
    && JSON.stringify(correct(item.countries)) === JSON.stringify(correct(question.countries))
    && JSON.stringify(answers(item.answers)) === JSON.stringify(answers(question.answers))
    && JSON.stringify(correct(item.correct)) === JSON.stringify(correct(question.correct));
  // A stale/edited record is never upgraded to a current lesson by ID alone.
  if (!same) return fallback.includes("#") ? null : fallback;
  const lessons = module.lessons.filter(lesson => lesson.id === item.lessonId);
  if (lessons.length !== 1) return fallback.includes("#") ? null : fallback;
  const precise = quizFeedbackLearningHref(courseHref + lessonHash(lessons[0].id));
  if (!precise || fallback.includes("#") && fallback !== precise) return null;
  return precise;
}

export function roundQuestions(country, topic) {
  if (!PACK_INFO.countries.includes(country) || typeof topic !== "string" ||
    (topic !== "Alle" && !PACK_INFO.topics.includes(topic) && !isQuizGroup(topic))) {
    throw Object.assign(new Error("Ungültiges Quizland oder Thema."), { status: 400 });
  }
  const questions = filterQuestions({ country, topic, count: 10 });
  if (!questions.length) throw Object.assign(new Error("Für diese Auswahl sind keine Fragen verfügbar."), { status: 400 });
  return questions.map(question => {
    const answers = question.answers.map(answer => ({ id: answer.id, text: answer.text }));
    for (let index = answers.length - 1; index > 0; index -= 1) {
      const next = Math.floor(Math.random() * (index + 1));
      [answers[index], answers[next]] = [answers[next], answers[index]];
    }
    const category = quizQuestionCategory(question);
    const snapshot = { id: question.id, q: quizPrompt(question.id, question.q), category, subcategory: quizSubcategory(question, category), answers, correct: question.correct,
      explain: question.explain || "", source: typeof question.source === "string" ? question.source : null,
      sourceTitle: question.sourceTitle || null, sourceCheckedAt: question.sourceCheckedAt || null,
      sourceScope: question.sourceScope || null, learningHref: rankedQuestionLearningHref(question) };
    const version = rankedReadingVersion(snapshot, country, topic);
    if (version) snapshot.readingVersion = version;
    return snapshot;
  });
}

// Only the public fields from the stored version of a question are replayed.
function publicQuestion(question) {
  if (!question) return null;
  const category = quizCategoryLabel(question.category);
  const subcategory = validQuizSubcategory(category, question.subcategory);
  return { id: question.id, q: question.q, ...(category ? { category } : {}), ...(subcategory ? { subcategory } : {}),
    answers: question.answers.map(answer => ({ id: answer.id, text: answer.text })) };
}

function explanation(question, feedback) {
  const sameSource = question && question.source === feedback.source;
  return {
    questionId: feedback.questionId, correct: feedback.correct, timedOut: feedback.timedOut,
    correctAnswerIds: feedback.correctAnswerIds, explain: feedback.explain, source: feedback.source,
    sourceTitle: sameSource ? question.sourceTitle || null : null,
    sourceCheckedAt: sameSource ? question.sourceCheckedAt || null : null,
    sourceScope: sameSource ? question.sourceScope || null : null,
    learningHref: question?.id === feedback.questionId ? question.learningHref || null : null,
  };
}

// Only after the last feedback has been acknowledged. Check the complete
// ordered history before returning even one previously graded mistake.
function completedReview(state) {
  const { questions, answers, finishedAt, correctAnswers, timedOutAnswers } = state;
  if (state.phase !== "complete" || typeof finishedAt !== "string" || !Number.isFinite(Date.parse(finishedAt))
    || questions.length < 1 || questions.length > 10 || state.index !== questions.length - 1
    || !Array.isArray(answers) || answers.length !== questions.length
    || !Number.isInteger(correctAnswers) || correctAnswers === questions.length) return null;
  const missed = [], seen = new Set();
  let timeouts = 0;
  for (const [index, question] of questions.entries()) {
    const answer = answers[index];
    if (!validQuizPair(question, answer) || seen.has(question.id)
      || !Array.isArray(question.correct) || question.correct.length !== 1 || answer.correctAnswerIds[0] !== question.correct[0]
      || answer.explain !== question.explain || answer.source !== question.source) return null;
    // A correct choice that reached the server after the deadline is a miss.
    const submitted = question.answers.some(option => option.id === answer.selectedAnswerId);
    if (!submitted && !(answer.timedOut && answer.selectedAnswerId === null)) return null;
    if (answer.correct !== (!answer.timedOut && answer.selectedAnswerId === question.correct[0])) return null;
    seen.add(question.id);
    if (answer.correct) continue;
    if (answer.timedOut) timeouts++;
    missed.push({ question: publicQuestion(question), feedback: explanation(question, answer) });
  }
  return missed.length && missed.length === questions.length - correctAnswers && timeouts === timedOutAnswers ? missed : null;
}

// No future question, raw answer history or private identity leaves the server.
export function publicRound(state) {
  if (!state || !Array.isArray(state.questions)) throw new Error("Missing quiz state");
  const question = ["asking", "feedback"].includes(state.phase) ? state.questions[state.index] : null;
  const feedback = state.phase === "feedback" ? state.feedback : null;
  const review = completedReview(state);
  return {
    roundId: state.roundId, phase: state.phase, index: state.index, total: state.questions.length,
    country: state.country, topic: state.topic, points: state.points,
    correctAnswers: state.correctAnswers, timedOutAnswers: state.timedOutAnswers,
    serverNow: state.serverNow, deadlineAt: state.phase === "asking" ? state.deadlineAt : null,
    question: publicQuestion(question),
    feedback: feedback ? {
      ...explanation(question, feedback), selectedAnswerId: feedback.selectedAnswerId,
      earnedPoints: feedback.earnedPoints, answeredAt: feedback.answeredAt,
    } : null,
    ...(review ? { review } : {}),
    finishedAt: state.finishedAt || null,
  };
}

export async function rankedQuizRpc(name, args, session = null) {
  const { data, error } = await quizDatabase(session).rpc(name, args);
  if (error) {
    const messages = {
      JL_QUIZ_MISSING: [404, "Diese Runde wurde nicht gefunden."],
      JL_QUIZ_EXPIRED: [409, "Diese Runde ist abgelaufen. Bitte eine neue Runde starten."],
      JL_QUIZ_CONFLICT: [409, "Diese Antwort wurde bereits gespeichert oder die Frage ist nicht mehr aktuell."],
      JL_QUIZ_IDENTITY: [409, "Bitte zuerst einen eigenen Quiznamen wählen."],
      JL_QUIZ_NAME: [409, "Dieser Quizname ist bereits vergeben oder als früherer Name reserviert. Bitte einen anderen wählen."],
      JL_QUIZ_INVALID: [400, "Ungültige Quizanfrage."],
    };
    const key = Object.keys(messages).find(value => error.message?.includes(value));
    if (key) throw Object.assign(new Error(messages[key][1]), { status: messages[key][0] });
    throw Object.assign(new Error("Die Rangliste ist gerade nicht erreichbar."), { status: 503 });
  }
  if (!data || typeof data !== "object") throw Object.assign(new Error("Die Rangliste ist gerade nicht erreichbar."), { status: 503 });
  return data;
}

export function roundResponse(state) {
  const round = publicRound(state);
  includeMatchingReadings(state, round);
  return Response.json({ success: true, round }, { headers: { "Cache-Control": "private, no-store" } });
}

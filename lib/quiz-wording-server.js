// Server-side copy edits only. Scoring, lesson references and source checks
// always use the original catalogue. Never guess a new wording for a changed
// question, a regional rule or an older stored round.
import edits from "../data/quiz-plain-wording.json";

const byId = new Map(edits.map(edit => [edit.id, edit]));

export function quizPrompt(id, original) {
  const edit = byId.get(id);
  return edit && edit.original === original ? edit.prompt : original;
}

export function displayQuestion(item) {
  const q = quizPrompt(item.id, item.q);
  return q === item.q ? item : { ...item, q };
}

// Only include the few alternative titles for the course being opened.
export function coursePrompts(questions) {
  return Object.fromEntries(questions.flatMap(({ id, q }) => {
    const prompt = quizPrompt(id, q);
    return prompt === q ? [] : [[id, prompt]];
  }));
}

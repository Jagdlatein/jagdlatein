"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppIcon from "./AppIcon";
import { answerOrder, newAnswerSeed } from "../lib/answer-order";
import { quizFeedbackLearningHref } from "../lib/quiz-feedback-learning-link";
import { quizCategoryLabel } from "../lib/quiz-learning-scope";
import styles from "../styles/RankedQuiz.module.css";

export { canReviewQuiz } from "../lib/quiz-review";

// Share the visible question, feedback and sources with the timed round.
// Until an answer is selected the renderer receives no explanation or key.
export function renderQuizExercise({ question, category, feedback, selected, locked, choose, heading }) {
  const subcategory = typeof question.subcategory === "string" && question.category === category ? question.subcategory : null;
  return <section className={styles.exercise} aria-labelledby="ranked-question-title">
    <h2 id="ranked-question-title" tabIndex={-1} ref={heading}>
      {category && <span className={styles.category} data-quiz-category="">
        {subcategory ? <>{category} › <span data-quiz-subcategory="">{subcategory}</span></> : `Kategorie · ${category}`}
      </span>}
      {question.q}
    </h2>
    <div className={styles.answers} role="group" aria-label="Eine Antwort wählen">
      {question.answers.map(option => {
        const right = feedback?.correctAnswerIds.includes(option.id);
        const chosen = selected === option.id;
        const mark = right ? styles.correct : chosen ? feedback ? styles.wrong : styles.selected : "";
        return <button type="button" disabled={locked} key={option.id} onClick={() => choose(option.id)}
          className={`${styles.answer} ${mark}`.trim()}>{option.text}
          {right && <span>Richtige Antwort</span>}
          {feedback && chosen && !right && <span>Deine Antwort</span>}
        </button>;
      })}
    </div>
  </section>;
}

export function renderQuizFeedback(question, feedback, actions, verdictRef) {
  if (!feedback) return null;
  const learningHref = quizFeedbackLearningHref(feedback.learningHref);
  return <section role="status" aria-live="polite" className={styles.feedback}>
    <strong ref={verdictRef}>{feedback.timedOut ? "Zeit abgelaufen." : feedback.correct ? "Richtig!" : "Leider falsch."}</strong>
    <p className={styles.announced}><b>Richtige Antwort:</b>{" "}{question.answers.filter(option => feedback.correctAnswerIds.includes(option.id)).map(option => option.text).join("; ")}</p>
    {feedback.explain && <p style={{ margin: "8px 0" }}>{feedback.explain}</p>}
    {feedback.sourceScope && <p className={styles.note}>{feedback.sourceScope}</p>}
    {!feedback.source && learningHref
      ? <p><Link href={learningHref} prefetch={false}>{learningHref.includes("#lesson-") ? "Passende Lektion nachlesen" : "Lerneinheit und zugehörige Quellen öffnen"}</Link></p>
      : <p><Link href="/lernen" prefetch={false}>Im Lernwissen nachlesen</Link></p>}
    {actions}
    {feedback.source?.startsWith("https://") && <details key={question.id} className={styles.sources}>
      <summary>Quelle zur Frage</summary>
      <a href={feedback.source} target="_blank" rel="noopener noreferrer">{feedback.sourceTitle || "Quelle nachlesen"} (neuer Tab)</a>
      {/^\d{4}-\d{2}-\d{2}$/.test(feedback.sourceCheckedAt || "") && <p className={styles.note}>Quellenabgleich: {feedback.sourceCheckedAt.split("-").reverse().join(".")}</p>}
    </details>}
  </section>;
}

export function newQuizReview(rows, previousSeed) {
  const seed = newAnswerSeed(previousSeed);
  const items = rows.map(({ question, feedback }) => {
    const order = answerOrder(question.answers, question.id, seed);
    if (order.every((value, index) => index === value)) order.push(order.shift());
    return { question: { ...question, answers: order.map(index => question.answers[index]) }, feedback };
  });
  return { seed, items, index: 0, selected: null, missed: [] };
}

// Local exercise only. There is no submit callback, clock or storage access.
export default function RankedQuizReview({ initial, scope, topic, onDone }) {
  const [turn, setTurn] = useState(initial);
  const heading = useRef(null);
  const verdict = useRef(null);
  const { items, index, selected, missed } = turn;
  const item = items[index];
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("main")?.scrollIntoView?.({ block: "start" });
  }, [items, index]);
  useEffect(() => {
    if (selected !== null) verdict.current?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);
  function update(next) {
    // Retained clicks from the previous question/pass cannot advance this one.
    setTurn(current => current === turn ? next : current);
  }
  function choose(id) {
    if (!item || selected !== null || !item.question.answers.some(option => option.id === id)) return;
    update({ ...turn, selected: id, missed: item.feedback.correctAnswerIds.includes(id) ? missed : [...missed, item] });
  }
  const feedback = item && selected !== null ? {
    ...item.feedback, correct: item.feedback.correctAnswerIds.includes(selected), timedOut: false,
  } : null;
  return <main className={styles.main} data-quiz-review=""><div className={styles.wrap}>
    {item ? <>
      <header className={styles.header}>
        <button type="button" onClick={onDone} className={styles.returnLink}><AppIcon name="arrow-left" size={18} />Zurück zum Ergebnis</button>
        <h1>Fehler üben</h1>
        <p className={styles.score}>{scope}</p>
      </header>
      <div className={styles.roundMeta}><span>Frage {index + 1} von {items.length}</span><span className={styles.time}>Ohne Zeitdruck</span></div>
      {renderQuizExercise({ question: item.question, heading, feedback, selected, locked: !!feedback, choose,
        category: quizCategoryLabel(item.question.category) || quizCategoryLabel(topic) })}
      {renderQuizFeedback(item.question, feedback,
        <button type="button" className={styles.primary} onClick={() => {
          if (feedback) update({ ...turn, index: index + 1, selected: null });
        }}>{index + 1 === items.length ? "Auswertung" : "Weiter"}</button>, verdict)}
    </> : <section className={styles.card}>
      <h1 tabIndex={-1} ref={heading}>{missed.length ? "Übung abgeschlossen" : "Alles richtig!"}</h1>
      <p className={styles.score}>{scope}</p>
      <p className={styles.resultPoints}>{items.length - missed.length} <span>von {items.length} richtig</span></p>
      <p>Dein Quizresultat bleibt unverändert.</p>
      <div className={styles.actions}>
        {missed.length > 0 && <button type="button" className={styles.primary} onClick={() => update(newQuizReview(missed, turn.seed))}>Nochmals üben ({missed.length})</button>}
        <button type="button" className={styles.secondary} onClick={onDone}>Zurück zum Ergebnis</button>
      </div>
    </section>}
  </div></main>;
}

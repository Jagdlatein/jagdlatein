"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppIcon from "./AppIcon";
import { answerOrder, newAnswerSeed } from "../lib/answer-order";
import { quizFeedbackLearningHref } from "../lib/quiz-feedback-learning-link";
import { isCountryQuizTopic, quizCategoryLabel } from "../lib/quiz-learning-scope";
import { quizReviewReading } from "../lib/quiz-review";
import styles from "../styles/RankedQuiz.module.css";

export { canReviewQuiz } from "../lib/quiz-review";

function quizCategory(question, category) {
  if (!category) return null;
  const subcategory = typeof question.subcategory === "string" && question.category === category ? question.subcategory : null;
  return <span className={styles.category} data-quiz-category="">
    {subcategory ? <>{category} › <span data-quiz-subcategory="">{subcategory}</span></> : `Kategorie · ${category}`}
  </span>;
}

// Share the visible question, feedback and sources with the timed round.
// Until an answer is selected the renderer receives no explanation or key.
export function renderQuizExercise({ question, category, feedback, selected, locked, choose, heading }) {
  return <section className={styles.exercise} aria-labelledby="ranked-question-title">
    <h2 id="ranked-question-title" tabIndex={-1} ref={heading}>
      {quizCategory(question, category)}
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

// Use only the original round's destinations. No lookup by topic or live
// question ID can substitute another lesson or jurisdiction for this one.
function lessonLink(feedback) {
  const learningHref = quizFeedbackLearningHref(feedback.learningHref);
  if (feedback.source || !learningHref) return null;
  return <Link href={learningHref} prefetch={false}>
    {learningHref.includes("#lesson-") ? "Passende Lektion nachlesen" : "Lerneinheit und zugehörige Quellen öffnen"}
  </Link>;
}

function sourceLink(feedback) {
  return <>
    <a href={feedback.source} target="_blank" rel="noopener noreferrer">{feedback.sourceTitle || "Quelle nachlesen"} (neuer Tab)</a>
    {/^\d{4}-\d{2}-\d{2}$/.test(feedback.sourceCheckedAt || "") && <p className={styles.note}>Quellenabgleich: {feedback.sourceCheckedAt.split("-").reverse().join(".")}</p>}
  </>;
}

export function renderQuizFeedback(question, feedback, actions, verdictRef, inlineReading = false) {
  if (!feedback) return null;
  return <section role="status" aria-live="polite" className={styles.feedback}>
    <strong ref={verdictRef}>{feedback.timedOut ? "Zeit abgelaufen." : feedback.correct ? "Richtig!" : "Leider falsch."}</strong>
    <p className={styles.announced}><b>Richtige Antwort:</b>{" "}{question.answers.filter(option => feedback.correctAnswerIds.includes(option.id)).map(option => option.text).join("; ")}</p>
    {feedback.explain && <p style={{ margin: "8px 0" }}>{feedback.explain}</p>}
    {feedback.sourceScope && <p className={styles.note}>{feedback.sourceScope}</p>}
    {!inlineReading && <p>{lessonLink(feedback) || <Link href="/lernen" prefetch={false}>Im Lernwissen nachlesen</Link>}</p>}
    {actions}
    {feedback.source?.startsWith("https://") && <details key={question.id} className={styles.sources}>
      <summary>Quelle zur Frage</summary>
      {sourceLink(feedback)}
    </details>}
  </section>;
}

function PracticeReading({ reading, href }) {
  function close(event) {
    const panel = event.currentTarget.closest("details");
    if (!panel?.isConnected || !panel.open) return;
    const summary = panel.querySelector("summary");
    panel.open = false;
    summary.focus({ preventScroll: true });
    if (summary.isConnected && document.activeElement === summary) {
      summary.scrollIntoView?.({ block: "center", behavior: "instant" });
    }
  }
  return <details className={styles.inlineReading} data-quiz-reading="">
    <summary>Hier nachlesen · {reading.title}</summary>
    {reading.paragraphs.map((text, index) => <p key={index}>{text}</p>)}
    {reading.takeaway && <p className={styles.takeaway}><strong>Merke dir</strong> {reading.takeaway}</p>}
    {reading.exercise && <p><strong>Zum Nachdenken</strong> {reading.exercise}</p>}
    <button type="button" className={styles.secondary} onClick={close}>Zurück zur Frage</button>
    <Link href={href} prefetch={false}>Übung verlassen und Kurs öffnen</Link>
  </details>;
}

function ReadingReferences({ reading }) {
  return <>
    <p>{reading.scope === "lesson" ? "Quellen der Lektion" : "Quellen der Lerneinheit"} · {reading.title}</p>
    <ul>{reading.sources.map(({ url, label }) =>
      <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></li>)}</ul>
  </>;
}

function practiceReferences(rows) {
  const result = [], lessons = new Map();
  for (const { reading, question, feedback, number } of rows) {
    if (!reading && !feedback.source?.startsWith("https://")) continue;
    const key = reading && JSON.stringify([feedback.learningHref, reading.title, reading.scope, reading.sources]);
    if (key && lessons.has(key)) {
      lessons.get(key).numbers.push(number);
      continue;
    }
    const group = { id: question.id, feedback, reading, numbers: [number] };
    if (key) lessons.set(key, group);
    result.push(group);
  }
  return result;
}

function PracticeMistakes({ missed, topic }) {
  const rows = missed.map(row => ({ ...row,
    reading: isCountryQuizTopic(topic) ? null : quizReviewReading(row.question, row.feedback),
  }));
  const sources = practiceReferences(rows);
  return <section className={styles.mistakes} aria-labelledby="practice-mistakes-title">
    <h2 id="practice-mistakes-title">Fehler aus dieser Übung</h2>
    {rows.map(({ question, feedback, selected, number, reading }) => {
      const chosen = question.answers.find(option => option.id === selected);
      const correct = question.answers.find(option => option.id === feedback.correctAnswerIds[0]);
      return <article key={question.id} aria-labelledby={`practice-question-${number}`}>
        <h3 id={`practice-question-${number}`}>
          {quizCategory(question, quizCategoryLabel(question.category) || quizCategoryLabel(topic))}
          Frage {number} · {question.q}
        </h3>
        <p><strong>Deine Antwort:</strong> {chosen.text}</p>
        <p className={styles.solution}><strong>Richtige Antwort:</strong> {correct.text}</p>
        {feedback.explain && <p>{feedback.explain}</p>}
        {feedback.sourceScope && <p className={styles.note}>{feedback.sourceScope}</p>}
        {reading ? <PracticeReading reading={reading} href={feedback.learningHref} /> : lessonLink(feedback)}
      </article>;
    })}
    {sources.length > 0 && <details className={styles.sources}>
      <summary>Quellen zur Übung</summary>
      {sources.map(({ id, feedback, numbers, reading }) => <div key={id}>
        <strong>{numbers.length > 1 ? "Fragen" : "Frage"} {numbers.join(", ")}</strong>
        {reading ? <ReadingReferences reading={reading} /> : sourceLink(feedback)}
      </div>)}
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
    // The local choice and number belong to this pass only. newQuizReview
    // takes just question and feedback when starting another pass.
    const nextMissed = item.feedback.correctAnswerIds.includes(id) ? missed : [...missed, { ...item, selected: id, number: index + 1 }];
    update({ ...turn, selected: id, missed: nextMissed });
  }
  const feedback = item && selected !== null ? {
    ...item.feedback, correct: item.feedback.correctAnswerIds.includes(selected), timedOut: false,
  } : null;
  const reading = feedback && !isCountryQuizTopic(topic) && quizReviewReading(item.question, feedback);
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
        }}>{index + 1 === items.length ? "Auswertung" : "Weiter"}</button>, verdict, !!reading)}
      {reading && <div key={item.question.id}>
        <PracticeReading reading={reading} href={feedback.learningHref} />
        <details className={styles.sources}>
          <summary>Quellen zum Lesetext</summary>
          <ReadingReferences reading={reading} />
        </details>
      </div>}
    </> : <section className={styles.card}>
      <h1 tabIndex={-1} ref={heading}>{missed.length ? "Übung abgeschlossen" : "Alles richtig!"}</h1>
      <p className={styles.score}>{scope}</p>
      <p className={styles.resultPoints}>{items.length - missed.length} <span>von {items.length} richtig</span></p>
      <p>Dein Quizresultat bleibt unverändert.</p>
      <div className={styles.actions}>
        {missed.length > 0 && <button type="button" className={styles.primary} onClick={() => update(newQuizReview(missed, turn.seed))}>Nochmals üben ({missed.length})</button>}
        <button type="button" className={styles.secondary} onClick={onDone}>Zurück zum Ergebnis</button>
      </div>
      {missed.length > 0 && <PracticeMistakes missed={missed} topic={topic} />}
    </section>}
  </div></main>;
}

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import AppIcon from "./AppIcon";
import PracticeDirectory from "./PracticeDirectory";
import TopicPracticeLinks from "./TopicPracticeLinks";
import QuizRevierduellLink from "./QuizRevierduellLink";
import useSelectionPageStart from "../hooks/useSelectionPageStart";
import { isCountryQuizTopic, quizLearningUrl } from "../lib/quiz-learning-scope";
import { learningCategoryDetails } from "../lib/learning-categories";
import { useExamProfile } from "../lib/use-exam-profile";
import { getExamProfileDetails, examProfileLawHref } from "../lib/exam-profile";
import ExamProfileSummary from "./ExamProfileSummary";
import styles from "../styles/QuizSetup.module.css";

const allLabel = "Alle Kategorien ohne Jagdrecht";

export default function QuizSetup({ commonOptions, countryOptions, initialCountry, initialTopic, legacyTopic = null, countryExplicit = false, practiceTopics = [] }) {
  const [country, setCountry] = useState(initialCountry);
  const [topic, setTopic] = useState(initialTopic);
  const [countryChosen, setCountryChosen] = useState(false);
  const heading = useRef(null);
  const { focusSelection } = useSelectionPageStart(initialTopic);
  const exam = useExamProfile();
  const profileDetails = getExamProfileDetails(exam.profile);
  const effectiveCountry = !countryExplicit && !countryChosen && profileDetails ? profileDetails.country.code : country;
  const selectedCountry = countryOptions.find(option => option.code === effectiveCountry) || countryOptions[0];
  const profilePending = !countryExplicit && !countryChosen && !exam.ready;
  const categories = learningCategoryDetails.map(({ slug, title }) => {
    const law = slug === "jagdrecht";
    const option = law ? selectedCountry : commonOptions.topics.find(item => item.name === title);
    const pending = law && profilePending;
    const groups = option?.groups || [];
    return {
      slug, title, value: law ? "Recht" : title,
      count: pending ? undefined : option?.count ?? 0,
      groups: pending ? groups.map(group => ({ ...group, count: undefined })) : groups,
    };
  });
  const selected = categories.find(item => item.value === topic)
    || categories.flatMap(item => item.groups).find(group => group.value === topic);
  const legacyActive = legacyTopic?.name === topic;
  const countryTopic = isCountryQuizTopic(topic);
  const waitingForProfile = countryTopic && profilePending;
  const available = topic === "Alle" ? commonOptions.total : legacyActive ? legacyTopic.count : selected?.count ?? 0;
  const questionsInRound = Math.min(10, available);
  const startUrl = quizLearningUrl("/quiz-app/run", selectedCountry.code, topic);
  const title = topic === "Alle" ? allLabel : topic === "Recht" ? "Jagdrecht" : topic;

  function chooseTopic(value) {
    setTopic(value === "all" ? "Alle" : value);
    focusSelection(heading.current);
  }

  function chooseCountry(code) {
    const next = countryOptions.find(option => option.code === code);
    if (!next) return;
    setCountryChosen(true);
    setCountry(code);
  }

  return (
    <main className={styles.main}>
      <div className={styles.wrap}>
        <h1 ref={heading} tabIndex={-1} data-learning-page-start="" className={styles.title}><AppIcon name="trophy" size={32} />Jagdquiz mit Rangliste</h1>
        <h2 id="quiz-topic" className={styles.topic} aria-live="polite">{title}</h2>
        {legacyActive && (
          <p className={styles.legacy}>
            {legacyTopic.category === "Alle" ? "Teilthema" : `Teilthema aus ${legacyTopic.category}`}
            <button type="button" className={styles.scopeReset} onClick={() => chooseTopic(legacyTopic.category)}>Ganze Kategorie</button>
          </p>
        )}
        {countryTopic && !waitingForProfile && (
          <fieldset className={styles.fieldset} aria-describedby="quiz-scope">
            <legend>Land</legend>
            <div className={styles.countries}>
              {countryOptions.map(option => (
                <button type="button" key={option.code} aria-pressed={selectedCountry.code === option.code} className={styles.country} onClick={() => chooseCountry(option.code)}>
                  <AppIcon name={`flag-${option.code}`} size={22} />{option.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <p id="quiz-scope" className={styles.hint}>
          {countryTopic
            ? "Du übst das Recht des gewählten Landes. Das ist keine Prüfungssimulation für einen bestimmten Kanton oder ein Bundesland."
            : "Für Deutschland, Österreich und die Schweiz."}
        </p>
        <div className={styles.round}>
          <p id="quiz-round" role="status">
            {waitingForProfile ? "Dein Prüfungsprofil wird geladen …" : available > 0 ? <>
              <strong>{questionsInRound} {questionsInRound === 1 ? "Frage" : "Fragen"} · 30 Sekunden pro Frage</strong>
              {available === 1 ? <span>Eine Frage in diesem Teilthema</span> : <span>Zufallsauswahl aus {available} verfügbaren Fragen</span>}
            </> : "Für diese Auswahl sind keine Fragen verfügbar."}
          </p>
          {!waitingForProfile && available > 0 && (
            <Link href={startUrl} className={styles.start} aria-describedby="quiz-topic quiz-round quiz-scope">
              Quiz starten<AppIcon name="arrow-right" size={20} />
            </Link>
          )}
        </div>
        {topic !== "Alle" && !legacyActive && !countryTopic && available > 0 &&
          <TopicPracticeLinks from="quiz" entry={practiceTopics.find(item => item.topic === topic)} />}
        {countryTopic && !waitingForProfile && profileDetails && selectedCountry.code === profileDetails.country.code && (
          <Link href={examProfileLawHref(exam.profile, "uebung")} className={styles.regional}>Recht für {profileDetails.region.name} üben</Link>
        )}
        <div className={styles.notes}>
          <p>Nach jeder Antwort liest du die Erklärung in Ruhe. Für die Rangliste zählt deine beste vollständig abgeschlossene Runde. Beim ersten Start wählst du deinen öffentlichen Quiznamen.</p>
        </div>
        <QuizRevierduellLink />
        <PracticeDirectory title="Quiz auswählen" allLabel={allLabel} categories={categories}
          selected={topic === "Alle" ? "all" : topic} onChoose={chooseTopic} />
        <ExamProfileSummary className={styles.profile} />
      </div>
    </main>
  );
}

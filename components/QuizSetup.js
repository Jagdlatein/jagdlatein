"use client";

import Link from "next/link";
import { useState } from "react";
import AppIcon from "./AppIcon";
import { isCountryQuizTopic, quizLearningUrl } from "../lib/quiz-learning-scope";
import { learningCategoryDetails } from "../lib/learning-categories";
import { useExamProfile } from "../lib/use-exam-profile";
import { getExamProfileDetails, examProfileLawHref } from "../lib/exam-profile";
import ExamProfileSummary from "./ExamProfileSummary";
import styles from "../styles/QuizSetup.module.css";

export default function QuizSetup({ commonOptions, countryOptions, initialCountry, initialTopic, legacyTopic = null, countryExplicit = false }) {
  const [country, setCountry] = useState(initialCountry);
  const [topic, setTopic] = useState(initialTopic);
  const [countryChosen, setCountryChosen] = useState(false);
  const exam = useExamProfile();
  const profileDetails = getExamProfileDetails(exam.profile);
  const effectiveCountry = !countryExplicit && !countryChosen && profileDetails ? profileDetails.country.code : country;
  const selectedCountry = countryOptions.find(option => option.code === effectiveCountry) || countryOptions[0];
  const selectedTopic = commonOptions.topics.find(option => option.name === topic);
  const legacyActive = legacyTopic?.name === topic;
  const activeTopic = isCountryQuizTopic(topic) || selectedTopic || legacyActive ? topic : "Alle";
  const countryTopic = isCountryQuizTopic(activeTopic);
  const available = countryTopic ? selectedCountry.count : selectedTopic ? selectedTopic.count : legacyActive ? legacyTopic.count : commonOptions.total;
  const categoryValue = countryTopic ? "Recht" : legacyActive ? legacyTopic.category : activeTopic;
  const menuTopics = learningCategoryDetails.filter(category =>
    category.slug === "jagdrecht" || commonOptions.topics.some(item => item.name === category.title)
  );
  const waitingForProfile = countryTopic && !countryExplicit && !countryChosen && !exam.ready;
  const questionsInRound = Math.min(10, available);
  const startUrl = quizLearningUrl("/quiz-app/run", selectedCountry.code, activeTopic);

  function chooseCountry(code) {
    const next = countryOptions.find(option => option.code === code);
    if (!next) return;
    setCountryChosen(true);
    setCountry(code);
  }

  return (
    <main className={styles.main}>
      <div className={styles.wrap}>
        <h1 className={styles.title}><AppIcon name="trophy" size={32} />Jagdquiz mit Rangliste</h1>
        <label htmlFor="quiz-topic" className={styles.label}>Kategorie</label>
        <select id="quiz-topic" value={categoryValue} onChange={event => setTopic(event.target.value)} className={styles.select}>
          <option value="Alle">Alle Kategorien ohne Jagdrecht</option>
          {menuTopics.map(category => (
            <option key={category.slug} value={category.slug === "jagdrecht" ? "Recht" : category.title}>{category.title}</option>
          ))}
        </select>
        {legacyActive && (
          <p className={styles.legacy}>
            Teilthema: {legacyTopic.name}
            <button type="button" className={styles.scopeReset} onClick={() => setTopic(legacyTopic.category)}>Ganze Kategorie</button>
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
            ? "Allgemeine Rechtsfragen zum gewählten Land, keine Prüfungssimulation für einen bestimmten Kanton oder ein Bundesland."
            : "Gemeinsames Wissen für Deutschland, Österreich und die Schweiz."}
        </p>
        <div className={styles.round}>
          <p id="quiz-round" role="status">
            {waitingForProfile ? "Dein Prüfungsprofil wird geladen …" : available > 0 ? <>
              <strong>{questionsInRound} {questionsInRound === 1 ? "Frage" : "Fragen"} · 30 Sekunden pro Frage</strong>
              {available === 1 ? <span>Eine Frage in diesem Teilthema</span> : <span>Zufallsauswahl aus {available} verfügbaren Fragen</span>}
            </> : "Für diese Auswahl sind keine Fragen verfügbar."}
          </p>
          {!waitingForProfile && available > 0 && (
            <Link href={startUrl} className={styles.start} aria-describedby="quiz-round quiz-scope">
              Quiz starten<AppIcon name="arrow-right" size={20} />
            </Link>
          )}
        </div>
        <div className={styles.notes}>
          <p>Nach jeder Antwort siehst du die Erklärung und gehst selbst weiter.</p>
          <p>Deine beste vollständig abgeschlossene Runde zählt für die Gesamtrangliste. Beim ersten Start wählst du deinen öffentlichen Quiznamen.</p>
        </div>
        {countryTopic && !waitingForProfile && profileDetails && selectedCountry.code === profileDetails.country.code && (
          <Link href={examProfileLawHref(exam.profile, "uebung")} className={styles.regional}>Recht für {profileDetails.region.name} üben</Link>
        )}
        <ExamProfileSummary className={styles.profile} />
      </div>
    </main>
  );
}

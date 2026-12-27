import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getLearningNavigationLabel } from "../lib/learning-navigation-labels";
import { getCourseCountryNotes } from "../lib/learning-country-notes";
import { lessonHash } from "../lib/learning-lesson-navigation";
import AppIcon from "./AppIcon";
import TopicPracticeLinks from "./TopicPracticeLinks";
import LessonDiagram from "./LessonDiagram";
import LessonEvidence from "./LessonEvidence";
import { LessonPhotos, LessonPhotoSources } from "./LessonPhotos";
import { LearningCover, LearningPhotoCredit, originalPhotoTitle } from "./LearningPhoto";
import styles from "../styles/KnowledgeTree.module.css";

const countries = { CH: "Schweiz", DE: "Deutschland", AT: "Österreich" };

const reference = source => typeof source?.label === "string" && typeof source.url === "string";
function validLesson(lesson, module) {
  const photos = module.lessonPhotos?.[lesson?.id];
  return Array.isArray(lesson?.paragraphs) && lesson.paragraphs.length > 0 &&
    lesson.paragraphs.every(line => typeof line === "string") &&
    typeof lesson.takeaway === "string" && typeof lesson.exercise === "string" &&
    (!lesson.evidence || Array.isArray(lesson.evidence) && lesson.evidence.every(item =>
      typeof item?.claim === "string" && Array.isArray(item.sources) && item.sources.every(reference))) &&
    (photos === undefined || Array.isArray(photos) && photos.every(photo =>
      typeof photo?.src === "string" && Number.isInteger(photo.afterParagraph)));
}

// A stale tab can have an older outline after a release. Never pair a text
// with a different title, image or lesson link on that page.
function matchesOutline(data, category, group, outline) {
  return data?.category === category && data.group === group && Array.isArray(data.modules)
    && data.modules.length === outline.length && data.modules.every((module, i) => {
      const entry = outline[i];
      return module?.id === entry.id && module.title === entry.title &&
        Array.isArray(module.countries) && module.countryNotes && Object.values(module.countryNotes).every(note => typeof note === "string") &&
        Array.isArray(module.sources) && module.sources.length > 0 && module.sources.every(reference) &&
        module.lessonPhotos && Object.values(module.lessonPhotos).every(Array.isArray) &&
        Array.isArray(module.lessons) && module.lessons.length === entry.topics.length &&
        module.lessons.every((lesson, j) => lesson?.title === entry.topics[j].title &&
          entry.topics[j].href === `/kurse/${module.id}${lessonHash(lesson.id)}` &&
          validLesson(lesson, module));
    });
}

function RegionalNotes({ module }) {
  const { common, regional } = getCourseCountryNotes(module);
  if (common) return <p className={styles.note}>{common}</p>;
  return regional.map(code => <p className={styles.note} key={code}>
    <strong>{countries[code] || code}</strong> · {module.countryNotes[code]}
  </p>);
}

function Lesson({ module, lesson, topic }) {
  const id = `lesetext-${module.id}-${lesson.id}`;
  const photos = module.lessonPhotos?.[lesson.id] || [];
  return <section className={styles.lesson} aria-labelledby={id}>
    <h4 id={id}>{lesson.title}</h4>
    {lesson.paragraphs.map((paragraph, index) => <div key={index}>
      <p>{paragraph}</p>
      <LessonPhotos photos={photos.filter(p => p.afterParagraph === index)} />
    </div>)}
    {!photos.length && module.cover?.coursePhotoUse?.lessonId === lesson.id && <LearningCover media={module.cover} deferCredits />}
    <LessonDiagram diagram={lesson.diagram} />
    {lesson.takeaway && <p className={styles.takeaway}><strong>Merke dir</strong> {lesson.takeaway}</p>}
    {lesson.exercise && <p><strong>Zum Nachdenken</strong> {lesson.exercise}</p>}
    <Link href={topic.href} className={styles.lessonLink} prefetch={false} aria-label={`${lesson.title} im Kurs öffnen`}>
      Im Kurs öffnen <AppIcon name="arrow-right" size={16} />
    </Link>
  </section>;
}

function ReadingSources({ courses }) {
  const sources = useRef(null);
  useEffect(() => {
    function reveal() {
      if (window.location.hash !== "#quellen" || !sources.current) return;
      sources.current.open = true;
      sources.current.querySelector("summary")?.focus({ preventScroll: true });
      sources.current.scrollIntoView?.({ block: "start" });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  return <details ref={sources} id="quellen" className={styles.evidence}>
    <summary>Quellen und Bildnachweise</summary>
    {courses.map(module => <section key={module.id} aria-label={module.title}>
      <h3>{module.title}</h3>
      {module.lessons.filter(lesson => lesson.evidence?.length).map(lesson => <div key={lesson.id}>
        <h4>{lesson.title}</h4>
        <LessonEvidence lesson={lesson} reviewedOn={module.reviewedOn} embedded />
      </div>)}
      <ul>{module.sources.map((source, index) => <li key={`${source.url}:${index}`}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a>
        {source.scope && <p>{source.scope}</p>}
      </li>)}</ul>
      <LessonPhotoSources photoMap={module.lessonPhotos} />
      {module.cover && <section aria-label="Bildnachweis zum Kursfoto">
        <h4>{module.cover.name || module.cover.alt}</h4>
        {originalPhotoTitle(module.cover) && <p>Dateititel der Originalquelle: {originalPhotoTitle(module.cover)}</p>}
        <LearningPhotoCredit media={module.cover} full />
      </section>}
    </section>)}
  </details>;
}

function Practice({ entry }) {
  const practice = entry.practice;
  if (!practice?.quizHref && !practice?.cardHref) return null;
  return <nav className={styles.coursePractice} data-category-course-practice={entry.id} aria-label={`Üben und wiederholen: ${getLearningNavigationLabel(entry)}`}>
    {practice.quizHref && <Link href={practice.quizHref} prefetch={false}><AppIcon name="quiz" size={18} /><span>Wissenscheck<small>{practice.questionCount === 1 ? "1 Frage · vier Antworten" : `${practice.questionCount} Fragen · je vier Antworten`}</small></span><AppIcon name="arrow-right" size={17} /></Link>}
    {practice.cardHref && <Link href={practice.cardHref} prefetch={false}><AppIcon name="book" size={18} /><span>Lernkarten<small>{practice.cardCount} {practice.cardCount === 1 ? "Karte" : "Karten"} aus diesem Kurs</small></span><AppIcon name="arrow-right" size={17} /></Link>}
  </nav>;
}

// Remount on each new branch, but keep the same reading when only the
// search context changes. No course progress or quiz state is written here.
export default function LearningTopicReading({ category, group, outline, current, practiceTopic }) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    const timer = window.setTimeout(() => {
      if (!live) return;
      live = false;
      controller.abort();
      setResponse({ status: 503 });
    }, 20000);
    const params = new URLSearchParams({ kategorie: category, bereich: group });
    async function read() {
      try {
        const res = await window.fetch(`/api/lernen/unterkategorie?${params}`, {
          signal: controller.signal, credentials: "same-origin", cache: "no-store",
        });
        if (!live) return;
        if (!res.ok) { setResponse({ status: res.status }); return; }
        const data = await res.json();
        if (live && !controller.signal.aborted) setResponse({ data });
      } catch {
        if (live) setResponse({ status: 503 });
      } finally { window.clearTimeout(timer); }
    }
    read();
    return () => { live = false; window.clearTimeout(timer); controller.abort(); };
  }, [category, group, attempt]);

  const loaded = matchesOutline(response?.data, category, group, outline);
  const modules = loaded ? new Map(response.data.modules.map(module => [module.id, module])) : null;
  const ordered = current ? [current, ...outline.filter(item => item.id !== current.id)] : outline;
  return <>
    {!response && <p role="status" className={styles.note}>Lerntexte werden geladen …</p>}
    {response && !loaded && <div role="alert" className={styles.note}>
      {response.status === 401 ? "Bitte melde dich erneut an, um die Lerntexte zu lesen." :
        response.status === 403 ? "Für die Lerntexte brauchst du einen aktiven Lernzugang." :
        "Die Lerntexte konnten nicht geladen werden. Du kannst die Lektionen einzeln öffnen."}{" "}
      <button type="button" onClick={() => { setResponse(null); setAttempt(value => value + 1); }}>Erneut laden</button>
    </div>}
    <div className={styles.courseList}>{ordered.map(entry => {
      const module = modules?.get(entry.id);
      const heading = `thema-${entry.id}`;
      return <article className={styles.course} key={entry.id} data-topic-course={entry.id}
        aria-current={current?.id === entry.id ? "true" : undefined} aria-labelledby={heading}>
        <h3 id={heading} tabIndex={-1}>{getLearningNavigationLabel(entry)}</h3>
        {module && <RegionalNotes module={module} />}
        {entry.practice?.objectives?.length > 0 && <div className={styles.courseObjectives}>
          <strong>Lernziele</strong>
          <ul>{entry.practice.objectives.map((objective, index) => <li key={index}>{objective}</li>)}</ul>
        </div>}
        {module ? module.lessons.map((lesson, index) =>
          <Lesson key={lesson.id} lesson={lesson} module={module} topic={entry.topics[index]} />
        ) : <ul className={styles.lessonLinks}>{entry.topics.map(topic => <li key={topic.href}>
          <Link href={topic.href} prefetch={false}>{topic.title}<AppIcon name="arrow-right" size={17} /></Link>
        </li>)}</ul>}
        <Practice entry={entry} />
        {module && <a className={styles.toTop} href="#learning-modules">Zur Übersicht</a>}
      </article>;
    })}</div>
    {loaded && practiceTopic && <>
      <h3>{practiceTopic.topic} üben</h3>
      <TopicPracticeLinks from="reading" entry={practiceTopic} />
    </>}
    {loaded && <ReadingSources courses={ordered.map(entry => modules.get(entry.id))} />}
  </>;
}

import { quizSubcategory } from "../lib/quiz-subcategory";
import { quizQuestionCategory, quizQuestionCountries, quizQuestionTopic } from "../lib/quiz-learning-scope";
import { answerOrder, newAnswerSeed } from "../lib/answer-order";
import Link from "next/link";
import LearningToolLayout from "./LearningToolLayout";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import CourseProgressNotice from "./CourseProgressNotice";
import useCourseProgress from "../hooks/useCourseProgress";
import styles from "../styles/Learning.module.css";
import { getLearningCategoryByTitle } from "../lib/learning-categories";
import { getLearningMedia } from "../lib/learning-media";
import { LearningCover, LearningDiagram, BreedGallery, WildlifeGallery, CoursePhotoSources } from "./LearningMedia";
import { lessonHash, lessonIndexFromHash } from "../lib/learning-lesson-navigation";
import { REVIEW_STORAGE_KEY, recordReviewAnswer } from "../lib/daily-review";
import LessonEvidence from "./LessonEvidence";
import PageMenu, { closePageMenu } from "./PageMenu";
import MenuChoice from "./MenuChoice";
import useSelectionPageStart from "../hooks/useSelectionPageStart";
import LessonDiagram from "./LessonDiagram";
import { getCourseCountryNotes } from "../lib/learning-country-notes";
import ExamProfileSummary from "./ExamProfileSummary";
import { CourseCountryNote, CourseCountryMenu } from "./CourseCountryScope";
import { LessonPhotos, LessonPhotoSources } from "./LessonPhotos";
import { getCourseVideoLinks } from "../lib/learning-video-links";
import CourseWildlifeLinks from "./CourseWildlifeLinks";
import CourseBreedLinks from "./CourseBreedLinks";
import CourseMiniLinks from "./CourseMiniLinks";
import CourseGlossaryLinks from "./CourseGlossaryLinks";
import CourseOralExamLinks from "./CourseOralExamLinks";
import CoursePracticeLinks from "./CoursePracticeLinks";

const countryNames = { DE: "Deutschland", AT: "Österreich", CH: "Schweiz" };
function questionScope(item) {
  const countries = quizQuestionCountries(item);
  if (quizQuestionTopic(item) !== "Recht" && countries.length >= 3) return null;
  return <p className={styles.countryNote}><strong>Geltungsbereich dieser Frage:</strong> {countries.map(code => countryNames[code] || code).join(" · ")}</p>;
}

const browserAddress = () => typeof window === "undefined" ? null :
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

function makeRun(questions, mode = "full", answerSeed = 0, lessonPractice = null) {
  return { questions, mode, answerSeed, index: 0, answers: {}, score: 0, started: false, complete: false, showResult: false,
    ...(lessonPractice ? { lessonPractice } : {}) };
}

export default function LearningCourse({ module, questionTitles, flashcards, wildlifeLinks = [], miniCourseLinks = [], glossaryLinks = [], oralExamLinks = [], practiceLinks = [], lessonPhotos = {} }) {
  return <LearningContent key={module.id} module={module} questionTitles={questionTitles} flashcards={flashcards} wildlifeLinks={wildlifeLinks} miniCourseLinks={miniCourseLinks} glossaryLinks={glossaryLinks} oralExamLinks={oralExamLinks} practiceLinks={practiceLinks} lessonPhotos={lessonPhotos} />;
}

function LearningContent({ module, questionTitles, flashcards, wildlifeLinks = [], miniCourseLinks = [], glossaryLinks = [], oralExamLinks = [], practiceLinks = [], lessonPhotos = {} }) {
  const router = useRouter();
  const category = getLearningCategoryByTitle(module.category);
  const media = getLearningMedia(module);
  const inlinePhotoSources = Object.values(lessonPhotos).flat().map(photo => photo.src);
  const videos = getCourseVideoLinks(module.id);
  const countrySelection = category?.slug === "jagdrecht";
  const { common: commonNote, regional: regionalNotes } = getCourseCountryNotes(module);
  const [country, setCountry] = useState(null);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [panelRevision, setPanelRevision] = useState(0);
  const panelTarget = useRef(null);
  const lessonHeading = useRef(null);
  const revealLesson = useRef(null);
  const pendingLesson = useRef(null);
  const lessonMounted = useRef(false);
  const [lessonError, setLessonError] = useState(null);
  const [readingFrom, setReadingFrom] = useState(null);
  const currentReading = useRef(null);
  function rememberReading(value) {
    currentReading.current = value;
    setReadingFrom(value);
  }
  const [hashRevision, setHashRevision] = useState(0);
  const lessonRoute = `${module.id}:${router.asPath || ""}`;
  const currentLessonRoute = useRef(lessonRoute);
  currentLessonRoute.current = lessonRoute;
  const quizCatalog = useRef(null);
  if (!quizCatalog.current || quizCatalog.current.module !== module || quizCatalog.current.questions !== module.questions || quizCatalog.current.lessons !== module.lessons) quizCatalog.current = { module, questions: module.questions, lessons: module.lessons };
  const catalog = quizCatalog.current;
  const rawHref = browserAddress();
  const readQuizAddress = () => JSON.stringify([router.isReady !== false, router.asPath, router.query, browserAddress()]);
  const quizAddress = readQuizAddress();
  const quizView = useRef(null);
  if (!quizView.current || quizView.current.address !== quizAddress || quizView.current.catalog !== catalog) quizView.current = { address: quizAddress, catalog };
  const quizOrigin = quizView.current;
  const { focusSelection, cancelSelectionFocus } = useSelectionPageStart(`${module.id}:${lessonIndex}`, router.isReady !== false);
  useEffect(() => { lessonMounted.current = true; return () => { lessonMounted.current = false; pendingLesson.current = null; }; }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastAddress = rawHref;
    function onHistory() {
      const href = browserAddress();
      if (lastAddress === href) return;
      lastAddress = href;
      if (pendingLesson.current?.href !== href) pendingLesson.current = null;
      if (currentReading.current?.href !== href) rememberReading(null);
      // Render the selected text in the first history paint. The address
      // effect below still owns focus and a possible return to the quiz.
      const index = lessonIndexFromHash(module.lessons, window.location.hash);
      if (index >= 0) setLessonIndex(index);
      setHashRevision(value => value + 1);
    }
    window.addEventListener("hashchange", onHistory);
    window.addEventListener("popstate", onHistory);
    return () => { window.removeEventListener("hashchange", onHistory); window.removeEventListener("popstate", onHistory); };
  }, [rawHref, module.lessons]);
  useEffect(() => {
    if (typeof window === "undefined" || rawHref !== browserAddress()) return;
    const request = pendingLesson.current;
    const previous = currentReading.current;
    revealLesson.current = null;
    // Router and native history can settle in either order. Never treat the
    // old hash as a fresh visit during the first half of a pending switch.
    if (request && router.asPath === request.href && rawHref === request.before && rawHref !== request.href) return;
    if (request?.href !== rawHref) pendingLesson.current = null;
    if (previous && previous.origin !== quizOrigin) {
      if (!request && previous.href === rawHref && router.asPath === rawHref &&
          previous.catalog === catalog && previous.query === JSON.stringify(router.query) &&
          previous.run === run && currentQuizAction()) {
        rememberReading({ ...previous, origin:quizOrigin });
        return;
      }
      rememberReading(null);
    }
    if (window.location.hash === "#wissenscheck") { cancelSelectionFocus(); panelTarget.current = "quiz-heading"; setQuizOpen(true); }
    if (["#quellen", "#learning-sources"].includes(window.location.hash)) { cancelSelectionFocus(); panelTarget.current = "learning-sources"; setSourcesOpen(true); }
    const index = lessonIndexFromHash(module.lessons, window.location.hash);
    if (index >= 0) { revealLesson.current = index; setLessonIndex(index); }
  }, [module.id, module.lessons, router.asPath, rawHref, hashRevision]);
  useEffect(() => {
    if (!panelTarget.current || typeof document === "undefined") return;
    if (panelTarget.current === "quiz-heading" && !quizOpen || panelTarget.current === "learning-sources" && !sourcesOpen) return;
    const intent = panelTarget.current;
    const target = document.getElementById(typeof intent === "string" ? intent : intent.id);
    panelTarget.current = null;
    const canFocus = () => typeof intent === "string" || (quizOpen && intent.from === currentReading.current &&
      intent.from.run === run && intent.from.origin === quizOrigin && currentQuizAction() && target.isConnected &&
      !target.closest('[inert], [aria-hidden="true"], [hidden], details:not([open])'));
    if (!target || !canFocus()) return;
    target.focus({ preventScroll: true });
    if (canFocus()) target.scrollIntoView({ block: "start", behavior: "auto" });
  }, [quizOpen, sourcesOpen, router.asPath, rawHref, hashRevision, panelRevision]);
  useEffect(() => {
    if (revealLesson.current !== lessonIndex || !lessonHeading.current) return;
    revealLesson.current = null;
    const request = pendingLesson.current;
    const requested = request?.index === lessonIndex && request.catalog === catalog &&
      request.query === JSON.stringify(router.query) && (!request.item || currentQuizAction() && request.run === run);
    pendingLesson.current = null;
    closePageMenu(); setLessonError(null);
    rememberReading(requested && request.item ? { ...request, origin:quizOrigin } : null);
    focusSelection(lessonHeading.current, { anchor: !requested });
  }, [lessonIndex, router.asPath, rawHref, hashRevision]);

  function lessonAlert(source, item = null) {
    if (lessonError?.source !== source || lessonError.origin !== quizOrigin || lessonError.item !== item ||
        item && lessonError.run !== run) return null;
    return <p className={styles.lessonAlert} role="alert">Die Lektion konnte nicht geöffnet werden. Bitte versuche es erneut.</p>;
  }

  async function selectLesson(index, source = "reader", item = null) {
    if (!Number.isInteger(index) || !module.lessons[index]) return;
    const current = () => lessonMounted.current && currentLessonRoute.current === lessonRoute && router.isReady !== false &&
      quizView.current === quizOrigin && readQuizAddress() === quizAddress && (!item || currentQuizAction());
    if (typeof window !== "undefined" && !current()) return;
    cancelSelectionFocus();
    const request = { index, source, item, run:item ? run : null, catalog, query:JSON.stringify(router.query), origin:quizOrigin, before:rawHref };
    pendingLesson.current = request;
    setLessonError(null);
    if (typeof window !== "undefined" && typeof router.replace === "function") {
      const href = `${window.location.pathname}${window.location.search}${lessonHash(module.lessons[index].id)}`;
      request.href = href;
      if (index === lessonIndex && window.location.hash === lessonHash(module.lessons[index].id)) {
        pendingLesson.current = null;
        rememberReading(item ? request : null);
        closePageMenu(); focusSelection(lessonHeading.current); return;
      }
      let cancelled = false;
      try {
        const accepted = await router.replace(href, undefined, { shallow: true, scroll: false });
        // Only the committed address above can change the reading pane.
        if (accepted !== false) return;
      } catch (error) {
        cancelled = !!error?.cancelled;
      }
      if (pendingLesson.current !== request) return;
      pendingLesson.current = null;
      if (!cancelled && current()) setLessonError(request);
      return;
    }
    // Static isolated readers have no browser/router navigation.
    closePageMenu(); revealLesson.current = index;
    if (index === lessonIndex && lessonHeading.current) {
      revealLesson.current = null;
      pendingLesson.current = null;
      focusSelection(lessonHeading.current);
    }
    setLessonIndex(index);
  }
  const [run, setRun] = useState(() => makeRun(module.questions));
  const currentRun = useRef(run);
  const stepFocus = useRef(null);
  const quizContext = useRef({ courseId: module.id, paused: false });
  const [quizPaused, setQuizPaused] = useState(false);
  const [fullProgress, setFullProgress] = useState({
    started: false, answeredQuestions: 0, totalQuestions: module.questions.length, score: 0, completed: false,
  });
  const courseProgress = useCourseProgress(module.id, fullProgress);
  useEffect(() => {
    const browser = typeof window === "undefined" ? null : window;
    function pauseQuiz(event) {
      if (!lessonMounted.current || quizContext.current.courseId !== module.id) return;
      if (event.type === "storage") {
        if (event.newValue !== null || event.key !== null && event.key !== REVIEW_STORAGE_KEY) return;
        try { if (event.storageArea && event.storageArea !== browser.localStorage) return; }
        catch { return; }
      }
      // Invalidate old actions before paint. Reading and saved server progress
      // stay intact; only a real page opening starts another quiz context.
      quizContext.current.paused = true;
      currentRun.current = null;
      pendingLesson.current = null;
      rememberReading(null);
      setLessonError(null);
      setQuizPaused(true);
      setRun(makeRun(module.questions));
    }
    browser?.addEventListener?.("storage", pauseQuiz);
    browser?.addEventListener?.("jagdlatein-account-deleted", pauseQuiz);
    return () => {
      browser?.removeEventListener?.("storage", pauseQuiz);
      browser?.removeEventListener?.("jagdlatein-account-deleted", pauseQuiz);
    };
  }, [module.id, module.questions]);
  const lesson = module.lessons[lessonIndex];
  const currentLesson = useRef(lesson);
  currentLesson.current = lesson;
  const lessonQuestions = module.questions.filter(item => item.lessonId === lesson.id);
  const question = run.questions[run.index];
  const quizCategory = quizQuestionCategory(question, module.category);
  const subcategory = quizSubcategory(question, quizCategory, module.id);
  const selected = question ? run.answers[question.id] : undefined;
  const answered = Object.keys(run.answers).length;
  const wrongQuestions = run.questions.filter((item) => run.answers[item.id] !== undefined && !item.correct.includes(run.answers[item.id]));
  const practice = run.mode !== "full";
  const lessonPractice = run.lessonPractice;
  const runCatalogCurrent = !run.started || run.questions.every(item => module.questions.includes(item));

  // Only a committed step of this round should move focus. Changing the
  // address, following a lesson or returning from the menu owns its own focus.
  function focusQuizStep(id) {
    if (!quizOpen || typeof document === "undefined" || !currentQuizAction()) return;
    const target = document.getElementById(id);
    const ready = () => target?.isConnected && currentQuizAction() && !pendingLesson.current &&
      !target.closest('[inert], [aria-hidden="true"], [hidden], details:not([open])');
    if (!ready()) return;
    cancelSelectionFocus();
    target.focus({ preventScroll: true });
    if (ready() && document.activeElement === target) target.scrollIntoView?.({ block: "start", behavior: "auto" });
  }
  useEffect(() => {
    const step = stepFocus.current;
    stepFocus.current = null;
    if (step?.run === run && step.origin === quizOrigin) focusQuizStep(step.id);
  }, [run]);

  function updateRun(next, id) {
    pendingLesson.current = null;
    rememberReading(null);
    setLessonError(null);
    stepFocus.current = { run: next, origin: quizOrigin, id };
    currentRun.current = next;
    setRun(next);
  }

  function startRun(questions, mode, lessonContext = null) {
    if (!currentQuizAction() || !questions.length || questions.some(item => !module.questions.includes(item))) return false;
    cancelSelectionFocus();
    updateRun({ ...makeRun(questions, mode, newAnswerSeed(run.answerSeed), lessonContext), started: true }, "course-question-block");
    return true;
  }

  function currentQuizAction() {
    const address = readQuizAddress();
    if (address !== quizAddress) {
      // A real address change can precede React's next paint. Observing it
      // ends this origin even if history returns to the same address later.
      if (quizView.current === quizOrigin) quizView.current = { address, catalog: quizCatalog.current };
      return false;
    }
    return !quizContext.current.paused && runCatalogCurrent && currentRun.current === run && (typeof window === "undefined" || lessonMounted.current)
      && router.isReady !== false && quizView.current === quizOrigin && quizCatalog.current === catalog;
  }

  function openQuizPanel(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!currentQuizAction()) return;
    cancelSelectionFocus();
    panelTarget.current = "quiz-heading";
    setSourcesOpen(false); setQuizOpen(true);
    setPanelRevision(value => value + 1);
  }

  function mistakeLesson(item) {
    if (!module.questions.includes(item) || typeof item.lessonId !== "string") return null;
    const matches = module.lessons.filter(entry => entry.id === item.lessonId);
    return matches.length === 1 ? matches[0] : null;
  }

  // Keep the original question order and return anchors, even when mistakes
  // from one lesson are interleaved with questions from another.
  const mistakeGroups = new Map();
  if (run.showResult && wrongQuestions.length > 1) wrongQuestions.forEach((item, index) => {
    const target = mistakeLesson(item);
    if (!target) return;
    const group = mistakeGroups.get(target);
    if (group) group.count++;
    else mistakeGroups.set(target, { first: index + 1, count: 1 });
  });

  function openMistakeLesson(event, item) {
    event.preventDefault();
    if (!currentQuizAction() || !run.showResult || !wrongQuestions.includes(item)) return;
    const target = mistakeLesson(item);
    if (target) void selectLesson(module.lessons.indexOf(target), "mistake", item);
  }

  function openFeedbackLesson(event, item) {
    event.preventDefault();
    if (!currentQuizAction() || !run.started || run.showResult || question !== item || selected === undefined) return;
    const target = mistakeLesson(item);
    if (target) void selectLesson(module.lessons.indexOf(target), "feedback", item);
  }

  // Several mistakes can point to the same lesson. Return to the question the
  // learner actually opened, without a new URL or another recorded answer.
  const readingItem = readingFrom && readingFrom.run === run && readingFrom.origin === quizOrigin &&
    readingFrom.index === lessonIndex && !quizPaused && runCatalogCurrent ? readingFrom.item : null;
  const mistakeNumber = readingItem && run.showResult ? wrongQuestions.indexOf(readingItem) + 1 : 0;
  const returnTarget = mistakeNumber ? `course-mistake-${mistakeNumber}` :
    readingItem && !run.showResult && readingItem === question && selected !== undefined ? "course-feedback-title" : null;
  function returnToQuiz() {
    if (!returnTarget || currentReading.current !== readingFrom || !currentQuizAction()) return;
    cancelSelectionFocus();
    panelTarget.current = { id:returnTarget, from:readingFrom };
    setSourcesOpen(false); setQuizOpen(true);
    setPanelRevision(value => value + 1);
  }

  function practiceCurrentLesson() {
    if (quizContext.current.paused || typeof window === "undefined" || !lessonMounted.current || router.isReady === false
      || currentLessonRoute.current !== lessonRoute || currentLesson.current !== lesson || !lessonQuestions.length) return;
    // A just-committed lesson address can precede its reading effect. Do not
    // start the previous lesson's pool in that intermediate render.
    if (window.location.hash.startsWith("#lesson-") && lessonIndexFromHash(module.lessons, window.location.hash) !== lessonIndex) return;
    const lessonContext = { id: lesson.id, title: lesson.title, questions: lessonQuestions };
    if (!startRun(lessonQuestions, "lesson", lessonContext)) return;
    stepFocus.current = null;
    closePageMenu();
    panelTarget.current = "quiz-heading";
    setSourcesOpen(false); setQuizOpen(true);
    setPanelRevision(value => value + 1);
  }

  function answerQuestion(answerId) {
    // A stale button cannot answer twice or answer the next question before it renders.
    if (!currentQuizAction() || !module.questions.includes(question) || !run.started || run.complete || selected !== undefined) return;
    if (!question.answers.some((answer) => answer.id === answerId)) return;
    const answers = { ...run.answers, [question.id]: answerId };
    const score = run.score + (question.correct.includes(answerId) ? 1 : 0);
    const count = Object.keys(answers).length;
    const complete = count === run.questions.length;
    updateRun({ ...run, answers, score, complete }, "course-feedback-title");
    recordReviewAnswer(question.id, question.correct.includes(answerId));
    if (!practice) {
      setFullProgress({
        started: true,
        answeredQuestions: count,
        totalQuestions: module.questions.length,
        score,
        completed: complete,
      });
    }
  }

  function nextQuestion() {
    if (!currentQuizAction() || !module.questions.includes(question) || selected === undefined) return;
    cancelSelectionFocus();
    updateRun(run.complete ? { ...run, showResult: true } : { ...run, index: run.index + 1 },
      run.complete ? "course-result-title" : "course-question-block");
  }

  return (
    <LearningToolLayout title={module.title} description={module.description} icon={category?.slug || "book"} category={category?.slug} className={styles.course} headingOnly searchHref="/lernen#lernen-suche">
          {countrySelection && <CourseCountryNote module={module} country={country} />}
          <PageMenu title="Lektion wählen">
            <ExamProfileSummary />
            {countrySelection && <CourseCountryMenu module={module} country={country} onChoose={setCountry} />}
            <nav className={styles.lessonNav} aria-label="Lektionen">
              <div className={styles.mobileLessonChoice}>
                <MenuChoice label="Lektion" id="lesson-selection" value={lessonIndex} onChange={event => selectLesson(Number(event.target.value), "menu")}>
                  {module.lessons.map((item, index) => <option value={index} key={item.id}>{index + 1}. {item.title}</option>)}
                </MenuChoice>
              </div>
            </nav>
            {lessonAlert("menu")}
            {lessonQuestions.length > 0 && <button type="button" className={styles.secondaryButton} data-course-lesson-practice={lesson.id} disabled={quizPaused || !runCatalogCurrent || router.isReady === false} aria-label={`${lesson.title}: ${lessonQuestions.length} ${lessonQuestions.length === 1 ? "Frage" : "Fragen"} üben`} onClick={practiceCurrentLesson}>Lektion üben</button>}
            {videos.length > 0 && <nav aria-label="Videos"><h3>Videos</h3><ul className={styles.sources}>{videos.map(video => <li key={video.id}><Link href={video.href} prefetch={false}>{video.title}</Link></li>)}</ul></nav>}
            <CourseWildlifeLinks links={wildlifeLinks} lessonId={module.lessons[lessonIndex].id} />
            <CourseBreedLinks moduleId={module.id} lessonId={module.lessons[lessonIndex].id} />
            <CourseMiniLinks links={miniCourseLinks} lessonId={module.lessons[lessonIndex].id} />
            <CourseOralExamLinks links={oralExamLinks} />
            <CoursePracticeLinks links={practiceLinks} />
            <CourseGlossaryLinks links={glossaryLinks} lessonId={module.lessons[lessonIndex].id} />
          </PageMenu>
          <div className={styles.lessonGrid}>
            <article id={`lesson-${lesson.id}`} className={styles.card} aria-labelledby="current-lesson-heading">
              <p className={styles.eyebrow}>Lektion {lessonIndex + 1} von {module.lessons.length}</p>
              <h2 id="current-lesson-heading" tabIndex={-1} ref={lessonHeading}>{lesson.title}</h2>
              <div className={styles.lessonText}>{lesson.paragraphs.map((paragraph, index) => <div key={`${lesson.id}:${index}`}><p>{paragraph}</p><LessonPhotos photos={(lessonPhotos[lesson.id] || []).filter(photo => photo.afterParagraph === index)} context="lesson" /></div>)}</div>
              {!lessonPhotos[lesson.id]?.length && media?.coursePhotoUse?.lessonId === lesson.id && (!media.pictures || media.pictures.length < 2) && <LearningCover media={media} deferCredits />}
              <LessonDiagram diagram={lesson.diagram} />
              <aside className={styles.takeaway}><h3>Merke dir</h3><p>{lesson.takeaway}</p></aside>
              <aside className={styles.exercise}><h3>Zum Nachdenken</h3><p>{lesson.exercise}</p></aside>
              {returnTarget && <button type="button" className={styles.quizReturn} data-course-quiz-return="" onClick={returnToQuiz}
                aria-controls="wissenscheck">
                {mistakeNumber ? `Zurück zu Fehler ${mistakeNumber} von ${wrongQuestions.length}` : "Zurück zur Erklärung"}
              </button>}
              {flashcards?.lessons?.[lesson.id] > 0 && <p className={styles.lessonCards}><Link href={{ pathname: "/lernen/lernkarten", query: { kurs: module.id, lektion: lesson.id } }} prefetch={false}>Diese Lektion mit {flashcards.lessons[lesson.id]} {flashcards.lessons[lesson.id] === 1 ? "Lernkarte" : "Lernkarten"} wiederholen</Link></p>}
              {(module.lessons.length > 1 || !returnTarget) && <div className={styles.actions}>
                {lessonIndex > 0 && <button type="button" className={styles.secondaryButton} onClick={() => selectLesson(lessonIndex - 1)}>Vorherige Lektion</button>}
                {lessonIndex + 1 < module.lessons.length ? <button type="button" className={styles.button} onClick={() => selectLesson(lessonIndex + 1)}>Nächste Lektion</button> :
                  !returnTarget && <a href="#wissenscheck" onClick={openQuizPanel} className={styles.button}>Zum Wissenscheck</a>}
              </div>}
              {lessonAlert("reader")}
            </article>
          </div>
          <details className={`${styles.card} ${styles.supplement}`}>
            <summary>Über dieses Thema</summary>
            <h2 id="learning-objectives">Das lernst du</h2>
            <ul className={styles.objectives}>{module.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul>
            <Link href="/meine-kurse">Meine Kurse und Fortschritt</Link>
          </details>
          {!countrySelection && (commonNote || regionalNotes.length > 0) && <details className={`${styles.card} ${styles.supplement}`}>
            <summary>{regionalNotes.length > 0 ? "Regionale Vorschriften und Hinweise" : "Geltungsbereich dieses Wissens"}</summary>
            {commonNote && <p className={styles.countryNote}>{commonNote}</p>}
            {regionalNotes.length > 0 && <><p>Für die praktische Anwendung beachtest du die örtlichen Vorgaben und den Geltungsbereich der Quellen.</p><dl>{regionalNotes.map(item => <div key={item}><dt>{countryNames[item] || item}</dt><dd>{module.countryNotes[item]}</dd></div>)}</dl></>}
          </details>}
          {(module.showCategoryDiagram !== false && media?.diagram || media?.pictures?.length > 1 || module.id === "wissen-vertiefung-jagdhunderassen") && <details className={`${styles.card} ${styles.supplement}`}>
          <summary>Weitere Abbildungen zu diesem Thema</summary>
          {module.showCategoryDiagram !== false && <LearningDiagram media={media} />}
          {module.id === "wissen-vertiefung-jagdhunderassen" && <BreedGallery deferCredits excludeSources={inlinePhotoSources} />}
          <WildlifeGallery pictures={media?.pictures} deferCredits excludeSources={inlinePhotoSources} />
          </details>}
          <details id="wissenscheck" className={`${styles.card} ${styles.supplement}`} open={quizOpen} onToggle={event => setQuizOpen(event.currentTarget.open)}>
            <summary>Wissen zu diesem Thema prüfen</summary>
          <section aria-labelledby="quiz-heading">
            <h2 id="quiz-heading" tabIndex={-1}>Wissenscheck</h2>
            {quizPaused || !runCatalogCurrent ? <div role="status">
              <p>{!runCatalogCurrent ? "Die Fragen dieses Kurses wurden geändert. Öffne den Kurs erneut, um die aktuelle Fassung zu üben. Dein gespeicherter Kursstand bleibt erhalten." : "Die Übungsrunde wurde geschlossen, weil der Wiederholungsverlauf oder dein Konto an anderer Stelle geändert wurde. Du kannst die Lektion weiterlesen."}</p>
              <a className={styles.button} href={`/kurse/${encodeURIComponent(module.id)}${lessonHash(lesson.id)}`}>Kurs erneut öffnen</a>
            </div> : !run.started ? (
              <>
                <p className={styles.muted}>Beantworte {module.questions.length} Fragen zu dieser Lerneinheit. Du bekommst nach jeder Antwort eine Erklärung und bestimmst selbst, wann es weitergeht.</p>
                <p className={styles.muted}>Dein Kurs ist abgeschlossen, sobald du alle Fragen beantwortet hast. Dein Ergebnis wird separat in „Meine Kurse“ gespeichert.</p>
                <button type="button" className={styles.button} onClick={() => startRun(module.questions, "full")}>Wissen prüfen</button>
              </>
            ) : run.showResult ? (
              <div className={styles.result}>
                <h3 id="course-result-title" tabIndex={-1} aria-describedby="course-result-score">{lessonPractice ? "Lektionsrunde abgeschlossen" : practice ? "Übungsrunde beendet" : "Lerneinheit abgeschlossen"}</h3>
                <p id="course-result-score" className={styles.resultScore}>{run.score} von {run.questions.length} richtig <span>({Math.round(run.score / run.questions.length * 100)} %)</span></p>
                {wrongQuestions.length > 0 && <button type="button" className={styles.button} onClick={() => startRun(wrongQuestions, "practice", lessonPractice)}>Nur Fehler üben ({wrongQuestions.length})</button>}
                <p>{practice ? "Diese Übungsrunde verändert deinen gespeicherten Kursabschluss nicht." : "Dein Abschluss und dein bestes Ergebnis erscheinen in „Meine Kurse“. Wenn das Speichern fehlschlägt, kannst du es unten erneut versuchen."}</p>
                {wrongQuestions.length > 0 && <section aria-labelledby="course-mistakes-title" className={styles.mistakeReview}>
                  <h4 id="course-mistakes-title">Fehler verstehen</h4>
                  <p>Deine Runde und dein Ergebnis bleiben beim Nachlesen erhalten.</p>
                  {mistakeGroups.size > 1 && <nav data-course-mistake-nav="" className={styles.mistakeNav} aria-label="Zum ersten Fehler einer Lektion">
                    {Array.from(mistakeGroups, ([target, group]) => <button type="button" key={target.id}
                      onClick={() => focusQuizStep(`course-mistake-${group.first}`)}>
                      <span>{target.title}</span><strong>{group.count} Fehler</strong>
                    </button>)}
                  </nav>}
                  <ol className={styles.mistakeList}>{wrongQuestions.map((item, index) => {
                    const ownAnswer = item.answers.find(answer => answer.id === run.answers[item.id]);
                    const target = mistakeLesson(item);
                    return <li key={item.id}>
                      <h5 id={`course-mistake-${index + 1}`} tabIndex={-1}>{questionTitles?.[item.id] ?? item.q}</h5>
                      {questionScope(item)}
                      <p><strong>Deine Antwort:</strong> {ownAnswer ? ownAnswer.text : "Die damalige Auswahl ist nicht zuordenbar."}</p>
                      <p><strong>Richtig ist:</strong> {item.answers.filter(answer => item.correct.includes(answer.id)).map(answer => answer.text).join(", ")}</p>
                      <p>{item.explain}</p>
                      {target ? <a href={lessonHash(target.id)} className={styles.textButton} onClick={event => openMistakeLesson(event, item)} aria-label={`${questionTitles?.[item.id] ?? item.q}: Lektion ${target.title} nachlesen`}>Lektion nachlesen: {target.title}</a> : <p className={styles.muted}>Für diese Frage ist keine eindeutige passende Lektion hinterlegt.</p>}
                      {lessonAlert("mistake", item)}
                      {mistakeGroups.size > 1 && <button type="button" data-course-mistake-back="" className={styles.mistakeBack} onClick={() => focusQuizStep("course-result-title")}>Zur Fehlerübersicht</button>}
                    </li>;
                  })}</ol>
                </section>}
                <div className={styles.actions}>
                  <button type="button" className={styles.secondaryButton} onClick={() => lessonPractice ? startRun(lessonPractice.questions, "lesson", lessonPractice) : startRun(module.questions, "full")}>{lessonPractice ? "Lektion wiederholen" : "Alle Fragen wiederholen"}</button>
                  <Link href="/meine-kurse" className={styles.secondaryButton}>Meine Kurse ansehen</Link>
                </div>
              </div>
            ) : (
              <>
                <div id="course-question-block" tabIndex={-1} className={styles.questionBlock} role="group" aria-labelledby="course-question-context current-question">
                  <div id="course-question-context">
                    {run.mode === "lesson" ? <p className={styles.trainingNotice}><strong>Lektionsübung: {lessonPractice.title}</strong> Du übst nur die Fragen dieser Lektion. Dein gespeicherter Kursabschluss bleibt erhalten.</p>
                      : practice && <p className={styles.trainingNotice}><strong>Fehlertraining{lessonPractice ? `: ${lessonPractice.title}` : ""}:</strong> Du übst nur die zuvor falsch beantworteten Fragen. Dein gespeicherter Kursabschluss bleibt erhalten.</p>}
                    <p className={styles.eyebrow}>Frage {run.index + 1} von {run.questions.length} · {answered} beantwortet</p>
                    <progress className={styles.progress} value={answered} max={run.questions.length} aria-label={`${answered} von ${run.questions.length} Fragen beantwortet`} />
                    {questionScope(question)}
                    {quizCategory && <p className={styles.eyebrow} data-quiz-category="">{subcategory ? <>{quizCategory} › <span data-quiz-subcategory="">{subcategory}</span></> : `Kategorie · ${quizCategory}`}</p>}
                  </div>
                  <h3 id="current-question" className={styles.question}>{questionTitles?.[question.id] ?? question.q}</h3>
                </div>
                <div className={styles.answers} role="group" aria-labelledby="current-question">
                  {answerOrder(question.answers, question.id, run.answerSeed).map(answerIndex => {
                    const answer = question.answers[answerIndex];
                    const correct = selected !== undefined && question.correct.includes(answer.id);
                    const wrong = selected === answer.id && !correct;
                    return (
                      <button type="button" key={answer.id} disabled={selected !== undefined} aria-pressed={selected === answer.id} onClick={() => answerQuestion(answer.id)} className={`${styles.answer} ${correct ? styles.correctAnswer : ""} ${wrong ? styles.wrongAnswer : ""}`}>
                        <span>{answer.text}</span>
                        {correct ? <span className={styles.answerLabel}>Richtige Antwort</span> : wrong ? <span className={styles.answerLabel}>Deine Antwort</span> : null}
                      </button>
                    );
                  })}
                </div>
                {selected !== undefined && (
                  <div className={styles.feedback} role="status" aria-live="polite">
                    <h4 id="course-feedback-title" tabIndex={-1}>{question.correct.includes(selected) ? "Richtig beantwortet." : "Das ist noch nicht richtig."}</h4>
                    {!question.correct.includes(selected) && <p><strong>Richtig ist:</strong> {question.answers.filter((answer) => question.correct.includes(answer.id)).map((answer) => answer.text).join(", ")}</p>}
                    <p>{question.explain}</p>
                    <LessonPhotos photos={lessonPhotos[question.lessonId] || []} context="feedback" />
                    {mistakeLesson(question) && <a href={lessonHash(question.lessonId)} className={styles.textButton} onClick={event => openFeedbackLesson(event, question)}>Passende Lektion öffnen</a>}
                    {lessonAlert("feedback", question)}
                    <div className={styles.actions}><button type="button" className={styles.button} onClick={nextQuestion}>{run.complete ? "Ergebnis ansehen" : "Nächste Frage"}</button></div>
                  </div>
                )}
              </>
            )}
            <CourseProgressNotice courseId={module.id} {...courseProgress} />
          </section>
          </details>
          <details id="quellen" className={`${styles.card} ${styles.supplement}`} open={sourcesOpen} onToggle={event => setSourcesOpen(event.currentTarget.open)}>
            <summary>Alle Quellen dieses Themenbereichs</summary>
          <section aria-labelledby="learning-sources">
            <h2 id="learning-sources" tabIndex={-1}>Quellen und weiterführende Informationen</h2>
            <LessonEvidence lesson={lesson} reviewedOn={module.reviewedOn} embedded />
            <p className={styles.muted}>Eigene Lerntexte und Übungsfragen zur Vertiefung deiner Ausbildung. Die verlinkten Quellen dienen zum Nachschlagen; verbindliche örtliche Vorgaben prüfst du vor der praktischen Anwendung.</p>
            <ul className={styles.sources}>{module.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}<span className={styles.externalLabel}> (öffnet einen neuen Tab)</span></a>{source.scope && <p>{source.scope}</p>}</li>)}</ul>
            <LessonPhotoSources photoMap={lessonPhotos} />
            <CoursePhotoSources media={media} breeds={module.id === "wissen-vertiefung-jagdhunderassen"} excludeSources={inlinePhotoSources} />
            {module.sourceReview && <details><summary>Welche Aussagen wurden gegengeprüft?</summary><p>{module.sourceReview.scope}</p>{module.sourceReview.lessons.map(review => <div key={review.lesson}><h3>{module.lessons.find(lesson => lesson.id.endsWith(`-${review.lesson}`))?.title || review.lesson}</h3><ul>{review.confirmedClaims.map(claim => <li key={claim}>{claim}</li>)}</ul>{review.standardOnly.length > 0 && <p>Beleggrenze: {review.standardOnly.join(" ")}</p>}</div>)}</details>}
            <p className={styles.muted}><Link href="/hilfe#wissensquellen">Wie wir Wissen und Quellen prüfen</Link></p>
          </section>
          </details>
    </LearningToolLayout>
  );
}

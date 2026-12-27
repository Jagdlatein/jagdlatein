import { quizSubcategory } from "../lib/quiz-subcategory";
import { answerOrder, newAnswerSeed } from "../lib/answer-order";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import LearningToolLayout from "./LearningToolLayout";
import AppIcon from "./AppIcon";
import PageMenu, { closePageMenu, openPageMenu } from "./PageMenu";
import MenuChoice from "./MenuChoice";
import useSelectionPageStart from "../hooks/useSelectionPageStart";
import { learningCategoryDetails } from "../lib/learning-categories";
import { REVIEW_STORAGE_KEY, readReviewHistory, recordReviewAnswer, clearReviewHistory, selectDailyReview, reviewMethodSources } from "../lib/daily-review";
import { unpackDailyReviewCatalog } from "../lib/daily-review-catalog";
import { reviewCardHref, reviewReadingParagraphs, requestDailyReviewQuestions } from "../lib/daily-review-reading";
import styles from "../styles/LearningExperience.module.css";

const browserAddress = () => {
  const location = typeof window === "undefined" ? null : window.location;
  return typeof location?.href === "string" ? location.href : typeof location?.pathname === "string" ? `${location.pathname}${location.search || ""}${location.hash || ""}` : null;
};
function reviewAddressMatches(router) {
  if (browserAddress() === null) return true;
  try {
    if (typeof router.asPath !== "string" || !router.asPath.startsWith("/") || router.asPath.startsWith("//")) return false;
    const route = new URL(router.asPath, "https://jagdlatein.invalid"), browser = new URL(browserAddress(), "https://jagdlatein.invalid");
    const identity = query => JSON.stringify(Object.keys(query).sort().map(key => [key, Array.isArray(query[key]) ? query[key] : [query[key]]]));
    const fromURL = Object.fromEntries([...new Set(route.searchParams.keys())].map(key => [key, route.searchParams.getAll(key)]));
    return route.pathname === "/lernen/fuenf-minuten" && browser.pathname === route.pathname && browser.search === route.search && browser.hash === route.hash
      && identity(router.query) === identity(fromURL);
  } catch { return false; }
}

export default function DailyReview({ pool: suppliedPool, catalog }) {
  const pool = useMemo(() => Array.isArray(suppliedPool) ? suppliedPool : unpackDailyReviewCatalog(catalog), [suppliedPool, catalog]);
  const router = useRouter(), ready = router.isReady === true;
  const available = learningCategoryDetails.filter(item => pool.some(question => question.category === item.slug));
  const requestedMode = router.query.modus, requestedCategory = router.query.kategorie;
  const mode = requestedMode === undefined ? "gemischt" : typeof requestedMode === "string" && ["gemischt", "faellig", "fehler"].includes(requestedMode) ? requestedMode : null;
  const category = requestedCategory === undefined ? "" : typeof requestedCategory === "string" && available.some(item => item.slug === requestedCategory) ? requestedCategory : null;
  const valid = ready && mode !== null && category !== null;
  const selectionKey = valid ? JSON.stringify([mode, category]) : null;
  // Recovery carries only the validated public selection, never incidental URL fields.
  const returnParams = new URLSearchParams();
  if (valid && mode !== "gemischt") returnParams.set("modus", mode);
  if (valid && category) returnParams.set("kategorie", category);
  const returnPath = `/lernen/fuenf-minuten${returnParams.size ? `?${returnParams}` : ""}`;
  const viewKey = JSON.stringify([ready, router.asPath, router.query, browserAddress()]);
  const view = useRef({ key: viewKey });
  if (view.current.key !== viewKey) view.current = { key: viewKey };
  const origin = view.current;
  const { focusSelection, cancelSelectionFocus } = useSelectionPageStart(origin, ready);
  const mounted = useRef(false), navigation = useRef(0), pending = useRef(null), content = useRef(null);
  const [working, setWorking] = useState(false), [navigationError, setNavigationError] = useState("");
  const currentSelection = useRef(selectionKey); currentSelection.current = selectionKey;
  const isViewCurrent = () => {
    // The ref is detached during the commit, before passive unmount cleanup.
    if (!mounted.current || typeof window !== "undefined" && content.current?.isConnected !== true || view.current !== origin) return false;
    const liveKey = JSON.stringify([router.isReady === true, router.asPath, router.query, browserAddress()]);
    if (liveKey !== viewKey || !reviewAddressMatches(router)) { view.current = { key: liveKey }; return false; }
    return true;
  };
  const isCurrent = () => valid && pending.current === null && isViewCurrent();
  function focusContent() {
    const target = content.current?.querySelector?.("#review-question-title") || content.current;
    focusSelection(target);
  }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; navigation.current++; pending.current = null; };
  }, []);
  useEffect(() => {
    if (pending.current && pending.current.origin !== origin) { pending.current = null; navigation.current++; setWorking(false); }
    setNavigationError("");
    if (!ready) return;
    if (!isViewCurrent()) return;
    if (!valid) { const timer = setTimeout(() => { if (isViewCurrent()) openPageMenu("review-selection"); }, 0); return () => clearTimeout(timer); }
    closePageMenu(); focusContent();
  }, [viewKey]);
  async function select(nextMode, nextCategory) {
    if (!ready || !isViewCurrent() || !["gemischt", "faellig", "fehler"].includes(nextMode) || typeof nextCategory !== "string" || nextCategory && !available.some(item => item.slug === nextCategory)) return;
    cancelSelectionFocus();
    setNavigationError("");
    const target = JSON.stringify([nextMode, nextCategory]);
    if (selectionKey === target && pending.current === null) { closePageMenu(); focusContent(); return; }
    const ticket = ++navigation.current; pending.current = { ticket, origin }; setWorking(true);
    const query = { ...router.query, modus: nextMode }; delete query.kategorie;
    if (nextCategory) query.kategorie = nextCategory;
    let waitForCommit = false;
    const ownsNavigation = () => navigation.current === ticket && pending.current?.ticket === ticket && isViewCurrent();
    function failed() {
      if (!ownsNavigation()) return;
      setNavigationError("Die Runde konnte nicht geöffnet werden. Bitte wähle sie erneut."); openPageMenu("review-selection");
    }
    try {
      const accepted = await router.push({ pathname: "/lernen/fuenf-minuten", query, hash: "review-question-title" }, undefined, { shallow: true, scroll: false });
      if (!ownsNavigation()) return;
      if (accepted === false) failed();
      else if (currentSelection.current === target) { closePageMenu(); focusContent(); }
      else waitForCommit = true;
    } catch (error) { if (!error?.cancelled) failed(); }
    // A raw route may commit before React renders it. Its next effect releases
    // the old pending operation; an old continuation must not repaint or focus it.
    finally { if (!waitForCommit && ownsNavigation()) { pending.current = null; setWorking(false); } }
  }
  return <LearningToolLayout title="Deine fünf Minuten Wissen" icon="book" category="pruefung-sprache" headingOnly>
    <PageMenu title="Kurze Runde" openInitially={ready && !valid} initialFocusId="review-selection">
      <section id="review-selection" tabIndex={-1}>
        <MenuChoice label="Runde" id="review-mode" value={mode || ""} disabled={!ready} aria-controls="review-content" onChange={event => select(event.target.value, category || "")}>
          {!mode && <option value="" disabled>Runde wählen</option>}<option value="gemischt">Gemischt</option><option value="faellig">Fällig</option><option value="fehler">Fehler</option>
        </MenuChoice>
        <MenuChoice label="Thema" id="review-category" value={category ?? "invalid"} disabled={!ready} aria-controls="review-content" onChange={event => select(mode || "gemischt", event.target.value)}>
          {category === null && <option value="invalid" disabled>Thema wählen</option>}<option value="">Alle</option>{available.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
        </MenuChoice>
        <ul className={styles.muted}>
          <li><strong>Gemischt</strong> verbindet Wiederholungen mit neuen Fragen.</li>
          <li><strong>Fällig</strong> zeigt nur Fragen, die jetzt wieder dran sind.</li>
          <li><strong>Fehler</strong> lässt dich die zuletzt falsch beantworteten Fragen sofort üben.</li>
        </ul>
        {navigationError && <p role="alert">{navigationError}</p>}
      </section>
    </PageMenu>
    <div id="review-content" ref={content} tabIndex={-1} aria-busy={working}>
      {valid ? <DailyReviewRound key={selectionKey} pool={pool} category={category} mode={mode} returnPath={returnPath} origin={origin} isCurrent={isCurrent} disabled={working} onMixed={() => select("gemischt", category)} /> : <p role={ready ? undefined : "status"}>{ready ? "Diese Auswahl ist nicht verfügbar. Wähle Runde und Thema unten im Menü." : "Deine Auswahl wird geladen …"}</p>}
    </div>
  </LearningToolLayout>;
}

function completedMistakes(round) {
  if (!round?.finished) return [];
  // Two questions can share a title or topic. Keep the original number throughout.
  return round.questions.flatMap((item, index) => {
    const chosen = round.selections[index];
    if (item.correct.includes(chosen)) return [];
    const category = learningCategoryDetails.find(entry => entry.slug === item.category)?.title;
    const topic = quizSubcategory(item, category) || category || item.courseTitle;
    const number = index + 1;
    return [{ item, chosen, number, topic, target: `review-mistake-${number}` }];
  });
}

function DailyReviewRound({ pool, category, mode, returnPath, origin, isCurrent, disabled, onMixed }) {
  const [round, setRound] = useState(null);
  const [load, setLoad] = useState({ phase: "loading", message: "", status: 0 });
  const current = useRef(null);
  const request = useRef(0);
  const controller = useRef(null);
  const pendingLoad = useRef(null), invalidatedLoad = useRef(null), scope = useRef(origin), answerSeed = useRef(0);
  if (scope.current !== origin) {
    scope.current = origin;
    if (pendingLoad.current) {
      // The same category can survive raw-URL/history changes. Invalidate before cleanup.
      ++request.current; invalidatedLoad.current = pendingLoad.current; pendingLoad.current = null;
      if (controller.current === invalidatedLoad.current.abort) controller.current = null;
    }
  }
  const mounted = useRef(false);
  const heading = useRef(null), context = useRef(null), verdict = useRef(null);
  const review = useRef(null);
  const [notice, setNotice] = useState("");
  const renderedRequest = request.current;
  const canAct = () => mounted.current && isCurrent() && request.current === renderedRequest;
  async function start(initial = false, explicitQuestions = null, replacePending = false) {
    if (!mounted.current || !initial && !canAct()) return;
    if (pendingLoad.current && !initial && !replacePending) return;
    const version = ++request.current;
    controller.current?.abort(); controller.current = null; pendingLoad.current = null;
    const preserveCompletion = explicitQuestions !== null;
    if (!preserveCompletion) { current.current = null; setRound(null); }
    setLoad({ phase: preserveCompletion ? "repeating" : "loading", message: "", status: 0 });
    // Selection and reasons are computed locally. Only the selected IDs leave the device.
    const selectedQuestions = explicitQuestions || selectDailyReview(pool, readReviewHistory(), { category, mode, count: 8 });
    if (!selectedQuestions.length) {
      const next = { questions: [], index: 0, selected: null, selections: [], score: 0, finished: false };
      current.current = next; setRound(next); setLoad({ phase: "ready", message: "", status: 0 });
      return;
    }
    const abort = new AbortController(); controller.current = abort;
    const operation = { version, origin, abort }; pendingLoad.current = operation;
    const ownsRequest = () => mounted.current && request.current === version && pendingLoad.current === operation;
    const ownsView = () => ownsRequest() && scope.current === origin && isCurrent();
    const canCommit = () => ownsView() && !abort.signal.aborted;
    let responseStatus = 0;
    try {
      const { response, body } = await requestDailyReviewQuestions(selectedQuestions.map(question => question.id), abort);
      responseStatus = response.status;
      if (!response.ok) throw new Error(typeof body?.message === "string" ? body.message : "Deine Fragen konnten nicht geladen werden.");
      const details = Array.isArray(body?.questions) ? new Map(body.questions.map(question => [question?.id, question])) : null;
      if (!details || details.size !== selectedQuestions.length || body.questions.length !== selectedQuestions.length || selectedQuestions.some(item => {
        const question = details.get(item.id);
        return !question || question.category !== item.category || typeof question.q !== "string" || !Array.isArray(question.answers) || question.answers.length !== 4 ||
          question.answers.some(answer => !answer || typeof answer.id !== "string" || typeof answer.text !== "string") || new Set(question.answers.map(answer => answer.id)).size !== 4 ||
          !Array.isArray(question.correct) || !question.correct.length || question.correct.some(id => !question.answers.some(answer => answer.id === id)) ||
          typeof question.explain !== "string" || typeof question.courseTitle !== "string" || !Array.isArray(question.sources) ||
          question.reading != null && !reviewReadingParagraphs(question.reading) ||
          typeof question.href !== "string" || !question.href.startsWith("/kurse/");
      })) throw new Error("Die Fragenauswahl konnte nicht vollständig geladen werden. Bitte erneut versuchen.");
      if (!canCommit()) return;
      const seed = newAnswerSeed(answerSeed.current); answerSeed.current = seed;
      const questions = selectedQuestions.map(item => {
        const question = details.get(item.id);
        return { ...question, answers: answerOrder(question.answers, question.id, seed).map(index => question.answers[index]), reason: item.reason };
      });
      const next = { questions, index: 0, selected: null, selections: [], score: 0, finished: false };
      current.current = next; setRound(next); setLoad({ phase: "ready", message: "", status: 0 });
    } catch (failure) {
      if (ownsView() && (!abort.signal.aborted || failure.code === "REVIEW_TIMEOUT")) {
        if (!preserveCompletion) { current.current = null; setRound(null); }
        setLoad({ phase: preserveCompletion ? "repeat-error" : "error", message: failure.message || "Deine Fragen konnten nicht geladen werden.", status: failure.responseStatus || responseStatus });
      }
    } finally {
      if (controller.current === abort) controller.current = null;
      if (ownsRequest()) {
        pendingLoad.current = null;
        if (scope.current !== origin || !isCurrent()) setLoad({ phase: preserveCompletion ? "ready" : "error", message: preserveCompletion ? "" : "Die Auswahl hat sich geändert. Bitte die Fragen erneut laden.", status: 0 });
      }
    }
  }
  function repeatMistakes() {
    if (!canAct() || pendingLoad.current || !round?.finished || current.current !== round) return;
    const available = new Map(pool.filter(item => !category || item.category === category).map(item => [item.id, item]));
    const selected = round.questions.filter((item, index) => !item.correct.includes(round.selections[index]));
    if (!selected.length || selected.length > 8 || new Set(selected.map(item => item.id)).size !== selected.length || selected.some(item => available.get(item.id)?.category !== item.category)) return;
    void start(false, selected.map(item => ({ id: item.id, category: item.category, reason: "Fehler dieser Runde" })));
  }
  useEffect(() => {
    const old = invalidatedLoad.current; invalidatedLoad.current = null;
    if (!old) return;
    old.abort.abort();
    if (!pendingLoad.current) setLoad({ phase: current.current?.finished ? "ready" : "error", message: current.current?.finished ? "" : "Die Auswahl hat sich geändert. Bitte die Fragen erneut laden.", status: 0 });
  }, [origin]);
  useEffect(() => {
    mounted.current = true; start(true);
    function historyRemoved(event) {
      if (!mounted.current) return;
      if (event.type === "storage") {
        if (event.newValue !== null || event.key !== null && event.key !== REVIEW_STORAGE_KEY) return;
        try { if (event.storageArea && event.storageArea !== window.localStorage) return; }
        catch { return; }
      }
      // Invalidate old handlers and pending responses before React repaints.
      ++request.current; controller.current?.abort(); controller.current = null; pendingLoad.current = null;
      invalidatedLoad.current?.abort.abort(); invalidatedLoad.current = null;
      current.current = null; setRound(null); setNotice("");
      setLoad({ phase: "cleared", message: "", status: 0 });
    }
    const browser = typeof window === "undefined" ? null : window;
    browser?.addEventListener?.("storage", historyRemoved);
    browser?.addEventListener?.("jagdlatein-account-deleted", historyRemoved);
    return () => {
      mounted.current = false; ++request.current; controller.current?.abort(); pendingLoad.current = null; invalidatedLoad.current?.abort.abort(); current.current = null;
      browser?.removeEventListener?.("storage", historyRemoved);
      browser?.removeEventListener?.("jagdlatein-account-deleted", historyRemoved);
    };
  }, []);
  useEffect(() => {
    if (!round || current.current !== round) return;
    heading.current?.focus({ preventScroll: true });
    (context.current || heading.current)?.scrollIntoView?.({ block: "start", behavior: "auto" });
  }, [round?.index, round?.finished, round?.questions]);
  useEffect(() => {
    if (round && round.selected !== null && current.current === round) verdict.current?.scrollIntoView?.({ block: "nearest" });
  }, [round?.selected]);
  function choose(id) {
    if (!canAct() || !round || current.current !== round || round.finished || round.selected !== null) return;
    const question = round.questions[round.index];
    if (!question.answers.some(answer => answer.id === id)) return;
    const correct = question.correct.includes(id);
    const next = { ...round, selected: id, selections: [...round.selections, id], score: round.score + (correct ? 1 : 0) };
    current.current = next; setRound(next);
    if (!recordReviewAnswer(question.id, correct)) setNotice("Du kannst weiterüben. Dieser Browser speichert die Wiederholungen gerade nicht.");
  }
  function advance() {
    if (!canAct() || !round || current.current !== round || round.finished || round.selected === null) return;
    const next = round.index + 1 === round.questions.length ? { ...round, finished: true } : { ...round, index: round.index + 1, selected: null };
    current.current = next; setRound(next);
  }
  const question = round?.questions[round.index];
  const answered = !!question && round.selected !== null;
  const questionCategory = learningCategoryDetails.find(item => item.slug === question?.category)?.title;
  const subcategory = quizSubcategory(question, questionCategory);
  const mistakes = completedMistakes(round);
  const sourceQuestions = round?.finished ? mistakes.map(step => step.item) : question && round.selected !== null ? [question] : [];
  const showOverview = mistakes.length > 1;
  const jumpsDisabled = disabled || load.phase === "repeating";
  function jumpToMistake(id) {
    const allowed = () => !jumpsDisabled && showOverview && canAct() && !pendingLoad.current && current.current === round
      && review.current?.isConnected && !review.current.closest('[inert], [aria-hidden="true"]');
    if (!allowed()) return;
    const target = review.current.querySelector(`#${id}`);
    if (!target?.isConnected) return;
    target.focus({ preventScroll: true });
    if (allowed() && target.ownerDocument.activeElement === target) target.scrollIntoView?.({ block: "start" });
  }
  return <>
    {load.phase === "cleared" ? <section className={styles.panel}>
      <h2 id="review-question-title" tabIndex={-1} ref={heading}>Die vorherige Runde wurde geschlossen</h2>
      <p>Der Wiederholungsverlauf oder dein Konto wurde an anderer Stelle geändert. Starte bei Bedarf eine neue Runde.</p>
      <button type="button" className={styles.primary} disabled={disabled} onClick={() => { if (!pendingLoad.current) void start(); }}>Neue kurze Runde</button>
    </section> : load.phase === "error" ? <section className={styles.panel} role="alert"><p>{load.message}</p>{load.status === 401 ? <Link href={`/login?next=${encodeURIComponent(returnPath)}`}>Zum Jagdlatein-Konto</Link> : load.status === 403 ? <Link href={`/preise?next=${encodeURIComponent(returnPath)}`}>Zugang ansehen</Link> : <button type="button" className={styles.primary} disabled={disabled} onClick={() => { if (!pendingLoad.current) void start(); }}>Erneut versuchen</button>}</section> : !round ? <p role="status">Deine Fragen werden geladen …</p> : round.finished ? <section className={styles.panel}>
      <h2 id="review-question-title" tabIndex={-1} ref={heading}>Deine Runde ist abgeschlossen</h2><p>{round.score} von {round.questions.length} richtig.</p>
      {load.phase === "repeating" && <p role="status">Die Fehler dieser Runde werden erneut geladen …</p>}
      {load.phase === "repeat-error" && <div role="alert"><p>{load.message}</p>{load.status === 401 ? <Link href={`/login?next=${encodeURIComponent(returnPath)}`}>Zum Jagdlatein-Konto</Link> : load.status === 403 ? <Link href={`/preise?next=${encodeURIComponent(returnPath)}`}>Zugang ansehen</Link> : null}</div>}
      <div className={styles.actions}>
        {mistakes.length > 0 && <button type="button" className={styles.primary} disabled={disabled || load.phase === "repeating"} onClick={repeatMistakes}>Diese Fehler üben</button>}
        <button type="button" className={mistakes.length ? styles.secondary : styles.primary} disabled={disabled || load.phase === "repeating"} onClick={() => { if (!pendingLoad.current && current.current === round && round.finished) void start(); }}>Neue kurze Runde</button>
      </div>
      {mistakes.length > 0 ? <section ref={review} aria-labelledby="review-mistakes-title">
        <h3 id="review-mistakes-title" className={styles.mistakeTarget} tabIndex={showOverview ? -1 : undefined}>Fehler nachlesen</h3>
        {showOverview && <nav aria-label="Fehlerübersicht" className={styles.mistakeIndex}>
          {mistakes.map(({ item, number, topic, target }) => <button type="button" key={item.id}
            aria-controls={target} aria-label={`Frage ${number} · ${topic} · ${item.q}`} title={item.q}
            disabled={jumpsDisabled} onClick={() => jumpToMistake(target)}>
            <span><AppIcon name={item.category} size={19} />Frage {number}</span>
            <strong>{topic}</strong>
          </button>)}
        </nav>}
        {mistakes.map(({ item, chosen, number, topic, target }, position) => {
          const next = mistakes[position + 1];
          const correctAnswers = item.answers.filter(answer => item.correct.includes(answer.id));
          const cards = !disabled && load.phase !== "repeating" && reviewCardHref(item);
          const cardLabel = cards && (item.cardCount === 1 ? "1 Lernkarte" : `${item.cardCount} Lernkarten`);
          return <article key={item.id} className={styles.reviewReading}>
            <h4 id={target} className={styles.mistakeTarget} tabIndex={showOverview ? -1 : undefined}>
              {showOverview && <span>Frage {number} · {topic}</span>}
              {item.q}
            </h4>
            <p><strong>Deine Antwort:</strong> {item.answers.find(answer => answer.id === chosen)?.text}</p>
            <p><strong>{correctAnswers.length === 1 ? "Richtige Antwort:" : "Richtige Antworten:"}</strong> {correctAnswers.map(answer => answer.text).join(" · ")}</p>
            <p>{item.explain}</p>
            {cards && <Link className={styles.reviewCards} prefetch={false} href={cards}
              aria-label={`${cardLabel} zur Lektion ${item.reading?.title || item.courseTitle}`}>
              <AppIcon name="cards" size={21} /><span>{cardLabel} zur Lektion</span>
            </Link>}
            {item.reading && <section aria-labelledby={`finished-reading-${item.id}`}><h4 id={`finished-reading-${item.id}`}>Wissen dazu</h4>{renderReviewReading(item.reading)}</section>}
            <Link href={item.href}>In „{item.courseTitle}“ weiterlesen</Link>
            {showOverview && <div className={styles.mistakeSteps}>
              <button type="button" disabled={jumpsDisabled} aria-controls="review-mistakes-title"
                onClick={() => jumpToMistake("review-mistakes-title")}>
                <AppIcon name="arrow-right" size={18} style={{ transform: "rotate(-90deg)" }} />Übersicht
              </button>
              {next && <button type="button" disabled={jumpsDisabled} aria-controls={next.target}
                onClick={() => jumpToMistake(next.target)}>
                Nächster Fehler<AppIcon name="arrow-right" size={18} />
              </button>}
            </div>}
          </article>;
        })}
      </section> : <p>Alle Antworten dieser Runde sind richtig.</p>}
    </section> : question ? <section className={styles.panel}>
      <p id="review-question-context" ref={context} className={`${styles.eyebrow} ${styles.reviewContext}`}>{question.reason}{questionCategory ? ` · ${questionCategory}` : ""}{subcategory && <span data-quiz-subcategory=""> › {subcategory}</span>} · Frage {round.index + 1} von {round.questions.length}</p>
      <h2 id="review-question-title" ref={heading} tabIndex={-1} aria-describedby="review-question-context">{question.q}</h2>
      {round.index === 0 && !answered && <p className={styles.muted}>Wähle eine Antwort. Es gibt kein Zeitlimit.</p>}
      <div className={`${styles.choices} ${styles.reviewChoices}`} role="group" aria-labelledby="review-question-title">{question.answers.map(answer => {
        const right = answered && question.correct.includes(answer.id);
        const chosen = round.selected === answer.id;
        return <button type="button" key={answer.id} className={`${styles.choice} ${right ? styles.correct : chosen ? styles.wrong : ""}`} disabled={disabled || answered} aria-pressed={chosen} onClick={() => choose(answer.id)}>
          {answer.text}
          {right && <span>{chosen ? "Richtig gewählt" : "Richtige Antwort"}</span>}
          {chosen && !right && <span>Deine Antwort · falsch</span>}
        </button>;
      })}</div>
      {answered && <div className={styles.feedback}>
        <div role="status">
          <h3 ref={verdict} className={styles.reviewVerdict}>{question.correct.includes(round.selected) ? "Richtig" : "Noch einmal nachlesen"}</h3>
          {!question.correct.includes(round.selected) && <p className={styles.reviewAnnouncement}>
            {question.correct.length === 1 ? "Richtige Antwort" : "Richtige Antworten"} – {question.answers.filter(answer => question.correct.includes(answer.id)).map(answer => answer.text).join(" · ")}
          </p>}
          <p>{question.explain}</p>
        </div>
        <button type="button" className={styles.primary} disabled={disabled} onClick={advance}>{round.index + 1 === round.questions.length ? "Runde abschließen" : "Nächste Frage"}</button>
        {question.reading && <section className={styles.reviewReading} aria-labelledby={`reading-${question.id}`}><h3 id={`reading-${question.id}`}>Wissen dazu</h3>{renderReviewReading(question.reading)}</section>}
        <Link className={styles.reviewLessonLink} href={question.href}>In „{question.courseTitle}“ weiterlesen</Link>
      </div>}
    </section> : <section className={styles.panel}>
      <h2 id="review-question-title" ref={heading} tabIndex={-1}>{learningCategoryDetails.find(item => item.slug === category)?.title || "Alle Themen"}</h2>
      <p>{mode === "faellig" ? "Auf diesem Gerät sind für dieses Thema gerade keine Fragen fällig." : mode === "fehler" ? "Auf diesem Gerät gibt es für dieses Thema gerade keine offenen Fehler." : "Für dieses Thema sind noch keine Fragen in der kurzen Runde verfügbar. Wähle im Menü ein anderes Thema."}</p>
      {mode !== "gemischt" && <button type="button" className={styles.primary} disabled={disabled} onClick={() => {
        if (canAct() && current.current === round) void onMixed();
      }}>Gemischt üben</button>}
    </section>}
    {notice && <p role="status">{notice}</p>}
    <details className={styles.panel}><summary>Wie die Wiederholung funktioniert</summary>
      <p>In jeder Runde übst du mit bis zu acht Fragen aus den ausführlichen Kursen. Fünf Minuten sind ein Richtwert. Du bestimmst das Tempo.</p>
      <p>Auf diesem Gerät kommen fällige Fehler und Wiederholungen zuerst. «Gemischt» ergänzt bei Bedarf neue Fragen aus wechselnden Bereichen oder Fragen, die erst später fällig sind. «Fällig» füllt die Runde nicht auf. Mit «Fehler» kannst du nur zuletzt falsch beantwortete Fragen üben, auch früher als geplant.</p>
      <ul>
        <li><strong>Falsch beantwortet</strong> – die Frage ist nach zehn Minuten wieder fällig.</li>
        <li><strong>Richtig beantwortet</strong> – die Abstände wachsen auf 1, 3, 7, 14 und 30 Tage.</li>
      </ul>
      <p>Das ist eine einfache Lernhilfe, kein wissenschaftlich optimaler Zeitplan.</p>
      <p>Deine Antworten in den ausführlichen Kursen und ihren Quizfragen zählen ab jetzt mit. Frühere Antworten werden nicht nachträglich übernommen.</p>
      <p>Gespeichert werden nur Fragenkennungen, Antwortzählungen, Fehlerzahl, Zeitpunkt und nächste Wiederholung auf diesem Gerät. Kein gewählter Antworttext und keine E-Mail-Adresse. Der Verlauf wird nicht ins Konto übertragen und beim Logout oder der Kontolöschung auf diesem Gerät entfernt.</p>
      <p>Zum Laden der Runde werden nur die Kennungen der bis zu acht ausgewählten Fragen übermittelt. Dein Verlauf und deine gewählten Antworten bleiben auf dem Gerät.</p>
      <ul>{reviewMethodSources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a><p>{source.supports}</p></li>)}</ul>
      <button type="button" className={styles.secondary} disabled={disabled} onClick={() => { if (!canAct()) return; if (clearReviewHistory()) { setNotice("Lokalen Wiederholungsverlauf entfernt."); start(false, null, true); } else setNotice("Der lokale Verlauf konnte nicht entfernt werden. Bitte die Browserdaten dieser App löschen."); }}>Wiederholungsverlauf entfernen</button>
    </details>
    {sourceQuestions.length > 0 && <details key={round.finished ? "finished-sources" : `question-sources-${question.id}`} className={styles.panel}><summary>{round.finished ? "Quellen zu den nachgelesenen Fragen" : "Quellen zur beantworteten Frage"}</summary>
      {sourceQuestions.map(item => <section key={item.id}><h3>{item.q}</h3><p>{item.sourceScope === "lesson" ? "Quellen zur passenden Lektion" : "Quellen der Lerneinheit"}</p><ul>{item.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label || source.title}</a></li>)}</ul></section>)}
    </details>}
  </>;
}

function renderReviewReading(reading) {
  const paragraphs = reviewReadingParagraphs(reading);
  if (!paragraphs) return null;
  return <><p><strong>{reading.title}</strong></p>{paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
    {reading.takeaway && <p><strong>Merke dir:</strong> {reading.takeaway}</p>}
    {reading.exercise && <p><strong>Zum Nachdenken:</strong> {reading.exercise}</p>}
  </>;
}

import { answerOrder, newAnswerSeed } from "../lib/answer-order";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AppIcon from "./AppIcon";
import SoundSpectrogram from "./SoundSpectrogram";
import { SoundCredit, SoundPlayer } from "./AnimalSoundPlayer";
export { SoundPlayer } from "./AnimalSoundPlayer";
import LearningToolLayout from "./LearningToolLayout";
import { animalSounds, animalSoundById, shuffledSoundIds, soundFeedback } from "../lib/animal-sounds";
import { filterAnimalSounds, soundGroups, soundRound, SOUND_PAGE_SIZE, SOUND_ROUND_SIZE } from "../lib/animal-sound-learning";
import { animalSoundAddressKey } from "../lib/animal-sound-navigation";
import experienceStyles from "../styles/LearningExperience.module.css";
import styles from "../styles/AnimalSounds.module.css";

function visibleResult(node) {
  return node?.isConnected && !node.closest('[inert], [hidden], [aria-hidden="true"], details:not([open])')
    && !node.ownerDocument.querySelector("[data-single-menu-view]");
}

function RecordingSources({ sound }) {
  return <details className={styles.recordingSources}>
    <summary>Quellen und Aufnahme</summary>
    <SoundCredit sound={sound} />
    <a className={styles.sourceLink} href={sound.factsUrl} target="_blank" rel="noreferrer">{sound.factsTitle}</a>
  </details>;
}

// A short phone viewport can leave the new heading or its next action behind
// the fixed navigation. Keep a readable position if both are already visible.
function revealStep(heading, control) {
  const rect = heading.getBoundingClientRect();
  if (rect.bottom <= rect.top) return;
  const viewport = window.visualViewport;
  const top = Math.max(0, viewport?.offsetTop || 0);
  let bottom = Math.min(window.innerHeight, top + (viewport?.height || window.innerHeight));
  const dock = heading.ownerDocument.querySelector('nav[aria-label="Seitennavigation"]')?.getBoundingClientRect();
  if (dock?.top > top && dock.bottom > dock.top && !(dock.right <= rect.left || dock.left >= rect.right)) {
    bottom = Math.min(bottom, dock.top);
  }
  if (bottom > top && (rect.top < top || rect.bottom > bottom || control?.getBoundingClientRect().bottom > bottom)) {
    heading.scrollIntoView?.({ block: "start", behavior: "instant" });
  }
}

export default function AnimalSounds() {
  const router = useRouter();
  const [mode, setMode] = useState("library");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [page, setPage] = useState(1);
  const [roundSize, setRoundSize] = useState(String(SOUND_ROUND_SIZE));
  const [order, setOrder] = useState(animalSounds.map(sound => sound.id));
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [heard, setHeard] = useState(false);
  const [results, setResults] = useState([]);
  const [finished, setFinished] = useState(false);
  const [answerSeed, setAnswerSeed] = useState(0);
  const [review, setReview] = useState({});
  const reviewRef = useRef(review);
  const reviewButton = useRef(null);
  const resultHeading = useRef(null);
  const questionHeading = useRef(null);
  const feedbackHeading = useRef(null);
  const playing = useRef(null);
  const mounted = useRef(false);
  const key = animalSoundAddressKey(router);
  const active = useRef({ key });
  if (active.current.key !== key) active.current = { key };
  const origin = active.current;
  const filters = useRef(null);
  filters.current = { search, group, page, roundSize };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; playing.current?.pause(); }; }, []);
  useEffect(() => {
    const id = typeof router.query.stimme === "string" ? router.query.stimme : "";
    const linked = Object.hasOwn(animalSoundById, id) ? animalSoundById[id] : null;
    if (!linked || !currentView()) return;
    playing.current?.pause();
    quizGuard.current.generation += 1;
    setMode("library"); setGroup("all"); setSearch(linked.name); setPage(1);
  }, [router.isReady, router.query.stimme]);
  // Native double clicks and callbacks from an older question must not count
  // an answer twice or advance a newly restarted round.
  const quizGuard = useRef({ generation: 0, index: 0, answered: false, heard: false });
  const generation = quizGuard.current.generation;
  const playerIdentity = useRef(null);
  if (!playerIdentity.current || playerIdentity.current.origin !== origin || playerIdentity.current.generation !== generation || playerIdentity.current.index !== index || playerIdentity.current.mode !== mode) {
    playerIdentity.current = { origin, generation, index, mode };
  }
  const playerScope = playerIdentity.current;
  const openId = finished && review.scope === playerScope ? review.id : null;
  useEffect(() => {
    if (mode !== "quiz" || finished) return;
    const ref = answer === null ? questionHeading : feedbackHeading;
    const heading = ref.current;
    const live = () => ref.current === heading && currentView() && playerIdentity.current === playerScope &&
      quizGuard.current.index === index && quizGuard.current.answered === (answer !== null) && visibleResult(heading);
    if (!live()) return;
    heading.focus({ preventScroll: true });
    if (!live() || heading.ownerDocument.activeElement !== heading) return;
    revealStep(heading, heading.parentElement.querySelector(answer === null ? "audio" : "[data-sound-next]"));
  }, [mode, finished, generation, index, answer]);
  useEffect(() => {
    const heading = resultHeading.current;
    if (!finished || !currentReview() || !visibleResult(heading)) return;
    heading.focus({ preventScroll: true });
    if (resultHeading.current !== heading || heading.ownerDocument.activeElement !== heading ||
        !currentReview() || !visibleResult(heading)) return;
    heading.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [finished]);
  useEffect(() => {
    // Closing an earlier row can move the new player above the phone viewport.
    const button = reviewButton.current;
    if (openId && currentReview() && visibleResult(button)) button.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [openId]);
  const sound = animalSoundById[order[index]];
  const mistakes = results.filter(result => !result.correct).map(result => result.id);
  const correct = results.filter(result => result.correct).length;
  const filtered = filterAnimalSounds({ query: search, group });
  const pages = Math.max(1, Math.ceil(filtered.length / SOUND_PAGE_SIZE));
  const shownPage = Math.min(page, pages);
  const visible = filtered.slice((shownPage - 1) * SOUND_PAGE_SIZE, shownPage * SOUND_PAGE_SIZE);
  const roundCount = roundSize === "all" ? filtered.length : Math.min(SOUND_ROUND_SIZE, filtered.length);

  function currentView() {
    if (!mounted.current || active.current !== origin) return false;
    if (animalSoundAddressKey(router) !== key) { active.current = { key: null }; return false; }
    return router.isReady === true && quizGuard.current.generation === generation;
  }

  function changeFilters(fields, pause = true) {
    if (!currentView()) return;
    if (pause) pauseAudio();
    const next = { ...filters.current, ...fields };
    filters.current = next;
    setSearch(next.search); setGroup(next.group); setPage(next.page); setRoundSize(next.roundSize);
  }

  function pauseAudio() {
    if (playing.current) playing.current.pause();
    playing.current = null;
  }

  function playAudio(event, quiz = false) {
    if (!currentView() || quiz && quizGuard.current.index !== index) {
      event.currentTarget.pause?.();
      return;
    }
    if (playing.current && playing.current !== event.currentTarget) playing.current.pause();
    playing.current = event.currentTarget;
    if (quiz) { quizGuard.current.heard = true; setHeard(true); }
  }

  function startQuiz(ids, repeat = false) {
    if (!currentView()) return;
    const selected = filters.current;
    const pool = ids || filterAnimalSounds({ query: selected.search, group: selected.group });
    const nextOrder = repeat ? shuffledSoundIds(pool) : soundRound(pool, selected.roundSize === "all" ? "all" : SOUND_ROUND_SIZE);
    if (!nextOrder.length) return;
    setAnswerSeed(seed => newAnswerSeed(seed));
    pauseAudio();
    quizGuard.current = { generation: quizGuard.current.generation + 1, index: 0, answered: false, heard: false };
    setOrder(nextOrder);
    setIndex(0);
    setAnswer(null);
    setHeard(false);
    setResults([]);
    setFinished(false);
    setMode("quiz");
  }

  function submitAnswer(id) {
    if (!currentView()) return;
    const guard = quizGuard.current;
    if (guard.generation !== generation || guard.index !== index || guard.answered || !sound || (id && (!guard.heard || !sound.options.includes(id)))) return;
    guard.answered = true;
    setAnswer(id || "skipped");
    setResults(current => [...current, { id: sound.id, selected: id, correct: id === sound.id }]);
  }

  function nextSound() {
    if (!currentView()) return;
    const guard = quizGuard.current;
    if (guard.generation !== generation || guard.index !== index || !guard.answered) return;
    guard.index = index + 1;
    guard.answered = false;
    guard.heard = false;
    pauseAudio();
    if (index + 1 === order.length) setFinished(true);
    else { setIndex(index + 1); setAnswer(null); setHeard(false); }
  }

  function openLibrary() {
    if (!currentView() || mode === "library") return;
    pauseAudio();
    quizGuard.current.generation += 1;
    setMode("library");
  }

  function currentReview() {
    return finished && mode === "quiz" && currentView() && quizGuard.current.index === order.length && reviewRef.current === review;
  }

  function changeReview(result, listenId) {
    if (!currentReview() || !visibleResult(resultHeading.current) || result.correct || !results.includes(result)) return;
    const comparing = listenId !== undefined;
    if (comparing && (openId !== result.id || listenId === review.listenId ||
        (listenId !== result.id && listenId !== result.selected))) return;
    // Retire the old player synchronously, even on a quick A → B → A change.
    const next = !comparing && openId === result.id ? {} :
      { scope: playerScope, id: result.id, listenId: listenId || result.id };
    reviewRef.current = next;
    pauseAudio();
    setReview(next);
  }

  function resultRow(result) {
    const item = animalSoundById[result.id];
    if (result.correct) return <li key={item.id} className={styles.recognised}>
      <strong>{item.name}</strong><span>Erkannt</span>
    </li>;
    const choice = result.selected ? animalSoundById[result.selected] : null;
    const open = openId === item.id;
    const recording = open ? animalSoundById[review.listenId] : null;
    const id = `sound-review-${item.id}`;
    return <li key={item.id} className={styles.reviewRow}>
      <button type="button" ref={open ? reviewButton : null} data-sound-review={item.id} aria-expanded={open}
        className={styles.reviewToggle} aria-controls={open ? id : undefined} onClick={() => changeReview(result)}>
        <span><strong>{item.name}</strong><small>{choice ? `Deine Wahl · ${choice.name}` : "Übersprungen"}</small></span>
        <span className={styles.reviewLabel}><AppIcon name={open ? "arrow-left" : "sound"} size={18} />{open ? "Schliessen" : "Noch einmal hören"}</span>
      </button>
      {open && <div className={styles.reviewPanel} data-sound-review-panel={item.id} id={id} role="region" aria-label={`Hörvergleich für ${item.name}`}>
        {choice && <div className={styles.compare} role="group" aria-label="Aufnahmen vergleichen">
          {[item, choice].map(voice => <button type="button" key={voice.id} data-review-listen={voice.id}
            aria-pressed={voice === recording} onClick={() => changeReview(result, voice.id)}>
            <small>{voice === item ? "Lösung" : "Deine Wahl"}</small>{voice.name}
          </button>)}
        </div>}
        <div className={styles.listenFor} aria-live="polite">
          <strong>{recording.name} · {recording.call}</strong><p>{recording.cue}</p>
        </div>
        <SoundPlayer key={recording.id} sound={recording} label={`${recording.name} abspielen`} scope={review}
          showSpectrogram={false} showCredit={false} isCurrent={currentReview}
          onPlay={event => { if (currentReview()) playAudio(event); else event.currentTarget.pause?.(); }} />
        <h3>Gesucht war {item.name}</h3>
        <p>{item.explanation}</p>
        <p>{item.confusion}</p>
        <Link className={styles.reviewLink} href={item.lessonUrl} prefetch={false}>
          {item.lessonUrl.startsWith("/wildkunde/") ? "Artenporträt öffnen" : "Zur passenden Lerneinheit"}<AppIcon name="arrow-right" size={18} />
        </Link>
        <details><summary>Quellen und Aufnahmen</summary>
          {(choice ? [item, choice] : [item]).map(voice => <div key={voice.id}>
            <strong>{voice.name}</strong>
            <SoundCredit sound={voice} />
            <a className={styles.sourceLink} href={voice.factsUrl} target="_blank" rel="noreferrer">{voice.factsTitle}</a>
          </div>)}
        </details>
      </div>}
    </li>;
  }

  return <LearningToolLayout title="Tierstimmen entdecken" description="Höre echte Originalaufnahmen aus der Natur, entdecke typische Hörmerkmale und übe im erklärten Hörquiz." icon="sound" category="wildkunde" stats={[{ value: animalSounds.length, label: "Originalaufnahmen" }, { value: "immer", label: "erklärte Antworten" }, { value: "ohne", label: "Zeitdruck" }]}>
      <div className={experienceStyles.modeButtons} aria-label="Lernmodus">
        <button type="button" aria-pressed={mode === "library"} onClick={openLibrary}>Stimmen entdecken</button>
        <button type="button" aria-pressed={mode === "quiz"} disabled={!filtered.length} onClick={() => { if (mode !== "quiz") startQuiz(); }}>Hörquiz starten</button>
      </div>

      {mode === "library" ? <>
        <section className={styles.strategy} aria-labelledby="hearing-strategy">
          <h2 id="hearing-strategy">So hörst du genauer hin</h2>
          <ol><li><strong>Klang:</strong> tief oder hoch, weich oder rau?</li><li><strong>Rhythmus:</strong> einzelne Rufe, Rufgruppen oder längere Strophen?</li><li><strong>Zusammenhang:</strong> Welche anderen Stimmen sind im Hintergrund zu hören?</li></ol>
          <p>Eine Aufnahme zeigt einen Ausschnitt aus dem Repertoire. Ähnliche Arten, Nachahmung und Nebengeräusche können täuschen. Im Revier ergänzen Sichtbeobachtung, Lebensraum und Verhalten das Hören. Spiele die Aufnahmen zum Lernen zu Hause ab; vermeide es, Wildtiere draußen durch Wiedergabe zu stören.</p>
        </section>
        <div className={styles.libraryHeading}><h2>Deine Stimmenbibliothek</h2><label htmlFor="sound-search">Stimme suchen<input id="sound-search" type="search" value={search} onChange={event => changeFilters({ search: event.target.value, page: 1 })} placeholder="Zum Beispiel Rehwild, Graugans oder Bellen" /></label></div>
        <div className={experienceStyles.toolbar}><label className={experienceStyles.field}>Artengruppe<select id="sound-group" value={group} onChange={event => changeFilters({ group: event.target.value, page: 1 })}>{soundGroups.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className={experienceStyles.field}>Länge der Hörrunde<select id="sound-round-size" value={roundSize} onChange={event => changeFilters({ roundSize: event.target.value }, false)}><option value="10">Bis zu zehn Stimmen</option><option value="all">Alle gefundenen Stimmen</option></select></label><button className={experienceStyles.secondary} type="button" onClick={() => changeFilters({ search: "", group: "all", page: 1 })}>Filter zurücksetzen</button></div>
        <p className={experienceStyles.muted} role="status">{filtered.length} von {animalSounds.length} Originalaufnahmen · Die Hörrunde verwendet deine Auswahl.</p>
        <div className={styles.library}>{visible.map(item => <article key={item.id} className={styles.soundCard}>
          <div className={styles.cardHeading}><span className={styles.speciesIcon}><AppIcon name={item.group === "Säugetiere" ? "deer" : "sound"} size={27} /></span><div><h3>{item.name}</h3><p><i>{item.scientificName}</i> · {item.call}</p></div></div>
          <SoundPlayer sound={item} label={`${item.name}: ${item.call} abspielen`} onPlay={event => playAudio(event)} scope={playerScope} isCurrent={currentView} showCredit={false} />
          <div className={styles.cue}><strong>Darauf hörst du</strong><p>{item.cue}</p></div>
          <p>{item.context}</p>
          <details><summary>Ähnliche Stimmen und Grenzen der Bestimmung</summary><p>{item.confusion}</p></details>
          {item.speciesSlug && <div className={experienceStyles.actions}><Link className={experienceStyles.secondary} href={`/wildkunde/${item.speciesSlug}`}>Artenporträt öffnen</Link></div>}
          <p><Link className={experienceStyles.secondary} href={`/lernen/tierstimmen?stimme=${encodeURIComponent(item.id)}#tierstimme-title`} prefetch={false}>Einzeln kennenlernen</Link></p>
          <RecordingSources sound={item} />
        </article>)}</div>
        {filtered.length === 0 && <p className={styles.empty}>Keine passende Stimme gefunden. Suche mit einem anderen Begriff oder <button type="button" onClick={() => changeFilters({ search: "", group: "all", page: 1 })}>zeige alle Stimmen</button>.</p>}
        {pages > 1 && <nav className={experienceStyles.actions} aria-label="Seiten der Stimmenbibliothek"><button className={experienceStyles.secondary} disabled={shownPage <= 1} onClick={() => changeFilters({ page: shownPage - 1 })}>Vorherige Seite</button><span>Seite {shownPage} von {pages}</span><button className={experienceStyles.secondary} disabled={shownPage >= pages} onClick={() => changeFilters({ page: shownPage + 1 })}>Nächste Seite</button></nav>}
        <div className={styles.startPanel}><h2>Bereit, nur mit den Ohren zu bestimmen?</h2><p>Die Reihenfolge wird bei jedem Start neu gemischt. Du kannst jede Aufnahme mehrmals hören. Eine kurze Runde zieht bis zu zehn verschiedene Stimmen aus deiner Auswahl; die vollständige Runde umfasst alle Treffer.</p><button type="button" className={experienceStyles.primary} disabled={!roundCount} onClick={() => startQuiz()}>Hörquiz mit {roundCount} {roundCount === 1 ? "Stimme" : "Stimmen"} starten<AppIcon name="arrow-right" size={20} /></button></div>
      </> : finished ? <section className={styles.result} aria-labelledby="sound-result">
        <span className={styles.resultIcon}><AppIcon name="sound" size={38} /></span>
        <h2 id="sound-result" ref={resultHeading} tabIndex={-1}>Deine Hörrunde ist abgeschlossen</h2>
        <p className={styles.score}>{correct} von {order.length} Stimmen erkannt</p>
        <p>{mistakes.length ? "Tippe auf eine unsichere Stimme zum Nachhören. Bei einer falschen Antwort kannst du beide Aufnahmen vergleichen." : "Du hast alle Stimmen in dieser Runde erkannt. Eine neue Runde mischt die Reihenfolge erneut."}</p>
        {mistakes.length > 0 && <button type="button" className={experienceStyles.primary} onClick={() => startQuiz(mistakes, true)}>Unsichere Stimmen wiederholen</button>}
        <ul className={styles.resultList}>{results.map(resultRow)}</ul>
        <div className={styles.actions}><button type="button" className={experienceStyles.secondary} onClick={() => startQuiz()}>Neue Runde mit meiner Auswahl</button><button type="button" className={experienceStyles.secondary} onClick={openLibrary}>Zur Stimmenbibliothek</button></div>
        <p className={styles.sessionNote}>Das Ergebnis gilt für diese Übungsrunde und wird nicht als Kursabschluss gespeichert.</p>
      </section> : <section className={styles.quiz} aria-labelledby="sound-question">
        <div className={styles.quizTop}><span>Aufnahme {index + 1} von {order.length}</span><span>{correct} richtig erkannt</span></div>
        <progress value={index + (answer !== null ? 1 : 0)} max={order.length} aria-label="Fortschritt der Hörrunde" />
        <h2 id="sound-question" ref={questionHeading} tabIndex={-1}>Welche Art hörst du im Vordergrund?</h2>
        <SoundPlayer key={sound.id} sound={sound} label={`Quizaufnahme ${index + 1} abspielen`} onPlay={event => playAudio(event, true)} reveal={answer !== null} showCredit={false} showSpectrogram={false} scope={playerScope} isCurrent={() => currentView() && quizGuard.current.index === index} />
        <div className={styles.answers} aria-label="Antwortmöglichkeiten">{answerOrder(sound.options, sound.id, answerSeed).map(index => { const id = sound.options[index]; return <button key={id} type="button" className={[styles.answer, answer !== null && id === sound.id ? styles.right : "", answer === id && id !== sound.id ? styles.wrong : ""].filter(Boolean).join(" ")} disabled={answer !== null || !heard} onClick={() => submitAnswer(id)}>{animalSoundById[id].name}{answer !== null && id === sound.id && <span>Richtige Antwort</span>}{answer === id && id !== sound.id && <span>Deine Antwort</span>}</button>; })}</div>
        {answer === null && <><p className={styles.hint}>{heard ? "Wähle eine Antwort oder höre noch einmal hin." : "Starte die Aufnahme, um zu antworten."}</p><button type="button" className={styles.skip} onClick={() => submitAnswer(null)}>Ich weiß es noch nicht / Aufnahme überspringen</button><SoundCredit sound={sound} full={false} /></>}
        {answer !== null && <div className={styles.feedback}>
          <h3 id="sound-feedback" tabIndex={-1} ref={feedbackHeading}>{answer === sound.id ? "Richtig erkannt" : "Lösung"} · {sound.name}</h3>
          {answer !== sound.id && answer !== "skipped" && <p className={styles.yourChoice}>Deine Wahl · {animalSoundById[answer].name}</p>}
          <p className={styles.hearingCue} role="status"><strong>{sound.call}</strong> · {sound.cue}</p>
          <button type="button" className={experienceStyles.primary} data-sound-next onClick={nextSound}>{index + 1 === order.length ? "Ergebnis ansehen" : "Nächste Aufnahme"}<AppIcon name="arrow-right" size={20} /></button>
          <p>{soundFeedback(sound, answer === "skipped" ? null : answer)}</p><p><strong>Beachte:</strong> {sound.confusion}</p>
          <SoundSpectrogram key={sound.id} sound={sound} />
          <div className={styles.feedbackLinks}><Link href={sound.lessonUrl} prefetch={false}>{sound.lessonUrl.startsWith("/wildkunde/") ? "Artenporträt öffnen" : "Passende Lerneinheit"}<AppIcon name="arrow-right" size={18} /></Link></div>
          <RecordingSources sound={sound} />
        </div>}
      </section>}
      <aside className={styles.more}><AppIcon name="book" size={24} /><div><strong>Hören mit Beobachten verbinden</strong><p>Der Wildartenatlas ergänzt die Stimmen um Merkmale und Lebensräume. Für manche Arten liegt noch keine geprüfte Aufnahme vor. Waldkauz, Amsel und Kuckuck helfen als ergänzende Beobachtungsarten beim Hören; aus einer Stimme folgt keine Jagdfreigabe.</p><div className={experienceStyles.actions}><Link href="/wildkunde">Zum Wildartenatlas<AppIcon name="arrow-right" size={18} /></Link><Link href="/jagdrecht/wildarten">Jagdstatus in DACH nachschlagen<AppIcon name="arrow-right" size={18} /></Link></div></div></aside>
  </LearningToolLayout>;
}

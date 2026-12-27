import { useEffect, useId, useRef, useState } from "react";
import { answerOrder } from "../lib/answer-order";
import styles from "../styles/ChatPractice.module.css";

function isUsablePractice(practice) {
  return Boolean(practice && typeof practice.id === "string" && practice.id.trim() &&
    typeof practice.prompt === "string" && practice.prompt.trim() &&
    typeof practice.explanation === "string" && practice.explanation.trim() &&
    Array.isArray(practice.options) && practice.options.length === 4 &&
    practice.options.every(option => typeof option?.id === "string" && option.id.trim() &&
      typeof option.text === "string" && option.text.trim()) &&
    new Set(practice.options.map(option => option.id)).size === 4 &&
    new Set(practice.options.map(option => option.text.trim())).size === 4 &&
    practice.options.some(option => option.id === practice.correctId));
}

function isVisiblePractice(node) {
  return node?.isConnected && !node.closest('[inert], [hidden], [aria-hidden="true"], details:not([open])')
    && !node.ownerDocument.querySelector("[data-single-menu-view]");
}

// Only move a covered line. A keyboard can shrink the visible area while the
// layout viewport and the page's normal bottom scroll padding stay unchanged.
function revealLine(target) {
  const bounds = target.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = Math.max(0, viewport?.offsetTop || 0);
  let bottom = Math.min(window.innerHeight, top + (viewport?.height || window.innerHeight));
  const dock = target.ownerDocument.querySelector('nav[aria-label="Seitennavigation"]')?.getBoundingClientRect();
  if (dock && dock.top > top && dock.bottom > dock.top && !(dock.right <= bounds.left || dock.left >= bounds.right)) {
    bottom = Math.min(bottom, dock.top);
  }
  if (bottom <= top || bounds.bottom <= bounds.top || (bounds.top >= top && bounds.bottom <= bottom)) return;
  if (top || bottom < window.innerHeight || bounds.bottom - bounds.top > bottom - top) {
    const alignStart = bounds.top < top || bounds.bottom - bounds.top > bottom - top;
    window.scrollBy({ top: alignStart ? bounds.top - top : bounds.bottom - bottom, behavior: "auto" });
  } else {
    target.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  }
}

export default function ChatPractice({ practice, active = true }) {
  const questionId = useId();
  const mounted = useRef(false);
  const section = useRef(null), heading = useRef(null), result = useRef(null);
  const revealRequest = useRef(null);
  const scope = useRef({ practice, active });
  if (scope.current.practice !== practice || scope.current.active !== active) scope.current = { practice, active };
  const origin = scope.current;
  const [state, setState] = useState({ owner: practice, opened: false, selected: null });
  const view = state.owner === practice ? state : { owner: practice, opened: false, selected: null };
  const currentView = useRef(view);
  currentView.current = view;
  const usable = isUsablePractice(practice);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; revealRequest.current = null; };
  }, []);

  useEffect(() => {
    const pending = revealRequest.current;
    revealRequest.current = null;
    if (!pending || pending.view !== view || pending.origin !== origin || !active) return;
    const target = view.selected === null ? heading.current : result.current;
    const current = () => mounted.current && scope.current === origin && currentView.current === view && isVisiblePractice(target);
    if (!current()) return;
    if (view.selected === null) {
      target.focus({ preventScroll: true });
      if (!current() || target.ownerDocument.activeElement !== target) return;
    }
    revealLine(target);
  }, [view, origin, active]);

  function change(next) {
    if (!mounted.current || !active || !usable || scope.current !== origin || currentView.current !== view || !isVisiblePractice(section.current)) return;
    currentView.current = next;
    revealRequest.current = { view: next, origin };
    setState(next);
  }

  function choose(id) {
    if (!view.opened || view.selected !== null || !practice.options.some(option => option.id === id)) return;
    change({ ...view, selected: id });
  }

  if (!usable) return null;
  if (!active) return <p className={styles.inactive}>Diese Übung gehört zu einer früheren Prüfungsregion.</p>;

  const answered = view.selected !== null;
  const correction = answered && view.selected !== practice.correctId
    ? practice.options.find(option => option.id === practice.correctId) : null;
  return <section ref={section} className={styles.practice} aria-label={view.opened ? undefined : "Kurze Übung"} aria-labelledby={view.opened ? questionId : undefined}>
    {!view.opened ? <button type="button" className={styles.start} onClick={() => change({ ...view, opened: true })}>Kurz üben</button> : <>
      <p className={styles.eyebrow}>Kurzer Wissenscheck</p>
      {typeof practice.context === "string" && practice.context.trim() && <p className={styles.context}>{practice.context}</p>}
      <h3 className={styles.prompt} id={questionId} ref={heading} tabIndex={-1}>{practice.prompt}</h3>
      <div className={styles.options} role="group" aria-label="Antwort wählen">
        {answerOrder(practice.options, practice.id).map(index => {
          const option = practice.options[index];
          const correct = answered && option.id === practice.correctId;
          const selected = option.id === view.selected;
          return <button type="button" key={option.id} disabled={answered} aria-pressed={selected}
            className={[styles.option, correct ? styles.correct : "", selected && !correct ? styles.incorrect : ""].filter(Boolean).join(" ")}
            onClick={() => choose(option.id)}>
            <span>{option.text}</span>
            {correct && <span className={styles.label}>{selected ? "Richtige Antwort · Deine Antwort" : "Richtige Antwort"}</span>}
            {selected && !correct && <span className={styles.label}>Deine Antwort</span>}
          </button>;
        })}
      </div>
      {answered && <div className={styles.feedback} role="status">
        <p ref={result} className={styles.result}>{correction
          ? <><span>Die richtige Antwort ist markiert.</span> <strong>{correction.text}</strong></>
          : "Richtig beantwortet."}</p>
        <button type="button" className={styles.repeat} onClick={() => change({ ...view, selected: null })}>Noch einmal</button>
        <p>{practice.explanation}</p>
      </div>}
    </>}
  </section>;
}

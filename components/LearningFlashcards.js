import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { answerOrder, repeatAnswerOrder } from "../lib/answer-order";
import AppIcon from "./AppIcon";
import LearningToolLayout from "./LearningToolLayout";
import PageMenu, { closePageMenu } from "./PageMenu";
import PracticeDirectory from "./PracticeDirectory";
import TopicPracticeLinks from "./TopicPracticeLinks";
import useSelectionPageStart from "../hooks/useSelectionPageStart";
import { FLASHCARD_STORAGE_KEY, parseFlashcardReview, rateFlashcardReview, getDueCards } from "../lib/flashcard-review";
import { flashcardSelectionQuery, matchesFlashcardSelection } from "../lib/flashcard-selection";
import { flashcardDirectory, flashcardTopic, flashcardTopicQuery, flashcardTopicTitle } from "../lib/flashcard-topics";
import { createFlashcardURLSync, flashcardNavigationURL, flashcardRouterURL, readFlashcardNavigation, flashcardRouteIsReady, flashcardRouteOriginIsCurrent, flashcardOrigin } from "../lib/flashcard-navigation";
import { isLearningReviewDate } from "../lib/learning-review-date";
import styles from "../styles/LearningFlashcards.module.css";

const EMPTY_REVIEW = { version: 1, cards: {} };
export const normalizeFlashcardSearch = value => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
function keyboardSearchSpelling(value) {
  // Expand actual umlauts only. Ordinary words such as "neue" or "Mauer"
  // keep their letters; the original accent-insensitive search remains valid.
  return normalizeFlashcardSearch(String(value || "").normalize("NFC").replace(/ä/gi, "ae").replace(/ö/gi, "oe").replace(/ü/gi, "ue"));
}
export function filterFlashcards(cards, category = "all", query = "", selection = null) {
  const terms = normalizeFlashcardSearch(query).split(" ").filter(Boolean);
  const keyboardTerms = keyboardSearchSpelling(query).split(" ").filter(Boolean);
  const topic = category?.includes("/");
  return cards.filter(card => {
    if (!matchesFlashcardSelection(card, selection)) return false;
    if (category !== "all" && (topic ? flashcardTopic(card) : card.categoryId) !== category) return false;
    if (!terms.length) return true;
    const text = [card.question, card.answer, card.explanation, card.categoryTitle, card.moduleTitle, card.context, card.lessonTitle].join(" ");
    const original = normalizeFlashcardSearch(text), keyboard = keyboardSearchSpelling(text);
    return terms.every((term, index) => original.includes(term) || keyboard.includes(keyboardTerms[index]));
  });
}
export function FlashcardSelectionNotice({ selection, onNavigate }) {
  if (!selection) return null;
  return <aside className={styles.selectionNotice} aria-label="Gewählte Lernkartenauswahl">
    <strong>{selection.invalid ? "Diese Lernkartenauswahl wurde nicht gefunden." : selection.title}</strong>
    {selection.lessonTitle && <p>{selection.lessonTitle}</p>}
    {!selection.invalid && <div><Link href="/lernen/lernkarten" onClick={event => onNavigate?.(event, "/lernen/lernkarten")} prefetch={false}><AppIcon name="arrow-left" size={20} />Auswahl ändern</Link></div>}
    <PageMenu title="Lernkartenauswahl"><div>{selection.returnHref && <Link href={selection.returnHref} onClick={event => onNavigate?.(event, selection.returnHref)} prefetch={false}>Zur Lektion</Link>}<Link href="/lernen/lernkarten?kategorie=all" onClick={event => onNavigate?.(event, "/lernen/lernkarten?kategorie=all")} prefetch={false}>Alle Lernkarten</Link></div></PageMenu>
  </aside>;
}
export function formatFlashcardDate(value) {
  if (!isLearningReviewDate(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("de-CH", { timeZone: "UTC" });
}
export function FlashcardImage({ image, printing = false, showCredit = true }) {
  if (!image) return null;
  return <figure className={printing ? styles.printFigure : styles.figure}>
    <img src={image.src} width={image.width} height={image.height} alt={image.alt || "Tierfoto für diese Bestimmungskarte"} />
    {showCredit && <figcaption><a href={image.creditUrl} target="_blank" rel="noopener noreferrer">{image.author}</a>{" · "}<a href={image.licenseUrl} target="_blank" rel="noopener noreferrer">{image.license}</a></figcaption>}
  </figure>;
}
function pendingCards(cards, review, now, againIds = []) {
  const ratings = parseFlashcardReview(review).cards;
  const due = new Set(getDueCards(cards, review, now).map(card => card.id));
  const again = new Set(againIds);
  return cards.filter(card => !Object.hasOwn(ratings, card.id) || due.has(card.id) || again.has(card.id));
}

function reviewedDeckDetails(cards, review, query, selection) {
  // The review was validated on load. Only dates belonging to this selection
  // count, even when another course has a card due sooner.
  const firstDue = cards.reduce((earliest, card) => Math.min(earliest, review.cards[card.id]?.dueAt ?? Infinity), Infinity);
  const label = cards.length === 1 ? "Karte noch einmal üben"
    : query.trim() ? "Alle Treffer üben"
    : selection?.lessonId ? "Alle Karten dieser Lektion üben"
    : selection?.courseId ? "Alle Karten dieses Kurses üben"
    : "Alle Karten der Auswahl üben";
  return { label, due: Number.isFinite(firstDue) ? new Date(firstDue) : null };
}

function getAnswerChoices(card) {
  const choices = card?.choices;
  if (!Array.isArray(choices) || choices.length < 2 || !choices.includes(card.answer)) return null;
  const unique = new Set();
  for (const choice of choices) {
    if (typeof choice !== "string") return null;
    const key = choice.normalize("NFKC").trim();
    if (!key || unique.has(key)) return null;
    unique.add(key);
  }
  return choices;
}
// Equal seed/full records can have different property insertion order. Bind a
// response to the actual content, rather than an object instance or its ID.
function cardIdentity(value) {
  if (Array.isArray(value)) return value.map(cardIdentity);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, cardIdentity(value[key])]));
  return value;
}

export default function LearningFlashcards({ cards = [], categories = [], topicCounts, practiceTopics = [], selection = null, totalCount = cards.length, loading = false, incomplete = false, loadError = "", onReload }) {
  const router = useRouter();
  const href = flashcardRouterURL(router);
  const routeOriginReady = flashcardRouteOriginIsCurrent(router);
  const routeReady = flashcardRouteIsReady(router, categories, selection);
  const navigation = readFlashcardNavigation(router.query, categories, selection);
  const { category, query, mode, cardId: currentId } = navigation;
  const directory = useMemo(() => selection ? [] : flashcardDirectory(categories, cards, incomplete, topicCounts), [selection, categories, cards, incomplete, topicCounts]);
  const [directoryOrigin, setDirectoryOrigin] = useState(null);
  const switchRef = useRef(null);
  const [draftQuery, setDraftQuery] = useState(query);
  const [, setNavigationVersion] = useState(0);
  const [repeat, setRepeat] = useState({ round: 0 });
  const [review, setReview] = useState(EMPTY_REVIEW);
  const [loaded, setLoaded] = useState(false);
  const [canSave, setCanSave] = useState(true);
  const [now, setNow] = useState(0);
  const [rated, setRated] = useState(0);
  const [againIds, setAgainIds] = useState([]);
  const [message, setMessage] = useState("");
  const [readingError, setReadingError] = useState(null);
  const [openAnswer, setOpenAnswerState] = useState(null);
  const reviewRef = useRef(EMPTY_REVIEW);
  const generation = useRef(0);
  const againRef = useRef([]);
  const active = useRef(null);
  const answerRef = useRef(null);
  const headingRef = useRef(null);
  const feedbackRef = useRef(null);
  const navigationRef = useRef(navigation);
  const draftRef = useRef(query);
  const routerRef = useRef(router);
  const contextRef = useRef({ categories, selection });
  const syncRef = useRef(null);
  const leaving = useRef(false);
  const externalRoute = useRef(null);
  const pendingLinks = useRef(new Set());
  const mounted = useRef(true);
  const origin = useRef(null);
  const pinned = useRef(null);
  const round = useRef(null);
  const ratingApplied = useRef(null);
  const committedFocus = useRef(null);
  const completion = useRef(null);
  const advanceTarget = useRef(null);
  const scope = `${selection?.courseId || ""}/${selection?.lessonId || ""}/${Boolean(selection?.invalid)}`;
  const scopeRef = useRef(scope);
  const selectionFocusRequested = useRef(false);
  const { focusSelection, cancelSelectionFocus } = useSelectionPageStart(JSON.stringify([scope, category, query, mode]), routeReady);
  const categoryIds = categories.map(item => item.id).join("|");
  routerRef.current = router;
  contextRef.current = { categories, selection };
  const renderOrigin = flashcardOrigin(router);
  if (origin.current !== renderOrigin) { origin.current = renderOrigin; generation.current++; }
  function setOpenAnswer(answer) {
    answerRef.current = answer;
    setOpenAnswerState(answer);
  }
  if (!syncRef.current) syncRef.current = createFlashcardURLSync({
    getRouter: () => routerRef.current,
    getState: () => navigationRef.current,
    getContext: () => contextRef.current,
    onRestore: next => {
      if (!mounted.current) return;
      generation.current++;
      setDirectoryOrigin(null);
      leaving.current = false; committedFocus.current = null; completion.current = null;
      navigationRef.current = next; draftRef.current = next.query; setDraftQuery(next.query); setMessage("");
      setNavigationVersion(value => value + 1);
    },
    onPending: () => { if (mounted.current) setNavigationVersion(value => value + 1); },
    onCommit: committed => {
      if (!mounted.current) return;
      if (completion.current?.href === committed) {
        if (completion.current.finish) pinned.current = { key: completion.current.key, id: null };
        else if (completion.current.round === round.current) {
          const { previousOrder, questionId, choiceScope } = completion.current;
          const repeatChoiceOrder = previousOrder ? repeatAnswerOrder(previousOrder, questionId) : null;
          setRepeat(last => ({ round: last.round + 1, choiceScope, repeatChoiceOrder }));
        }
        completion.current = null;
      }
      if (selectionFocusRequested.current && committed === flashcardNavigationURL(flashcardRouterURL(routerRef.current), navigationRef.current, contextRef.current.categories, contextRef.current.selection)) committedFocus.current = committed;
      setNavigationVersion(value => value + 1);
    },
    onError: (failed, newerIntent) => {
      if (!mounted.current || newerIntent) return;
      const confirmed = readFlashcardNavigation(routerRef.current.query, contextRef.current.categories, contextRef.current.selection);
      navigationRef.current = { ...confirmed, query: draftRef.current };
      selectionFocusRequested.current = false; committedFocus.current = null;
      const repeating = completion.current?.finish === false;
      completion.current = null;
      setMessage(repeating ? "Die Wiederholung konnte nicht starten. Versuche es unten noch einmal."
        : !active.current && confirmed.mode === "pending" && failed.mode === "all" ? "Die Karten konnten nicht geöffnet werden. Versuche es noch einmal."
        : "Die Auswahl konnte nicht geöffnet werden. Bitte wähle sie erneut. Deine aktuelle Karte bleibt erhalten.");
    },
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    let restored = EMPTY_REVIEW;
    try { restored = parseFlashcardReview(window.localStorage.getItem(FLASHCARD_STORAGE_KEY)); }
    catch { setCanSave(false); }
    reviewRef.current = restored;
    pinned.current = null;
    setReview(restored);
    setNow(Date.now());
    setLoaded(true);
    const refresh = () => { if (mounted.current) setNow(Date.now()); };
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);

  useEffect(() => {
    const events = router.events;
    if (!events?.on) return;
    const begin = href => {
      const version = syncRef.current.start(href);
      if (version === undefined) return; // Our own shallow card change.
      const ticket = leaving.current;
      if (ticket && ticket.destination === href && !ticket.started) {
        // A failure event has no attempt ID. Only the corresponding push
        // promise may release this lock, even on a retry to the same URL.
        ticket.started = true;
        ticket.version = version;
        externalRoute.current = null;
      } else {
        leaving.current = false;
        externalRoute.current = { href, version };
      }
    };
    const failed = (_, href) => {
      // Cancellation can arrive before the next start while the original
      // push is still unsettled. Each started link consumes only one event.
      for (const ticket of pendingLinks.current) {
        if (ticket.started && ticket.destination === href) {
          pendingLinks.current.delete(ticket);
          return;
        }
      }
      const route = externalRoute.current;
      if (!mounted.current || !route || route.href !== href || !syncRef.current.isCurrent(route.version)) return;
      externalRoute.current = null;
      syncRef.current.resume();
    };
    events.on("routeChangeStart", begin);
    events.on("routeChangeError", failed);
    return () => { events.off("routeChangeStart", begin); events.off("routeChangeError", failed); };
  }, [router.events]);

  useEffect(() => {
    if (!routeReady) return;
    if (scopeRef.current !== scope) { scopeRef.current = scope; syncRef.current.restore(href); }
    else syncRef.current.route(href);
  }, [routeReady, href, scope, categoryIds]);

  useEffect(() => {
    mounted.current = true; syncRef.current.resume();
    if (typeof window === "undefined") return;
    const restoreHistory = () => {
      const location = window.location;
      syncRef.current.restore(`${location.pathname}${location.search}${location.hash}`);
    };
    window.addEventListener("popstate", restoreHistory);
    return () => { mounted.current = false; leaving.current = false; selectionFocusRequested.current = false; committedFocus.current = null; generation.current++; syncRef.current.dispose(); window.removeEventListener("popstate", restoreHistory); };
  }, []);

  useEffect(() => {
    if (!loaded || !canSave || typeof window === "undefined") return;
    try { window.localStorage.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify(review)); }
    catch { setCanSave(false); }
  }, [review, loaded, canSave]);

  const choosingCategory = !selection && (!routeReady || category === null);
  const editingCategory = !selection && !choosingCategory && directoryOrigin === renderOrigin;
  const filtered = useMemo(() => !routeReady || choosingCategory ? [] : filterFlashcards(cards, category, query, selection), [cards, category, query, selection, choosingCategory, routeReady]);
  const available = mode === "all" ? filtered : pendingCards(filtered, review, now, againIds);
  const waitingForCard = routeReady && incomplete && currentId && !cards.some(card => card.id === currentId);
  const navigationKey = JSON.stringify([scope, category, query, mode, currentId]);
  if (!pinned.current || pinned.current.key !== navigationKey || !pinned.current.id && available.length) pinned.current = { key: navigationKey, id: currentId || available[0]?.id || null };
  // A rating may remove a card from the pending pool before its push commits.
  // Keep the confirmed card, rather than borrowing available[0] under its URL.
  const current = routeReady && !waitingForCard ? filtered.find(card => card.id === pinned.current.id) || null : null;
  const unknownCard = routeReady && !waitingForCard && currentId && !current;
  const choices = getAnswerChoices(current);
  const choiceScope = current ? JSON.stringify([scope, category, query, mode, cardIdentity(current)]) : null;
  const cardKey = current ? `${repeat.round}:${choiceScope}` : null;
  const repeatedOrder = repeat.choiceScope === choiceScope ? repeat.repeatChoiceOrder : null;
  const choiceOrder = choices && (repeatedOrder || answerOrder(choices, current.id));
  if (routeOriginReady && round.current !== cardKey) { round.current = cardKey; generation.current++; ratingApplied.current = null; }
  const answerShown = cardKey !== null && openAnswer?.key === cardKey;
  const selectedChoice = answerShown ? openAnswer.choice : null;
  const choiceFeedbackShown = Boolean(choices && answerShown);
  useEffect(() => {
    if (routeOriginReady && answerRef.current && answerRef.current.key !== cardKey) {
      answerRef.current = null;
      setOpenAnswerState(null);
    }
  }, [cardKey, routeOriginReady]);
  useEffect(() => {
    if (choiceFeedbackShown && live()) feedbackRef.current?.focus();
  }, [choiceFeedbackShown, cardKey]);
  useEffect(() => {
    if (!live() || !selectionFocusRequested.current || !committedFocus.current || waitingForCard || !routeReady || syncRef.current.busy()) return;
    selectionFocusRequested.current = false;
    committedFocus.current = null;
    focusSelection(headingRef.current);
  }, [href, cardKey, waitingForCard, routeReady, syncRef.current.busy()]);
  const token = generation.current;
  active.current = current?.id || null;
  const canInteract = routeReady && syncRef.current.available() && !syncRef.current.busy();
  const reviewed = loaded && routeReady && !loading && !incomplete && !loadError && !editingCategory
    && mode === "pending" && !currentId && !current && filtered.length > 0 && available.length === 0
    && draftQuery.trim() === query.trim();
  const reviewedDeck = useMemo(() => reviewed ? reviewedDeckDetails(filtered, review, query, selection) : null,
    [reviewed, filtered, review, query, selection]);
  const reviewedAction = useRef(null);
  const reviewVersion = syncRef.current.version();
  reviewedAction.current = canInteract ? reviewedDeck : null;
  const offerQuiz = canInteract && !selection && !editingCategory && !choosingCategory && !query.trim() && !draftQuery.trim()
    && !unknownCard && !waitingForCard && (answerShown || (!incomplete && !current && filtered.length > 0));
  const ratedCurrent = Boolean(current && ratingApplied.current === cardKey);
  const cardIndex = current ? available.findIndex(card => card.id === current.id) : -1;
  const successor = available.length ? available[(cardIndex + 1) % available.length] : null;
  const otherCard = successor?.id !== current?.id ? successor : null;
  // An explicit link can also open a card that is not due. A fresh attempt
  // needs no rating. A final successful "Gewusst" still ends a pending deck.
  const repeatCurrent = Boolean(current && !otherCard && (ratedCurrent ? available.length : answerShown));
  const canAdvance = Boolean(current && (otherCard || repeatCurrent || ratedCurrent));
  const nextCard = otherCard || (repeatCurrent ? current : null);
  advanceTarget.current = nextCard?.id;
  const printQuery = { ...flashcardSelectionQuery(selection), ...(!selection && flashcardTopicQuery(category)), ...(query.trim() ? { q: query.trim() } : {}), ...(mode === "all" ? { modus: "alle" } : {}), ...(current?.id ? { karte: current.id } : {}) };
  const printHref = { pathname: "/lernen/lernkarten-drucken", query: printQuery };

  function live(requireValid = true) {
    return mounted.current && generation.current === token && origin.current === renderOrigin && flashcardOrigin(routerRef.current) === renderOrigin && flashcardRouteOriginIsCurrent(routerRef.current) && syncRef.current.available() && (!requireValid || flashcardRouteIsReady(routerRef.current, contextRef.current.categories, contextRef.current.selection));
  }
  function updateNavigation(next, delay = 0, method = "push") {
    navigationRef.current = next;
    syncRef.current.schedule(delay, method);
  }
  function changeFilter(key, value) {
    if (!live(false)) return;
    leaving.current = false; completion.current = null;
    selectionFocusRequested.current = false; cancelSelectionFocus();
    setMessage("");
    const next = { ...navigationRef.current, [key]: value, cardId: null };
    if (key === "query" && next.category === null && value.trim()) next.category = "all";
    if (key === "query") { draftRef.current = value; setDraftQuery(value); }
    else { closePageMenu(); selectionFocusRequested.current = true; }
    updateNavigation(next, key === "query" ? 220 : 0, key === "query" ? "replace" : "push");
  }
  function practiceReviewed() {
    if (!reviewedDeck || reviewedAction.current !== reviewedDeck || !canInteract || !live()
      || leaving.current || !syncRef.current.isCurrent(reviewVersion) || syncRef.current.busy()
      || draftRef.current.trim() !== query.trim()) return;
    // Change only the display filter. Do not rate cards or reset their due dates.
    changeFilter("mode", "all");
    generation.current++;
  }
  function toggleDirectory() {
    if (!live()) return;
    cancelSelectionFocus();
    generation.current++;
    setDirectoryOrigin(editingCategory ? null : renderOrigin);
  }
  function selectCategory(value) {
    if (!live(false) || selection) return;
    if (value !== "all" && !directory.some(item => item.value === value && item.count !== 0
      || item.groups.some(group => group.value === value && group.count !== 0))) return;
    const same = routeReady && !unknownCard && value === (syncRef.current.busy() ? navigationRef.current.category : category);
    if (!same) changeFilter("category", value);
    if (editingCategory) {
      toggleDirectory();
      if (same) focusSelection(switchRef.current);
    }
  }
  function rememberBeforeLeaving(event, href, fromAnswer = false) {
    // A mismatched scoped deck has no current card to flush. Only explicit
    // escape links may leave it, bound to this mounted complete address.
    if (selection && !routeReady && (href === "/lernen/lernkarten?kategorie=all" || href === "/lernen/lernkarten")) {
      if (!live(false) || syncRef.current.busy()) event?.preventDefault();
      return;
    }
    if (!live() || fromAnswer && (!answerShown || answerRef.current !== openAnswer)) { event?.preventDefault(); return; }
    if (typeof href === "string" && href.startsWith("/quiz-app?") &&
      (!offerQuiz || syncRef.current.busy() || (answerShown && answerRef.current?.key !== cardKey))) {
      event?.preventDefault();
      return;
    }
    const modified = event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey || event?.button > 0;
    if (!modified && fromAnswer && leaving.current?.answer === openAnswer) {
      event?.preventDefault();
      return;
    }
    // Flush the draft without attaching an unrelated old card to a new search.
    const desired = navigationRef.current;
    const targetCards = filterFlashcards(cards, desired.category || "all", desired.query, selection);
    const target = desired.query === query && desired.category === category && desired.mode === mode ? current : (desired.mode === "all" ? targetCards : pendingCards(targetCards, reviewRef.current, now, againRef.current))[0];
    navigationRef.current = { ...desired, cardId: target?.id || desired.cardId };
    const destinationHref = typeof href === "object" && href.pathname === "/lernen/lernkarten-drucken" ? {
      pathname: href.pathname,
      query: { ...flashcardSelectionQuery(selection), ...(!selection && flashcardTopicQuery(desired.category)), ...(desired.query.trim() ? { q: desired.query.trim() } : {}), ...(desired.mode === "all" ? { modus: "alle" } : {}), ...(target?.id ? { karte: target.id } : {}) },
    } : href;
    const sourceHref = flashcardRouterURL(routerRef.current);
    const targetSourceHref = flashcardNavigationURL(sourceHref, navigationRef.current, contextRef.current.categories, contextRef.current.selection);
    const pending = syncRef.current.flush();
    if (modified || event?.defaultPrevented || typeof routerRef.current.push !== "function") return;
    event?.preventDefault();
    const ticket = { version: syncRef.current.version(), answer: fromAnswer ? openAnswer : null };
    leaving.current = ticket;
    setReadingError(null);
    const ownsLink = () => mounted.current && leaving.current === ticket && syncRef.current.isCurrent(ticket.version);
    const failed = () => {
      if (!ownsLink()) return;
      // The browser or router may be between addresses during cancellation.
      // Release only our own lock. A message also requires the original card.
      syncRef.current.resume();
      if (!flashcardRouteOriginIsCurrent(routerRef.current) || flashcardOrigin(routerRef.current) !== ticket.source) return;
      if (!fromAnswer) setMessage("Die Lernseite konnte gerade nicht geöffnet werden. Bitte versuche den Link erneut.");
      else if (answerRef.current === openAnswer && round.current === cardKey && ticket.generation === generation.current) {
        setReadingError({ answer: openAnswer, generation: ticket.generation });
      }
    };
    let timeout;
    const bounded = Promise.race([pending.then(value => value !== false), new Promise(resolve => { timeout = window.setTimeout(() => resolve(false), 500); })]);
    // Save the current history entry before Next starts the course/print route.
    bounded.then(saved => {
      if (!ownsLink() || !flashcardRouteOriginIsCurrent(routerRef.current) || ![sourceHref, targetSourceHref].includes(flashcardRouterURL(routerRef.current))) return;
      if (fromAnswer && (answerRef.current !== openAnswer || round.current !== cardKey)) return;
      ticket.source = flashcardOrigin(routerRef.current);
      ticket.generation = generation.current;
      ticket.destination = typeof destinationHref === "string" ? destinationHref : `${destinationHref.pathname}${Object.keys(destinationHref.query || {}).length ? `?${new URLSearchParams(destinationHref.query)}` : ""}`;
      if (!saved) {
        // A hung shallow router must not trap a real link. Before the ordinary
        // browser navigation, preserve this entry with Next's history key intact.
        const source = flashcardNavigationURL(flashcardRouterURL(routerRef.current), navigationRef.current, contextRef.current.categories, contextRef.current.selection);
        const destination = ticket.destination;
        if (!source || window.location.pathname !== "/lernen/lernkarten" || !destination.startsWith("/") || destination.startsWith("//")) return;
        const history = window.history.state;
        window.history.replaceState(history?.__N ? { ...history, url: source, as: source } : history, "", source);
        window.location.assign(destination);
        return;
      }
      // Next may emit routeChangeStart later. Retire rating and advance
      // callbacks synchronously, but only after the saved card URL commits.
      if (fromAnswer) ticket.version = syncRef.current.start(ticket.destination) ?? ticket.version;
      pendingLinks.current.add(ticket);
      return routerRef.current.push(destinationHref);
    }).then(accepted => {
      if (accepted === false) failed();
    }, failed).finally(() => {
      window.clearTimeout(timeout);
      pendingLinks.current.delete(ticket);
      if (leaving.current === ticket) leaving.current = false;
    });
  }
  function showSelection() {
    if (!live()) return;
    closePageMenu();
    cancelSelectionFocus();
    selectionFocusRequested.current = true;
    syncRef.current.flush();
  }
  function canUseCard() {
    return canInteract && live() && !syncRef.current.busy() && current && active.current === current.id && round.current === cardKey;
  }
  function toggleAnswer() {
    if (choices || !canUseCard()) return;
    const alreadyShown = answerRef.current?.key === cardKey;
    setOpenAnswer(alreadyShown ? null : { key: cardKey, choice: null });
  }
  function chooseAnswer(choice) {
    if (!canUseCard() || answerRef.current?.key === cardKey || !choices?.includes(choice)) return;
    setOpenAnswer({ key: cardKey, choice });
  }
  function advanceTo(next) {
    // A matching URL can commit synchronously. Retire all controls from the
    // current render before asking the router, even for a local repetition.
    generation.current++;
    leaving.current = false; selectionFocusRequested.current = true; cancelSelectionFocus();
    const nextNavigation = { ...navigation, cardId: next?.id || null };
    completion.current = !next || next.id === current.id ? {
      href: flashcardNavigationURL(href, nextNavigation, categories, selection),
      finish: !next, round: cardKey,
      choiceScope, questionId: current.id, previousOrder: choiceOrder,
      key: JSON.stringify([scope, category, query, mode, nextNavigation.cardId]),
    } : null;
    updateNavigation(nextNavigation);
  }
  function nextWithoutRating() {
    if (!canUseCard() || !canAdvance || advanceTarget.current !== nextCard?.id) return;
    if (repeatCurrent && !ratedCurrent && answerRef.current?.key !== cardKey) return;
    advanceTo(nextCard);
    setMessage("");
  }
  function rate(rating) {
    if (!canUseCard() || !loaded || advanceTarget.current !== nextCard?.id || ratingApplied.current === cardKey || answerRef.current?.key !== cardKey) return;
    ratingApplied.current = cardKey;
    const time = Date.now();
    const nextReview = rateFlashcardReview(reviewRef.current, current.id, rating, time);
    const nextAgain = againRef.current.filter(id => id !== current.id);
    if (rating === "again") nextAgain.push(current.id);
    againRef.current = nextAgain;
    reviewRef.current = nextReview;
    const nextCards = mode === "all" ? filtered : pendingCards(filtered, nextReview, time, nextAgain);
    const index = filtered.findIndex(card => card.id === current.id);
    const following = filtered.slice(index + 1).concat(filtered.slice(0, index + 1));
    const nextIds = new Set(nextCards.map(card => card.id));
    const next = following.find(card => nextIds.has(card.id));
    setReview(nextReview); setAgainIds(nextAgain); setNow(time); setRated(count => count + 1);
    advanceTo(next);
    if (rating === "again") {
      setMessage(next?.id === current.id ? "Du übst diese Karte noch einmal." : "Die Karte kommt nach den übrigen Karten noch einmal.");
    } else {
      setMessage(mode === "all" ? "Als gewusst bewertet." : "Als gewusst bewertet. Die Karte kommt später wieder.");
    }
  }

  return <LearningToolLayout title="Lernkarten" description="Wildwissen mit Frage und Antwort wiederholen, auf diesem Gerät vormerken oder als Lernkarten ausdrucken." icon="book" category={{ href: "/lernen", title: "Lernbereich" }} headingOnly searchHref="#lernkarten-suche" hideCommunity className={styles.page}>
    <FlashcardSelectionNotice selection={selection} onNavigate={rememberBeforeLeaving} />
    {!selection && !choosingCategory && <button type="button" ref={switchRef} className={styles.categorySwitch} value={category} aria-expanded={editingCategory} onClick={toggleDirectory}>
      <AppIcon name="arrow-left" size={20} /><span>{editingCategory ? "Zurück zu den Karten" : "Auswahl ändern"}</span>
      <strong>{flashcardTopicTitle(directory, category)}</strong>
    </button>}
    {(choosingCategory || editingCategory) && <PracticeDirectory title="Lernkarten auswählen" allLabel="Alle Lernkarten" unit="Karten" categories={directory} selected={category} disabled={!routeOriginReady} onChoose={selectCategory} />}
    <PageMenu title="Lernkarten suchen und filtern"><form className={`${styles.filters} ${styles.scopedFilters}`} id="lernkarten-suche" onSubmit={event => { event.preventDefault(); if (!live(false)) return; showSelection(); }}>
      <label className={styles.field}>Karten suchen<div className={styles.searchInput}><AppIcon name="search" size={21} /><input type="search" value={draftQuery} disabled={!routeOriginReady} onChange={event => changeFilter("query", event.target.value.slice(0, 160))} placeholder="Zum Beispiel Gams, Hund oder Wald" autoComplete="off" enterKeyHint="search" /></div></label>
      <label className={styles.mode}><input type="checkbox" checked={mode === "pending"} disabled={choosingCategory || !routeOriginReady} onChange={event => changeFilter("mode", event.target.checked ? "pending" : "all")} />Nur offene und fällige Karten</label>
      <button type="submit" disabled={!routeOriginReady} className={styles.textButton}>Karten anzeigen</button>
    </form></PageMenu>
    {!choosingCategory && !editingCategory && <div className={styles.summary}>
      <p>{incomplete ? `${cards.length} von ${totalCount} Karten geladen` : `${available.length} ${available.length === 1 ? "Karte" : "Karten"}${mode === "pending" ? " offen oder fällig" : " in deiner Auswahl"}`}{rated > 0 ? ` · ${rated} in dieser Sitzung bewertet` : ""}</p>
    </div>}
    <PageMenu title="Lernkarten drucken und speichern"><nav className={`${styles.exportLinks} ${styles.cardExports}`} aria-label="Lernkarten drucken und speichern">
      {routeReady && category && !unknownCard && <Link href={printHref} aria-label="Diese Auswahl drucken" onClick={event => rememberBeforeLeaving(event, printHref)}><AppIcon name="book" size={21} />Drucken</Link>}
      <a href="/lernen/lernkarten/jagdlatein-lernkarten.pdf" download aria-label="Starterset als PDF">PDF-Starterset</a>
    </nav></PageMenu>
    <div className={styles.status} role="status" aria-live="polite">{loadError || (loading && !choosingCategory && !editingCategory ? (current ? "Weitere Lernkarten werden geladen. Du kannst die erste Karte schon beantworten." : "Weitere Lernkarten werden geladen.") : message)}{loadError && onReload && <button className={styles.textButton} type="button" disabled={!routeOriginReady} onClick={() => { if (live(false)) onReload(); }}>Erneut laden</button>}</div>
    {!editingCategory && (current ? <article className={styles.card} aria-labelledby="lernkarten-frage" key={current.id}>
      <div className={styles.cardTop}>
        <span><AppIcon name={current.categoryId} size={22} />{current.categoryTitle}</span>
        {!answerShown && <span>{choices ? "Antwort auswählen" : "Erst selbst überlegen"}</span>}
      </div>
      <h2 id="lernkarten-frage" ref={headingRef} tabIndex={-1}>{current.question}</h2>
      <FlashcardImage image={current.image} showCredit={false} />
      <div className={styles.back}>
        {choices && <div className={styles.choices} role="group" aria-label="Antwort wählen">
          {choiceOrder.map(index => {
            const choice = choices[index];
            const correct = answerShown && choice === current.answer;
            const wrong = selectedChoice === choice && !correct;
            return <button type="button" key={choice} disabled={answerShown || !canInteract} aria-pressed={selectedChoice === choice} onClick={() => chooseAnswer(choice)} className={`${styles.choice} ${correct ? styles.correctChoice : wrong ? styles.wrongChoice : ""}`}>
              <span>{choice}</span>
              {correct && <span className={styles.choiceLabel}>Richtige Antwort</span>}
              {wrong && <span className={styles.choiceLabel}>Deine Antwort</span>}
            </button>;
          })}
        </div>}
        {!choices && <button type="button" onClick={toggleAnswer} disabled={!canInteract} className={answerShown ? styles.secondary : styles.primary} aria-expanded={answerShown} aria-controls="lernkarten-antwort">{answerShown ? "Antwort ausblenden" : "Antwort zeigen"}</button>}
        <div id="lernkarten-antwort" hidden={!answerShown}>
          {answerShown && <>
            {choices && <h3 className={styles.feedbackTitle} ref={feedbackRef} tabIndex={-1}>{selectedChoice === null ? "Auflösung" : selectedChoice === current.answer ? "Richtig beantwortet" : "Das ist noch nicht richtig"}</h3>}
            <p className={styles.answer}>{current.answer}</p>
            <p className={styles.explanation}>{current.explanation}</p>
            <div className={styles.rating} role="group" aria-label="Freiwillige Selbsteinschätzung"><button type="button" onClick={() => rate("again")} disabled={!loaded || !canInteract || ratingApplied.current === cardKey} className={styles.secondary}>Noch üben</button><button type="button" onClick={() => rate("known")} disabled={!loaded || !canInteract || ratingApplied.current === cardKey} className={styles.primary}>Gewusst</button></div>
            {current.lessonTitle && current.lessonTitle !== current.moduleTitle && (!selection?.lessonId || selection.lessonId !== current.lessonId) && <p className={styles.context}>{current.lessonTitle}</p>}
            <Link href={current.courseHref} className={styles.courseLink} onClick={event => rememberBeforeLeaving(event, current.courseHref, true)}>{current.moduleTitle}<AppIcon name="arrow-right" size={19} /></Link>
            {readingError?.answer === openAnswer && readingError.generation === token && <p className={styles.context} role="alert">Die Lernseite konnte nicht geöffnet werden. Bitte versuche den Link erneut.</p>}
          </>}
        </div>
        <button type="button" onClick={nextWithoutRating} disabled={!canInteract || !canAdvance}
          className={repeatCurrent && ratedCurrent ? `${styles.primary} ${styles.retryCard}` : styles.nextCard}>
          {repeatCurrent ? (ratedCurrent ? "Karte wiederholen" : "Noch einmal ohne Bewertung") : "Weiter ohne Bewertung"}
        </button>
      </div>
    </article> : !choosingCategory && <section className={styles.empty} aria-labelledby="lernkarten-leer">
      <h2 id="lernkarten-leer" ref={headingRef} tabIndex={-1}>{!routeReady || unknownCard ? "Diese Lernkartenauswahl wurde nicht gefunden." : incomplete ? "Deine Auswahl wird vollständig geladen." : filtered.length ? "Für jetzt ist deine Auswahl wiederholt." : "Keine passenden Karten gefunden."}</h2>
      {!routeReady || unknownCard ? <p>{selection ? "Öffne im Menü «Alle Lernkarten»." : "Wähle eine andere Kategorie oder ändere den Filter im Menü."}</p>
        : incomplete ? <p>Sobald alle Karten geladen sind, siehst du das Ergebnis.</p>
        : reviewedDeck ? <>
          {reviewedDeck.due && <p>Nächste Karte fällig am <time dateTime={reviewedDeck.due.toISOString()}>
            {reviewedDeck.due.toLocaleDateString("de-CH", { day:"2-digit", month:"2-digit", year:"numeric" })}</time>{" gegen "}
            {reviewedDeck.due.toLocaleTimeString("de-CH", { hour:"2-digit", minute:"2-digit", hourCycle:"h23" })} Uhr.</p>}
          <button type="button" className={styles.primary} data-practice-reviewed="" onClick={practiceReviewed}
            disabled={!canInteract}>{reviewedDeck.label}</button>
          <p>Deine Bewertung ist eine Selbsteinschätzung. Sie bleibt beim Öffnen erhalten.</p>
        </>
        : filtered.length ? <p>Deine Bewertung ist eine Selbsteinschätzung.</p>
        : <p>{query.trim() ? "Versuche im Menü ein kürzeres Suchwort." : selection ? "Öffne im Menü «Alle Lernkarten»." : "Wähle eine andere Kategorie."}</p>}
    </section>)}
    {offerQuiz && <TopicPracticeLinks from="cards" entry={practiceTopics.find(item => item.key === category)}
      onNavigate={rememberBeforeLeaving} />}
    <p className={styles.deviceNote}>{canSave ? "Deine Bewertungen werden nur in diesem Browser auf diesem Gerät gespeichert. Sie werden nicht als Prüfungs- oder Ranglistenpunkte gewertet." : "Dieser Browser lässt das Speichern gerade nicht zu. Deine Bewertungen gelten nur für diese geöffnete Sitzung."}</p>
    {!editingCategory && current && (answerShown || current.image) && <details className={styles.sources} key={`sources-${current.id}-${answerShown}`}>
      <summary>{current.sourceScope === "photo" ? (answerShown ? "Bildnachweis und Artenporträt" : "Bildnachweis") : current.sourceScope === "lesson" ? "Quellen der Ausgangslektion und Prüfstand" : "Quellen des Ausgangskurses und Prüfstand"}</summary>
      {answerShown && <ul>{current.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul>}
      {current.image && <p>Foto: <a href={current.image.creditUrl} target="_blank" rel="noopener noreferrer">{current.image.author}</a> · <a href={current.image.licenseUrl} target="_blank" rel="noopener noreferrer">{current.image.license}</a></p>}
      {formatFlashcardDate(current.reviewedOn) && <p>{current.sourceScope === "photo" ? "Bildnachweis geprüft" : current.sourceScope === "lesson" ? "Stand der Ausgangslektion" : "Übernommener Prüfstand"}: {formatFlashcardDate(current.reviewedOn)}.</p>}
    </details>}
  </LearningToolLayout>;
}

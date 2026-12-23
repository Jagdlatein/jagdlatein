import { useEffect, useMemo, useRef, useState } from "react";
import { createRevierPlan, normalizeRevierPlan, parseRevierPlan, serializeRevierPlan, exportRevierPlanCalendar, localRevierTimeToUtc, REVIER_PLAN_MAX_BYTES } from "../lib/revier-planning";
import styles from "../styles/RevierPlanning.module.css";

const alwaysCurrent = () => true;
function plannerAddress() {
  if (typeof window === "undefined") return null;
  try { const location = window.location; return location ? `${location.pathname}${location.search}${location.hash}` : undefined; } catch { return undefined; }
}

function PlanNotice({ plans, territoryId, isCurrent }) {
  const [now, setNow] = useState(null);
  const schedule = useMemo(() => plans.flatMap(plan => {
    if (plan.territoryId !== territoryId || !plan.startsAt) return [];
    const start = Date.parse(localRevierTimeToUtc(plan.startsAt));
    // A start without an end can be announced, but has no known duration.
    const end = plan.endsAt ? Date.parse(localRevierTimeToUtc(plan.endsAt)) : start;
    return [{ plan, start, end }];
  }).sort((a, b) => a.start - b.start), [plans, territoryId]);

  useEffect(() => {
    if (!schedule.length) return;
    const refresh = () => setNow(Date.now());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [schedule, isCurrent]);
  const item = now !== null && isCurrent() ? schedule.find(entry => entry.end > now) : null;
  const running = item && item.start <= now;
  const boundary = item && (running ? item.end : item.start);
  useEffect(() => {
    if (!boundary) return;
    const delay = Math.max(0, Math.min(boundary - Date.now(), 3600000));
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [boundary, now]);

  if (!item) return null;
  const { title, startsAt, endsAt, meeting } = item.plan;
  const date = value => value.slice(0, 10).split("-").reverse().join(".");
  return <p className={styles.intro} style={{ overflowWrap: "anywhere" }}>
    <strong>{running ? "Läuft jetzt" : "Nächster Termin"}</strong> · {title} · <time dateTime={startsAt}>{date(startsAt)}, {startsAt.slice(11)}</time>
    {endsAt && <> bis <time dateTime={endsAt}>{date(endsAt) !== date(startsAt) && `${date(endsAt)}, `}{endsAt.slice(11)}</time></>} Uhr
    {meeting && <> · Treffpunkt {meeting}</>}
  </p>;
}

function Planner({ territory, accountKey, isCurrent, savedPlans = [], onSavePlan, onRemovePlan }) {
  const [draft, setDraft] = useState(() => savedPlans[0] ? normalizeRevierPlan(savedPlans[0], territory.id) : createRevierPlan(territory.id));
  const [preview, setPreview] = useState(null), [message, setMessage] = useState("");
  const mounted = useRef(false), revision = useRef(0), reading = useRef(0), draftRef = useRef(draft), previewRef = useRef(preview);
  const actionsRef = useRef(null); actionsRef.current = { savedPlans, onSavePlan, onRemovePlan };
  draftRef.current = draft; previewRef.current = preview;
  const renderedRevision = revision.current;
  const live = () => mounted.current && isCurrent();
  const currentDraft = () => live() && revision.current === renderedRevision;
  // StrictMode replays effects without replacing the current DOM handlers.
  // Actual unmount is blocked by mounted; pending reads have their own ticket.
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; reading.current++; }; }, []);
  function change(field, event) {
    if (!currentDraft()) return;
    const value = event.target.value;
    const next = { ...draftRef.current, [field]: value };
    reading.current++; previewRef.current = null; setPreview(null);
    draftRef.current = next; setDraft(next); setMessage("");
  }
  function download(kind) {
    if (!currentDraft()) return;
    let url, link;
    try {
      const raw = kind === "calendar" ? exportRevierPlanCalendar(draftRef.current, territory.id) : serializeRevierPlan(draftRef.current, territory.id);
      if (!currentDraft()) return;
      url = URL.createObjectURL(new Blob([raw], { type: kind === "calendar" ? "text/calendar;charset=utf-8" : "application/json;charset=utf-8" }));
      link = document.createElement("a"); link.href = url; link.download = kind === "calendar" ? "jagdlatein-reviertermin.ics" : "jagdlatein-revierplanung.json";
      if (!currentDraft()) return;
      document.body.appendChild(link);
      if (!currentDraft()) return;
      link.click(); link.remove();
      if (currentDraft()) setMessage(kind === "calendar" ? "Kalenderdatei vorbereitet. Es wurden keine Einladungen versendet." : "Planungsdatei vorbereitet. Bewahre die Datei mit persönlichen Angaben geschützt auf.");
    } catch (error) { if (currentDraft()) setMessage(error.message || "Der Export konnte nicht vorbereitet werden."); }
    finally { link?.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  async function importFile(event) {
    if (!currentDraft()) return;
    const input = event.target, file = input.files?.[0], ticket = ++reading.current;
    if (!file) return;
    previewRef.current = null; setPreview(null);
    setMessage("");
    try {
      if (file.size > REVIER_PLAN_MAX_BYTES) throw new Error("Die Planungsdatei darf höchstens 32 KB gross sein.");
      const raw = await file.text();
      if (!currentDraft() || reading.current !== ticket) return;
      const next = parseRevierPlan(raw, territory.id);
      previewRef.current = next; setPreview(next);
    } catch (error) { if (currentDraft() && reading.current === ticket) { previewRef.current = null; setPreview(null); setMessage(error.message || "Die Datei konnte nicht gelesen werden."); } }
    finally { if (currentDraft() && reading.current === ticket) input.value = ""; }
  }
  function applyPreview() {
    if (!currentDraft() || previewRef.current !== preview || !preview) return;
    const next = normalizeRevierPlan(preview, territory.id); revision.current++; reading.current++;
    draftRef.current = next; setDraft(next); previewRef.current = null; setPreview(null); setMessage("Die geprüfte Datei wurde in diesen Entwurf übernommen.");
  }
  function choosePlan(event) {
    if (!currentDraft()) return;
    const planId = event.target.value;
    const next = planId ? actionsRef.current.savedPlans.find(plan => plan.id === planId) : createRevierPlan(territory.id);
    if (!next) return;
    revision.current++; reading.current++;
    draftRef.current = normalizeRevierPlan(next, territory.id); setDraft(draftRef.current);
    previewRef.current = null; setPreview(null); setMessage("");
  }
  function savePlan() {
    if (!currentDraft() || typeof actionsRef.current.onSavePlan !== "function") return;
    try {
      const normalized = normalizeRevierPlan(draftRef.current, territory.id);
      if (actionsRef.current.onSavePlan(normalized) !== false && currentDraft()) setMessage("Termin zum Revierentwurf übernommen. Mit «Im Konto speichern» dauerhaft sichern.");
    } catch (error) { if (currentDraft()) setMessage(error.message); }
  }
  function removePlan() {
    if (!currentDraft() || typeof actionsRef.current.onRemovePlan !== "function" || !actionsRef.current.savedPlans.some(plan => plan.id === draftRef.current.id)) return;
    actionsRef.current.onRemovePlan(draftRef.current.id);
  }
  const fields = [
    ["title", "Termin", "text", 100], ["meeting", "Treffpunkt", "text", 240],
    ["startsAt", "Beginn", "datetime-local"], ["endsAt", "Ende", "datetime-local"],
    ["participants", "Team · Namen und Zuständigkeiten", "textarea", 2000], ["tasks", "Aufgaben · eine pro Zeile", "textarea", 2000],
    ["documents", "Unterlagen · Bezeichnungen oder Links", "textarea", 1800], ["contact", "Kontakt für Organisation und Notfälle", "text", 240], ["notes", "Organisatorische Notizen", "textarea", 2000],
  ];
  return <section className={styles.panel} aria-labelledby="revier-planning-title" data-account-scope={accountKey ? "confirmed" : "pending"}>
    <h2 id="revier-planning-title">Drückjagd planen</h2>
    <p className={styles.intro}>Termin, Treffpunkt und Aufgaben für <strong>{territory.name}</strong> zusammenstellen. {onSavePlan ? "Termine zuerst zum Revierentwurf übernehmen und anschliessend im Konto speichern." : "Dein Entwurf bleibt bis zum Verlassen dieser Ansicht im Arbeitsspeicher. Zum Aufbewahren als Datei herunterladen."}</p>
    <PlanNotice plans={savedPlans} territoryId={territory.id} isCurrent={isCurrent} />
    {onSavePlan && <label className={styles.field}>Reviertermine<select aria-label="Reviertermin auswählen" value={savedPlans.some(plan => plan.id === draft.id) ? draft.id : ""} onChange={choosePlan}><option value="">Neuer Termin</option>{savedPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}{plan.startsAt ? ` · ${plan.startsAt.slice(0, 10)}` : ""}</option>)}</select></label>}
    <div className={styles.grid}>{fields.map(([field, label, type, maxLength]) => <label className={`${styles.field} ${field === "notes" ? styles.wide : ""}`} key={field} htmlFor={`revier-plan-${field}`}>
      {label}{type === "textarea" ? <textarea id={`revier-plan-${field}`} value={draft[field]} maxLength={maxLength} rows={3} onChange={event => change(field, event)} /> : <input id={`revier-plan-${field}`} type={type} value={draft[field]} maxLength={maxLength} onChange={event => change(field, event)} />}
    </label>)}</div>
    <p className={styles.hint}>Uhrzeiten gelten für Mitteleuropa mit Sommer-/Winterzeit (Europe/Zurich). Die Kalenderdatei enthält eindeutige UTC-Zeitpunkte. Teilnehmende und Kontakte werden durch diese Planung nicht benachrichtigt.</p>
    <div className={styles.actions}>
      {onSavePlan && <button type="button" className={styles.primary} onClick={savePlan}>Termin zum Revierentwurf übernehmen</button>}
      {onRemovePlan && savedPlans.some(plan => plan.id === draft.id) && <button type="button" onClick={removePlan}>Termin aus Revierentwurf entfernen</button>}
      <button type="button" className={styles.primary} onClick={() => download("json")}>Plan herunterladen</button>
      <button type="button" onClick={() => download("calendar")}>In den Kalender</button>
      <label className={styles.upload}>Plan öffnen<input aria-label="Planungsdatei öffnen" type="file" accept=".json,application/json" onChange={importFile} /></label>
    </div>
    {preview && <section className={styles.preview} aria-label="Importvorschau"><h3>Datei prüfen</h3><p><strong>{preview.title}</strong><br />{preview.startsAt ? preview.startsAt.replace("T", " · ") : "Noch kein Beginn eingetragen"}{preview.meeting && <><br />{preview.meeting}</>}</p><p>Die Übernahme ersetzt den aktuellen Entwurf in diesem Revier.</p><div className={styles.actions}><button type="button" onClick={applyPreview}>Entwurf übernehmen</button><button type="button" onClick={() => { if (!currentDraft() || previewRef.current !== preview) return; reading.current++; previewRef.current = null; setPreview(null); }}>Verwerfen</button></div></section>}
    {message && <p role="status" aria-live="polite" className={styles.message}>{message}</p>}
  </section>;
}

export default function RevierPlanning({ territory, accountKey, savedPlans = [], onSavePlan, onRemovePlan, isCurrent = alwaysCurrent }) {
  const key = JSON.stringify([accountKey || null, territory?.id || null]);
  const address = plannerAddress(), parentGuard = useRef(isCurrent); parentGuard.current = isCurrent;
  const identity = useRef({ key, address });
  if (identity.current.key !== key || identity.current.address !== address || identity.current.retired) identity.current = { key, address };
  const origin = identity.current;
  function currentScope() {
    if (identity.current !== origin || origin.retired) return false;
    if (origin.address === undefined || plannerAddress() !== origin.address) { origin.retired = true; return false; }
    try { return typeof isCurrent === "function" && isCurrent() === true && typeof parentGuard.current === "function" && parentGuard.current() === true; } catch { return false; }
  }
  if (!territory?.id || !accountKey) return <p>Wähle zuerst dein Revier, um einen Termin zu planen.</p>;
  return <Planner key={key} territory={territory} accountKey={accountKey} savedPlans={savedPlans} onSavePlan={onSavePlan} onRemovePlan={onRemovePlan} isCurrent={currentScope} />;
}

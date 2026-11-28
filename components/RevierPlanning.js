import { useEffect, useRef, useState } from "react";
import { createRevierPlan, normalizeRevierPlan, parseRevierPlan, serializeRevierPlan, exportRevierPlanCalendar, REVIER_PLAN_MAX_BYTES } from "../lib/revier-planning";
import styles from "../styles/RevierPlanning.module.css";

function Planner({ territory, accountKey, isCurrent, savedPlans = [], onSavePlan, onRemovePlan }) {
  const [draft, setDraft] = useState(() => savedPlans[0] ? normalizeRevierPlan(savedPlans[0], territory.id) : createRevierPlan(territory.id));
  const [preview, setPreview] = useState(null), [message, setMessage] = useState("");
  const mounted = useRef(false), revision = useRef(0), reading = useRef(0), draftRef = useRef(draft), previewRef = useRef(preview);
  draftRef.current = draft; previewRef.current = preview;
  const renderedRevision = revision.current;
  const live = () => mounted.current && isCurrent();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; reading.current++; revision.current++; }; }, []);
  function change(field, value) {
    if (!live() || revision.current !== renderedRevision) return;
    const next = { ...draftRef.current, [field]: value };
    draftRef.current = next; setDraft(next); setMessage("");
  }
  function download(kind) {
    if (!live() || revision.current !== renderedRevision) return;
    let url, link;
    try {
      const raw = kind === "calendar" ? exportRevierPlanCalendar(draftRef.current, territory.id) : serializeRevierPlan(draftRef.current, territory.id);
      if (!live()) return;
      url = URL.createObjectURL(new Blob([raw], { type: kind === "calendar" ? "text/calendar;charset=utf-8" : "application/json;charset=utf-8" }));
      link = document.createElement("a"); link.href = url; link.download = kind === "calendar" ? "jagdlatein-reviertermin.ics" : "jagdlatein-revierplanung.json";
      document.body.appendChild(link); link.click(); link.remove();
      setMessage(kind === "calendar" ? "Kalenderdatei vorbereitet. Es wurden keine Einladungen versendet." : "Planungsdatei vorbereitet. Bewahre die Datei mit persönlichen Angaben geschützt auf.");
    } catch (error) { if (live()) setMessage(error.message || "Der Export konnte nicht vorbereitet werden."); }
    finally { link?.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  async function importFile(event) {
    if (!live() || revision.current !== renderedRevision) return;
    const file = event.target.files?.[0], ticket = ++reading.current;
    if (!file) return;
    setMessage("");
    try {
      if (file.size > REVIER_PLAN_MAX_BYTES) throw new Error("Die Planungsdatei darf höchstens 32 KB gross sein.");
      const raw = await file.text();
      if (!live() || reading.current !== ticket) return;
      const next = parseRevierPlan(raw, territory.id);
      previewRef.current = next; setPreview(next);
    } catch (error) { if (live() && reading.current === ticket) { previewRef.current = null; setPreview(null); setMessage(error.message || "Die Datei konnte nicht gelesen werden."); } }
    finally { if (live() && reading.current === ticket) event.target.value = ""; }
  }
  function applyPreview() {
    if (!live() || revision.current !== renderedRevision || previewRef.current !== preview || !preview) return;
    const next = normalizeRevierPlan(preview, territory.id); revision.current++; reading.current++;
    draftRef.current = next; setDraft(next); previewRef.current = null; setPreview(null); setMessage("Die geprüfte Datei wurde in diesen Entwurf übernommen.");
  }
  function choosePlan(planId) {
    if (!live() || revision.current !== renderedRevision) return;
    const next = planId ? savedPlans.find(plan => plan.id === planId) : createRevierPlan(territory.id);
    if (!next) return;
    revision.current++; reading.current++;
    draftRef.current = normalizeRevierPlan(next, territory.id); setDraft(draftRef.current);
    previewRef.current = null; setPreview(null); setMessage("");
  }
  function savePlan() {
    if (!live() || revision.current !== renderedRevision || !onSavePlan) return;
    try {
      const normalized = normalizeRevierPlan(draftRef.current, territory.id);
      if (onSavePlan(normalized) !== false && live()) setMessage("Termin zum Revierentwurf übernommen. Mit «Im Konto speichern» dauerhaft sichern.");
    } catch (error) { if (live()) setMessage(error.message); }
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
    {onSavePlan && <label className={styles.field}>Reviertermine<select aria-label="Reviertermin auswählen" value={savedPlans.some(plan => plan.id === draft.id) ? draft.id : ""} onChange={event => choosePlan(event.target.value)}><option value="">Neuer Termin</option>{savedPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}{plan.startsAt ? ` · ${plan.startsAt.slice(0, 10)}` : ""}</option>)}</select></label>}
    <div className={styles.grid}>{fields.map(([field, label, type, maxLength]) => <label className={`${styles.field} ${field === "notes" ? styles.wide : ""}`} key={field} htmlFor={`revier-plan-${field}`}>
      {label}{type === "textarea" ? <textarea id={`revier-plan-${field}`} value={draft[field]} maxLength={maxLength} rows={3} onChange={event => change(field, event.target.value)} /> : <input id={`revier-plan-${field}`} type={type} value={draft[field]} maxLength={maxLength} onChange={event => change(field, event.target.value)} />}
    </label>)}</div>
    <p className={styles.hint}>Uhrzeiten gelten für Mitteleuropa mit Sommer-/Winterzeit (Europe/Zurich). Die Kalenderdatei enthält eindeutige UTC-Zeitpunkte. Teilnehmende und Kontakte werden durch diese Planung nicht benachrichtigt.</p>
    <div className={styles.actions}>
      {onSavePlan && <button type="button" className={styles.primary} onClick={savePlan}>Termin zum Revierentwurf übernehmen</button>}
      {onRemovePlan && savedPlans.some(plan => plan.id === draft.id) && <button type="button" onClick={() => { if (live() && revision.current === renderedRevision) onRemovePlan(draft.id); }}>Termin aus Revierentwurf entfernen</button>}
      <button type="button" className={styles.primary} onClick={() => download("json")}>Plan herunterladen</button>
      <button type="button" onClick={() => download("calendar")}>In den Kalender</button>
      <label className={styles.upload}>Plan öffnen<input aria-label="Planungsdatei öffnen" type="file" accept=".json,application/json" onChange={importFile} /></label>
    </div>
    {preview && <section className={styles.preview} aria-label="Importvorschau"><h3>Datei prüfen</h3><p><strong>{preview.title}</strong><br />{preview.startsAt ? preview.startsAt.replace("T", " · ") : "Noch kein Beginn eingetragen"}{preview.meeting && <><br />{preview.meeting}</>}</p><p>Die Übernahme ersetzt den aktuellen Entwurf in diesem Revier.</p><div className={styles.actions}><button type="button" onClick={applyPreview}>Entwurf übernehmen</button><button type="button" onClick={() => { if (!live() || previewRef.current !== preview) return; reading.current++; previewRef.current = null; setPreview(null); }}>Verwerfen</button></div></section>}
    {message && <p role="status" aria-live="polite" className={styles.message}>{message}</p>}
  </section>;
}

export default function RevierPlanning({ territory, accountKey, savedPlans = [], onSavePlan, onRemovePlan, isCurrent = () => true }) {
  const key = JSON.stringify([accountKey || null, territory?.id || null]);
  const identity = useRef({ key });
  if (identity.current.key !== key) identity.current = { key };
  const origin = identity.current;
  if (!territory?.id || !accountKey) return <p>Wähle zuerst dein Revier, um einen Termin zu planen.</p>;
  return <Planner key={key} territory={territory} accountKey={accountKey} savedPlans={savedPlans} onSavePlan={onSavePlan} onRemovePlan={onRemovePlan} isCurrent={() => identity.current === origin && isCurrent()} />;
}

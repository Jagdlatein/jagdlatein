import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createRevierPlan, normalizeRevierPlan, parseRevierPlan, serializeRevierPlan, exportRevierPlanCalendar, localRevierTimeToUtc, REVIER_PLAN_MAX_BYTES } from "../lib/revier-planning";
import styles from "../styles/RevierPlanning.module.css";
import RevierStands from "./RevierStands";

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

function Planner({ territory, accountKey, isCurrent, savedPlans = [], onSavePlan, onRemovePlan, onSaveAccount, disabled, planGuard }) {
  const [draft, setDraft] = useState(() => savedPlans[0] ? normalizeRevierPlan(savedPlans[0], territory.id) : createRevierPlan(territory.id));
  const [preview, setPreview] = useState(null), [message, setMessage] = useState("");
  const mounted = useRef(false), revision = useRef(0), reading = useRef(0), draftRef = useRef(draft), previewRef = useRef(preview);
  const actionsRef = useRef(null); actionsRef.current = { savedPlans, onSavePlan, onRemovePlan, onSaveAccount };
  const uncommitted = useRef(false);
  // The paste field stays separate from the roster until the explicit add.
  // Keep the live value to also stop a save before React renders the edit.
  const [names, setNames] = useState("");
  const namesRef = useRef(""), addNames = useRef(null);
  const confirmPoint = useRef(null), saveButton = useRef(null);
  const hasNames = !!names.trim();
  function changeNames(value) {
    if (!currentDraft()) return;
    namesRef.current = value; setNames(value);
    reading.current++; previewRef.current = null; setPreview(null);
    setSwitchTo(null); setMessage("");
  }
  // The map preview is transient. It never enters the plan, exports or undo history.
  const [standPreview, renderStandPreview] = useState(null);
  const pendingPoint = useRef(null);
  const incomplete = () => !!(pendingPoint.current || standPreview || hasNames || namesRef.current.trim());
  function setStandPreview(next) {
    pendingPoint.current = next;
    renderStandPreview(next);
    setSwitchTo(null);
    setMessage("");
  }
  const [switchTo, renderSwitch] = useState(null);
  const pendingSwitch = useRef(null);
  function setSwitchTo(target) {
    pendingSwitch.current = target;
    renderSwitch(target);
  }
  // The shared navigation and account button have no access to the private
  // input. Lead back to the unfinished step without accepting it on behalf
  // of the user. A discarded plan reverts to its last accepted version.
  useImperativeHandle(planGuard, () => () => {
    if (!mounted.current) return false;
    let action;
    if (pendingPoint.current) action = confirmPoint.current;
    else if (namesRef.current.trim()) action = addNames.current;
    else if (uncommitted.current) {
      const from = draftRef.current;
      const id = actionsRef.current.savedPlans.some(plan => plan.id === from.id) ? from.id : "";
      setSwitchTo({ id, from, reset: true });
      action = saveButton.current;
    } else return false;
    action?.focus({ preventScroll: true });
    action?.scrollIntoView?.({ block: "center" });
    return true;
  }, []);
  function confirmSwitch(discard) {
    if (!switchTo || pendingSwitch.current !== switchTo || !currentDraft() || draftRef.current !== switchTo.from) return;
    if (discard) loadPlan(switchTo.id);
    else setSwitchTo(null);
  }
  useEffect(() => {
    const warn = event => {
      if (!uncommitted.current && !pendingPoint.current && !namesRef.current.trim()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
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
    update({ ...draftRef.current, [field]: value });
  }
  function update(next) {
    uncommitted.current = true;
    setSwitchTo(null);
    reading.current++; previewRef.current = null; setPreview(null);
    draftRef.current = next; setDraft(next); setMessage("");
    return true;
  }
  function download(kind) {
    if (!currentDraft() || incomplete()) return;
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
    if (!currentDraft() || hasNames || namesRef.current.trim()) return;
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
    if (!currentDraft() || hasNames || namesRef.current.trim() || previewRef.current !== preview || !preview) return;
    const next = normalizeRevierPlan(preview, territory.id); revision.current++; reading.current++;
    namesRef.current = ""; setNames("");
    uncommitted.current = true; setStandPreview(null);
    draftRef.current = next; setDraft(next); previewRef.current = null; setPreview(null); setMessage("Die geprüfte Datei wurde in diesen Entwurf übernommen.");
  }
  function choosePlan(event) {
    if (!currentDraft()) return;
    const planId = event.target.value;
    if (uncommitted.current || pendingPoint.current || namesRef.current.trim()) { setSwitchTo({ id: planId, from: draftRef.current }); return; }
    loadPlan(planId);
  }
  function loadPlan(planId) {
    if (!currentDraft()) return;
    const next = planId ? actionsRef.current.savedPlans.find(plan => plan.id === planId) : createRevierPlan(territory.id);
    if (!next) return;
    revision.current++; reading.current++;
    namesRef.current = ""; setNames("");
    uncommitted.current = false; setStandPreview(null);
    draftRef.current = normalizeRevierPlan(next, territory.id); setDraft(draftRef.current);
    previewRef.current = null; setPreview(null); setMessage("");
  }
  function savePlan(saveAccount = false) {
    if (!currentDraft() || incomplete() || typeof actionsRef.current.onSavePlan !== "function") return;
    try {
      const normalized = normalizeRevierPlan(draftRef.current, territory.id);
      if (actionsRef.current.onSavePlan(normalized) !== false && currentDraft()) {
        uncommitted.current = false; setSwitchTo(null);
        if (saveAccount === true && actionsRef.current.onSaveAccount) { setMessage(""); actionsRef.current.onSaveAccount(); }
        else setMessage("Termin zum Revierentwurf übernommen. Mit «Im Konto speichern» dauerhaft sichern.");
      } else if (currentDraft()) setMessage("Termin nicht übernommen. Prüfe die Angaben und die Grenze von zehn Terminen pro Revier.");
    } catch (error) { if (currentDraft()) setMessage(error.message); }
  }
  function removePlan() {
    if (!currentDraft() || incomplete() || typeof actionsRef.current.onRemovePlan !== "function" || !actionsRef.current.savedPlans.some(plan => plan.id === draftRef.current.id)) return;
    actionsRef.current.onRemovePlan(draftRef.current.id);
  }
  const fields = [
    ["title", "Termin", "text", 100], ["meeting", "Treffpunkt", "text", 240],
    ["startsAt", "Beginn", "datetime-local"], ["endsAt", "Ende", "datetime-local"],
    ["contact", "Kontakt für die Teilnehmenden", "text", 240],
    ["participants", "Team und Zuständigkeiten · Freitext", "textarea", 2000], ["tasks", "Aufgaben · eine pro Zeile", "textarea", 2000],
    ["documents", "Unterlagen · Bezeichnungen oder Links", "textarea", 1800], ["notes", "Organisatorische Notizen", "textarea", 2000],
  ];
  function renderField([field, label, type, maxLength]) {
    const props = { id: `revier-plan-${field}`, value: draft[field], maxLength, disabled, onChange: event => change(field, event) };
    return <label className={`${styles.field} ${field === "contact" ? styles.wide : ""}`} key={field} htmlFor={props.id}>
      {label}{type === "textarea" ? <textarea {...props} rows={3} /> : <input {...props} type={type} />}
    </label>;
  }
  const currentPlan = () => currentDraft() && draftRef.current === draft && pendingPoint.current === standPreview && namesRef.current === names;
  const blocked = !!standPreview || hasNames;
  return <section className={styles.panel} aria-labelledby="revier-planning-title" data-account-scope={accountKey ? "confirmed" : "pending"}>
    <h2 id="revier-planning-title">Drückjagd planen</h2>
    <p className={styles.intro}><strong>{territory.name}</strong> · {onSavePlan ? "Personen eintragen, Stände markieren und einzeln teilen." : "Dein Entwurf bleibt bis zum Verlassen dieser Ansicht im Arbeitsspeicher. Zum Aufbewahren als Datei herunterladen."}</p>
    <PlanNotice plans={savedPlans} territoryId={territory.id} isCurrent={isCurrent} />
    {onSavePlan && <label className={styles.field}>Reviertermine<select aria-label="Reviertermin auswählen" value={savedPlans.some(plan => plan.id === draft.id) ? draft.id : ""} onChange={choosePlan}><option value="">Neuer Termin</option>{savedPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}{plan.startsAt ? ` · ${plan.startsAt.slice(0, 10)}` : ""}</option>)}</select></label>}
    {switchTo && !switchTo.reset && <div className={styles.preview} role="alert">
      <p>Beim Wechsel gehen deine noch nicht übernommenen Eingaben verloren.</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => confirmSwitch(false)}>Hier bleiben</button>
        <button type="button" onClick={() => confirmSwitch(true)}>Verwerfen und wechseln</button>
      </div>
    </div>}
    <div className={styles.grid}>{fields.slice(0, 5).map(renderField)}</div>
    <RevierStands key={renderedRevision} territory={territory} draft={draft} isCurrent={currentPlan} disabled={!!disabled}
      names={names} setNames={changeNames} addNamesRef={addNames} confirmPointRef={confirmPoint}
      standPreview={standPreview} onPreview={point => { if (currentPlan()) setStandPreview(point); }}
      onChange={stands => {
        if (!currentPlan()) return false;
        if (standPreview) setStandPreview(null);
        const next = { ...draft, stands };
        if (!stands.length) delete next.stands;
        return update(next);
      }} />
    {onSaveAccount && onSavePlan && <div className={styles.actions}>
      <button type="button" ref={saveButton} className={styles.primary} disabled={disabled || blocked} onClick={() => savePlan(true)}>Plan im Konto speichern</button>
      {switchTo?.reset && <><span role="alert">Der Plan hat offene Änderungen. Speichere sie zuerst oder verwirf sie.</span>
        <button type="button" disabled={disabled || blocked} onClick={() => confirmSwitch(true)}>Planänderungen verwerfen</button></>}
      <small>{standPreview ? "Zuerst den Stand bestätigen oder abbrechen." : hasNames ? "Zuerst die Namen zur Liste hinzufügen oder die Eingabe abbrechen." : <>{uncommitted.current && "Geänderter Plan. "}Speichert auch alle offenen Revieränderungen.</>}</small>
    </div>}
    <details className={styles.more}>
      <summary>Aufgaben, Unterlagen und Notizen</summary>
      <div className={styles.grid}>{fields.slice(5).map(renderField)}</div>
    </details>
    <details className={styles.more} open={preview ? true : undefined}>
      <summary>Datei, Kalender und Revierentwurf</summary>
    <p className={styles.hint}>Uhrzeiten gelten für Mitteleuropa mit Sommer-/Winterzeit (Europe/Zurich). Die Kalenderdatei enthält die Freitexte, aber keine Standliste. Die Planungsdatei enthält den ganzen Plan. Es werden keine Einladungen verschickt.</p>
    <div className={styles.actions}>
      {onSavePlan && <button type="button" className={styles.primary} disabled={blocked} onClick={savePlan}>Termin zum Revierentwurf übernehmen</button>}
      {onRemovePlan && savedPlans.some(plan => plan.id === draft.id) && <button type="button" disabled={blocked} onClick={removePlan}>Termin aus Revierentwurf entfernen</button>}
      <button type="button" className={styles.primary} disabled={blocked} onClick={() => download("json")}>Plan herunterladen</button>
      <button type="button" disabled={blocked} onClick={() => download("calendar")}>In den Kalender</button>
      <label className={styles.upload}>Plan öffnen<input aria-label="Planungsdatei öffnen" disabled={hasNames} type="file" accept=".json,application/json" onChange={importFile} /></label>
    </div>
    {preview && <section className={styles.preview} aria-label="Importvorschau"><h3>Datei prüfen</h3><p><strong>{preview.title}</strong><br />{preview.startsAt ? preview.startsAt.replace("T", " · ") : "Noch kein Beginn eingetragen"}{preview.meeting && <><br />{preview.meeting}</>}{preview.stands && <><br />{preview.stands.length} Personen · {preview.stands.filter(row => row.point).length} markiert</>}</p><p>Die Übernahme ersetzt den aktuellen Entwurf in diesem Revier.</p><div className={styles.actions}><button type="button" onClick={applyPreview}>Entwurf übernehmen</button><button type="button" onClick={() => { if (!currentDraft() || previewRef.current !== preview) return; reading.current++; previewRef.current = null; setPreview(null); }}>Verwerfen</button></div></section>}
    </details>
    {message && <p role="status" aria-live="polite" className={styles.message}>{message}</p>}
  </section>;
}

export default function RevierPlanning({ territory, accountKey, savedPlans = [], onSavePlan, onRemovePlan, onSaveAccount, disabled, planGuard, isCurrent = alwaysCurrent }) {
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
  return <Planner key={key} territory={territory} accountKey={accountKey} savedPlans={savedPlans} onSavePlan={onSavePlan} onRemovePlan={onRemovePlan} onSaveAccount={onSaveAccount} disabled={disabled} planGuard={planGuard} isCurrent={currentScope} />;
}

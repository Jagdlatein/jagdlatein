import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { examProfileLawHref } from "../lib/exam-profile";
import { boundaryPreview } from "../lib/revier-core";
import { normalizeRevierPlan, serializeRevierPlan, exportRevierPlanCalendar, REVIER_PLAN_TIME_ZONE } from "../lib/revier-planning";
import { REVIER_TEAM_UUID_PATTERN } from "../lib/revier-team-core";
import { downloadRevierFile } from "../lib/revier-client";
import RevierWeather from "./RevierWeather";
import RevierBoundaryNotice from "./RevierBoundaryNotice";
import styles from "../styles/RevierPlanning.module.css";

const alwaysCurrent = () => true;
const planFields = [["meeting", "Treffpunkt"], ["participants", "Teilnehmende und Zuständigkeiten"], ["tasks", "Aufgaben"],
  ["documents", "Unterlagen"], ["contact", "Kontakt"], ["notes", "Notizen"]];
function civilTime(value) {
  if (!value) return "Noch nicht festgelegt";
  const [calendar, time] = value.split("T"), [year, month, day] = calendar.split("-");
  return `${day}.${month}.${year} · ${time}`;
}

// Read-only shared records. Exports are explicit local downloads. Rendering or
// selecting a shared territory never contacts Google or a weather provider.
export default function RevierTeamInfo({ territory, accountKey, scopeKey = "", isCurrent = alwaysCurrent }) {
  const key = JSON.stringify([scopeKey, accountKey || null, territory?.id || null]);
  const identity = useRef({ key }); if (identity.current.key !== key) identity.current = { key };
  const origin = identity.current, mounted = useRef(null), parentGuard = useRef(isCurrent), loggedOut = useRef(false);
  parentGuard.current = isCurrent;
  const [message, setMessage] = useState(null), [closed, setClosed] = useState(false);
  const weatherDetails = useRef(null), weatherPanelRef = useRef(null);
  const [weatherPanel, setWeatherPanel] = useState(null);
  function parentActive() {
    try { return typeof isCurrent === "function" && isCurrent() === true && typeof parentGuard.current === "function" && parentGuard.current() === true; } catch { return false; }
  }
  const live = () => mounted.current === origin && identity.current === origin && !loggedOut.current && parentActive();
  const weatherCurrent = panel => live() && !!panel && panel.origin === origin && weatherPanelRef.current === panel && weatherDetails.current === panel.element && panel.element.open === true;
  function toggleWeather(event) {
    if (!live()) return;
    const element = event.currentTarget;
    if (element !== weatherDetails.current || event.target !== element) return;
    const panel = element.open ? { origin, element } : null;
    weatherPanelRef.current = panel; setWeatherPanel(panel);
  }
  function retireWeather() {
    if (!live() || !weatherDetails.current?.open) return;
    weatherPanelRef.current = null; setWeatherPanel(null);
  }
  useEffect(() => {
    mounted.current = origin;
    const logout = () => { loggedOut.current = true; setClosed(true); setMessage(null); };
    window.addEventListener("jagdlatein-logout", logout);
    return () => { if (mounted.current === origin) mounted.current = null; if (weatherPanelRef.current?.origin === origin) weatherPanelRef.current = null; window.removeEventListener("jagdlatein-logout", logout); };
  }, [origin]);
  const preview = useMemo(() => boundaryPreview(territory?.boundary), [territory?.boundary]);
  const { plans, invalidPlans } = useMemo(() => {
    const plans = []; let invalidPlans = false;
    const input = territory?.plans;
    if (input !== undefined && (!Array.isArray(input) || input.length > 10)) return { plans, invalidPlans: true };
    for (const candidate of input || []) {
      try { plans.push(normalizeRevierPlan(candidate, territory.id)); } catch { invalidPlans = true; }
    }
    return { plans, invalidPlans };
  }, [territory?.plans, territory?.id]);
  if (!territory?.id || !REVIER_TEAM_UUID_PATTERN.test(accountKey || "") || !parentActive() || loggedOut.current || closed) return null;
  const visibleMessage = message?.origin === origin ? message.text : "";
  function downloadPlan(plan, kind) {
    if (!live()) return;
    try {
      const content = kind === "calendar" ? exportRevierPlanCalendar(plan, territory.id) : serializeRevierPlan(plan, territory.id);
      if (!live()) return;
      downloadRevierFile(content, `jagdlatein-gruppenplan-${territory.id}-${plan.id}.${kind === "calendar" ? "ics" : "json"}`,
        kind === "calendar" ? "text/calendar;charset=utf-8" : "application/json;charset=utf-8");
      if (live()) setMessage({ origin, text: kind === "calendar" ? "Kalenderdatei vorbereitet. Es wurden keine Einladungen versendet." : "Planungsdatei vorbereitet. Bewahre die persönlichen Angaben geschützt auf." });
    } catch (error) { if (live()) setMessage({ origin, text: error.message || "Der Plan konnte nicht exportiert werden." }); }
  }
  const guardLink = event => { if (!live()) event.preventDefault(); };
  return <div aria-label={`Wissen und Einsatzpläne für ${territory.name}`}>
    <nav aria-label={`Lerninhalte für ${territory.name}`} className={styles.actions}>
      <Link href={examProfileLawHref(territory)} prefetch={false} onClick={guardLink}>Regionales Recht</Link>
      <Link href="/lernen/wildjahr" prefetch={false} onClick={guardLink}>Wildjahr</Link>
      <Link href="/lernen/wissen-fuers-revier" prefetch={false} onClick={guardLink}>Wissen fürs Revier</Link>
    </nav>
    {preview && <figure style={{ marginInline: 0 }}>
      <svg viewBox={preview.viewBox} role="img" aria-label={`Schematische eigene Fläche von ${territory.name}`} style={{ width: "100%", maxWidth: 360, height: "auto", background: "#f7f2e6", borderRadius: 12 }}>
        <path d={preview.path} fillRule="evenodd" fill="#d8e7d5" stroke="#2c5137" strokeWidth="2" />
      </svg>
      <figcaption className={styles.hint}>{territory.boundarySource ? 'Schematische Grenzvorschau. Kein Google-Luftbild und keine Bestätigung der heute geltenden Grenze.' : 'Schematische Vorschau der selbst erfassten Fläche. Kein Google-Luftbild und keine amtliche Reviergrenze.'}</figcaption>
      <RevierBoundaryNotice source={territory.boundarySource} />
    </figure>}
    <section aria-label={`Gemeinsame Einsatzpläne für ${territory.name}`}>
      <h4>Einsatzpläne</h4>
      {!plans.length && !invalidPlans && <p>Noch kein Einsatzplan für dieses Gruppenrevier geteilt.</p>}
      {invalidPlans && <p role="alert">Ein geteilter Einsatzplan ist ungültig und kann nicht angezeigt oder exportiert werden.</p>}
      {plans.map(plan => <article key={plan.id} style={{ borderTop: "1px solid #d8ceba", paddingBlock: 12 }}>
        <h5 style={{ fontSize: "1.05rem", marginBlock: "8px" }}>{plan.title}</h5>
        <dl>
          <dt><strong>Beginn</strong></dt><dd style={{ marginInlineStart: 0, marginBottom: 8 }}>{civilTime(plan.startsAt)}</dd>
          <dt><strong>Ende</strong></dt><dd style={{ marginInlineStart: 0, marginBottom: 8 }}>{civilTime(plan.endsAt)}</dd>
          {planFields.map(([field, label]) => <div key={field}><dt><strong>{label}</strong></dt><dd style={{ marginInlineStart: 0, marginBottom: 8, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{plan[field] || "Nicht eingetragen"}</dd></div>)}
        </dl>
        <p className={styles.hint}>Uhrzeiten: {REVIER_PLAN_TIME_ZONE}, mit Sommer- und Winterzeit. Dieser geteilte Plan wird hier nur gelesen.</p>
        <div className={styles.actions}>
          <button type="button" onClick={() => downloadPlan(plan, "json")}>Plan als JSON herunterladen</button>
          <button type="button" disabled={!plan.startsAt || !plan.endsAt} onClick={() => downloadPlan(plan, "calendar")}>Termin als Kalenderdatei</button>
        </div>
      </article>)}
      {plans.length > 0 && <p className={styles.hint}>Exporte können persönliche Angaben enthalten. Die Kalenderdatei versendet keine Einladungen.</p>}
    </section>
    {visibleMessage && <p role="status" className={styles.message}>{visibleMessage}</p>}
    <details key={key} ref={weatherDetails} onToggle={toggleWeather}>
      <summary onClick={retireWeather}>Wetter für dieses Gruppenrevier</summary>
      {weatherCurrent(weatherPanel) && <RevierWeather key={key} territory={territory} accountKey={accountKey} isCurrent={() => weatherCurrent(weatherPanel)} />}
    </details>
  </div>;
}

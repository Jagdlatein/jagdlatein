import { useEffect, useRef, useState } from "react";
import { groupTaskLines, newGroupTerm, toggleGroupTask, withGroupTerm } from "../lib/revier-group-tasks";
import styles from "../styles/RevierGroupTasks.module.css";
import AppIcon from "./AppIcon";

const date = text => text.slice(0, 10).split("-").reverse().join(".") + " · " + text.slice(11);
const when = plan => plan.startsAt ? date(plan.startsAt) + (plan.endsAt ? " – " +
  (plan.startsAt.slice(0, 10) === plan.endsAt.slice(0, 10) ? plan.endsAt.slice(11) : date(plan.endsAt)) : "") : "Ohne Datum";

export default function RevierGroupTasks({ team, territory, personalSettings, disabled, current, onEdit, onSave }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const active = useRef(null), mounted = useRef(false), latest = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const editing = ["owner", "editor"].includes(team.role);
  const plans = [...(territory.plans || [])].sort((a, b) => (a.startsAt || "z").localeCompare(b.startsAt || "z"));
  const open = plans.reduce((n, plan) => n + groupTaskLines(plan.tasks).filter(task => !task.done).length, 0);
  const sources = personalSettings?.territories.flatMap(area => (area.plans || []).map(plan => ({ area, plan }))) || [];
  const owner = { team, territory, personalSettings, disabled, draft };
  if (!latest.current || Object.keys(owner).some(key => owner[key] !== latest.current[key])) latest.current = owner;
  const ticket = latest.current;
  const live = () => mounted.current && latest.current === ticket && !disabled && editing && current();
  const ready = () => live() && active.current === draft && (!draft?.source || draft.source === personalSettings);
  function replace(next) {
    active.current = next;
    setDraft(next);
    setError("");
  }
  function begin(original = null, template = null) {
    if (!ready() || draft) return;
    try {
      const value = original || newGroupTerm(territory.id, template);
      if (!onEdit(true)) return;
      replace({ session: {}, value, original, source: template ? personalSettings : null });
    } catch (problem) { setError(problem.message); }
  }
  function change(field, event) {
    if (!live() || !draft || draft.session !== active.current?.session || draft.deleting || active.current.deleting || draft.source && draft.source !== personalSettings) return;
    const next = { ...active.current, value: { ...active.current.value, [field]: event.target.value } };
    replace(next);
  }
  function commit(original, value, index) {
    if (!ready()) return;
    try {
      if (index !== undefined) value = toggleGroupTask(original, index);
      if (value && !value.startsAt && !value.tasks.trim() && !original)
        throw new Error("Bitte einen Beginn oder mindestens eine Aufgabe eintragen.");
      const settings = withGroupTerm(team, territory, original, value);
      if (ready()) { setError(""); onSave(settings); }
    } catch (problem) { if (ready()) setError(problem.message); }
  }
  function cancel() {
    if (live() && active.current === draft && onEdit(false)) replace(null);
  }

  return <div className={styles.agenda} data-group-tasks="" data-usage-private="">
    <h4><AppIcon name="calendar" size={18} /> Termine &amp; Aufgaben{open > 0 && <span>{open} offen</span>}</h4>
    {error && <p role="alert">{error}</p>}
    {draft ? <form onSubmit={event => { event.preventDefault(); if (!draft.deleting) commit(draft.original, draft.value); }}>
      {draft.source && <p>{draft.source === personalSettings
        ? "Nur Titel und Uhrzeit sind übernommen. Prüfe die Angaben vor dem Teilen."
        : "Die Vorlage hat sich geändert. Bitte abbrechen und erneut wählen."}</p>}
      <fieldset disabled={disabled || draft.deleting || !!draft.source && draft.source !== personalSettings}>
        <label>Titel<input required maxLength={100} value={draft.value.title} placeholder="z. B. Revierpflege" onChange={event => change("title", event)} /></label>
        <label>Beginn<input type="datetime-local" value={draft.value.startsAt} onChange={event => change("startsAt", event)} /></label>
        <label>Ende<input type="datetime-local" value={draft.value.endsAt} onChange={event => change("endsAt", event)} /></label>
        <label>Treffpunkt<input maxLength={240} value={draft.value.meeting} onChange={event => change("meeting", event)} /></label>
        <label>Aufgaben · eine pro Zeile<textarea rows={3} maxLength={2000} placeholder="Lena – Batterien wechseln" value={draft.value.tasks} onChange={event => change("tasks", event)} /></label>
        <p>Alle Gruppenmitglieder sehen diese Angaben. Uhrzeiten gelten vor Ort. Eine Aufgabe ohne Datum ist möglich.</p>
        <button type="submit">Für Gruppe speichern</button>
      </fieldset>
      <div className={styles.tools}>
        <button type="button" disabled={disabled} onClick={cancel}>Abbrechen</button>
        {draft.original && !draft.deleting && <button type="button" disabled={disabled} onClick={() => {
          if (ready()) replace({ ...draft, deleting: true });
        }}>Entfernen</button>}
      </div>
      {draft.deleting && <div role="group" aria-label="Termin entfernen">
        <p>Termin «{draft.original.title}» mit allen Aufgaben und weiteren Angaben für die ganze Gruppe löschen?</p>
        <button type="button" disabled={disabled} onClick={() => commit(draft.original, null)}>Für alle löschen</button>
        <button type="button" disabled={disabled} onClick={() => { if (ready()) replace({ ...draft, deleting: false }); }}>Behalten</button>
      </div>}
    </form> : <>
      {!plans.length && <p>Noch keine gemeinsamen Termine.</p>}
      {editing && plans.some(plan => plan.tasks) && <p>Häkchen werden sofort für die Gruppe gespeichert.</p>}
      {plans.map(plan => <article key={plan.id}>
        <strong>{plan.title}</strong>
        <p>{when(plan)}{plan.meeting && " · " + plan.meeting}</p>
        {groupTaskLines(plan.tasks).map(({ index, done, label }) => <label key={index} className={styles.task}>
          <input type="checkbox" disabled={disabled || !editing} checked={done} onChange={() => commit(plan, null, index)} />
          <span>{label}</span>
        </label>)}
        {editing && <button type="button" disabled={disabled} onClick={() => begin(plan)}>Termin bearbeiten</button>}
      </article>)}
      {editing && plans.length < 10 && <div className={styles.tools}>
        <button type="button" disabled={disabled} onClick={() => begin()}>+ Termin oder Aufgabe</button>
        {sources.length > 0 && <select aria-label="Privaten Termin als Vorlage verwenden" disabled={disabled} value="" onChange={event => {
          if (!ready()) return;
          const item = sources.find((_, index) => String(index) === event.target.value);
          if (item) begin(null, item.plan);
        }}>
          <option value="">Vorlage · nur Titel und Zeit</option>
          {sources.map(({ area, plan }, index) => <option key={index} value={index}>{area.name} · {plan.title} · {when(plan)}</option>)}
        </select>}
      </div>}
    </>}
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_PLAN_STANDS, normalizePlanStands, normalizeStandPoint } from "../lib/revier-planning";
import { revierCoordinateText } from "../lib/revier-coordinate-text";
import RevierStandMap from "./RevierStandMap";
import RevierStandShare from "./RevierStandShare";
import styles from "../styles/RevierStands.module.css";

const empty = [];
export default function RevierStands({ draft, territory, onChange, isCurrent, disabled }) {
  const stands = draft.stands || empty;
  const [names, setNames] = useState("");
  const [adding, setAdding] = useState(false);
  const [selection, setSelection] = useState({ id: stands[0]?.id, placing: false });
  const [undo, setUndo] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const focusAfterAdd = useRef(false);
  const current = useRef(null), live = useRef(false), map = useRef(null);
  const active = stands.find(row => row.id === selection.id) || stands[0];
  const placing = !!active && selection.placing;
  const open = stands.filter(row => !row.point);
  const pending = open.find(row => row !== active);
  const needle = filter.trim().toLocaleLowerCase("de");
  const rows = needle ? stands.filter(s => [s.name, s.label, String(s.number)].some(text => text.toLocaleLowerCase("de").includes(needle))) : stands;
  const origin = useMemo(() => ({}), [draft, selection, disabled, territory]);
  current.current = origin;
  const enabled = () => live.current && !disabled && current.current === origin && isCurrent();
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  function focusMap() {
    if (window.matchMedia?.("(max-width:859px)").matches) map.current?.scrollIntoView?.({ block: "start" });
  }
  useEffect(() => {
    if (!focusAfterAdd.current) return;
    focusAfterAdd.current = false;
    if (isCurrent()) focusMap();
  }, [stands]);
  function select(id, place = false, scroll = false) {
    if (!enabled() || !stands.some(row => row.id === id)) return;
    current.current = null;
    setSelection({ id, placing: place }); setError("");
    if (scroll) focusMap();
  }
  function update(next, id, mark, history = true) {
    if (!enabled() || !onChange(next)) return false;
    current.current = null;
    if (history) setUndo({ stands, id: active?.id });
    setSelection({ id, placing: mark }); setError("");
    return true;
  }
  function add() {
    if (!enabled() || !names.trim()) return;
    try {
      const lines = names.split(/\r\n?|\n/).map(s => s.trim()).filter(Boolean);
      if (stands.length + lines.length > MAX_PLAN_STANDS) throw Error("Es sind höchstens 100 Personen möglich.");
      let number = Math.max(0, ...stands.map(s => s.number));
      const used = new Set(stands.map(s => s.number));
      const more = lines.map(name => {
        do { number = number === 999 ? 1 : number + 1; } while (used.has(number));
        used.add(number);
        return { id: crypto.randomUUID(), number, name, label: "", point: null };
      });
      normalizePlanStands(more);
      if (update([...stands, ...more], more[0].id, true)) {
        focusAfterAdd.current = true; setNames(""); setAdding(false); setFilter("");
      }
    } catch (problem) { setError(problem.message); }
  }
  function changePerson(fields) {
    if (!enabled() || !active) return;
    const next = stands.map(s => s === active ? { ...s, ...fields } : s);
    if (update(next, active.id, placing, false)) setUndo(null);
  }
  function mark(id, point) {
    if (!enabled() || !placing || id !== active.id) return;
    try {
      const position = normalizeStandPoint(point);
      const next = stands.map(row => row === active ? { ...row, point: position } : row);
      normalizePlanStands(next);
      update(next, id, false);
    } catch (problem) { setError(problem.message); }
  }
  function changeFacility(event) {
    if (!enabled() || !placing) return;
    const facility = territory.facilities.find(row => row.id === event.target.value);
    if (facility) mark(active.id, facility.position);
  }
  function restore() {
    if (!enabled() || !undo) return;
    if (update(undo.stands, undo.id, false, false)) { setUndo(null); setFilter(""); }
  }
  function remove() {
    if (!enabled()) return;
    const next = stands.filter(row => row !== active);
    if (update(next, next[0]?.id, false)) setFilter("");
  }
  const showAdd = adding || !stands.length;
  return <section className={styles.stands} aria-labelledby="stand-list-title">
    <div className={styles.header}>
      <h3 id="stand-list-title">Standplan</h3>
      <span role="status">{stands.length ? `${stands.length - open.length} von ${stands.length} gesetzt` : "Teilnehmerliste"}</span>
    </div>
    <p>Geplante Standplätze, keine Live-Ortung.</p>
    <div className={styles.layout}>
      <div className={styles.list}>
        {!showAdd && <button type="button" className={styles.add} disabled={stands.length >= MAX_PLAN_STANDS || disabled} onClick={() => { if (enabled()) setAdding(true); }}>＋ Personen hinzufügen</button>}
        {showAdd && <div className={styles.adding}>
          <label>Namen oder Kürzel<textarea aria-label="Namen oder Kürzel" value={names} rows={3} maxLength={6200} placeholder={"Ein Name pro Zeile"} onChange={event => { if (enabled()) { setNames(event.target.value); setError(""); } }} /></label>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={!names.trim() || disabled} onClick={add}>Zur Liste hinzufügen</button>
            {stands.length > 0 && <button type="button" onClick={() => { if (enabled()) { setAdding(false); setNames(""); setError(""); } }}>Abbrechen</button>}
          </div>
        </div>}
        {stands.length > 6 && <input type="search" value={filter} onChange={event => { if (enabled()) setFilter(event.target.value); }} placeholder="Name, Nummer oder Stand" aria-label="Standliste filtern" />}
        {stands.length > 0 && <div className={styles.rows} aria-label="Teilnehmende" role="group">
          {rows.map(row => <button type="button" key={row.id} aria-pressed={row === active} onClick={() => select(row.id, !row.point, true)}>
            <b>{row.number}</b>
            <span>{row.name || "Name fehlt"}{row.label && <small>{row.label}</small>}</span>
            <small>{row.point ? "✓ gesetzt" : "offen"}</small>
          </button>)}
          {!rows.length && <p>Kein passender Eintrag.</p>}
        </div>}
        {undo && <button type="button" className={styles.quiet} onClick={restore}>↶ Rückgängig</button>}
        {error && showAdd && <p role="alert" className={styles.error}>{error}</p>}
      </div>
      {active && <div className={styles.editor}>
        <div className={styles.current} ref={map}>
          <h4>Nr. {active.number} · {active.name || "Name fehlt"}</h4>
          <p aria-live="polite">{placing ? "Tippe den Standplatz auf der Karte an." : active.point ? `Markiert · ${revierCoordinateText(active.point)}` : "Noch kein Stand eingetragen"}</p>
        </div>
        <RevierStandMap territory={territory} stands={stands} activeId={active.id} placing={placing}
          onSelect={id => select(id)} onPlace={mark} isCurrent={isCurrent} disabled={disabled} />
        {error && !showAdd && <p role="alert" className={styles.error}>{error}</p>}
        {placing && territory.facilities?.length > 0 && <label>Oder Einrichtung übernehmen
          <select aria-label="Einrichtung als Stand" value="" onChange={changeFacility}>
            <option value="">Einrichtung wählen</option>
            {territory.facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>}
        <div className={styles.actions}>
          <button type="button" onClick={() => select(active.id, !placing)}>{placing ? "Markieren abbrechen" : active.point ? "Verschieben" : "Stand setzen"}</button>
          {pending && <button type="button" className={styles.primary} onClick={() => { if (enabled()) { select(pending.id, true, true); setFilter(""); } }}>Nächster offener Stand</button>}
        </div>
        <details className={styles.edit} key={active.id}>
          <summary>{active.label || "Bezeichnung und Name bearbeiten"}</summary>
          <label>Name oder Kürzel<input maxLength={60} value={active.name} onChange={event => { if (enabled()) changePerson({ name: event.target.value }); }} /></label>
          <label>Standbezeichnung<input placeholder="z. B. Waldweg" maxLength={60} value={active.label} onChange={event => { if (enabled()) changePerson({ label: event.target.value }); }} /></label>
          <div className={styles.actions}>
            {active.point && <button type="button" onClick={() => update(stands.map(row => row === active ? { ...row, point: null } : row), active.id, false)}>Punkt lösen</button>}
            <button type="button" className={styles.remove} onClick={remove}>Person entfernen</button>
          </div>
        </details>
        <RevierStandShare draft={draft} territory={territory} active={active} isCurrent={enabled} />
      </div>}
    </div>
  </section>;
}

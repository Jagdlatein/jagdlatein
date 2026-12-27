import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_PLAN_STANDS, normalizePlanStands, normalizeStandPoint } from "../lib/revier-planning";
import { revierCoordinateText } from "../lib/revier-coordinate-text";
import RevierStandMap from "./RevierStandMap";
import RevierStandShare from "./RevierStandShare";
import styles from "../styles/RevierStands.module.css";

const empty = [];
const samePoint = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

function matchingStands(stands, filter) {
  const needle = filter.trim().toLocaleLowerCase("de");
  if (!needle) return stands;
  return stands.filter(row => [row.name, row.label, String(row.number)].some(text => text.toLocaleLowerCase("de").includes(needle)));
}

export default function RevierStands({ draft, territory, onChange, standPreview, onPreview, isCurrent, disabled, names, setNames, addNamesRef, confirmPointRef }) {
  const stands = draft.stands || empty;
  const pendingNames = !!names.trim();
  const [adding, setAdding] = useState(false);
  const [selection, setSelection] = useState({ id: stands[0]?.id, placing: false });
  const [undo, setUndo] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const focusAfterAdd = useRef(false), roster = useRef(null);
  const current = useRef(null), live = useRef(false), map = useRef(null);
  const rows = matchingStands(stands, filter);
  const active = rows.find(row => row.id === selection.id);
  const placing = !!active && selection.placing;
  const previewPoint = placing && standPreview?.id === active.id ? standPreview.point : null;
  const occupied = previewPoint && stands.some(row => row !== active && samePoint(row.point, previewPoint));
  const open = stands.filter(row => !row.point);
  // Follow the full roster, even when the visible list is filtered or renumbered.
  const index = stands.indexOf(active);
  const pending = stands.slice(index + 1).find(row => !row.point) || open.find(row => row !== active);
  const origin = useMemo(() => ({}), [draft, selection, disabled, territory, standPreview, names, adding, filter]);
  current.current = origin;
  const enabled = () => live.current && !disabled && current.current === origin && isCurrent();
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  useEffect(() => {
    // Scroll only the roster. The map must stay still between two placements.
    const list = roster.current;
    const row = list?.querySelector('button[aria-pressed="true"]');
    if (!row) return;
    const bounds = list.getBoundingClientRect(), box = row.getBoundingClientRect();
    if (box.top < bounds.top) list.scrollTop += box.top - bounds.top;
    else if (box.bottom > bounds.bottom) list.scrollTop += box.bottom - bounds.bottom;
  }, [active?.id, filter]);

  function focusMap() {
    if (window.matchMedia?.("(max-width:859px)").matches) map.current?.scrollIntoView?.({ block: "start" });
  }
  useEffect(() => {
    if (!focusAfterAdd.current) return;
    focusAfterAdd.current = false;
    if (isCurrent()) focusMap();
  }, [stands]);
  function changeFilter(value) {
    if (!enabled() || standPreview || value === filter) return;
    const matches = matchingStands(stands, value);
    current.current = null;
    setFilter(value);
    // A new match must never inherit another person's placement or share action.
    if (!matches.includes(active)) {
      setSelection({ id: matches.length === 1 ? matches[0].id : undefined, placing: false });
      if (!pendingNames) setError("");
    }
  }
  function select(id, place = false, scroll = false) {
    const row = stands.find(s => s.id === id);
    if (!enabled() || !row || standPreview) return;
    if (place && row.point) onPreview({ id, point: row.point });
    current.current = null;
    if (!rows.includes(row)) setFilter("");
    setSelection({ id, placing: place }); setError("");
    if (scroll) focusMap();
  }
  function cancelPlacement() {
    if (!enabled() || !placing) return;
    current.current = null;
    if (standPreview) onPreview(null);
    setSelection({ id: active.id, placing: false });
    setError("");
  }
  function update(next, id, mark, history = true) {
    if (!enabled() || !onChange(next)) return false;
    current.current = null;
    if (history) setUndo({ stands, id: active?.id });
    setSelection({ id, placing: mark }); setError("");
    return true;
  }
  function add() {
    if (!enabled() || standPreview || !names.trim()) return;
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
    if (update(next, active.id, placing, false)) { setUndo(null); setFilter(""); }
  }
  function mark(id, point) {
    if (!enabled() || !placing || id !== active.id) return;
    try {
      onPreview({ id, point: normalizeStandPoint(point) });
      setError("");
    } catch (problem) { setError(problem.message); }
  }
  function confirmStand() {
    if (!enabled() || !previewPoint || occupied || error) return;
    if (samePoint(previewPoint, active.point)) return cancelPlacement();
    try {
      const next = stands.map(row => row === active ? { ...row, point: previewPoint } : row);
      normalizePlanStands(next);
      if (update(next, pending?.id ?? active.id, !!pending)) setFilter("");
    } catch (problem) { setError(problem.message); }
  }
  function changeFacility(event) {
    if (!enabled() || !placing) return;
    const facility = territory.facilities.find(row => row.id === event.target.value);
    if (facility) mark(active.id, facility.position);
  }
  function restore() {
    if (!enabled() || !undo || standPreview) return;
    if (update(undo.stands, undo.id, false, false)) { setUndo(null); setFilter(""); }
  }
  function remove() {
    if (!enabled() || !active || standPreview) return;
    const next = stands.filter(row => row !== active);
    if (update(next, next[0]?.id, false)) setFilter("");
  }
  // Undo can restore the last removed row while the empty roster has new input.
  const showAdd = adding || !stands.length || pendingNames;
  const undoButton = undo && !standPreview && <button type="button" className={styles.quiet} disabled={disabled} onClick={restore}>↶ Rückgängig</button>;
  return <section className={styles.stands} aria-labelledby="stand-list-title">
    <div className={styles.header}>
      <h3 id="stand-list-title">Standplan</h3>
      <span role="status">{stands.length ? `${stands.length - open.length} von ${stands.length} gesetzt` : "Teilnehmerliste"}</span>
    </div>
    <p>Geplante Standplätze, keine Live-Ortung.</p>
    <div className={styles.layout}>
      <div className={styles.list}>
        {!showAdd && <button type="button" className={styles.add} disabled={stands.length >= MAX_PLAN_STANDS || disabled || !!standPreview} onClick={() => { if (enabled()) setAdding(true); }}>＋ Personen hinzufügen</button>}
        {showAdd && <div className={styles.adding}>
          <label>Namen oder Kürzel<textarea aria-label="Namen oder Kürzel" disabled={disabled} value={names} rows={3} maxLength={6200} placeholder={"Ein Name pro Zeile"} onChange={event => { if (enabled()) { setNames(event.target.value); setError(""); } }} /></label>
          {pendingNames && <p role="status">{standPreview ? "Zuerst den Stand bestätigen oder abbrechen." : "Diese Namen fehlen noch in der Liste."}</p>}
          <div className={styles.actions}>
            <button type="button" ref={addNamesRef} className={styles.primary} disabled={!pendingNames || disabled || !!standPreview} onClick={add}>Zur Liste hinzufügen</button>
            {(stands.length > 0 || pendingNames) && <button type="button" disabled={disabled} onClick={() => { if (enabled()) { setAdding(false); setNames(""); setError(""); } }}>Eingabe abbrechen</button>}
          </div>
        </div>}
        {stands.length > 6 && <>
          <input type="search" value={filter} disabled={disabled || !!standPreview} onChange={event => changeFilter(event.target.value)}
            placeholder="Name, Nummer oder Stand" aria-label="Standliste filtern" aria-controls="stand-roster" />
          {filter && <div className={styles.matches}>
            <span role="status">{rows.length ? `${rows.length} von ${stands.length} Personen` : "Kein passender Eintrag."}</span>
            <button type="button" className={styles.quiet} disabled={disabled || !!standPreview} onClick={() => changeFilter("")}>Alle anzeigen</button>
          </div>}
        </>}
        {stands.length > 0 && <div id="stand-roster" ref={roster} className={styles.rows} aria-label="Teilnehmende" role="group">
          {rows.map(row => <button type="button" key={row.id} aria-pressed={row === active} disabled={disabled || (!!standPreview && row !== active)} onClick={() => { if (enabled() && row === active && standPreview) focusMap(); else select(row.id, !row.point, true); }}>
            <b>{row.number}</b>
            <span>{row.name || "Name fehlt"}{row.label && <small>{row.label}</small>}</span>
            <small>{row === active && previewPoint ? "Vorschau" : row.point ? "✓ gesetzt" : "offen"}</small>
          </button>)}
        </div>}
        {!active && undoButton}
        {error && showAdd && !placing && <p role="alert" className={styles.error}>{error}</p>}
      </div>
      {stands.length > 0 && <div className={styles.editor}>
        <div className={styles.current} data-preview={!!previewPoint} ref={map}>
          {active ? <>
            <h4 aria-live="polite" aria-atomic="true">Nr. {active.number} · {active.name || "Name fehlt"}</h4>
            <p aria-live="polite">{previewPoint ? "Nummer ziehen oder neu tippen." : placing ? "Stand auf der Karte antippen." : active.point ? `Markiert · ${revierCoordinateText(active.point)}` : "Noch kein Stand eingetragen"}</p>
          </> : <p role="status">{rows.length ? "Person in der Liste oder auf der Karte auswählen." : "Suche ändern oder eine Nummer auf der Karte antippen."}</p>}
        </div>
        <RevierStandMap territory={territory} stands={stands} activeId={active?.id} rosterScope={origin} placing={placing} previewPoint={previewPoint}
          onSelect={id => select(id)} onPlace={mark} isCurrent={isCurrent} disabled={disabled}>
          {occupied && <p role="alert" className={styles.error}>Dieser Punkt ist schon belegt. Wähle einen anderen Stand.</p>}
          {error && (!showAdd || placing) && <p role="alert" className={styles.error}>{error}</p>}
          {placing && <div className={styles.actions}>
            <button type="button" ref={confirmPointRef} className={styles.primary} disabled={!previewPoint || !!occupied || !!error || disabled} onClick={confirmStand}>Stand bestätigen</button>
            <button type="button" disabled={disabled} onClick={cancelPlacement}>Abbrechen</button>
          </div>}
        </RevierStandMap>
        {placing && territory.facilities?.length > 0 && <label>Oder Einrichtung wählen
          <select aria-label="Einrichtung als Stand" disabled={disabled} value="" onChange={changeFacility}>
            <option value="">Einrichtung wählen</option>
            {territory.facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>}
        {active && !placing && <div className={styles.actions}>
          <button type="button" disabled={disabled} onClick={() => select(active.id, true)}>{active.point ? "Verschieben" : "Stand setzen"}</button>
          {pending && <button type="button" className={styles.primary} onClick={() => { if (enabled()) { select(pending.id, true, true); setFilter(""); } }}>Nächster offener Stand</button>}
        </div>}
        {active && undoButton}
        {active && !standPreview && <details className={styles.edit} key={active.id}>
          <summary>{active.label || "Bezeichnung und Name bearbeiten"}</summary>
          <label>Name oder Kürzel<input maxLength={60} value={active.name} onChange={event => { if (enabled()) changePerson({ name: event.target.value }); }} /></label>
          <label>Standbezeichnung<input placeholder="z. B. Waldweg" maxLength={60} value={active.label} onChange={event => { if (enabled()) changePerson({ label: event.target.value }); }} /></label>
          <div className={styles.actions}>
            {active.point && <button type="button" onClick={() => update(stands.map(row => row === active ? { ...row, point: null } : row), active.id, false)}>Punkt lösen</button>}
            <button type="button" className={styles.remove} onClick={remove}>Person entfernen</button>
          </div>
        </details>}
        {active && !placing && !pendingNames && <RevierStandShare key={`share:${filter}`} draft={draft} territory={territory} active={active} isCurrent={enabled} />}
      </div>}
    </div>
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { REVIER_FACILITY_TYPES } from '../lib/revier-entry-types';
import { journalDay, journalRows, nearbySightings } from '../lib/revier-journal';
import { formatRevierMapDistance } from '../lib/revier-map-measure';
import AppIcon from './AppIcon';
import styles from '../styles/RevierJournal.module.css';

const initial = { kind: 'all', query: '', days: 0, type: '' };
const kinds = [['all', 'Alle'], ['observation', 'Sichtungen'], ['facility', 'Einrichtungen']];
const periods = [[0, 'Immer'], [1, 'Heute'], [7, '7 Tage'], [30, '30 Tage']];

function Options({ label, choices, value, onSelect, disabled }) {
  return <div className={styles.options} role="group" aria-label={label}>
    {choices.map(([id, name]) => <button type="button" key={id} aria-pressed={value === id}
      disabled={disabled} onClick={() => onSelect(id)}>{name}</button>)}
  </div>;
}

// The parent owns the existing editor and all mutations. Only search and
// filtering live here. Retain original record references for action guards.
export function useRevierJournal(territory, scope, disabled, isCurrent) {
  const [filter, setFilter] = useState(null);
  const activeScope = territory ? scope : null;
  const value = filter?.scope === activeScope && activeScope ? filter : initial;
  const [today, setToday] = useState(null);
  const latest = useRef(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setFilter(previous => previous?.scope === activeScope ? previous : null);
  }, [activeScope]);

  useEffect(() => {
    if (!activeScope || !value.days) return;
    let active = true;
    const update = () => { if (active) setToday(journalDay(Date.now())); };
    update();
    const timer = window.setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, [activeScope, value.days]);

  const epoch = { scope: activeScope, value, territory, disabled, today };
  if (!latest.current || Object.keys(epoch).some(k => latest.current[k] !== epoch[k])) latest.current = epoch;
  const owner = latest.current;
  if (!territory) return null;
  const current = () => mounted.current && latest.current === owner && !disabled && isCurrent();
  function change(next) {
    if (!current()) return;
    if (next.days) setToday(journalDay(Date.now()));
    setFilter({ ...value, ...next, scope: activeScope });
  }

  const total = territory.facilities.length + territory.observations.length;
  const rows = journalRows(territory, value, today);
  const filtered = value.query.trim() !== '' || value.kind !== 'all';
  const controls = total > 0 && <div className={styles.filters} data-journal-filters="">
    <Options label="Einträge filtern" choices={kinds} disabled={disabled} value={value.kind}
      onSelect={kind => change({ kind, days: 0, type: '' })} />
    {value.kind === 'observation' && <Options label="Zeitraum bis heute" choices={periods}
      disabled={disabled} value={value.days} onSelect={days => change({ days })} />}
    {value.kind === 'facility' && <select value={value.type} aria-label="Art der Einrichtung"
      onChange={event => { if (current()) change({ type: event.target.value }); }} disabled={disabled}>
      <option value="">Alle Einrichtungen</option>
      {REVIER_FACILITY_TYPES.map(type => <option key={type.id} value={type.id}>{type.id === 'sonstiges' ? 'Sonstige' : type.label}</option>)}
    </select>}
    <label className={styles.search}>
      <AppIcon name="search" size={19} />
      <input type="search" maxLength={100} autoComplete="off" spellCheck={false} value={value.query}
        aria-label="Einträge durchsuchen" placeholder="Name, Wildart oder Notiz" disabled={disabled}
        onChange={event => { if (current()) change({ query: event.target.value }); }} />
    </label>
    <div className={styles.status}>
      <span role="status">{rows.length === 0 ? 'Keine Treffer' : filtered && total > 1
        ? `${rows.length} von ${total} Einträgen` : total === 1 ? '1 Eintrag' : `${total} Einträge`}</span>
      {filtered && <button type="button" onClick={() => change(initial)} disabled={disabled}>Alle anzeigen</button>}
    </div>
  </div>;
  return { controls, rows, current };
}

export function NearbySightings({ position, observations, displayTime }) {
  const [radius, setRadius] = useState(250);
  const [open, setOpen] = useState(false);
  const matches = open ? nearbySightings(position, observations, radius) : [];
  return <details className={styles.nearby} data-nearby-sightings=""
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Sichtungen im Umkreis</summary>
    {open && <>
      <Options label="Umkreis" choices={[[100,'100 m'],[250,'250 m'],[500,'500 m'],[1000,'1 km']]}
        value={radius} onSelect={setRadius} />
      <div className={styles.nearbyCount} role="status">{matches.length ?
        `${matches.length === 1 ? '1 Sichtung' : matches.length + ' Sichtungen'} · Luftlinie${matches.length > 3 ? ' · letzte 3' : ''}` :
        'Keine Sichtung in diesem Umkreis eingetragen.'}</div>
      {matches.slice(0, 3).map(({ record, distance }) => <div key={record.id} className={styles.nearbyRow}>
        <b>{record.species} · {record.count}</b>
        <span>{distance === 0 ? 'Am gleichen Punkt' : formatRevierMapDistance(distance)}</span>
        <time dateTime={record.observedAt}>{displayTime(record.observedAt)}</time>
      </div>)}
    </>}
  </details>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from './AppIcon';
import RevierSky, { RevierMoon } from './RevierSky';
import RevierTracks from './RevierTracks';
import RevierOfflineMap from './RevierOfflineMap';
import { revierSky } from '../lib/revier-sky';
import { dayLabel, dayPlans, inspectionOrder, observationStats, seasons, territoryDay } from '../lib/revier-day';
import { needsAttention, normalizeInspection, validFieldDay } from '../lib/revier-inspection';
import { getRevierFacilityIcon } from '../lib/revier-entry-types';
import { getRevierWindDisplay, formatRevierWeatherNumber, revierWeatherTime } from '../lib/revier-weather-display';
import styles from '../styles/RevierDay.module.css';

function useToday(area, point) {
  const [time, setTime] = useState(Date.now);
  useEffect(() => {
    const update = () => setTime(Date.now());
    const timer = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pageshow', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pageshow', update);
    };
  }, []);
  const day = territoryDay(time);
  const sky = useMemo(() => point ? revierSky([point.lon, point.lat], day) : null, [point?.lon, point?.lat, day]);
  const today = useMemo(() => area.observations.filter(o => territoryDay(Date.parse(o.observedAt)) === day), [area.observations, day]);
  const due = area.facilities.filter(item => needsAttention(item.inspection, day)).length;
  return { time, day, sky, today, due };
}

export function DayButton({ area, point, buttonRef, onClick, disabled }) {
  const { sky, today, due, time, day } = useToday(area, point);
  const firstPlan = useMemo(() => dayPlans(area, time)[0], [area, time]);
  const appointment = firstPlan && (firstPlan.running || firstPlan.plan.startsAt.startsWith(day));
  const stamp = new Date(time).toLocaleTimeString('de-CH', { timeZone:'Europe/Zurich', hour:'2-digit', minute:'2-digit' });
  const rising = sky && stamp < sky.sunrise;
  const next = sky && stamp < sky.sunset && (rising ? sky.sunrise : sky.sunset);
  return <button ref={buttonRef} type="button" disabled={disabled} className={styles.today}
    aria-label="Tagesüberblick öffnen" data-revier-today="" onClick={onClick}>
    <strong>Heute</strong>
    <span>{due > 0 ? <><AppIcon name="alert" size={14} />{due} offen</> :
      appointment ? <><AppIcon name="calendar" size={14} />{firstPlan.running ? 'Jetzt' : firstPlan.plan.startsAt.slice(11)}</> :
      next ? <><span aria-hidden="true">{rising ? '☀↑' : '☀↓'}</span> {next}</> :
      <><AppIcon name="eye" size={15} /> {today.length}</>}</span>
  </button>;
}

function Statistics({ area, today, go, filter, onFilter, isCurrent }) {
  const { year, season } = filter;
  const yearControl = useRef(null);
  const stats = useMemo(() => observationStats(area.observations, year, season), [area.observations, year, season]);
  const active = () => yearControl.current?.isConnected && isCurrent();
  const filtered = !!(year || season);
  return <>
    <div className={styles.buttons}>
      <select ref={yearControl} aria-label="Kalenderjahr" value={year} onChange={e => {
        if (!active()) return;
        const value = e.target.value;
        if (!value || stats.years.includes(value)) onFilter({ year: value });
      }}>
        <option value="">Alle Jahre</option>
        {year && !stats.years.includes(year) && <option value={year}>{year}</option>}
        {stats.years.map(y => <option key={y}>{y}</option>)}
      </select>
      <select aria-label="Jahreszeit" value={season} onChange={e => {
        if (!active()) return;
        const value = e.target.value;
        if (!value || seasons.includes(value)) onFilter({ season: value });
      }}>
        <option value="">Ganzes Jahr</option>
        {seasons.map(name => <option key={name}>{name}</option>)}
      </select>
    </div>
    {filtered && <button type="button" data-observation-reset="" onClick={() => {
      if (!active()) return;
      onFilter({ year: '', season: '' });
      yearControl.current?.focus({ preventScroll: true });
    }}>Filter zurücksetzen</button>}
    {season === 'Winter' && <p>Januar, Februar und Dezember des jeweiligen Kalenderjahrs.</p>}
    {!filtered && today.length > 0 && <p>Heute · {today.map(item => item.species + ' × ' + item.count).join(', ')}</p>}
    <p role="status">{stats.total
      ? <>{stats.total} {stats.total === 1 ? 'Eintrag' : 'Einträge'} · Ein Tier kann mehrfach erfasst sein.</>
      : 'Keine Sichtungen in dieser Auswahl.'}</p>
    {stats.species.map(row => <div className={styles.stat} key={row.species}>
      <strong>{row.species}</strong>
      <span>{row.sightings}× · {row.animals} {row.animals === 1 ? 'Tier' : 'Tiere'}</span>
      <small>Zuletzt {dayLabel(row.latest)}</small>
      <meter min={0} max={stats.species[0].sightings} value={row.sightings} aria-label={row.species + ' Sichtungen'} />
    </div>)}
    <button type="button" onClick={() => go('einrichtungen')}>Zum Reviertagebuch</button>
  </>;
}

// Applying a different check normalises (and clones) every facility. Bind an
// unfinished check to its original record, not to that temporary object identity.
function checkOrigin(item) {
  return JSON.stringify([item.id, item.type, item.position, item.name, item.note, item.inspection]);
}

function useCheckDrafts(area, accountKey, initialId) {
  // Only the open day panel owns these edits. Nothing is written to the map or account.
  const edits = useMemo(() => ({ selected:initialId, byId:new Map() }), [accountKey, area.id]);
  const [count, setCount] = useState(0);
  useEffect(() => {
    for (const [id, draft] of edits.byId) {
      const item = area.facilities.find(entry => entry.id === id);
      if (!item || checkOrigin(item) !== draft.origin) edits.byId.delete(id);
    }
    if (!area.facilities.some(item => item.id === edits.selected)) edits.selected = null;
    setCount(edits.byId.size);
  }, [area.facilities, edits]);
  function update(item, values) {
    const size = edits.byId.size;
    if (values) edits.byId.set(item.id, { origin:checkOrigin(item), values });
    else edits.byId.delete(item.id);
    if (size !== edits.byId.size) setCount(edits.byId.size);
  }
  return { edits, count, update };
}

function CheckForm({ item, day, save, draft, remember, isCurrent }) {
  const initial = item.inspection;
  const baseline = { status:initial?.status || 'open', checked:initial?.checked || '', due:initial?.due || '',
    battery:String(initial?.battery ?? ''), note:initial?.note || '' };
  const [defaults] = useState(() => draft || baseline);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const camera = item.type === 'wildkamera';
  const form = useRef(null), removing = useRef(null);
  const active = () => form.current?.isConnected && isCurrent();
  function capture() {
    if (!active()) return;
    // Confirmations apply only to the values on screen when deletion was requested.
    if (removing.current) {
      removing.current = null;
      setConfirm(false);
    }
    const values = Object.fromEntries(new window.FormData(form.current));
    remember(item, Object.keys(values).some(name => values[name] !== baseline[name]) ? values : null);
    return values;
  }
  useEffect(() => {
    const node = form.current;
    node.addEventListener('input', capture);
    node.addEventListener('change', capture);
    return () => {
      node.removeEventListener('input', capture);
      node.removeEventListener('change', capture);
    };
  }, [capture]);
  return <form ref={form} data-usage-private="" className={styles.form} onSubmit={event => {
    event.preventDefault();
    if (event.currentTarget !== form.current) return;
    const values = capture();
    if (!values) return;
    const check = normalizeInspection({ ...values,
      battery:camera && values.battery !== '' ? Number(values.battery) : null }, item.type);
    if (!check || check.checked > day) { setError('Prüfe Datum und Angaben. Ein Kontrolltermin darf nicht vor der letzten Kontrolle liegen.'); return; }
    save(item, check);
  }}>
    <label>Zustand<select name="status" defaultValue={defaults.status}>
      <option value="open">Offen</option><option value="checked">Kontrolliert</option>
      <option value="repair">Reparatur nötig</option>
    </select></label>
    <label>Letzte Kontrolle<input type="date" name="checked" min="2000-01-01" max={day} defaultValue={defaults.checked} /></label>
    <button type="button" onClick={() => {
      if (!active()) return;
      const fields = form.current.elements;
      fields.checked.value = day;
      fields.status.value = 'checked';
      if (fields.due.value <= day) fields.due.value = '';
      capture();
      setError('');
    }}>Heute kontrolliert</button>
    {camera && <label>Batterie in % · selbst abgelesen<input name="battery" inputMode="numeric" type="number" min="0" max="100" step="1" defaultValue={defaults.battery} /></label>}
    <label>Nächste Kontrolle<input type="date" name="due" min="2000-01-01" max="2099-12-31" defaultValue={defaults.due} /></label>
    <label>Schaden oder Notiz<input name="note" autoComplete="off" maxLength={180} defaultValue={defaults.note} /></label>
    {error && <p role="alert">{error}</p>}
    <button className={styles.primary}>Kontrolle übernehmen</button>
    {initial && (confirm ? <div className={styles.buttons}>
      <button type="button" onClick={() => { if (active() && removing.current === confirm) { removing.current = null; setConfirm(false); save(item, null); } }}>Vermerk entfernen</button>
      <button type="button" onClick={() => { if (active() && removing.current === confirm) { removing.current = null; setConfirm(false); } }}>Behalten</button>
    </div> : <button type="button" onClick={() => { if (active()) { removing.current = {}; setConfirm(removing.current); } }}>Kontrollvermerk löschen</button>)}
  </form>;
}

function InspectionSummary({ check, day }) {
  if (!check) return <small>Kontrolle eintragen</small>;
  const dated = validFieldDay(check.checked) && check.checked <= day;
  const next = validFieldDay(check.due);
  const state = check.status === 'repair' ? 'Reparatur nötig' : check.status === 'open' ? 'Offen' : '';
  return <>
    <small>{state}{state && (dated || check.checked) ? ' · ' : ''}
      {dated ? <>{state ? 'Letzte Kontrolle ' : 'Kontrolliert am '}
        <time data-last-inspection="" dateTime={check.checked}>{dayLabel(check.checked)}</time></>
        : check.checked || !state ? 'Kontrolldatum prüfen' : null}</small>
    {(next || check.battery !== null) && <small>
      {next && <>{check.due < day ? 'Fällig seit ' : check.due === day ? 'Heute fällig · ' : 'Termin '}
        <time data-next-inspection="" dateTime={check.due}>{dayLabel(check.due)}</time></>}
      {next && check.battery !== null && ' · '}
      {check.battery !== null && <>{check.battery} % Batterie (abgelesen)</>}
    </small>}
  </>;
}

// A completed check can sort to the end of the list. Keep the row and its
// receipt together, scrolling only the day panel, never the map behind it.
function focusInspection(button) {
  const panel = button.closest('[data-revier-day]');
  const doc = button.ownerDocument;
  if (!panel || button.closest('[hidden], [inert], [aria-hidden="true"]') ||
      (doc.activeElement !== doc.body && doc.activeElement !== button)) return;
  button.focus({ preventScroll:true });
  if (!button.isConnected || doc.activeElement !== button) return;
  const box = panel.getBoundingClientRect();
  const header = panel.querySelector('[data-revier-editor-title]')?.getBoundingClientRect();
  const viewport = doc.defaultView?.visualViewport;
  const top = Math.max(box.top, header?.bottom || 0, viewport?.offsetTop || 0) + 6;
  const bottom = Math.min(box.bottom, viewport ? viewport.offsetTop + viewport.height : box.bottom) - 6;
  const row = button.getBoundingClientRect();
  const end = Math.max(row.bottom, button.parentElement.getBoundingClientRect().bottom);
  if (bottom <= top || (row.top >= top && end <= bottom)) return;
  panel.scrollTop += row.top - top - Math.max(0, (bottom - top - (end - row.top)) / 2);
}

function Checks({ area, day, onInspect, initialId, drafts, isCurrent }) {
  const { edits, update } = drafts;
  const [choice, setChoice] = useState(() => ({ id:edits.selected }));
  const selected = useRef(choice);
  const version = useMemo(() => ({}), [area.facilities, day]);
  const currentVersion = useRef(null);
  currentVersion.current = version;
  const chosen = choice.id;
  const active = () => selected.current === choice && currentVersion.current === version && isCurrent();
  useEffect(() => {
    if (chosen && !area.facilities.some(item => item.id === chosen)) select(null);
  }, [area.facilities, chosen]);
  function select(id) {
    edits.selected = id;
    selected.current = { id };
    setChoice(selected.current);
  }
  const [message, setMessage] = useState(null);
  const resultButton = useRef(null);
  useEffect(() => {
    const button = resultButton.current;
    if (message?.applied && !chosen && active() && button?.isConnected) focusInspection(button);
  }, [message]);
  const items = inspectionOrder(area.facilities, day);
  // Jump directly to the camera or stand opened from its map marker.
  const direct = items.findIndex(item => item.id === initialId);
  if (direct > 0) items.unshift(...items.splice(direct, 1));
  const save = (item, check) => {
    if (!active() || item.id !== chosen) return;
    if (onInspect(item, check)) {
      update(item, null);
      select(null);
      setMessage({ origin:checkOrigin({ ...item, inspection:check }), applied:true,
        text:edits.byId.size ? 'Im Entwurf übernommen. Weitere Eingaben sind noch offen.' :
          'Im Entwurf übernommen. Schliesse «Heute» und tippe auf Speichern.' });
    } else setMessage({ origin:checkOrigin(item), text:'Kontrolle konnte nicht übernommen werden. Bitte erneut öffnen.' });
  };
  return <>
    {!items.length && <p>Tippe auf der Karte auf «Neu» und setze eine Einrichtung oder Wildkamera.</p>}
    {items.map(item => {
      const check = item.inspection;
      const due = needsAttention(check, day);
      const origin = checkOrigin(item);
      const result = message?.origin === origin ? message : null;
      const draft = edits.byId.get(item.id);
      const values = draft?.origin === origin ? draft.values : null;
      return <div className={styles.check} key={item.id}>
        <button type="button" ref={result?.applied ? resultButton : null} aria-expanded={chosen===item.id} data-due={due} onClick={() => {
          if (!active()) return;
          setMessage(null); select(chosen===item.id ? null : item.id);
        }}>
          <AppIcon name={getRevierFacilityIcon(item.type)} size={20} />
          <span><strong>{item.name}</strong><InspectionSummary check={check} day={day} />
          {values && <small className={styles.draftHint} data-inspection-draft="">Eingabe offen</small>}</span>
          <span aria-hidden="true">{chosen===item.id?'−':'+'}</span>
        </button>
        {chosen===item.id && <CheckForm key={origin} item={item} day={day} save={save}
          draft={values} remember={update} isCurrent={active} />}
        {result && <p role={result.applied ? 'status' : 'alert'} data-inspection-result="" className={styles.checkResult}>{result.text}</p>}
      </div>;
    })}
  </>;
}

export default function RevierDay({ area, accountKey, point, weatherEntry, weatherLabel, onWeather, onView,
    start, onInspect, isCurrent, onChoose, onShow, onClear }) {
  const { day, time, sky, today, due } = useToday(area, point);
  const [section, setSection] = useState(start?.section || '');
  // The map keys this panel by account and territory. Keep the two choices
  // here while switching rows, without keeping private observations mounted.
  const [filter, setFilter] = useState({ year: '', season: '' });
  const filterLabel = filter.season && filter.year ? `${filter.season} ${filter.year}`
    : filter.season ? `${filter.season} · alle Jahre` : filter.year ? `${filter.year} · ganzes Jahr` : '';
  const wind = getRevierWindDisplay(weatherEntry);
  const plans = useMemo(() => dayPlans(area, time), [area, time]);
  const next = plans[0];
  const drafts = useCheckDrafts(area, accountKey, start?.itemId);
  const session = useMemo(() => ({}), [section, drafts.edits]);
  const latestSession = useRef(null);
  latestSession.current = session;
  const active = () => latestSession.current === session && isCurrent();
  const go = view => { if (active()) onView(view); };
  function row(id, icon, name, hint, content) {
    const expanded = section === id;
    return <div className={styles.tool} data-field-tool={id}>
      <button type="button" aria-expanded={expanded} onClick={() => {
        if (!active()) return;
        latestSession.current = null;
        setSection(expanded ? '' : id);
      }}>
        {icon === 'moon' && sky ? <RevierMoon sky={sky} size={24} /> : <AppIcon name={icon} size={23} />}
        <span><strong>{name}</strong><small>{hint}</small></span><span aria-hidden="true">{expanded ? '−' : '+'}</span>
      </button>
      {(expanded || id === 'tracks' && start?.point) && <div hidden={!expanded} className={styles.content}>{content}</div>}
    </div>;
  }
  return <div className={styles.day} data-usage-private="">
    <div className={styles.date}>{area.name} · {dayLabel(day)}</div>
    <button type="button" className={styles.weather} onClick={() => { if (active()) onWeather(); }}>
      <AppIcon name="wind" size={23} />
      <span>{weatherEntry ? <><strong>{formatRevierWeatherNumber(weatherEntry.temperature)} °C
        {wind && ' · ' + (wind.from || 'Wind') + ' ' + Math.round(wind.speedKmh) + ' km/h'}</strong>
        <small>{weatherLabel} · Prognose {revierWeatherTime(weatherEntry.time, true)}{weatherEntry.estimated && ' · geschätzt'}</small></> :
        <strong>Wetter öffnen</strong>}</span>
      <AppIcon name="arrow-right" size={18} />
    </button>
    {row('sky', 'moon', 'Sonne & Mond', sky ? 'Ca. ↑ ' + sky.sunrise + ' · ↓ ' + sky.sunset + ' · Mond ' + sky.moonPercent + ' %' : 'Reviergrenze erforderlich',
      <RevierSky day={day} point={point ? [point.lon, point.lat] : null} />)}
    {row('checks','camera','Kontrollen',<>
      {due ? due + ' fällig oder zu prüfen' : !drafts.count && 'Kameras, Hochsitze und weitere Orte'}
      {drafts.count > 0 && <span className={styles.draftHint}>{drafts.count} offen · Vor dem Schliessen von «Heute» übernehmen</span>}
    </>, <Checks key={JSON.stringify([accountKey, area.id])} area={area} day={day} onInspect={onInspect}
      initialId={start?.itemId} drafts={drafts} isCurrent={active} />)}
    {row('stats','chart','Wildbeobachtungen',filterLabel || today.length + ' heute · ' + area.observations.length + ' insgesamt',
      <Statistics area={area} today={today} go={go} filter={filter} isCurrent={active}
        onFilter={change => setFilter(previous => ({ ...previous, ...change }))} />)}
    {row('tracks','paw','Fährtenbuch',start?.point ? 'Fundort ausgewählt' : 'Spuren mit Ort und Foto festhalten',
      <RevierTracks active={section === 'tracks'} accountKey={accountKey} territoryId={area.id} point={start?.point} day={day} isCurrent={isCurrent} onChoose={onChoose} onShow={onShow} onClear={onClear} />)}
    {row('plans','calendar','Termine & Gruppe',next ? (next.running ? 'Jetzt · ' : dayLabel(next.plan.startsAt.slice(0,10))+' · ' + next.plan.startsAt.slice(11) + ' · ') + next.plan.title : 'Aufgaben und Termine gemeinsam planen',
      <>{plans.map(({plan,running}) => <p key={plan.id}><strong>{plan.title}</strong> · {running && 'Läuft jetzt · '}{dayLabel(plan.startsAt.slice(0,10))}, {plan.startsAt.slice(11)} Uhr{plan.meeting && ' · '+plan.meeting}</p>)}
      <div className={styles.buttons}><button type="button" onClick={() => go('planung')}>Mein Plan</button><button type="button" onClick={() => go('gruppe')}>Zur Gruppe</button></div></>)}
    {row('offline','foldedMap','Offline-Karte','Grenze und Einrichtungen mitnehmen',
      <RevierOfflineMap territory={area} isCurrent={isCurrent} />)}
  </div>;
}

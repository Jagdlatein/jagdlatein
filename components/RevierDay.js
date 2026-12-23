import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from './AppIcon';
import RevierSky, { RevierMoon } from './RevierSky';
import RevierTracks from './RevierTracks';
import RevierOfflineMap from './RevierOfflineMap';
import { revierSky } from '../lib/revier-sky';
import { dayLabel, dayPlans, inspectionOrder, observationStats, seasons, territoryDay } from '../lib/revier-day';
import { needsAttention, normalizeInspection } from '../lib/revier-inspection';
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

function Statistics({ area, today, go }) {
  const [year, setYear] = useState(''), [season, setSeason] = useState('');
  const stats = observationStats(area.observations, year, season);
  return <>
    {today.length > 0 && <p>Heute · {today.map(item => item.species + ' × ' + item.count).join(', ')}</p>}
    <div className={styles.buttons}>
      <select aria-label="Kalenderjahr" value={year} onChange={e => setYear(e.target.value)}>
        <option value="">Alle Jahre</option>
        {stats.years.map(y => <option key={y}>{y}</option>)}
      </select>
      <select aria-label="Jahreszeit" value={season} onChange={e => setSeason(e.target.value)}>
        <option value="">Ganzes Jahr</option>
        {seasons.map(name => <option key={name}>{name}</option>)}
      </select>
    </div>
    {season === 'Winter' && <p>Januar, Februar und Dezember des jeweiligen Kalenderjahrs.</p>}
    {stats.total ? <><p>{stats.total} {stats.total === 1 ? 'Eintrag' : 'Einträge'} · Ein Tier kann mehrfach erfasst sein.</p>
      {stats.species.map(row => <div className={styles.stat} key={row.species}>
        <strong>{row.species}</strong>
        <span>{row.sightings}× · {row.animals} {row.animals === 1 ? 'Tier' : 'Tiere'}</span>
        <small>Zuletzt {dayLabel(row.latest)}</small>
        <meter min={0} max={stats.species[0].sightings} value={row.sightings} aria-label={row.species + ' Sichtungen'} />
      </div>)}</> : <p>Keine Sichtungen in dieser Auswahl.</p>}
    <button type="button" onClick={() => go('einrichtungen')}>Zum Reviertagebuch</button>
  </>;
}

function CheckForm({ item, day, save }) {
  const initial = item.inspection;
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const camera = item.type === 'wildkamera';
  const form = useRef(null), removing = useRef(null);
  return <form ref={form} data-usage-private="" className={styles.form} onSubmit={event => {
    event.preventDefault();
    if (!form.current?.isConnected || event.currentTarget !== form.current) return;
    const data = new window.FormData(event.currentTarget);
    const check = normalizeInspection({ checked:data.get('checked'), due:data.get('due'), status:data.get('status'),
      battery:camera && data.get('battery') !== '' ? Number(data.get('battery')) : null, note:data.get('note') },item.type);
    if (!check || check.checked > day) { setError('Prüfe Datum und Angaben. Ein Kontrolltermin darf nicht vor der letzten Kontrolle liegen.'); return; }
    save(item, check);
  }}>
    <label>Zustand<select name="status" defaultValue={initial?.status || 'open'}>
      <option value="open">Offen</option><option value="checked">Kontrolliert</option>
      <option value="repair">Reparatur nötig</option>
    </select></label>
    <label>Letzte Kontrolle<input type="date" name="checked" min="2000-01-01" max={day} defaultValue={initial?.checked || ''} /></label>
    <button type="button" onClick={() => {
      if (!form.current?.isConnected) return;
      const fields = form.current.elements;
      fields.checked.value = day;
      fields.status.value = 'checked';
      if (fields.due.value <= day) fields.due.value = '';
      setError('');
    }}>Heute kontrolliert</button>
    {camera && <label>Batterie in % · selbst abgelesen<input name="battery" inputMode="numeric" type="number" min="0" max="100" step="1" defaultValue={initial?.battery ?? ''} /></label>}
    <label>Nächste Kontrolle<input type="date" name="due" min="2000-01-01" max="2099-12-31" defaultValue={initial?.due || ''} /></label>
    <label>Schaden oder Notiz<input name="note" autoComplete="off" maxLength={180} defaultValue={initial?.note || ''} /></label>
    {error && <p role="alert">{error}</p>}
    <button className={styles.primary}>Kontrolle übernehmen</button>
    {initial && (confirm ? <div className={styles.buttons}>
      <button type="button" onClick={() => { if (form.current?.isConnected && removing.current === confirm) { removing.current = null; save(item, null); } }}>Vermerk entfernen</button>
      <button type="button" onClick={() => { if (removing.current === confirm) { removing.current = null; setConfirm(false); } }}>Behalten</button>
    </div> : <button type="button" onClick={() => { if (form.current?.isConnected) { removing.current = {}; setConfirm(removing.current); } }}>Kontrollvermerk löschen</button>)}
  </form>;
}

function Checks({ area, day, onInspect, initialId }) {
  const [chosen, setChosen] = useState(initialId);
  const [message, setMessage] = useState('');
  const items = inspectionOrder(area.facilities, day);
  // Jump directly to the camera or stand opened from its map marker.
  const direct = items.findIndex(item => item.id === initialId);
  if (direct > 0) items.unshift(...items.splice(direct, 1));
  const save = (item, check) => {
    if (onInspect(item, check)) {
      setChosen(null); setMessage('Im Entwurf übernommen. Schliesse «Heute» und tippe auf Speichern.');
    } else setMessage('Kontrolle konnte nicht übernommen werden. Bitte erneut öffnen.');
  };
  return <>
    {!items.length && <p>Tippe auf der Karte auf «Neu» und setze eine Einrichtung oder Wildkamera.</p>}
    {message && <p role="status">{message}</p>}
    {items.map(item => {
      const check = item.inspection;
      const due = needsAttention(check, day);
      return <div className={styles.check} key={item.id}>
        <button type="button" aria-expanded={chosen===item.id} data-due={due} onClick={() => { setMessage(''); setChosen(chosen===item.id ? null : item.id); }}>
          <AppIcon name={getRevierFacilityIcon(item.type)} size={20} />
          <span><strong>{item.name}</strong><small>{check ? [
            check.status === 'repair' ? 'Reparatur nötig' : check.status === 'checked' ? 'Kontrolliert' : '',
            check.battery !== null ? check.battery + ' % Batterie' : '',
            check.due ? (check.due <= day ? 'Fällig ' : 'Termin ') + dayLabel(check.due) : '',
          ].filter(Boolean).join(' · ') || 'Vermerk' : 'Kontrolle eintragen'}</small></span>
          <span aria-hidden="true">{chosen===item.id?'−':'+'}</span>
        </button>
        {chosen===item.id && <CheckForm item={item} day={day} save={save} />}
      </div>;
    })}
  </>;
}

export default function RevierDay({ area, accountKey, point, weatherEntry, weatherLabel, onWeather, onView,
    start, onInspect, isCurrent, onChoose, onShow, onClear }) {
  const { day, time, sky, today, due } = useToday(area, point);
  const [section, setSection] = useState(start?.section || '');
  const wind = getRevierWindDisplay(weatherEntry);
  const plans = useMemo(() => dayPlans(area, time), [area, time]);
  const next = plans[0];
  const session = useMemo(() => ({}), [section]);
  const latestSession = useRef(null);
  latestSession.current = session;
  const go = view => { if (latestSession.current === session && isCurrent()) onView(view); };
  function row(id, icon, name, hint, content) {
    const expanded = section === id;
    return <div className={styles.tool} data-field-tool={id}>
      <button type="button" aria-expanded={expanded} onClick={() => { if (latestSession.current === session && isCurrent()) setSection(expanded ? '' : id); }}>
        {icon === 'moon' && sky ? <RevierMoon sky={sky} size={24} /> : <AppIcon name={icon} size={23} />}
        <span><strong>{name}</strong><small>{hint}</small></span><span aria-hidden="true">{expanded ? '−' : '+'}</span>
      </button>
      {(expanded || id === 'tracks' && start?.point) && <div hidden={!expanded} className={styles.content}>{content}</div>}
    </div>;
  }
  return <div className={styles.day} data-usage-private="">
    <div className={styles.date}>{area.name} · {dayLabel(day)}</div>
    <button type="button" className={styles.weather} onClick={() => { if (isCurrent()) onWeather(); }}>
      <AppIcon name="wind" size={23} />
      <span>{weatherEntry ? <><strong>{formatRevierWeatherNumber(weatherEntry.temperature)} °C
        {wind && ' · ' + (wind.from || 'Wind') + ' ' + Math.round(wind.speedKmh) + ' km/h'}</strong>
        <small>{weatherLabel} · Prognose {revierWeatherTime(weatherEntry.time, true)}{weatherEntry.estimated && ' · geschätzt'}</small></> :
        <strong>Wetter öffnen</strong>}</span>
      <AppIcon name="arrow-right" size={18} />
    </button>
    {row('sky', 'moon', 'Sonne & Mond', sky ? 'Ca. ↑ ' + sky.sunrise + ' · ↓ ' + sky.sunset + ' · Mond ' + sky.moonPercent + ' %' : 'Reviergrenze erforderlich',
      <RevierSky day={day} point={point ? [point.lon, point.lat] : null} />)}
    {row('checks','camera','Kontrollen',due ? due + ' fällig oder zu prüfen' : 'Kameras, Hochsitze und weitere Orte',
      <Checks area={area} day={day} onInspect={onInspect} initialId={start?.itemId} />)}
    {row('stats','chart','Wildbeobachtungen',today.length + ' heute · ' + area.observations.length + ' insgesamt',
      <Statistics area={area} today={today} go={go} />)}
    {row('tracks','paw','Fährtenbuch',start?.point ? 'Fundort ausgewählt' : 'Spuren mit Ort und Foto festhalten',
      <RevierTracks active={section === 'tracks'} accountKey={accountKey} territoryId={area.id} point={start?.point} day={day} isCurrent={isCurrent} onChoose={onChoose} onShow={onShow} onClear={onClear} />)}
    {row('plans','calendar','Termine & Gruppe',next ? (next.running ? 'Jetzt · ' : dayLabel(next.plan.startsAt.slice(0,10))+' · ' + next.plan.startsAt.slice(11) + ' · ') + next.plan.title : 'Aufgaben und Termine gemeinsam planen',
      <>{plans.map(({plan,running}) => <p key={plan.id}><strong>{plan.title}</strong> · {running && 'Läuft jetzt · '}{dayLabel(plan.startsAt.slice(0,10))}, {plan.startsAt.slice(11)} Uhr{plan.meeting && ' · '+plan.meeting}</p>)}
      <div className={styles.buttons}><button type="button" onClick={() => go('planung')}>Mein Plan</button><button type="button" onClick={() => go('gruppe')}>Zur Gruppe</button></div></>)}
    {row('offline','foldedMap','Offline-Karte','Grenze und Einrichtungen mitnehmen',
      <RevierOfflineMap territory={area} isCurrent={isCurrent} />)}
  </div>;
}

import { useMemo, useState } from 'react';
import AppIcon from './AppIcon';
import { revierSky } from '../lib/revier-sky';
import styles from '../styles/RevierSky.module.css';

function shift(day, step) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + step);
  return date.toISOString().slice(0, 10);
}

// A schematic phase disk, not a prediction of its orientation in the sky.
export function RevierMoon({ sky, size = 24 }) {
  const light = sky.moonPercent;
  const radius = Math.abs(50 - light) / 5;
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="11" fill="#173b34" />
    {light > 0 && <path fill="#ffdf89" transform={sky.waxing ? undefined : 'translate(24 0) scale(-1 1)'}
      d={`M12 2 A10 10 0 0 1 12 22 A${radius} 10 0 0 ${light > 50 ? 1 : 0} 12 2 Z`} />}
  </svg>;
}

function Calendar({ lon, lat, today }) {
  const [date, setDate] = useState(today);
  const sky = useMemo(() => revierSky([lon, lat], date), [lon, lat, date]);
  if (!sky) return <p className={styles.note}>Für diesen Tag sind keine Zeiten verfügbar.</p>;
  return <div className={styles.sky} data-revier-sky="">
    <div className={styles.dates}>
      <button type="button" aria-label="Vortag" disabled={date === '2000-01-01'} onClick={() => setDate(shift(date, -1))}>
        <AppIcon name="arrow-left" size={20} />
      </button>
      <input type="date" aria-label="Datum für Sonne und Mond" value={date} min="2000-01-01" max="2099-12-31"
        onChange={event => { const next = event.currentTarget.value; if (event.currentTarget.validity.valid && next) setDate(next); }} />
      <button type="button" aria-label="Folgetag" disabled={date === '2099-12-31'} onClick={() => setDate(shift(date, 1))}>
        <AppIcon name="arrow-right" size={20} />
      </button>
    </div>
    {date !== today && <button type="button" className={styles.today} onClick={() => setDate(today)}>Zurück zu heute</button>}
    <div aria-live="polite" aria-atomic="true">
      <table aria-label="Sonne und Mond in Ortszeit">
        <thead><tr><th scope="col">Ortszeit</th><th scope="col">Aufgang</th><th scope="col">Untergang</th></tr></thead>
        <tbody>
          <tr><th scope="row">Sonne</th><td>{sky.sunrise}</td><td>{sky.sunset}</td></tr>
          <tr><th scope="row">Mond</th><td>{sky.moonrise || '–'}</td><td>{sky.moonset || '–'}</td></tr>
        </tbody>
      </table>
      <p className={styles.phase}><RevierMoon sky={sky} />
        <span>Mond um 12 Uhr · rund {sky.moonPercent} % beleuchtet · {sky.moonPhase}</span>
      </p>
      {(!sky.moonrise || !sky.moonset) && <p className={styles.note}>An diesem Tag gibt es hier keinen {sky.moonrise ? 'Monduntergang' : 'Mondaufgang'}.</p>}
    </div>
    <p className={styles.note}>Richtwerte für die Reviermitte bei freiem Horizont. Berge und Wetter können die Sicht verändern.</p>
    <details className={styles.sources}>
      <summary>Berechnung &amp; Quellen</summary>
      <p className={styles.note}>Die Berechnung läuft auf deinem Gerät. Der Prozentwert beschreibt den beleuchteten Anteil der Mondscheibe. Das Symbol zeigt die Phase vereinfacht.</p>
      <a href="https://aa.usno.navy.mil/faq/RST_defs" target="_blank" rel="noopener noreferrer">US Naval Observatory · Auf- und Untergang</a>
      <a href="https://science.nasa.gov/moon/moon-phases/" target="_blank" rel="noopener noreferrer">NASA · Mondphasen</a>
      <a href="https://gml.noaa.gov/grad/solcalc/calcdetails.html" target="_blank" rel="noopener noreferrer">NOAA · Rechengrenzen</a>
      <a href="/licenses/suncalc.txt" target="_blank" rel="noopener noreferrer">SunCalc · Lizenz</a>
    </details>
  </div>;
}

export default function RevierSky({ point, day }) {
  if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
    return <p className={styles.note}>Wähle ein Revier mit Grenze für die Sonnen- und Mondzeiten.</p>;
  }
  const [lon, lat] = point;
  return <Calendar key={`${day}:${lon}:${lat}`} lon={lon} lat={lat} today={day} />;
}

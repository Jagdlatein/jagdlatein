import { useId, useRef, useState } from 'react';
import { getRevierDayReadings } from '../lib/revier-weather';
import { getRevierWindDisplay, revierWeatherTime, formatRevierWeatherNumber as number } from '../lib/revier-weather-display';
import styles from '../styles/RevierForecastDays.module.css';

const weekday = new Intl.DateTimeFormat('de-CH', { weekday: 'short', timeZone: 'Europe/Zurich' });
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' });

function description(code) {
  if (!code) return 'Keine Symbolangabe';
  if (code.includes('thunder')) return 'Gewitter';
  if (code.includes('sleet')) return 'Schneeregen';
  if (code.includes('snow')) return code.includes('showers') ? 'Schneeschauer' : 'Schneefall';
  if (code.includes('rain')) return code.includes('showers') ? 'Regenschauer' : 'Regen';
  if (code === 'fog') return 'Nebel';
  if (code === 'cloudy') return 'Bewölkt';
  if (code.startsWith('partlycloudy')) return 'Wolkig';
  if (code.startsWith('fair')) return 'Heiter';
  if (code.startsWith('clearsky')) return code.endsWith('_night') ? 'Klar' : 'Sonnig';
  return 'Keine Symbolangabe';
}

// Locally drawn glyphs. The condition comes from MET, never from a temperature threshold.
export function WeatherSymbol({ code, size = 34 }) {
  const label = description(code);
  const clear = code?.startsWith('clearsky'), night = code?.endsWith('_night');
  const sky = clear || code?.startsWith('fair') || code?.startsWith('partlycloudy') || code?.includes('showers');
  const snow = code?.includes('snow'), sleet = code?.includes('sleet');
  const precipitation = snow || sleet || code?.includes('rain');
  return <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={label} focusable="false" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {label === 'Keine Symbolangabe' ? <path stroke="#789087" d="M12 20h16"/> : <>
      {sky && <g transform={clear ? 'translate(20 20)' : 'translate(14 14) scale(.79)'}>
        {night ? <path d="M-1-13A13 13 0 1 0 13 2 12 12 0 0 1-1-13Z" fill="#98aed1" stroke="#405978"/> : <>
          <circle r="9" fill="#ffc44a" stroke="#c87c0c"/>
          <path d="M0-16v3M0 13v3M-16 0h3M13 0h3M-11-11l2 2M9 9l2 2M-11 11l2-2M9-9l2-2" stroke="#c87c0c"/>
        </>}
      </g>}
      {!clear && <path d="M10 26a6 6 0 1 1 .6-12 10 10 0 0 1 19 0A6 6 0 0 1 30 26Z" fill={precipitation ? '#97b4bf' : '#e2ecf1'} stroke="#466576" transform={code.startsWith('fair') ? 'translate(13 14) scale(.65)' : sky ? 'translate(3 5) scale(.92)' : precipitation || code === 'fog' ? 'translate(0 -2)' : 'translate(0 4)'}/>}
      {code === 'fog' && <path d="M6 29h23M11 34h23" stroke="#668391"/>}
      {precipitation && (code.includes('thunder') ? <path d="M19 22h7l-5 7h5L14 39l4-8h-5Z" fill="#ffcc52" stroke="#95610f" strokeWidth="1.5"/> :
        <g transform={sky ? 'translate(0 2)' : undefined}>
          {!snow && <path d={sleet ? 'M12 29l-3 6' : 'M13 29l-3 6M22 29l-3 6M31 29l-3 6'} stroke="#157ba6" strokeWidth="3"/>}
          {(snow || sleet) && <path d="M26 27v10m-4-7 8 4m-8 0 8-4" stroke="#157ba6"/>}
          {snow && <path d="M13 27v10m-4-7 8 4m-8 0 8-4" stroke="#157ba6"/>}
        </g>)}
    </>}
  </svg>;
}

const fullDay = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: '2-digit', month: '2-digit' });
const rainText = amount => amount === null ? '–' : amount > 0 && amount < 0.1 ? '<0.1' : number(amount);

function PeriodLabel({ start, date }) {
  const end = start + 6 * 3600000;
  const range = [start, end].map(ms => revierWeatherTime(new Date(ms).toISOString()).slice(0, 2)).join('–');
  const from = localDate.format(start), to = localDate.format(end);
  const short = value => value.slice(8) + '.' + value.slice(5, 7) + '.';
  return <small>{range} Uhr{from !== date ? <><br/>ab {short(from)}</> : to !== date ? <><br/>bis {short(to)}</> : null}</small>;
}

function ReadingRows({ forecast, day, id, onMapHour, selectedTime, disabled }) {
  const table = useRef(null);
  const choose = time => {
    if (table.current?.isConnected && !disabled) onMapHour?.(time);
  };
  const rows = getRevierDayReadings(forecast, day.date);
  const times = rows.map(row => revierWeatherTime(row.time));
  const longPeriods = rows.some(row => row.period);
  const estimated = rows.some(row => row.estimated);
  const incomplete = !forecast.hourDetails;
  return <div id={id} data-weather-hours={day.date}>
    <div className={styles.readingTitle}>
      <strong>{fullDay.format(new Date(day.time))}</strong>
      <small>{rows.length} {rows.length === 1 ? 'Zeitpunkt' : 'Zeitpunkte'}</small>
    </div>
    {onMapHour && <p className={styles.mapHint}>Uhrzeit antippen für Wind und Temperatur auf der Karte.</p>}
    {longPeriods && <p className={styles.period}>
      {estimated && <><b>≈ Geschätzt</b> · Temperatur und Wind zwischen zwei Prognosezeiten. </>}
      «6 h» zeigt das Wetter und die gesamte Niederschlagsmenge für den angegebenen Zeitraum.
    </p>}
    {incomplete && <p className={styles.period}>Einzelne Angaben fehlen im gespeicherten Wetterbericht. Sie werden beim nächsten Datenabruf ergänzt.</p>}
    {rows.length ? <table ref={table} className={styles.hours} aria-label={'Prognose ' + fullDay.format(new Date(day.time))}>
      <thead><tr><th scope="col">Zeit</th><th scope="col">Wetter</th><th scope="col">°C</th><th scope="col">Wind aus<small>km/h</small></th><th scope="col">Nieder<wbr/>schlag<small>mm</small></th></tr></thead>
      <tbody>{rows.map((row, i) => {
        const wind = getRevierWindDisplay(row);
        const repeated = times.indexOf(times[i]) !== times.lastIndexOf(times[i]);
        const offset = repeated ? (Number(times[i].slice(0, 2)) - new Date(row.time).getUTCHours() + 24) % 24 : null;
        // A single merged cell per six-hour amount, including partial blocks
        // at a day boundary. Its time range always covers the entire period.
        const { period } = row;
        const first = !period || rows[i - 1]?.period !== period;
        let span = 1;
        if (period && first) while (rows[i + span]?.period === period) span++;
        const interval = period && first && <PeriodLabel start={period.start} date={day.date}/>;
        const clock = <time dateTime={row.time}>{times[i]}{repeated && <small>UTC+{offset}</small>}</time>;
        return <tr key={row.time} data-estimated={row.estimated} data-map-hour={onMapHour ? row.time : undefined}
          onClick={!onMapHour || disabled ? undefined : event => {
            // A shared six-hour cell does not identify a single hour.
            if (!event.target.closest('button, td[rowspan]:not([rowspan="1"])')) choose(row.time);
          }}>
          <th scope="row">{onMapHour ? <button type="button" className={styles.hourButton}
            aria-label={times[i] + ' Uhr' + (repeated ? ' UTC+' + offset : '') + (row.estimated ? ', geschätzt' : '') + ' auf Karte anzeigen'}
            aria-pressed={row.time === selectedTime} disabled={disabled} onClick={() => choose(row.time)}>
            {clock}
          </button> : clock}</th>
          {first && <td className={styles.sky} rowSpan={span}><WeatherSymbol size={27} code={period?.symbol ?? row.symbol}/>{period?.symbol && <><small>6 h</small>{period.rain === null && interval}</>}</td>}
          <td>{row.estimated && <span aria-label="geschätzt">≈</span>}{number(row.temperature)}°</td>
          <td><b>{row.estimated && (wind.calm || wind.from) && <span aria-label="geschätzt">≈</span>}{wind.calm ? 'Still' : wind.from || '–'}</b><small>{row.estimated && '≈'}{number(wind.speedKmh)}</small></td>
          {first && <td className={styles.rain} rowSpan={span}>
            {rainText(period?.rain ?? row.rain)}
            {period && period.rain !== null && <>{interval}<small>Summe 6 h</small></>}
          </td>}
        </tr>;
      })}</tbody>
    </table> : <p className={styles.note}>Für diesen Tag sind keine weiteren Zeiten verfügbar.</p>}
    <p className={styles.note}>Ortszeit · Ohne Zeitspanne gilt die Menge für die folgende Stunde. «–» bedeutet, dass kein Wert vorliegt.</p>
  </div>;
}

export default function RevierForecastDays({ forecast, onMapHour, selectedTime, disabled = false }) {
  const [selected, setSelected] = useState(null);
  const id = useId(), list = useRef(null), lastButton = useRef(null);
  const days = forecast?.days;
  if (!days?.length) return <p className={styles.note}>Tageswerte sind derzeit nicht verfügbar.</p>;
  const today = localDate.format(Date.now());
  const active = days.find(day => day.date === selected);
  const toggle = date => {
    if (active?.date === date) {
      setSelected(null);
      lastButton.current?.focus({ preventScroll: true });
    } else {
      setSelected(date);
    }
    list.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  };
  return <section ref={list} className={styles.forecast} data-revier-forecast-days="" data-detail={!!active} aria-label="Tagesprognosen">
    <div className={styles.heading}>
      <h3>{active ? 'Tagesverlauf' : days.length === 5 ? '5-Tage-Prognose' : 'Tagesprognose'}</h3>
      {active && <button type="button" onClick={() => toggle(active.date)}>Alle Tage</button>}
    </div>
    <ol>{days.map(day => <li key={day.date}>
      <button type="button" className={styles.day} data-weather-day={day.date}
        aria-label={fullDay.format(new Date(day.time)) + ' · ' + description(day.symbol) + ' · Modellwerte ' + number(day.min) + ' bis ' + number(day.max) + ' °C'}
        aria-expanded={active?.date === day.date} aria-controls={active?.date === day.date ? id : undefined}
        onClick={event => { lastButton.current = event.currentTarget; toggle(day.date); }}>
        <time dateTime={day.date}>{today === day.date ? 'Heute' : weekday.format(new Date(day.time))}<small>{day.date.slice(8)}.{day.date.slice(5, 7)}.</small></time>
        <WeatherSymbol code={day.symbol} size={active ? 25 : 32}/>
        {!active && <>
          <span className={styles.conditions}>{description(day.symbol)}<small>{revierWeatherTime(day.time)} · {Math.round(day.windSpeed * 3.6)} km/h</small></span>
          <strong><span>{number(day.min)}°</span> {number(day.max)}°</strong>
          <span className={styles.chevron} aria-hidden="true"/>
        </>}
      </button>
    </li>)}</ol>
    {active ? <ReadingRows key={active.date} id={id} forecast={forecast} day={active} onMapHour={onMapHour} selectedTime={selectedTime} disabled={disabled}/> :
      <p className={styles.note}>Tippe für die Stundenansicht auf einen Tag. Tiefst- und Höchstwerte in °C ab jetzt, ohne geschätzte Zwischenwerte. Wind zur Uhrzeit, Symbol für die folgenden 1 oder 6 Stunden.</p>}
  </section>;
}

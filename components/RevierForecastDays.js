import { revierWeatherTime, formatRevierWeatherNumber as number } from '../lib/revier-weather-display';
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

export default function RevierForecastDays({ days }) {
  if (!days?.length) return <p className={styles.note}>Tageswerte sind derzeit nicht verfügbar.</p>;
  const today = localDate.format(Date.now());
  return <section className={styles.forecast} data-revier-forecast-days="" aria-label="Tagesprognosen">
    <h3>{days.length === 5 ? '5-Tage-Prognose' : 'Tagesprognose'}</h3>
    <ol>{days.map(day => <li key={day.date}>
      <time dateTime={day.date}>{today === day.date ? 'Heute' : weekday.format(new Date(day.time))}<small>{day.date.slice(8)}.{day.date.slice(5, 7)}.</small></time>
      <WeatherSymbol code={day.symbol}/>
      <div><span aria-hidden="true">{description(day.symbol)}</span><small>{revierWeatherTime(day.time)} · {Math.round(day.windSpeed * 3.6)} km/h</small></div>
      <strong><span>{number(day.min)}°</span> {number(day.max)}°</strong>
    </li>)}</ol>
    <p className={styles.note}>Tiefst- und Höchstwerte ab jetzt in °C. Symbol und Wind zur angegebenen Uhrzeit.</p>
  </section>;
}

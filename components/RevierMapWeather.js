'use client';

import { useEffect, useId, useRef } from 'react';
import { getOfficialRevierWeather, REVIER_WEATHER_PROVIDER } from '../lib/revier-weather';
import { formatRevierWeatherNumber as number, getRevierWindDisplay, getRevierPrecipitationDisplay, revierWeatherTime as time } from '../lib/revier-weather-display';
import RevierForecastDays, { WeatherSymbol } from './RevierForecastDays';
import RevierWindRose from './RevierWindRose';
import AppIcon from './AppIcon';
import styles from '../styles/RevierMapWeather.module.css';

function WindIcon({ wind, size = 24 }) {
  return <RevierWindRose wind={wind} size={size} decorative />;
}

// Presentation only: the owner supplies an origin-bound forecast and map trigger.
export default function RevierMapWeather({ weather, entry, country, open, hidden = false, disabled = false, triggerRef, onClose, onLoad, onAutomaticChange, onSelect, onMapHour, onFirstHour, onFit, onInfo, points, target, onTarget, gpsState }) {
  const title = useId(), wind = getRevierWindDisplay(entry), precipitation = getRevierPrecipitationDisplay(entry), data = weather.data;
  const heading = useRef(null), summary = useRef(null), previouslyOpen = useRef(false);
  useEffect(() => {
    const restore = previouslyOpen.current; previouslyOpen.current = open;
    if (hidden) return;
    if (open) heading.current?.focus({ preventScroll: true });
    else if (restore) triggerRef?.current?.focus({ preventScroll: true });
  }, [open, hidden, triggerRef]);
  const official = getOfficialRevierWeather(country), loading = weather.phase === 'loading';
  if (hidden || !open) return null;
  const kind = target?.kind || 'area';
  const shortInterval = precipitation && /^\d{2}\.\d{2}\.\d{4}/.test(precipitation.start) &&
    precipitation.start.slice(0, 10) === precipitation.end.slice(0, 10) &&
    precipitation.start.split(' ').at(-1) === precipitation.end.split(' ').at(-1);
  const symbol = entry && (entry.period?.symbol ?? entry.symbol ?? data?.daySamples?.find(([stamp]) => stamp === entry.time)?.[3]);
  const extraHour = entry && !data?.entries.some(item => item.time === entry.time);
  const firstTime = data?.entries[0]?.time;
  const estimate = entry?.estimated ? '≈' : '';
  const locationName = kind === 'area' ? 'Revier' : kind === 'gps' ? 'GPS-Punkt' : 'Kartenpunkt';
  function showFirstHour() {
    if (disabled || !onFirstHour() || !summary.current) return;
    const row = summary.current, panel = row.closest('aside');
    row.focus({ preventScroll: true });
    if (panel && row.offsetTop < panel.scrollTop) panel.scrollTop = Math.max(0, row.offsetTop - 8);
  }
  return <aside className={styles.panel} data-revier-map-weather="" aria-labelledby={title} aria-label="Wind und Temperatur" onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose?.(); } }}>
    <header><h2 ref={heading} id={title} tabIndex={-1}>Wind & Temperatur</h2><button type="button" aria-label="Kartenwetter schliessen" onClick={onClose}>×</button></header>
    {onTarget && <div className={styles.locations} role="group" aria-label="Wetterpunkt wählen">
      {[['area', 'Revier'], ['center', 'Kartenmitte'], ['gps', 'GPS-Punkt']].map(([name, label]) =>
        <button type="button" key={name} data-weather-target={name} aria-pressed={kind === name && !!weather.point}
          disabled={disabled || !weather.automaticAvailable || weather.phase === 'blocked' || (name === 'gps' ? !!gpsState?.loading : !points?.[name])}
          onClick={() => onTarget(name)}>{label}</button>)}
    </div>}
    {onTarget && <p className={styles.tip}>Wetterpunkt an MET Norway · auf zwei Dezimalstellen gerundet.
      {weather.automatic ? ' Auch «GPS» auf der Karte aktualisiert das Wetter für deinen Standort.' : ' «GPS-Punkt» ortet dich einmalig.'}</p>}
    {gpsState?.loading && <p className={styles.tip} data-weather-gps-loading="" role="status">Standort wird bestimmt …</p>}
    {gpsState?.error && <p className={styles.message} data-weather-gps-error="" role="alert">{gpsState.error}</p>}
    {weather.point && <div ref={summary} tabIndex={-1} className={styles.summary} aria-live="polite">
      {symbol && <WeatherSymbol code={symbol} size={30}/>}
      <strong>{locationName}{entry && <> · {time(entry.time, true)}{estimate && ' · geschätzt'}</>}</strong>
      {target?.measuredAt && <small>Ortung {time(new Date(target.measuredAt).toISOString(), true)}</small>}
    </div>}
    {entry && wind && <><div className={styles.metrics}><div><small>Temperatur · 2 m</small><strong>{estimate}{number(entry.temperature)} <span>°C</span></strong></div><div><small>Wind · 10 m · aus {wind.from || '–'}</small><strong><WindIcon wind={wind} size={32} />{estimate}{number(wind.speedKmh)} <span>km/h</span></strong></div></div>
      {wind.gustKmh !== null && <p className={styles.windMeaning}>Böen: {number(wind.gustKmh)} km/h</p>}
      {precipitation && <p className={styles.windMeaning} data-revier-precipitation="">Niederschlag · Prognose: <strong>{precipitation.amountText} {precipitation.unit}</strong> · {shortInterval && <span aria-hidden="true">{time(entry.time)}–{time(entry.precipitation.periodEnd)}</span>}<span className={shortInterval ? styles.accessible : undefined}>{precipitation.start} – {precipitation.end}</span></p>}
      {onFirstHour && firstTime && Date.parse(entry.time) > Date.parse(firstTime) &&
        <button type="button" className={styles.firstHour} disabled={disabled} data-revier-first-hour={firstTime}
          onClick={showFirstHour}>
          <AppIcon name="arrow-left" size={18} /> Zurück zu {time(firstTime, true)}
        </button>}
      <RevierForecastDays forecast={data} onMapHour={onMapHour} selectedTime={entry.time} disabled={disabled} />
      <p className={styles.pointLimit}>Modellprognose am {kind === 'area' ? 'gerundeten Flächenmittelpunkt' : 'gewählten, gerundeten Punkt'}. Keine Live-Messung. Gelände und Wald beeinflussen den Wind vor Ort.</p>
      <label className={styles.time}>Prognosestunde<select aria-label="Prognosestunde auf der Revierkarte" value={entry.time} disabled={disabled} onChange={event => onSelect?.(event.target.value)}>{extraHour && <option value={entry.time}>{time(entry.time, true)} · {estimate}{number(entry.temperature)} °C · {estimate}{number(wind.speedKmh)} km/h</option>}{data.entries.map(item => <option key={item.time} value={item.time}>{time(item.time, true)} · {number(item.temperature)} °C · {number(item.windSpeed * 3.6)} km/h</option>)}</select></label>
      <button type="button" className={styles.secondary} disabled={disabled} onClick={onFit}>Prognosepunkt auf der Karte zeigen</button>
    </>}
    {!entry && <p className={styles.pointLimit}>{weather.point ? 'Modellprognose für den gewählten Punkt. Keine Live-Messung vor Ort.' : 'Hinterlege eine Reviergrenze, um eine Wetterprognose für dieses Gebiet abzurufen.'}</p>}
    {weather.error && <p role={weather.phase === 'error' ? 'alert' : 'status'} className={styles.message}>{weather.error}</p>}
    {weather.point && <button type="button" className={styles.primary} disabled={disabled || loading || weather.phase === 'blocked'} onClick={onLoad}>{loading ? 'Prognose wird geladen …' : 'Prognose laden'}</button>}
    {weather.point && weather.automaticAvailable && <p className={styles.accessible} id={title + '-automatic'}>
      Die Automatik läuft nur in der sichtbar geöffneten, verbundenen App, auch nach einem Revier- oder Grenzwechsel.
      {kind === 'area' ? ' Nur der gerundete Mittelpunkt' : ' Nur der gewählte gerundete Punkt'} geht an MET Norway. Die Einstellung bleibt auf diesem Gerät ohne Revierkennungen oder Koordinaten.
    </p>}
    {weather.point && weather.automaticAvailable && <><label className={styles.automatic}><input type="checkbox" checked={weather.automatic === true} disabled={disabled || weather.phase === 'blocked'} aria-describedby={title + '-automatic'} onChange={onAutomaticChange} />Automatisch aktualisieren</label>{weather.automaticMemoryOnly && <p className={styles.consent}>Die Auswahl kann hier nicht dauerhaft gespeichert werden und gilt nur für diese Sitzung.</p>}</>}
    {onInfo && <button type="button" className={styles.secondary} disabled={disabled} onClick={onInfo}>Revierinfos</button>}
    <details className={styles.sources}><summary>Wetterdetails</summary>
      {entry && wind && <p className={styles.windMeaning}>{wind.calm ? 'Für diesen Zeitpunkt ist Windgeschwindigkeit 0 vorhergesagt; keine Richtungsmarkierung.' : wind.from ? `Wind aus ${wind.from} (${number(wind.direction)}°). Der markierte Bereich der Windrose zeigt, woher der Wind kommt.` : 'Für diesen Zeitpunkt ist keine Windrichtung verfügbar; die Windrose bleibt ohne Richtungsmarkierung.'}</p>}
      {data && <p className={styles.meta}>Modellstand {time(data.modelUpdatedAt, true)} · Datenabruf {time(data.fetchedAt, true)} · Abruf geprüft {time(data.checkedAt, true)}. Nächster Abruf frühestens {time(data.nextFetchAt, true)}.{data.deprecated && ' Laut MET Norway läuft dieser Zugang zu den Wetterdaten aus.'}</p>}
      {weather.point && <p className={styles.consent}>Für die Prognose werden nur die auf zwei Dezimalstellen gerundeten Koordinaten ({weather.point.lat.toFixed(2)}, {weather.point.lon.toFixed(2)}) über Jagdlatein an MET Norway übertragen. Reviername, Konto und genaue Grenze werden nicht mitgesendet. «Prognose laden» ermöglicht zusätzlich einen einzelnen Abruf.</p>}
      <p>Das Gerät merkt sich die Einstellung ohne Standort. Die Karte aktualisiert das Wetter automatisch, solange die App sichtbar und online ist. Ohne gespeicherte Wahl ist die Automatik eingeschaltet. Bei aktiver Automatik übernimmt die Karte nach einem Tipp auf «GPS» den gerundeten Standort. Die Ortung beim Öffnen verschiebt den Wetterpunkt nicht. Mit «Revier» wechselst du wieder zum Revierwetter.</p>
      <p>Die Temperaturen beziehen sich auf die verbleibenden Stunden. Das Symbol gilt je nach verfügbarer Vorhersage für die nächste Stunde oder die nächsten sechs Stunden. Pro Tag siehst du die Vorhersage, die dem Mittag am nächsten liegt.</p>
      <p>Prognosedaten: <a href={REVIER_WEATHER_PROVIDER.url} target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href={REVIER_WEATHER_PROVIDER.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Wir zeigen ausgewählte Werte und rechnen die Windgeschwindigkeit von m/s in km/h um.</p><p>Temperaturprognose für 2 m, Wind für 10 m über dem Boden. Die Vorhersage gilt für einen Punkt. Er kann bei unregelmässigen Grenzen ausserhalb des Reviers liegen. Der Wind kann im übrigen Revier anders sein. Die Prognose ersetzt keine amtlichen Warninformationen.</p><p>Niederschlag ist die vorhergesagte Menge ab der angegebenen Uhrzeit. Die Karte zeigt die folgende Stunde. In der Tagesansicht sind längere Summen mit «6 h» gekennzeichnet.</p><p>Zwischen zwei Vorhersagen schätzt Jagdlatein Temperatur und Windgeschwindigkeit in gleich grossen Schritten. Für die Windrichtung zählt der kürzere Weg auf der Windrose. Bei Windstille oder genau entgegengesetzten Richtungen schätzen wir keine Windrichtung.</p><p>Millimeter bezeichnen das Wasseräquivalent, keine Neuschneehöhe und keine Niederschlagswahrscheinlichkeit. Fehlende Angaben werden nicht als 0 mm ausgegeben.</p>{official && <a href={official.url} target="_blank" rel="noopener noreferrer">{official.name} · Wetter und Warninformationen</a>}<a href="https://api.met.no/doc/locationforecast/datamodel" target="_blank" rel="noopener noreferrer">MET-Datenmodell</a><a href="https://docs.api.met.no/doc/ForecastJSON.html" target="_blank" rel="noopener noreferrer">MET · Prognosezeiträume und Einheiten</a><a href="https://weather.metoffice.gov.uk/guides/observations/how-we-measure-rainfall" target="_blank" rel="noopener noreferrer">Niederschlagsmessung und Wasseräquivalent · Met Office</a><a href="https://weather.metoffice.gov.uk/guides/what-does-this-forecast-mean" target="_blank" rel="noopener noreferrer">Windrichtung und Pfeile · Met Office</a></details>
  </aside>;
}

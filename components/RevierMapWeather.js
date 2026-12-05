'use client';

import { useEffect, useId, useRef } from 'react';
import { getOfficialRevierWeather, REVIER_WEATHER_PROVIDER } from '../lib/revier-weather';
import { formatRevierWeatherNumber as number, getRevierWindDisplay, revierWeatherTime as time } from '../lib/revier-weather-display';
import RevierWindRose from './RevierWindRose';
import styles from '../styles/RevierMapWeather.module.css';

function WindIcon({ wind, size = 24 }) {
  return <RevierWindRose wind={wind} size={size} decorative />;
}

// Presentation only: the owner supplies an origin-bound, explicitly loaded model.
export default function RevierMapWeather({ weather, entry, country, open, hidden = false, disabled = false, onOpen, onClose, onLoad, onAutomaticChange, onSelect, onFit, onInfo }) {
  const title = useId(), wind = getRevierWindDisplay(entry), data = weather.data;
  const heading = useRef(null), strip = useRef(null), previouslyOpen = useRef(false);
  useEffect(() => {
    const restore = previouslyOpen.current; previouslyOpen.current = open;
    if (hidden) return;
    if (open) heading.current?.focus({ preventScroll: true });
    else if (restore) strip.current?.focus({ preventScroll: true });
  }, [open, hidden]);
  const official = getOfficialRevierWeather(country), loading = weather.phase === 'loading';
  const direction = wind?.calm ? 'Wind 0 km/h' : wind?.from ? `aus ${wind.from}` : 'Richtung fehlt';
  if (hidden) return null;
  if (!open) return <button ref={strip} type="button" className={styles.strip} data-revier-map-weather="" aria-label={entry ? `Wetter auf der Karte: ${number(entry.temperature)} Grad, Wind ${wind ? number(wind.speedKmh) : '–'} Kilometer pro Stunde, ${direction}. Details öffnen` : 'Wind und Temperatur auf der Karte öffnen'} aria-expanded="false" disabled={disabled} onClick={onOpen}>
    <span className={styles.caption}>{entry ? `Prognose · ${time(entry.time)}` : 'Wind & Temperatur'}</span>
    {entry ? <><strong>{number(entry.temperature)} °C</strong><span className={styles.stripWind}><WindIcon wind={wind} size={21} />{wind?.from ? `${wind.from} · ` : ''}{wind ? Math.round(wind.speedKmh) : '–'} km/h</span></> : <strong>{loading ? 'Wird geladen …' : weather.phase === 'expired' ? 'Prognose abgelaufen' : weather.point ? 'Wetter laden' : 'Reviergrenze fehlt'}</strong>}
    <small>{entry ? `Modellpunkt · kein Livewert${weather.automatic ? ' · Automatik' : ''}` : 'Für dein gewähltes Revier'}</small>
  </button>;
  return <aside className={styles.panel} data-revier-map-weather="" aria-labelledby={title} aria-label="Wind und Temperatur" onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose?.(); } }}>
    <header><h2 ref={heading} id={title} tabIndex={-1}>Wind & Temperatur</h2><button type="button" aria-label="Kartenwetter schliessen" onClick={onClose}>×</button></header>
    {entry && wind && <><div className={styles.metrics}><div><small>Temperatur · 2 m</small><strong>{number(entry.temperature)} <span>°C</span></strong></div><div><small>Wind · 10 m · aus {wind.from || '–'}</small><strong><WindIcon wind={wind} size={32} />{number(wind.speedKmh)} <span>km/h</span></strong></div></div>
      <p className={styles.pointLimit}>Modellprognose am gerundeten Flächenmittelpunkt. Keine Live-Messung und kein flächiges Windfeld. Gelände und Wald können den Wind vor Ort verändern. Der Modellpunkt kann ausserhalb einer unregelmässigen Reviergrenze liegen.</p>
      <label className={styles.time}>Prognosestunde<select aria-label="Prognosestunde auf der Revierkarte" value={entry.time} disabled={disabled} onChange={event => onSelect?.(event.target.value)}>{data.entries.map(item => <option key={item.time} value={item.time}>{time(item.time, true)} · {number(item.temperature)} °C · {number(item.windSpeed * 3.6)} km/h</option>)}</select></label>
      <p className={styles.windMeaning}>{wind.calm ? 'Für diesen Zeitpunkt ist Windgeschwindigkeit 0 vorhergesagt; keine Richtungsmarkierung.' : wind.from ? `Wind aus ${wind.from} (${number(wind.direction)}°). Der markierte Bereich der Windrose zeigt, woher der Wind kommt.` : 'Für diesen Zeitpunkt ist keine Windrichtung verfügbar; die Windrose bleibt ohne Richtungsmarkierung.'}{wind.gustKmh !== null && <> Böen: {number(wind.gustKmh)} km/h.</>}</p>
      <button type="button" className={styles.secondary} disabled={disabled} onClick={onFit}>Prognosepunkt auf der Karte zeigen</button>
    </>}
    {!entry && <p className={styles.pointLimit}>{weather.point ? 'Wetterprognose für den gerundeten Flächenmittelpunkt deines gewählten Reviers. Keine Live-Messung vor Ort.' : 'Hinterlege eine Reviergrenze, um eine Wetterprognose für dieses Gebiet abzurufen.'}</p>}
    {weather.error && <p role={weather.phase === 'error' ? 'alert' : 'status'} className={styles.message}>{weather.error}</p>}
    {weather.point && <><p className={styles.consent}>Mit «Prognose laden» werden nur die auf zwei Dezimalstellen gerundeten Koordinaten ({weather.point.lat.toFixed(2)}, {weather.point.lon.toFixed(2)}) über Jagdlatein an MET Norway übertragen. Reviername, Konto und genaue Grenze werden nicht mitgesendet.</p><button type="button" className={styles.primary} disabled={disabled || loading || weather.phase === 'blocked'} onClick={onLoad}>{loading ? 'Prognose wird geladen …' : 'Prognose laden'}</button></>}
    {weather.point && weather.automaticAvailable && <><p id={title + '-automatic'} className={styles.consent}>Nach dem Einschalten lädt Jagdlatein die Prognose für sichtbar geöffnete Reviere dieses Kontos automatisch, auch nach einem Revier- oder Grenzwechsel. Nur der gerundete Mittelpunkt wird an MET Norway übermittelt. Die Ein-/Auswahl wird auf diesem Gerät gemerkt, ohne Revierkennungen oder Koordinaten. Keine Abrufe im Hintergrund; die Wartezeiten des Wetterdienstes bleiben erhalten.</p><label className={styles.automatic}><input type="checkbox" checked={weather.automatic === true} disabled={disabled || weather.phase === 'blocked'} aria-describedby={title + '-automatic'} onChange={onAutomaticChange} />Automatisch aktualisieren</label>{weather.automaticMemoryOnly && <p className={styles.consent}>Die Auswahl kann hier nicht dauerhaft gespeichert werden und gilt nur für diese Sitzung.</p>}</>}
    {data && <p className={styles.meta}>Modellstand {time(data.modelUpdatedAt, true)} · Datenabruf {time(data.fetchedAt, true)} · Abruf geprüft {time(data.checkedAt, true)}. Nächster Quellenabruf frühestens {time(data.nextFetchAt, true)}.{data.deprecated && ' Der Anbieter kennzeichnet diese API-Version als auslaufend.'}</p>}
    {onInfo && <button type="button" className={styles.secondary} disabled={disabled} onClick={onInfo}>Revierinfos</button>}
    <details className={styles.sources}><summary>Wetterquelle und Grenzen</summary><p>Prognosedaten: <a href={REVIER_WEATHER_PROVIDER.url} target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href={REVIER_WEATHER_PROVIDER.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Ausgewählte Werte, Wind von m/s in km/h umgerechnet; Herkunftsrichtung als markierter Bereich der Windrose dargestellt.</p><p>Temperaturprognose für 2 m, Wind für 10 m über dem Boden. Ein einzelner Modellpunkt bildet kein flächiges Windfeld im Revier ab und kann ausserhalb einer unregelmässigen Reviergrenze liegen. Die Prognose ersetzt keine amtlichen Warninformationen.</p>{official && <a href={official.url} target="_blank" rel="noopener noreferrer">{official.name} · Wetter und Warninformationen</a>}<a href="https://api.met.no/doc/locationforecast/datamodel" target="_blank" rel="noopener noreferrer">MET-Datenmodell</a><a href="https://weather.metoffice.gov.uk/guides/what-does-this-forecast-mean" target="_blank" rel="noopener noreferrer">Windrichtung und Pfeile · Met Office</a></details>
  </aside>;
}

import { useId } from "react";
import useRevierWeather from "../hooks/useRevierWeather";
import { getOfficialRevierWeather, REVIER_WEATHER_PROVIDER } from "../lib/revier-weather";
import RevierForecastDays, { WeatherSymbol } from "./RevierForecastDays";
import styles from "../styles/RevierPlanning.module.css";

const date = value => new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const alwaysCurrent = () => true;
export default function RevierWeather({ territory, accountKey, isCurrent = alwaysCurrent }) {
  const titleId = useId();
  const weather = useRevierWeather({ territory, accountKey, isCurrent, allowAutomatic: true });
  const { point, data: current, phase, error, automaticAvailable, automatic, automaticMemoryOnly, load } = weather;
  const official = getOfficialRevierWeather(territory?.country), loading = phase === "loading";
  const message = error || (loading ? "Prognose wird geladen …" : "");
  if (phase === "blocked") return <section className={styles.panel}><h2>Wetter</h2><p>Bitte erneut anmelden, bevor du eine Revierprognose abrufst.</p></section>;
  return <section className={styles.panel} aria-labelledby={titleId}>
    <h2 id={titleId}>Wetter</h2>
    <p className={styles.intro}>Modellprognose für einen gerundeten Flächenmittelpunkt deines Gebiets. Keine Live-Messung im Revier. Daten von MET Norway.</p>
    {point && accountKey ? <><div className={styles.actions}><button type="button" className={styles.primary} onClick={load} disabled={loading}>Prognose laden</button><label className={styles.hint} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44 }}><input type="checkbox" checked={automatic === true} aria-describedby={`${titleId}-automatic`} disabled={!automaticAvailable} onChange={weather.changeAutomatic} />Automatisch aktualisieren</label></div>{automatic && automaticMemoryOnly && <p className={styles.hint}>Die Auswahl kann hier nicht dauerhaft gespeichert werden und gilt nur für diese Sitzung.</p>}{!automaticAvailable && <p className={styles.hint}>Die automatische Aktualisierung ist auf diesem Gerät gerade nicht verfügbar. Du kannst die Prognose weiterhin einmalig laden.</p>}</> : <p className={styles.hint}>Hinterlege eine Reviergrenze, um eine regionale Modellprognose ausdrücklich abzurufen.</p>}
    {current && <><RevierForecastDays days={current.days}/><div className={styles.weatherGrid}>{current.entries.map(entry => <div className={styles.weatherItem} key={entry.time}><strong>{date(entry.time)}</strong>{current.daySamples && <WeatherSymbol code={current.daySamples.find(([stamp]) => stamp === entry.time)?.[3]} size={26}/>}<span>{entry.temperature.toLocaleString("de-CH", { maximumFractionDigits: 1 })} °C</span><small>Wind {(entry.windSpeed * 3.6).toLocaleString("de-CH", { maximumFractionDigits: 1 })} km/h</small></div>)}</div>{current.deprecated && <p className={styles.message}>Der Anbieter kennzeichnet diese API-Version als auslaufend. Die Anbindung muss überprüft werden.</p>}</>}
    {message && <p role="status" aria-live="polite" className={styles.message}>{message}</p>}
    <details className={styles.hint}><summary>Wetterdetails</summary>
      {point && accountKey && <><p className={styles.hint}>Mit «Prognose laden» rufst du einmalig die Modellprognose für die auf zwei Dezimalstellen gerundeten Koordinaten ({point.lat.toFixed(2)}, {point.lon.toFixed(2)}) über Jagdlatein bei MET Norway ab. Reviername, Konto und genaue Grenze werden nicht mitgesendet.</p><p id={`${titleId}-automatic`} className={styles.hint}>Die Automatik gilt nach deinem Einschalten für sichtbar geöffnete Reviere dieses Kontos, auch nach einem Revier- oder Grenzwechsel. Nur der jeweils gerundete Mittelpunkt wird übermittelt. Die Ein-/Auswahl wird auf diesem Gerät gespeichert; sie enthält keine Revierkennungen oder Koordinaten. Im Hintergrund wird nicht abgerufen. Die Quellenfristen gelten weiterhin.</p></>}
      {current && <p className={styles.hint}>Modellstand: {date(current.modelUpdatedAt)} · Daten abgerufen: {date(current.fetchedAt)} · Quelle geprüft: {date(current.checkedAt)}. Nächster Quellenabruf frühestens: {date(current.nextFetchAt)}.</p>}
      {official && <p className={styles.hint}><a href={official.url} target="_blank" rel="noopener noreferrer">{official.name} · Wetter und Warninformationen öffnen</a></p>}

      <p className={styles.hint}>Prognosedaten: <a href={REVIER_WEATHER_PROVIDER.url} target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href={REVIER_WEATHER_PROVIDER.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Die Tagesübersicht fasst die verfügbaren Prognosewerte zusammen. Das Symbol beschreibt die nächste Stunde oder die folgenden sechs Stunden ab der angegebenen Zeit. Wind ist in km/h umgerechnet. Gelände und örtliche Bedingungen können abweichen. Die Prognose ersetzt keine amtlichen Warninformationen.</p>
    </details>
  </section>;
}

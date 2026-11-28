import { useEffect, useId, useRef, useState } from "react";
import { getOfficialRevierWeather, getRevierWeatherPoint, presentRevierForecast, REVIER_WEATHER_PROVIDER } from "../lib/revier-weather";
import styles from "../styles/RevierPlanning.module.css";

const date = value => new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const alwaysCurrent = () => true;
export default function RevierWeather({ territory, accountKey, isCurrent = alwaysCurrent }) {
  const titleId = useId();
  const point = getRevierWeatherPoint(territory), official = getOfficialRevierWeather(territory?.country);
  const key = JSON.stringify([accountKey || null, territory?.id || null, point]);
  const identity = useRef({ key }); if (identity.current.key !== key) identity.current = { key };
  const origin = identity.current, mounted = useRef(null), request = useRef(null), busy = useRef(null);
  const [result, setResult] = useState(null), [notice, setNotice] = useState(null);
  const loggedOut = useRef(false), authKey = useRef(accountKey), [showLogin, setShowLogin] = useState(false);
  const parentGuard = useRef(isCurrent); parentGuard.current = isCurrent;
  if (authKey.current !== accountKey) { authKey.current = accountKey; loggedOut.current = false; }
  const current = result?.origin === origin ? result.data : null, message = notice?.origin === origin ? notice.message : "";
  const active = () => {
    try { return !loggedOut.current && mounted.current === origin && identity.current === origin && typeof isCurrent === "function" && isCurrent() && typeof parentGuard.current === "function" && parentGuard.current(); }
    catch { return false; }
  };
  useEffect(() => {
    mounted.current = origin; setShowLogin(loggedOut.current);
    const logout = () => { loggedOut.current = true; request.current?.abort(); request.current = null; busy.current = null; setResult(null); setNotice(null); setShowLogin(true); };
    window.addEventListener("jagdlatein-logout", logout);
    return () => { window.removeEventListener("jagdlatein-logout", logout); if (mounted.current === origin) mounted.current = null; request.current?.abort(); request.current = null; if (busy.current === origin) busy.current = null; };
  }, [origin]);
  async function load() {
    if (!active() || busy.current === origin || !point || !accountKey) return;
    const controller = new AbortController(); request.current = controller; busy.current = origin; setNotice({ origin, message: "Prognose wird geladen …" });
    const timer = setTimeout(() => controller.abort(), 18000);
    const live = () => active() && request.current === controller && !controller.signal.aborted;
    try {
      const response = await fetch("/api/revier/weather", { method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-Jagdlatein-Revier-Account": accountKey }, body: JSON.stringify(point) });
      if (!live()) return;
      const data = await response.json();
      if (!live()) return;
      if (response.status === 429) { setResult(null); setNotice({origin,message:"Dein Tageslimit für Wetteranfragen oder neue Prognosebereiche ist erreicht. Bitte nutze den amtlichen Wetterdienst. Am nächsten Tag sind neue Anfragen möglich."}); return; }
      if (!response.ok) throw new Error("Die Prognose ist gerade nicht verfügbar. Bitte nutze den amtlichen Wetterdienst.");
      const valid = presentRevierForecast(data, point, data.checkedAt, data.nextFetchAt);
      setResult({ origin, data: valid }); setNotice(null);
    } catch { if (active() && request.current === controller) { setResult(null); setNotice({ origin, message: "Die Prognose konnte nicht geladen werden. Bitte nutze den amtlichen Wetterdienst. Der Abrufdienst muss eingerichtet und die Mindestwartezeit eingehalten sein." }); } }
    finally { clearTimeout(timer); if (active() && request.current === controller) { request.current = null; if (busy.current === origin) busy.current = null; } }
  }
  if (showLogin) return <section className={styles.panel}><h2>Wetter</h2><p>Bitte erneut anmelden, bevor du eine Revierprognose abrufst.</p></section>;
  return <section className={styles.panel} aria-labelledby={titleId}>
    <h2 id={titleId}>Wetter</h2>
    <p className={styles.intro}>Modellprognose für einen gerundeten Flächenmittelpunkt deines Gebiets. Keine Live-Messung im Revier.</p>
    {point && accountKey ? <><p className={styles.hint}>Erst mit «Prognose laden» werden die auf zwei Dezimalstellen gerundeten Koordinaten ({point.lat.toFixed(2)}, {point.lon.toFixed(2)}) über Jagdlatein an MET Norway übertragen. Reviername, Konto und genaue Grenze werden nicht mitgesendet.</p><div className={styles.actions}><button type="button" className={styles.primary} onClick={load} disabled={busy.current === origin}>Prognose laden</button></div></> : <p className={styles.hint}>Hinterlege eine Reviergrenze, um eine regionale Modellprognose ausdrücklich abzurufen.</p>}
    {current && <><p className={styles.hint}>Modellstand: {date(current.modelUpdatedAt)} · Daten abgerufen: {date(current.fetchedAt)} · Quelle geprüft: {date(current.checkedAt)}. Nächster Quellenabruf frühestens: {date(current.nextFetchAt)}.</p><div className={styles.weatherGrid}>{current.entries.map(entry => <div className={styles.weatherItem} key={entry.time}><strong>{date(entry.time)}</strong><span>{entry.temperature.toLocaleString("de-CH", { maximumFractionDigits: 1 })} °C</span><small>Wind {entry.windSpeed.toLocaleString("de-CH", { maximumFractionDigits: 1 })} m/s</small></div>)}</div>{current.deprecated && <p className={styles.message}>Der Anbieter kennzeichnet diese API-Version als auslaufend. Die Anbindung muss überprüft werden.</p>}</>}
    {message && <p role="status" aria-live="polite" className={styles.message}>{message}</p>}
    {official && <p className={styles.hint}><a href={official.url} target="_blank" rel="noopener noreferrer">{official.name} · Wetter und Warninformationen öffnen</a></p>}
    <p className={styles.hint}>Prognosedaten: <a href={REVIER_WEATHER_PROVIDER.url} target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href={REVIER_WEATHER_PROVIDER.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Für diese Ansicht auf Temperatur und Windgeschwindigkeit gekürzt. Gelände und örtliche Bedingungen können abweichen. Die Prognose ersetzt keine amtlichen Warninformationen.</p>
  </section>;
}

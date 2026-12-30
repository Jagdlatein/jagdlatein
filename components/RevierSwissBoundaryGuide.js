import { useEffect, useRef, useState } from 'react';
import { swissBoundaryRegions, getSwissBoundaryRegion } from '../lib/revier-swiss-regions';
import { getRevierBoundarySource } from '../lib/revier-boundary-sources';
import { swissOrientationSource, FREIBURG, ZUG } from '../lib/revier-regional-sources';
import styles from '../styles/MeinRevier.module.css';

const alwaysCurrent = () => true;
const systemLabels = { revier: 'Revierjagd', patent: 'Patentjagd', regie: 'Regiejagd' };

// A local directory, not a profile editor. Changing this selection performs no
// request and never writes a territory, location, account or browser URL.
export default function RevierSwissBoundaryGuide({ territory, accountKey, disabled = false, isCurrent = alwaysCurrent }) {
  const signature = [territory.id, territory.country, territory.region, accountKey];
  const identity = useRef(null);
  if (!identity.current || signature.some((value, i) => !Object.is(value, identity.current.signature[i]))) identity.current = { signature };
  const origin = identity.current, mounted = useRef(null), currentGuard = useRef(isCurrent), blocked = useRef(disabled), signedOut = useRef(false);
  const previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; signedOut.current = false; }
  currentGuard.current = isCurrent; blocked.current = disabled;
  const [choice, setChoice] = useState(null);
  const visibleCode = choice?.origin === origin ? choice.code : territory.region;
  const region = getSwissBoundaryRegion(visibleCode);
  const currentChoice = useRef(null); currentChoice.current = visibleCode;
  function active() {
    try { return mounted.current === origin && identity.current === origin && !blocked.current && !signedOut.current && !!accountKey && isCurrent() === true && currentGuard.current() === true; }
    catch { return false; }
  }
  useEffect(() => {
    mounted.current = origin;
    const logout = () => { if (mounted.current === origin && identity.current === origin) signedOut.current = true; };
    window.addEventListener('jagdlatein-logout', logout); window.addEventListener('jagdlatein-account-deleted', logout);
    return () => {
      if (mounted.current === origin) mounted.current = null;
      window.removeEventListener('jagdlatein-logout', logout); window.removeEventListener('jagdlatein-account-deleted', logout);
    };
  }, [origin]);
  function select(code) {
    if (!active() || currentChoice.current !== visibleCode || !getSwissBoundaryRegion(code)) return;
    currentChoice.current = code; setChoice({ origin, code });
  }
  if (territory.country !== 'CH' || !region) return null;
  const source = getRevierBoundarySource('CH', region.code);
  const orientation = swissOrientationSource(region.code);
  return <div aria-label="Amtliche Karten der Schweizer Kantone">
    <h3>Schweiz · amtliche Karten</h3>
    <label className={styles.field}>Kanton<select aria-label="Kanton für amtliche Karten" value={region.code} disabled={disabled || !accountKey} onChange={event => select(event.target.value)}>
      {swissBoundaryRegions.map(item => <option value={item.code} key={item.code}>{item.name}</option>)}
    </select></label>
    <h4>{region.name} · {systemLabels[region.system]}</h4>
    {orientation?.id === FREIBURG ? <p>Wähle «{orientation.area}» und tippe auf eine Fläche für ihre Nummer. {orientation.description}</p>
      : orientation?.id === ZUG ? <p>In «Mein Revier» siehst du unter «{orientation.area}» alle sechs Jagdbezirke. Tippe auf eine Fläche, um Name und Nummer zu sehen. Die Grenzen wurden am {new Date(`${orientation.datasetDate}T12:00:00Z`).toLocaleDateString('de-CH', { dateStyle: 'long', timeZone: 'UTC' })} erfasst. Du kannst sie nicht als eigenes Revier übernehmen.</p>
      : region.system === 'patent' ? <p>Dieser Kanton nutzt Patentjagd. Jagd-, Schutz- und Verwaltungsgebiete in den amtlichen Karten sind keine verpachteten Jagdreviere.</p> : region.system === 'regie' ? <p>Im Kanton Genf gilt Regiejagd. Die amtliche Naturkarte zeigt keine privaten Pachtreviere.</p> : <p>{source ? `Direkt in der Jagdlatein-Karte: ${source.partial ? 'Teilabdeckung mit einem datierten amtlichen Datensatz' : 'datierter amtlicher Datensatz'}. Nicht unterstützte Originalgeometrien bleiben ohne Form.` : 'Für diesen Kanton ist noch kein freigegebener Revierdatensatz direkt in der Jagdlatein-Karte eingebunden.'}</p>}
    <p>{region.areaLabel}. {region.note}</p>
    <p>Die Auswahl hier ändert dein gespeichertes Revier nicht. Karten allein bestätigen weder aktuelle Jagdgrenzen noch eine Jagdberechtigung.</p>
    <a className={`${styles.button} ${styles.secondary}`} href={region.mapUrl} target="_blank" rel="noopener noreferrer">{region.mapLabel}</a>
    <details><summary>Quellen und Einordnung</summary>
      {orientation && <p><a href={orientation.url} target="_blank" rel="noopener noreferrer">{orientation.attribution}</a> · <a href={orientation.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a></p>}
      <p>Amtliche Verweise abgeglichen am {new Date(`${region.gatewayCheckedOn}T12:00:00Z`).toLocaleDateString('de-CH')}. Dies ist kein neues Prüfdatum für Grenzlinien oder örtliche Jagdregeln.</p>
      {region.evidenceUrls.map((url, index) => <p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{index === 0 ? 'Bundesamt für Umwelt · Jagdsysteme' : `Kantonaler Originalnachweis ${index}`}</a></p>)}
    </details>
  </div>;
}

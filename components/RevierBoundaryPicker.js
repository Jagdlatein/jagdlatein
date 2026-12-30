import { VORARLBERG, vorarlbergObjectLabel } from '../lib/revier-vorarlberg-label';
import { hasSwissNumber, swissNumberLabel } from '../lib/revier-swiss-numbers';
import { ZURICH, ZURICH_COUNT, ZURICH_DISTRICTS, matchesZurichEntry, zurichEntry } from '../lib/revier-zurich-catalogue';
import RevierKaerntenBoundaryPicker from './RevierKaerntenBoundaryPicker';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AMMERLAND_BOUNDARY_SOURCE_ID, AMMERLAND_TOWNS, ammerlandTown } from '../lib/revier-ammerland';
import { REGIONAL_MAP_SOURCES } from '../lib/revier-regional-sources';
import { recognizeRegionalMap } from '../lib/revier-regional-pages';
import useRevierMapBoundaries from '../hooks/useRevierMapBoundaries';
import RevierSwissBoundaryGuide from './RevierSwissBoundaryGuide';
import RevierDistrictCredit, { hasDistrictCredit } from './RevierDistrictCredit';
import { importRevierBoundary } from '../lib/revier-core';
import { getRevierBoundarySource } from '../lib/revier-boundary-sources';
import { getRevierMapBoundaryLimits } from '../lib/revier-boundary-limits';
import { getSolothurnBoundaryKind } from '../lib/revier-solothurn-catalogue';
import { getAargauBoundaryKind } from '../lib/revier-aargau-catalogue';
import { getStGallenBoundaryKind, getStGallenBoundaryCategory } from '../lib/revier-stgallen-catalogue';
import { normalizeRevierBoundarySource, isRevierBoundaryFeatureId, getRevierBoundaryNotices, getRevierBoundaryDateLabel, getRevierBoundaryDateNotice } from '../lib/revier-provenance';
import { HESSEN_GG_BOUNDARY_SOURCE_ID, getHessenGrossGerauEntry } from '../lib/revier-hessen-catalogue';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, CHEMNITZ_CATALOGUE, getChemnitzBoundaryEntry } from '../lib/revier-chemnitz-catalogue';
import { BERN_BOUNDARY_SOURCE_ID, BERN_CATALOGUE, BERN_SNAPSHOT_FETCHED_AT, getBernBoundaryEntry, getBernBoundaryStatus } from '../lib/revier-bern-catalogue';
import styles from '../styles/MeinRevier.module.css';

const alwaysCurrent = () => true;
const knownHessenEntry = entry => {
  const local = getHessenGrossGerauEntry(entry.id, entry.name);
  return !!local && entry.kind === 'territory' && local.category === entry.category && local.districtNumber === entry.districtNumber;
};
const knownChemnitzEntry = entry => {
  const local = getChemnitzBoundaryEntry(entry.id, entry.name);
  return !!local && local.kind === entry.kind;
};
const exactFields = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
const knownBernEntry = entry => {
  const local = getBernBoundaryEntry(entry.id, entry.name);
  return !!local && local.kind === entry.kind && entry.status === getBernBoundaryStatus(entry.id, entry.name) &&
    exactFields(entry, ['id', 'name', 'kind', 'status', 'message']) && typeof entry.message === 'string' &&
    entry.message.trim() && entry.message.length <= 1000 && !/[\u0000-\u001f\u007f]/.test(entry.message);
};
const knownBernCatalogue = (result, source) => {
  const counts = { numberMatched: 17, numberReturned: 17, featureCount: 17, complete: true, territories: 0, protectedAreas: 0, referenceAreas: 17, ready: 16, unsupported: 1 };
  return exactFields(result, ['available', 'source', 'fetchedAt', 'completeness', 'entries', 'message', 'accountKey']) &&
    typeof result.message === 'string' && result.message.trim() && result.message.length <= 1000 && !/[\u0000-\u001f\u007f]/.test(result.message) &&
    result.available === true && result.fetchedAt === BERN_SNAPSHOT_FETCHED_AT &&
    exactFields(result.source, Object.keys(source)) && Object.keys(source).every(field => result.source[field] === source[field]) &&
    exactFields(result.completeness, Object.keys(counts)) && Object.keys(counts).every(field => result.completeness[field] === counts[field]) &&
    Array.isArray(result.entries) && result.entries.length === BERN_CATALOGUE.length;
};
const knownEntryKind = (source, entry) => source.id === ZURICH ? matchesZurichEntry(entry) : source.id === BERN_BOUNDARY_SOURCE_ID
  ? knownBernEntry(entry)
  : source.id === CHEMNITZ_BOUNDARY_SOURCE_ID
  ? knownChemnitzEntry(entry)
  : source.id === HESSEN_GG_BOUNDARY_SOURCE_ID
  ? knownHessenEntry(entry)
  : source.id === 'ch-sg-jagdreviere-20240819'
  ? ['territory', 'special-area'].includes(entry.kind) && getStGallenBoundaryKind(entry.id, entry.name) === entry.kind && getStGallenBoundaryCategory(entry.id, entry.name) === entry.category
  : source.id === 'ch-ag-jagdreviere-20190101'
  ? ['territory', 'special-area'].includes(entry.kind) && getAargauBoundaryKind(entry.id, entry.name) === entry.kind
  : source.id === 'ch-so-jagdreviere-20230301'
  ? ['territory', 'special-area'].includes(entry.kind) && getSolothurnBoundaryKind(entry.id, entry.name) === entry.kind
  : (source.region === 'LU' ? ['territory', 'federal-ban', 'cantonal-ban'] : ['territory']).includes(entry.kind);

function LegacyRevierBoundaryPicker({ territory, accountKey, onSelect, disabled = false, isCurrent = alwaysCurrent }) {
  const [data, setData] = useState(null), [selected, setSelected] = useState(''), [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mounted = useRef(false), signedOut = useRef(false), current = useRef(''), pending = useRef(null), ticket = useRef(0), busyRef = useRef(false);
  const selectedRef = useRef(''), previewRef = useRef(null), dataRef = useRef(null), disabledRef = useRef(disabled), onSelectRef = useRef(onSelect);
  const parentGuard = useRef(isCurrent); parentGuard.current = isCurrent;
  const previousAccount = useRef(accountKey);
  disabledRef.current = disabled; onSelectRef.current = onSelect;
  const origin = JSON.stringify([territory.id, territory.country, territory.region, accountKey]); current.current = origin;
  const wildraumSource = getRevierBoundarySource(territory.country, territory.region)?.id === BERN_BOUNDARY_SOURCE_ID;
  function parentActive() {
    try { return typeof isCurrent === 'function' && isCurrent() === true && typeof parentGuard.current === 'function' && parentGuard.current() === true; }
    catch { return false; }
  }
  const live = () => mounted.current && !signedOut.current && current.current === origin && !disabledRef.current && parentActive();
  function clear() {
    ticket.current++; pending.current?.abort(); busyRef.current = false;
    selectedRef.current = ''; previewRef.current = null; dataRef.current = null;
    setBusy(false); setData(null); setSelected(''); setPreview(null); setError('');
  }
  useEffect(() => {
    mounted.current = true; signedOut.current = !accountKey;
    const logout = () => { signedOut.current = true; clear(); };
    window.addEventListener('jagdlatein-logout', logout);
    return () => { mounted.current = false; signedOut.current = true; ticket.current++; pending.current?.abort(); window.removeEventListener('jagdlatein-logout', logout); };
  }, []);
  useEffect(() => {
    if (previousAccount.current !== accountKey) { signedOut.current = !accountKey; previousAccount.current = accountKey; }
    clear();
  }, [origin]);
  async function request(id = null) {
    if (!live() || busyRef.current || !accountKey || data !== dataRef.current) return;
    const listed = id && data?.entries.find(entry => entry.id === id);
    if (id && (wildraumSource || selectedRef.current !== id || listed?.status !== 'ready' || listed.kind !== 'territory')) return;
    busyRef.current = true; setBusy(true); setError(''); previewRef.current = null; setPreview(null);
    const job = ++ticket.current, controller = new AbortController(); pending.current = controller;
    let timer;
    try {
      const query = new URLSearchParams({ country: territory.country, region: territory.region }); if (id) query.set('id', id);
      const operation = (async () => {
        const response = await fetch(`/api/revier/boundaries?${query}`, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
        if (!live() || job !== ticket.current || controller.signal.aborted) return null;
        const result = await response.json();
        if (!live() || job !== ticket.current || controller.signal.aborted) return null;
        if (!response.ok) throw Object.assign(new Error(result.message || 'Die Reviergrenzen konnten nicht geladen werden.'), { status: response.status });
        const source = getRevierBoundarySource(territory.country, territory.region);
        const sourceMatches = source && result.source && ['id', 'title', 'url', 'license', 'licenseUrl', 'termsUrl', 'datasetDate', 'country', 'region'].every(field => result.source[field] === source[field]);
        // A fresh detail response must still describe the chosen row.
        // The provider can update its data between the two requests.
        if (id && result.accountKey === accountKey && result.available === true && sourceMatches &&
            (source.id === VORARLBERG || hasSwissNumber(source.id)) && (data !== dataRef.current || data.source?.id !== source.id || listed.id !== result.entry?.id ||
             listed.name !== result.entry.name || listed.status !== result.entry.status || listed.kind !== result.entry.kind)) {
          throw Object.assign(new Error('Die Angaben haben sich geändert. Bitte die Revierliste neu laden.'), { staleList: true });
        }
        if (result.accountKey !== accountKey || typeof result.available !== 'boolean' ||
          (result.available && !sourceMatches) ||
          (!id && source?.id === BERN_BOUNDARY_SOURCE_ID && !knownBernCatalogue(result, source)) ||
          (!id && (!Array.isArray(result.entries) || source?.id === ZURICH && result.entries.length !== ZURICH_COUNT || result.entries.length > getRevierMapBoundaryLimits(source?.id).features || source?.id === CHEMNITZ_BOUNDARY_SOURCE_ID && (result.entries.length !== CHEMNITZ_CATALOGUE.length || result.completeness?.featureCount !== 20 || result.completeness?.numberMatched !== 20 || result.completeness?.numberReturned !== 20 || result.completeness?.complete !== true || result.completeness?.territories !== 19 || result.completeness?.referenceAreas !== 1 || result.completeness?.protectedAreas !== 0) || new Set(result.entries.map(entry => entry?.id)).size !== result.entries.length || result.entries.some(entry => !isRevierBoundaryFeatureId(source?.id, entry?.id) || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 160 || /[\u0000-\u001f\u007f]/.test(entry.name) || !['ready', 'unsupported'].includes(entry.status) || !knownEntryKind(source, entry)))) ||
          (id && (!result.available || result.entry?.id !== id || result.entry.kind !== 'territory' || !knownEntryKind(source, result.entry)))) throw new Error('Deine Auswahl oder Anmeldung hat sich geändert.');
        if (id) {
          const boundarySource = normalizeRevierBoundarySource(result.boundarySource, territory);
          if (!boundarySource || boundarySource.sourceId !== source.id || boundarySource.featureId !== id || boundarySource.fetchedAt !== result.fetchedAt || boundarySource.changed) throw new Error('Die Angaben zur Quelle fehlen oder passen nicht zur Grenze. Bitte lade die Grenze erneut.');
          return { ...result, source, boundarySource, entry: { ...result.entry, boundary: importRevierBoundary(JSON.stringify(result.entry.boundary), 'geojson') } };
        }
        return result;
      })();
      const result = await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(Object.assign(new Error('Der Abruf dauert zu lange. Bitte später erneut versuchen.'), { name: 'AbortError' })); }, 22000);
      })]);
      if (!live() || job !== ticket.current || controller.signal.aborted || id && id !== selectedRef.current) return;
      if (id) { previewRef.current = result; setPreview(result); }
      else { selectedRef.current = ''; setSelected(''); dataRef.current = result; setData(result); }
    } catch (problem) {
      if (live() && job === ticket.current) {
        if ([401, 403, 409].includes(problem.status)) signedOut.current = true;
        if (signedOut.current || problem.staleList) {
          selectedRef.current = ''; previewRef.current = null; dataRef.current = null;
          setData(null); setSelected(''); setPreview(null);
        }
        setError(problem.name === 'AbortError' ? 'Der Abruf dauert zu lange. Bitte später erneut versuchen.' : problem.message);
      }
    } finally {
      clearTimeout(timer);
      if (mounted.current && current.current === origin && job === ticket.current) { busyRef.current = false; setBusy(false); }
    }
  }
  function select(value) {
    if (!live() || busyRef.current || data !== dataRef.current || wildraumSource || value && !dataRef.current?.entries.some(entry => entry.id === value && entry.status === 'ready' && entry.kind === 'territory')) return;
    ticket.current++; pending.current?.abort(); selectedRef.current = value; previewRef.current = null;
    setSelected(value); setPreview(null); setError('');
  }
  function apply() {
    if (!live() || busyRef.current || wildraumSource || !preview || previewRef.current !== preview || preview.entry.id !== selectedRef.current) return;
    // Consume the exact preview before callbacks; retained buttons and double
    // clicks cannot submit a superseded territory or submit the same copy twice.
    previewRef.current = null; setPreview(null); ticket.current++;
    onSelectRef.current?.(preview.entry.boundary, preview.entry.name, preview.boundarySource);
  }
  if (!parentActive()) return null;
  const showData = data && (!(wildraumSource || data.source?.id === BERN_BOUNDARY_SOURCE_ID) || data.source?.id === getRevierBoundarySource(territory.country, territory.region)?.id);
  const guide = <RevierSwissBoundaryGuide territory={territory} accountKey={accountKey} disabled={disabled} isCurrent={live} />;
  if (!getRevierBoundarySource(territory.country, territory.region)) return <section className={styles.card} aria-label="Gebietsgrenze und amtliche Karten">{territory.country === 'CH' ? guide : <><h3>Reviergrenze zuweisen</h3><p>Für diese Region gibt es in Jagdlatein noch keine nutzbaren amtlichen Reviergrenzen.</p></>}<p>Unten kannst du deine eigene Gebietsskizze als KML- oder GeoJSON-Datei importieren. Der Name allein legt weder Lage noch Grenze fest.</p></section>;
  return <section className={styles.card} aria-labelledby="revier-official-picker"><h3 id="revier-official-picker">{wildraumSource ? 'Wildräume Bern' : 'Amtliches Revier auswählen'}</h3>
    <p>{wildraumSource ? 'Amtliche Wildräume zur grossräumigen Wildbewirtschaftung, keine privaten Pachtreviere. Diese Ebene weist keine Schutzgebietsregeln aus und bestätigt keine Jagdberechtigung.' : 'Lade die amtlichen Daten deiner Region. Deine eigene Reviergrenze wird dabei nicht übermittelt.'}</p>
    <button className={`${styles.button} ${styles.secondary}`} type="button" disabled={busy || disabled || signedOut.current} onClick={() => request()}>{busy ? 'Wird geladen …' : wildraumSource ? 'Wildräume abrufen' : 'Verfügbare Reviere abrufen'}</button>
    {error && <p role="alert">{error}</p>}
    {showData && <><p>{data.message}</p>{data.completeness && <p>{wildraumSource ? <>{data.completeness.referenceAreas} Wildräume · keine Revierübernahme</> : <>{data.completeness.featureCount} Einträge insgesamt · {data.completeness.territories} Revierobjekte{data.source.id !== AMMERLAND_BOUNDARY_SOURCE_ID && <> · {data.source.id === ZURICH ? <>{data.completeness.referenceAreas} ohne Jagdbezirk · nur zur Orientierung</> : data.source.id === CHEMNITZ_BOUNDARY_SOURCE_ID ? <>{data.completeness.referenceAreas} Referenzfläche · keine Revierübernahme</> : <>{data.completeness.protectedAreas} {data.source.id === 'ch-sg-jagdreviere-20240819' ? 'weitere Gebietsobjekte' : data.entries.some(entry => entry.kind === 'special-area') ? 'gesonderte Schutzflächen' : 'Banngebietsobjekte'}</>}</>}</>} · {data.completeness.ready} darstellbar · {data.completeness.unsupported} {wildraumSource ? 'nicht darstellbar' : 'nicht übernommen'}.</p>}{data.entries.length > 0 && <label className={styles.field}>{wildraumSource ? 'Wildraum' : 'Revier'} aus der amtlichen Liste<select value={selected} disabled={busy || disabled} onChange={event => select(event.target.value)}><option value="">{wildraumSource ? 'Wildraum wählen' : 'Revier wählen'}</option>{!wildraumSource && (data.source.id === ZURICH ? ZURICH_DISTRICTS : data.source.id === AMMERLAND_BOUNDARY_SOURCE_ID ? AMMERLAND_TOWNS : ['Reviere']).map(group => {
        const options = data.entries.filter(entry => entry.kind === 'territory' &&
          (data.source.id !== ZURICH || zurichEntry(entry.id, entry.name)?.district === group) &&
          (data.source.id !== AMMERLAND_BOUNDARY_SOURCE_ID || ammerlandTown(data.source.id, entry.id) === group));
        return options.length > 0 && <optgroup key={group} label={group}>{options.map(entry =>
          <option key={entry.id} value={entry.id} disabled={entry.status !== 'ready'}>{entry.name}{data.source.id === VORARLBERG && ' · Objekt ' + entry.id}{(data.source.id === ZURICH || hasSwissNumber(data.source.id)) && ` · Nr. ${entry.id}`}{entry.status !== 'ready' ? ' · Grenze noch nicht darstellbar' : ''}</option>
        )}</optgroup>;
      })}{data.entries.some(entry => entry.kind !== 'territory') && <optgroup label={data.source.id === ZURICH ? 'Ohne Jagdbezirk · keine Revierübernahme' : wildraumSource ? 'Wildräume · keine Revierübernahme' : data.source.id === CHEMNITZ_BOUNDARY_SOURCE_ID ? 'Referenzflächen · keine Revierübernahme' : data.source.id === 'ch-sg-jagdreviere-20240819' ? 'Weitere Gebiete · keine Revierübernahme' : data.entries.some(entry => entry.kind === 'special-area') ? 'Schutzflächen · keine Revierübernahme' : 'Banngebietsobjekte · keine Revierübernahme'}>{data.entries.filter(entry => entry.kind !== 'territory').map(entry => <option key={entry.id} value={entry.id} disabled>{entry.name} · {wildraumSource ? `Wildraum${entry.status === 'unsupported' ? ' · Grenze nicht darstellbar' : ''}` : data.source.id === ZURICH ? 'Nur zur Orientierung' : data.source.id === CHEMNITZ_BOUNDARY_SOURCE_ID ? 'Referenzfläche' : data.source.id === 'ch-sg-jagdreviere-20240819' ? entry.category : entry.kind === 'federal-ban' ? 'eidgenössisch' : entry.kind === 'cantonal-ban' ? 'kantonal' : 'Schongebiet laut Quelle'}</option>)}</optgroup>}</select></label>}
      {!wildraumSource && selected && <button className={styles.button} type="button" disabled={busy || disabled} onClick={() => request(selected)}>Grenze zur Vorschau laden</button>}
    </>}
    {!wildraumSource && preview && <div className={styles.status}><h4>{preview.entry.name}{preview.source.id === VORARLBERG && ' · ' + vorarlbergObjectLabel(preview.boundarySource)}{hasSwissNumber(preview.source.id) && ' · ' + swissNumberLabel(preview.boundarySource)}</h4><p>Quelle: {preview.source.title}. {getRevierBoundaryDateLabel(preview.source.id, 'Angegebener Datenstand')}: {preview.source.datasetDate}. Abruf: {new Date(preview.fetchedAt).toLocaleString('de-CH')}. Lizenz: {preview.source.license}.</p><p>{getRevierBoundaryNotices(preview.boundarySource)?.attribution}</p>{getRevierBoundaryDateNotice(preview.source.id) && <p>{getRevierBoundaryDateNotice(preview.source.id)}</p>}<p>Du übernimmst eine Kopie der Grenze in deinen Entwurf. Wir können die Aktualität des Verzeichnisses nicht bestätigen. Neuere Verzeichnisse und Änderungen vor Ort können abweichen. Bei der Weitergabe bleiben Quelle und Nutzungsbedingungen erhalten.</p><button className={styles.button} type="button" disabled={disabled} onClick={apply}>Zur Importvorschau übernehmen</button><p><a href={preview.source.url} target="_blank" rel="noopener noreferrer">Datensatz und Herkunft</a> · <a href={preview.source.licenseUrl} target="_blank" rel="noopener noreferrer">Lizenznachweis</a> · <a href={preview.source.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a></p></div>}
    {guide}
  </section>;
}

// Import into an existing territory stays a separate preview. The map itself
// continues to open new copies directly when an outline is tapped.
function RegionalImport({ territory, accountKey, onSelect, disabled, isCurrent = alwaysCurrent, source }) {
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState(null);
  const origin = useRef({}).current;
  const catalogue = useRevierMapBoundaries({ territory, accountKey, origin, isCurrent, selectedSourceId: source.id, enabled: enabled && !disabled });
  const data = catalogue.phase === 'ready' && catalogue.data?.source.id === source.id ? catalogue.data : null;
  const entries = data?.entries.filter(entry => entry.kind === 'territory' && entry.status === 'ready') || [];
  const chosen = entries.includes(selected?.entry) ? selected.entry : null;
  const latest = useRef(null);
  latest.current = { data, selected, disabled };
  function valid() {
    return isCurrent() && !disabled && !latest.current.disabled && latest.current.data === data && latest.current.selected === selected && data &&
      recognizeRegionalMap(data, { country: territory.country, region: territory.region, accountKey }) === data;
  }
  return <section className={styles.card} aria-label="Amtliches Revier auswählen">
    <h3>{source.area}</h3><p>{source.notice}</p>
    {!enabled && <button type="button" disabled={disabled} className={styles.button} onClick={() => { if (isCurrent() && !disabled) setEnabled(true); }}>Reviere laden</button>}
    {catalogue.phase === 'loading' && <p role="status">Karte wird geladen … {catalogue.progress && (catalogue.progress.pagesDone + ' / ' + catalogue.progress.pagesTotal)}</p>}
    {!!catalogue.error && <p role="alert">{catalogue.error}</p>}
    {catalogue.phase === 'error' && <button type="button" disabled={disabled} onClick={() => { if (isCurrent() && !disabled) void catalogue.reload(); }}>Erneut laden</button>}
    {data && <>
      <label>Revier<select disabled={disabled} value={chosen?.id || ''} onChange={event => {
        if (!valid()) return;
        const entry = entries.find(item => item.id === event.target.value);
        const next = entry ? { entry } : null;
        latest.current.selected = next;
        setSelected(next);
      }}><option value="">Revier wählen</option>{entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}{hasSwissNumber(source.id) && ' · ' + swissNumberLabel(entry.boundarySource)}</option>)}</select></label>
      <button type="button" className={styles.button} disabled={disabled || !chosen} onClick={() => {
        if (!valid() || !chosen) return;
        latest.current.selected = null;
        setSelected(null);
        onSelect?.(chosen.boundary, chosen.name, chosen.boundarySource);
      }}>Zur Importvorschau übernehmen</button>
    </>}
    <p>{hasDistrictCredit(source.id) ? <RevierDistrictCredit sourceId={source.id} /> : <><a href={source.url} target="_blank" rel="noopener noreferrer">{source.attribution}</a> · <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a></>}</p>
  </section>;
}

function BoundaryEdition(props) {
  const { territory, editions, disabled, isCurrent = alwaysCurrent } = props;
  const previous = getRevierBoundarySource(territory.country, territory.region);
  const choices = previous ? [previous, ...editions] : editions;
  const [current, setCurrent] = useState(() => ({
    id: choices.find(item => item.id === territory.boundarySource?.sourceId)?.id || choices[0].id,
  }));
  const owner = useRef(current), live = useRef(true), ended = useRef(false);
  const latest = useRef(null);
  latest.current = { isCurrent, disabled };
  useLayoutEffect(() => {
    live.current = true;
    const stop = () => { ended.current = true; };
    window.addEventListener('jagdlatein-logout', stop);
    window.addEventListener('jagdlatein-account-deleted', stop);
    return () => {
      live.current = false;
      window.removeEventListener('jagdlatein-logout', stop);
      window.removeEventListener('jagdlatein-account-deleted', stop);
    };
  }, []);
  const currentScope = () => {
    try {
      return live.current && !ended.current && owner.current === current &&
        isCurrent() === true && latest.current.isCurrent() === true;
    } catch { return false; }
  };
  const active = () => !disabled && !latest.current.disabled && currentScope();
  function change(id) {
    if (!active() || current.id === id || !choices.some(item => item.id === id)) return;
    // Retire a pending child before the next render, even during A → B → A.
    owner.current = { id };
    setCurrent(owner.current);
  }
  const source = choices.find(item => item.id === current.id);
  const alternative = choices.find(item => item.id !== current.id);
  const label = item => item.area || item.title;
  return <>
    {choices.length > 2 ? <label className={styles.field}>Kreis oder Stadt
      <select aria-label="Grenzdatensatz wählen" value={source.id} disabled={disabled}
        onChange={event => { if (active()) change(event.currentTarget?.value ?? event.target?.value); }}>
        {choices.map(item => <option key={item.id} value={item.id}>{label(item)}</option>)}
      </select>
    </label> : alternative && <button type="button" className={styles.button} disabled={disabled} onClick={() => change(alternative.id)}>
      {alternative.area || 'Aargau · 2019–2026'} anzeigen
    </button>}
    {source === previous ? <LegacyRevierBoundaryPicker {...props} isCurrent={currentScope} />
      : <RegionalImport {...props} key={source.id} source={source} isCurrent={active} />}
  </>;
}

// Separate children keep hook ordering stable across regional changes.
export default function RevierBoundaryPicker(props) {
  const editions = REGIONAL_MAP_SOURCES.filter(item => !item.referenceOnly && item.country === props.territory.country && item.region === props.territory.region);
  if (editions.length) return <BoundaryEdition {...props} editions={editions} key={JSON.stringify([props.accountKey, props.territory.id, props.territory.country, props.territory.region, props.territory.boundarySource?.sourceId])} />;
  return props.territory.country === 'AT' && props.territory.region === 'K'
    ? <RevierKaerntenBoundaryPicker {...props} /> : <LegacyRevierBoundaryPicker {...props} />;
}

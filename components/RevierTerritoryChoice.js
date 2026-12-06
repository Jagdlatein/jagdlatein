'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import useRevierMapBoundaries from '../hooks/useRevierMapBoundaries';
import { REVIER_BOUNDARY_SOURCES, getRevierBoundarySource } from '../lib/revier-boundary-sources';
import { getExamProfileDetails } from '../lib/exam-profile';
import { getRevierBoundaryDateLabel, getRevierBoundaryDateNotice } from '../lib/revier-provenance';
import styles from '../styles/RevierTerritoryChoice.module.css';

const alwaysCurrent = () => true;
const browserPath = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const validAccount = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const sources = REVIER_BOUNDARY_SOURCES.filter(source => getRevierBoundarySource(source.country, source.region)?.id === source.id);
const findCopies = (territories, source, entry) => territories.filter(item => item.country === source.country && item.region === source.region && item.boundarySource?.sourceId === source.id && item.boundarySource?.featureId === entry.id);
const searchable = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-CH');

export default function RevierTerritoryChoice({ territory, territories = [], accountKey, scopeKey, routePath, disabled = false, isCurrent = alwaysCurrent, onChoose, onCancel, onCreate, onSessionInvalid }) {
  const [sourceId, setSourceId] = useState(() => getRevierBoundarySource(territory?.country, territory?.region)?.id || '');
  const [ui, setUi] = useState(null), [longForm, setLongForm] = useState(null);
  const initialPath = useRef(browserPath()), expectedPath = routePath === undefined ? initialPath.current : routePath;
  const revision = useRef({}), currentRevision = revision.current;
  const identity = useRef(null), signature = [scopeKey, accountKey, sourceId, expectedPath, currentRevision];
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature };
  const scope = identity.current, mounted = useRef(null), parent = useRef(isCurrent), blocked = useRef(disabled), signedOut = useRef(false), lastAccount = useRef(accountKey), operation = useRef(null);
  const visibleUI = ui?.owner === scope ? ui : { query: '', pending: false, error: '' };
  const { query, pending, error } = visibleUI;
  const queryValue = useRef(query), queryOwner = useRef({}); queryValue.current = query;
  const currentQueryOwner = queryOwner.current;
  function updateUI(transform) { setUi(previous => ({ ...transform(previous?.owner === scope ? previous : { query: '', pending: false, error: '' }), owner: scope })); }
  function setQuery(value) { updateUI(previous => ({ ...previous, query: value })); }
  function setPending(value) { updateUI(previous => ({ ...previous, pending: value })); }
  function setError(value) { updateUI(previous => ({ ...previous, error: value })); }
  if (lastAccount.current !== accountKey) { lastAccount.current = accountKey; signedOut.current = false; }
  parent.current = isCurrent; blocked.current = disabled;
  const heading = useRef(null), root = useRef(null), nameInput = useRef(null), errorNode = useRef(null), longRef = useRef(longForm); longRef.current = longForm;
  function parentActive() { try { return isCurrent() === true && parent.current() === true; } catch { return false; } }
  function alive() {
    try { return validAccount(accountKey) && mounted.current === scope && identity.current === scope && revision.current === currentRevision && !signedOut.current && browserPath() === expectedPath && parentActive(); }
    catch { return false; }
  }
  const active = () => alive() && !blocked.current;
  useEffect(() => {
    mounted.current = scope;
    const logout = () => { if (mounted.current === scope && identity.current === scope) { signedOut.current = true; operation.current = null; longRef.current = null; setLongForm(null); setError('Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.'); } };
    window.addEventListener('jagdlatein-logout', logout); window.addEventListener('jagdlatein-account-deleted', logout);
    return () => { if (mounted.current === scope) mounted.current = null; if (operation.current?.scope === scope) operation.current = null; window.removeEventListener('jagdlatein-logout', logout); window.removeEventListener('jagdlatein-account-deleted', logout); };
  }, [scope]);
  const source = sources.find(item => item.id === sourceId) || null;
  const profile = useMemo(() => ({ country: source?.country || territory?.country, region: source?.region || territory?.region }), [source?.country, source?.region, territory?.country, territory?.region]);
  const catalogue = useRevierMapBoundaries({ territory: profile, accountKey, origin: scope, enabled: !!source && !disabled, isCurrent: active, onSessionInvalid });
  const dataset = catalogue.data?.source?.id === source?.id ? catalogue.data : null;
  const latest = useRef(null); latest.current = { scope, dataset, territories };
  const currentDataset = value => active() && latest.current.scope === scope && !!value && latest.current.dataset === value;
  const currentEntry = (value, entry) => currentDataset(value) && queryOwner.current === currentQueryOwner && value.entries.some(item => item === entry && item.kind === 'territory' && item.status === 'ready');
  const visibleLongForm = longForm?.owner === scope && longForm.dataset === dataset && dataset?.entries.some(item => item === longForm.entry) ? longForm : null;
  const locked = disabled || pending;
  function toTop(target = heading.current) {
    const container = root.current?.closest('[data-revier-choice-page]') || root.current;
    if (container) container.scrollTop = 0;
    target?.focus({ preventScroll: true });
  }
  useEffect(() => { if (active()) toTop(visibleLongForm ? nameInput.current : heading.current); }, [scope, visibleLongForm?.session]);
  useEffect(() => { if (error && alive()) toTop(errorNode.current); }, [error]);
  function changeSource(event) {
    if (!active() || operation.current || longRef.current?.owner === scope) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value !== 'string' || !sources.some(item => item.id === value)) return;
    revision.current = {}; longRef.current = null; setLongForm(null); setQuery(''); setError(''); setPending(false); setSourceId(value);
  }
  function changeQuery(event) {
    if (!active() || operation.current || longRef.current?.owner === scope) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value === 'string' && value.length <= 120 && value !== queryValue.current) { queryOwner.current = {}; queryValue.current = value; setQuery(value); }
  }
  async function perform(callback, selection = null) {
    if (!active() || operation.current || typeof callback !== 'function' || selection && !currentEntry(selection.dataset, selection.entry)) return;
    const job = { scope }; operation.current = job; setPending(true); setError('');
    const currentJob = () => alive() && operation.current === job && (!selection || latest.current.dataset === selection.dataset && selection.dataset.entries.includes(selection.entry));
    try {
      const accepted = await callback();
      if (currentJob() && accepted !== true) setError('Das Revier konnte nicht geöffnet werden. Bitte erneut wählen.');
    } catch (problem) {
      if (currentJob()) setError(problem instanceof Error && problem.message ? problem.message : 'Das Revier konnte nicht geöffnet werden. Bitte erneut wählen.');
    } finally { if (operation.current === job) { operation.current = null; if (alive()) setPending(false); } }
  }
  function choose(value, entry) {
    if (!currentEntry(value, entry) || operation.current) return;
    const copies = findCopies(latest.current.territories, value.source, entry);
    if (copies.length > 1 || !copies.length && latest.current.territories.length >= 10) return;
    if (!copies.length && entry.name.length > 80) {
      const form = { owner: scope, session: {}, dataset: value, entry, name: '' }; longRef.current = form; setLongForm(form); setError(''); return;
    }
    void perform(() => onChoose?.({ dataset: value, entry, country: value.source.country, region: value.source.region }), { dataset: value, entry });
  }
  function changeName(event) {
    if (!active() || operation.current || !visibleLongForm || longRef.current?.session !== visibleLongForm.session || !currentEntry(visibleLongForm.dataset, visibleLongForm.entry)) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value !== 'string' || value.length > 80) return;
    const next = { ...longRef.current, name: value }; longRef.current = next; setLongForm(next);
  }
  function submitName(event) {
    if (!active() || operation.current || !visibleLongForm || longRef.current?.session !== visibleLongForm.session || !currentEntry(visibleLongForm.dataset, visibleLongForm.entry)) return;
    event.preventDefault(); const chosen = longRef.current, name = chosen.name.trim();
    if (!name || /[\u0000-\u001f\u007f]/.test(name)) { setError('Bitte einen Reviernamen mit höchstens 80 Zeichen eingeben.'); return; }
    void perform(() => onChoose?.({ dataset: chosen.dataset, entry: chosen.entry, country: chosen.dataset.source.country, region: chosen.dataset.source.region, name }), chosen);
  }
  function backToList() {
    if (!active() || operation.current || !visibleLongForm || longRef.current?.session !== visibleLongForm.session) return;
    longRef.current = null; setLongForm(null); setError('');
  }
  if (!parentActive() || !validAccount(accountKey) || signedOut.current) return null;
  const needle = searchable(query.trim()), entries = dataset?.entries.filter(entry => entry.kind === 'territory' && (!needle || searchable(entry.name).includes(needle) || entry.id.includes(needle))) || [];
  return <section ref={root} className={styles.choice} aria-label="Direkte Revierauswahl">
    <header><h2 ref={heading} tabIndex={-1}>Revier wählen</h2><button type="button" aria-label="Revierauswahl schliessen" disabled={locked} onClick={() => void perform(onCancel)}>×</button></header>
    {error && <p ref={errorNode} tabIndex={-1} role="alert" className={styles.error}>{error}</p>}
    {visibleLongForm ? <form onSubmit={submitName}>
      <h3>{visibleLongForm.entry.name}</h3><p>Der Originalname ist länger als 80 Zeichen. Wähle einen kurzen Namen für deine eigene Revierkopie. Die Herkunft bleibt erhalten.</p>
      <label>Name im Revierkonto<input ref={nameInput} required maxLength={80} value={visibleLongForm.name} disabled={locked} onChange={changeName} /></label>
      <div className={styles.actions}><button type="submit" disabled={locked}>Revier öffnen</button><button type="button" disabled={locked} onClick={backToList}>Zur Revierliste</button></div>
    </form> : <>
      <label>Region<select aria-label="Region wählen" value={sourceId} disabled={locked} onChange={changeSource}><option value="" disabled>Region wählen</option>{sources.map(item => { const details = getExamProfileDetails(item); return <option key={item.id} value={item.id}>{details?.country.name || item.country} · {details?.region.name || item.region}</option>; })}</select></label>
      <label>Revier suchen<input type="search" aria-label="Revier suchen" value={query} onChange={changeQuery} maxLength={120} disabled={locked} placeholder="Name oder Nummer" autoComplete="off" /></label>
      {source ? <p className={styles.limit}>{source.area && <>{source.area}<br /></>}{getRevierBoundaryDateLabel(source.id, 'Quellstand')}: {source.datasetDate}{source.partial ? ' · Teilabdeckung' : ''}. {getRevierBoundaryDateNotice(source.id) || 'Heutige Grenzen und Jagdberechtigung sind nicht bestätigt.'}</p> : <p className={styles.limit}>Wähle eine Region mit bereits eingebundenen amtlichen Daten. Eine vollständige DACH-Abdeckung ist noch nicht verfügbar.</p>}
      {catalogue.error && <p role="alert" className={styles.error}>{catalogue.error}</p>}
      {catalogue.phase === 'loading' && <p role="status">Verfügbare Reviere werden geladen …</p>}
      {source && catalogue.phase === 'error' && <button type="button" disabled={locked} onClick={() => { if (active() && !operation.current) void catalogue.reload(); }}>Erneut laden</button>}
      {dataset && !entries.length && <p role="status">Kein Revier mit diesem Namen gefunden.</p>}
      {dataset && <ul className={styles.list} aria-label="Verfügbare Reviere">{entries.map(entry => {
        const copies = findCopies(territories, dataset.source, entry), unavailable = entry.status !== 'ready' || copies.length > 1 || !copies.length && territories.length >= 10;
        return <li key={entry.id}><button type="button" disabled={locked || unavailable} aria-label={`Revier ${entry.name} öffnen`} onClick={() => choose(dataset, entry)}><strong>{entry.name}</strong><small>{entry.status !== 'ready' ? 'Geometrie nicht verfügbar' : copies.length > 1 ? 'Mehrere eigene Kopien · bitte oben wählen' : copies.length ? `Bereits eingerichtet: ${copies[0].name}${copies[0].boundarySource.changed ? ' · eigene Grenze' : ''}` : territories.length >= 10 ? 'Zehn Reviere vorhanden' : 'Auf der Karte öffnen'}</small></button></li>;
      })}</ul>}
      <p className={styles.note}>Deine bisherigen Reviere stehen oben in der Auswahl. Neue Reviere werden als eigene Kopie ergänzt und erst mit dem Speichersymbol dauerhaft gesichert. Schutzgebiete werden nicht als Revier angeboten.</p>
      {typeof onCreate === 'function' && <button type="button" className={styles.secondary} disabled={locked} onClick={() => void perform(onCreate)}>Eigenes Revier einrichten</button>}
    </>}
    {source && <details className={styles.sources}><summary>Quellen und Grenzen</summary><p>{source.description}</p><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license}</a><a href={source.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a><p>Datierte Geodaten bestätigen keine heutige Reviergrenze oder Jagdberechtigung. Die Auswahl ändert keine bestehenden Einrichtungen, Sichtungen oder Planungen.</p></details>}
  </section>;
}

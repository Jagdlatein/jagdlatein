'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import AppIcon from './AppIcon';
import { CZECH_VIEWS } from '../lib/revier-czech-map';
import { outlineSources } from '../lib/revier-outlines';
import useRevierOutlines from '../hooks/useRevierOutlines';
import RevierRegionNotice from './RevierRegionNotice';
import RevierMapCanvas from './RevierMapCanvas';
import useRevierMapBoundaries from '../hooks/useRevierMapBoundaries';
import { REVIER_SELECTABLE_BOUNDARY_SOURCES, getRevierBoundarySource } from '../lib/revier-boundary-sources';
import { revierChoiceLabel } from '../lib/revier-choice-label';
import { matchMuensterAreas, muensterMapChoices, muensterRows } from '../lib/revier-muenster';
import { southMaps } from '../lib/revier-south-maps';
import { CHAM, REGIONAL_MAP_SOURCES, HERNE, MUENSTER, MOENCHENGLADBACH_ARCHIVE, BURGENLAND, AARGAU_2027, HOCHSAUERLAND, ESSEN, NIENBURG, ODENWALDKREIS, STEINFURT, WETTERAUKREIS } from '../lib/revier-regional-sources';
import { AARGAU_2019, hasSwissNumber, aargauPeriod } from '../lib/revier-swiss-numbers';
import { kaerntenNumberLabel } from '../lib/revier-kaernten-entry';
import { KAERNTEN_SOURCE } from '../lib/revier-kaernten-catalogue';
import { BERN_BOUNDARY_SOURCE_ID } from '../lib/revier-bern-catalogue';
import { ZURICH, zurichEntry } from '../lib/revier-zurich-catalogue';
import { SG_ARCHIVE } from '../lib/revier-stgallen-municipalities';
import { SOLOTHURN } from '../lib/revier-municipality-register';
import { AMMERLAND_BOUNDARY_SOURCE_ID, AMMERLAND_TOWNS } from '../lib/revier-ammerland';
import { examCountries, getExamProfileDetails } from '../lib/exam-profile';
import { getRevierBoundaryDateLabel, getRevierBoundaryDateNotice } from '../lib/revier-provenance';
import { VORARLBERG } from '../lib/revier-vorarlberg-label';
import { chamMatches, vorarlbergMapChoices, swissEmptySearchMessage, earlierAargauNumber, findTerritoryCopies, territorySearchRows, matchRevierTerritories, municipalityMapChoices, kaerntenMapChoices, zurichMapChoices, essenMapChoices, nienburgMapChoices, burgenlandDistrictChoices, stGallenMapNumber } from '../lib/revier-territory-search';
import RevierDistrictCredit, { hasDistrictCredit } from './RevierDistrictCredit';
import styles from '../styles/RevierTerritoryChoice.module.css';

const alwaysCurrent = () => true;
const useHeaderLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const browserPath = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const validAccount = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const sources = [...REVIER_SELECTABLE_BOUNDARY_SOURCES, ...REGIONAL_MAP_SOURCES];
const mapCountries = [...examCountries, { code: 'CZ', name: 'Tschechien', regions: CZECH_VIEWS }];
const lineChoices = outlineSources.map(outline => ({ value: outline.id, country: outline.country, region: outline.region,
  title: outline.title, label: outline.title, outline })).sort((a, b) => a.label.localeCompare(b.label, 'de-CH'));
const regions = mapCountries.flatMap(country => country.regions.flatMap(region => {
  const existing = getRevierBoundarySource(country.code, region.code);
  const choices = REGIONAL_MAP_SOURCES.filter(source => source.country === country.code && source.region === region.code);
  if (existing) choices.unshift(existing);
  // Retain the state view alongside the partial Cham catalogue.
  if (country.code === 'DE' && region.code === 'BY') choices.unshift(null);
  return (choices.length ? choices : [null]).map(source => {
    // On narrow screens the native selector often shows only the first words.
    const district = country.code === 'DE' && choices.length > 1 && source?.area;
    const hasLines = !source && lineChoices.some(item => item.country === country.code && item.region === region.code);
    const suffix = country.code === 'CZ' ? '' : !source && country.code === 'DE' && southMaps[region.code]
      ? ' · Kreiskarten' : hasLines ? ' · Themenkarten unten' : !source ? ' · noch keine Grenzdaten' : source.id === BERN_BOUNDARY_SOURCE_ID ? ' · Wildräume'
      : source.id === AARGAU_2027 ? ' · 2027–2034' : source.id === 'ch-ag-jagdreviere-20190101' ? ' · 2019–2026'
      : source.id === BURGENLAND ? ' · 2021' : source.referenceOnly ? ' · ' + source.areaType : '';
    return { country: country.code, region: region.code, label: country.name + ' · ' + region.name,
      title: district ? district + ' · ' + region.name : region.name + suffix,
      value: source?.id || 'region:' + country.code + ':' + region.code };
  });
})).concat(lineChoices);

function OutlineControl({ source, lines, locked }) {
  const link = (url, label) => <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
  const cham = source.id === 'lines-de-by-cham';
  const kagis = source.id === 'lines-at-k';
  const ooe = source.id === 'lines-at-ooe';
  const [typing, setTyping] = useState(null);
  const filter = typing?.view === lines.view && typing ? typing.text : '';
  const labelFor = i => lines.labels[i] + (!cham && source.secondary < source.count && i >= source.count - source.secondary ? ' · Referenz' : '');
  const candidates = lines.near?.indices || [];
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const options = useMemo(() => {
    if (cham && lines.labels && filter.trim()) {
      const matched = chamMatches(lines.labels.map((_, i) => i), filter, i => lines.labels[i]);
      if (matched) return matched;
    }
    const terms = normalize(filter).split(/\s+/);
    return lines.labels?.flatMap((label, index) => {
      const text = normalize(label);
      return terms.every(term => text.includes(term)) ? [index] : [];
    });
  }, [cham, lines.labels, filter]);
  function focusLine(index) {
    lines.select(index);
    setTyping(null);
  }
  return <div className={styles.outlines} data-revier-lines="">
    {lines.labels && <div className={styles.tapHint} role="status">
      {lines.index >= 0 ? labelFor(lines.index)
        : lines.near?.crowded ? 'Viele Linien am Tipp. Bitte näher zoomen.'
        : candidates.length ? 'Mehrere Linien am Tipp · bitte wählen'
        : lines.near ? 'Keine Linie am Tipp. Tippe direkt auf den Rand.'
        : 'Auf eine Grenzlinie tippen oder unten wählen.'}
    </div>}
    {candidates.length > 0 ? <div className={styles.tapChoices}>
      <button type="button" aria-label="Zur ganzen Liste" disabled={locked} onClick={() => { setTyping(old => old?.view === lines.view ? null : old); lines.dismiss(); }}>Alle</button>
      <div>{candidates.map(i => <button key={i} type="button" disabled={locked} onClick={() => focusLine(i)}>{labelFor(i)}</button>)}</div>
    </div> : lines.labels ? <div className={styles.linePicker}>
      {source.count > 20 && <input type="search" aria-label="Grenzlinien filtern" placeholder="Nr. / Name" value={filter}
        disabled={locked} maxLength={90} autoComplete="off" enterKeyHint="search"
        onChange={event => { setTyping({ view: lines.view, text: event.currentTarget.value }); if (lines.near) lines.dismiss(); }} onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent?.isComposing) {
            event.preventDefault();
            if (options.length === 1) focusLine(options[0]);
            event.currentTarget.blur();
          }
        }} />}
      <select aria-label="Grenzlinie anzeigen" disabled={locked} value={filter ? '' : lines.index} onChange={event => {
      const value = event.currentTarget.value;
      if (value === '-1' || options.includes(Number(value)) && /^(0|[1-9]\d*)$/.test(value)) focusLine(Number(value));
    }}>
      {filter && <option disabled value="">{options.length ? options.length + ' Treffer' : 'Kein Treffer'}</option>}
      <option value="-1">Alle anzeigen · {source.count}</option>
      {options.map(i => <option key={i} value={i}>{labelFor(i)}</option>)}
    </select></div> : lines.error ? <p role="alert">Linien nicht vollständig geladen. <button type="button" disabled={locked} onClick={lines.retry}>Erneut laden</button></p>
      : <p role="status">{lines.progress || 'Linienansicht öffnen …'}</p>}
    <div className={styles.lineNotice}>
      {link(kagis ? source.service : source.url, source.credit)} · {link(source.licenseUrl, source.license)}<br />
      <strong>{source.date}</strong> · {source.notice} Keine Rechtswirkung oder Übernahme.{' '}
      {source.secondary > 0 && source.secondary < source.count && <>Orange · {source.secondary} {cham ? 'Reviere nur als Linie' : 'Sonderobjekte'}. </>}
      Daten geändert · Linienansicht Jagdlatein
      {source.service && <> · {link(kagis ? source.url : source.service, kagis ? 'Datensatz' : ooe ? 'Nutzungsbedingungen' : 'Kartendienst')}</>}
      {source.id === 'lines-ch-ju' && <> · LV95 in WGS84 umgerechnet · {link('/geodaten/ju-terms.pdf', 'Bedingungen 2021 (PDF)')} · {link('/geodaten/ju-terms-pack.pdf', 'Datenbeilage 2019 (PDF)')}</>}
      {ooe && <> · Auf acht Nachkommastellen gerundet</>}
      {(kagis || ooe) && <> · WGS84 mit {link('https://github.com/OSGeo/PROJ-data/tree/master/at_bev', 'BEV GIS-Grid2021 / OSGeo PROJ-data · CC BY 4.0')}</>}
    </div>
  </div>;
}

export default function RevierTerritoryChoice({ territory, territories = [], accountKey, scopeKey, routePath, disabled = false, isCurrent = alwaysCurrent, onChoose, onSelectOwn, onCancel, onCreate, onSessionInvalid }) {
  const [sourceId, setSourceId] = useState(() => {
    const matching = regions.filter(item => item.country === territory?.country && item.region === territory?.region);
    return matching.find(item => item.value === territory?.boundarySource?.sourceId)?.value || matching[0]?.value || '';
  });
  const [armedScope, setArmedScope] = useState(null);
  const [ui, setUi] = useState(null), [longForm, setLongForm] = useState(null);
  const [measuredHeader, setMeasuredHeader] = useState(null);
  const initialPath = useRef(browserPath()), expectedPath = routePath === undefined ? initialPath.current : routePath;
  const revision = useRef({}), currentRevision = revision.current;
  const identity = useRef(null), signature = [scopeKey, accountKey, sourceId, expectedPath, currentRevision];
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature };
  const scope = identity.current, mounted = useRef(null), parent = useRef(isCurrent), blocked = useRef(disabled), signedOut = useRef(false), lastAccount = useRef(accountKey), operation = useRef(null);
  const visibleUI = ui?.owner === scope ? ui : { query: '', pending: false, error: '', searchOpen: false };
  const { query, pending, error, searchOpen } = visibleUI;
  const queryValue = useRef(query), queryOwner = useRef({}); queryValue.current = query;
  const currentQueryOwner = queryOwner.current;
  // Allow a burst of keystrokes from the same input before React renders.
  // Clearing, filtering or closing the panel ends that input session at once.
  const typingOwner = useRef(currentQueryOwner);
  typingOwner.current = currentQueryOwner;
  function retireSearchActions() {
    queryOwner.current = {};
    typingOwner.current = queryOwner.current;
  }
  function updateUI(transform) { setUi(previous => ({ ...transform(previous?.owner === scope ? previous : { query: '', pending: false, error: '', searchOpen: false }), owner: scope })); }
  function setQuery(value) { updateUI(previous => ({ ...previous, query: value, mapRequest: null })); }
  function setPending(value) { updateUI(previous => ({ ...previous, pending: value })); }
  function setError(value) { updateUI(previous => ({ ...previous, error: value })); }
  if (lastAccount.current !== accountKey) { lastAccount.current = accountKey; signedOut.current = false; }
  parent.current = isCurrent; blocked.current = disabled;
  const heading = useRef(null), root = useRef(null), choiceHeader = useRef(null), nameInput = useRef(null), errorNode = useRef(null), searchPanel = useRef(null), searchInput = useRef(null), longRef = useRef(longForm); longRef.current = longForm;
  function parentActive() { try { return isCurrent() === true && parent.current() === true; } catch { return false; } }
  function alive() {
    try { return validAccount(accountKey) && mounted.current === scope && identity.current === scope && revision.current === currentRevision && !signedOut.current && browserPath() === expectedPath && parentActive(); }
    catch { return false; }
  }
  const active = () => alive() && !blocked.current;
  useLayoutEffect(() => {
    mounted.current = scope;
    setArmedScope(scope);
    const resume = currentRevision.earlier;
    if (resume) {
      delete currentRevision.earlier;
      if (sourceId === AARGAU_2019 && active() && resume.accountKey === accountKey &&
          resume.scopeKey === scopeKey && resume.expectedPath === expectedPath) {
        setUi({ owner: scope, searchOpen: true, query: resume.number, pending: false, error: '' });
      }
    }
    const logout = () => { if (mounted.current === scope && identity.current === scope) { signedOut.current = true; operation.current = null; longRef.current = null; setLongForm(null); setError('Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.'); } };
    window.addEventListener('jagdlatein-logout', logout); window.addEventListener('jagdlatein-account-deleted', logout);
    return () => { if (mounted.current === scope) mounted.current = null; if (operation.current?.scope === scope) operation.current = null; window.removeEventListener('jagdlatein-logout', logout); window.removeEventListener('jagdlatein-account-deleted', logout); };
  }, [scope]);
  const source = sources.find(item => item.id === sourceId) || null;
  const wildraumSource = source?.id === BERN_BOUNDARY_SOURCE_ID;
  const referenceOnly = wildraumSource || source?.referenceOnly === true;
  const kaerntenSource = source?.id === KAERNTEN_SOURCE.id;
  const chosenRegion = regions.find(item => item.value === sourceId) || null;
  const outline = chosenRegion?.outline;
  const czech = !outline && chosenRegion?.country === 'CZ';
  const nearby = !outline && lineChoices.filter(item => item.country === chosenRegion?.country && item.region === chosenRegion?.region);
  const profile = useMemo(() => ({ country: chosenRegion?.country, region: chosenRegion?.region }), [chosenRegion?.country, chosenRegion?.region]);
  const readyToLoad = armedScope === scope && parentActive();
  const lines = useRevierOutlines({ source: outline, scope, enabled: readyToLoad && !disabled, active, accountKey, onSessionInvalid });
  const catalogue = useRevierMapBoundaries({ territory: profile, selectedSourceId: sourceId, accountKey, origin: scope, routePath: expectedPath, enabled: !!source && !disabled && readyToLoad, isCurrent: active, onSessionInvalid });
  const dataset = catalogue.data?.source?.id === source?.id ? catalogue.data : null;
  const muenster = source?.id === MUENSTER;
  const rows = useMemo(() => muenster ? muensterRows(dataset) : territorySearchRows(dataset, territories), [muenster, dataset, territories]);
  const matches = useMemo(() => muenster ? matchMuensterAreas(rows, query) : matchRevierTerritories(rows, query), [muenster, rows, query]);
  const numbered = hasSwissNumber(sourceId);
  const vorarlberg = sourceId === VORARLBERG;
  const period = aargauPeriod(sourceId);
  const earlierNumber = dataset && searchOpen && !matches.length && earlierAargauNumber(sourceId, query);
  const sgArchive = source?.id === SG_ARCHIVE;
  const solothurn = source?.id === SOLOTHURN;
  const burgenland = source?.id === BURGENLAND;
  const ammerland = source?.id === AMMERLAND_BOUNDARY_SOURCE_ID;
  const nienburg = source?.id === NIENBURG;
  const essen = source?.id === ESSEN;
  const zurich = source?.id === ZURICH;
  const townStrip = vorarlberg || kaerntenSource || sgArchive || solothurn || burgenland || source?.id === STEINFURT || nienburg || zurich || essen || muenster;
  const districts = burgenland && (!query.trim() || /^bezirk\b/i.test(query.trim()));
  const groupLabel = vorarlberg ? 'Umrisse auf Karte zeigen' : kaerntenSource ? 'Jagdgebiete nach Art' : muenster ? 'Umrisse nach Art' : essen ? 'Nach Kennung auf die Karte' : zurich ? 'Jagdbezirk auf Karte zeigen' : nienburg ? 'Nach Bezirksart auf der Karte' : districts ? 'Reviere des Bezirks auf Karte zeigen' : 'Reviere der Gemeinde auf Karte zeigen';
  const townChoices = useMemo(() => {
    if (!searchOpen) return [];
    if (vorarlberg) return vorarlbergMapChoices(rows, query);
    if (kaerntenSource) return kaerntenMapChoices(rows, query);
    if (muenster) return muensterMapChoices(rows, query);
    if (essen) return essenMapChoices(rows, query);
    if (zurich) return zurichMapChoices(rows, query);
    if (nienburg) return nienburgMapChoices(rows, query);
    if (districts) return burgenlandDistrictChoices(rows, query);
    if (townStrip) return municipalityMapChoices(rows, query);
    if (!ammerland || query.trim()) return [];
    return AMMERLAND_TOWNS.map(town => ({
      town, entries: rows.filter(row => row.town === town && row.entry.status === 'ready').map(row => row.entry),
    })).filter(option => option.entries.length);
  }, [townStrip, vorarlberg, kaerntenSource, ammerland, districts, nienburg, zurich, essen, muenster, searchOpen, query, rows]);
  const hasGaps = useMemo(() => rows.some(row => row.entry.status !== 'ready') && rows.some(row => row.entry.status === 'ready'), [rows]);
  const mappedOnly = hasGaps && visibleUI.mappedOnly === true;
  const entries = useMemo(() => mappedOnly ? matches.filter(row => row.entry.status === 'ready') : matches, [matches, mappedOnly]);
  const mapEntries = useMemo(() => {
    if (!searchOpen || !query.trim() || matches.length === rows.length) return [];
    // Keep partial matches and personal copies in the list. An exact SG number
    // still points to only the corresponding original district on the map.
    const requested = sgArchive && stGallenMapNumber(query, matches);
    return matches.filter(row => row.entry.status === 'ready' && (!requested || row.entry.id === requested)).map(row => row.entry);
  }, [searchOpen, query, matches, rows, sgArchive]);
  const previewTerritory = useMemo(() => chosenRegion ? ({ id: `:region:${chosenRegion.value}`, name: getExamProfileDetails(profile)?.region.name || chosenRegion.label,
    country: profile.country, region: profile.region, boundary: null, facilities: [], observations: [] }) : null, [chosenRegion, profile]);
  const previewCatalogue = source ? catalogue : { ...catalogue, phase: 'unavailable', data: null, datasets: [], error: '' };
  const hasOwn = typeof onSelectOwn === 'function' && territories.length > 0;
  const latest = useRef(null); latest.current = { scope, dataset, territories, onSelectOwn };
  const currentDataset = value => active() && latest.current.scope === scope && !!value && latest.current.dataset === value;
  const currentEntry = (value, entry) => currentDataset(value) && queryOwner.current === currentQueryOwner && value.entries.some(item => item === entry && item.kind === 'territory' && item.status === 'ready');
  const visibleLongForm = longForm?.owner === scope && longForm.dataset === dataset && dataset?.entries.some(item => item === longForm.entry) ? longForm : null;
  const locked = disabled || pending;
  function toTop(target = heading.current) {
    const container = root.current?.closest('[data-revier-choice-page]') || root.current;
    if (container) container.scrollTop = 0;
    target?.focus({ preventScroll: true });
  }
  const headerVisible = parentActive() && validAccount(accountKey) && !signedOut.current;
  useHeaderLayoutEffect(() => {
    const element = choiceHeader.current;
    if (!headerVisible || !active() || !element) return;
    let live = true;
    const current = () => live && active() && choiceHeader.current === element;
    const measure = () => {
      if (!current()) return;
      const height = element.getBoundingClientRect().height;
      if (!Number.isFinite(height) || height <= 0 || height > 4096) return;
      const reserve = Math.ceil(height);
      setMeasuredHeader(previous => !current() || previous?.owner === scope && previous.height === reserve ? previous : { owner: scope, height: reserve });
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(element); window.addEventListener('resize', measure);
    return () => { live = false; observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [scope, disabled, headerVisible]);
  useLayoutEffect(() => {
    if (searchOpen && !visibleLongForm && active() && searchPanel.current?.open) searchInput.current?.focus({ preventScroll: true });
  }, [scope, searchOpen, visibleLongForm?.session]);
  useEffect(() => { if (active() && (visibleLongForm || !searchOpen)) toTop(visibleLongForm ? nameInput.current : heading.current); }, [scope, visibleLongForm?.session]);
  useEffect(() => { if (error && alive()) toTop(errorNode.current); }, [error]);
  function changeSource(event) {
    if (!active() || operation.current || longRef.current?.owner === scope) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value !== 'string') return;
    if (value.startsWith('own:')) {
      if (!hasOwn || latest.current.territories !== territories || latest.current.onSelectOwn !== onSelectOwn ||
          searchOpen || searchPanel.current?.open || queryOwner.current !== currentQueryOwner) return;
      const own = territories.find(item => item.id === value.slice(4));
      if (own) void perform(() => onSelectOwn(own));
      return;
    }
    if (!regions.some(item => item.value === value)) return;
    if (searchPanel.current) searchPanel.current.open = false;
    revision.current = {}; longRef.current = null; setLongForm(null); setQuery(''); setError(''); setPending(false); setSourceId(value);
  }
  function searchEarlierEdition() {
    if (!earlierNumber || !currentDataset(dataset) || operation.current || longRef.current?.owner === scope ||
        queryOwner.current !== currentQueryOwner || queryValue.current !== query || !searchPanel.current?.open) return;
    retireSearchActions();
    searchPanel.current.scrollTop = 0;
    // Carry the number only through this explicit action, never a search
    // result, private alias or shape from the other lease period.
    revision.current = { earlier: { number: earlierNumber, accountKey, scopeKey, expectedPath } };
    setSourceId(AARGAU_2019);
  }
  function changeQuery(event) {
    if (!active() || operation.current || longRef.current?.owner === scope || typingOwner.current !== currentQueryOwner) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value === 'string' && value.length <= 120 && value !== queryValue.current) { queryOwner.current = {}; queryValue.current = value; setQuery(value); }
  }
  function clearSearch() {
    if (!active() || operation.current || longRef.current?.owner === scope || queryOwner.current !== currentQueryOwner || !searchPanel.current?.open) return;
    retireSearchActions(); queryValue.current = ''; setQuery('');
    searchPanel.current.scrollTop = 0;
    searchInput.current?.focus({ preventScroll: true });
  }
  function filterMapped(event) {
    if (!hasGaps || !currentDataset(dataset) || operation.current || longRef.current?.owner === scope ||
        !searchPanel.current?.open || queryOwner.current !== currentQueryOwner) return;
    const checked = event.currentTarget.checked;
    if (checked === mappedOnly) return;
    retireSearchActions();
    updateUI(previous => ({ ...previous, mappedOnly: checked }));
    searchPanel.current.scrollTop = 0;
  }
  function toggleSearch(event) {
    if (!active() || event.currentTarget !== searchPanel.current || event.target !== event.currentTarget) return;
    const open = event.currentTarget.open === true;
    if (open !== searchOpen) {
      retireSearchActions();
      updateUI(previous => ({ ...previous, searchOpen: open }));
    }
  }
  function pressSearch(event) {
    // Native details can coalesce a fast close/reopen into one toggle.
    // Retire the previous interaction on the actual press, including Enter.
    event.preventDefault();
    if (!active() || operation.current || longRef.current?.owner === scope ||
        queryOwner.current !== currentQueryOwner || event.currentTarget.parentElement !== searchPanel.current) return;
    retireSearchActions();
    updateUI(previous => ({ ...previous, searchOpen: !searchOpen }));
  }
  function searchKey(event) {
    if (event.key !== 'Enter' || event.repeat || event.isComposing || event.nativeEvent?.isComposing ||
        event.keyCode === 229 || event.currentTarget !== searchInput.current || !mapEntries.length) return;
    event.preventDefault();
    showMatches();
  }
  function showMatches(townChoice = null, single = null) {
    if (!currentDataset(dataset) || operation.current || longRef.current?.owner === scope ||
        !searchOpen || !searchPanel.current?.open || queryOwner.current !== currentQueryOwner ||
        latest.current.territories !== territories || queryValue.current !== query) return;
    if (townChoice && !townChoices.includes(townChoice)) return;
    if (single && (single.status !== 'ready' || !entries.some(row => row.entry === single))) return;
    const targets = single ? [single] : townChoice ? townChoice.entries : mapEntries;
    if (!targets.length) return;
    // This is a camera request only. Neither private aliases nor the typed
    // query belong in a URL, a Google geocoding request or a saved copy.
    const mapRequest = { dataset, ids: targets.map(entry => entry.id) };
    retireSearchActions();
    searchInput.current?.blur();
    updateUI(previous => ({ ...previous, searchOpen: false, mapRequest, query: townChoice?.town ?? previous.query }));
    toTop();
  }
  async function perform(callback, selection = null) {
    if (!active() || operation.current || typeof callback !== 'function' || selection && !currentEntry(selection.dataset, selection.entry)) return;
    const job = { scope }; operation.current = job; setPending(true); setError('');
    const currentJob = () => alive() && operation.current === job && (!selection || latest.current.dataset === selection.dataset && selection.dataset.entries.includes(selection.entry));
    try {
      const accepted = await callback();
      if (currentJob() && accepted !== true) setError('Das Revier konnte nicht geöffnet werden. Bitte erneut wählen.');
      return accepted === true;
    } catch (problem) {
      if (currentJob()) setError(problem instanceof Error && problem.message ? problem.message : 'Das Revier konnte nicht geöffnet werden. Bitte erneut wählen.');
      return false;
    } finally { if (operation.current === job) { operation.current = null; if (alive()) setPending(false); } }
  }
  function choose(value, entry) {
    if (!currentEntry(value, entry) || operation.current) return;
    const copies = findTerritoryCopies(latest.current.territories, value.source, entry);
    if (copies.length > 1 || !copies.length && latest.current.territories.length >= 10) return;
    if (!copies.length && entry.name.length > 80) {
      const form = { owner: scope, session: {}, dataset: value, entry, name: '' }; longRef.current = form; setLongForm(form); setError(''); return;
    }
    return perform(() => onChoose?.({ dataset: value, entry, country: value.source.country, region: value.source.region }), { dataset: value, entry });
  }
  function chooseOnMap(selection) {
    if (referenceOnly || !currentDataset(dataset) || operation.current || !selection || selection.country !== dataset.source.country || selection.region !== dataset.source.region ||
        selection.dataset?.source?.id !== dataset.source.id || selection.dataset.accountKey !== accountKey || selection.dataset.fetchedAt !== dataset.fetchedAt) return false;
    const entry = dataset.entries.find(item => item.id === selection.entry?.id);
    if (!entry || (kaerntenSource ? selection.dataset !== dataset || selection.entry !== entry : JSON.stringify(entry) !== JSON.stringify(selection.entry))) return false;
    if (selection.name !== undefined) {
      if (entry.name.length <= 80 || typeof selection.name !== 'string' || !selection.name.trim() || selection.name.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(selection.name)) return false;
      return perform(() => onChoose?.({ dataset, entry, country: dataset.source.country, region: dataset.source.region, name: selection.name.trim() }), { dataset, entry });
    }
    return choose(dataset, entry);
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
  if (!headerVisible) return null;
  const createButton = !outline && !czech && typeof onCreate === 'function' && <button type="button"
    className={source && !referenceOnly ? styles.secondary : chosenRegion ? styles.createFromRegion : styles.createFirst}
    disabled={locked || territories.length >= 10}
    onClick={() => { if (latest.current.territories.length < 10) void perform(() => chosenRegion ? onCreate(profile) : onCreate()); }}>
    {territories.length >= 10 ? 'Zehn Reviere vorhanden' : 'Eigenes Revier einrichten'}
  </button>;
  return <section ref={root} style={measuredHeader?.owner === scope ? { '--revier-preview-header-height': `${measuredHeader.height}px` } : undefined} className={`${styles.choice}${visibleLongForm ? ` ${styles.longForm}` : searchOpen ? ` ${styles.searchOpen}` : ''}`} aria-label="Direkte Revierauswahl" data-revier-region-choice-map="" data-revier-editor={visibleLongForm ? "" : undefined} data-revier-search-open={searchOpen && !visibleLongForm ? 'true' : 'false'}>
    <header ref={choiceHeader} data-revier-editor-title=""><h2 ref={heading} tabIndex={-1} className={styles.screenReader}>{wildraumSource ? 'Wildräume Bern' : referenceOnly ? source.area : 'Revier wählen'}</h2>
      {!visibleLongForm && <label data-own-choices={hasOwn ? '' : undefined}>
        <span id="revier-region-label">{hasOwn ? 'Revier oder Region' : 'Region'}</span>
        <select aria-label="Region wählen" aria-labelledby={hasOwn ? 'revier-region-label' : undefined} value={sourceId} disabled={locked} onChange={changeSource}>
          <option value="" disabled>Region wählen</option>
          {hasOwn && <optgroup label="Meine Reviere">{territories.map(item =>
            <option key={item.id} value={'own:' + item.id}>{revierChoiceLabel(item, territories)}</option>
          )}</optgroup>}
          {mapCountries.map(country => <optgroup key={country.code} label={country.name}>{regions.filter(item => !item.outline && item.country === country.code).map(item => <option key={item.value} value={item.value}>{item.title}</option>)}</optgroup>)}
          {mapCountries.map(country => <optgroup key={'lines-' + country.code} label={country.name + ' · Grenzlinien'}>
            {lineChoices.filter(item => item.country === country.code).map(item => <option key={item.value} value={item.value}>{item.title}</option>)}
          </optgroup>)}
        </select></label>}
      <button type="button" aria-label="Revierauswahl schliessen" disabled={locked} onClick={() => void perform(onCancel)}>×</button></header>
    {error && <p ref={errorNode} tabIndex={-1} role="alert" className={styles.error}>{error}</p>}
    {catalogue.error && <p role="alert" className={styles.error}>{catalogue.error}{source && catalogue.phase === 'error' && <button type="button" disabled={locked} onClick={() => { if (active() && !operation.current) void catalogue.reload(); }}>Erneut laden</button>}</p>}
    {source && ['idle', 'loading'].includes(catalogue.phase) && <p className={styles.loadStatus} role="status">{catalogue.progress ? `${source.id === KAERNTEN_SOURCE.id ? 'Kärnten' : source.area}: ${catalogue.progress.pagesDone} von ${catalogue.progress.pagesTotal} Kartenteilen …` : referenceOnly ? 'Gebiete werden geladen …' : 'Verfügbare Reviere werden geladen …'}</p>}
    {visibleLongForm ? <form onSubmit={submitName}>
      <h3>{visibleLongForm.entry.name}</h3><p>Der Originalname ist länger als 80 Zeichen. Wähle einen kurzen Namen für deine eigene Revierkopie. Die Herkunft bleibt erhalten.</p>
      <label>Name im Revierkonto<input ref={nameInput} required maxLength={80} value={visibleLongForm.name} disabled={locked} onChange={changeName} /></label>
      <div className={styles.actions}><button type="submit" disabled={locked}>Revier öffnen</button><button type="button" disabled={locked} onClick={backToList}>Zur Revierliste</button></div>
    </form> : <>
      <div className={styles.mapArea}>
      {previewTerritory && readyToLoad ? <div className={styles.mapPreview} inert={searchOpen ? true : undefined} aria-hidden={searchOpen ? true : undefined}><RevierMapCanvas territory={previewTerritory} accountKey={accountKey} scopeKey={scope} routePath={expectedPath}
        disabled={locked} externalPanelOpen={searchOpen === true} isCurrent={active} autoOpenConfiguredMap selectionPreview boundaryCatalogue={previewCatalogue} boundaryCatalogueOrigin={scope}
        outlineView={lines.view} onInspectOutline={lines.inspect} onResetOutline={lines.index >= 0 || lines.near ? () => lines.select(-1) : undefined}
        previewSearch={lines.view || (dataset && visibleUI.mapRequest?.dataset === dataset ? visibleUI.mapRequest : null)}
        onChooseTerritory={outline || czech ? undefined : chooseOnMap} onSessionInvalid={message => { if (active()) onSessionInvalid?.(message); }} /></div> : <p className={styles.empty}>Wähle deinen Kanton, dein Bundesland oder eine Region in Tschechien. Die verfügbaren amtlichen Reviergrenzen erscheinen direkt auf der Karte.</p>}
      {source && (!referenceOnly || muenster) && <details ref={searchPanel} data-revier-editor="" className={styles.searchPanel} open={searchOpen === true} onToggle={toggleSearch}>
      <summary data-revier-editor-title="" onClick={pressSearch}><AppIcon name="search" size={22} /><span>{muenster ? 'Umriss suchen' : 'Revier suchen'}</span></summary>
      <div className={styles.searchLine} data-revier-territory-search="">
        <label><span className={styles.screenReader}>{muenster ? 'Umriss suchen' : 'Revier suchen'}</span><input ref={searchInput} type="search" aria-label={muenster ? 'Umriss suchen' : 'Revier suchen'} value={query} onChange={changeQuery} onKeyDown={searchKey} maxLength={120} disabled={locked} placeholder={vorarlberg ? 'Name, EJ, GJ oder Objekt' : numbered ? 'Name oder genaue Reviernummer' : kaerntenSource ? 'Name, Reviernummer oder Art' : muenster ? 'Kürzel, z. B. W_2' : essen ? 'Kennung, z. B. I/1 oder 44 II' : zurich ? 'Jagdbezirk oder Revier' : nienburg ? 'Laufende Nummer oder Art' : burgenland ? 'Gemeinde, Bezirk oder ID' : ammerland || sgArchive || solothurn ? 'Gemeinde, Name oder Nr.' : source.id === WETTERAUKREIS || source.id === STEINFURT ? 'Gemeinde oder Nummer' : source.id === HOCHSAUERLAND || source.districtNumberAsName ? 'Reviernummer' : 'Name oder Nummer'} autoComplete="off" enterKeyHint="search" /></label>
        {query && <button type="button" aria-label="Suche leeren" disabled={locked} onClick={clearSearch}>×</button>}
      </div>
      <p className={styles.searchLimit}>{period ? 'Aargau · ' + period : source.area || getExamProfileDetails(profile)?.region.name} · {getRevierBoundaryDateLabel(source.id, 'Quellstand')}: {source.datasetDate} · {source.partial ? 'Teilabdeckung · ' : ''}Heutige Grenzen nicht bestätigt.{vorarlberg && ' Objekt ist die Kennung der Kartenfläche. Suche z. B. nach «Objekt 311».'}{kaerntenSource && ' Nummern können mehrere Flächen haben. Suche einzeln mit «Objekt 344».'}{muenster && ' Jagd-Bogen = Teilgebiet. O_7, O_30 und W_25 sind ausgeblendet. Nur zur Orientierung.'}{essen && ' I/3, I/23 und 35 + 36 ohne Umriss.'}{zurich && ' Nr. 181 ohne Umriss. Elf Flächen ohne Jagdbezirk dienen nur zur Orientierung.'}{nienburg && ' Die laufende Nummer gilt für diesen Abruf.'}{source.id === WETTERAUKREIS && ' ' + source.notice}{source.id === STEINFURT && ' Grenzstand unbekannt. Suche z. B. nach 01-001 oder Altenberge.'}{sgArchive && ' Ohne Rechtswirkung und Gewähr. Gemeinde laut Archiv · © Kanton St.Gallen · ANJF / AREG'}{burgenland && ' Jagdgebiete 2021 · Land Burgenland · bearbeitet, CC BY 4.0. Ort eingeben oder «Bezirk Oberwart» suchen.'}{solothurn && ' Gemeinden laut kantonaler Revierliste.'}{ammerland && ' Objekt = technische Kennung. „Nr.“ steht im Reviernamen.'}</p>
      {dataset && <div className={styles.resultTools}>
        <p className={styles.matches} role="status">{muenster ? entries.length ? entries.length + ' von ' + rows.length + ' Umrissen' : 'Kein passender Umriss.' : !entries.length ? matches.length ? 'Treffer ohne Grenze. Filter ausschalten, um sie zu sehen.' : vorarlberg ? 'Kein Treffer. Name oder genaue Objektkennung eingeben.' : numbered ? swissEmptySearchMessage(sourceId, query) : kaerntenSource ? 'Kein Treffer. Name oder sechsstellige Nummer eingeben.' : essen ? 'Keine passende Kennung gefunden.' : zurich ? 'Kein passender Jagdbezirk oder Reviereintrag.' : nienburg ? 'Keine passende Nummer oder Bezirksart gefunden.' : 'Kein Revier mit diesem Namen gefunden.' :
          vorarlberg ? (entries.length === rows.length ? (rows.length === 1 ? '1 Objekt' : rows.length + ' Objekte') : entries.length + ' von ' + rows.length + ' Objekten') :
          entries.length === rows.length ? (rows.length === 1 ? '1 Revier' : rows.length + ' Reviere') : entries.length + ' von ' + rows.length + ' Revieren'}</p>
        {hasGaps && <label><input type="checkbox" checked={mappedOnly} disabled={locked} onChange={filterMapped} />Nur mit Grenze</label>}
        {earlierNumber && <button type="button" className={styles.showMatches} disabled={locked}
          data-revier-earlier-edition="" onClick={searchEarlierEdition}>
          <AppIcon name="search" size={19} />Nr. {earlierNumber} in 2019–2026 suchen
        </button>}
        {mapEntries.length > 0 && <button type="button" className={styles.showMatches} disabled={locked} data-revier-search-map="" onClick={() => showMatches()}>
          <AppIcon name="foldedMap" size={19} />{mapEntries.length} Treffer auf Karte zeigen
        </button>}
      </div>}
      {townChoices.length > 0 && <div className={townStrip ? styles.townStrip : styles.towns} role="group" aria-label={groupLabel} data-revier-muenster-types={muenster ? '' : undefined} data-revier-kaernten-types={kaerntenSource ? '' : undefined} data-revier-vorarlberg-types={vorarlberg ? '' : undefined} data-revier-municipalities={vorarlberg || kaerntenSource || nienburg || zurich || essen || muenster ? undefined : ''} data-revier-essen-numbers={essen ? '' : undefined} data-revier-zh-districts={zurich ? '' : undefined} data-revier-district-types={nienburg ? '' : undefined}>
        <strong><AppIcon name="foldedMap" size={18} />{groupLabel}</strong>
        <div className={townStrip ? styles.townScroll : styles.townGrid} data-revier-town-strip={townStrip ? '' : undefined} key={townStrip ? query : ''}>
        {townChoices.map(option => <button type="button" key={option.town} disabled={locked} onClick={() => showMatches(option)}
          aria-label={`${option.town} · ${option.entries.length} ${option.entries.length === 1 ? 'Umriss' : 'Umrisse'} auf Karte zeigen`}>
          <span>{option.title || option.town}</span><small>{option.entries.length}</small>
        </button>)}
        </div>
      </div>}
      {muenster && dataset && <ul className={styles.list} aria-label="Umrisse in Münster">{entries.map(({ entry, type }) =>
        <li key={entry.id}><button type="button" disabled={locked} data-revier-preview-one="" onClick={() => showMatches(null, entry)}>
          <strong>{entry.name}</strong>
          <small>{type === 'Jagd-Bogen' ? 'Teilgebiet auf Karte zeigen' : 'Umriss auf Karte zeigen'}</small>
        </button></li>
      )}</ul>}
      {!referenceOnly && createButton}
      {!referenceOnly && dataset && <ul className={styles.list} aria-label="Verfügbare Reviere">{entries.map(({ entry, copies, duplicate, town, municipalities, county, countyCode }) => {
        const unavailable = entry.status !== 'ready' || copies.length > 1 || !copies.length && territories.length >= 10;
        // Original numbers may contain a space. Keep one ARIA idref per row.
        const descriptionId = 'revier-result-' + encodeURIComponent(entry.id);
        const numberLabel = kaerntenSource ? kaerntenNumberLabel({ sourceId, featureId: entry.id }) :
          vorarlberg ? 'Objekt ' + entry.id : numbered ? 'Nr. ' + entry.id : '';
        const canPreview = searchOpen && entry.status === 'ready';
        return <li key={entry.id} className={canPreview ? styles.previewRow : undefined}>
          <button type="button" disabled={locked || unavailable} aria-label={`Revier ${entry.name} öffnen${numberLabel ? ' · ' + numberLabel : ''}`} aria-describedby={descriptionId} onClick={() => choose(dataset, entry)}>
            <strong>{entry.name}</strong>
            <span id={descriptionId}>
              {(sgArchive || solothurn) && municipalities && <span className={styles.identifier}>Nr. {entry.id} · {municipalities.join(', ')}</span>}
              {zurich && <span className={styles.identifier}>Nr. {entry.id} · Jagdbezirk {zurichEntry(entry.id, entry.name)?.district}</span>}
              {burgenland && county && <span className={styles.identifier}>Bezirk {county} · {countyCode}</span>}
              {town && <span className={styles.identifier}>{town} · Objekt {entry.id}</span>}
              {town && entry.id === '105' && <small>NSG im Namen · örtliche Schutzregeln prüfen</small>}
              {source.id === WETTERAUKREIS && entry.id === '10_08' && <small>Flächenangabe widersprüchlich</small>}
              {source.id === WETTERAUKREIS && entry.id === '10_09' && <small>Einzelstand 22.06.2026</small>}
              {source.id === ODENWALDKREIS && entry.id === '140' && <small>Einzelstand 16.02.2014</small>}
              {vorarlberg ? <span className={styles.identifier} data-revier-vorarlberg-object={entry.id}>{numberLabel}</span> :
                numbered ? <span className={styles.identifier} data-revier-swiss-number={entry.id}>{numberLabel}</span> :
                kaerntenSource ? <span className={styles.identifier} data-revier-kaernten-number={entry.districtNumber}>{numberLabel}</span> :
                entry.districtNumber && <span className={styles.identifier}>Bezirk Nr. {entry.districtNumber}</span>}
              {!vorarlberg && !numbered && !kaerntenSource && !essen && !zurich && !nienburg && !town && !municipalities && entry.name !== entry.id && source.id !== WETTERAUKREIS && (duplicate || /\d/.test(query) && (!entry.districtNumber || query.trim() === entry.id)) && <span className={styles.identifier}>Kennung {entry.id}</span>}
              <small>{entry.status !== 'ready' ? (sourceId === CHAM ? 'Nur unter «Cham · Revierlinien» sichtbar' : 'Geometrie nicht verfügbar') : copies.length > 1 ? (hasOwn ? 'Mehrere eigene Kopien · Suche schliessen und oben bei «Meine Reviere» wählen' : 'Mehrere eigene Kopien · Auswahl schliessen und bei «Revier» wählen') : copies.length ? `Bereits eingerichtet: ${copies[0].name}${copies[0].boundarySource.changed ? ' · eigene Grenze' : ''}` : territories.length >= 10 ? 'Zehn Reviere vorhanden' : 'Als Revier öffnen'}</small>
            </span>
          </button>
          {canPreview && <button type="button" disabled={locked} className={styles.previewOne}
            aria-label={`Nur ${entry.name} auf der Karte ansehen${numberLabel ? ' · ' + numberLabel : (sgArchive || solothurn) && municipalities ? ` · Nr. ${entry.id} · ${municipalities.join(', ')}` : duplicate ? ` · Kennung ${entry.id}` : ''}`}
            data-revier-preview-one="" onClick={() => showMatches(null, entry)}>
            <AppIcon name="foldedMap" size={20} />Karte
          </button>}
        </li>;
      })}</ul>}
      {muenster ? <p className={styles.note}>Die Karte hebt die gewählten Umrisse hervor. Mit «Region» siehst du wieder alle. Keine Revierübernahme.</p> : <p className={styles.note}>«Karte» zeigt nur den Umriss. {hasOwn ? 'Schliesse die Suche und wähle oben unter «Meine Reviere».' : 'Für deine bisherigen Reviere schliesse die Auswahl und tippe oben auf «Revier».'} Neue Reviere werden als eigene Kopie ergänzt und erst mit dem Speichersymbol dauerhaft gesichert.{!essen && !zurich && ' Schutzgebiete werden nicht als Revier angeboten.'}</p>}
      <details className={styles.sources}><summary>Quellen und Grenzen</summary><p>{source.description}</p>
        {kaerntenSource && <p>Jagdarten und Reviernummern nach dem Originalexport. «Objekt» bezeichnet die Kennung einer einzelnen Fläche in dieser Fassung. Die Zahl bei der Jagdart zählt nur darstellbare Umrisse. Quelle: Land Kärnten – KAGIS.</p>}
        {sgArchive && <p>Gemeinden aus dem Feld GEMEINDE nach Reviernummer gruppiert. Mehrere Gemeinden bleiben einzeln suchbar. © Kanton St.Gallen · ANJF / AREG</p>}
        {solothurn && <p>Kanton Solothurn, Amt für Wald, Jagd und Fischerei · Jagdreviere und Jagdbanngebiete. Gemeindeangaben am 30.12.2026 abgerufen, nach Reviernummer und Name zugeordnet und für die Suche aufgeteilt. Der Abruf bestätigt keinen aktuellen Grenzstand.</p>}
        {burgenland && <p>Land Burgenland · Jagdgebiete 2021 · BEV GIS-Grid 2021 · CC BY 4.0. Gemeinde- und Bezirksangaben nach Quell-ID für die Suche gruppiert. Die Karte zeigt verfügbare Revierumrisse, keine Verwaltungsgrenzen.</p>}
        {hasDistrictCredit(source.id) && <p><RevierDistrictCredit sourceId={source.id} /></p>}
        {source.portalUrl && <a href={source.portalUrl} target="_blank" rel="noopener noreferrer">{source.title}</a>}
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.portalUrl ? 'Datensatz im Geodatenregister' : source.title}</a>
        <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license}</a>
        {source.termsUrl !== source.licenseUrl && <a href={source.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a>}
        <p>Datierte Geodaten bestätigen keine heutige Reviergrenze oder Jagdberechtigung. Die Auswahl ändert keine bestehenden Einrichtungen, Sichtungen oder Planungen.</p>
      </details>
      </details>}
      {(referenceOnly || !source) && !muenster && source?.id !== HERNE && source?.id !== MOENCHENGLADBACH_ARCHIVE && createButton}
      </div>
      {nearby?.length > 0 && !searchOpen && <div className={styles.lineLinks} aria-label="Weitere Grenzlinien">
        {sourceId === 'region:DE:BY' && <button type="button" value={CHAM} disabled={locked} onClick={changeSource}>Cham · 294 Reviere</button>}
        {profile.country === 'DE' && !source && southMaps[profile.region]?.map(([name, url]) =>
          <a key={name} href={url} rel="noopener noreferrer" target="_blank" aria-label={name + ' · externe Karte'}>{name} ↗</a> )}
        {sourceId === CHAM && <button type="button" value="region:DE:BY" disabled={locked} onClick={changeSource}>Bayern · Kreiskarten</button>}
        {chosenRegion.country === 'DE' && chosenRegion.region === 'NW' && <>
          <a href="https://geoportal.kreis-warendorf.de/jagdbezirke" target="_blank" rel="noopener noreferrer" aria-label="Jagdbezirke Warendorf · externe Karte">Warendorf ↗</a>
          <a href="https://www.geoportal.gkd-re.de/kreis-re/geoatlas/?lang=de&basemap=kreisa4c2d&blop=1&x=372800&y=5725500&zl=7&hl=0&layers=kreisgrenze654b88c2bbf8ccfajb%7Cjagdbezirkepublic65438eb00474dcgqx3" target="_blank" rel="noopener noreferrer" aria-label="Jagdbezirke Recklinghausen · externe Karte">Recklinghausen ↗</a>
        </>}
        {nearby.map(item => <button type="button" key={item.value} value={item.value} disabled={locked} onClick={changeSource}>
          {item.title} · {item.outline.count}
        </button>)}
      </div>}
      {outline ? <OutlineControl key={outline.id + ':' + accountKey} source={outline} lines={lines} locked={locked} /> : czech ? <p className={styles.limit}>Nur zur Orientierung · Grenzen können fehlen oder veraltet sein. Keine Übernahme.{' '}
        <a href="https://ga.nli.gov.cz/DsNli/Mysl/" target="_blank" rel="noopener noreferrer">NLI · Honitby ČR</a>{' · '}
        <a href="https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/17" target="_blank" rel="noopener noreferrer">Ausschnitt © ČÚZK · RÚIAN, gerundet</a>{' · '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </p> : source ? <p className={styles.limit}>{source.area && <>{source.area} · </>}{getRevierBoundaryDateLabel(source.id, 'Quellstand')}: {source.datasetDate}{source.partial ? ' · Teilabdeckung' : ''}. {getRevierBoundaryDateNotice(source.id) || 'Heutige Grenzen und Jagdberechtigung sind nicht bestätigt.'}</p>
        : chosenRegion ? <RevierRegionNotice className={styles.limit} country={profile.country} region={profile.region} name={getExamProfileDetails(profile)?.region.name || profile.region} />
        : <p className={styles.limit}>Eine vollständige DACH-Abdeckung ist noch nicht verfügbar. Eigene Reviere sind in der Schweiz, Deutschland und Österreich möglich.</p>}
    </>}
  </section>;
}

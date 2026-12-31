'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import LearningToolLayout from './LearningToolLayout';
import AppIcon from './AppIcon';
import { useRevierJournal } from './RevierJournal';
import { revierChoiceLabel } from '../lib/revier-choice-label';
import { dayLabel } from '../lib/revier-day';
import RevierPlanning from './RevierPlanning';
import RevierWeather from './RevierWeather';
import RevierBoundaryPicker from './RevierBoundaryPicker';
import RevierBoundaryNotice from './RevierBoundaryNotice';
import RevierTeam from './RevierTeam';
import RevierMapCanvas from './RevierMapCanvas';
import RevierCoordinateCopy from './RevierCoordinateCopy';
import RevierTerritoryChoice from './RevierTerritoryChoice';
import RevierObservationSpeciesLabel from './RevierObservationSpeciesLabel';
import PageMenu from './PageMenu';
import useSelectionPageStart from '../hooks/useSelectionPageStart';
import useRevierPanelViewport from '../hooks/useRevierPanelViewport';
import useRevierSelectionHeader from '../hooks/useRevierSelectionHeader';
import { examCountries, getExamProfileDetails, examProfileLawHref } from '../lib/exam-profile';
import { readShapeZip } from '../lib/revier-shape-zip';
import { BW_EXPORT } from '../lib/revier-south-maps';
import { EMPTY_REVIER_SETTINGS, normalizeRevierSettings, importRevierBoundary, importRevierKml, exportRevierKml, boundaryPreview } from '../lib/revier-core';
import { validateRevierGeometry } from '../lib/revier-geometry';
import { REVIER_SKETCH_MAX_POINTS } from '../lib/revier-boundary-sketch';
import { getRevierCoverage, getRevierSources } from '../lib/revier-sources';
import { normalizeRevierMapBoundaries } from '../lib/revier-map-boundaries';
import { facilityLabels, getRevierFacilityIcon, readRevierEntryIntent, revierObservationInputTime } from '../lib/revier-entry-types';
import { requestRevierSettings, requestRevierUpdates, downloadRevierFile } from '../lib/revier-client';
import { vorarlbergObjectLabel } from '../lib/revier-vorarlberg-label';
import { aargauPeriod, swissNumberLabel } from '../lib/revier-swiss-numbers';
import { kaerntenNumberLabel } from '../lib/revier-kaernten-entry';
import { summarizeRevierImport, mergeRevierImport } from '../lib/revier-import';
import { exportRevierObservationsCsv } from '../lib/revier-observation-csv';
import { createRevierObservationSpeciesMatcher } from '../lib/revier-observation-species';
import styles from '../styles/MeinRevier.module.css';

export const REVIER_VIEWS = Object.freeze([
  ['uebersicht', 'Übersicht', 'compass'], ['karte', 'Karte', 'leaf'],
  ['einrichtungen', 'Einträge', 'eye'], ['planung', 'Planung', 'calendar'],
  ['gruppe', 'Gruppe', 'community'], ['wissen', 'Wissen', 'book'], ['einrichten', 'Einstellungen', 'account'],
]);
export function readRevierSelection(router, settings) {
  if (!router?.isReady) return { ready: false, territory: null, view: 'uebersicht' };
  const view = router.query.ansicht === undefined ? 'karte' : router.query.ansicht;
  const id = router.query.revier === undefined ? settings.activeId : router.query.revier;
  if (typeof view !== 'string' || view !== 'auswahl' && !REVIER_VIEWS.some(item => item[0] === view) ||
      (id !== null && (typeof id !== 'string' || !id || !settings.territories.some(item => item.id === id)))) {
    return { ready: true, invalid: true, territory: null, view: 'uebersicht' };
  }
  return { ready: true, territory: settings.territories.find(item => item.id === id) || null, view };
}
const localDate = value => {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Nicht verfügbar';
  return new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich' }).format(new Date(value));
};
const id = () => crypto.randomUUID();
// A colon cannot occur in a persisted territory ID.
const ADD_REVIER_VALUE = ':add';
const CHOOSE_REVIER_VALUE = ':choose';
const NO_OBSERVATION_SPECIES = Object.freeze([]);
const queryIdentity = value => JSON.stringify(Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => [key, value[key]]));
const facilityNames = facilityLabels;
const freshPin = (kind, suggestedType) => ({
  name: suggestedType ? facilityNames[suggestedType] : '', suggestedName: Boolean(suggestedType),
  type: suggestedType || 'hochsitz', species: '', count: '1', date: kind === 'observation' ? revierObservationInputTime() : '',
  lat: '', lon: '', note: '',
});
function mapEntryPosition(point) {
  if (!Array.isArray(point) || point.length !== 2) return null;
  const [lon, lat] = point;
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  return [Number(lon.toFixed(6)), Number(lat.toFixed(6))];
}
const boundaryAddress = () => typeof window === 'undefined' ? null : window.location ? window.location.pathname + window.location.search + window.location.hash : null;
function MapActionIcon({ saved = false, info = false }) {
  return <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{info ? <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></> : saved ? <path d="m5 12 4 4L19 6" /> : <><path d="M4 3h13l4 4v14H3V3Z" /><path d="M7 3v6h10V3M7 21v-8h10v8" /></>}</svg>;
}
function SketchPreview({ boundary }) {
  const preview = boundaryPreview(boundary);
  return <><p>Eigene Gebietsskizze ohne amtliche Grenzbestätigung. Erst «Import übernehmen» ersetzt die Grenze im Entwurf; dauerhaft gespeichert wird erst mit «Im Konto speichern».</p>{preview && <svg width="100%" height="160" viewBox={preview.viewBox} role="img" aria-label="Vorschau der eigenen Grenzskizze"><path d={preview.path} fill="#eaf1df" stroke="#2b6955" strokeWidth="3" fillRule="evenodd" /></svg>}<p>Schematische Vorschau, kein vermessener Plan. Einrichtungen und Sichtungen bleiben erhalten.</p></>;
}

export default function MeinRevier({ observationSpecies = NO_OBSERVATION_SPECIES } = {}) {
  const speciesIndex = useRef(null);
  if (speciesIndex.current?.source !== observationSpecies) speciesIndex.current = { source: observationSpecies, match: createRevierObservationSpeciesMatcher(observationSpecies) };
  const matchObservationSpecies = speciesIndex.current.match;
  const router = useRouter();
  const [account, setAccount] = useState({ phase: 'loading', accountKey: null, revision: 0, delivery: null });
  const [settings, setSettings] = useState(EMPTY_REVIER_SETTINGS);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false); dirtyRef.current = dirty;
  const [noticeState, setNoticeState] = useState(() => ({ message: '' }));
  const noticeRef = useRef(noticeState); noticeRef.current = noticeState;
  const notice = noticeState.message;
  function setNotice(message, undoMove = null) { const next = { message, undoMove }; noticeRef.current = next; setNoticeState(next); }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [feed, setFeed] = useState(null);
  const [checking, setChecking] = useState(false);
  const [newArea, setNewArea] = useState({ name: '', country: '', region: '' });
  const [pin, setPin] = useState(freshPin);
  const [pinKind, setPinKind] = useState('facility');
  const [editingPin, setEditingPin] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [boundaryPanel, setBoundaryPanel] = useState(null);
  const [mapEntryPanel, setMapEntryPanel] = useState(null);
  const [mapEntryIssue, setMapEntryIssue] = useState(null);
  const mapEntryPanelRef = useRef(null), mapEntryHeading = useRef(null);
  const cancelledEntryFocus = useRef(null);
  const boundaryPanelRef = useRef(null), boundaryOwner = useRef(null), boundaryMounted = useRef(null), boundaryHeading = useRef(null);
  const importPreviewHeading = useRef(null);
  const importPreviewRef = useRef(null);
  const pinSession = useRef({});
  const currentPinSession = pinSession.current;
  const navigation = useRef(null);
  const choiceCommit = useRef(null);
  const [navigationPending, setNavigationPending] = useState(false);
  const [switchRequest, setSwitchRequest] = useState(null);
  const switchRef = useRef(null);
  const lifetime = useRef({ mounted: false, generation: 0, controller: null, feedController: null, importTicket: 0, busy: false });
  const renderGeneration = lifetime.current.generation;
  const accountRef = useRef(account); accountRef.current = account;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const mapTerritories = useRef({ source: null, value: [] });
  if (mapTerritories.current.source !== settings.territories) {
    const value = settings.territories.map(({ id, name, country, region, boundary, boundarySource }) => ({ id, name, country, region, boundary, boundarySource }));
    const same = value.length === mapTerritories.current.value.length && value.every((item, index) => {
      const prior = mapTerritories.current.value[index];
      return ['id', 'name', 'country', 'region'].every(key => Object.is(item[key], prior[key])) && JSON.stringify(item.boundary) === JSON.stringify(prior.boundary) && JSON.stringify(item.boundarySource) === JSON.stringify(prior.boundarySource);
    });
    mapTerritories.current = { source: settings.territories, value: same ? mapTerritories.current.value : value };
  }
  const pinRef = useRef(pin); pinRef.current = pin;
  const areaRef = useRef(newArea); areaRef.current = newArea;
  // Input handlers always replace the object, even when users clear a field.
  const untouchedArea = useRef(newArea);
  const origin = JSON.stringify([router.isReady, router.asPath, router.query, account.accountKey]);
  const originRef = useRef(origin); originRef.current = origin;
  const selection = readRevierSelection(router, settings);
  const territory = selection.territory;
  const territoryRef = useRef(territory); territoryRef.current = territory;
  const boundaryPath = boundaryAddress();
  const boundarySignature = [origin, territory?.id, renderGeneration, boundaryPath];
  if (!boundaryOwner.current || boundarySignature.some((value, index) => !Object.is(value, boundaryOwner.current.signature[index]))) boundaryOwner.current = { signature: boundarySignature };
  const boundaryOrigin = boundaryOwner.current;
  const { focusSelection } = useSelectionPageStart(origin, selection.ready);
  const heading = useRef(null), journalEditor = useRef(null);
  const planGuard = useRef(null);
  const boundaryTools = useRef(null);
  const live = () => lifetime.current.mounted && lifetime.current.generation === renderGeneration && originRef.current === origin;
  const navigationOriginCurrent = () => live() && accountRef.current.phase === 'ready' && accountRef.current.accountKey === account.accountKey &&
    boundaryAddress() === boundaryPath && (boundaryPath === null || boundaryPath === router.asPath) &&
    JSON.stringify([router.isReady, router.asPath, router.query, accountRef.current.accountKey]) === origin;
  const canEdit = () => live() && accountRef.current.phase === 'ready' && !lifetime.current.busy;
  // Team owns the full raw address, including its one private invitation-hash
  // cleanup. Main still binds every current mutable router and account value.
  const groupOriginCurrent = () => live() && selection.ready && !selection.invalid && selection.view === 'gruppe' &&
    accountRef.current.phase === 'ready' && accountRef.current.accountKey === account.accountKey &&
    JSON.stringify([router.isReady, router.asPath, router.query, accountRef.current.accountKey]) === origin &&
    !lifetime.current.busy && !navigation.current && !choiceCommit.current;
  const observationSpeciesCurrent = record => navigationOriginCurrent() && canEdit() && !navigation.current && !choiceCommit.current &&
    ['einrichtungen', 'karte'].includes(selection.view) && territory && territoryRef.current === territory &&
    settingsRef.current.territories.find(item => item.id === territory.id) === territory && territory.observations.includes(record);
  const coordinateCopyCurrent = (kind, record) => navigationOriginCurrent() && canEdit() && !navigation.current && !choiceCommit.current &&
    !switchOwnedContext(switchRef.current) && ['einrichtungen', 'karte'].includes(selection.view) && territory && territoryRef.current === territory &&
    settingsRef.current.territories.find(item => item.id === territory.id) === territory &&
    (kind === 'facility' ? territory.facilities : kind === 'observation' ? territory.observations : []).includes(record);
  const canEditPin = () => canEdit() && navigationOriginCurrent() && !navigation.current && !(selection.view === 'einrichtungen' && switchOwnedContext(switchRef.current)) && pinSession.current === currentPinSession && (selection.view !== 'karte' || mapEntryActive(mapEntryPanelRef.current));
  const boundaryActive = () => live() && boundaryOwner.current === boundaryOrigin && boundaryMounted.current === boundaryOrigin && boundaryAddress() === boundaryPath && (boundaryPath === null || boundaryPath === router.asPath) && accountRef.current.phase === 'ready' && selection.view === 'karte' && !!territory;
  const boundaryPanelActive = panel => boundaryActive() && !!panel && panel.origin === boundaryOrigin && boundaryPanelRef.current === panel;
  function closeBoundaryTools(panel = boundaryPanel) {
    if (!boundaryPanelActive(panel)) return;
    boundaryPanelRef.current = null; setBoundaryPanel(null);
    lifetime.current.importTicket++; importPreviewRef.current = null; setImportPreview(null);
    if (boundaryTools.current) boundaryTools.current.open = false;
  }
  const mapEntryActive = panel => boundaryActive() && !!panel && panel.origin === boundaryOrigin && mapEntryPanelRef.current === panel && pinSession.current === panel.session;
  function closeMapEntryPanel(panel = mapEntryPanel, clear = true) {
    if (!mapEntryActive(panel) || lifetime.current.busy || navigation.current) return;
    const canvas = clear ? selectorCanvas() : null;
    const target = canvas?.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]');
    cancelledEntryFocus.current = clear && target ? { owner: boundaryOrigin, path: boundaryPath, accountKey: account.accountKey,
      generation: renderGeneration, canvas, target, from: typeof document === 'undefined' ? null : document.activeElement } : null;
    mapEntryPanelRef.current = null; setMapEntryPanel(null);
    if (clear) resetPin();
  }
  function cancelMapEntryByKey(event, panel) {
    if (!mapEntryActive(panel) || lifetime.current.busy || navigation.current) return;
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.nativeEvent?.isComposing) return;
    event.preventDefault(); event.stopPropagation(); closeMapEntryPanel(panel);
  }
  function resetPin(nextPin = freshPin(), alternateDraft = null) {
    const panel = mapEntryPanelRef.current, mapDraft = mapEntryActive(panel);
    pinSession.current = {}; pinRef.current = nextPin; setPin(nextPin); setEditingPin(null);
    if (mapDraft) {
      const next = { ...panel, alternateDraft, session: pinSession.current };
      mapEntryPanelRef.current = next; setMapEntryPanel(next);
    }
  }
  function finishPinEntry() {
    if (journalEditor.current) journalEditor.current.open = false;
    resetPin();
  }
  function invalidateAccount(message = 'Bitte melde dich erneut an.') {
    lifetime.current.generation++; lifetime.current.importTicket++;
    lifetime.current.controller?.abort(); lifetime.current.feedController?.abort(); lifetime.current.busy = false;
    pinSession.current = {}; navigation.current = null; choiceCommit.current = null; setNavigationPending(false); switchRef.current = null; setSwitchRequest(null);
    boundaryPanelRef.current = null; setBoundaryPanel(null);
    mapEntryPanelRef.current = null; setMapEntryPanel(null);
    accountRef.current = { phase: 'signed-out', accountKey: null, revision: 0, delivery: null };
    settingsRef.current = EMPTY_REVIER_SETTINGS; dirtyRef.current = false;
    pinRef.current = freshPin(); areaRef.current = { name: '', country: '', region: '' }; importPreviewRef.current = null;
    setAccount(accountRef.current); setSettings(EMPTY_REVIER_SETTINGS); setDirty(false); setFeed(null); setChecking(false);
    untouchedArea.current = areaRef.current;
    setPin(pinRef.current); setEditingPin(null); setNewArea(areaRef.current); setImportPreview(null);
    setBusy(false); setNotice(''); setError(message);
  }

  async function load(initialEffect = false) {
    if (!lifetime.current.mounted || lifetime.current.busy || (!initialEffect && !live())) return;
    choiceCommit.current = null;
    lifetime.current.controller?.abort();
    lifetime.current.feedController?.abort();
    const generation = ++lifetime.current.generation;
    const controller = new AbortController(); lifetime.current.controller = controller;
    setAccount({ phase: 'loading', accountKey: null, revision: 0, delivery: null });
    setSettings(EMPTY_REVIER_SETTINGS); setDirty(false); setFeed(null); setError(''); setNotice('');
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const result = await requestRevierSettings({ signal: controller.signal });
      if (!lifetime.current.mounted || generation !== lifetime.current.generation || controller.signal.aborted) return;
      settingsRef.current = result.settings; setSettings(result.settings);
      const confirmed = { phase: 'ready', accountKey: result.accountKey, revision: result.revision, delivery: result.delivery };
      accountRef.current = confirmed; setAccount(confirmed);
    } catch (problem) {
      if (!lifetime.current.mounted || generation !== lifetime.current.generation) return;
      setAccount({ phase: 'error', accountKey: null, revision: 0, delivery: null });
      setError(problem.name === 'AbortError' ? 'Das Laden dauert zu lange. Bitte erneut versuchen.' : problem.message);
    } finally { clearTimeout(timer); }
  }
  useEffect(() => {
    lifetime.current.mounted = true; load(true);
    const logout = () => {
      invalidateAccount();
    };
    window.addEventListener('jagdlatein-logout', logout);
    return () => { lifetime.current.mounted = false; lifetime.current.generation++; lifetime.current.importTicket++; choiceCommit.current = null; lifetime.current.controller?.abort(); lifetime.current.feedController?.abort(); window.removeEventListener('jagdlatein-logout', logout); };
  }, []);
  useEffect(() => {
    boundaryMounted.current = boundaryOrigin;
    boundaryPanelRef.current = null; setBoundaryPanel(null);
    mapEntryPanelRef.current = null; setMapEntryPanel(null);
    if (boundaryTools.current) boundaryTools.current.open = false;
    return () => {
      if (boundaryMounted.current === boundaryOrigin) boundaryMounted.current = null;
      if (boundaryPanelRef.current?.origin === boundaryOrigin) boundaryPanelRef.current = null;
      if (mapEntryPanelRef.current?.origin === boundaryOrigin) mapEntryPanelRef.current = null;
    };
  }, [boundaryOrigin]);
  useEffect(() => {
    const job = choiceCommit.current;
    if (!job) return;
    if (!live() || job.generation !== renderGeneration || job.accountKey !== account.accountKey || account.phase !== 'ready') { choiceCommit.current = null; return; }
    if (origin === job.origin) return;
    // The new default or setup suggestion belongs to this actual URL commit, never to an optimistic
    // draft append or to a late continuation from another route/account.
    choiceCommit.current = null;
    if (!selection.ready || selection.invalid || selection.view !== job.view || (territory?.id ?? null) !== job.target ||
        !navigationOriginCurrent() || boundaryPath?.includes('#') || queryIdentity(router.query) !== job.query ||
        settingsRef.current !== job.settings || navigation.current !== job.navigation && !job.accepted) return;
    if (job.setup) {
      // A region suggestion is local to a pristine form. Even an edit made
      // between the route commit and this effect takes priority.
      if (areaRef.current !== job.setup.draft || lifetime.current.busy || settingsRef.current.territories.length >= 10) return;
      areaRef.current = { ...job.setup.draft, country: job.setup.country, region: job.setup.region };
      untouchedArea.current = areaRef.current;
      setNewArea(areaRef.current);
      return;
    }
    if (settingsRef.current.activeId !== job.target && !change(current => ({ ...current, activeId: job.target }))) return;
    if (job.created) setNotice('Revier zum Entwurf hinzugefügt. Bitte im Konto speichern.');
  }, [origin, renderGeneration, selection.ready, selection.invalid, selection.view, territory?.id]);
  useEffect(() => {
    lifetime.current.importTicket++;
    importPreviewRef.current = null; setImportPreview(null);
    pinSession.current = {}; navigation.current = null; setNavigationPending(false); switchRef.current = null; setSwitchRequest(null);
    if (journalEditor.current) journalEditor.current.open = false;
    pinRef.current = freshPin(); setPin(pinRef.current);
    setEditingPin(null); setError(''); setFeed(null);
    if (noticeRef.current.undoMove) setNotice('');
    if (selection.ready && selection.view !== 'auswahl') focusSelection(heading.current);
  }, [origin]);
  useEffect(() => {
    if (!dirty && !pin.manualChanged) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, pin.manualChanged]);

  // The bottom navigation is outside the editors. Only intercept a normal
  // same-tab link while a manual input would be lost on a route change.
  useEffect(() => {
    if (selection.view !== 'planung' && (!pin.manualChanged || selection.view !== 'einrichtungen')) return;
    function protectInput(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target?.closest?.('[data-revier-navigation] a[href]');
      if (link && !link.hasAttribute('download') && (!link.target || link.target === '_self') && navigationOriginCurrent()) retainManualInput(event);
    }
    window.addEventListener('click', protectInput, true);
    return () => window.removeEventListener('click', protectInput, true);
  }, [pin.manualChanged, selection.view, boundaryOrigin, currentPinSession]);

  function change(next, onInvalid = setError) {
    if (!canEdit()) return false;
    const normalized = normalizeRevierSettings(typeof next === 'function' ? next(settingsRef.current) : next);
    if (!normalized) { onInvalid('Bitte prüfe die Angaben. Der Entwurf wurde nicht übernommen.'); return false; }
    settingsRef.current = normalized; dirtyRef.current = true; setSettings(normalized); setDirty(true); setNotice(''); setError(''); return true;
  }
  function changeTerritory(transform, onInvalid) {
    const chosen = territoryRef.current;
    if (!chosen || chosen.id !== territory?.id) return false;
    return change(current => ({ ...current, territories: current.territories.map(item => item.id === chosen.id ? transform(item) : item) }), onInvalid);
  }
  async function save() {
    if (!canEdit() || !dirtyRef.current || accountRef.current.revision !== account.revision) return;
    if (selection.view === 'planung' && planGuard.current?.()) return;
    const generation = lifetime.current.generation, key = accountRef.current.accountKey;
    const value = settingsRef.current, revision = accountRef.current.revision;
    lifetime.current.busy = true; setBusy(true); setError(''); setNotice('');
    const controller = new AbortController(); lifetime.current.controller = controller;
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const result = await requestRevierSettings({ signal: controller.signal, settings: value, accountKey: key, revision });
      if (!lifetime.current.mounted || generation !== lifetime.current.generation || controller.signal.aborted) return;
      settingsRef.current = result.settings; dirtyRef.current = false; setSettings(result.settings); setDirty(false);
      const confirmed = { phase: 'ready', accountKey: result.accountKey, revision: result.revision, delivery: result.delivery };
      accountRef.current = confirmed; setAccount(confirmed);
      setNotice('Dein Revier ist im Konto gespeichert.');
    } catch (problem) {
      if (!lifetime.current.mounted || generation !== lifetime.current.generation) return;
      if ([401, 403].includes(problem.status) || problem.code === 'REVIER_ACCOUNT_CHANGED') {
        invalidateAccount('Deine Anmeldung hat sich geändert. Bitte erneut anmelden.');
        return;
      }
      setError(problem.name === 'AbortError' ? 'Die Speicherung ist noch nicht bestätigt. Bitte neu laden, bevor du erneut speicherst.' : problem.message);
    } finally { clearTimeout(timer); if (lifetime.current.mounted && generation === lifetime.current.generation) { lifetime.current.busy = false; setBusy(false); } }
  }
  async function checkSources() {
    if (!live() || !territory || checking || accountRef.current.phase !== 'ready') return;
    const controller = new AbortController(); lifetime.current.feedController?.abort(); lifetime.current.feedController = controller;
    const generation = lifetime.current.generation;
    setChecking(true);
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const result = await requestRevierUpdates(territory, { signal: controller.signal, accountKey: accountRef.current.accountKey });
      if (live() && generation === lifetime.current.generation && !controller.signal.aborted) setFeed(result);
    } catch (problem) {
      if (live() && generation === lifetime.current.generation) {
        if ([401, 403, 409].includes(problem.status)) {
          invalidateAccount('Deine Anmeldung hat sich geändert. Bitte erneut anmelden.');
        } else setFeed({ sources: [], error: problem.name === 'AbortError' ? 'Die Quellenprüfung dauert zu lange. Bitte später erneut versuchen.' : problem.message });
      }
    } finally { clearTimeout(timer); if (live() && generation === lifetime.current.generation) setChecking(false); }
  }
  useEffect(() => {
    setChecking(false);
    if (account.phase === 'ready' && territory) checkSources();
    return () => lifetime.current.feedController?.abort();
  }, [territory?.id, territory?.country, territory?.region, account.phase, account.accountKey]);

  function destination(view, chosen = territory?.id) {
    const query = { ...router.query }; delete query.ansicht; delete query.revier; delete query.einrichten;
    if (view !== 'karte') query.ansicht = view;
    if (chosen) query.revier = chosen;
    return { pathname: '/mein-revier', query };
  }
  async function navigate(view, chosen, approvedSwitch = null, defaultChoice = null) {
    if (!navigationOriginCurrent() || lifetime.current.busy || navigation.current || switchRef.current && switchOwnedContext(switchRef.current) && switchRef.current !== approvedSwitch) return false;
    if (choiceCommit.current !== defaultChoice) choiceCommit.current = null;
    const ticket = {}; navigation.current = ticket;
    if (defaultChoice && choiceCommit.current === defaultChoice) defaultChoice.navigation = ticket;
    setNavigationPending(true);
    const current = () => navigation.current === ticket && navigationOriginCurrent();
    try {
      const accepted = await router.push(destination(view, chosen), undefined, { shallow: true, scroll: false });
      if (defaultChoice && choiceCommit.current === defaultChoice) { defaultChoice.accepted = accepted !== false; if (accepted === false) choiceCommit.current = null; }
      if (accepted === false && current()) setError('Die Ansicht konnte nicht geöffnet werden. Bitte erneut wählen.'); return accepted !== false;
    }
    catch { if (choiceCommit.current === defaultChoice) choiceCommit.current = null; if (current()) setError('Die Ansicht konnte nicht geöffnet werden. Bitte erneut wählen.'); return false; }
    finally { if (navigation.current === ticket) { navigation.current = null; if (navigationOriginCurrent()) setNavigationPending(false); } }
  }
  function selectorCurrent() {
    if (!navigationOriginCurrent() || lifetime.current.busy || navigation.current || !selection.ready || selection.invalid || !router.isReady) return false;
    const current = readRevierSelection(router, settingsRef.current);
    return current.ready && !current.invalid && current.view === selection.view && current.territory?.id === territory?.id;
  }
  function selectorCanvas() { return heading.current?.parentElement?.querySelector('[data-revier-map]') || null; }
  function switchOwnedContext(request) {
    return !!request && navigationOriginCurrent() && switchRef.current === request && request.origin === boundaryOrigin && request.path === boundaryPath &&
      request.entry === mapEntryPanelRef.current && request.preview === importPreviewRef.current && request.session === pinSession.current &&
      (!request.sketch || request.canvas === selectorCanvas() && request.canvas?.getAttribute('data-map-sketch-open') === 'true' && request.sketchNode === request.canvas?.querySelector('svg[aria-label^="Eigene Grenzskizze"]'));
  }
  function switchContext(request) { return selectorCurrent() && switchOwnedContext(request); }
  function selectTerritory(event) {
    if (!selectorCurrent()) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (typeof value !== 'string') return;
    const adding = value === ADD_REVIER_VALUE, choosing = value === CHOOSE_REVIER_VALUE;
    const view = choosing ? 'auswahl' : adding ? 'einrichten' : selection.view === 'auswahl' ? 'karte' : selection.view, chosen = adding || choosing ? territory?.id ?? null : value;
    if (adding ? settingsRef.current.territories.length >= 10 : !choosing && !settingsRef.current.territories.some(item => item.id === value)) return;
    if (chosen === (territory?.id ?? null) && view === selection.view) return;
    if (selection.view === 'planung' && planGuard.current?.()) return;
    const canvas = selectorCanvas(), sketch = canvas?.getAttribute('data-map-sketch-open') === 'true';
    if (mapEntryPanelRef.current || importPreviewRef.current || sketch || hasManualInput()) {
      const request = { origin: boundaryOrigin, path: boundaryPath, target: chosen, view, adding, choosing, entry: mapEntryPanelRef.current, preview: importPreviewRef.current, session: pinSession.current, canvas, sketch, sketchNode: sketch ? canvas.querySelector('svg[aria-label^="Eigene Grenzskizze"]') : null };
      switchRef.current = request; setSwitchRequest(request);
    } else { switchRef.current = null; setSwitchRequest(null); return navigate(view, chosen); }
  }
  function confirmTerritorySwitch(request) {
    if (!switchContext(request) || (request.choosing
      ? request.view !== 'auswahl' || request.target !== (territory?.id ?? null)
      : request.adding
      ? request.view !== 'einrichten' || request.target !== (territory?.id ?? null) || settingsRef.current.territories.length >= 10
      : request.view !== (selection.view === 'auswahl' ? 'karte' : selection.view) || !settingsRef.current.territories.some(item => item.id === request.target)) || request.target === (territory?.id ?? null) && request.view === selection.view) return;
    // A refused navigation retains both the open tool and its unaccepted input.
    // Only the committed URL's existing origin effect retires those sessions.
    return navigate(request.view, request.target, request);
  }
  function cancelTerritorySwitch(request) {
    if (!selectorCurrent() || switchRef.current !== request || request.origin !== boundaryOrigin || request.path !== boundaryPath) return;
    switchRef.current = null; setSwitchRequest(null);
  }
  function territoryChoiceCurrent() {
    if (!navigationOriginCurrent() || lifetime.current.busy || !selection.ready || selection.invalid || selection.view !== 'auswahl') return false;
    const current = readRevierSelection(router, settingsRef.current);
    return current.ready && !current.invalid && current.view === 'auswahl' && current.territory?.id === territory?.id;
  }
  function mapTerritoryChoiceCurrent() {
    if (!selectorCurrent() || !boundaryActive() || boundaryPanelRef.current || mapEntryPanelRef.current || importPreviewRef.current || switchOwnedContext(switchRef.current)) return false;
    return selectorCanvas()?.getAttribute('data-map-sketch-open') !== 'true';
  }
  function canUseMapDraft() {
    if (!mapTerritoryChoiceCurrent() || choiceCommit.current) return false;
    const canvas = selectorCanvas();
    return !!canvas && canvas.getAttribute('data-map-tools-open') !== 'true';
  }
  function openOwnTerritory(profile) {
    if (!territoryChoiceCurrent() || navigation.current || switchOwnedContext(switchRef.current) || settingsRef.current.territories.length >= 10) return false;
    const target = territory?.id ?? null;
    const draft = areaRef.current;
    const checked = getExamProfileDetails(profile);
    if (!checked || draft !== untouchedArea.current) return navigate('einrichten', target);
    return openTerritoryChoice(target, false, { draft, country: checked.country.code, region: checked.region.code });
  }
  function openTerritoryChoice(target, created = false, setup = null) {
    const view = setup ? 'einrichten' : 'karte';
    const job = { token: {}, origin, accountKey: accountRef.current.accountKey, generation: renderGeneration,
      target, created, view, setup, settings: settingsRef.current, query: queryIdentity(destination(view, target).query), accepted: false };
    choiceCommit.current = job;
    return navigate(view, target, null, job);
  }
  function chooseExistingFromPreview(item) {
    if (!territoryChoiceCurrent() || navigation.current || choiceCommit.current || switchOwnedContext(switchRef.current) ||
        !settingsRef.current.territories.includes(item)) return false;
    return openTerritoryChoice(item.id);
  }
  function chooseMapTerritory(target) {
    if (!mapTerritoryChoiceCurrent() || typeof target !== 'string' || !settingsRef.current.territories.some(item => item.id === target)) return false;
    if (target === territory.id) return true;
    return openTerritoryChoice(target);
  }
  async function chooseOfficialTerritory({ dataset, entry, country, region, name } = {}) {
    if ((!territoryChoiceCurrent() && !mapTerritoryChoiceCurrent()) || navigation.current || switchOwnedContext(switchRef.current)) return false;
    if (!entry || !Array.isArray(dataset?.entries) || !dataset.entries.includes(entry)) throw new Error('Diese Revierauswahl ist nicht mehr aktuell. Bitte erneut wählen.');
    const checked = normalizeRevierMapBoundaries(dataset, { country, region, accountKey: accountRef.current.accountKey });
    const selected = checked?.entries.find(item => item.id === entry.id);
    if (!checked?.available || !selected || selected.kind !== 'territory' || selected.status !== 'ready' || !selected.boundary || !selected.boundarySource) throw new Error('Diese Reviergrenze konnte nicht vollständig geprüft werden. Bitte erneut abrufen.');
    const matches = settingsRef.current.territories.filter(item => item.country === country && item.region === region &&
      item.boundarySource?.sourceId === selected.boundarySource.sourceId && item.boundarySource?.featureId === selected.id);
    if (matches.length > 1) throw new Error(selection.view === 'auswahl' ? 'Du hast mehrere eigene Kopien dieses Reviers. Wähle die Kopie oben unter «Meine Reviere».' : 'Du hast mehrere eigene Kopien dieses Reviers. Schliesse die Auswahl und wähle die Kopie bei «Revier».');
    let target = matches[0]?.id, created = false;
    if (target === territory?.id && selection.view === 'karte') return true;
    if (!target) {
      if (settingsRef.current.territories.length >= 10) throw new Error(selection.view === 'auswahl' ? 'Es sind bereits zehn eigene Reviere vorhanden. Wähle oben unter «Meine Reviere» oder verwalte sie in den Einstellungen.' : 'Es sind bereits zehn eigene Reviere vorhanden. Schliesse die Auswahl und tippe oben auf «Revier» oder verwalte deine Reviere in den Einstellungen.');
      const label = name === undefined ? selected.name : name;
      if (typeof label !== 'string' || !label.trim() || label.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(label)) throw new Error('Bitte gib für deine Revierkopie einen Namen mit höchstens 80 Zeichen ein.');
      target = id();
      const next = { id: target, name: label.trim(), country, region, boundary: selected.boundary,
        boundarySource: selected.boundarySource, facilities: [], observations: [] };
      // Keep the current default until the explicit new ?revier= URL commits.
      // In particular, a refused push must not change a bare map's contents.
      if (!change(current => ({ ...current, territories: [...current.territories, next] }))) throw new Error('Das Revier passt nicht in den aktuellen Entwurf. Die bestehenden Reviere bleiben erhalten.');
      created = true;
    }
    return openTerritoryChoice(target, created);
  }
  function addTerritory(event) {
    event.preventDefault(); if (!navigationOriginCurrent() || !canEdit() || navigation.current || territory && selection.view !== 'einrichten') return;
    const draft = areaRef.current, key = id();
    const next = { id: key, name: draft.name, country: draft.country, region: draft.region, boundary: null, facilities: [], observations: [] };
    if (change(current => ({ ...current, activeId: key, territories: [...current.territories, next] }))) {
      areaRef.current = { name: '', country: '', region: '' }; untouchedArea.current = areaRef.current;
      setNewArea(areaRef.current); navigate('karte', key);
    }
  }
  const shapeEnabled = territory?.country === 'DE' && ['BW', 'BY'].includes(territory.region);
  async function importFile(event) {
    if (!canEdit() || !boundaryPanelActive(boundaryPanel)) return;
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    const ticket = ++lifetime.current.importTicket, chosen = territory.id;
    importPreviewRef.current = null; setImportPreview(null);
    const shape = /\.zip$/i.test(file.name);
    if (shape && !shapeEnabled) { setError('Hier bitte KML oder GeoJSON verwenden.'); return; }
    if (file.size > 1024 * 1024) { setError('Bitte eine Datei bis 1 MiB wählen.'); return; }
    const current = () => canEdit() && boundaryPanelActive(boundaryPanel) && ticket === lifetime.current.importTicket &&
      territoryRef.current?.id === chosen && territoryRef.current.region === territory.region && territoryRef.current.country === territory.country;
    setError('');
    try {
      let imported;
      if (shape) {
        const bytes = await file.arrayBuffer();
        if (!current()) return;
        const { shp, prj } = await readShapeZip(bytes, current);
        if (!current()) return;
        // Keep projection code off the map's initial download path.
        const { parseRevierShape } = await import('../lib/revier-shape');
        if (!current()) return;
        imported = { boundary: parseRevierShape(shp, prj, territory.region), facilities: [], observations: [] };
      } else {
        const text = await file.text();
        if (!current()) return;
        imported = /\.kml$/i.test(file.name) ? importRevierKml(text) : { boundary: importRevierBoundary(text, 'geojson'), facilities: [], observations: [] };
      }
      const preview = { imported, ticket, panel: boundaryPanel, territoryId: chosen, kind: shape ? 'shape' : 'file', name: file.name.slice(0, 160) };
      importPreviewRef.current = preview; setImportPreview(preview);
    } catch (problem) {
      if (current()) setError(problem.name === 'ChunkLoadError' ? 'Das Kartenmodul konnte nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.'
        : problem.message || 'Die Datei konnte nicht gelesen werden.');
    }
  }
  function applyImport(replaceExisting = false) {
    if (!canEdit() || !boundaryPanelActive(boundaryPanel) || !importPreview || importPreview.panel !== boundaryPanel || importPreviewRef.current !== importPreview || importPreview.ticket !== lifetime.current.importTicket || importPreview.territoryId !== territory?.id) return;
    try { if (changeTerritory(current => mergeRevierImport(current, importPreview.imported, replaceExisting))) {
      importPreviewRef.current = null; setImportPreview(null); lifetime.current.importTicket++; resetPin();
      setNotice('Import in den Entwurf übernommen. Bitte prüfen und im Konto speichern.');
      closeBoundaryTools(boundaryPanelRef.current);
      focusSelection(heading.current);
    } } catch (problem) { if (live()) setError(problem.message); }
  }
  function previewOfficialBoundary(boundary, name, boundarySource) {
    if (!canEdit() || !boundaryPanelActive(boundaryPanel)) return;
    const ticket = ++lifetime.current.importTicket;
    const preview = { ticket, panel: boundaryPanel, territoryId: territory.id, name: ['Amtlicher Quelldatensatz', name,
        kaerntenNumberLabel(boundarySource) || swissNumberLabel(boundarySource) || vorarlbergObjectLabel(boundarySource), aargauPeriod(boundarySource?.sourceId)].filter(Boolean).join(' · '),
      imported: { boundary, boundarySource, facilities: [], observations: [] } };
    importPreviewRef.current = preview; setImportPreview(preview);
  }
  function exportKml() {
    if (!boundaryPanelActive(boundaryPanel)) return;
    try { downloadRevierFile(exportRevierKml(territory), 'jagdlatein-mein-revier.kml'); }
    catch (problem) { if (live()) setError(problem.message); }
  }
  function exportObservations() {
    const current = () => navigationOriginCurrent() && canEdit() && !navigation.current && !choiceCommit.current &&
      selection.view === 'einrichtungen' && territory && territoryRef.current === territory &&
      settingsRef.current.territories.find(item => item.id === territory.id) === territory && territory.observations.length > 0;
    if (!current()) return;
    let url, anchor;
    try {
      const raw = exportRevierObservationsCsv(territory);
      if (!current()) return;
      url = URL.createObjectURL(new Blob([raw], { type: 'text/csv;charset=utf-8;header=present' }));
      if (!current()) return;
      anchor = document.createElement('a'); anchor.href = url; anchor.download = 'jagdlatein-sichtungen.csv';
      document.body.appendChild(anchor);
      if (!current()) return;
      anchor.click();
      if (current()) setNotice('CSV-Datei mit den aktuellen Sichtungen vorbereitet. Bewahre sie mit den eingetragenen Orten und Notizen geschützt auf.');
    } catch (problem) { if (current()) setError(problem?.message || 'Die Sichtungen konnten nicht heruntergeladen werden.'); }
    finally { anchor?.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  function addPin(event) {
    event.preventDefault(); if (!canEditPin() || !territory) return;
    const field = pinKind === 'facility' ? 'facilities' : pinKind === 'observation' ? 'observations' : null;
    const existingEntry = field && editingPin ? settingsRef.current.territories.find(item => item.id === territory.id)?.[field].find(item => item.id === editingPin) : null;
    if (!field || editingPin && !existingEntry) return;
    const value = pinRef.current;
    const mapPosition = selection.view === 'karte' ? mapEntryPanelRef.current.position : null;
    function invalidEntry(message, fieldName) {
      if (mapPosition) setMapEntryIssue({ session: currentPinSession, message, fieldName });
      else setError(message);
    }
    if (!mapPosition && (!value.lat.trim() || !value.lon.trim())) { setError('Bitte beide Koordinaten des Ortes eingeben.'); return; }
    const position = mapPosition || [Number(value.lon), Number(value.lat)];
    let entry;
    if (pinKind === 'facility' && existingEntry?.inspection && existingEntry.type !== value.type) {
      invalidEntry('Bitte zuerst den Kontrollvermerk unter «Heute» entfernen, bevor du das Symbol wechselst.', 'type'); return;
    }
    if (pinKind === 'facility') entry = { id: editingPin || id(), name: value.name, type: value.type, position, note: value.note,
      ...(existingEntry?.inspection ? { inspection: existingEntry.inspection } : {}) };
    else {
      // The editor shows minutes. Keep the original seconds/milliseconds when
      // that captured input was not changed, even after a device timezone change.
      const sameDate = existingEntry && value.observedAt === existingEntry.observedAt && value.date === value.originalDateInput;
      let observedAt = existingEntry?.observedAt;
      if (!sameDate) {
        const date = new Date(value.date);
        const parts = value.date.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
        if (!parts || !Number.isFinite(date.getTime()) || date.getFullYear() !== Number(parts[1]) || date.getMonth() + 1 !== Number(parts[2]) || date.getDate() !== Number(parts[3]) || date.getHours() !== Number(parts[4]) || date.getMinutes() !== Number(parts[5])) { invalidEntry('Bitte ein gültiges Datum mit Uhrzeit der Beobachtung angeben.', 'date'); return; }
        observedAt = date.toISOString();
      }
      entry = { id: editingPin || id(), species: value.species, count: Number(value.count), observedAt, position, note: value.note };
    }
    if (changeTerritory(current => ({ ...current, [field]: editingPin ? current[field].map(item => item.id === editingPin ? entry : item) : [...current[field], entry] }), invalidEntry)) {
      closeMapEntryPanel(mapEntryPanelRef.current, false);
      finishPinEntry(); setNotice('Eintrag im Entwurf übernommen. Bitte im Konto speichern.');
    }
  }
  function pinRecordField(kind, entry) {
    const field = kind === 'facility' ? 'facilities' : kind === 'observation' ? 'observations' : null;
    if (!field || !entry || !navigationOriginCurrent() || !canEdit() || navigation.current || choiceCommit.current || switchOwnedContext(switchRef.current) || pinSession.current !== currentPinSession || !selection.ready || selection.invalid || !territory) return null;
    if (selection.view === 'karte' ? !boundaryActive() || mapEntryPanelRef.current || boundaryPanelRef.current : selection.view !== 'einrichtungen') return null;
    const current = readRevierSelection(router, settingsRef.current).territory;
    return current?.id === territory.id && current[field].some(item => item === entry) ? field : null;
  }
  function inspectFacility(record, inspection) {
    if (selection.view !== 'karte' || settingsRef.current !== settings || !pinRecordField('facility', record)) return false;
    return changeTerritory(area => ({ ...area, facilities: area.facilities.map(item => {
      if (item !== record) return item;
      const { inspection: prior, ...rest } = item;
      return inspection === null ? rest : { ...rest, inspection };
    }) }));
  }
  function replacePinPosition(field, entry, position) {
    return changeTerritory(current => ({
      ...current, [field]: current[field].map(item => item === entry ? { ...item, position } : item),
    }));
  }
  function moveMapEntry(kind, entry, point) {
    if (selection.view !== 'karte' || settingsRef.current !== settings) return false;
    const field = pinRecordField(kind, entry);
    if (!field) return false;
    const position = mapEntryPosition(point);
    if (!position) return false;
    if (position.every((value, i) => value === Number(entry.position[i].toFixed(6)))) return true;
    const wasDirty = dirtyRef.current;
    if (!replacePinPosition(field, entry, position)) return false;
    // Normalization creates new records. Only that exact successor may be undone.
    const moved = readRevierSelection(router, settingsRef.current).territory[field].find(item => item.id === entry.id);
    setNotice('Position im Entwurf geändert.', { origin: boundaryOrigin, kind, moved, position: entry.position, wasDirty });
    return true;
  }
  function undoMapMove() {
    const undo = noticeState.undoMove;
    if (!undo || undo.origin !== boundaryOrigin || noticeRef.current !== noticeState || !canUseMapDraft()) return;
    const field = pinRecordField(undo.kind, undo.moved);
    if (!field || !replacePinPosition(field, undo.moved, undo.position)) return;
    if (!undo.wasDirty) { dirtyRef.current = false; setDirty(false); }
  }
  function editPin(kind, entry) {
    if (!pinRecordField(kind, entry)) return false;
    pinSession.current = {};
    const date = entry.observedAt ? new Date(entry.observedAt) : null;
    const dateInput = date ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const next = { ...freshPin(), ...entry, count: String(entry.count || 1), date: dateInput, originalDateInput: dateInput };
    if (selection.view !== 'karte') { next.lat = String(entry.position[1]); next.lon = String(entry.position[0]); }
    pinRef.current = next; setPinKind(kind); setEditingPin(entry.id); setPin(next);
    if (selection.view === 'karte') {
      const panel = { origin: boundaryOrigin, position: entry.position, session: pinSession.current };
      mapEntryPanelRef.current = panel; setMapEntryPanel(panel);
    } else {
      const target = document.getElementById('revier-pin-title'), session = pinSession.current;
      const current = () => navigationOriginCurrent() && canEdit() && !navigation.current && !choiceCommit.current &&
        !switchOwnedContext(switchRef.current) && pinSession.current === session && selection.view === 'einrichtungen' &&
        settingsRef.current.territories.find(item => item.id === territory.id)?.[kind === 'facility' ? 'facilities' : 'observations'].includes(entry);
      if (current() && target?.isConnected) {
        if (journalEditor.current) journalEditor.current.open = true;
        target.focus({ preventScroll: true });
        // The inline editor sits above a possibly long list. Check again after
        // focus: a synchronous navigation must not scroll the retired editor.
        if (current() && target.isConnected) target.scrollIntoView?.({ block: 'start', behavior: 'auto' });
      }
    }
    return true;
  }
  function removePin(kind, entry) {
    const field = pinRecordField(kind, entry);
    if (!field || !changeTerritory(current => ({ ...current, [field]: current[field].filter(item => item.id !== entry.id) }))) return false;
    // Removing another row must not discard the current editor's local input.
    if (editingPin === entry.id && pinKind === kind) finishPinEntry();
    setNotice(`${kind === 'facility' ? 'Einrichtung' : 'Sichtung'} aus dem Entwurf entfernt. Bitte im Konto speichern.`);
    return true;
  }
  const details = territory ? getExamProfileDetails(territory) : null;
  const coverage = territory ? getRevierCoverage(territory.country, territory.region, territory.boundarySource?.sourceId) : null;
  const sources = territory ? getRevierSources(territory.country, territory.region) : [];
  const selectedCountry = examCountries.find(item => item.code === newArea.country);
  async function prepareMapEntry(point, options, facility) {
    if (!canEdit() || !navigationOriginCurrent() || pinSession.current !== currentPinSession || !boundaryActive() || mapEntryPanelRef.current || boundaryPanelRef.current || navigation.current || choiceCommit.current || switchOwnedContext(switchRef.current)) return false;
    const position = mapEntryPosition(point);
    if (!position) return false;
    const intent = readRevierEntryIntent(options);
    if (!intent) return false;
    // Reuse only an exact marker from the current territory. Keep the full
    // precision of imported positions and start with an otherwise blank form.
    if (facility !== undefined && (intent.kind !== 'observation' || !pinRecordField('facility', facility) ||
        point[0] !== facility.position[0] || point[1] !== facility.position[1])) return false;
    resetPin(freshPin(intent.kind, intent.type)); setPinKind(intent.kind);
    const panel = { origin: boundaryOrigin, position: facility ? [...facility.position] : position, session: pinSession.current };
    mapEntryPanelRef.current = panel; setMapEntryPanel(panel);
    return true;
  }
  function openBoundaryTools() {
    if (!boundaryActive() || lifetime.current.busy || boundaryPanelRef.current || mapEntryPanelRef.current || !boundaryTools.current) return;
    lifetime.current.importTicket++; importPreviewRef.current = null; setImportPreview(null);
    const panel = { origin: boundaryOrigin, ticket: {} };
    boundaryPanelRef.current = panel; setBoundaryPanel(panel);
  }
  function previewSketchBoundary(boundary) {
    if (!canEdit() || !boundaryActive() || boundaryPanelRef.current || mapEntryPanelRef.current || navigation.current) return false;
    try {
      if (boundary?.type !== 'Polygon' || boundary.coordinates?.length !== 1 || boundary.coordinates[0]?.length > REVIER_SKETCH_MAX_POINTS + 1) return false;
      const checked = validateRevierGeometry(boundary);
      openBoundaryTools();
      const panel = boundaryPanelRef.current;
      if (!boundaryPanelActive(panel)) return false;
      const ticket = ++lifetime.current.importTicket;
      const preview = { ticket, panel, territoryId: territory.id, kind: 'sketch', name: 'Eigene Grenzskizze', imported: { boundary: checked, facilities: [], observations: [] } };
      importPreviewRef.current = preview; setImportPreview(preview);
      return true;
    } catch { return false; }
  }
  const locked = busy || account.phase !== 'ready';
  const mapChoicePending = choiceCommit.current?.origin === origin;
  const mapMode = account.phase === 'ready' && selection.ready && !selection.invalid && (selection.view === 'auswahl' || territory && selection.view === 'karte');
  const panelViewportStyle = useRevierPanelViewport(!!mapMode, true);
  const selectionHeaderHeight = useRevierSelectionHeader(heading, !!mapMode && !!territory);
  const selectionPanelStyle = { ...panelViewportStyle, '--revier-selection-header-height': `${selectionHeaderHeight}px` };
  const visibleSwitch = switchOwnedContext(switchRequest);
  useEffect(() => {
    const request = switchRequest;
    if (!request) return;
    const retire = () => {
      if (switchRef.current !== request || !navigationOriginCurrent() || switchOwnedContext(request)) return;
      switchRef.current = null;
      setSwitchRequest(current => current === request ? null : current);
    };
    retire();
    if (!request.sketch || switchRef.current !== request || typeof window.MutationObserver !== 'function') return;
    // Canvas owns sketch cancellation locally; retire only this exact request
    // when its captured sketch disappears, even without a parent render.
    const observer = new window.MutationObserver(retire);
    observer.observe(request.canvas, { attributes: true, attributeFilter: ['data-map-sketch-open'], childList: true, subtree: true });
    return () => observer.disconnect();
  }, [switchRequest, boundaryOrigin, mapEntryPanel, importPreview, currentPinSession]);
  const visibleBoundaryPanel = !!(mapMode && boundaryActive() && boundaryPanel?.origin === boundaryOrigin && boundaryPanelRef.current === boundaryPanel);
  const visibleMapEntryPanel = !!(mapMode && mapEntryActive(mapEntryPanel));
  useEffect(() => { if (visibleBoundaryPanel) boundaryHeading.current?.focus({ preventScroll: true }); }, [visibleBoundaryPanel, boundaryPanel]);
  useEffect(() => {
    if (visibleBoundaryPanel && importPreview && importPreviewRef.current === importPreview && importPreview.panel === boundaryPanel && boundaryPanelActive(boundaryPanel)) {
      if (boundaryTools.current) boundaryTools.current.scrollTop = 0;
      importPreviewHeading.current?.focus({ preventScroll: true });
    }
  }, [visibleBoundaryPanel, boundaryPanel, importPreview]);
  useEffect(() => { if (visibleMapEntryPanel) mapEntryHeading.current?.focus({ preventScroll: true }); }, [visibleMapEntryPanel]);
  useEffect(() => {
    const ticket = cancelledEntryFocus.current;
    if (!ticket || visibleMapEntryPanel) return;
    cancelledEntryFocus.current = null;
    if (typeof document === 'undefined' || !boundaryActive() || ticket.owner !== boundaryOrigin || ticket.path !== boundaryAddress() || ticket.accountKey !== accountRef.current.accountKey ||
        ticket.generation !== lifetime.current.generation || lifetime.current.busy || navigation.current || choiceCommit.current ||
        mapEntryPanelRef.current || boundaryPanelRef.current || switchOwnedContext(switchRef.current) || selectorCanvas() !== ticket.canvas ||
        !ticket.canvas.isConnected || !ticket.target.isConnected || ticket.target.disabled || ticket.canvas.getAttribute('data-map-tools-open') === 'true' ||
        ticket.canvas.querySelector('button[aria-label="Neuen Eintrag auf der Karte anlegen"]') !== ticket.target ||
        document.querySelector?.('dialog[open], [role="dialog"][aria-modal="true"]')) return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && focused !== ticket.from && focused.isConnected) return;
    ticket.target.focus({ preventScroll: true });
  }, [visibleMapEntryPanel, boundaryOrigin]);
  const journalLocked = locked || navigationPending || mapChoicePending || visibleSwitch;
  const journal = useRevierJournal(selection.view === 'einrichtungen' ? territory : null, boundaryOrigin, Boolean(journalLocked),
    () => navigationOriginCurrent() && canEdit() && !navigation.current && !choiceCommit.current &&
      !switchOwnedContext(switchRef.current) && territoryRef.current === territory && boundaryOwner.current === boundaryOrigin);

  function hasManualInput() {
    return selection.view === 'einrichtungen' && pinRef.current.manualChanged;
  }
  function startManualSighting() {
    if (pinKind !== 'observation' || editingPin || hasManualInput()) return;
    // Capture the minute before the first input can arrive. Keep the session
    // live so this input can merge into the same draft before React renders.
    const next = { ...pinRef.current, date: revierObservationInputTime() };
    pinRef.current = next; setPin(next);
  }
  function onJournalSummary(event) {
    const editor = journalEditor.current;
    if (!editor?.isConnected || event.currentTarget.parentElement !== editor || !canEditPin() || !journal?.current()) {
      event.preventDefault(); return;
    }
    if (!event.defaultPrevented && !editor.open) startManualSighting();
  }
  function onJournalEntryToggle(event) {
    const editor = event.currentTarget;
    if (editor !== event.target || editor !== journalEditor.current || !editor?.isConnected ||
        pinKind !== 'observation' || editingPin || !canEditPin() || !journal?.current() || hasManualInput()) return;
    // Native disclosure can also open without a summary click. A delayed
    // toggle must never replace the captured time or a deliberately blank field.
    if (!editor.open) {
      if (pinRef.current.date) resetPin();
    } else if (!pinRef.current.date) startManualSighting();
  }
  function retainManualInput(event) {
    if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return false;
    if (selection.view === 'planung' && planGuard.current?.()) {
      event?.preventDefault();
      return true;
    }
    if (!hasManualInput()) return false;
    event?.preventDefault();
    if (canEditPin() && journalEditor.current?.isConnected) {
      journalEditor.current.open = true;
      const title = journalEditor.current.querySelector('#revier-pin-title');
      title?.focus({ preventScroll: true });
      if (canEditPin() && title?.isConnected) title.scrollIntoView?.({ block: 'start' });
    }
    return true;
  }

  function pinField(field, value) {
    if (!canEditPin()) return;
    if (mapEntryIssue?.session === currentPinSession && (!mapEntryIssue.fieldName || mapEntryIssue.fieldName === field)) setMapEntryIssue(null);
    const next = { ...pinRef.current, [field]: value };
    if (selection.view === 'einrichtungen') next.manualChanged = true;
    if (field === 'name') next.suggestedName = false;
    if (field === 'type' && next.suggestedName) next.name = facilityNames[value];
    pinRef.current = next; setPin(next);
  }
  function pinInput(field, event) {
    if (!canEditPin()) return;
    pinField(field, event.currentTarget?.value ?? event.target?.value);
  }
  function selectPinKind(event) {
    if (!canEditPin() || editingPin || hasManualInput() || switchOwnedContext(switchRef.current)) return;
    const value = event.currentTarget?.value ?? event.target?.value;
    if (!['facility', 'observation'].includes(value) || value === pinKind) return;
    setPinKind(value);
    if (!visibleMapEntryPanel) return resetPin(freshPin(value));
    // Only the open point owns the other form. It never enters territory data.
    const alternate = mapEntryPanel.alternateDraft;
    const next = alternate?.kind === value ? alternate.pin : freshPin(value, value === 'facility' ? 'hochsitz' : undefined);
    resetPin(next, { kind: pinKind, pin: pinRef.current });
  }
  const nav = <PageMenu title="Mein Revier"><nav className={styles.menuLinks} aria-label="Mein Revier Bereiche">{REVIER_VIEWS.map(([view, label, icon]) => <Link key={view} href={destination(view)} onClick={retainManualInput} shallow scroll={false} prefetch={false} aria-current={selection.view === view ? 'page' : undefined}><AppIcon name={icon} size={20} />{label}</Link>)}</nav></PageMenu>;
  const sourceList = <><p className={styles.status}>{coverage?.description || 'Noch keine geprüften regionalen Meldungsquellen eingerichtet.'} Ein erreichbares Original bestätigt keine vollständige Prüfung aller örtlichen Regeln.</p>
    {feed?.error && <p role="alert" className={`${styles.status} ${styles.error}`}>{feed.error}</p>}
    <ul className={styles.list}>{sources.map(source => {
      const check = feed?.sources?.find(item => item.id === source.id);
      return <li className={styles.source} key={source.id}><AppIcon name={source.kind === 'karte' ? 'compass' : 'law'} size={23} /><div><a href={source.url} target="_blank" rel="noopener noreferrer"><strong>{source.title}</strong></a><p className={styles.muted}>{check ? `${check.status === 'ok' ? 'Quelle abgerufen' : 'Abruf nicht bestätigt'} · ${localDate(check.checkedAt)}` : 'Noch kein aktueller Abruf bestätigt'}</p><p>{check?.message || 'Originalquelle öffnen und den dort angegebenen Geltungsbereich und Zeitraum prüfen.'}</p>{check?.documentCoverage && <p className={styles.muted}>{check.documentCoverage.message}</p>}{check?.documents?.length > 0 && <ul>{check.documents.map(document => <li key={document.url}><a href={document.url} target="_blank" rel="noopener noreferrer">{document.title}</a> · {document.status === 'ok' ? 'Datei abgerufen' : 'Dateiabruf nicht bestätigt'}</li>)}</ul>}</div></li>;
    })}</ul><div className={styles.actions}><button type="button" className={`${styles.button} ${styles.secondary}`} disabled={checking || locked || !sources.length} onClick={checkSources}>{checking ? 'Quellen werden geprüft …' : 'Quellen erneut prüfen'}</button></div></>;

  const pinPositionFields = <div className={styles.row}><label className={styles.field}>Breitengrad<input required type="number" min="-90" max="90" step="any" value={pin.lat} disabled={locked} onChange={event => pinInput('lat', event)} /></label><label className={styles.field}>Längengrad<input required type="number" min="-180" max="180" step="any" value={pin.lon} disabled={locked} onChange={event => pinInput('lon', event)} /></label></div>;
  const kindField = <label className={styles.field}>Eintrag<select value={pinKind} disabled={locked || visibleSwitch || navigationPending || Boolean(editingPin || pin.manualChanged)} onChange={selectPinKind}><option value="facility">Einrichtung</option><option value="observation">Sichtung</option></select></label>;
  const timeField = pinKind === 'observation' && <label className={styles.field}>Beobachtet am<input type="datetime-local" required value={pin.date} disabled={locked} onChange={event => pinInput('date', event)} /></label>;
  const noteField = <label className={styles.field}>Kommentar<textarea maxLength={280} value={pin.note} disabled={locked} onChange={event => pinInput('note', event)} /></label>;
  const mapEntryTitle = pinKind === 'observation' ? 'Sichtung eintragen' : pin.type === 'wildkamera' ? 'Wildkamera setzen' : 'Einrichtung setzen';
  const sharedPinEditor = <section className={styles.card}>
    <div className={visibleMapEntryPanel ? styles.mapTitle : undefined} data-revier-editor-title={visibleMapEntryPanel ? "" : undefined}>
      <h2 id="revier-pin-title" ref={visibleMapEntryPanel ? mapEntryHeading : undefined} tabIndex={-1}>{editingPin ? 'Eintrag bearbeiten' : visibleMapEntryPanel ? mapEntryTitle : 'Einzeichnen und dokumentieren'}</h2>
      {visibleMapEntryPanel && <button type="button" className={`${styles.button} ${styles.secondary}`} aria-label="Karteneintrag schliessen" disabled={locked || navigationPending} onClick={() => closeMapEntryPanel(mapEntryPanel)}>×</button>}
    </div>
    {!visibleMapEntryPanel && <p>Gib die Koordinaten in Dezimalgrad ein. Ohne Koordinaten kannst du den Punkt direkt auf der Karte setzen.</p>}
    {pin.manualChanged && <p role="status">Bitte zuerst den offenen Eintrag übernehmen oder abbrechen.</p>}
    {visibleMapEntryPanel && mapEntryIssue?.session === currentPinSession && <p className={`${styles.status} ${styles.error}`} role="alert">{mapEntryIssue.message}</p>}
    {visibleMapEntryPanel && error && <p className={`${styles.status} ${styles.error}`} role="alert">{error}</p>}
    <form className={styles.form} onSubmit={addPin}>
      {!visibleMapEntryPanel && kindField}
      {pinKind === 'facility' ? <div className={styles.row}>
        <label className={styles.field}>Bezeichnung<input required maxLength={80} value={pin.name} disabled={locked} onChange={event => pinInput('name', event)} /></label>
        <label className={styles.field}>Symbol<select value={pin.type} disabled={locked} onChange={event => pinInput('type', event)}>{Object.entries(facilityNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div> : <div className={visibleMapEntryPanel ? styles.sightingRow : styles.row}>
        <label className={styles.field}>Wildart / Beobachtung<input required maxLength={80} value={pin.species} disabled={locked} onChange={event => pinInput('species', event)} /></label>
        <label className={styles.field}>{visibleMapEntryPanel ? <><span className={styles.screenReader}>Beobachtete </span>Anzahl</> : 'Beobachtete Anzahl'}<input required type="number" min="1" max="10000" step="1" value={pin.count} disabled={locked} onChange={event => pinInput('count', event)} /></label>
      </div>}
      {visibleMapEntryPanel ? <details className={styles.details} onInvalid={event => { if (canEditPin()) event.currentTarget.open = true; }}>
        <summary>Weitere Angaben</summary>
        {timeField}{noteField}{kindField}
        {mapEntryPanel.alternateDraft && <small>Nur der aktuelle Eintrag wird hinzugefügt.</small>}
      </details> : <>{timeField}{pinPositionFields}{noteField}</>}
      <div className={styles.actions}>
        <button type="submit" className={styles.button} disabled={locked || navigationPending}>{visibleMapEntryPanel ? editingPin ? 'Übernehmen' : 'Hinzufügen' : editingPin ? 'Änderung übernehmen' : 'Zum Entwurf hinzufügen'}</button>
        {(editingPin || pin.manualChanged) && !visibleMapEntryPanel && <button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => { if (canEditPin()) finishPinEntry(); }}>Abbrechen</button>}
        {visibleMapEntryPanel && <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={locked || navigationPending} onClick={() => closeMapEntryPanel(mapEntryPanel)}>Abbrechen</button>}
      </div>
    </form>
  </section>;
  const sourceNotes = <details className={`${styles.card} ${styles.details}`}><summary>Quellen und Grenzen</summary><p>Amtliche Meldungsquellen werden zunächst für ausgewählte Regionen eingebunden. Ein technischer Abruf ist keine vollständige rechtliche Inhaltsprüfung. Quellenänderungen sind keine automatisch bestätigten Rechtsänderungen. Eine allgemeine Jagdzeit bestätigt weder persönliche Berechtigung noch sämtliche örtlichen Bedingungen.</p><ul><li><a href="https://developers.google.com/maps/documentation/earth/import-data" target="_blank" rel="noopener noreferrer">Google Earth: eigene Geodaten importieren</a></li><li><a href="https://developers.google.com/kml/documentation/kmlreference" target="_blank" rel="noopener noreferrer">KML: Sichtbarkeit und Grenzdarstellung</a></li><li><a href="https://support.google.com/earth/answer/6327779" target="_blank" rel="noopener noreferrer">Google Earth: Aufnahmezeit der Bilder</a></li></ul><p>Google-Earth-Bilder sind keine Livebilder. Der Dateiaustausch ist kein automatischer Abgleich deiner Earth-Projekte. An Google Earth gibst du die Revierdaten durch deinen ausdrücklichen Export und Import weiter. Auf der Revierkarte aktualisiert Jagdlatein die Wetterprognose standardmässig automatisch, sofern du die Automatik auf diesem Gerät nicht ausgeschaltet hast und der Gerätespeicher verfügbar ist. Der gerundete Mittelpunkt des geöffneten Reviers wird über Jagdlateins Server an MET Norway übermittelt. Die Automatik läuft nur in der sichtbaren, verbundenen App und beachtet die Wartezeiten des Wetterdienstes. Du kannst sie unter «Wind & Wetter» jederzeit ausschalten; ein einzelner Abruf bleibt möglich.</p></details>;
  return <LearningToolLayout title="Mein Revier" description="Dein persönlicher Revierbereich mit Karte, Einträgen, amtlichen Quellen und Wissen." icon="compass" headingOnly hideCommunity robots="noindex,nofollow" className={`${styles.page}${mapMode ? ` ${styles.mapPage}` : ''}`}>
    <div ref={heading} tabIndex={-1} hidden={selection.view === 'auswahl' && !territory} className={mapMode ? styles.mapHeading : undefined} style={mapMode ? selectionPanelStyle : undefined} data-revier-selection-header={mapMode && territory ? '' : undefined}>
      <section className={styles.hero} data-journal-header={journal ? "" : undefined} aria-label="Revierübersicht"><p className={styles.eyebrow}>Jagdlatein · Mein Revier</p><h2>{territory?.name || 'Dein Gebiet. Dein Überblick.'}</h2><p>{details ? `${details.country.name} · ${details.region.name}` : 'Revier wählen, eigene Einträge festhalten und passende Originalquellen und Lerninhalte öffnen.'}</p>
        {settings.territories.length > 0 && <label>Revier<select aria-label="Revier auswählen" value={territory?.id || ''} disabled={locked || !selection.ready || selection.invalid || navigationPending} onChange={selectTerritory}><option value="" disabled>Revier wählen</option>{settings.territories.map(item => <option key={item.id} value={item.id}>{revierChoiceLabel(item, settings.territories)}</option>)}<option value={CHOOSE_REVIER_VALUE}>Anderes Revier wählen</option><option value={ADD_REVIER_VALUE} disabled={settings.territories.length >= 10}>＋ Weiteres Revier</option></select></label>}
        {visibleSwitch && <div className={styles.switchPrompt} role="group" aria-label="Offene Eingaben vor Revierwechsel" data-revier-switch-confirm=""><p><strong>{switchRequest.choosing ? 'Anderes Revier wählen?' : switchRequest.adding ? 'Weiteres Revier einrichten?' : `Zu ${revierChoiceLabel(settings.territories.find(item => item.id === switchRequest.target), settings.territories) || 'deinem gewählten Revier'} wechseln?`}</strong> Offene Eingaben wurden noch nicht übernommen. Bereits übernommene Entwürfe bleiben erhalten.</p><button type="button" disabled={locked || navigationPending} onClick={() => confirmTerritorySwitch(switchRequest)}>Offene Eingaben verwerfen und wechseln</button><button type="button" disabled={locked || navigationPending} onClick={() => cancelTerritorySwitch(switchRequest)}>Hier bleiben</button></div>}
        {territory && !journal && <div className={styles.stats}>
          <Link href={destination('karte')} onClick={retainManualInput} shallow scroll={false}><strong>{territory.boundary ? '1' : '–'}</strong><span>Reviergrenze</span></Link>
          <Link href={destination('einrichtungen')} onClick={retainManualInput} shallow scroll={false}><strong>{territory.facilities.length}</strong><span>Einrichtungen</span></Link>
          <Link href={destination('einrichtungen')} onClick={retainManualInput} shallow scroll={false}><strong>{territory.observations.length}</strong><span>Sichtungen</span></Link>
        </div>}
      </section>
    </div>
    {nav}
    <div className={mapMode ? styles.mapNotices : undefined} style={mapMode ? { '--revier-selection-header-height': `${selectionHeaderHeight}px` } : undefined}>
    {error && <p role="alert" className={`${styles.status} ${styles.error}`}>{error}</p>}
    {noticeState.undoMove?.origin === boundaryOrigin ? <div role="status">
      <span className={styles.screenReader}>{notice}</span>
      <button type="button" className={styles.undoMove} disabled={locked || mapChoicePending} onClick={undoMapMove} title="Verschiebung rückgängig machen">Rückgängig</button>
    </div> : notice && !noticeState.undoMove && <div role="status" className={`${styles.status} ${styles.good} ${styles.feedback}${mapMode ? ` ${styles.mapFeedback}` : ''}`}><span className={mapMode ? styles.screenReader : undefined}>{notice}</span><button type="button" className={styles.noticeDismiss} aria-label="Hinweis schliessen" title={notice} onClick={event => { if (!live() || noticeRef.current !== noticeState || boundaryAddress() !== boundaryPath) return; const restore = document.activeElement === event.currentTarget; setNotice(""); if (restore) heading.current?.focus({ preventScroll: true }); }}>{mapMode ? <MapActionIcon saved={!dirty && notice === 'Dein Revier ist im Konto gespeichert.'} info={dirty || notice !== 'Dein Revier ist im Konto gespeichert.'} /> : '×'}</button></div>}
    {dirty && (mapMode ? <button type="button" className={styles.mapSave} aria-label="Im Konto speichern" title={busy ? 'Wird gespeichert …' : 'Änderungen speichern'} aria-busy={busy} disabled={locked || mapChoicePending} onClick={() => { if (!locked && canUseMapDraft()) void save(); }}><MapActionIcon /><span className={styles.screenReader}>Ungespeicherter Entwurf · {busy ? 'Wird gespeichert …' : 'Im Konto speichern'}</span></button> : <div className={`${styles.status} ${styles.saveBar}`}><div><strong>Ungespeicherter Entwurf</strong><p>Änderungen erst nach bestätigtem Speichern dauerhaft sichern.</p></div><button type="button" className={styles.button} disabled={locked} onClick={save}>{busy ? 'Wird gespeichert …' : 'Im Konto speichern'}</button></div>)}
    </div>
    {account.phase === 'loading' ? <p role="status">Dein Revierbereich wird geladen …</p> : account.phase !== 'ready' ? <section className={styles.card}><h2>Dein Revierbereich</h2><p>Deine Revierdaten wurden noch nicht geladen. Eine leere Ansicht bestätigt keine Löschung und keine Speicherung.</p><div className={styles.actions}><button type="button" className={styles.button} onClick={() => load()}>Erneut laden</button>{account.phase === 'signed-out' && <Link className={`${styles.button} ${styles.secondary}`} href="/login?next=%2Fmein-revier">Anmelden</Link>}</div></section> : !selection.ready ? <p role="status">Die Ansicht wird vorbereitet …</p> : selection.invalid ? <section className={styles.card}><h2>Auswahl prüfen</h2><p>Diese Ansicht oder dieses Revier ist in deinem Konto nicht verfügbar.</p><Link className={styles.button} href="/mein-revier" shallow>Zur Revierkarte</Link></section> : <>
      {selection.view === 'auswahl' && <aside className={styles.territoryChoice} style={selectionPanelStyle} data-revier-choice-page="" aria-label="Revier wählen"><RevierTerritoryChoice territory={territory} territories={settings.territories} accountKey={account.accountKey} scopeKey={origin} routePath={router.asPath} disabled={locked || (mapChoicePending && choiceCommit.current?.accepted === true)} isCurrent={territoryChoiceCurrent} onChoose={chooseOfficialTerritory} onSelectOwn={chooseExistingFromPreview} onCancel={() => { if (territoryChoiceCurrent() && !navigation.current) return navigate('karte', territory?.id ?? null); return false; }} onCreate={openOwnTerritory} onSessionInvalid={message => { if (territoryChoiceCurrent()) invalidateAccount(message); }} /></aside>}
      {selection.view !== 'auswahl' && (!territory || selection.view === 'einrichten') && <section className={styles.card}><h2>{territory ? 'Weiteres Revier' : 'Revier einrichten'}</h2><p>Deine Revierregion ist unabhängig von deinem Prüfungsziel. Eigene Gebiete sind in allen Kantonen und Bundesländern auswählbar; geprüfte amtliche Daten stehen bislang nur teilweise bereit.</p><form className={styles.form} onSubmit={addTerritory}>
        <label className={styles.field}>Reviername<input value={newArea.name} maxLength={80} required disabled={locked} onChange={event => { if (canEdit()) { const next = { ...areaRef.current, name: event.target.value }; areaRef.current = next; setNewArea(next); } }} placeholder="Zum Beispiel Waldrevier" /></label>
        <div className={styles.row}><label className={styles.field}>Land<select required value={newArea.country} disabled={locked} onChange={event => { if (canEdit()) { const next = { ...areaRef.current, country: event.target.value, region: '' }; areaRef.current = next; setNewArea(next); } }}><option value="">Land wählen</option>{examCountries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label className={styles.field}>{selectedCountry?.regionLabel || 'Kanton / Bundesland'}<select required value={newArea.region} disabled={locked || !selectedCountry} onChange={event => { if (canEdit()) { const next = { ...areaRef.current, region: event.target.value }; areaRef.current = next; setNewArea(next); } }}><option value="">Region wählen</option>{selectedCountry?.regions.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label></div>
        <button className={styles.button} disabled={locked || settings.territories.length >= 10} type="submit">Revier zum Entwurf hinzufügen</button>
      </form></section>}
      {territory && selection.view === 'uebersicht' && <><section className={styles.card}><h2>Dein nächster Schritt</h2><p>Reviergrenze aus Google Earth übernehmen, Einrichtungen und Sichtungen festhalten oder passendes Jagdwissen öffnen.</p><div className={styles.actions}><Link className={styles.button} href={destination('karte')} shallow scroll={false}>Revierkarte</Link><Link className={`${styles.button} ${styles.secondary}`} href={destination('wissen')} shallow scroll={false}>Passendes Wissen</Link></div></section></>}
      {territory && selection.view === 'uebersicht' && <RevierWeather territory={territory} accountKey={account.accountKey} isCurrent={live} />}
      {territory && selection.view === 'uebersicht' && <details className={`${styles.card} ${styles.details}`}><summary>Amtliche Meldungen</summary>{sourceList}</details>}
      {territory && selection.view === 'planung' && <><RevierPlanning planGuard={planGuard} onSaveAccount={save} disabled={locked || navigationPending || mapChoicePending} territory={territory} accountKey={account.accountKey} isCurrent={() => navigationOriginCurrent() && !lifetime.current.busy && !navigation.current && !choiceCommit.current} savedPlans={territory.plans || []} onSavePlan={plan => changeTerritory(current => ({ ...current, plans: [...(current.plans || []).filter(item => item.id !== plan.id), plan] }))} onRemovePlan={planId => changeTerritory(current => ({ ...current, plans: (current.plans || []).filter(item => item.id !== planId) }))} /><RevierWeather territory={territory} accountKey={account.accountKey} isCurrent={live} /></>}
      {selection.view === 'gruppe' && <section className={styles.card}><RevierTeam key={origin} accountKey={account.accountKey} personalSettings={settings} routePath={router.asPath} isCurrent={groupOriginCurrent} /></section>}
      {territory && selection.view === 'karte' && <><RevierMapCanvas autoOpenConfiguredMap={true} showAllAvailableBoundaries={false} autoLocateGranted={router.query.revier === undefined} selectionHeaderHeight={selectionHeaderHeight} territory={territory} territories={mapTerritories.current.value} accountKey={account.accountKey} scopeKey={origin} routePath={router.asPath} disabled={locked || mapChoicePending} externalPanelOpen={visibleBoundaryPanel || visibleMapEntryPanel} isCurrent={live} observationSpeciesMatcher={matchObservationSpecies} isObservationSpeciesCurrent={observationSpeciesCurrent} isCoordinateCopyCurrent={coordinateCopyCurrent} onInspectFacility={inspectFacility} onDayView={view => { if (['planung', 'gruppe', 'einrichtungen'].includes(view) && boundaryActive() && !mapEntryPanelRef.current && !boundaryPanelRef.current) return navigate(view, territory.id); }} onCreateAt={prepareMapEntry} onMoveEntry={moveMapEntry} onEditFacility={record => editPin('facility', record)} onRemoveFacility={record => removePin('facility', record)} onEditObservation={record => editPin('observation', record)} onRemoveObservation={record => removePin('observation', record)} onSketchBoundary={previewSketchBoundary} onInfo={() => navigate('uebersicht')} onBoundary={openBoundaryTools} onSelectTerritory={chooseMapTerritory} onChooseTerritory={chooseOfficialTerritory} onSessionInvalid={message => { if (live()) invalidateAccount(message); }} />{visibleMapEntryPanel && <aside className={`${styles.boundaryTools} ${styles.mapEntryPanel}`} data-map-entry-panel="" data-revier-editor="" style={selectionPanelStyle} aria-label="Eintrag auf der Karte" onKeyDown={event => cancelMapEntryByKey(event, mapEntryPanel)}>{sharedPinEditor}</aside>}<details ref={boundaryTools} data-revier-editor="" className={styles.boundaryTools} style={selectionPanelStyle} open={visibleBoundaryPanel} onToggle={event => { if (!boundaryActive() || event.currentTarget !== boundaryTools.current || event.target && event.target !== event.currentTarget) return; if (event.currentTarget.open) { if (!visibleBoundaryPanel) event.currentTarget.open = false; } else closeBoundaryTools(boundaryPanel); }}><summary>Reviergrenze und Import</summary><section className={styles.card}><div className={styles.mapTitle} data-revier-editor-title=""><h2 ref={boundaryHeading} tabIndex={-1}>Reviergrenze verwalten</h2><button type="button" className={`${styles.button} ${styles.secondary}`} aria-label="Grenzverwaltung schliessen" onClick={() => closeBoundaryTools(boundaryPanel)}>×</button></div>
        <RevierBoundaryNotice source={territory.boundarySource} /><p className={styles.muted}>Einzeichnungen begründen keine Jagd- oder Zutrittsberechtigung. Amtliche Grenzen und örtliche Sonderregelungen separat prüfen.</p>{visibleBoundaryPanel && error && <p className={`${styles.status} ${styles.error}`} role="alert">{error}</p>}
        {importPreview?.panel === boundaryPanel && (() => { const summary = summarizeRevierImport(territory, importPreview.imported); return <section className={styles.status} aria-label="Importvorschau"><h3 ref={importPreviewHeading} tabIndex={-1}>{importPreview.kind === 'sketch' ? 'Grenzskizze prüfen' : 'Importvorschau'}</h3><p>{importPreview.name}</p>{importPreview.kind === 'shape' && <p>Eigene Grenze · Nach der Übernahme die Lage auf der Karte prüfen und erst dann speichern.</p>}{(importPreview.kind === 'sketch' || importPreview.kind === 'shape') && <SketchPreview boundary={importPreview.imported.boundary} />}<RevierBoundaryNotice source={importPreview.imported.boundarySource} /><p>{summary.additions} neue Einträge · {summary.unchanged} unverändert · {summary.conflicts} abweichende vorhandene Einträge.</p><p>{importPreview.imported.boundary ? importPreview.kind === 'sketch' ? 'Deine Skizze wird mit der Übernahme zum neuen Grenzentwurf.' : 'Die Grenze aus der Datei wird mit der Übernahme zum neuen Grenzentwurf.' : 'Die bestehende Reviergrenze bleibt erhalten.'} Nicht in der Datei enthaltene Einträge bleiben erhalten. Beim Ersetzen durch eine andere Einrichtungsart entfällt der zugehörige Kontrollvermerk.</p><div className={styles.actions}><button type="button" className={styles.button} disabled={locked} onClick={() => applyImport(false)}>Import übernehmen · vorhandene Einträge behalten</button>{summary.conflicts > 0 && <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={locked} onClick={() => applyImport(true)}>Import übernehmen · geänderte Einträge ersetzen</button>}<button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => { if (canEdit() && boundaryPanelActive(boundaryPanel) && importPreviewRef.current === importPreview) { importPreviewRef.current = null; setImportPreview(null); lifetime.current.importTicket++; } }}>Verwerfen</button></div></section>; })()}
        <RevierBoundaryPicker territory={territory} accountKey={account.accountKey} onSelect={previewOfficialBoundary} disabled={locked} isCurrent={() => boundaryPanelActive(boundaryPanel)} />
        <label className={styles.field}>KML / GeoJSON{shapeEnabled && ' / Shape-ZIP'}<input type="file" accept={shapeEnabled ? '.kml,.geojson,.json,.zip' : '.kml,.geojson,.json'} disabled={locked} onChange={importFile} /></label>
        {shapeEnabled && <p className={styles.muted}>Shape-ZIP bis 1 MiB mit einem einzelnen Polygon (SHP bis 256 KiB und passende PRJ). Bis 8’192 Punkte. WKT1 mit WGS 84, UTM 32N/33N (ETRS89 oder WGS 84) oder ESRI Web Mercator. Nur der Umriss wird lokal eingelesen. {territory.region === 'BW' && <a href={BW_EXPORT} target="_blank" rel="noopener noreferrer">Eigene Grenze im Wildtierportal exportieren (PDF)</a>}</p>}
        <p className={styles.muted}>KML bis 1 MiB, GeoJSON bis 256 KiB. Polygone mit Innenlöchern und getrennten Teilflächen. Begrenzte Dateigrösse und Komplexität. Eigene Jagdlatein-KML kann auch Einrichtungen und Sichtungen enthalten. KMZ bitte zuvor in Google Earth als KML exportieren.</p>

        <div className={styles.actions}><button type="button" className={styles.button} onClick={exportKml} disabled={!territory.boundary && !territory.facilities.length && !territory.observations.length}><AppIcon name="download" size={18} />Für Google Earth exportieren</button><a className={`${styles.button} ${styles.secondary}`} href="https://earth.google.com/web/" target="_blank" rel="noopener noreferrer">Google Earth öffnen</a></div><p>In Google Earth die KML in ein gespeichertes Projekt importieren und die Revierebene eingeschaltet lassen. Die Grenzlinie ist im Export standardmässig sichtbar und kräftig hervorgehoben. Google Earth verwaltet seine eigenen Sichtbarkeitseinstellungen. Änderungen dort werden erst durch erneuten Import in Jagdlatein übernommen. Termine werden separat als Planungs- oder Kalenderdateien gesichert.</p>
      </section><section className={styles.card}><h2>Amtliche Reviergrenzen</h2><p>{coverage?.boundary?.description || 'Für diese Region sind noch keine amtlichen Reviergrenzen in Jagdlatein eingebunden. Eigene Einzeichnungen bleiben als solche gekennzeichnet.'}</p><p>Eine flächendeckende amtliche DACH-Revierkarte ist noch nicht verfügbar.</p></section>{sourceNotes}</details></>}
      {territory && selection.view === 'einrichtungen' && <section className={styles.journal} aria-labelledby="journal-title">
        <div className={styles.journalTitle}>
          <h2 id="journal-title">Reviertagebuch</h2>
          <Link href={destination('karte')} onClick={retainManualInput} shallow scroll={false}><AppIcon name="compass" size={18} /> Karte</Link>
        </div>
        <details className={styles.manualEntry} ref={journalEditor} key={territory.id} onToggle={onJournalEntryToggle}>
          <summary aria-disabled={journalLocked} onClick={onJournalSummary}>{pin.manualChanged ? 'Offenen Eintrag fortsetzen' : editingPin ? 'Eintrag bearbeiten' : 'Mit Koordinaten eintragen'}</summary>
          {sharedPinEditor}
        </details>
        {journal.controls}
        {!territory.facilities.length && !territory.observations.length &&
          <p>Noch keine eigenen Einträge vorhanden. Tippe auf der Karte auf «Neu», um eine Einrichtung oder Sichtung zu markieren.</p>}
        <ul className={styles.list} aria-label="Einrichtungen und Sichtungen">
          {journal.rows.map(({ kind, record: entry }) => {
            const facility = kind === 'facility';
            const label = facility ? entry.name : entry.species;
            return <li key={`${kind}-${entry.id}`} className={styles.journalRow}>
              <div className={styles.itemTitle}>
                <AppIcon name={facility ? getRevierFacilityIcon(entry.type) : 'eye'} size={22} />
                {facility ? entry.name : <><RevierObservationSpeciesLabel label={entry.species}
                  portrait={matchObservationSpecies(entry.species)}
                  isCurrent={() => journal.current() && observationSpeciesCurrent(entry) && !hasManualInput()} />{` · ${entry.count}`}</>}
              </div>
              {facility ? entry.name !== facilityNames[entry.type] && <span className={styles.muted}>{facilityNames[entry.type]}</span>
                : <time className={styles.muted} dateTime={entry.observedAt}>{localDate(entry.observedAt)}</time>}
              {entry.note && <p>{entry.note}</p>}
              {facility && entry.inspection?.note && <p className={styles.inspectionNote} data-journal-inspection="" data-usage-private="">
                <strong>Kontrollnotiz{entry.inspection.checked && <> · <time dateTime={entry.inspection.checked}>{dayLabel(entry.inspection.checked)}</time></>}</strong>
                <bdi>{entry.inspection.note}</bdi>
              </p>}
              <div className={styles.rowTools}>
                <button type="button" className={styles.journalEdit} disabled={journalLocked}
                  aria-label={`${label} bearbeiten`} onClick={() => { if (journal.current() && !retainManualInput()) editPin(kind, entry); }}>Bearbeiten</button>
                <details><summary>Ort &amp; Optionen</summary>
                  <p className={styles.muted}>Breite, Länge: {entry.position[1]}, {entry.position[0]}</p>
                  <RevierCoordinateCopy record={entry} scopeKey={boundaryOrigin} showCoordinates={false}
                    disabled={journalLocked} isCurrent={() => journal.current() && coordinateCopyCurrent(kind, entry)}
                    buttonClassName={`${styles.button} ${styles.secondary}`} actionsClassName={styles.actions} textClassName={styles.muted} />
                  <button className={`${styles.button} ${styles.danger}`} type="button" disabled={journalLocked}
                    onClick={() => { if (journal.current() && !(editingPin === entry.id && pinKind === kind && retainManualInput())) removePin(kind, entry); }}>Aus Entwurf entfernen</button>
                </details>
              </div>
            </li>;
          })}
        </ul>
        {territory.observations.length > 0 && <div className={styles.journalExport}>
          <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={journalLocked}
            onClick={exportObservations}><AppIcon name="download" size={18} />Sichtungen herunterladen</button>
          <p className={styles.muted}>Die CSV enthält alle Sichtungen dieses Reviers, auch ausgeblendete. Sie enthält Art, Anzahl, UTC-Zeit, genaue Orte und Notizen. Formelähnliche Texte sind mit «Text: » markiert.</p>
        </div>}
        <p className={styles.muted}>Sichtungen sind eigene Beobachtungen, keine gesicherte Bestandszählung. Ein Einrichtungseintrag bestätigt keinen sicheren baulichen Zustand.</p>
      </section>}
      {territory && selection.view === 'wissen' && <section className={styles.card}><h2>Wissen für dein Revier</h2><p>Deine Revierregion führt zum passenden regionalen Recht. Gemeinsames Naturwissen bleibt länderübergreifend verknüpft.</p><div className={styles.learning}>{[
        [examProfileLawHref(territory), 'Recht', `${details?.region.name} · regionale Originalquellen`, 'law'],
        ['/lernen/wildjahr', 'Wildjahr', 'Arten und Jahresverlauf', 'calendar'], ['/wildkunde', 'Wildarten', 'Merkmale und Biologie', 'deer'],
        ['/lernen/wissen-fuers-revier', 'Revierwissen', 'Forschung verständlich einordnen', 'tree'], ['/lernen/wildbret-fallwerkstatt', 'Wildbret', 'Hygiene und Fallübungen', 'health'],
        ['/lernen/jagdhunde', 'Jagdhunde', 'Aufgaben und Ausbildung', 'paw'], ['/lernen/tierstimmen', 'Tierstimmen', 'Originalaufnahmen vergleichen', 'sound'],
        ['/lernen/lebensraum-werkstatt', 'Lebensräume', 'Zusammenhänge im Revier', 'leaf'],
      ].map(([href, title, text, icon]) => <Link href={href} prefetch={false} key={href}><AppIcon name={icon} size={27} /><span><strong>{title}</strong><span>{text}</span></span></Link>)}</div></section>}
      {selection.view === 'einrichten' && <><section className={styles.card}><h2>Benachrichtigungen</h2><p>Freiwillige Auswahl für deine eigenen Revierregionen und die mit dir geteilten Gruppenreviere. Deine Zustimmung gilt für beide. Nach einem Gruppenaustritt enden Hinweise für Regionen, die nur zu dieser Gruppe gehören. Eigene Einrichtungen und Sichtungen werden nicht als öffentliche Meldungen verteilt.</p><div className={styles.form}>{[['email', 'E-Mail'], ['push', 'App-Benachrichtigungen']].map(([channel, label]) => <label key={channel} className={styles.check}><input type="checkbox" checked={settings.channels[channel]} disabled={locked} onChange={event => change(current => ({ ...current, channels: { ...current.channels, [channel]: event.target.checked } }))} /><span><strong>{label}</strong><br />Änderungshinweise zu den eingebundenen amtlichen Quellen.</span></label>)}</div><p className={styles.status}>{account.delivery?.message || 'Der automatische Versand ist noch nicht bestätigt. Eine Auswahl allein aktiviert keine Zustellung.'}</p><p><Link href="/konto">Geräteberechtigung für Push im Konto prüfen</Link></p></section>{territory && <section className={styles.card}><h2>Revier verwalten</h2><label className={styles.field}>Reviername<input maxLength={80} value={territory.name} disabled={locked} onChange={event => changeTerritory(current => ({ ...current, name: event.target.value }))} /></label><div className={styles.actions}><button className={`${styles.button} ${styles.secondary}`} disabled={locked} onClick={() => change(current => ({ ...current, activeId: territory.id }))} type="button">Als Startrevier vormerken</button><button className={`${styles.button} ${styles.danger}`} disabled={locked} type="button" onClick={() => {
          if (change(current => ({ ...current, territories: current.territories.filter(item => item.id !== territory.id), activeId: current.activeId === territory.id ? null : current.activeId }))) navigate('einrichten', null);
        }}>Revier aus Entwurf entfernen</button></div><p className={styles.muted}>Entfernen wird erst mit «Im Konto speichern» dauerhaft übernommen. Vorher bei Bedarf deine KML exportieren.</p></section>}</>}
    </>}
    {!mapMode && sourceNotes}
  </LearningToolLayout>;
}

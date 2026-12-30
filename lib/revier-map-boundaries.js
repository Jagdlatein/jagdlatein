import { AARGAU_2019 } from './revier-swiss-numbers';
import { ZURICH, ZURICH_OVERVIEW, matchesZurichEntry } from './revier-zurich-catalogue';
import { recognizeRegionalMap } from './revier-regional-pages';
import { regionalSource } from './revier-regional-sources';
// Pure, bounded catalogue projection/validation. No provider URL, request,
// browser state, account lookup, persistence or territory adoption lives here.
import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';
import { recognizeKaerntenMapDataset } from './revier-kaernten-map-pages';
import { normalizeExamProfile } from './exam-profile';
import { getRevierBoundarySource } from './revier-boundary-sources';
import { getSolothurnBoundaryKind } from './revier-solothurn-catalogue';
import { getAargauBoundaryKind } from './revier-aargau-catalogue';
import { getStGallenBoundaryKind, getStGallenBoundaryCategory } from './revier-stgallen-catalogue';
import { normalizeRevierBoundarySource, isRevierBoundaryFeatureId } from './revier-provenance';
import { HESSEN_GG_BOUNDARY_SOURCE_ID, HESSEN_GG_CATALOGUE, getHessenGrossGerauEntry } from './revier-hessen-catalogue';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, CHEMNITZ_CATALOGUE, getChemnitzBoundaryEntry } from './revier-chemnitz-catalogue';
import { BERN_BOUNDARY_SOURCE_ID, BERN_CATALOGUE, BERN_SNAPSHOT_FETCHED_AT, getBernBoundaryEntry, getBernBoundaryStatus } from './revier-bern-catalogue';
import { createRevierGeometryBudget, validateRevierGeometry, revierGeometryInfo } from './revier-geometry';
import { REVIER_MAP_BOUNDARY_LIMITS, getRevierMapBoundaryLimits } from './revier-boundary-limits';
export { REVIER_MAP_BOUNDARY_LIMITS } from './revier-boundary-limits';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT_RESERVE = '00000000-0000-4000-8000-000000000000';
const ROOT_KEYS = ['available', 'mode', 'source', 'fetchedAt', 'completeness', 'entries', 'message'];
const COUNT_KEYS = ['numberMatched', 'numberReturned', 'featureCount', 'complete', 'territories', 'protectedAreas', 'ready', 'unsupported'];
const ENTRY_KEYS = ['id', 'name', 'kind', 'status', 'message', 'boundary', 'boundarySource'];
const ABSENT_MESSAGE = 'Für diese Region sind noch keine amtlichen Reviergeometrien eingebunden. Eigene KML- oder GeoJSON-Dateien können importiert werden.';
const MAP_MESSAGE = 'Vollständiger datierter Quelldatensatz als Kartenebene. Nicht unterstützte Geometrien bleiben ohne Form; Banngebiete sind keine Jagdreviere. Keine vollständige DACH-Abdeckung und keine Bestätigung aktueller Reviergrenzen oder einer Jagdberechtigung.';
const SO_MESSAGE = 'Vollständige veröffentlichte Revierebene als Kartenebene. Als Schongebiet bezeichnete Originalobjekte sind keine übernehmbaren Jagdreviere; ihre genaue örtliche Regelung ist gesondert zu prüfen. Nicht unterstützte Geometrien bleiben ohne Form. Keine vollständige Kantonsabdeckung und keine Bestätigung aktueller Reviergrenzen oder einer Jagdberechtigung.';
const AG_MESSAGE = 'Amtliche Aargauer Ebene für die Pachtperiode 2019–2026. Für 2027–2034 gelten geänderte Grenzen. Klingnauer Stausee und Flachsee sind gesonderte Schonreviere und nicht als normales Jagdrevier übernehmbar. Die örtlichen Regeln bleiben gesondert zu prüfen. Keine Bestätigung heutiger Rechtsgrenzen oder einer Jagdberechtigung.';
const SG_MESSAGE = 'Datierte St. Galler Archivebene mit Jagdgebieten und getrennt bezeichneten weiteren Gebieten. Lagegenauigkeit laut Quelle 10–25 m. Das Produktprofil nennt 2016–2024; heutige Pachtgrenzen sind nicht bestätigt. Informative Darstellung ohne Rechtswirkung und keine Bestätigung einer Jagdberechtigung.';
const CHEMNITZ_MESSAGE = 'Datierte Chemnitzer Teilabdeckung mit 19 originalen Jagdbezirksflächen und der getrennten Referenzfläche «Chemnitz Zentrum». Für die Referenz ist keine Revier- oder Schutzgebietskategorie belegt; keine Übernahme als eigenes Revier. Nicht unterstützte Originalgeometrien bleiben ohne Form. Metadatenstand 17. September 2026, keine Bestätigung heutiger Rechtsgrenzen, der Bejagbarkeit jeder Teilfläche oder einer Jagdberechtigung.';
const BERN_MESSAGE = '17 amtliche Wildräume zur grossräumigen Wildbewirtschaftung im Patentkanton Bern, keine privaten Pachtreviere. Diese Ebene weist keine Schutzgebietsregeln aus; überlagernde Schutzgebiete und örtliche Regeln gesondert prüfen. Nicht als eigenes Jagdrevier übernehmbar. Nachführung 1. Januar 2026; eine nicht vollständig unterstützte Originalgeometrie bleibt ohne Form. Ohne Rechtswirkung und ohne Bestätigung einer Jagdberechtigung.';
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value, maximum) => typeof value === 'string' && value.length > 0 && value === value.trim() && value.length <= maximum && !/[\u0000-\u001f\u007f]/.test(value);
const sameSource = (value, source) => source && exact(value, Object.keys(source)) && Object.keys(source).every(key => value[key] === source[key]);
function timestamp(value, source) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value && value.slice(0, 10) >= source.datasetDate;
}

function normalized(value, profile, accountKey) {
  const authenticated = accountKey !== undefined;
  const source = getRevierBoundarySource(profile?.country, profile?.region);
  // Never feed unbranded K through a generic whole-JSON/geometry pass.
  if (source?.id === KAERNTEN_SOURCE.id) return null;
  const chemnitz = source?.id === CHEMNITZ_BOUNDARY_SOURCE_ID;
  const bern = source?.id === BERN_BOUNDARY_SOURCE_ID, zurich = source?.id === ZURICH, references = chemnitz || bern || zurich;
  const limits = getRevierMapBoundaryLimits(source?.id);
  if (!normalizeExamProfile(profile) || !exact(value, authenticated ? [...ROOT_KEYS, 'accountKey'] : ROOT_KEYS) ||
      value.mode !== 'map' || typeof value.available !== 'boolean' || !text(value.message, 1000) ||
      authenticated && (!UUID.test(accountKey || '') || value.accountKey !== accountKey) ||
      !Array.isArray(value.entries) || value.entries.length > limits.features) return null;
  // Reserve the exact additional accountKey field even before the existing API
  // appends it; the entire decoded authenticated response must fit eight MiB.
  // The server separately bounds its actual, optionally gzip-coded wire body.
  const measured = authenticated ? value : { ...value, accountKey: ACCOUNT_RESERVE };
  if (new TextEncoder().encode(JSON.stringify(measured)).length > limits.bytes) return null;
  if (!value.available) {
    if (source || value.source !== null || value.fetchedAt !== null || value.completeness !== null || value.entries.length !== 0) return null;
    return Object.freeze({ ...value, entries: Object.freeze([]) });
  }
  if (!sameSource(value.source, source) || !timestamp(value.fetchedAt, source) || bern && value.fetchedAt !== BERN_SNAPSHOT_FETCHED_AT || !exact(value.completeness, references ? [...COUNT_KEYS, 'referenceAreas'] : COUNT_KEYS)) return null;
  const counts = value.completeness, total = value.entries.length;
  if (!total || source.id === HESSEN_GG_BOUNDARY_SOURCE_ID && total !== HESSEN_GG_CATALOGUE.length || chemnitz && total !== CHEMNITZ_CATALOGUE.length || bern && total !== BERN_CATALOGUE.length || counts.complete !== true || counts.numberMatched !== total || counts.featureCount !== total ||
      counts.numberReturned !== null && counts.numberReturned !== total ||
      source.region !== 'ZH' && counts.numberReturned !== total ||
      ['territories', 'protectedAreas', 'ready', 'unsupported', ...(references ? ['referenceAreas'] : [])].some(key => !Number.isSafeInteger(counts[key]) || counts[key] < 0 || counts[key] > total)) return null;
  const ids = new Set(), budget = createRevierGeometryBudget(limits.operations);
  let positions = 0;
  const entries = value.entries.map(entry => {
    const he = source.id === HESSEN_GG_BOUNDARY_SOURCE_ID;
    const keys = he ? [...ENTRY_KEYS, 'districtNumber', 'category'] : source.id === 'de-nw-wesel-jagdbezirke-20261124' ? [...ENTRY_KEYS, 'districtNumber'] : source.id === 'ch-sg-jagdreviere-20240819' ? [...ENTRY_KEYS, 'category'] : ENTRY_KEYS;
    const local = he ? getHessenGrossGerauEntry(entry?.id, entry?.name) : null;
    const chemnitzEntry = chemnitz ? getChemnitzBoundaryEntry(entry?.id, entry?.name) : null;
    const bernEntry = bern ? getBernBoundaryEntry(entry?.id, entry?.name) : null;
    if (!exact(entry, keys) || !isRevierBoundaryFeatureId(source.id, entry.id) || ids.has(entry.id) ||
        !text(entry.name, 160) || !text(entry.message, 1000) || !['ready', 'unsupported'].includes(entry.status) ||
        !['territory', 'federal-ban', 'cantonal-ban', 'special-area', ...(references ? ['reference-area'] : [])].includes(entry.kind) ||
        (zurich ? !matchesZurichEntry(entry) : bern ? !bernEntry || entry.kind !== bernEntry.kind || entry.status !== getBernBoundaryStatus(entry.id, entry.name) : chemnitz ? !chemnitzEntry || entry.kind !== chemnitzEntry.kind : source.id === 'ch-sg-jagdreviere-20240819' ? entry.kind !== getStGallenBoundaryKind(entry.id, entry.name) || entry.category !== getStGallenBoundaryCategory(entry.id, entry.name) : source.id === 'ch-ag-jagdreviere-20190101' ? entry.kind !== getAargauBoundaryKind(entry.id, entry.name) : source.id === 'ch-so-jagdreviere-20230301' ?
          entry.kind !== getSolothurnBoundaryKind(entry.id, entry.name) :
          entry.kind === 'special-area' || source.region !== 'LU' && entry.kind !== 'territory') ||
        Object.hasOwn(entry, 'districtNumber') && !text(entry.districtNumber, 80) ||
        he && (!local || entry.category !== local.category || entry.districtNumber !== local.districtNumber)) throw Error('INVALID_REVIER_MAP_ENTRY');
    ids.add(entry.id);
    if (entry.status === 'unsupported') {
      if (entry.boundary !== null || entry.boundarySource !== null) throw Error('INVALID_REVIER_MAP_UNSUPPORTED');
      return Object.freeze({ ...entry });
    }
    const boundary = validateRevierGeometry(entry.boundary, budget);
    positions += revierGeometryInfo(boundary).positions;
    if (positions > limits.positions) throw Error('REVIER_MAP_COMPLEXITY');
    // A reference can be drawn with its verified origin but cannot be saved as a territory.
    const displayOnly = zurich && entry.kind === 'reference-area' ||
      source.id === AARGAU_2019 && entry.kind === 'special-area';
    const boundarySource = normalizeRevierBoundarySource(entry.boundarySource, displayOnly ? undefined : profile);
    if (!boundarySource || boundarySource.sourceId !== source.id || boundarySource.featureId !== entry.id ||
        boundarySource.fetchedAt !== value.fetchedAt || boundarySource.changed) throw Error('INVALID_REVIER_MAP_SOURCE');
    return Object.freeze({ ...entry, boundary, boundarySource });
  });
  if (counts.territories !== entries.filter(entry => entry.kind === 'territory').length ||
      counts.protectedAreas !== entries.filter(entry => entry.kind !== 'territory' && (!references || entry.kind !== 'reference-area')).length ||
      references && counts.referenceAreas !== entries.filter(entry => entry.kind === 'reference-area').length ||
      counts.ready !== entries.filter(entry => entry.status === 'ready').length ||
      counts.unsupported !== entries.filter(entry => entry.status === 'unsupported').length) return null;
  return Object.freeze({ ...value, source, completeness: Object.freeze({ ...counts }), entries: Object.freeze(entries) });
}

// A browser must supply its current account generation and exact jurisdiction;
// the response can never select a different account, source or region for it.
export function normalizeRevierMapBoundaries(value, { country, region, accountKey } = {}) {
  try {
    if (typeof accountKey !== 'string' || !UUID.test(accountKey)) return null;
    if (regionalSource(value?.source?.id)) return recognizeRegionalMap(value, { country, region, accountKey });
    if (value?.source?.id === KAERNTEN_SOURCE.id) return recognizeKaerntenMapDataset(value, { country, region, accountKey });
    return normalized(value, { country, region }, accountKey);
  } catch { return null; }
}

// Server projection of one already fetched, completely counted catalogue.
// It never truncates a catalogue, clips a polygon or guesses an unsupported
// shape. Failure means the entire map response remains unavailable.
export function createRevierMapBoundaryResponse(result, profile) {
  try {
    const source = getRevierBoundarySource(profile?.country, profile?.region);
    if (source?.id === KAERNTEN_SOURCE.id) return null;
    const value = source ? {
      available: true, mode: 'map', source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness,
      entries: result.entries.map(entry => ({ ...entry, boundarySource: entry.status === 'ready' ? {
        sourceId: source.id, featureId: entry.id, datasetDate: source.datasetDate, fetchedAt: result.fetchedAt, changed: false,
      } : null })), message: source.id === ZURICH ? ZURICH_OVERVIEW + ' Keine vollständige DACH-Abdeckung.' : source.id === BERN_BOUNDARY_SOURCE_ID ? BERN_MESSAGE : source.id === CHEMNITZ_BOUNDARY_SOURCE_ID ? CHEMNITZ_MESSAGE : source.id === 'ch-sg-jagdreviere-20240819' ? SG_MESSAGE : source.id === 'ch-ag-jagdreviere-20190101' ? AG_MESSAGE : source.id === 'ch-so-jagdreviere-20230301' ? SO_MESSAGE : MAP_MESSAGE,
    } : { available: false, mode: 'map', source: null, fetchedAt: null, completeness: null, entries: [], message: ABSENT_MESSAGE };
    return normalized(value, profile);
  } catch { return null; }
}

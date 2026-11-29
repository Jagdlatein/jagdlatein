import { normalizeExamProfile } from './exam-profile';
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { getRevierBoundarySource } from './revier-boundary-sources';
import { normalizeRevierBoundarySource } from './revier-provenance';
import { createRevierMapBoundaryResponse, REVIER_MAP_BOUNDARY_LIMITS } from './revier-map-boundaries';
import { RevierError, revierJson } from './revier-server';
import { gzipSync } from 'node:zlib';

const URL_ZH = 'https://maps.zh.ch/wfs/OGDZHWFS?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms%3Aogd-0084_giszhpub_jagdreviere_f&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A4326&OUTPUTFORMAT=application%2Fjson&COUNT=500';
const URL_LU = 'https://public.geo.lu.ch/ogd/rest/services/managed/JAGDREVX_COL_V1_MP/MapServer/1/query';
const LU_COUNT = URL_LU + '?where=1%3D1&returnCountOnly=true&f=json';
const LU_IDS = URL_LU + '?where=1%3D1&returnIdsOnly=true&f=json';
const LU_FEATURES = URL_LU + '?where=1%3D1&outFields=OBJECTID%2CREV_NR%2CSTATUS%2CREV_NAME&outSR=4326&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=500&f=geojson';
const URL_WESEL = 'https://gdi-api.krzn.de/kwes_jagdbezirke/collections/jagdbezirke/items?f=json&profile=rfc7946&limit=10000&properties=gdo_gid%2Cname_jagdbezirk%2Cnr_jagdbezirk%2Cgeometry';
export const REVIER_BOUNDARY_SOURCE = getRevierBoundarySource('CH', 'ZH');
export const OFFICIAL_BOUNDARY_MAX_BYTES = 8 * 1024 * 1024;
export const OFFICIAL_BOUNDARY_TIMEOUT_MS = 18000;
const cached = new Map(), pending = new Map();
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
export function validateBoundarySelection(query) {
  if ([...query.keys()].some(key => !['country', 'region', 'id', 'mode'].includes(key)) || ['country', 'region', 'id', 'mode'].some(key => query.getAll(key).length > 1) ||
      !normalizeExamProfile({ country: query.get('country'), region: query.get('region') }) || (query.has('id') && !/^\d{1,6}$/.test(query.get('id') || '')) ||
      query.has('mode') && (query.get('mode') !== 'map' || query.has('id'))) {
    throw new RevierError('INVALID_REVIER_BOUNDARY', 400, 'Bitte genau eine gültige Revierregion auswählen.');
  }
  return { country: query.get('country'), region: query.get('region'), id: query.get('id'), ...(query.has('mode') ? { mode: 'map' } : {}) };
}
function noNext(value) {
  return value && (value.next === undefined || value.next === null || value.next === '') &&
    (value.exceededTransferLimit === undefined || value.exceededTransferLimit === false) &&
    (value.links === undefined || value.links === null || Array.isArray(value.links) && value.links.every(link => typeof link?.rel === 'string' && !/(?:^|\/)next$/i.test(link.rel.trim())));
}
function knownCrs(value) {
  return value.crs === undefined || value.crs === null || value.crs?.type === 'name' && ['EPSG:4326', 'urn:ogc:def:crs:OGC:1.3:CRS84', 'urn:ogc:def:crs:EPSG::4326'].includes(value.crs.properties?.name);
}
export function parseOfficialBoundaries(value, fetchedAt, source = REVIER_BOUNDARY_SOURCE, confirmation = null) {
  const lu = source?.id === 'ch-lu-jagdrevx-20241003';
  const wesel = source?.id === 'de-nw-wesel-jagdbezirke-20261124';
  if (!source || getRevierBoundarySource(source.country, source.region)?.id !== source.id ||
      !value || value.type !== 'FeatureCollection' || !Array.isArray(value.features) || !value.features.length || value.features.length > 500 || !noNext(value) || !knownCrs(value)) throw unavailable();
  let numberMatched, numberReturned;
  if (lu) {
    if (!confirmation || !Number.isSafeInteger(confirmation.count) || confirmation.count !== value.features.length || !Array.isArray(confirmation.objectIds) ||
        confirmation.objectIds.length !== confirmation.count || confirmation.objectIdFieldName !== 'OBJECTID' || !noNext(confirmation) ||
        confirmation.objectIds.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(confirmation.objectIds).size !== confirmation.count) throw unavailable();
    const actualIds = value.features.map(feature => feature?.properties?.OBJECTID);
    if (actualIds.some(id => !Number.isSafeInteger(id) || !confirmation.objectIds.includes(id)) || new Set(actualIds).size !== actualIds.length) throw unavailable();
    numberMatched = confirmation.count; numberReturned = value.features.length;
  } else {
    if (!Number.isSafeInteger(value.numberMatched) || value.numberMatched !== value.features.length ||
        (wesel || value.numberReturned !== undefined) && (!Number.isSafeInteger(value.numberReturned) || value.numberReturned !== value.features.length)) throw unavailable();
    numberMatched = value.numberMatched; numberReturned = value.numberReturned ?? null;
  }
  const ids = new Set(), budget = createRevierGeometryBudget(12000000);
  const entries = value.features.map(feature => {
    const properties = feature?.properties, id = String(lu ? properties?.REV_NR ?? '' : wesel ? feature.id ?? '' : properties?.revnr ?? '');
    const name = lu ? properties?.REV_NAME : wesel ? properties?.name_jagdbezirk : properties?.reviername;
    if (feature?.type !== 'Feature' || !/^\d{1,6}$/.test(id) || ids.has(id) || typeof name !== 'string' || !name.trim() || name.length > 160 || /[\u0000-\u001f\u007f]/.test(name)) throw unavailable();
    if (lu && !['0', '1', '2'].includes(properties.STATUS)) throw unavailable();
    const kind = lu ? ({ '0': 'territory', '1': 'federal-ban', '2': 'cantonal-ban' })[properties.STATUS] : 'territory';
    const districtNumber = wesel ? properties.nr_jagdbezirk : null;
    if (wesel && (typeof districtNumber !== 'string' || !districtNumber.trim() || districtNumber.length > 80 || /[\u0000-\u001f\u007f]/.test(districtNumber))) throw unavailable();
    ids.add(id);
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    return Object.freeze({ id, name: name.trim(), kind, boundary, ...(wesel ? { districtNumber: districtNumber.trim() } : {}),
      status: boundary ? 'ready' : 'unsupported',
      message: kind !== 'territory' ? 'Als Banngebiet bezeichnetes Originalobjekt; nicht als Jagdrevier übernehmbar.' : boundary ? 'Vollständige Geometrie abrufbar; Datenstand und örtliche Geltung weiterhin prüfen.' : 'Diese Geometrie wird noch nicht vollständig unterstützt. Sie wird nicht vereinfacht oder teilweise übernommen.' });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries),
    completeness: Object.freeze({ numberMatched, numberReturned, featureCount: value.features.length, complete: true,
      territories: entries.filter(entry => entry.kind === 'territory').length,
      protectedAreas: entries.filter(entry => entry.kind !== 'territory').length,
      ready: entries.filter(entry => entry.status === 'ready').length,
      unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
export async function fetchOfficialBoundaries({ country = 'CH', region = 'ZH', fetcher = fetch, now = Date.now, useCache = true } = {}) {
  const source = getRevierBoundarySource(country, region); if (!source) throw unavailable();
  const cacheKey = source.id, old = cached.get(cacheKey);
  if (useCache && old && old.expires > now()) return old.value;
  if (useCache && pending.has(cacheKey)) return pending.get(cacheKey);
  const job = (async () => {
    const controller = new AbortController(), readers = new Set(); let timer, size = 0;
    const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
    async function readJson(url) {
      const response = await fetcher(url, { redirect: 'error', signal: controller.signal, headers: { Accept: 'application/json, application/geo+json', 'Accept-Encoding': 'identity' } });
      if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url ||
          !/^application\/(?:geo\+)?json(?:;|$)/i.test(response.headers.get('content-type') || '')) {
        try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
      }
      const declared = response.headers.get('content-length');
      if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > OFFICIAL_BOUNDARY_MAX_BYTES)) {
        try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
      }
      const reader = response.body?.getReader(); if (!reader) throw unavailable(); readers.add(reader);
      let ownSize = 0; const chunks = [];
      for (;;) {
        if (controller.signal.aborted) throw unavailable();
        const result = await reader.read();
        if (controller.signal.aborted) throw unavailable();
        if (result.done) break;
        ownSize += result.value.byteLength; size += result.value.byteLength;
        if (size > OFFICIAL_BOUNDARY_MAX_BYTES) throw unavailable();
        chunks.push(result.value);
      }
      const encoding = response.headers.get('content-encoding');
      if (declared !== null && (!encoding || encoding === 'identity') && Number(declared) !== ownSize) throw unavailable();
      const bytes = new Uint8Array(ownSize); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      if (controller.signal.aborted) throw unavailable();
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    }
    try {
      const operation = (async () => {
        let payload, confirmation = null;
        if (source.region === 'LU') {
          const [count, ids, features] = await Promise.all([readJson(LU_COUNT), readJson(LU_IDS), readJson(LU_FEATURES)]);
          if (!noNext(count) || !noNext(ids) || count.error || ids.error) throw unavailable();
          confirmation = { ...ids, count: count.count }; payload = features;
        } else payload = await readJson(source.region === 'ZH' ? URL_ZH : URL_WESEL);
        if (controller.signal.aborted) throw unavailable();
        const value = parseOfficialBoundaries(payload, new Date(now()).toISOString(), source, confirmation);
        if (controller.signal.aborted) throw unavailable();
        return value;
      })();
      const value = await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, OFFICIAL_BOUNDARY_TIMEOUT_MS);
      })]);
      if (controller.signal.aborted) throw unavailable();
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    } catch { throw unavailable(); } finally { clearTimeout(timer); controller.abort(); cancel(); for (const reader of readers) { try { reader.releaseLock(); } catch {} } }
  })();
  if (useCache) pending.set(cacheKey, job);
  try { return await job; } finally { if (pending.get(cacheKey) === job) pending.delete(cacheKey); }
}
export async function getOfficialBoundaryResponse(selection, options) {
  const source = getRevierBoundarySource(selection.country, selection.region);
  if (selection.mode === 'map') {
    const result = source ? await fetchOfficialBoundaries({ ...options, country: selection.country, region: selection.region }) : null;
    const response = createRevierMapBoundaryResponse(result, selection);
    if (!response) throw unavailable();
    return response;
  }
  if (!source) return { available: false, source: null, fetchedAt: null, entries: [], message: 'Für diese Region sind noch keine amtlichen Reviergeometrien eingebunden. Eigene KML- oder GeoJSON-Dateien können importiert werden.' };
  const result = await fetchOfficialBoundaries({ ...options, country: selection.country, region: selection.region });
  if (selection.id) {
    const entry = result.entries.find(item => item.id === selection.id);
    if (!entry) throw new RevierError('REVIER_BOUNDARY_NOT_FOUND', 404, 'Dieses Revier ist im abgerufenen Datensatz nicht enthalten.');
    if (entry.kind !== 'territory') throw new RevierError('REVIER_BOUNDARY_PROTECTED', 422, entry.message);
    if (!entry.boundary) throw new RevierError('REVIER_BOUNDARY_UNSUPPORTED', 422, entry.message);
    const boundarySource = normalizeRevierBoundarySource({ sourceId: source.id, featureId: entry.id, datasetDate: source.datasetDate, fetchedAt: result.fetchedAt, changed: false }, selection);
    if (!boundarySource) throw unavailable();
    return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entry, boundarySource };
  }
  return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entries: result.entries.map(({ boundary, ...entry }) => entry), message: 'Datierter amtlicher Datensatz als Importquelle. Er ist nicht als aktuelles Revierverzeichnis bestätigt; neuere Verzeichnisse können abweichen. Der Abrufzeitpunkt bestätigt keine rechtliche Aktualität der Grenzen.' };
}

// Normal list/detail and small map responses retain the existing JSON shape
// and headers. Complete large map catalogues use explicit bounded gzip rather
// than dropping features to meet the hosting response-size limit.
export function officialBoundaryHttpResponse(value) {
  if (value.mode !== 'map') return revierJson(value);
  const decoded = Buffer.from(JSON.stringify(value), 'utf8');
  if (decoded.byteLength > REVIER_MAP_BOUNDARY_LIMITS.bytes) throw unavailable();
  if (decoded.byteLength <= REVIER_MAP_BOUNDARY_LIMITS.wireBytes) return revierJson(value);
  let compressed;
  try { compressed = gzipSync(decoded, { level: 6, maxOutputLength: REVIER_MAP_BOUNDARY_LIMITS.wireBytes + 1 }); }
  catch { throw unavailable(); }
  if (compressed.byteLength > REVIER_MAP_BOUNDARY_LIMITS.wireBytes) throw unavailable();
  const headers = new Headers(revierJson(null).headers);
  headers.set('Content-Encoding', 'gzip');
  headers.set('Content-Length', String(compressed.byteLength));
  return new Response(compressed, { status: 200, headers });
}

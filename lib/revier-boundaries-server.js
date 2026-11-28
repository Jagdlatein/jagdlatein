import { normalizeExamProfile } from './exam-profile';
import { importRevierBoundary } from './revier-core';
import { RevierError } from './revier-server';

const URL_ZH = 'https://maps.zh.ch/wfs/OGDZHWFS?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms%3Aogd-0084_giszhpub_jagdreviere_f&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A4326&OUTPUTFORMAT=application%2Fjson&COUNT=500';
export const REVIER_BOUNDARY_SOURCE = Object.freeze({
  title: 'Kanton Zürich · Jagdreviere (84.1)', url: 'https://geolion.zh.ch/geodatensatz/321',
  license: 'CC0 1.0', licenseUrl: 'https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_',
  datasetDate: '2024-09-09', country: 'CH', region: 'ZH',
});
let cached = null, pending = null;
export const OFFICIAL_BOUNDARY_MAX_BYTES = 8 * 1024 * 1024;
export const OFFICIAL_BOUNDARY_TIMEOUT_MS = 18000;
const MAX_VALIDATION_PAIRS = 25000000;
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
export function validateBoundarySelection(query) {
  if ([...query.keys()].some(key => !['country', 'region', 'id'].includes(key)) || ['country', 'region', 'id'].some(key => query.getAll(key).length > 1) ||
      !normalizeExamProfile({ country: query.get('country'), region: query.get('region') }) || (query.has('id') && !/^\d{1,6}$/.test(query.get('id') || ''))) {
    throw new RevierError('INVALID_REVIER_BOUNDARY', 400, 'Bitte genau eine gültige Revierregion auswählen.');
  }
  return { country: query.get('country'), region: query.get('region'), id: query.get('id') };
}
export function parseOfficialBoundaries(value, fetchedAt) {
  if (!value || value.type !== 'FeatureCollection' || !Array.isArray(value.features) || !value.features.length || value.features.length > 500 ||
      !Number.isSafeInteger(value.numberMatched) || value.numberMatched !== value.features.length ||
      (value.numberReturned !== undefined && (!Number.isSafeInteger(value.numberReturned) || value.numberReturned !== value.features.length)) ||
      (value.next !== undefined && value.next !== null && value.next !== '') ||
      (value.links !== undefined && value.links !== null && (!Array.isArray(value.links) || value.links.some(link => typeof link?.rel !== 'string' || /(?:^|\/)next$/i.test(link.rel.trim()))))) throw unavailable();
  // Core validates each supported polygon quadratically for self-intersections.
  // Bound the aggregate work before doing any of those checks. Unsupported
  // holes/multipart/oversized rings remain unsupported and are never flattened.
  let pairs = 0;
  for (const feature of value.features) {
    const shape = feature?.geometry, ring = shape?.coordinates?.[0];
    if (shape?.type === 'Polygon' && Array.isArray(shape.coordinates) && shape.coordinates.length === 1 && Array.isArray(ring) && ring.length <= 1000) {
      pairs += Math.max(0, (ring.length - 1) * (ring.length - 2) / 2);
      if (pairs > MAX_VALIDATION_PAIRS) throw unavailable();
    }
  }
  const ids = new Set();
  const entries = value.features.map(feature => {
    const properties = feature?.properties, id = String(properties?.revnr ?? '');
    if (!/^\d{1,6}$/.test(id) || ids.has(id) || typeof properties?.reviername !== 'string' || !properties.reviername.trim() || properties.reviername.length > 160 ||
        /[\u0000-\u001f\u007f]/.test(properties.reviername)) throw unavailable();
    ids.add(id);
    let boundary = null;
    try { boundary = importRevierBoundary(JSON.stringify(feature.geometry), 'geojson'); } catch {}
    return Object.freeze({ id, name: properties.reviername.trim(), boundary,
      status: boundary ? 'ready' : 'unsupported',
      message: boundary ? 'Geometrie abrufbar; Datenstand und örtliche Geltung weiterhin prüfen.' : 'Diese Geometrie wird noch nicht vollständig unterstützt. Sie wird nicht vereinfacht oder teilweise übernommen.' });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source: REVIER_BOUNDARY_SOURCE, fetchedAt, entries: Object.freeze(entries),
    completeness: Object.freeze({ numberMatched: value.numberMatched, numberReturned: value.numberReturned ?? null,
      featureCount: value.features.length, complete: true, ready: entries.filter(entry => entry.status === 'ready').length,
      unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
export async function fetchOfficialBoundaries({ fetcher = fetch, now = Date.now, useCache = true } = {}) {
  if (useCache && cached && cached.expires > now()) return cached.value;
  if (useCache && pending) return pending;
  const job = (async () => {
    const controller = new AbortController(); let timer, reader;
    const cancel = () => { try { Promise.resolve(reader?.cancel()).catch(() => {}); } catch {} };
    try {
      const operation = (async () => {
        const response = await fetcher(URL_ZH, { redirect: 'error', signal: controller.signal, headers: { Accept: 'application/json', 'Accept-Encoding': 'identity' } });
        if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== URL_ZH ||
          !/^application\/(?:geo\+)?json(?:;|$)/i.test(response.headers.get('content-type') || '')) {
          try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
        }
        const declared = response.headers.get('content-length');
        if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > OFFICIAL_BOUNDARY_MAX_BYTES)) {
          try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
        }
        reader = response.body?.getReader(); if (!reader) throw unavailable();
        let size = 0; const chunks = [];
        for (;;) {
          if (controller.signal.aborted) throw unavailable();
          const result = await reader.read();
          if (controller.signal.aborted) throw unavailable();
          if (result.done) break;
          size += result.value.byteLength;
          if (size > OFFICIAL_BOUNDARY_MAX_BYTES) throw unavailable();
          chunks.push(result.value);
        }
        const encoding = response.headers.get('content-encoding');
        if (declared !== null && (!encoding || encoding === 'identity') && Number(declared) !== size) throw unavailable();
        const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
        if (controller.signal.aborted) throw unavailable();
        const value = parseOfficialBoundaries(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), new Date(now()).toISOString());
        if (controller.signal.aborted) throw unavailable();
        return value;
      })();
      const value = await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, OFFICIAL_BOUNDARY_TIMEOUT_MS);
      })]);
      if (controller.signal.aborted) throw unavailable();
      if (useCache) cached = { value, expires: now() + 3600000 };
      return value;
    } catch { throw unavailable(); } finally { clearTimeout(timer); controller.abort(); cancel(); try { reader?.releaseLock(); } catch {} }
  })();
  if (useCache) pending = job;
  try { return await job; } finally { if (pending === job) pending = null; }
}
export async function getOfficialBoundaryResponse(selection, options) {
  if (selection.country !== 'CH' || selection.region !== 'ZH') return { available: false, source: null, fetchedAt: null, entries: [], message: 'Für diese Region sind noch keine amtlichen Reviergeometrien eingebunden. Eigene KML- oder GeoJSON-Dateien können importiert werden.' };
  const result = await fetchOfficialBoundaries(options);
  if (selection.id) {
    const entry = result.entries.find(item => item.id === selection.id);
    if (!entry) throw new RevierError('REVIER_BOUNDARY_NOT_FOUND', 404, 'Dieses Revier ist im abgerufenen Datensatz nicht enthalten.');
    if (!entry.boundary) throw new RevierError('REVIER_BOUNDARY_UNSUPPORTED', 422, entry.message);
    return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entry };
  }
  return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entries: result.entries.map(({ boundary, ...entry }) => entry), message: 'Datierter amtlicher Datensatz als Importquelle. Er ist nicht als aktuelles Revierverzeichnis bestätigt; neuere Verzeichnisse können abweichen. Der Abrufzeitpunkt bestätigt keine rechtliche Aktualität der Grenzen.' };
}

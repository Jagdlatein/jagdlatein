// Server-only source adapter. The provider projects its complete original to
// WGS84; no coordinate, ring, component, private record or contact is edited.
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { getRevierBoundarySourceById } from './revier-boundary-sources';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, CHEMNITZ_CATALOGUE, getChemnitzBoundaryEntry } from './revier-chemnitz-catalogue';
import { RevierError } from './revier-server';
export { CHEMNITZ_BOUNDARY_SOURCE_ID } from './revier-chemnitz-catalogue';

const BASE = 'https://services6.arcgis.com/jiszdsDupTUO3fSM/arcgis/rest/services/Jagdgenossenschaften/FeatureServer/0/query';
export const CHEMNITZ_BOUNDARY_URL = BASE + '?where=1%3D1&outFields=OBJECTID%2CNAME%2CANZEIGE&returnGeometry=true&outSR=4326&orderByFields=OBJECTID&resultRecordCount=100&f=geojson';
export const CHEMNITZ_COUNT_URL = BASE + '?where=1%3D1&returnCountOnly=true&f=json';
export const CHEMNITZ_IDS_URL = BASE + '?where=1%3D1&returnIdsOnly=true&f=json';
// All 20 originals contain 9360 positions, including the four unsupported
// topologies. Supported positions alone (7352) must not set the raw budget.
export const CHEMNITZ_LIMITS = Object.freeze({ features: 20, positions: 10000, bytes: 1024 * 1024, countBytes: 8192, operations: 4000000, timeoutMs: 18000 });
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
function validSource(source) {
  const expected = getRevierBoundarySourceById(CHEMNITZ_BOUNDARY_SOURCE_ID);
  return expected && exact(source, Object.keys(expected)) && Object.keys(expected).every(key => source[key] === expected[key]);
}
function validIds(value) {
  return exact(value, ['objectIdFieldName', 'objectIds']) && value.objectIdFieldName === 'OBJECTID' && Array.isArray(value.objectIds) &&
    value.objectIds.length === CHEMNITZ_LIMITS.features && new Set(value.objectIds).size === CHEMNITZ_LIMITS.features &&
    value.objectIds.every(id => Number.isSafeInteger(id) && !!getChemnitzBoundaryEntry(String(id)));
}
export function parseChemnitzBoundaries(value, fetchedAt, source, confirmation) {
  const time = typeof fetchedAt === 'string' ? new Date(fetchedAt) : null;
  if (!validSource(source) || !time || !Number.isFinite(time.getTime()) || time.toISOString() !== fetchedAt || fetchedAt.slice(0, 10) < source.datasetDate ||
      !exact(value, ['type', 'crs', 'features']) || value.type !== 'FeatureCollection' ||
      !exact(value.crs, ['type', 'properties']) || value.crs.type !== 'name' || !exact(value.crs.properties, ['name']) || value.crs.properties.name !== 'EPSG:4326' ||
      !Array.isArray(value.features) || value.features.length !== CHEMNITZ_CATALOGUE.length ||
      !exact(confirmation, ['count', 'objectIdFieldName', 'objectIds']) || confirmation.count !== CHEMNITZ_LIMITS.features ||
      !validIds({ objectIdFieldName: confirmation.objectIdFieldName, objectIds: confirmation.objectIds })) throw unavailable();
  const ids = new Set(), budget = createRevierGeometryBudget(CHEMNITZ_LIMITS.operations);
  let positions = 0, arrays = 0;
  const entries = value.features.map(feature => {
    const p = feature?.properties, local = Number.isSafeInteger(p?.OBJECTID) ? getChemnitzBoundaryEntry(String(p.OBJECTID), p.NAME) : null;
    if (!exact(feature, ['type', 'id', 'geometry', 'properties']) || feature.type !== 'Feature' || !exact(p, ['OBJECTID', 'NAME', 'ANZEIGE']) ||
        !local || ids.has(local.id) || feature.id !== p.OBJECTID || p.ANZEIGE !== local.displayName ||
        !exact(feature.geometry, ['type', 'coordinates']) || !['Polygon', 'MultiPolygon'].includes(feature.geometry.type)) throw unavailable();
    ids.add(local.id);
    // Check every supplied coordinate before topology validation, including
    // unsupported shapes. A changed CRS, swapped axes or foreign area fails.
    const stack = [feature.geometry.coordinates];
    while (stack.length) {
      const part = stack.pop();
      if (!Array.isArray(part) || ++arrays > CHEMNITZ_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') {
        if (++positions > CHEMNITZ_LIMITS.positions || part.length !== 2 || !part.every(Number.isFinite) ||
            part[0] < 12.5 || part[0] > 13.3 || part[1] < 50.5 || part[1] > 51.1) throw unavailable();
      } else for (const child of part) { if (!Array.isArray(child) || stack.length >= CHEMNITZ_LIMITS.positions * 4) throw unavailable(); stack.push(child); }
    }
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    const reference = local.kind === 'reference-area';
    return Object.freeze({ id: local.id, name: local.name, kind: local.kind, boundary, status: boundary ? 'ready' : 'unsupported',
      message: reference
        ? 'Gesonderte Referenzfläche «Chemnitz Zentrum» im Originaldatensatz. Keine belegte Revier- oder Schutzgebietskategorie und keine Übernahme als eigenes Revier.'
        : `Amtliche Jagdbezirksfläche laut Quelle; Unterkategorie nicht gesondert codiert. ${boundary ? 'Vollständige Originalgeometrie abrufbar.' : 'Diese Originalgeometrie wird nicht unterstützt; keine Vereinfachung oder teilweise Übernahme.'} Keine Bestätigung heutiger Rechtsgrenzen, der Bejagbarkeit jeder Teilfläche oder einer Jagdberechtigung.` });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de') || Number(a.id) - Number(b.id));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({ numberMatched: 20, numberReturned: 20, featureCount: 20, complete: true,
    territories: 19, protectedAreas: 0, referenceAreas: 1, ready: entries.filter(entry => entry.status === 'ready').length, unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
function validMime(type) {
  const parts = type.split(';').map(part => part.trim()), mime = parts.shift().toLowerCase();
  return ['application/json', 'application/geo+json'].includes(mime) &&
    (parts.length === 0 || parts.length === 1 && /^charset\s*=\s*(?:utf-8|"utf-8")$/i.test(parts[0]));
}
export async function fetchChemnitzBoundaries({ source, fetcher = fetch, now = Date.now } = {}) {
  if (!validSource(source)) throw unavailable();
  const controller = new AbortController(), readers = new Set(); let timer, total = 0;
  const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
  async function read(url) {
    if (controller.signal.aborted) throw unavailable();
    const response = await fetcher(url, { credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal,
      headers: { Accept: 'application/geo+json, application/json', 'Accept-Encoding': 'identity' } });
    const discard = () => { try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} };
    const limit = url === CHEMNITZ_BOUNDARY_URL ? CHEMNITZ_LIMITS.bytes : CHEMNITZ_LIMITS.countBytes;
    const declared = response.headers.get('content-length'), encoding = response.headers.get('content-encoding');
    if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url ||
        !validMime(response.headers.get('content-type') || '') || encoding !== null && encoding !== 'identity' ||
        declared !== null && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > limit)) { discard(); throw unavailable(); }
    const reader = response.body?.getReader(); if (!reader) { discard(); throw unavailable(); } readers.add(reader);
    const chunks = []; let size = 0;
    for (;;) {
      if (controller.signal.aborted) throw unavailable();
      const next = await reader.read(); if (controller.signal.aborted) throw unavailable();
      if (next.done) break;
      if (!(next.value instanceof Uint8Array)) throw unavailable();
      size += next.value.byteLength; total += next.value.byteLength;
      if (size > limit || total > CHEMNITZ_LIMITS.bytes) throw unavailable(); chunks.push(next.value);
    }
    if (declared !== null && Number(declared) !== size) throw unavailable();
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  }
  try {
    const operation = (async () => {
      const [value, count, ids] = await Promise.all([read(CHEMNITZ_BOUNDARY_URL), read(CHEMNITZ_COUNT_URL), read(CHEMNITZ_IDS_URL)]);
      if (controller.signal.aborted || !exact(count, ['count']) || count.count !== 20 || !validIds(ids)) throw unavailable();
      const result = parseChemnitzBoundaries(value, new Date(now()).toISOString(), source, { count: count.count, ...ids });
      if (controller.signal.aborted) throw unavailable(); return result;
    })();
    return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, CHEMNITZ_LIMITS.timeoutMs); })]);
  } catch { throw unavailable(); }
  finally { clearTimeout(timer); controller.abort(); cancel(); for (const reader of readers) { try { reader.releaseLock(); } catch {} } }
}

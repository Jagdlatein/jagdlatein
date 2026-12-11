// Server-only adapter for the separately reviewed Kreis Groß-Gerau dataset.
// No contact URLs, supplied links, user URLs or account data are requested.
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { getRevierBoundarySourceById } from './revier-boundary-sources';
import { HESSEN_GG_BOUNDARY_SOURCE_ID, getHessenGrossGerauEntry } from './revier-hessen-catalogue';
import { RevierError } from './revier-server';

export { HESSEN_GG_BOUNDARY_SOURCE_ID } from './revier-hessen-catalogue';
const BASE = 'https://www.gdi-inspireumsetzer.de/ows/services/org.4.3aa66d8b-d7f0-4ee9-b222-401c890b5340_wfs';
export const HESSEN_GG_BOUNDARY_URL = BASE + '?service=WFS&version=2.0.0&request=GetFeature&typenames=ft1%3AJagdbezirke&outputformat=application%2Fgeo%2Bjson&srsname=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F4326&count=100&startindex=0&propertyname=ft1%3ALOKAL_ID%2Cft1%3AJB_NAME%2Cft1%3AJB_NUMMER%2Cft1%3ATYP%2Cft1%3ALAND%2Cft1%3AKREIS%2Cft1%3AAKT_DATENB%2Cft1%3AAKT_DATENS%2Cft1%3Ageometry';
export const HESSEN_GG_HITS_URL = BASE + '?service=WFS&version=2.0.0&request=GetFeature&typenames=ft1%3AJagdbezirke&resulttype=hits';
// Original: 87 objects / 5178 positions (5122 supported) / 634074 raw bytes.
// Only this source is tighter than the unchanged global map budgets.
export const HESSEN_GG_LIMITS = Object.freeze({ features: 87, positions: 6000, bytes: 1024 * 1024, hitsBytes: 8192, operations: 4000000, timeoutMs: 18000 });
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
function validSource(source) {
  const expected = getRevierBoundarySourceById(HESSEN_GG_BOUNDARY_SOURCE_ID);
  return expected && exact(source, Object.keys(expected)) && Object.keys(expected).every(key => source[key] === expected[key]);
}
function parseHits(raw) {
  if (typeof raw !== 'string' || /<!|<\?(?!xml(?:\s|\?))/i.test(raw) || /&(?!(?:amp|lt|gt|apos|quot);)/.test(raw) || XMLValidator.validate(raw) !== true) throw unavailable();
  const value = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false, processEntities: false, ignoreDeclaration: true }).parse(raw);
  if (!exact(value, ['wfs:FeatureCollection'])) throw unavailable();
  const root = value['wfs:FeatureCollection'];
  if (!exact(root, ['@_xmlns:xsi', '@_xsi:schemaLocation', '@_xmlns:wfs', '@_timeStamp', '@_numberMatched', '@_numberReturned']) ||
      root['@_xmlns:xsi'] !== 'http://www.w3.org/2001/XMLSchema-instance' || root['@_xmlns:wfs'] !== 'http://www.opengis.net/wfs/2.0' ||
      root['@_xsi:schemaLocation'] !== 'http://www.opengis.net/wfs/2.0 http://schemas.opengis.net/wfs/2.0/wfs.xsd' ||
      root['@_numberMatched'] !== '87' || root['@_numberReturned'] !== '0' || typeof root['@_timeStamp'] !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(root['@_timeStamp'])) throw unavailable();
  // The observed WFS timestamp is not our retrieval time or a legal data date.
  return Object.freeze({ count: HESSEN_GG_LIMITS.features });
}
export function parseHessenGrossGerauBoundaries(value, fetchedAt, source, confirmation) {
  const time = typeof fetchedAt === 'string' ? new Date(fetchedAt) : null;
  if (!validSource(source) || !time || !Number.isFinite(time.getTime()) || time.toISOString() !== fetchedAt || fetchedAt.slice(0, 10) < source.datasetDate ||
      !exact(value, ['type', 'features']) || value.type !== 'FeatureCollection' || !Array.isArray(value.features) || value.features.length !== HESSEN_GG_LIMITS.features ||
      !exact(confirmation, ['count']) || confirmation.count !== HESSEN_GG_LIMITS.features) throw unavailable();
  const ids = new Set(), budget = createRevierGeometryBudget(HESSEN_GG_LIMITS.operations);
  let positions = 0, arrays = 0;
  const entries = value.features.map(feature => {
    const p = feature?.properties, identity = getHessenGrossGerauEntry(p?.LOKAL_ID, p?.JB_NAME);
    if (!exact(feature, ['type', 'id', 'geometry', 'properties']) || feature.type !== 'Feature' || !object(p) || !identity || ids.has(identity.id) ||
        typeof feature.id !== 'string' || !/^JAGDBEZIRKE_(?:0|[1-9]\d{0,2})$/.test(feature.id) || p.JB_NUMMER !== identity.districtNumber || p.TYP !== identity.category ||
        p.LAND !== 'Hessen' || p.KREIS !== 'Kreis Groß-Gerau' || p.AKT_DATENB !== '2026-09-14' || p.AKT_DATENS !== '2023-12-23' ||
        !exact(feature.geometry, ['type', 'coordinates']) || feature.geometry.type !== 'MultiPolygon') throw unavailable();
    ids.add(identity.id);
    // Count every original position, including unsupported shapes, before the
    // topology validator. Pin lon/lat to a generous local envelope to reject
    // an axis swap or projected coordinates; never reproject or clip them.
    const stack = [feature.geometry.coordinates];
    while (stack.length) {
      const part = stack.pop();
      if (!Array.isArray(part) || ++arrays > HESSEN_GG_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') {
        if (++positions > HESSEN_GG_LIMITS.positions || part.length !== 2 || !part.every(Number.isFinite) ||
            part[0] < 8.2 || part[0] > 8.8 || part[1] < 49.6 || part[1] > 50.2) throw unavailable();
      } else for (const child of part) { if (!Array.isArray(child) || stack.length >= HESSEN_GG_LIMITS.positions * 4) throw unavailable(); stack.push(child); }
    }
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    // Explicit local whitelist: WFS ignores propertyName and can return
    // KONTAKTE, JAGDGENOSS and extra attributes. None crosses this projection.
    return Object.freeze({ id: identity.id, name: identity.name, districtNumber: identity.districtNumber, category: identity.category, kind: 'territory', boundary,
      status: boundary ? 'ready' : 'unsupported', message: `${identity.category} laut Quelle. ${boundary ? 'Vollständige Originalgeometrie abrufbar.' : 'Diese Originalgeometrie wird nicht unterstützt; keine Vereinfachung oder teilweise Übernahme.'} Keine Aussage, dass die gesamte Fläche bejagbar ist; heutige Grenzen und Jagdberechtigung gesondert prüfen.` });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id, 'de'));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({ numberMatched: 87, numberReturned: 87, featureCount: 87, complete: true,
    territories: 87, protectedAreas: 0, ready: entries.filter(entry => entry.status === 'ready').length, unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
function validMime(type, xml) {
  const parts = type.split(';').map(part => part.trim()), mime = parts.shift().toLowerCase();
  if (!(xml ? ['text/xml', 'application/xml', 'application/gml+xml'].includes(mime) : ['application/json', 'application/geo+json'].includes(mime))) return false;
  const seen = new Set();
  return parts.every(part => {
    const match = /^(charset|version)\s*=\s*([^;]+)$/i.exec(part);
    if (!match || seen.has(match[1].toLowerCase())) return false;
    const key = match[1].toLowerCase(); seen.add(key);
    return key === 'charset' ? /^(?:utf-8|"utf-8")$/i.test(match[2]) : xml && mime === 'application/gml+xml' && /^(?:3\.2|"3\.2")$/.test(match[2]);
  });
}
export async function fetchHessenGrossGerauBoundaries({ source, fetcher = fetch, now = Date.now } = {}) {
  if (!validSource(source)) throw unavailable();
  const controller = new AbortController(), readers = new Set(); let timer, total = 0;
  const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
  async function read(url, xml) {
    if (controller.signal.aborted) throw unavailable();
    const response = await fetcher(url, { credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal,
      headers: { Accept: xml ? 'application/xml, text/xml' : 'application/geo+json, application/json', 'Accept-Encoding': 'identity' } });
    const discard = () => { try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} };
    const limit = xml ? HESSEN_GG_LIMITS.hitsBytes : HESSEN_GG_LIMITS.bytes, declared = response.headers.get('content-length'), encoding = response.headers.get('content-encoding');
    if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url ||
        !validMime(response.headers.get('content-type') || '', xml) || encoding !== null && encoding !== 'identity' ||
        declared !== null && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > limit)) { discard(); throw unavailable(); }
    const reader = response.body?.getReader(); if (!reader) { discard(); throw unavailable(); } readers.add(reader);
    const chunks = []; let size = 0;
    for (;;) {
      if (controller.signal.aborted) throw unavailable();
      const next = await reader.read(); if (controller.signal.aborted) throw unavailable();
      if (next.done) break;
      if (!(next.value instanceof Uint8Array)) throw unavailable();
      size += next.value.byteLength; total += next.value.byteLength;
      if (size > limit || total > HESSEN_GG_LIMITS.bytes) throw unavailable(); chunks.push(next.value);
    }
    if (declared !== null && Number(declared) !== size) throw unavailable();
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  try {
    const operation = (async () => {
      const [raw, hits] = await Promise.all([read(HESSEN_GG_BOUNDARY_URL, false), read(HESSEN_GG_HITS_URL, true)]);
      if (controller.signal.aborted) throw unavailable();
      const result = parseHessenGrossGerauBoundaries(JSON.parse(raw), new Date(now()).toISOString(), source, parseHits(hits));
      if (controller.signal.aborted) throw unavailable(); return result;
    })();
    return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, HESSEN_GG_LIMITS.timeoutMs); })]);
  } catch { throw unavailable(); }
  finally { clearTimeout(timer); controller.abort(); cancel(); for (const reader of readers) { try { reader.releaseLock(); } catch {} } }
}

// Server-only adapter for the separately reviewed, address-free VoGIS layer.
// Original names and every polygon coordinate remain unchanged. The 503
// source objects are not asserted to be 503 distinct hunting territories.
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { RevierError } from './revier-server';
import { XMLParser, XMLValidator } from 'fast-xml-parser';

export const VORARLBERG_BOUNDARY_SOURCE_ID = 'at-v-jagdreviere-20260420';
export const VORARLBERG_BOUNDARY_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, hitsBytes: 64 * 1024,
  features: 503, positions: 311000, operations: 12000000, timeoutMs: 18000 });
const BASE = 'https://vogis.cnv.at/geoserver/vogis/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=vogis:reviere';
export const VORARLBERG_BOUNDARY_URL = BASE + '&propertyName=the_geom,reviere_,reviere_id,art_neu,gemeinde&srsName=EPSG:4326&outputFormat=application/json&count=550';
export const VORARLBERG_BOUNDARY_HITS_URL = BASE + '&resultType=hits';
const SOURCE_KEYS = ['type', 'features', 'totalFeatures', 'numberMatched', 'numberReturned', 'timeStamp', 'crs', 'bbox'];
const FEATURE_KEYS = ['type', 'id', 'geometry', 'geometry_name', 'properties', 'bbox'];
const PROPERTY_KEYS = ['reviere_', 'reviere_id', 'art_neu', 'gemeinde'];
const WFS = 'http://www.opengis.net/wfs/2.0';
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim() && !/[\u0000-\u001f\u007f]/.test(value);
const bbox = value => Array.isArray(value) && value.length === 4 && value.every(n => typeof n === 'number' && Number.isFinite(n)) &&
  Math.abs(value[0]) <= 180 && Math.abs(value[2]) <= 180 && Math.abs(value[1]) <= 90 && Math.abs(value[3]) <= 90 && value[0] <= value[2] && value[1] <= value[3];
const sourceMatches = source => source?.id === VORARLBERG_BOUNDARY_SOURCE_ID && source.country === 'AT' && source.region === 'V' && source.datasetDate === '2026-04-20';
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
function iso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value;
}
function parseHits(raw) {
  // The provider's hits response has a `next` URL pointing at the first result
  // page. It is inert metadata, not a continuation and is never followed.
  if (typeof raw !== 'string' || /<!|<\?(?!xml(?:\s|\?))/i.test(raw) || /&(?!(?:amp|lt|gt|apos|quot);)/.test(raw) || XMLValidator.validate(raw) !== true) throw unavailable();
  const value = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false,
    processEntities: false, ignoreDeclaration: true }).parse(raw);
  if (!object(value) || Object.keys(value).length !== 1) throw unavailable();
  const name = Object.keys(value)[0], prefix = /^([A-Za-z_][\w.-]*):FeatureCollection$/.exec(name)?.[1], root = value[name];
  if (!prefix || !object(root) || root[`@_xmlns:${prefix}`] !== WFS) throw unavailable();
  const namespaces = { xs: 'http://www.w3.org/2001/XMLSchema', fes: 'http://www.opengis.net/fes/2.0',
    gml: 'http://www.opengis.net/gml/3.2', ows: 'http://www.opengis.net/ows/1.1',
    xlink: 'http://www.w3.org/1999/xlink', xsi: 'http://www.w3.org/2001/XMLSchema-instance' };
  const allowed = [`@_xmlns:${prefix}`, ...Object.keys(namespaces).map(key => `@_xmlns:${key}`), '@_xsi:schemaLocation',
    '@_numberMatched', '@_numberReturned', '@_timeStamp', '@_next'];
  if (Object.keys(root).some(key => !allowed.includes(key)) ||
      Object.entries(namespaces).some(([key, uri]) => root[`@_xmlns:${key}`] !== undefined && root[`@_xmlns:${key}`] !== uri) ||
      root['@_xsi:schemaLocation'] !== undefined && root['@_xmlns:xsi'] !== namespaces.xsi ||
      !/^[1-9]\d{0,2}$/.test(root['@_numberMatched'] || '') || Number(root['@_numberMatched']) > VORARLBERG_BOUNDARY_LIMITS.features ||
      root['@_numberReturned'] !== '0') throw unavailable();
  if (root['@_next'] !== undefined) {
    // GeoServer serializes ampersands as XML entities. No other escaping or
    // arbitrary target is accepted, even though this URL is never requested.
    const next = root['@_next'].replaceAll('&amp;', '&');
    const expected = 'https://vogis.cnv.at/geoserver/vogis/wfs?RESULTTYPE=results&REQUEST=GetFeature&VERSION=2.0.0&TYPENAMES=vogis%3Areviere&SERVICE=WFS&STARTINDEX=0';
    if (next !== expected) throw unavailable();
  }
  return Object.freeze({ count: Number(root['@_numberMatched']) });
}

export function parseVorarlbergBoundaries(value, fetchedAt, source, confirmation) {
  if (!sourceMatches(source) || !iso(fetchedAt) || fetchedAt.slice(0, 10) < source.datasetDate ||
      !exact(value, SOURCE_KEYS) || value.type !== 'FeatureCollection' || !Array.isArray(value.features) ||
      !value.features.length || value.features.length > VORARLBERG_BOUNDARY_LIMITS.features ||
      !exact(confirmation, ['count']) || !Number.isSafeInteger(confirmation.count) || confirmation.count !== value.features.length ||
      value.numberMatched !== confirmation.count || value.numberReturned !== confirmation.count || value.totalFeatures !== confirmation.count ||
      !iso(value.timeStamp) || !bbox(value.bbox) || !exact(value.crs, ['type', 'properties']) || value.crs.type !== 'name' ||
      !exact(value.crs.properties, ['name']) || value.crs.properties.name !== 'urn:ogc:def:crs:EPSG::4326') throw unavailable();
  const ids = new Set(), budget = createRevierGeometryBudget(VORARLBERG_BOUNDARY_LIMITS.operations);
  let positions = 0, arrayNodes = 0;
  const entries = value.features.map(feature => {
    const match = typeof feature?.id === 'string' && /^reviere\.([1-9]\d{0,5})$/.exec(feature.id), p = feature?.properties;
    if (!exact(feature, FEATURE_KEYS) || feature.type !== 'Feature' || !match || ids.has(match[1]) || feature.geometry_name !== 'the_geom' || !bbox(feature.bbox) ||
        !exact(p, PROPERTY_KEYS) || !['reviere_', 'reviere_id'].every(key => p[key] === null || Number.isSafeInteger(p[key]) && p[key] >= 0 && p[key] <= 999999) ||
        !text(p.art_neu, 160) || !/^[EG]J /.test(p.art_neu) || !text(p.gemeinde, 160)) throw unavailable();
    ids.add(match[1]);
    // Count the complete original payload, including unsupported shapes. This
    // never clips, flattens or repairs geometry before its topology check.
    const stack = [feature.geometry?.coordinates];
    while (stack.length) {
      const part = stack.pop(); if (!Array.isArray(part)) continue;
      if (++arrayNodes > VORARLBERG_BOUNDARY_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') { if (++positions > VORARLBERG_BOUNDARY_LIMITS.positions) throw unavailable(); }
      else for (const child of part) if (Array.isArray(child)) stack.push(child);
    }
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    return Object.freeze({ id: match[1], name: p.art_neu, kind: 'territory', boundary, status: boundary ? 'ready' : 'unsupported',
      message: boundary ? 'Vollständige Originalgeometrie abrufbar; Quellenrevision und örtliche Geltung weiterhin prüfen.' :
        'Diese Originalgeometrie wird noch nicht vollständig unterstützt. Sie wird nicht vereinfacht oder teilweise übernommen.' });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({
    numberMatched: confirmation.count, numberReturned: confirmation.count, featureCount: value.features.length, complete: true,
    territories: entries.length, protectedAreas: 0, ready: entries.filter(entry => entry.status === 'ready').length,
    unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}

export async function fetchVorarlbergBoundaries({ source, fetcher = fetch, now = Date.now } = {}) {
  if (!sourceMatches(source)) throw unavailable();
  const controller = new AbortController(), readers = new Set(); let timer, totalSize = 0;
  const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
  async function readText(url, xml) {
    if (controller.signal.aborted) throw unavailable();
    const response = await fetcher(url, { redirect: 'error', signal: controller.signal,
      headers: { Accept: xml ? 'text/xml, application/xml, application/gml+xml' : 'application/json', 'Accept-Encoding': 'identity' } });
    const type = response.headers.get('content-type') || '', encoding = response.headers.get('content-encoding');
    const mime = xml ? /^(?:text\/xml|application\/(?:gml\+)?xml)(?:\s*;|$)/i.test(type) : /^application\/(?:geo\+)?json(?:\s*;|$)/i.test(type);
    if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url || !mime || encoding !== null && encoding !== 'identity') {
      try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
    }
    const limit = xml ? VORARLBERG_BOUNDARY_LIMITS.hitsBytes : VORARLBERG_BOUNDARY_LIMITS.bytes, declared = response.headers.get('content-length');
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit)) {
      try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
    }
    const reader = response.body?.getReader(); if (!reader) throw unavailable(); readers.add(reader);
    let size = 0; const chunks = [];
    for (;;) {
      if (controller.signal.aborted) throw unavailable();
      const result = await reader.read();
      if (controller.signal.aborted) throw unavailable();
      if (result.done) break;
      if (!(result.value instanceof Uint8Array)) throw unavailable();
      size += result.value.byteLength; totalSize += result.value.byteLength;
      if (size > limit || totalSize > VORARLBERG_BOUNDARY_LIMITS.bytes) throw unavailable();
      chunks.push(result.value);
    }
    if (declared !== null && Number(declared) !== size) throw unavailable();
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    if (controller.signal.aborted) throw unavailable();
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  try {
    const operation = (async () => {
      const [raw, hits] = await Promise.all([readText(VORARLBERG_BOUNDARY_URL, false), readText(VORARLBERG_BOUNDARY_HITS_URL, true)]);
      if (controller.signal.aborted) throw unavailable();
      const confirmation = parseHits(hits);
      // A count change requires a new source review, never a first-page map.
      if (confirmation.count !== VORARLBERG_BOUNDARY_LIMITS.features) throw unavailable();
      const result = parseVorarlbergBoundaries(JSON.parse(raw), new Date(now()).toISOString(), source, confirmation);
      if (controller.signal.aborted) throw unavailable();
      return result;
    })();
    const result = await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, VORARLBERG_BOUNDARY_LIMITS.timeoutMs);
    })]);
    if (controller.signal.aborted) throw unavailable();
    return result;
  } catch { throw unavailable(); }
  finally { clearTimeout(timer); controller.abort(); cancel(); for (const reader of readers) { try { reader.releaseLock(); } catch {} } }
}

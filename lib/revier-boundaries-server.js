import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';
import { getKaerntenBoundaryResponse } from './revier-kaernten-server';
import { normalizeExamProfile } from './exam-profile';
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { getRevierBoundarySource } from './revier-boundary-sources';
import { getSolothurnBoundaryKind, SO_ORIGINAL_OBJECT_COUNT } from './revier-solothurn-catalogue';
import { getAargauBoundaryKind, AG_ORIGINAL_OBJECT_COUNT } from './revier-aargau-catalogue';
import { VORARLBERG_BOUNDARY_SOURCE_ID, fetchVorarlbergBoundaries, parseVorarlbergBoundaries } from './revier-vorarlberg-server';
import { AMMERLAND_BOUNDARY_SOURCE_ID, TRIER_BOUNDARY_SOURCE_ID, fetchGermanBoundaries, parseGermanBoundaries } from './revier-german-boundaries-server';
import { fetchStGallenBoundaries, parseStGallenBoundaries } from './revier-stgallen-server';
import { HESSEN_GG_BOUNDARY_SOURCE_ID, fetchHessenGrossGerauBoundaries, parseHessenGrossGerauBoundaries } from './revier-hessen-server';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, fetchChemnitzBoundaries, parseChemnitzBoundaries } from './revier-chemnitz-server';
import { BERN_BOUNDARY_SOURCE_ID, fetchBernBoundaries, parseBernBoundaries } from './revier-bern-server';
import { normalizeRevierBoundarySource, isRevierBoundaryFeatureId } from './revier-provenance';
import { createRevierMapBoundaryResponse, REVIER_MAP_BOUNDARY_LIMITS } from './revier-map-boundaries';
import { getRevierMapBoundaryLimits } from './revier-boundary-limits';
import { RevierError, revierJson } from './revier-server';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { REVIER_BOUNDARY_TRANSPORT_HEADER, REVIER_BOUNDARY_STREAM_TRANSPORT, REVIER_BOUNDARY_STREAM_CHUNK_BYTES } from './revier-boundary-transport';
import { XMLParser, XMLValidator } from 'fast-xml-parser';

import { ZURICH as SOURCE_ZH, ZURICH_COUNT, ZURICH_NOTICE, ZURICH_OVERVIEW, zurichEntry } from './revier-zurich-catalogue';

const SOURCE_LU = 'ch-lu-jagdrevx-20241003';
const SOURCE_WESEL = 'de-nw-wesel-jagdbezirke-20261124', SOURCE_TG = 'ch-tg-jagdreviere-20260106';
const SOURCE_SH = 'ch-sh-jagdreviere-20261125';
const SOURCE_SO = 'ch-so-jagdreviere-20230301';
const SOURCE_AG = 'ch-ag-jagdreviere-20190101';
const URL_AG = 'https://www.ag.ch/geoportal/rest/services/w_jagdreviere/MapServer/0/query';
const AG_COUNT = URL_AG + '?where=1%3D1&returnCountOnly=true&f=json';
const AG_IDS = URL_AG + '?where=1%3D1&returnIdsOnly=true&f=json';
const AG_FEATURES = URL_AG + '?where=1%3D1&outFields=OBJECTID%2CNUMMER%2CNAME&outSR=4326&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=500&f=geojson';
const URL_ZH = 'https://maps.zh.ch/wfs/OGDZHWFS?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms%3Aogd-0084_giszhpub_jagdreviere_f&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A4326&OUTPUTFORMAT=application%2Fjson&COUNT=500&PROPERTYNAME=revnr%2Creviername%2Cjagdbeznr%2Cjagdbezirk%2Cgeometry';
const URL_LU = 'https://public.geo.lu.ch/ogd/rest/services/managed/JAGDREVX_COL_V1_MP/MapServer/1/query';
const LU_COUNT = URL_LU + '?where=1%3D1&returnCountOnly=true&f=json';
const LU_IDS = URL_LU + '?where=1%3D1&returnIdsOnly=true&f=json';
const LU_FEATURES = URL_LU + '?where=1%3D1&outFields=OBJECTID%2CREV_NR%2CSTATUS%2CREV_NAME&outSR=4326&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=500&f=geojson';
const URL_WESEL = 'https://gdi-api.krzn.de/kwes_jagdbezirke/collections/jagdbezirke/items?f=json&profile=rfc7946&limit=10000&properties=gdo_gid%2Cname_jagdbezirk%2Cnr_jagdbezirk%2Cgeometry';
const URL_TG = 'https://ows.geo.tg.ch/geofy_access_proxy/jagdreviere?service=WFS&version=2.0.0&request=GetFeature&typeNames=ms:jagdreviere_Layer&srsName=EPSG:4326&outputFormat=GEOJSON&count=500';
const TG_HITS = 'https://ows.geo.tg.ch/geofy_access_proxy/jagdreviere?service=WFS&version=2.0.0&request=GetFeature&typeNames=ms:jagdreviere_Layer&resultType=hits';
const TG_HITS_MAX_BYTES = 64 * 1024;
const URL_SH = 'https://wfs.geo.sh.ch/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=sh.administrative_einteilungen.jagdreviere&SRSNAME=EPSG:4326&OUTPUTFORMAT=GeoJSON&MAXFEATURES=500';
const SH_HITS = 'https://wfs.geo.sh.ch/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=sh.administrative_einteilungen.jagdreviere&RESULTTYPE=hits';
const SH_FEATURE_PREFIX = 'sh.administrative_einteilungen.jagdreviere.';
const SH_HITS_MAX_BYTES = 64 * 1024;
const SH_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const URL_SO = 'https://geo.so.ch/api/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=ch.so.awjf.jagdreviere&PROPERTYNAME=geometry%2Cnummer%2Caname&MAXFEATURES=100&SRSNAME=EPSG%3A4326&OUTPUTFORMAT=application%2Fvnd.geo%2Bjson';
const SO_HITS = 'https://geo.so.ch/api/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=ch.so.awjf.jagdreviere&RESULTTYPE=hits';
const SO_FEATURE_PREFIX = 'ch.so.awjf.jagdreviere.';
const SO_MAX_FEATURES = 100, SO_IDENTITY_MAX_BYTES = 3 * 1024 * 1024;
export const REVIER_BOUNDARY_SOURCE = getRevierBoundarySource('CH', 'ZH');
export const OFFICIAL_BOUNDARY_MAX_BYTES = 8 * 1024 * 1024;
export const OFFICIAL_BOUNDARY_TIMEOUT_MS = 18000;
const cached = new Map(), pending = new Map();
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
export function validateBoundarySelection(query) {
  if ([...query.keys()].some(key => !['country', 'region', 'id', 'mode'].includes(key)) || ['country', 'region', 'id', 'mode'].some(key => query.getAll(key).length > 1) ||
      !normalizeExamProfile({ country: query.get('country'), region: query.get('region') }) || (query.has('id') && !isRevierBoundaryFeatureId((query.get('country') === 'AT' && query.get('region') === 'K' ? KAERNTEN_SOURCE : getRevierBoundarySource(query.get('country'), query.get('region')))?.id, query.get('id'))) ||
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
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const schaffhausenBbox = value => Array.isArray(value) && value.length === 4 && value.every(coordinate => typeof coordinate === 'number' && Number.isFinite(coordinate)) &&
  Math.abs(value[0]) <= 180 && Math.abs(value[2]) <= 180 && Math.abs(value[1]) <= 90 && Math.abs(value[3]) <= 90 && value[0] <= value[2] && value[1] <= value[3];
function parseThurgauHits(raw) {
  // This tiny empty WFS collection is a count, never a general XML document.
  // Standard XML attribute escapes remain literal; entities are not expanded.
  if (typeof raw !== 'string' || /<!|<\?(?!xml(?:\s|\?))/i.test(raw) || /&(?!(?:amp|lt|gt|apos|quot);)/.test(raw) || XMLValidator.validate(raw) !== true) throw unavailable();
  const value = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false,
    processEntities: false, ignoreDeclaration: true }).parse(raw);
  if (!object(value) || Object.keys(value).length !== 1) throw unavailable();
  const name = Object.keys(value)[0], prefix = /^([A-Za-z_][\w.-]*):FeatureCollection$/.exec(name)?.[1], root = value[name];
  if (!prefix || !object(root) || root[`@_xmlns:${prefix}`] !== 'http://www.opengis.net/wfs/2.0') throw unavailable();
  const allowed = [`@_xmlns:${prefix}`, '@_xmlns:ms', '@_xmlns:gml', '@_xmlns:xsi', '@_xsi:schemaLocation', '@_timeStamp', '@_numberMatched', '@_numberReturned'];
  if (Object.keys(root).some(key => !allowed.includes(key)) ||
      root['@_xmlns:ms'] !== undefined && root['@_xmlns:ms'] !== 'http://mapserver.gis.umn.edu/mapserver' ||
      root['@_xmlns:gml'] !== undefined && root['@_xmlns:gml'] !== 'http://www.opengis.net/gml/3.2' ||
      root['@_xmlns:xsi'] !== undefined && root['@_xmlns:xsi'] !== 'http://www.w3.org/2001/XMLSchema-instance' ||
      root['@_xsi:schemaLocation'] !== undefined && root['@_xmlns:xsi'] !== 'http://www.w3.org/2001/XMLSchema-instance' ||
      !/^[1-9]\d{0,2}$/.test(root['@_numberMatched'] || '') || Number(root['@_numberMatched']) > 500 || root['@_numberReturned'] !== '0') throw unavailable();
  return Object.freeze({ count: Number(root['@_numberMatched']) });
}
function parseSchaffhausenHits(raw) {
  // A separately pinned empty WFS 1.1 collection confirms the complete count.
  // Namespace/schema URLs remain inert metadata; no entities are expanded.
  if (typeof raw !== 'string' || /<!|<\?(?!xml(?:\s|\?))/i.test(raw) || /&(?!(?:amp|lt|gt|apos|quot);)/.test(raw) || XMLValidator.validate(raw) !== true) throw unavailable();
  const value = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false,
    processEntities: false, ignoreDeclaration: true }).parse(raw);
  if (!object(value) || Object.keys(value).length !== 1) throw unavailable();
  const name = Object.keys(value)[0], prefix = /^([A-Za-z_][\w.-]*):FeatureCollection$/.exec(name)?.[1], root = value[name];
  if (!prefix || !object(root) || root[`@_xmlns:${prefix}`] !== 'http://www.opengis.net/wfs') throw unavailable();
  const namespaces = { ogc: 'http://www.opengis.net/ogc', gml: 'http://www.opengis.net/gml', ows: 'http://www.opengis.net/ows',
    xlink: 'http://www.w3.org/1999/xlink', qgs: 'http://www.qgis.org/gml', xsi: 'http://www.w3.org/2001/XMLSchema-instance' };
  const allowed = [`@_xmlns:${prefix}`, ...Object.keys(namespaces).map(key => `@_xmlns:${key}`), '@_xsi:schemaLocation', '@_timeStamp', '@_numberOfFeatures'];
  if (Object.keys(root).some(key => !allowed.includes(key)) ||
      Object.entries(namespaces).some(([key, uri]) => root[`@_xmlns:${key}`] !== undefined && root[`@_xmlns:${key}`] !== uri) ||
      root['@_xsi:schemaLocation'] !== undefined && root['@_xmlns:xsi'] !== namespaces.xsi ||
      !/^[1-9]\d{0,2}$/.test(root['@_numberOfFeatures'] || '') || Number(root['@_numberOfFeatures']) > 500) throw unavailable();
  return Object.freeze({ count: Number(root['@_numberOfFeatures']) });
}
export function parseOfficialBoundaries(value, fetchedAt, source = REVIER_BOUNDARY_SOURCE, confirmation = null) {
  if (source?.id === BERN_BOUNDARY_SOURCE_ID) return parseBernBoundaries(value, source);
  if (source?.id === CHEMNITZ_BOUNDARY_SOURCE_ID) return parseChemnitzBoundaries(value, fetchedAt, source, confirmation);
  if (source?.id === HESSEN_GG_BOUNDARY_SOURCE_ID) return parseHessenGrossGerauBoundaries(value, fetchedAt, source, confirmation);
  if (source?.id === 'ch-sg-jagdreviere-20240819' && getRevierBoundarySource(source.country, source.region)?.id === source.id) return parseStGallenBoundaries(value, source);
  if ([AMMERLAND_BOUNDARY_SOURCE_ID, TRIER_BOUNDARY_SOURCE_ID].includes(source?.id) && getRevierBoundarySource(source.country, source.region)?.id === source.id) return parseGermanBoundaries(value, fetchedAt, source, confirmation);
  if (source?.id === VORARLBERG_BOUNDARY_SOURCE_ID && getRevierBoundarySource(source.country, source.region)?.id === source.id) return parseVorarlbergBoundaries(value, fetchedAt, source, confirmation);
  const lu = source?.id === SOURCE_LU, wesel = source?.id === SOURCE_WESEL, tg = source?.id === SOURCE_TG, sh = source?.id === SOURCE_SH, so = source?.id === SOURCE_SO, ag = source?.id === SOURCE_AG;
  if (!source || ![SOURCE_ZH, SOURCE_LU, SOURCE_WESEL, SOURCE_TG, SOURCE_SH, SOURCE_SO, SOURCE_AG].includes(source.id) || getRevierBoundarySource(source.country, source.region)?.id !== source.id ||
      !value || value.type !== 'FeatureCollection' || !Array.isArray(value.features) || !value.features.length || value.features.length > 500 || !noNext(value) || !knownCrs(value)) throw unavailable();
  if (so && value.features.length > SO_MAX_FEATURES) throw unavailable();
  let numberMatched, numberReturned;
  if (lu || ag) {
    if (!confirmation || !Number.isSafeInteger(confirmation.count) || confirmation.count !== value.features.length || !Array.isArray(confirmation.objectIds) ||
        confirmation.objectIds.length !== confirmation.count || confirmation.objectIdFieldName !== 'OBJECTID' || !noNext(confirmation) ||
        confirmation.objectIds.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(confirmation.objectIds).size !== confirmation.count) throw unavailable();
    const actualIds = value.features.map(feature => feature?.properties?.OBJECTID);
    if (actualIds.some(id => !Number.isSafeInteger(id) || !confirmation.objectIds.includes(id)) || new Set(actualIds).size !== actualIds.length) throw unavailable();
    if (ag && (!object(value) || Object.keys(value).length !== 2 || !Object.hasOwn(value, 'type') || !Object.hasOwn(value, 'features') ||
        !object(confirmation) || Object.keys(confirmation).length !== 3)) throw unavailable();
    numberMatched = confirmation.count; numberReturned = value.features.length;
  } else if (tg) {
    if (!object(confirmation) || Object.keys(confirmation).length !== 1 || !Number.isSafeInteger(confirmation.count) || confirmation.count !== value.features.length ||
        value.name !== 'jagdreviere_Layer' || Object.keys(value).some(key => !['type', 'features', 'name', 'numberMatched', 'numberReturned', 'crs'].includes(key)) ||
        !Number.isSafeInteger(value.numberMatched) || value.numberMatched !== confirmation.count ||
        value.numberReturned !== undefined && (!Number.isSafeInteger(value.numberReturned) || value.numberReturned !== value.features.length)) throw unavailable();
    numberMatched = confirmation.count; numberReturned = value.features.length;
  } else if (sh || so) {
    if (!object(confirmation) || Object.keys(confirmation).length !== 1 || !Number.isSafeInteger(confirmation.count) || confirmation.count !== value.features.length ||
        !object(value) || Object.keys(value).length !== 3 || !['type', 'bbox', 'features'].every(key => Object.hasOwn(value, key)) ||
        !schaffhausenBbox(value.bbox)) throw unavailable();
    // Provider bbox metadata is more precise than its WGS84 point output.
    // It never replaces, clips or rounds the independently validated geometry.
    numberMatched = confirmation.count; numberReturned = value.features.length;
  } else {
    if (!Number.isSafeInteger(value.numberMatched) || value.numberMatched !== value.features.length ||
        (wesel || value.numberReturned !== undefined) && (!Number.isSafeInteger(value.numberReturned) || value.numberReturned !== value.features.length)) throw unavailable();
    numberMatched = value.numberMatched; numberReturned = value.numberReturned ?? null;
  }
  const ids = new Set(), tgObjectIds = new Set(), shObjectIds = new Set(), soObjectIds = new Set(), budget = createRevierGeometryBudget(12000000);
  const entries = value.features.map(feature => {
    const properties = feature?.properties, id = String(lu ? properties?.REV_NR ?? '' : ag ? properties?.NUMMER ?? '' : wesel ? feature.id ?? '' : tg ? properties?.irnummer ?? '' : sh || so ? properties?.nummer ?? '' : properties?.revnr ?? '');
    const name = lu ? properties?.REV_NAME : ag ? properties?.NAME : wesel ? properties?.name_jagdbezirk : tg ? properties?.rname : sh ? properties?.name : so ? properties?.aname : properties?.reviername;
    if (feature?.type !== 'Feature' || !/^\d{1,6}$/.test(id) || ids.has(id) || typeof name !== 'string' || !name.trim() || name.length > 160 || /[\u0000-\u001f\u007f]/.test(name)) throw unavailable();
    if (lu && !['0', '1', '2'].includes(properties.STATUS)) throw unavailable();
    if (ag && (!object(properties) || Object.keys(properties).length !== 3 || !['OBJECTID', 'NUMMER', 'NAME'].every(key => Object.hasOwn(properties, key)) ||
        !Number.isSafeInteger(properties.NUMMER) || properties.NUMMER < 1 || name !== name.trim() ||
        !object(feature) || Object.keys(feature).length !== 4 || !['type', 'id', 'geometry', 'properties'].every(key => Object.hasOwn(feature, key)) ||
        feature.id !== properties.OBJECTID)) throw unavailable();
    if (tg) {
      if (!object(properties) || Object.keys(properties).length !== 3 || !['ogc_fid', 'rname', 'irnummer'].every(key => Object.hasOwn(properties, key)) ||
          !object(feature) || Object.keys(feature).length !== 3 || !['type', 'properties', 'geometry'].every(key => Object.hasOwn(feature, key)) ||
          typeof properties.irnummer !== 'string' || typeof properties.ogc_fid !== 'string' || !/^\d{1,6}$/.test(properties.ogc_fid) || tgObjectIds.has(properties.ogc_fid)) throw unavailable();
      tgObjectIds.add(properties.ogc_fid);
    }
    if (sh) {
      if (!object(properties) || Object.keys(properties).length !== 3 || !['name', 'nummer', 'uuid'].every(key => Object.hasOwn(properties, key)) ||
          !object(feature) || Object.keys(feature).length !== 5 || !['type', 'id', 'bbox', 'geometry', 'properties'].every(key => Object.hasOwn(feature, key)) || !schaffhausenBbox(feature.bbox) ||
          typeof properties.nummer !== 'string' || typeof properties.uuid !== 'string' || !SH_UUID.test(properties.uuid) ||
          feature.id !== SH_FEATURE_PREFIX + properties.uuid || shObjectIds.has(properties.uuid.toLowerCase())) throw unavailable();
      shObjectIds.add(properties.uuid.toLowerCase());
    }
    if (so) {
      if (!object(properties) || Object.keys(properties).length !== 2 || !['nummer', 'aname'].every(key => Object.hasOwn(properties, key)) ||
          !object(feature) || Object.keys(feature).length !== 5 || !['type', 'id', 'bbox', 'geometry', 'properties'].every(key => Object.hasOwn(feature, key)) || !schaffhausenBbox(feature.bbox) ||
          !Number.isSafeInteger(properties.nummer) || properties.nummer < 1 || name !== name.trim() ||
          typeof feature.id !== 'string' || !/^[1-9]\d{0,5}$/.test(feature.id.slice(SO_FEATURE_PREFIX.length)) || !feature.id.startsWith(SO_FEATURE_PREFIX) || soObjectIds.has(feature.id)) throw unavailable();
      soObjectIds.add(feature.id);
    }
    const zurich = source.id === SOURCE_ZH;
    const record = zurich ? zurichEntry(id, name) : null;
    if (zurich && (!record || !Number.isSafeInteger(properties.revnr) ||
        Object.keys(properties).length !== 4 || !['revnr','reviername','jagdbeznr','jagdbezirk'].every(key => Object.hasOwn(properties, key)) ||
        properties.jagdbeznr !== record.code || properties.jagdbezirk !== record.district)) throw unavailable();
    const cataloguedKind = so ? getSolothurnBoundaryKind(properties.nummer, name) : ag ? getAargauBoundaryKind(properties.NUMMER, name) : null;
    if ((so || ag) && cataloguedKind === null) throw unavailable();
    const kind = zurich ? record.kind : lu ? ({ '0': 'territory', '1': 'federal-ban', '2': 'cantonal-ban' })[properties.STATUS] : so || ag ? cataloguedKind : 'territory';
    const districtNumber = wesel ? properties.nr_jagdbezirk : null;
    if (wesel && (typeof districtNumber !== 'string' || !districtNumber.trim() || districtNumber.length > 80 || /[\u0000-\u001f\u007f]/.test(districtNumber))) throw unavailable();
    ids.add(id);
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    if (zurich && id === '181' && boundary) throw unavailable();
    return Object.freeze({ id, name: name.trim(), kind, boundary, ...(wesel ? { districtNumber: districtNumber.trim() } : {}),
      status: boundary ? 'ready' : 'unsupported',
      message: kind === 'reference-area' ? ZURICH_NOTICE : kind === 'special-area' ? 'Als Schongebiet bezeichnetes Originalobjekt; nicht als Jagdrevier übernehmbar. Die genaue örtliche Regelung ist gesondert zu prüfen.' : kind !== 'territory' ? 'Als Banngebiet bezeichnetes Originalobjekt; nicht als Jagdrevier übernehmbar.' : boundary ? 'Vollständige Geometrie abrufbar; Datenstand und örtliche Geltung weiterhin prüfen.' : 'Diese Geometrie wird noch nicht vollständig unterstützt. Sie wird nicht vereinfacht oder teilweise übernommen.' });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries),
    completeness: Object.freeze({ numberMatched, numberReturned, featureCount: value.features.length, complete: true,
      territories: entries.filter(entry => entry.kind === 'territory').length,
      protectedAreas: entries.filter(entry => entry.kind !== 'territory' && entry.kind !== 'reference-area').length,
      ...(source.id === SOURCE_ZH ? { referenceAreas: entries.filter(entry => entry.kind === 'reference-area').length } : {}),
      ready: entries.filter(entry => entry.status === 'ready').length,
      unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
// AGIS replaced the live layer with the 2027–2034 boundaries before the end
// of 2026. Keep the three original responses together for the 2019 source.
// fetchedAt is the completion time of the saved AGIS download (UTC).
async function readAargauArchive(source, signal) {
  const file = await open(join(process.cwd(), 'data/geodata/ag-jagdreviere-20190101.json.gz'), 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size !== 1634950) throw unavailable();
    const bytes = await file.readFile({ signal });
    if (createHash('sha256').update(bytes).digest('hex') !== '71775eeef9e4abb61a064832df60239c4fe1ddefd975362e52b986e97a96fcd0') throw unavailable();
    const archive = JSON.parse(gunzipSync(bytes, { maxOutputLength: OFFICIAL_BOUNDARY_MAX_BYTES }).toString('utf8'));
    if (archive.sourceId !== source.id || archive.datasetDate !== source.datasetDate || archive.fetchedAt !== '2026-12-02T15:01:02.940Z') throw unavailable();
    return archive;
  } finally { await file.close(); }
}

export async function fetchOfficialBoundaries({ country = 'CH', region = 'ZH', fetcher = fetch, now = Date.now, useCache = true } = {}) {
  const source = getRevierBoundarySource(country, region); if (!source) throw unavailable();
  // An explicitly supplied provider transport cannot seed the archive cache.
  const archivedAG = source.id === SOURCE_AG && fetcher === fetch;
  const cacheKey = source.id === SOURCE_AG && !archivedAG ? SOURCE_AG + ':provider' : source.id, old = cached.get(cacheKey);
  if (useCache && old && old.expires > now()) return old.value;
  if (useCache && pending.has(cacheKey)) return pending.get(cacheKey);
  const job = (async () => {
    if (source.id === BERN_BOUNDARY_SOURCE_ID) {
      const value = await fetchBernBoundaries({ source });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    }
    if (source.id === CHEMNITZ_BOUNDARY_SOURCE_ID) {
      const value = await fetchChemnitzBoundaries({ source, fetcher, now });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    }
    if (source.id === HESSEN_GG_BOUNDARY_SOURCE_ID) {
      const value = await fetchHessenGrossGerauBoundaries({ source, fetcher, now });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    }
    if (source.id === 'ch-sg-jagdreviere-20240819') {
      const value = await fetchStGallenBoundaries({ source });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    }
    if ([AMMERLAND_BOUNDARY_SOURCE_ID, TRIER_BOUNDARY_SOURCE_ID].includes(source.id)) {
      const value = await fetchGermanBoundaries({ source, fetcher, now });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 60 * 60 * 1000 });
      return value;
    }
    if (source.id === VORARLBERG_BOUNDARY_SOURCE_ID) {
      const value = await fetchVorarlbergBoundaries({ source, fetcher, now });
      if (useCache) cached.set(cacheKey, { value, expires: now() + 3600000 });
      return value;
    }
    const controller = new AbortController(), readers = new Set(); let timer, size = 0;
    const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
    async function readText(url, xml = false) {
      const response = await fetcher(url, { redirect: 'error', signal: controller.signal, headers: { Accept: xml ? 'application/gml+xml, application/xml, text/xml' : 'application/json, application/geo+json', 'Accept-Encoding': 'identity' } });
      const type = response.headers.get('content-type') || '';
      const mime = xml ? (source.id === SOURCE_TG && url === TG_HITS || source.id === SOURCE_SH && url === SH_HITS || source.id === SOURCE_SO && url === SO_HITS) && /^(?:text\/xml|application\/(?:gml\+)?xml)(?:\s*;|$)/i.test(type)
        : /^application\/(?:geo\+)?json(?:;|$)/i.test(type) || source.id === SOURCE_TG && url === URL_TG && /^text\/html;\s*charset=utf-8\s*$/i.test(type) ||
          (source.id === SOURCE_SH && url === URL_SH || source.id === SOURCE_SO && url === URL_SO) && /^application\/vnd\.geo\+json(?:;\s*charset=utf-8)?\s*$/i.test(type);
      // The reviewed SO/AG services use identity coding. Requiring it lets the
      // existing streamed reader measure both wire and decoded bytes exactly.
      const soEncoding = response.headers.get('content-encoding');
      if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url ||
          !mime || [SOURCE_SO, SOURCE_AG].includes(source.id) && soEncoding !== null && soEncoding !== 'identity') {
        try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} throw unavailable();
      }
      const declared = response.headers.get('content-length');
      const ownLimit = xml ? source.id === SOURCE_SH || source.id === SOURCE_SO ? SH_HITS_MAX_BYTES : TG_HITS_MAX_BYTES : source.id === SOURCE_SO ? SO_IDENTITY_MAX_BYTES : OFFICIAL_BOUNDARY_MAX_BYTES;
      if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > ownLimit)) {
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
        if (size > OFFICIAL_BOUNDARY_MAX_BYTES || ownSize > ownLimit) throw unavailable();
        chunks.push(result.value);
      }
      const encoding = response.headers.get('content-encoding');
      if (declared !== null && (!encoding || encoding === 'identity') && Number(declared) !== ownSize) throw unavailable();
      const bytes = new Uint8Array(ownSize); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      if (controller.signal.aborted) throw unavailable();
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    async function readJson(url) { return JSON.parse(await readText(url)); }
    try {
      const operation = (async () => {
        let payload, confirmation = null, archive;
        if (source.id === SOURCE_LU) {
          const [count, ids, features] = await Promise.all([readJson(LU_COUNT), readJson(LU_IDS), readJson(LU_FEATURES)]);
          if (!noNext(count) || !noNext(ids) || count.error || ids.error) throw unavailable();
          confirmation = { ...ids, count: count.count }; payload = features;
        } else if (source.id === SOURCE_AG) {
          if (archivedAG) archive = await readAargauArchive(source, controller.signal);
          const [count, ids, features] = archive ? [archive.count, archive.ids, archive.features]
            : await Promise.all([readJson(AG_COUNT), readJson(AG_IDS), readJson(AG_FEATURES)]);
          if (!object(count) || Object.keys(count).length !== 1 || !Object.hasOwn(count, 'count') || !object(ids) ||
              Object.keys(ids).length !== 2 || !Object.hasOwn(ids, 'objectIdFieldName') || !Object.hasOwn(ids, 'objectIds')) throw unavailable();
          confirmation = { ...ids, count: count.count }; payload = features;
        } else if (source.id === SOURCE_TG) {
          const [features, hits] = await Promise.all([readJson(URL_TG), readText(TG_HITS, true)]);
          payload = features; confirmation = parseThurgauHits(hits);
        } else if (source.id === SOURCE_SH) {
          const [features, hits] = await Promise.all([readJson(URL_SH), readText(SH_HITS, true)]);
          payload = features; confirmation = parseSchaffhausenHits(hits);
        } else if (source.id === SOURCE_SO) {
          const [features, hits] = await Promise.all([readJson(URL_SO), readText(SO_HITS, true)]);
          payload = features; confirmation = parseSchaffhausenHits(hits);
          if (confirmation.count > SO_MAX_FEATURES) throw unavailable();
        } else if (source.id === SOURCE_ZH) payload = await readJson(URL_ZH);
        else if (source.id === SOURCE_WESEL) payload = await readJson(URL_WESEL);
        else throw unavailable();
        if (controller.signal.aborted) throw unavailable();
        const value = parseOfficialBoundaries(payload, archive?.fetchedAt ?? new Date(now()).toISOString(), source, confirmation);
        if (source.id === SOURCE_ZH && value.entries.length !== ZURICH_COUNT) throw unavailable();
        if (source.id === SOURCE_SO && (value.entries.length !== SO_ORIGINAL_OBJECT_COUNT ||
            new Set(value.entries.map(entry => entry.id)).size !== SO_ORIGINAL_OBJECT_COUNT ||
            value.completeness.territories !== 66 || value.completeness.protectedAreas !== 6)) throw unavailable();
        if (source.id === SOURCE_AG && (value.entries.length !== AG_ORIGINAL_OBJECT_COUNT ||
            value.completeness.territories !== 178 || value.completeness.protectedAreas !== 2 ||
            archivedAG && value.completeness.ready !== AG_ORIGINAL_OBJECT_COUNT)) throw unavailable();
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
  if (selection.country === 'AT' && selection.region === 'K') return getKaerntenBoundaryResponse(selection);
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
    if ([CHEMNITZ_BOUNDARY_SOURCE_ID, BERN_BOUNDARY_SOURCE_ID, SOURCE_ZH].includes(source.id) && entry.kind === 'reference-area') throw new RevierError('REVIER_BOUNDARY_REFERENCE', 422, entry.message);
    if (entry.kind !== 'territory') throw new RevierError('REVIER_BOUNDARY_PROTECTED', 422, entry.message);
    if (!entry.boundary) throw new RevierError('REVIER_BOUNDARY_UNSUPPORTED', 422, entry.message);
    const boundarySource = normalizeRevierBoundarySource({ sourceId: source.id, featureId: entry.id, datasetDate: source.datasetDate, fetchedAt: result.fetchedAt, changed: false }, selection);
    if (!boundarySource) throw unavailable();
    return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entry, boundarySource };
  }
  return { available: true, source: result.source, fetchedAt: result.fetchedAt, completeness: result.completeness, entries: result.entries.map(({ boundary, ...entry }) => entry), message: source.id === SOURCE_ZH ? ZURICH_OVERVIEW : source.id === BERN_BOUNDARY_SOURCE_ID ? 'Bern: 17 Wildräume zur Wildbewirtschaftung, keine privaten Pachtreviere. Diese Ebene weist keine Schutzgebietsregeln aus; überlagernde Schutzgebiete und örtliche Regeln gesondert prüfen. Nachführung 1. Januar 2026. Keine Übernahme als eigenes Jagdrevier, keine Rechtswirkung oder Bestätigung einer Jagdberechtigung.' : source.id === SOURCE_AG ? 'Aargau: Datenstand 1. Januar 2019, Pachtperiode 2019–2026. Für 2027–2034 gelten geänderte Grenzen; diese Ebene ist dafür nicht bestätigt. Schonreviere sind nicht als normales Jagdrevier übernehmbar.' : 'Datierter amtlicher Datensatz als Importquelle. Er ist nicht als aktuelles Revierverzeichnis bestätigt; neuere Verzeichnisse können abweichen. Der Abrufzeitpunkt bestätigt keine rechtliche Aktualität der Grenzen.' };
}

// List/detail and legacy map clients retain their existing JSON/gzip contract.
// Current map clients negotiate bounded UTF-8 JSON streaming, with exactly the
// same complete catalogue instead of dropping features for a hosting limit.
export function officialBoundaryHttpResponse(value, { streamJSON = false } = {}) {
  if (value.mode !== 'map') return revierJson(value);
  const limits = getRevierMapBoundaryLimits(value.source?.id);
  const decoded = Buffer.from(JSON.stringify(value), 'utf8');
  if (decoded.byteLength > limits.bytes) throw unavailable();
  if (streamJSON === true) {
    // Let the HTTP platform handle content coding instead of relying on a
    // browser/native bridge to decode application-managed gzip. Streaming also
    // avoids buffering a complete >4.5MB response in the hosting gateway.
    const headers = new Headers(revierJson(null).headers);
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set(REVIER_BOUNDARY_TRANSPORT_HEADER, REVIER_BOUNDARY_STREAM_TRANSPORT);
    headers.append('Vary', REVIER_BOUNDARY_TRANSPORT_HEADER);
    headers.delete('Content-Encoding'); headers.delete('Content-Length');
    let offset = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (offset >= decoded.byteLength) { controller.close(); return; }
        const end = Math.min(offset + REVIER_BOUNDARY_STREAM_CHUNK_BYTES, decoded.byteLength);
        controller.enqueue(decoded.subarray(offset, end)); offset = end;
      },
      cancel() { offset = decoded.byteLength; },
    });
    return new Response(body, { status: 200, headers });
  }
  if (decoded.byteLength <= limits.wireBytes) return revierJson(value);
  let compressed;
  try { compressed = gzipSync(decoded, { level: 6, maxOutputLength: limits.wireBytes + 1 }); }
  catch { throw unavailable(); }
  if (compressed.byteLength > limits.wireBytes) throw unavailable();
  const headers = new Headers(revierJson(null).headers);
  headers.set('Content-Encoding', 'gzip');
  headers.set('Content-Length', String(compressed.byteLength));
  return new Response(compressed, { status: 200, headers });
}

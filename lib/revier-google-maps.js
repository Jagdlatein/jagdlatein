// Official Maps JavaScript API only. Loading is an explicit, session-scoped UI action.
// The browser key is public configuration; restrict it to Maps JavaScript API,
// Geocoding API (for explicit town searches) and the actual HTTPS application
// origins in Google Cloud before enabling rollout.
import { aargauKind, isAargau } from './revier-swiss-numbers';
import { KAERNTEN_SOURCE, getKaerntenBoundaryEntry } from './revier-kaernten-catalogue';
import { REVIER_BOUNDARY_SOURCES } from './revier-boundary-sources';
import { HERNE, MUENSTER, ESSEN, NIENBURG, STEINFURT, MOENCHENGLADBACH_ARCHIVE, KREFELD, KLEVE, VIERSEN, ZUG, FREIBURG, OSTERHOLZ, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS, isDrawableRegionalReference, regionalTerritoryId } from './revier-regional-sources';
import { ZURICH, zurichEntry, zurichSelectable } from './revier-zurich-catalogue';
import { CHEMNITZ_BOUNDARY_SOURCE_ID } from './revier-chemnitz-catalogue';
import { BERN_BOUNDARY_SOURCE_ID, getBernBoundaryEntry } from './revier-bern-catalogue';
import { getRevierMapBoundaryLimits } from './revier-boundary-limits';
import { isRevierMeasurePoint } from './revier-map-measure';

// Each catalogue remains independently validated. The display can now combine
// the released catalogues, plus at most ten other own shapes and the active one.
export const REVIER_GOOGLE_BOUNDARY_LIMITS = Object.freeze({
  features: REVIER_BOUNDARY_SOURCES.reduce((total, source) => total + getRevierMapBoundaryLimits(source.id).features, 11),
  positions: REVIER_BOUNDARY_SOURCES.reduce((total, source) => total + getRevierMapBoundaryLimits(source.id).positions, 11 * 8192),
});
const loaders = new WeakMap();
let callbackNumber = 0;
const keyPattern = /^AIza[A-Za-z0-9_-]{25,80}$/;

export function getRevierGoogleMapsConfig(configuration = {
  enabled: process.env.NEXT_PUBLIC_REVIER_GOOGLE_MAPS_ENABLED,
  apiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
}) {
  return configuration?.enabled === 'true' && typeof configuration.apiKey === 'string' && keyPattern.test(configuration.apiKey)
    ? Object.freeze({ apiKey: configuration.apiKey }) : null;
}

export function loadRevierGoogleMaps(apiKey, documentObject = typeof document === 'undefined' ? null : document) {
  if (typeof apiKey !== 'string' || !keyPattern.test(apiKey) || !documentObject?.defaultView || !documentObject.head)
    return Promise.reject(new Error('Google Maps ist nicht eingerichtet.'));
  const previous = loaders.get(documentObject);
  if (previous) return previous.apiKey === apiKey ? previous.promise : Promise.reject(new Error('Die Kartenkonfiguration hat sich geändert.'));
  const win = documentObject.defaultView;
  // Do not silently adopt an SDK installed with an unknown key or configuration.
  if (win.google?.maps) return Promise.reject(new Error('Eine andere Google-Karte ist bereits geladen. Bitte die Seite neu öffnen.'));
  const callback = `__jagdlateinRevierMaps${++callbackNumber}`;
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  const record = { apiKey, promise, failures: new Set(), authFailed: false }; loaders.set(documentObject, record);
  const script = documentObject.createElement('script');
  let settled = false, timer;
  const previousAuthFailure = win.gm_authFailure;
  const authFailure = () => {
    record.authFailed = true;
    // Keep any earlier host callback working without allowing it to suppress ours.
    try { if (typeof previousAuthFailure === 'function') previousAuthFailure(); } catch { /* independent host callback */ }
    for (const listener of [...record.failures]) { try { listener(); } catch { /* isolate subscribers */ } }
    finish(new Error('Google Maps ist für diese Website nicht freigeschaltet.'));
  };
  win.gm_authFailure = authFailure;
  function finish(error) {
    if (settled) return;
    settled = true; win.clearTimeout(timer); script.onerror = null; delete win[callback];
    if (error) {
      script.remove();
      if (!record.authFailed) { loaders.delete(documentObject); if (win.gm_authFailure === authFailure) { if (previousAuthFailure === undefined) delete win.gm_authFailure; else win.gm_authFailure = previousAuthFailure; } }
      reject(error);
    }
    else resolve(win.google.maps);
  }
  win[callback] = () => finish(typeof win.google?.maps?.Map === 'function' && typeof win.google?.maps?.Data === 'function'
    ? null : new Error('Google Maps konnte nicht gestartet werden.'));
  script.onerror = () => finish(new Error('Google Maps konnte nicht geladen werden.'));
  const url = new URL('https://maps.googleapis.com/maps/api/js');
  // 3.67 includes Google's December 2026 touch/pinch fixes; the 3.66 quarterly
  // channel does not receive normal fixes during the quarter.
  url.search = new URLSearchParams({ key: apiKey, callback, loading: 'async', v: '3.67', language: 'de', auth_referrer_policy: 'origin' }).toString();
  script.src = url.href; script.async = true; script.referrerPolicy = 'strict-origin-when-cross-origin';
  const nonce = documentObject.querySelector('script[nonce]')?.nonce;
  if (nonce) script.nonce = nonce;
  script.dataset.jagdlateinGoogleMaps = 'true';
  timer = win.setTimeout(() => finish(new Error('Google Maps antwortet nicht. Bitte erneut laden.')), 20000);
  documentObject.head.appendChild(script);
  return promise;
}

export function watchRevierGoogleMapsFailure(listener, documentObject = typeof document === 'undefined' ? null : document) {
  const record = documentObject && loaders.get(documentObject);
  if (!record || typeof listener !== 'function') return () => {};
  record.failures.add(listener);
  if (record.authFailed) listener();
  return () => record.failures.delete(listener);
}

function geometryCopy(geometry, budget) {
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) throw new Error('Ungültige Kartengrenze.');
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || !polygons.length) throw new Error('Leere Kartengrenze.');
  const copied = polygons.map(polygon => {
    if (!Array.isArray(polygon) || !polygon.length) throw new Error('Leeres Polygon.');
    return polygon.map(ring => {
      if (!Array.isArray(ring) || ring.length < 4) throw new Error('Ungültiger Grenzring.');
      const result = ring.map(point => {
        if (++budget.positions > REVIER_GOOGLE_BOUNDARY_LIMITS.positions || !Array.isArray(point) || ![2, 3].includes(point.length) || !point.every(Number.isFinite) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 85.0511287798066) throw new Error('Ungültige Kartenposition.');
        // Display-only XY projection of valid 3D imports. Every ring vertex is
        // retained in order; the saved original, including altitude, is untouched.
        return [point[0], point[1]];
      });
      if (result[0][0] !== result.at(-1)[0] || result[0][1] !== result.at(-1)[1]) throw new Error('Offener Grenzring.');
      return result;
    });
  });
  return { type: geometry.type, coordinates: geometry.type === 'Polygon' ? copied[0] : copied };
}

// Only coordinates, display roles and opaque per-render ordinals enter the SDK.
// Names, account identifiers, original record IDs and comments stay in React.
export function createRevierGoogleFeatures(boundaries = [], markers = [], weather = null, measurement = null) {
  if (!Array.isArray(boundaries) || boundaries.length > REVIER_GOOGLE_BOUNDARY_LIMITS.features || !Array.isArray(markers) || markers.length > 150) throw new Error('Zu viele Kartenobjekte.');
  const features = [], lookup = new Map(), budget = { positions: 0 };
  boundaries.forEach((item, index) => {
    const bernPrefix = `official:${BERN_BOUNDARY_SOURCE_ID}:`, bernKey = typeof item?.key === 'string' && item.key.startsWith(bernPrefix);
    const bernEntry = bernKey ? getBernBoundaryEntry(item.key.slice(bernPrefix.length)) : null;
    const kaerntenPrefix = `official:${KAERNTEN_SOURCE.id}:`, kaerntenKey = typeof item?.key === 'string' && item.key.startsWith(kaerntenPrefix);
    const kaerntenEntry = kaerntenKey ? getKaerntenBoundaryEntry(item.key.slice(kaerntenPrefix.length)) : null;
    const parts = typeof item?.key === 'string' && item.key.startsWith('official:') ? item.key.split(':') : [];
    const reference = parts.length === 3 && (parts[1] === ZURICH
      ? zurichEntry(parts[2])?.kind === 'reference-area' : isDrawableRegionalReference(parts[1], parts[2]));
    if (isAargau(parts[1])) {
      const kind = parts.length === 3 && aargauKind(parts[1], parts[2]);
      if (!kind || item.role !== (kind === 'territory' ? 'official' : 'protected')) throw new Error('Ungültige Kartenebene.');
    }
    if (parts[1] === ZURICH && (parts.length !== 3 ||
        (reference ? item.role !== 'reference' : item.role !== 'official' || !zurichSelectable(parts[2])))) {
      throw new Error('Ungültige Kartenebene.');
    }
    if ([HERNE, MUENSTER, ESSEN, NIENBURG, STEINFURT, MOENCHENGLADBACH_ARCHIVE, KREFELD, KLEVE, VIERSEN, ZUG, FREIBURG, OSTERHOLZ, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS].includes(parts[1]) &&
        (parts.length !== 3 || !(reference ? item.role === 'reference' : item.role === 'official' && regionalTerritoryId(parts[1], parts[2])))) {
      throw new Error('Ungültige Kartenebene.');
    }
    if (!item || !['active', 'own', 'official', 'protected', 'reference'].includes(item.role) || typeof item.key !== 'string' ||
        bernKey && !bernEntry || kaerntenKey && (!kaerntenEntry || kaerntenEntry.status !== 'ready' || item.role !== (kaerntenEntry.kind === 'reference-area' ? 'reference' : 'official')) || (item.role === 'reference') !== (item.key === `official:${CHEMNITZ_BOUNDARY_SOURCE_ID}:15` || reference || !!bernEntry || kaerntenEntry?.kind === 'reference-area')) throw new Error('Ungültige Kartenebene.');
    const id = `b${index}`;
    features.push({ type: 'Feature', id, properties: { role: item.role }, geometry: geometryCopy(item.geometry, budget) });
    lookup.set(id, { kind: 'boundary', key: item.key });
  });
  markers.forEach((item, index) => {
    if (!item || !['facility', 'camera', 'observation', 'cluster'].includes(item.role) || typeof item.key !== 'string' || !Array.isArray(item.position) || item.position.length !== 2 || !item.position.every(Number.isFinite) || Math.abs(item.position[0]) > 180 || Math.abs(item.position[1]) > 85.0511287798066) throw new Error('Ungültiger Kartenpunkt.');
    const id = `p${index}`;
    features.push({ type: 'Feature', id, properties: { role: item.role }, geometry: { type: 'Point', coordinates: [...item.position] } });
    lookup.set(id, { kind: 'marker', key: item.key });
  });
  if (weather !== null && weather !== undefined) {
    if (!Array.isArray(weather.point) || weather.point.length !== 2 || !Number.isFinite(weather.point[0]) || !Number.isFinite(weather.point[1]) || weather.point[0] < 5 || weather.point[0] > 18 || weather.point[1] < 45 || weather.point[1] > 56 ||
        weather.flowBearing !== null && (!Number.isFinite(weather.flowBearing) || weather.flowBearing < 0 || weather.flowBearing >= 360)) throw new Error('Ungültiger Wetterpunkt.');
    // One actual coarsened forecast point, never a grid of invented wind arrows.
    features.push({ type: 'Feature', id: 'weather', properties: { role: 'weather', flowBearing: weather.flowBearing }, geometry: { type: 'Point', coordinates: [...weather.point] } });
  }
  if (measurement !== null && measurement !== undefined) {
    if (!measurement || typeof measurement !== 'object' || Array.isArray(measurement) || ![Object.prototype, null].includes(Object.getPrototypeOf(measurement)) ||
        Object.keys(measurement).length !== 1 || !Object.hasOwn(measurement, 'points')) throw new Error('Ungültige Messpunkte.');
    const input = measurement.points, count = input?.length;
    if (!Array.isArray(input) || !Number.isInteger(count) || count < 0 || count > 2) throw new Error('Ungültige Messpunkte.');
    const points = [];
    for (let index = 0; index < count; index++) {
      const source = input[index];
      if (!Array.isArray(source) || source.length !== 2) throw new Error('Ungültige Messpunkte.');
      const point = [source[0], source[1]];
      if (!isRevierMeasurePoint(point) || Math.abs(point[1]) > 85.0511287798066) throw new Error('Ungültige Messpunkte.');
      points.push(point);
    }
    points.forEach((point, index) => features.push({ type: 'Feature', id: `m${index}`, properties: { role: 'measurement-point' }, geometry: { type: 'Point', coordinates: point } }));
    if (points.length === 2) features.push({ type: 'Feature', id: 'ml', properties: { role: 'measurement' }, geometry: { type: 'LineString', coordinates: points.map(point => [...point]) } });
  }
  return { geojson: { type: 'FeatureCollection', features }, lookup };
}

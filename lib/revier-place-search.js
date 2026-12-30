// Google Geocoder display data only. Region/bounds bias is not a boundary or
// country restriction; every displayed result is checked independently below.
// https://developers.google.com/maps/documentation/javascript/geocoding
// https://developers.google.com/maps/documentation/javascript/reference/geocoder
export const REVIER_PLACE_QUERY_LIMIT = 120;
const countries = new Set(['CH', 'DE', 'AT']);
const MAX_LATITUDE = 85.0511287798066, MAX_RESULTS = 5;
const unsafeText = /[\p{Cc}\p{Cf}\p{Cs}<>]/u;

export function normalizeRevierPlaceQuery(value) {
  if (typeof value !== 'string' || value.length > 512 || unsafeText.test(value)) return null;
  const query = value.normalize('NFC').trim().replace(/\p{Zs}+/gu, ' ');
  return Array.from(query).length >= 2 && Array.from(query).length <= REVIER_PLACE_QUERY_LIMIT &&
    !unsafeText.test(query) && /^[\p{L}\p{M}\p{N} .,'’()\-+/&]+$/u.test(query) && /[\p{L}\p{N}]/u.test(query) ? query : null;
}

export function createRevierPlaceRequest(value, country) {
  const address = normalizeRevierPlaceQuery(value);
  if (!address) return null;
  if (country === 'CZ') return { address, region: 'cz', bounds: { west: 12, south: 48, east: 19, north: 52 } };
  if (!countries.has(country)) return null;
  // Deliberately broad, approximate view bias; not a DACH/revier border.
  return { address, region: country.toLowerCase(), bounds: { west: 5, south: 45, east: 18, north: 56 } };
}

function pointOf(location) {
  const longitude = location.lng, latitude = location.lat;
  const lon = typeof longitude === 'function' ? longitude.call(location) : longitude;
  const lat = typeof latitude === 'function' ? latitude.call(location) : latitude;
  if (![lon, lat].every(value => typeof value === 'number' && Number.isFinite(value)) || Math.abs(lon) > 180 || Math.abs(lat) > MAX_LATITUDE) return null;
  return Object.freeze([lon, lat]);
}

function viewportOf(value, point) {
  if (!value) return null;
  try {
    let west, south, east, north;
    if (typeof value.getSouthWest === 'function' && typeof value.getNorthEast === 'function') {
      const sw = pointOf(value.getSouthWest()), ne = pointOf(value.getNorthEast());
      if (!sw || !ne) return null;
      [west, south] = sw; [east, north] = ne;
    } else ({ west, south, east, north } = value);
    if (![west, south, east, north].every(number => typeof number === 'number' && Number.isFinite(number)) ||
      west < -180 || east > 180 || south < -MAX_LATITUDE || north > MAX_LATITUDE || west >= east || south >= north ||
      point[0] < west || point[0] > east || point[1] < south || point[1] > north) return null;
    return Object.freeze({ west, south, east, north });
  } catch { return null; }
}

export function normalizeRevierPlaceResults(results, country) {
  if (!Array.isArray(results) || results.length > 100) throw Error('Invalid geocoding response');
  const shown = [], seen = new Set();
  for (let index = 0; index < results.length && shown.length < MAX_RESULTS; index++) {
    try {
      const item = results[index], components = item.address_components;
      if (!Array.isArray(components) || !components.length || components.length > 32) continue;
      const codes = [];
      for (const component of components) {
        const types = component.types;
        if (!Array.isArray(types) || types.length > 16 || !types.every(type => typeof type === 'string')) throw Error('Invalid country component');
        if (types.includes('country')) codes.push(component.short_name);
      }
      if (codes.length !== 1 || (country === 'CZ' ? codes[0] !== 'CZ' : !countries.has(codes[0]))) continue;
      const rawLabel = item.formatted_address;
      if (typeof rawLabel !== 'string' || rawLabel.length > 1024 || unsafeText.test(rawLabel)) continue;
      const label = rawLabel.normalize('NFC').trim().replace(/\p{Zs}+/gu, ' ');
      if (!label || Array.from(label).length > 240 || unsafeText.test(label)) continue;
      const geometry = item.geometry, point = pointOf(geometry.location);
      if (!point) continue;
      const key = JSON.stringify([label, point]);
      if (seen.has(key)) continue;
      seen.add(key);
      let viewport = null;
      try { viewport = viewportOf(geometry.viewport, point); } catch { /* Optional viewport; exact valid point still works. */ }
      // Opaque local ordinals are resolved only against the current hook result
      // ticket. No provider identifier, raw response or metadata is retained.
      shown.push(Object.freeze({ id: `place-${shown.length}`, label, point, ...(viewport ? { viewport } : {}) }));
    } catch { /* A malformed provider result never substitutes a map position. */ }
  }
  return Object.freeze(shown);
}

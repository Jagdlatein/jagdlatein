import { getRevierBounds } from './revier-core';
import { getRevierMapBackgrounds } from './revier-map-backgrounds';

// Standard spherical Web Mercator display math, not cadastral measurement.
// No network, location service, storage, provider URL or personal data here.
export const REVIER_MAP_VIEW_LIMITS = Object.freeze({ minZoom: 3, maxZoom: 18, tileSize: 256, maxTiles: 32, maxDimension: 1280, maxPoints: 150 });
export const REVIER_DACH_VIEW_BOUNDS = Object.freeze({ west: 5.5, south: 45.5, east: 17.5, north: 55.2 });
const MAX_LATITUDE = 85.0511287798066;
const clamp = (number, minimum, maximum) => Math.max(minimum, Math.min(maximum, number));
const validZoom = zoom => typeof zoom === 'number' && Number.isFinite(zoom) && zoom >= REVIER_MAP_VIEW_LIMITS.minZoom && zoom <= REVIER_MAP_VIEW_LIMITS.maxZoom;
const pair = value => Array.isArray(value) && value.length === 2 && value.every(number => typeof number === 'number' && Number.isFinite(number));
const position = value => Array.isArray(value) && [2, 3].includes(value.length) && value.every(number => typeof number === 'number' && Number.isFinite(number)) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
const worldSize = zoom => REVIER_MAP_VIEW_LIMITS.tileSize * 2 ** zoom;
const frozenView = (center, zoom) => Object.freeze({ center: Object.freeze(center), zoom });

export function normalizeRevierMapViewport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![value.width, value.height].every(number => typeof number === 'number' && Number.isFinite(number) && number > 0)) return null;
  return Object.freeze({ width: Math.max(1, Math.min(1280, Math.round(value.width))), height: Math.max(1, Math.min(1280, Math.round(value.height))) });
}

export function lonLatToRevierWorld(value, zoom) {
  if (!position(value) || !validZoom(zoom)) return null;
  const latitude = clamp(value[1], -MAX_LATITUDE, MAX_LATITUDE) * Math.PI / 180;
  const size = worldSize(zoom);
  return Object.freeze([(value[0] + 180) / 360 * size,
    clamp((1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * size, 0, size)]);
}

export function revierWorldToLonLat(value, zoom) {
  if (!pair(value) || !validZoom(zoom)) return null;
  const size = worldSize(zoom);
  if (value.some(number => number < 0 || number > size)) return null;
  return Object.freeze([value[0] / size * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * value[1] / size))) * 180 / Math.PI]);
}

function viewFromWorld(center, zoom, viewport) {
  const size = worldSize(zoom), point = [clamp(center[0], viewport.width / 2, size - viewport.width / 2),
    clamp(center[1], viewport.height / 2, size - viewport.height / 2)];
  return frozenView([...revierWorldToLonLat(point, zoom)], zoom);
}

function frameCenter(view, viewport) {
  const center = lonLatToRevierWorld(view.center, view.zoom), size = worldSize(view.zoom);
  // Inverse/projection round trips can differ by a sub-pixel epsilon at world
  // edges. Re-clamp in pixel space before any grid or viewport calculation.
  return [clamp(center[0], viewport.width / 2, size - viewport.width / 2),
    clamp(center[1], viewport.height / 2, size - viewport.height / 2)];
}

export function clampRevierMapView(value, dimensions) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || !value || typeof value !== 'object' || Array.isArray(value) || !position(value.center) ||
      typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)) return null;
  const zoom = clamp(value.zoom, REVIER_MAP_VIEW_LIMITS.minZoom, REVIER_MAP_VIEW_LIMITS.maxZoom);
  return viewFromWorld(lonLatToRevierWorld(value.center, zoom), zoom, viewport);
}

function fitBounds(bounds, viewport, padding, bottomPadding) {
  const inset = Math.min(padding, Math.max(0, (Math.min(viewport.width, viewport.height) - 32) / 2));
  // A full-width control strip needs space on the south side only.
  // Preserve the exact original camera whenever even the lowest point clears it.
  const bottom = Number.isFinite(bottomPadding) ? Math.max(inset, Math.min(bottomPadding, viewport.height - inset - 32)) : inset;
  for (let zoom = REVIER_MAP_VIEW_LIMITS.maxZoom; zoom >= REVIER_MAP_VIEW_LIMITS.minZoom; zoom--) {
    const northWest = lonLatToRevierWorld([bounds.west, bounds.north], zoom);
    const southEast = lonLatToRevierWorld([bounds.east, bounds.south], zoom);
    if (!northWest || !southEast) return null;
    const height = southEast[1] - northWest[1];
    if (southEast[0] - northWest[0] <= viewport.width - inset * 2 && height <= viewport.height - inset - bottom) {
      const up = Math.max(0, bottom - (viewport.height - height) / 2);
      return viewFromWorld([(northWest[0] + southEast[0]) / 2, (northWest[1] + southEast[1]) / 2 + up], zoom, viewport);
    }
  }
  return null;
}

// Fit every polygon part and interior ring through the existing validated
// bounds helper. A valid world-spanning geometry may not fit at minimum zoom;
// return null rather than pretend every part is on screen.
export function fitRevierMapView(boundary, dimensions, padding = 48, bottomPadding = 0) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || typeof padding !== 'number' || !Number.isFinite(padding) || padding < 0) return null;
  return fitBounds(getRevierBounds(boundary) || REVIER_DACH_VIEW_BOUNDS, viewport, padding, bottomPadding);
}

// A camera overview only, never an adopted or drawn hunting boundary. Reuse
// existing public imagery-coverage envelopes; no private-name geocoding or new
// geographic data is introduced. Legacy fitRevierMapView(null) stays DACH-wide.
export function fitRevierMapOverview(country, dimensions, padding = 48, bottomPadding = 0) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || typeof padding !== 'number' || !Number.isFinite(padding) || padding < 0) return null;
  const code = typeof country === 'string' ? country.trim().toUpperCase() : '';
  const backgroundId = code === 'CH' ? 'ch-swissimage' : code === 'AT' ? 'at-orthofoto' : null;
  const background = backgroundId && getRevierMapBackgrounds({ country: code }).find(item => item.id === backgroundId);
  return fitBounds(background?.extent || REVIER_DACH_VIEW_BOUNDS, viewport, padding, bottomPadding);
}

// Existing entry locations can frame a map without inventing a territory
// boundary. Empty or invalid input has no implied place and returns null.
export function fitRevierMapPoints(points, dimensions, padding = 48, bottomPadding = 0) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || typeof padding !== 'number' || !Number.isFinite(padding) || padding < 0 ||
      !Array.isArray(points) || !points.length || points.length > REVIER_MAP_VIEW_LIMITS.maxPoints || !points.every(position)) return null;
  const bounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (const point of points) {
    bounds.west = Math.min(bounds.west, point[0]); bounds.east = Math.max(bounds.east, point[0]);
    bounds.south = Math.min(bounds.south, point[1]); bounds.north = Math.max(bounds.north, point[1]);
  }
  if (bounds.west === bounds.east && bounds.south === bounds.north) {
    const view = clampRevierMapView({ center: [bounds.west, bounds.south], zoom: 15 }, viewport);
    const up = Number.isFinite(bottomPadding) ? Math.min(bottomPadding, viewport.height - 32) - viewport.height / 2 : 0;
    return up > 0 ? panRevierMapView(view, viewport, 0, -up) : view;
  }
  return fitBounds(bounds, viewport, padding, bottomPadding);
}

// Already validated boundary envelopes, not simplified substitute geometries.
export function fitRevierMapBounds(bounds, dimensions, padding = 48, bottomPadding = 0) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || !Array.isArray(bounds) || !bounds.length || bounds.length > 510 || !Number.isFinite(padding) || padding < 0) return null;
  const combined = { west: 180, south: 90, east: -180, north: -90 };
  for (const item of bounds) {
    if (!item || !position([item.west, item.south]) || !position([item.east, item.north]) || item.west > item.east || item.south > item.north) return null;
    combined.west = Math.min(combined.west, item.west); combined.east = Math.max(combined.east, item.east);
    combined.south = Math.min(combined.south, item.south); combined.north = Math.max(combined.north, item.north);
  }
  return fitBounds(combined, viewport, padding, bottomPadding);
}

// Heading is clockwise from north; the displayed map turns counterclockwise.
// This changes display coordinates only, never a stored boundary or position.
export function rotateRevierMapPixel(point, dimensions, heading = 0) {
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || !Array.isArray(point) || point.length !== 2 || ![point[0], point[1]].every(Number.isFinite) || typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  const angle = ((heading % 360 + 360) % 360) * Math.PI / 180;
  const x = point[0] - viewport.width / 2, y = point[1] - viewport.height / 2;
  return Object.freeze([viewport.width / 2 + x * Math.cos(angle) + y * Math.sin(angle),
    viewport.height / 2 - x * Math.sin(angle) + y * Math.cos(angle)]);
}

export function revierMapBoundsVisible(bounds, view, dimensions, heading = 0) {
  if (!bounds) return false;
  const northWest = revierPointToMapViewport(view, dimensions, [bounds.west, bounds.north]);
  const southEast = revierPointToMapViewport(view, dimensions, [bounds.east, bounds.south]);
  const viewport = normalizeRevierMapViewport(dimensions);
  if (!viewport || !northWest || !southEast || typeof heading !== 'number' || !Number.isFinite(heading)) return false;
  if (heading % 360 === 0) return northWest[0] <= viewport.width + 10 && southEast[0] >= -10 && northWest[1] <= viewport.height + 10 && southEast[1] >= -10;
  // Conservative rotated bounding box: extra objects are harmless, but a
  // boundary entering a rotated corner must never disappear through culling.
  const corners = [northWest, southEast, [northWest[0], southEast[1]], [southEast[0], northWest[1]]]
    .map(point => rotateRevierMapPixel(point, viewport, heading));
  return Math.min(...corners.map(point => point[0])) <= viewport.width + 10 && Math.max(...corners.map(point => point[0])) >= -10 &&
    Math.min(...corners.map(point => point[1])) <= viewport.height + 10 && Math.max(...corners.map(point => point[1])) >= -10;
}

export function revierPointToMapViewport(value, dimensions, point) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view) return null;
  const projected = lonLatToRevierWorld(point, view.zoom), center = frameCenter(view, viewport);
  return projected ? Object.freeze([projected[0] - center[0] + viewport.width / 2, projected[1] - center[1] + viewport.height / 2]) : null;
}

// One validated frame for an entire polygon catalogue. This avoids repeatedly
// cloning/clamping the same view for every vertex while retaining full rings.
export function createRevierMapProjector(value, dimensions) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view) return null;
  const center = frameCenter(view, viewport), size = worldSize(view.zoom);
  return point => {
    if (!position(point)) return null;
    const latitude = clamp(point[1], -MAX_LATITUDE, MAX_LATITUDE) * Math.PI / 180;
    const x = (point[0] + 180) / 360 * size;
    const y = clamp((1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * size, 0, size);
    return Object.freeze([x - center[0] + viewport.width / 2, y - center[1] + viewport.height / 2]);
  };
}

export function revierMapViewportToPoint(value, dimensions, point, heading = 0) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view || !pair(point) || point[0] < 0 || point[0] > viewport.width || point[1] < 0 || point[1] > viewport.height || typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  // Validate the actual screen tap, then undo the displayed rotation. A valid
  // rotated corner can lie outside the north-up rectangle without being an
  // off-screen tap, so do not apply the screen bounds a second time.
  const north = heading % 360 === 0 ? point : rotateRevierMapPixel(point, viewport, -heading);
  const center = frameCenter(view, viewport), size = worldSize(view.zoom);
  return revierWorldToLonLat([clamp(center[0] + north[0] - viewport.width / 2, 0, size),
    clamp(center[1] + north[1] - viewport.height / 2, 0, size)], view.zoom);
}

// Positive drag deltas move map content right/down, and the centre left/up.
export function panRevierMapView(value, dimensions, deltaX, deltaY) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view || ![deltaX, deltaY].every(number => typeof number === 'number' && Number.isFinite(number))) return null;
  const center = frameCenter(view, viewport);
  return viewFromWorld([center[0] - deltaX, center[1] - deltaY], view.zoom, viewport);
}

// Fractional display zoom preserves the geographic point at an optional anchor.
export function zoomRevierMapView(value, dimensions, delta, anchor) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view || typeof delta !== 'number' || !Number.isFinite(delta)) return null;
  const point = anchor === undefined ? [viewport.width / 2, viewport.height / 2] : anchor;
  if (!pair(point) || point[0] < 0 || point[0] > viewport.width || point[1] < 0 || point[1] > viewport.height) return null;
  const zoom = clamp(view.zoom + delta, REVIER_MAP_VIEW_LIMITS.minZoom, REVIER_MAP_VIEW_LIMITS.maxZoom);
  const center = frameCenter(view, viewport), scale = 2 ** (zoom - view.zoom);
  return viewFromWorld([(center[0] + point[0] - viewport.width / 2) * scale - point[0] + viewport.width / 2,
    (center[1] + point[1] - viewport.height / 2) * scale - point[1] + viewport.height / 2], zoom, viewport);
}

// Both scale and translation derive from one immutable gesture baseline. The
// world point below the initial midpoint follows the fingers' current midpoint.
export function pinchRevierMapView(value, dimensions, scale, initialMidpoint, midpoint) {
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0 || !pair(initialMidpoint) || !pair(midpoint)) return null;
  const zoomed = zoomRevierMapView(value, dimensions, Math.log2(scale), initialMidpoint);
  return zoomed ? panRevierMapView(zoomed, dimensions, midpoint[0] - initialMidpoint[0], midpoint[1] - initialMidpoint[1]) : null;
}

// Current viewport only, without a prefetch margin. A rotated viewport uses
// its conservative inverse-rotated rectangle, not an unrotated tile crop. A
// viewport requiring more than 32 tiles is rejected as a whole, never clipped.
// Providers receive only an integer XYZ zoom; fractional display zoom scales
// that native grid and all vector geometry on the same coordinate plane.
export function getVisibleRevierTiles(value, dimensions, heading = 0) {
  const viewport = normalizeRevierMapViewport(dimensions), view = viewport && clampRevierMapView(value, viewport);
  if (!view || typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  const zoom = Math.floor(view.zoom), center = frameCenter(view, viewport);
  const size = REVIER_MAP_VIEW_LIMITS.tileSize * 2 ** (view.zoom - zoom);
  const left = center[0] - viewport.width / 2, top = center[1] - viewport.height / 2;
  let west = 0, east = viewport.width, north = 0, south = viewport.height;
  if (heading % 360 !== 0) {
    const corners = [[0, 0], [viewport.width, 0], [viewport.width, viewport.height], [0, viewport.height]]
      .map(point => rotateRevierMapPixel(point, viewport, -heading));
    west = Math.min(...corners.map(point => point[0])); east = Math.max(...corners.map(point => point[0]));
    north = Math.min(...corners.map(point => point[1])); south = Math.max(...corners.map(point => point[1]));
  }
  const startX = Math.floor((left + west) / size), startY = Math.floor((top + north) / size);
  const endX = Math.ceil((left + east) / size) - 1, endY = Math.ceil((top + south) / size) - 1;
  if ((endX - startX + 1) * (endY - startY + 1) > REVIER_MAP_VIEW_LIMITS.maxTiles) return null;
  const result = [], limit = 2 ** zoom;
  for (let y = startY; y <= endY; y++) for (let x = startX; x <= endX; x++) {
    if (x < 0 || y < 0 || x >= limit || y >= limit) return null;
    result.push(Object.freeze({ x, y, z: zoom, left: x * size - left, top: y * size - top, size, key: `${zoom}/${x}/${y}` }));
  }
  return Object.freeze(result);
}

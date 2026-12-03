import { lonLatToRevierWorld, revierWorldToLonLat, REVIER_MAP_VIEW_LIMITS } from './revier-map-view';

// Pure CSS-pixel camera geometry. Touch identity, SDK events, permission and
// lifecycle checks belong to the caller; no location, storage or network here.
const MAX_LATITUDE = 85.0511287798066;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const pair = value => Array.isArray(value) && value.length === 2 &&
  Object.hasOwn(value, 0) && Object.hasOwn(value, 1) && finite(value[0]) && finite(value[1]);
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const normalizeHeading = value => ((value % 360) + 360) % 360;

function contacts(points) {
  if (!Array.isArray(points) || points.length !== 2 || !Object.hasOwn(points, 0) || !Object.hasOwn(points, 1) ||
      !pair(points[0]) || !pair(points[1])) return null;
  const dx = points[1][0] - points[0][0], dy = points[1][1] - points[0][1];
  const distance = Math.hypot(dx, dy);
  if (!finite(distance) || distance < 2) return null;
  return { distance, angle: Math.atan2(dy, dx), midpoint: [points[0][0] / 2 + points[1][0] / 2, points[0][1] / 2 + points[1][1] / 2] };
}

export function createRevierTouchBaseline(view, heading, dimensions, points) {
  if (!view || typeof view !== 'object' || Array.isArray(view) || !pair(view.center) ||
      Math.abs(view.center[0]) > 180 || Math.abs(view.center[1]) > MAX_LATITUDE ||
      !finite(view.zoom) || view.zoom < REVIER_MAP_VIEW_LIMITS.minZoom || view.zoom > REVIER_MAP_VIEW_LIMITS.maxZoom ||
      !finite(heading) || !dimensions || typeof dimensions !== 'object' || Array.isArray(dimensions) ||
      ![dimensions.width, dimensions.height].every(value => finite(value) && value > 0 && value <= 8192) || !contacts(points)) return null;
  return Object.freeze({
    view: Object.freeze({ center: Object.freeze([...view.center]), zoom: view.zoom }),
    heading: normalizeHeading(heading),
    dimensions: Object.freeze({ width: dimensions.width, height: dimensions.height }),
    points: Object.freeze(points.map(point => Object.freeze([...point]))),
  });
}

// Heading is clockwise from north, so screen -> world applies +heading; the
// visible map itself turns in the opposite direction. Finger rotation therefore
// subtracts its angle from heading rather than adding it.
function screenOffsetToWorld(point, dimensions, heading) {
  const x = point[0] - dimensions.width / 2, y = point[1] - dimensions.height / 2;
  const angle = heading * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  return [x * cos - y * sin, x * sin + y * cos];
}

export function projectRevierTouchCamera(baseline, points, rotatable = true) {
  if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline) || typeof rotatable !== 'boolean') return null;
  // Revalidate the public input instead of trusting derived or caller-forged
  // fields. The immutable original contacts remain the basis of every move.
  const start = createRevierTouchBaseline(baseline.view, baseline.heading, baseline.dimensions, baseline.points);
  const now = contacts(points);
  if (!start || !now) return null;
  const initial = contacts(start.points);
  const zoom = clamp(start.view.zoom + Math.log2(now.distance) - Math.log2(initial.distance),
    REVIER_MAP_VIEW_LIMITS.minZoom, REVIER_MAP_VIEW_LIMITS.maxZoom);
  const heading = rotatable ? normalizeHeading(start.heading - (now.angle - initial.angle) * 180 / Math.PI) : start.heading;
  const world = lonLatToRevierWorld(start.view.center, start.view.zoom);
  const initialOffset = screenOffsetToWorld(initial.midpoint, start.dimensions, start.heading);
  const currentOffset = screenOffsetToWorld(now.midpoint, start.dimensions, heading);
  const scale = 2 ** (zoom - start.view.zoom), size = REVIER_MAP_VIEW_LIMITS.tileSize * 2 ** zoom;
  const center = [(world[0] + initialOffset[0]) * scale - currentOffset[0], (world[1] + initialOffset[1]) * scale - currentOffset[1]];
  if (!center.every(finite)) return null;
  // The geographic anchor follows the finger midpoint until a world edge is
  // reached. Clamping only the centre keeps all returned Mercator values legal
  // without shrinking or rounding the caller's CSS viewport.
  const position = revierWorldToLonLat(center.map(value => clamp(value, 0, size)), zoom);
  if (!position) return null;
  return Object.freeze({ view: Object.freeze({ center: Object.freeze([...position]), zoom }), heading });
}

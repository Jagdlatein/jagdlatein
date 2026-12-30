// Hit testing only for the already validated, visible DACH map boundaries.
// Web Mercator displays edges as straight lines between projected vertices.
// In these units x is longitude in degrees and y has the same scale at the equator.
const EPSILON = 1e-10; // round-off on projection and back, not a touch radius
const mercatorY = latitude => Math.asinh(Math.tan(latitude * Math.PI / 180)) * 180 / Math.PI;
const position = p => Array.isArray(p) && (p.length === 2 || p.length === 3 && Number.isFinite(p[2])) &&
  Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 && Number.isFinite(p[1]) && Math.abs(p[1]) <= 85.0511287798066;

function outside(bounds, x, latitude) {
  if (!bounds) return false;
  const { west, east, south, north } = bounds;
  return Number.isFinite(west) && Number.isFinite(east) && west <= east &&
    Number.isFinite(south) && Number.isFinite(north) && south <= north &&
    (x < west - EPSILON || x > east + EPSILON || latitude < south - EPSILON || latitude > north + EPSILON);
}

// -1 outside, 0 on an edge or vertex, 1 inside, null for malformed input.
// A half-open ray crossing counts a shared vertex once, in either winding.
function ringSide(ring, x, latitude, y) {
  if (!Array.isArray(ring) || ring.length < 4 || !position(ring[0])) return null;
  let inside = false, edge = false;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    if (!position(b)) return null;
    // Only project edges close to the horizontal ray. Latitude is monotonic.
    if (Math.max(a[0], b[0]) < x - EPSILON || Math.max(a[1], b[1]) < latitude - EPSILON ||
        Math.min(a[1], b[1]) > latitude + EPSILON || a[0] === b[0] && a[1] === b[1]) continue;
    const ay = mercatorY(a[1]), by = mercatorY(b[1]);
    const dx = b[0] - a[0], dy = by - ay;
    const cross = dx * (y - ay) - dy * (x - a[0]);
    if (Math.abs(cross) <= EPSILON * (Math.abs(dx) + Math.abs(dy)) &&
        Math.min(a[0], b[0]) <= x + EPSILON && y >= Math.min(ay, by) - EPSILON && y <= Math.max(ay, by) + EPSILON) edge = true;
    if ((ay > y) !== (by > y) && (dy > 0 ? cross > 0 : cross < 0)) inside = !inside;
  }
  const first = ring[0], last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) return null;
  return edge ? 0 : inside ? 1 : -1;
}

function polygonHits(rings, x, latitude, y) {
  if (!Array.isArray(rings) || !rings.length) return false;
  const outer = ringSide(rings[0], x, latitude, y);
  if (outer === null || outer < 0) return false;
  for (let i = 1; i < rings.length; i++) {
    const hole = ringSide(rings[i], x, latitude, y);
    // The interior of a hole is excluded. Its perimeter belongs to the boundary.
    if (hole === null || hole > 0) return false;
  }
  return true;
}

// Keep the exact input objects and order. A hit does not imply eligibility to
// adopt the boundary: the caller still checks ownership, source and area type.
export function boundaryHits(lines, point) {
  if (!Array.isArray(lines) || !position(point) || point.length !== 2) return [];
  const [x, latitude] = point, y = mercatorY(latitude);
  return lines.filter(line => {
    if (!line || outside(line.bounds, x, latitude)) return false;
    const shape = line.boundary;
    if (shape?.type === 'Polygon') return polygonHits(shape.coordinates, x, latitude, y);
    return shape?.type === 'MultiPolygon' && Array.isArray(shape.coordinates) &&
      shape.coordinates.some(rings => polygonHits(rings, x, latitude, y));
  });
}

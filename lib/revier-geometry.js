// Bounded planar topology checks for coordinate sketches. This is not a
// cadastral survey, geodesic computation or validation of hunting rights.
export const REVIER_GEOMETRY_LIMITS = Object.freeze({ positions: 8192, rings: 64, polygons: 32,
  operations: 2000000, settingsOperations: 4000000, maxSharedOperations: 12000000, exactOrientations: 16384 });
const known = new WeakMap(), budgets = new WeakMap(), centroids = new WeakMap();
const AREA_EPSILON = 1e-12;
function fail(message) { throw new Error(message); }
function record(value) { return value && typeof value === "object" && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)); }
function exact(value, keys) { return record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)); }

export function createRevierGeometryBudget(limit = REVIER_GEOMETRY_LIMITS.operations) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > REVIER_GEOMETRY_LIMITS.maxSharedOperations) fail("Ungültige Geometrie-Prüfgrenze.");
  const budget = Object.freeze({});
  budgets.set(budget, { remaining: limit, exactRemaining: REVIER_GEOMETRY_LIMITS.exactOrientations }); return budget;
}
function spend(budget, cost = 1) {
  const state = budgets.get(budget);
  if (!state || (state.remaining -= cost) < 0) fail("Die Geometrie überschreitet die begrenzte Rechenleistung. Sie wird nicht vereinfacht oder teilweise übernommen.");
}

// The fast determinant is accepted only beyond its rounding error bound.
// Ambiguous cases use exact dyadic arithmetic on the supplied IEEE754 values;
// a separate hard quota bounds even adversarial near-collinear input.
function makeOrientation(budget) {
  const cache = new Map(), view = new DataView(new ArrayBuffer(8));
  function dyadic(value) {
    let result = cache.get(value); if (result) return result;
    view.setFloat64(0, value, false); const high = view.getUint32(0, false), low = view.getUint32(4, false);
    const exponent = (high >>> 20) & 2047;
    let mantissa = (BigInt(high & 1048575) << 32n) | BigInt(low);
    if (exponent) mantissa |= 1n << 52n;
    if (high >>> 31) mantissa = -mantissa;
    result = { n: mantissa, e: exponent ? exponent - 1075 : -1074 }; cache.set(value, result); return result;
  }
  return (a, b, c) => {
    spend(budget);
    const left = (b[0] - a[0]) * (c[1] - a[1]), right = (b[1] - a[1]) * (c[0] - a[0]), determinant = left - right;
    const magnitude = Math.abs(left) + Math.abs(right);
    if (magnitude > 1e-280 && Math.abs(determinant) > magnitude * Number.EPSILON * 8) return Math.sign(determinant);
    if (--budgets.get(budget).exactRemaining < 0) fail("Die Geometrie enthält zu viele numerisch schwierige Kanten. Sie wird nicht vereinfacht übernommen.");
    const parts = [a[0], a[1], b[0], b[1], c[0], c[1]].map(dyadic), exponent = Math.min(...parts.map(part => part.e));
    const [ax, ay, bx, by, cx, cy] = parts.map(part => part.n << BigInt(part.e - exponent));
    const exactDeterminant = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return exactDeterminant > 0n ? 1 : exactDeterminant < 0n ? -1 : 0;
  };
}
function onSegment(a, b, p) { return p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]); }
function intersects(a, b, c, d, orient) {
  const abc = orient(a, b, c), abd = orient(a, b, d), cda = orient(c, d, a), cdb = orient(c, d, b);
  return (abc && abd && cda && cdb && abc !== abd && cda !== cdb) ||
    (!abc && onSegment(a, b, c)) || (!abd && onSegment(a, b, d)) || (!cda && onSegment(c, d, a)) || (!cdb && onSegment(c, d, b));
}
function ringArea(ring) {
  const [x, y] = ring[0]; let sum = 0, correction = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const term = (ring[i][0] - x) * (ring[i + 1][1] - y) - (ring[i + 1][0] - x) * (ring[i][1] - y);
    const adjusted = term - correction, next = sum + adjusted; correction = (next - sum) - adjusted; sum = next;
  }
  return sum;
}
function bounds(ring) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const p of ring) { west = Math.min(west, p[0]); east = Math.max(east, p[0]); south = Math.min(south, p[1]); north = Math.max(north, p[1]); }
  return Object.freeze({ west, south, east, north });
}
function boxesMeet(a, b) { return a.west <= b.east && b.west <= a.east && a.south <= b.north && b.south <= a.north; }
function boxContains(b, p) { return p[0] >= b.west && p[0] <= b.east && p[1] >= b.south && p[1] <= b.north; }
function ringContains(ring, p, orient, budget) {
  if (!boxContains(ring.bounds, p)) return -1;
  let inside = false;
  for (let i = 0; i < ring.points.length - 1; i++) {
    spend(budget); const a = ring.points[i], b = ring.points[i + 1];
    const crossesY = (a[1] > p[1]) !== (b[1] > p[1]);
    if (!crossesY && !onSegment(a, b, p)) continue;
    const direction = orient(a, b, p);
    if (!direction && onSegment(a, b, p)) return 0;
    if (crossesY && (b[1] > a[1] ? direction > 0 : direction < 0)) inside = !inside;
  }
  return inside ? 1 : -1;
}
function polygonContains(polygon, p, orient, budget) {
  const outer = ringContains(polygon[0], p, orient, budget); if (outer !== 1) return outer;
  for (let i = 1; i < polygon.length; i++) { const inner = ringContains(polygon[i], p, orient, budget); if (inner === 0) return 0; if (inner === 1) return -1; }
  return 1;
}

export function validateRevierGeometry(value, sharedBudget) {
  if (value && known.has(value)) return value;
  const budget = sharedBudget || createRevierGeometryBudget();
  if (!budgets.has(budget)) fail("Ungültige Geometrie-Prüfgrenze.");
  if (!exact(value, ["type", "coordinates"]) || !["Polygon", "MultiPolygon"].includes(value.type) || !Array.isArray(value.coordinates)) fail("Bitte eine Polygon- oder MultiPolygonfläche importieren.");
  const input = value.type === "Polygon" ? [value.coordinates] : value.coordinates;
  if (!input.length || input.length > REVIER_GEOMETRY_LIMITS.polygons) fail("Die Fläche enthält zu viele Teilflächen (höchstens 32).");
  let total = 0, dimensions = null; const rings = [], polygons = [], edges = [];
  for (let p = 0; p < input.length; p++) {
    const polygon = input[p]; if (!Array.isArray(polygon) || !polygon.length || rings.length + polygon.length > REVIER_GEOMETRY_LIMITS.rings) fail("Die Fläche enthält keine eindeutigen Ringe oder mehr als 64 Ringe.");
    const prepared = [];
    for (let r = 0; r < polygon.length; r++) {
      const points = polygon[r];
      if (!Array.isArray(points) || points.length < 4) fail("Die Fläche braucht mindestens drei Eckpunkte und einen geschlossenen Ring.");
      total += points.length; if (total > REVIER_GEOMETRY_LIMITS.positions) fail("Die Fläche enthält zu viele Eckpunkte (höchstens 8192 einschliesslich aller Ringschlüsse).");
      const copied = [], topology = [];
      for (let i = 0; i < points.length; i++) {
        spend(budget); const point = points[i];
        if (!Array.isArray(point) || ![2, 3].includes(point.length) || ![...point].every(number => typeof number === "number" && Number.isFinite(number)) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90) fail("Die Fläche enthält ungültige Koordinaten.");
        if (dimensions === null) dimensions = point.length;
        if (dimensions !== point.length) fail("Alle Koordinaten einer Fläche müssen dieselben zwei oder drei Dimensionen haben.");
        const copy = Object.freeze([...point]); copied.push(copy);
        // Exact consecutive duplicates contribute a zero-length segment. Keep
        // every original position for storage and accounting; only the private
        // topology view skips it. A different height at the same XY is retained
        // here and rejected by the planar repeated-corner check below.
        const previous = topology[topology.length - 1];
        if (!previous || !copy.every((number, index) => number === previous[index])) topology.push(copy);
      }
      if (!copied[0].every((number, index) => number === copied[copied.length - 1][index])) fail("Der Polygonring ist nicht geschlossen.");
      if (topology.length < 4) fail("Die Fläche braucht mindestens drei Eckpunkte und einen geschlossenen Ring.");
      const seen = new Set();
      for (let i = 0; i < topology.length - 1; i++) {
        spend(budget); const point = topology[i], key = `${point[0]},${point[1]}`;
        if (seen.has(key)) fail("Die Fläche enthält wiederholte oder berührende Eckpunkte."); seen.add(key);
      }
      const area = ringArea(copied); if (Math.abs(area) <= AREA_EPSILON) fail("Die Fläche ist leer oder für diese Vorschau zu klein.");
      const ring = { id: rings.length, polygon: p, index: r, points: Object.freeze(topology), originalPoints: Object.freeze(copied), bounds: bounds(copied), area };
      rings.push(ring); prepared.push(ring);
      for (let e = 0; e < topology.length - 1; e++) { const a = topology[e], b = topology[e + 1]; edges.push({ ring: ring.id, index: e, count: topology.length - 1, a, b, minX: Math.min(a[0], b[0]), maxX: Math.max(a[0], b[0]), minY: Math.min(a[1], b[1]), maxY: Math.max(a[1], b[1]) }); }
    }
    polygons.push(prepared);
  }
  const allBounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (const ring of rings) { allBounds.west = Math.min(allBounds.west, ring.bounds.west); allBounds.east = Math.max(allBounds.east, ring.bounds.east); allBounds.south = Math.min(allBounds.south, ring.bounds.south); allBounds.north = Math.max(allBounds.north, ring.bounds.north); }
  if (allBounds.east - allBounds.west > 180) fail("Flächen über dem 180. Längengrad werden nicht unterstützt.");
  const orient = makeOrientation(budget);
  for (const ring of rings) for (let i = 0; i < ring.points.length - 1; i++) {
    const previous = ring.points[(i + ring.points.length - 2) % (ring.points.length - 1)], current = ring.points[i], next = ring.points[i + 1];
    if (!orient(previous, current, next) && (onSegment(previous, current, next) || onSegment(current, next, previous))) fail("Die Fläche enthält überlappende Kanten.");
  }
  // Sweep by edge bounding boxes. Every active-list examination, including
  // rejected AABBs, spends the hard work quota; hostile vertical slabs cannot
  // turn a bounded point count into an unbounded quadratic computation.
  edges.sort((a, b) => { spend(budget); return a.minX - b.minX || a.minY - b.minY || a.maxX - b.maxX; });
  const active = [];
  for (const edge of edges) {
    let keep = 0;
    for (let i = 0; i < active.length; i++) {
      spend(budget); const other = active[i]; if (other.maxX < edge.minX) continue; active[keep++] = other;
      if (other.maxY < edge.minY || edge.maxY < other.minY) continue;
      if (edge.ring === other.ring && (Math.abs(edge.index - other.index) === 1 || Math.abs(edge.index - other.index) === edge.count - 1)) continue;
      if (intersects(edge.a, edge.b, other.a, other.b, orient)) fail(edge.ring === other.ring ? "Die Fläche überschneidet oder berührt sich selbst." : "Die Ringe oder Teilflächen kreuzen, überlappen oder berühren sich. Diese Topologie wird nicht übernommen.");
    }
    active.length = keep; active.push(edge);
  }
  // With disjoint simple rings, one representative vertex proves containment;
  // crossing/touching boundaries have already been rejected above.
  for (const polygon of polygons) {
    for (let i = 1; i < polygon.length; i++) {
      if (ringContains(polygon[0], polygon[i].points[0], orient, budget) !== 1) fail("Ein Innenring liegt nicht vollständig innerhalb seines Aussenrings.");
      for (let j = 1; j < i; j++) if (boxesMeet(polygon[i].bounds, polygon[j].bounds) &&
        (ringContains(polygon[i], polygon[j].points[0], orient, budget) !== -1 || ringContains(polygon[j], polygon[i].points[0], orient, budget) !== -1)) fail("Innenringe dürfen sich nicht überlappen oder ineinander liegen.");
    }
  }
  for (let i = 0; i < polygons.length; i++) for (let j = 0; j < i; j++) if (boxesMeet(polygons[i][0].bounds, polygons[j][0].bounds) &&
    (polygonContains(polygons[i], polygons[j][0].points[0], orient, budget) !== -1 || polygonContains(polygons[j], polygons[i][0].points[0], orient, budget) !== -1)) fail("Teilflächen dürfen sich nicht überlappen oder ineinander liegen.");
  const coordinates = Object.freeze(polygons.map(polygon => Object.freeze(polygon.map(ring => ring.originalPoints))));
  const normalized = Object.freeze({ type: value.type, coordinates: value.type === "Polygon" ? coordinates[0] : coordinates });
  const info = Object.freeze({ bounds: Object.freeze(allBounds), polygons: coordinates, areaSigns: Object.freeze(polygons.map(polygon => Object.freeze(polygon.map(ring => Math.sign(ring.area))))), positions: total });
  known.set(normalized, info); return normalized;
}

export function revierGeometryInfo(value) { const shape = validateRevierGeometry(value); return known.get(shape); }

export function getRevierGeometryCentroid(value) {
  const shape = validateRevierGeometry(value); if (centroids.has(shape)) return centroids.get(shape);
  const info = known.get(shape), originX = info.bounds.west, originY = info.bounds.south;
  function sum() { return { value: 0, correction: 0 }; }
  function add(target, value) { const adjusted = value - target.correction, next = target.value + adjusted; target.correction = (next - target.value) - adjusted; target.value = next; }
  const weight = sum(), momentX = sum(), momentY = sum(); let absoluteWeight = 0;
  for (const polygon of info.polygons) for (let r = 0; r < polygon.length; r++) {
    const ring = polygon[r], [x, y] = ring[0], area = sum(), sx = sum(), sy = sum();
    for (let i = 0; i < ring.length - 1; i++) {
      const ax = ring[i][0] - x, ay = ring[i][1] - y, bx = ring[i + 1][0] - x, by = ring[i + 1][1] - y, cross = ax * by - bx * ay;
      add(area, cross); add(sx, (ax + bx) * cross); add(sy, (ay + by) * cross);
    }
    const mass = Math.abs(area.value) * (r === 0 ? 1 : -1);
    absoluteWeight += Math.abs(mass); add(weight, mass);
    add(momentX, (x - originX + sx.value / (3 * area.value)) * mass);
    add(momentY, (y - originY + sy.value / (3 * area.value)) * mass);
  }
  let result = null;
  if (weight.value > Math.max(AREA_EPSILON, absoluteWeight * Number.EPSILON * 64)) {
    const point = [originX + momentX.value / weight.value, originY + momentY.value / weight.value];
    if (point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90) result = Object.freeze(point);
  }
  centroids.set(shape, result); return result;
}

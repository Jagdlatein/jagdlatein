// Existing source budgets remain unchanged. Only the reviewed Vorarlberg
// catalogue has a distinct, finite feature/position envelope; no truncation.
export const REVIER_MAP_BOUNDARY_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, wireBytes: 3 * 1024 * 1024, features: 500, positions: 250000, operations: 12000000 });
const vorarlberg = Object.freeze({ ...REVIER_MAP_BOUNDARY_LIMITS, features: 503, positions: 311000 });
export function getRevierMapBoundaryLimits(sourceId) {
  return sourceId === 'at-v-jagdreviere-20260420' ? vorarlberg : REVIER_MAP_BOUNDARY_LIMITS;
}

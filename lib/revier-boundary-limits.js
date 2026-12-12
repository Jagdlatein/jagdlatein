// Existing source budgets remain unchanged. Only the reviewed Vorarlberg
// catalogue has a distinct, finite feature/position envelope; no truncation.
export const REVIER_MAP_BOUNDARY_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, wireBytes: 3 * 1024 * 1024, features: 500, positions: 250000, operations: 12000000 });
const vorarlberg = Object.freeze({ ...REVIER_MAP_BOUNDARY_LIMITS, features: 503, positions: 311000 });
// Reviewed Groß-Gerau original: 87 objects / 5178 positions including the
// unsupported shape. No other region receives these source-specific limits.
const grossGerau = Object.freeze({ ...REVIER_MAP_BOUNDARY_LIMITS, bytes: 1024 * 1024, wireBytes: 1024 * 1024, operations: 4000000, features: 87, positions: 6000 });
const chemnitz = Object.freeze({ ...REVIER_MAP_BOUNDARY_LIMITS, bytes: 1024 * 1024, wireBytes: 1024 * 1024, operations: 4000000, features: 20, positions: 10000 });
// Bern's complete17-object management catalogue:36370 original positions.
// Narrow finite envelope; the thirteen previous budgets remain unchanged.
const bern = Object.freeze({ ...REVIER_MAP_BOUNDARY_LIMITS, bytes: 2 * 1024 * 1024, wireBytes: 1024 * 1024, operations: 4000000, features: 17, positions: 40000 });
export function getRevierMapBoundaryLimits(sourceId) {
  return sourceId === 'ch-be-wildraeume-20260101' ? bern : sourceId === 'de-sn-chemnitz-jagdbezirke-20260917' ? chemnitz : sourceId === 'de-he-gross-gerau-jagdbezirke-20260914' ? grossGerau : sourceId === 'at-v-jagdreviere-20260420' ? vorarlberg : REVIER_MAP_BOUNDARY_LIMITS;
}

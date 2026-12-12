// Camera only: all original supported K envelopes are combined, never clipped,
// simplified or substituted for stored geometry. Other source fit caps stay unchanged.
import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';
import { recognizeKaerntenMapDataset } from './revier-kaernten-map-pages';
import { getRevierBounds } from './revier-core';
const cached = new WeakMap();
export function getKaerntenCameraEnvelope(value, { accountKey, country, region } = {}) {
  const data = recognizeKaerntenMapDataset(value, { accountKey, country, region });
  if (!data || data.source.id !== KAERNTEN_SOURCE.id || data.entries.length !== 1815 || data.completeness.ready !== 1800 || data.completeness.unsupported !== 15 || data.completeness.referenceAreas !== 83) return null;
  if (cached.has(data)) return cached.get(data);
  const bounds = { west: 180, south: 90, east: -180, north: -90 }; let count = 0;
  for (const entry of data.entries) {
    if (entry.status !== 'ready') continue;
    const next = getRevierBounds(entry.boundary);
    if (!next || !Object.values(next).every(Number.isFinite)) return null;
    bounds.west = Math.min(bounds.west, next.west); bounds.south = Math.min(bounds.south, next.south);
    bounds.east = Math.max(bounds.east, next.east); bounds.north = Math.max(bounds.north, next.north); count++;
  }
  if (count !== 1800) return null;
  const result = Object.freeze(bounds); cached.set(data, result); return result;
}

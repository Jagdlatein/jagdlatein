// Ephemeral map ruler: spherical surface distance, never a route, height
// profile or cadastral measurement. No persistence or provider calls.
// Model radius: NASA Earth Fact Sheet, volumetric radius 6371.000 km.
// Spherical method: https://www.movable-type.co.uk/scripts/latlong.html
const RADIUS = 6371000;
const radians = degrees => degrees * Math.PI / 180;
function readPoint(point) {
  try {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const longitude = point[0], latitude = point[1];
    return Number.isFinite(longitude) && Number.isFinite(latitude) && Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90 ? [longitude, latitude] : null;
  } catch { return null; }
}
export const isRevierMeasurePoint = point => readPoint(point) !== null;
export function getRevierMapDistance(first, second) {
  const a = readPoint(first), b = readPoint(second);
  if (!a || !b) return null;
  const lat1 = radians(a[1]), lat2 = radians(b[1]);
  const halfLatitude = Math.sin((lat2 - lat1) / 2);
  const halfLongitude = Math.sin(radians(b[0] - a[0]) / 2);
  const chord = halfLatitude * halfLatitude + Math.cos(lat1) * Math.cos(lat2) * halfLongitude * halfLongitude;
  return 2 * RADIUS * Math.asin(Math.sqrt(Math.max(0, Math.min(1, chord))));
}
export function formatRevierMapDistance(metres) {
  if (!Number.isFinite(metres) || metres < 0 || metres > Math.PI * RADIUS + 1e-6) return '–';
  if (metres > 0 && metres < 1) return 'ca. < 1 m';
  if (Math.round(metres) < 1000) return `ca. ${new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 }).format(metres)} m`;
  return `ca. ${new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 }).format(metres / 1000)} km`;
}

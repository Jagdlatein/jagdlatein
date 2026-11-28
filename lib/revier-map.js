import { getRevierBounds } from './revier-core';

function validProjection(value) {
  return value && [value.scale, value.left, value.top].every(Number.isFinite) && value.scale > 0 && value.bounds &&
    ['west', 'south', 'east', 'north'].every(key => Number.isFinite(value.bounds[key])) && value.bounds.east > value.bounds.west && value.bounds.north > value.bounds.south;
}

export function getRevierProjection(boundary) {
  const bounds = getRevierBounds(boundary);
  if (!bounds) return null;
  const width = bounds.east - bounds.west, height = bounds.north - bounds.south;
  const scale = Math.min(284 / width, 164 / height);
  return Object.freeze({ bounds, scale, left: (320 - width * scale) / 2, top: (200 - height * scale) / 2 });
}
export function revierPointToSvg(projection, position) {
  if (!validProjection(projection) || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite) || Math.abs(position[0]) > 180 || Math.abs(position[1]) > 90) return null;
  const result = [projection.left + (position[0] - projection.bounds.west) * projection.scale,
    projection.top + (projection.bounds.north - position[1]) * projection.scale];
  return result.every(Number.isFinite) ? result : null;
}
export function svgToRevierPoint(projection, position) {
  if (!validProjection(projection) || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite) || position[0] < 0 || position[0] > 320 || position[1] < 0 || position[1] > 200) return null;
  const result = [Number((projection.bounds.west + (position[0] - projection.left) / projection.scale).toFixed(6)),
    Number((projection.bounds.north - (position[1] - projection.top) / projection.scale).toFixed(6))];
  return result.every(Number.isFinite) && Math.abs(result[0]) <= 180 && Math.abs(result[1]) <= 90 ? result : null;
}

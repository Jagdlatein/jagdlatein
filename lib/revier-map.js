import { getRevierBounds } from './revier-core';

export function getRevierProjection(boundary) {
  const bounds = getRevierBounds(boundary);
  if (!bounds) return null;
  const width = bounds.east - bounds.west, height = bounds.north - bounds.south;
  const scale = Math.min(284 / width, 164 / height);
  return { bounds, scale, left: (320 - width * scale) / 2, top: (200 - height * scale) / 2 };
}
export function revierPointToSvg(projection, position) {
  if (!projection || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite)) return null;
  return [projection.left + (position[0] - projection.bounds.west) * projection.scale,
    projection.top + (projection.bounds.north - position[1]) * projection.scale];
}
export function svgToRevierPoint(projection, position) {
  if (!projection || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite) || position[0] < 0 || position[0] > 320 || position[1] < 0 || position[1] > 200) return null;
  return [Number((projection.bounds.west + (position[0] - projection.left) / projection.scale).toFixed(6)),
    Number((projection.bounds.north - (position[1] - projection.top) / projection.scale).toFixed(6))];
}

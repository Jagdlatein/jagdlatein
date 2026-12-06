// Stored Revier points are [longitude, latitude]. Copy only the exact numbers.
export function revierCoordinateText(position) {
  if (!Array.isArray(position) || position.length !== 2 ||
      typeof position[0] !== 'number' || !Number.isFinite(position[0]) || Math.abs(position[0]) > 180 ||
      typeof position[1] !== 'number' || !Number.isFinite(position[1]) || Math.abs(position[1]) > 90) return null;
  return `${position[1]}, ${position[0]}`;
}

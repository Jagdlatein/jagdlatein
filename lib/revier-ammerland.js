// Landkreis Ammerland WFS, metadata 2025-06-19, checked 2026-12-30.
// Keyed by JAGDBEZIRKE_n, never by response order or repeated district
// numbers. Only the municipality column is needed on the client.
export const AMMERLAND_BOUNDARY_SOURCE_ID = 'de-ni-ammerland-jagdbezirke-20250619';
const groups = {
  Apen: [0, 1, 2, 3, 4, 5, 6, 108, 114, 117, 118],
  'Bad Zwischenahn': [22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 107, 112, 119, 121, 122, 123, 125],
  Edewecht: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 116],
  Rastede: [83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 113],
  Westerstede: [38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 105, 106, 109, 110, 111, 124],
  Wiefelstede: [66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 115, 120, 126, 127],
};
export const AMMERLAND_TOWNS = Object.freeze(Object.keys(groups));
const municipality = new Map(AMMERLAND_TOWNS.flatMap(town => groups[town].map(id => [String(id), town])));

export function ammerlandTown(sourceId, id) {
  return sourceId === AMMERLAND_BOUNDARY_SOURCE_ID ? municipality.get(id) || null : null;
}

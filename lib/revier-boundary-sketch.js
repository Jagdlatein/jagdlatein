// Local sketches describe a user's own outline, not an official boundary or
// hunting entitlement. Nothing here reads location, stores data or sends it.
import { validateRevierGeometry } from './revier-geometry';

export const REVIER_SKETCH_MAX_POINTS = 128;

function fail(message) { throw new Error(message); }

// Inspect descriptors before reading an element: sparse/inherited entries,
// accessors and extra properties must not enter a drawing through coercion.
function ownArray(value, maximum, message) {
  let length, keys, prototype;
  try {
    if (!Array.isArray(value)) fail(message);
    prototype = Object.getPrototypeOf(value);
    length = Object.getOwnPropertyDescriptor(value, 'length');
  } catch { fail(message); }
  if (prototype !== Array.prototype || !length || !Object.hasOwn(length, 'value') ||
      !Number.isSafeInteger(length.value) || length.value < 0 || length.value > maximum) fail(message);
  // Reject an oversized array before enumerating or copying any of its entries.
  try { keys = Reflect.ownKeys(value); } catch { fail(message); }
  if (keys.length !== length.value + 1) fail(message);
  const result = [];
  for (let index = 0; index < length.value; index++) {
    let descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(value, String(index)); } catch { fail(message); }
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) fail(message);
    result.push(descriptor.value);
  }
  return result;
}

function pointCopy(value) {
  const point = ownArray(value, 2, 'Jeder Eckpunkt braucht genau zwei eigene Koordinaten ohne Zusatzfelder.');
  if (point.length !== 2 || point.some(number => typeof number !== 'number' || !Number.isFinite(number)) ||
      Math.abs(point[0]) > 180 || Math.abs(point[1]) > 85) {
    fail('Die Eckpunkte brauchen gültige Längen- und Breitengrade (−180 bis 180 / −85 bis 85).');
  }
  return Object.freeze(point);
}

export function normalizeRevierSketchPoints(value) {
  const points = ownArray(value, REVIER_SKETCH_MAX_POINTS,
    `Die Skizze braucht eine eindeutige Punktliste mit höchstens ${REVIER_SKETCH_MAX_POINTS} Eckpunkten.`);
  return Object.freeze(points.map(pointCopy));
}

export function appendRevierSketchPoint(points, point) {
  const copied = normalizeRevierSketchPoints(points);
  if (copied.length >= REVIER_SKETCH_MAX_POINTS) {
    fail(`Die Skizze hat bereits ${REVIER_SKETCH_MAX_POINTS} Eckpunkte. Bitte zuerst einen Punkt zurücknehmen.`);
  }
  return Object.freeze([...copied, pointCopy(point)]);
}

export function undoRevierSketchPoint(points) {
  return Object.freeze(normalizeRevierSketchPoints(points).slice(0, -1));
}

export function finishRevierBoundarySketch(points) {
  const copied = normalizeRevierSketchPoints(points);
  const different = new Set(copied.map(point => `${point[0]},${point[1]}`));
  if (different.size < 3) fail('Bitte mindestens drei unterschiedliche Eckpunkte setzen.');
  const first = copied[0], last = copied[copied.length - 1];
  const closed = first[0] === last[0] && first[1] === last[1];
  // Drawing a corner twice remains an input mistake in a manual sketch.
  // Provider rings may contain exact zero-length edges, but a draft accepts
  // only its single explicit closing point and never removes user input.
  if (different.size !== copied.length - (closed ? 1 : 0)) fail('Die Skizze enthält wiederholte oder berührende Eckpunkte. Bitte den zusätzlichen Punkt zurücknehmen.');
  const ring = first[0] === last[0] && first[1] === last[1] ? [...copied] : [...copied, [...first]];
  // The established validator checks the complete outline and keeps every
  // coordinate, its order and winding. It never repairs a crossing or duplicate.
  return validateRevierGeometry({ type: 'Polygon', coordinates: [ring] });
}

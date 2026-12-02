// Server-only, immutable SG archive snapshot. No WFS or runtime network fetch.
// EPSG:1676 is only the documented coordinate operation: its1m operation
// accuracy does not replace the source's10–25m accuracy or establish rights.
import { createHash } from 'node:crypto';
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { RevierError } from './revier-server';
import { ST_GALLEN_ORIGINAL_CATALOGUE, ST_GALLEN_ORIGINAL_OBJECT_COUNT, ST_GALLEN_ORIGINAL_POSITIONS,
  ST_GALLEN_TERRITORY_COUNT, ST_GALLEN_OTHER_COUNT, getStGallenBoundaryKind, getStGallenBoundaryCategory } from './revier-stgallen-catalogue';

export const ST_GALLEN_BOUNDARY_SOURCE_ID = 'ch-sg-jagdreviere-20240819';
export const ST_GALLEN_SNAPSHOT_SHA256 = '397338745bd726f87ac3e8c18b76d11cfb4799d9bf1771e0cc0bbf2f796841ba';
// The source file ends in one newline. Importing JSON removes that byte; this
// hash pins the same complete object under JSON.stringify without the newline.
export const ST_GALLEN_SNAPSHOT_CONTENT_SHA256 = '2a4c3b9b33ea516354c8f04c22e44adb79983980979a9fba744e5c11acbb600a';
export const ST_GALLEN_BOUNDARY_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, wireBytes: 3 * 1024 * 1024,
  features: 500, positions: 250000, operations: 12000000 });
export const ST_GALLEN_SNAPSHOT_PROVENANCE = Object.freeze({
  archiveSha256: '09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d',
  sourceCrs: 'EPSG:2056', targetCrs: 'EPSG:4326', operation: 'EPSG:1676', operationAccuracyMetres: 1,
  datasetDate: '2024-08-19', fetchedAt: '2026-12-01T12:25:17.219Z',
});
const catalogue = new Map(ST_GALLEN_ORIGINAL_CATALOGUE.map(value => [value.id, value]));
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig geprüft werden. Bitte später erneut versuchen.'); }
const sourceMatches = source => source?.id === ST_GALLEN_BOUNDARY_SOURCE_ID && source.country === 'CH' && source.region === 'SG' && source.datasetDate === '2024-08-19';

export function parseStGallenBoundaries(value, source) {
  if (!sourceMatches(source) || !exact(value, ['type', 'provenance', 'features']) || value.type !== 'FeatureCollection' ||
      !exact(value.provenance, Object.keys(ST_GALLEN_SNAPSHOT_PROVENANCE)) ||
      Object.entries(ST_GALLEN_SNAPSHOT_PROVENANCE).some(([key, expected]) => value.provenance[key] !== expected) ||
      !Array.isArray(value.features) || value.features.length !== ST_GALLEN_ORIGINAL_OBJECT_COUNT || value.features.length > ST_GALLEN_BOUNDARY_LIMITS.features) throw unavailable();
  const ids = new Set(); let positions = 0, rings = 0, arrayNodes = 0;
  // Inspect identity/category and the complete original payload before any
  // geometry is accepted. Extra private attributes can never enter the result.
  for (const feature of value.features) {
    const p = feature?.properties, original = catalogue.get(feature?.id);
    if (!exact(feature, ['type', 'id', 'properties', 'geometry']) || feature.type !== 'Feature' || typeof feature.id !== 'string' ||
        !/^[1-9]\d{0,5}$/.test(feature.id) || ids.has(feature.id) || !original ||
        !exact(p, ['R_NR', 'R_NAME', 'R_KAT']) || p.R_NR !== feature.id || p.R_NAME !== original.name || p.R_KAT !== original.category ||
        getStGallenBoundaryKind(feature.id, p.R_NAME) !== original.kind || getStGallenBoundaryCategory(feature.id, p.R_NAME) !== p.R_KAT) throw unavailable();
    ids.add(feature.id);
    let ownPositions = 0, ownRings = 0; const stack = [feature.geometry?.coordinates];
    while (stack.length) {
      const part = stack.pop(); if (!Array.isArray(part)) continue;
      if (++arrayNodes > ST_GALLEN_BOUNDARY_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') { ownPositions++; if (++positions > ST_GALLEN_BOUNDARY_LIMITS.positions) throw unavailable(); }
      else {
        if (Array.isArray(part[0]) && typeof part[0][0] === 'number') { ownRings++; rings++; }
        for (const child of part) if (Array.isArray(child)) { stack.push(child); if (stack.length > ST_GALLEN_BOUNDARY_LIMITS.positions * 4) throw unavailable(); }
      }
    }
    if (ownPositions !== original.positions || ownRings !== original.rings) throw unavailable();
  }
  if (positions !== ST_GALLEN_ORIGINAL_POSITIONS || rings !== 271) throw unavailable();
  let encoded;
  try { encoded = JSON.stringify(value); } catch { throw unavailable(); }
  if (new TextEncoder().encode(encoded).length > ST_GALLEN_BOUNDARY_LIMITS.bytes ||
      createHash('sha256').update(encoded, 'utf8').digest('hex') !== ST_GALLEN_SNAPSHOT_CONTENT_SHA256) throw unavailable();
  const budget = createRevierGeometryBudget(ST_GALLEN_BOUNDARY_LIMITS.operations);
  const entries = value.features.map(feature => {
    const original = catalogue.get(feature.id), kind = original.kind;
    let boundary = null; try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    const roleNotice = kind === 'territory' ? 'Originalkategorie: Jagdgebiet. Die heutige örtliche Geltung und eine Jagdberechtigung sind gesondert zu prüfen.' :
      `Originalkategorie: ${original.category}. Dieses Objekt ist nicht als Jagdrevier übernehmbar; die genaue örtliche Regelung ist gesondert zu prüfen. Die Kategorie wird nicht als pauschales Jagdverbot ausgelegt.`;
    return Object.freeze({ id: feature.id, name: original.name, category: original.category, kind, boundary, status: boundary ? 'ready' : 'unsupported',
      message: roleNotice + (boundary ? ' Vollständige umgerechnete Originalgeometrie.' : ' Die Originalgeometrie wird nicht vollständig unterstützt; keine vereinfachte oder teilweise Übernahme.') });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  if (entries.filter(value => value.kind === 'territory').length !== ST_GALLEN_TERRITORY_COUNT ||
      entries.filter(value => value.kind !== 'territory').length !== ST_GALLEN_OTHER_COUNT) throw unavailable();
  return Object.freeze({ source, fetchedAt: ST_GALLEN_SNAPSHOT_PROVENANCE.fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({
    numberMatched: ST_GALLEN_ORIGINAL_OBJECT_COUNT, numberReturned: ST_GALLEN_ORIGINAL_OBJECT_COUNT,
    featureCount: ST_GALLEN_ORIGINAL_OBJECT_COUNT, complete: true, territories: ST_GALLEN_TERRITORY_COUNT, protectedAreas: ST_GALLEN_OTHER_COUNT,
    ready: entries.filter(entry => entry.status === 'ready').length, unsupported: entries.filter(entry => entry.status === 'unsupported').length,
  }) });
}

export async function fetchStGallenBoundaries({ source } = {}) {
  if (!sourceMatches(source)) throw unavailable();
  // Keep the original ZIP receipt, including after later page loads/cache hits.
  // The literal require is lazy and statically traceable: unrelated source
  // requests never parse this5MB archive. There is no network fallback or
  // user-controlled path, and invalid sources fail before the file is loaded.
  const snapshot = require('../data/geodata/sg-jagdreviere-20240819.json');
  return parseStGallenBoundaries(snapshot, source);
}

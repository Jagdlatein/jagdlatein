// Server-only pinned Bern management perimeters. No WFS/runtime provider fetch.
// The original small multipart component of WRNR2 remains unsupported; it is
// neither discarded nor repaired. Source precision is not operation precision.
import { createHash } from 'node:crypto';
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { getRevierBoundarySourceById } from './revier-boundary-sources';
import { RevierError } from './revier-server';
import { BERN_BOUNDARY_SOURCE_ID, BERN_CATALOGUE, BERN_ORIGINAL_OBJECT_COUNT,
  BERN_ORIGINAL_POSITIONS, BERN_ORIGINAL_RINGS, BERN_SNAPSHOT_FETCHED_AT, getBernBoundaryEntry } from './revier-bern-catalogue';

export { BERN_BOUNDARY_SOURCE_ID } from './revier-bern-catalogue';
export const BERN_SNAPSHOT_SHA256 = '13c73f4d887dbf3f6dbff6f9e9e972a777660380fc31dd234e39959a39a38584';
export const BERN_SNAPSHOT_CONTENT_SHA256 = '8cea0ca76ac8f79c78ae53393bbbdb28481ae4cba5aa0d7786302e31e3056d65';
export const BERN_BOUNDARY_LIMITS = Object.freeze({ bytes: 2 * 1024 * 1024, wireBytes: 1024 * 1024,
  features: 17, positions: 40000, operations: 4000000 });
export const BERN_SNAPSHOT_PROVENANCE = Object.freeze({
  archiveSha256: '3044fa94a504d0f2e47ca63b10f771ac63713851d64b9382296dcea84118d205',
  gpkgSha256: '1afd10b4eb6271f6edd428a55bb9be0acb151fcdb4bd638199471891ea5e12ab',
  sourceCrs: 'EPSG:2056', targetCrs: 'EPSG:4326', operation: 'EPSG:1676', operationAccuracyMetres: 1,
  datasetDate: '2026-01-01', fetchedAt: BERN_SNAPSHOT_FETCHED_AT,
});
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Wildraumgrenzen konnten nicht vollständig geprüft werden. Bitte später erneut versuchen.'); }
function sourceMatches(source) {
  const expected = getRevierBoundarySourceById(BERN_BOUNDARY_SOURCE_ID);
  return expected && exact(source, Object.keys(expected)) && Object.entries(expected).every(([key, value]) => source[key] === value);
}

export function parseBernBoundaries(value, source) {
  if (!sourceMatches(source) || !exact(value, ['type', 'provenance', 'features']) || value.type !== 'FeatureCollection' ||
      !exact(value.provenance, Object.keys(BERN_SNAPSHOT_PROVENANCE)) ||
      Object.entries(BERN_SNAPSHOT_PROVENANCE).some(([key, expected]) => value.provenance[key] !== expected) ||
      !Array.isArray(value.features) || value.features.length !== BERN_ORIGINAL_OBJECT_COUNT) throw unavailable();
  const ids = new Set(); let positions = 0, rings = 0, arrayNodes = 0;
  for (const feature of value.features) {
    const p = feature?.properties, original = getBernBoundaryEntry(feature?.id);
    if (!exact(feature, ['type', 'id', 'properties', 'geometry']) || feature.type !== 'Feature' || ids.has(feature.id) || !original ||
        !exact(p, ['wrnr', 'wildrt_wrname_de', 'wildrt_wrname_fr']) || p.wrnr !== Number(original.id) ||
        p.wildrt_wrname_de !== original.name || p.wildrt_wrname_fr !== original.nameFr) throw unavailable();
    ids.add(feature.id);
    let ownPositions = 0, ownRings = 0; const stack = [feature.geometry?.coordinates];
    while (stack.length) {
      const part = stack.pop(); if (!Array.isArray(part)) continue;
      if (++arrayNodes > BERN_BOUNDARY_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') { ownPositions++; if (++positions > BERN_BOUNDARY_LIMITS.positions) throw unavailable(); }
      else {
        if (Array.isArray(part[0]) && typeof part[0][0] === 'number') { ownRings++; rings++; }
        for (const child of part) if (Array.isArray(child)) { stack.push(child); if (stack.length > BERN_BOUNDARY_LIMITS.positions * 4) throw unavailable(); }
      }
    }
    if (ownPositions !== original.positions || ownRings !== original.rings) throw unavailable();
  }
  if (positions !== BERN_ORIGINAL_POSITIONS || rings !== BERN_ORIGINAL_RINGS) throw unavailable();
  let encoded;
  try { encoded = JSON.stringify(value); } catch { throw unavailable(); }
  if (new TextEncoder().encode(encoded).length > BERN_BOUNDARY_LIMITS.bytes ||
      createHash('sha256').update(encoded, 'utf8').digest('hex') !== BERN_SNAPSHOT_CONTENT_SHA256) throw unavailable();
  const budget = createRevierGeometryBudget(BERN_BOUNDARY_LIMITS.operations);
  const entries = value.features.map(feature => {
    const original = getBernBoundaryEntry(feature.id);
    let boundary = null; try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    return Object.freeze({ id: feature.id, name: original.name, kind: 'reference-area', boundary,
      status: boundary ? 'ready' : 'unsupported',
      message: 'Wildraum zur grossräumigen Wildbewirtschaftung im Patentkanton Bern; kein privates Pachtrevier. Diese Ebene weist keine Schutzgebietsregeln aus; überlagernde Schutzgebiete und örtliche Regeln gesondert prüfen. Nicht als eigenes Jagdrevier übernehmbar. ' +
        (boundary ? 'Vollständige umgerechnete Originalgeometrie; ohne Rechtswirkung oder Bestätigung einer Jagdberechtigung.' : 'Die vollständige Originalgeometrie wird nicht unterstützt; keine vereinfachte oder teilweise Darstellung.') });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source, fetchedAt: BERN_SNAPSHOT_PROVENANCE.fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({
    numberMatched: BERN_CATALOGUE.length, numberReturned: BERN_CATALOGUE.length, featureCount: BERN_CATALOGUE.length,
    complete: true, territories: 0, protectedAreas: 0, referenceAreas: BERN_CATALOGUE.length,
    ready: entries.filter(entry => entry.status === 'ready').length, unsupported: entries.filter(entry => entry.status === 'unsupported').length,
  }) });
}

export async function fetchBernBoundaries({ source } = {}) {
  if (!sourceMatches(source)) throw unavailable();
  // Literal, lazy server-only require. Invalid/unrelated sources cannot load
  // this1.4MB source file; no provider fallback or user-controlled file path.
  const snapshot = require('../data/geodata/be-wildraeume-20260101.json');
  return parseBernBoundaries(snapshot, source);
}

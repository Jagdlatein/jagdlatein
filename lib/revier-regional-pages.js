import { createRevierGeometryBudget, validateRevierGeometry, revierGeometryInfo } from './revier-geometry';
import { HOCHSAUERLAND, isDrawableRegionalReference, isRegionalReference, regionalIndex, regionalSource } from './revier-regional-sources';

// Issued only for the complete, account-bound sequence. A JSON copy or an
// object assembled by a different request has no corresponding owner.
const issued = new WeakMap();
const unavailable = 'Die Grenzdaten konnten nicht vollständig geprüft werden. Bitte erneut laden.';
function requireValid(condition) { if (!condition) throw new Error(unavailable); }

export function recognizeRegionalMap(data, { country, region, accountKey }) {
  const owns = issued.get(data);
  if (!owns) return null;
  try {
    if (owns() === true) return data.accountKey === accountKey &&
      data.source.country === country && data.source.region === region ? data : null;
  } catch { /* A failed owner check also expires this issuance. */ }
  issued.delete(data);
  return null;
}

async function readPage(response, meta, signal, current) {
  requireValid(meta.bytes > 0 && meta.bytes <= 2 * 1024 * 1024 && response.body?.getReader);
  const reader = response.body.getReader(), buffer = new Uint8Array(meta.bytes);
  const stop = () => { try { reader.cancel().catch(() => {}); } catch {} };
  signal.addEventListener('abort', stop, { once: true });
  let offset = 0;
  try {
    const length = response.headers.get('content-length');
    const encoding = response.headers.get('content-encoding');
    if (length !== null && (!encoding || encoding === 'identity')) requireValid(length === String(meta.bytes));
    while (!signal.aborted && current()) {
      const { value, done } = await reader.read();
      requireValid(!signal.aborted && current());
      if (done) break;
      requireValid(value?.length && offset + value.length <= buffer.length);
      buffer.set(value, offset); offset += value.length;
    }
    requireValid(current() && !signal.aborted && offset === buffer.length);
  } catch (error) { stop(); throw error; }
  finally { signal.removeEventListener('abort', stop); reader.releaseLock(); }
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', buffer));
  requireValid(!signal.aborted && current() && Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') === meta.sha256);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
}

export async function fetchArchivePage({ source, page, meta, accountKey, signal, current, block }) {
  requireValid(current() && !signal.aborted);
  const query = new URLSearchParams({ source: source.id, page: String(page) });
  const response = await fetch('/api/revier/boundaries/regional?' + query, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal,
    headers: { 'x-jagdlatein-account-generation': accountKey },
  });
  if (!current() || signal.aborted || !response.ok || response.headers.get('x-jagdlatein-account-generation') !== accountKey ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) {
    try { response.body?.cancel().catch(() => {}); } catch {}
    if (current() && [401, 403, 409].includes(response.status)) block();
    throw new Error(unavailable);
  }
  return readPage(response, meta, signal, current);
}

export async function readRegionalMap({ sourceId, accountKey, signal, current, owner, block, progress }) {
  requireValid(typeof accountKey === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountKey));
  const source = regionalSource(sourceId), index = regionalIndex(sourceId);
  requireValid(source && index && index.pages.length <= 10 &&
    (sourceId === HOCHSAUERLAND ? index.ids.length === 575 : index.ids.length <= 484));
  const entries = [], budget = createRevierGeometryBudget(12000000);
  let ready = 0, protectedAreas = 0, referenceAreas = 0;
  for (const [page, meta] of index.pages.entries()) {
    const rows = await fetchArchivePage({ source, page, meta, accountKey, signal, current, block });
    requireValid(current() && !signal.aborted && Array.isArray(rows) && rows.length === meta.count);
    let positions = 0, available = 0;
    for (const { id, name, kind, geometry } of rows) {
      requireValid(index.ids[entries.length] === id && name && name.length <= 160 &&
        ['territory','special-area','reference-area'].includes(kind) &&
        isRegionalReference(sourceId, id) === (kind === 'reference-area') &&
        (kind !== 'reference-area' || isDrawableRegionalReference(sourceId, id) === (geometry !== null)) &&
        (!source.referenceOnly || kind === 'reference-area') &&
        index.blocked.includes(id) === (geometry === null || kind !== 'territory'));
      const boundary = geometry === null ? null : validateRevierGeometry(geometry, budget);
      if (boundary) { positions += revierGeometryInfo(boundary).positions; available++; }
      if (kind === 'reference-area') referenceAreas++;
      if (kind === 'special-area') protectedAreas++;
      const boundarySource = boundary && Object.freeze({ sourceId, featureId: id, datasetDate: source.datasetDate, fetchedAt: index.fetchedAt, changed: false });
      entries.push(Object.freeze({ id, name, kind, boundary, boundarySource, status: boundary ? 'ready' : 'unsupported',
        message: !boundary ? 'Originalgeometrie nicht darstellbar.' : kind === 'territory' ? source.notice : 'Keine Übernahme als Jagdrevier.' }));
    }
    requireValid(positions === meta.positions && available === meta.ready);
    ready += available;
    progress(page + 1, index.pages.length);
  }
  const total = entries.length;
  requireValid(total === index.ids.length && current() && !signal.aborted && owner());
  const completeness = Object.freeze({ numberMatched: total, numberReturned: total, featureCount: total, complete: true,
    territories: total - protectedAreas - referenceAreas, protectedAreas, referenceAreas, ready, unsupported: total - ready });
  const data = Object.freeze({ accountKey, available: true, mode: 'map', source, fetchedAt: index.fetchedAt, completeness,
    entries: Object.freeze(entries), message: source.notice });
  issued.set(data, owner);
  return data;
}

import { regionalSource, BURGENLAND, swissOrientationSource } from '../lib/revier-regional-sources';
import { readRegionalMap } from '../lib/revier-regional-pages';
import useRevierKaerntenMapBoundaries from './useRevierKaerntenMapBoundaries';
import { useEffect, useRef, useState } from 'react';
import { getRevierBoundarySource, REVIER_BOUNDARY_SOURCES } from '../lib/revier-boundary-sources';
import { normalizeRevierMapBoundaries, REVIER_MAP_BOUNDARY_LIMITS } from '../lib/revier-map-boundaries';
import { REVIER_BOUNDARY_TRANSPORT_HEADER, REVIER_BOUNDARY_STREAM_TRANSPORT } from '../lib/revier-boundary-transport';
import { getRevierMapBoundaryLimits } from '../lib/revier-boundary-limits';

// The eleven previous source envelopes are unchanged. The separately reviewed
// Groß-Gerau source adds only 87 objects / 6000 points / 1MiB decoded and wire /
// 4M operations. These narrow limits also apply in its reader and normalizer.
// Chemnitz adds exactly 20 objects / 10000 original positions / 1MiB decoded
// and wire / 4M operations. All twelve existing source budgets stay unchanged.
// Bern adds only17 management perimeters /40000 points /2MiB decoded /1MiB
// wire /4M operations. Thirteen earlier individual budgets remain unchanged.
export const REVIER_ALL_MAP_BOUNDARY_LIMITS = Object.freeze({ sources: 14,
  bytes: 11 * REVIER_MAP_BOUNDARY_LIMITS.bytes + 4 * 1024 * 1024, wireBytes: 11 * REVIER_MAP_BOUNDARY_LIMITS.wireBytes + 3 * 1024 * 1024,
  features: 10 * REVIER_MAP_BOUNDARY_LIMITS.features + 503 + 87 + 20 + 17, positions: 10 * REVIER_MAP_BOUNDARY_LIMITS.positions + 311000 + 6000 + 10000 + 40000,
  operations: 11 * REVIER_MAP_BOUNDARY_LIMITS.operations + 3 * 4000000 });
const initial = (origin, scope) => ({ origin, scope, phase: 'idle', data: null, datasets: [], failures: [], error: '' });
const unavailable = 'Die amtlichen Reviergrenzen sind gerade nicht verfügbar.';
const tooLarge = 'Die Reviergrenzen überschreiten die Darstellungsgrenze.';
const sessionChanged = 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
function cancel(value) { try { Promise.resolve(value?.cancel()).catch(() => {}); } catch {} }

// Requests contain released source jurisdictions only, never a private shape,
// pin, viewport, GPS fix or account identifier. Existing API authentication applies.
function useLegacyRevierMapBoundaries({ territory, accountKey, origin, enabled, isCurrent, onSessionInvalid, allAvailable = false, regionalId = null }) {
  const identity = useRef(null), signature = [origin, accountKey, territory.country, territory.region, allAvailable, regionalId];
  if (!identity.current || signature.some((value, i) => !Object.is(value, identity.current.signature[i]))) identity.current = { signature };
  const scope = identity.current;
  const [state, setState] = useState(() => initial(origin, scope)), stateRef = useRef(state); stateRef.current = state;
  const current = useRef(null), mounted = useRef(null), mountedScope = useRef(null), operation = useRef(null), signedOut = useRef(false);
  const previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; signedOut.current = false; }
  current.current = { origin, scope, enabled, isCurrent, onSessionInvalid };
  const live = () => {
    try { return mounted.current === origin && mountedScope.current === scope && current.current.scope === scope && current.current.origin === origin && current.current.enabled && !signedOut.current && isCurrent() === true && current.current.isCurrent() === true; } catch { return false; }
  };
  function publish(value) { const next = { ...value, origin, scope }; stateRef.current = next; setState(next); }
  async function load() {
    if (!live() || operation.current) return false;
    const sources = regionalId ? [regionalSource(regionalId)] : allAvailable ? [...REVIER_BOUNDARY_SOURCES] : [getRevierBoundarySource(territory.country, territory.region)].filter(Boolean);
    if (!sources.length) { publish({ phase: 'unavailable', data: null, datasets: [], failures: [], error: '' }); return false; }
    if (sources.length > REVIER_ALL_MAP_BOUNDARY_LIMITS.sources || new Set(sources.map(source => source.id)).size !== sources.length) {
      publish({ phase: 'error', data: null, datasets: [], failures: [], error: tooLarge }); return false;
    }
    const previous = stateRef.current.scope === scope ? stateRef.current : initial(origin, scope);
    const retryPartial = allAvailable && previous.datasets.length > 0 && previous.failures.length > 0;
    const retained = retryPartial ? previous.datasets : [];
    const requested = retryPartial ? sources.filter(source => previous.failures.some(failure => failure.sourceId === source.id)) : sources;
    const job = { controller: new AbortController(), requests: new Set(), results: new Map(retained.map(value => [value.source.id, value])),
      failures: new Map(), pending: requested.length, blocked: false };
    operation.current = job;
    const currentJob = () => live() && operation.current === job && !job.controller.signal.aborted;
    const updateJob = () => {
      if (!currentJob()) return;
      const datasets = sources.map(source => job.results.get(source.id)).filter(Boolean);
      const failures = sources.map(source => job.failures.get(source.id)).filter(Boolean);
      const data = allAvailable ? null : datasets[0] || null;
      publish({ phase: datasets.length ? 'ready' : job.pending ? 'loading' : 'error', data, datasets, failures,
        error: datasets.length || job.pending ? '' : failures[0]?.error || unavailable });
    };
    const stop = () => {
      for (const request of job.requests) {
        request.controller.abort(); cancel(request.reader);
        if (request.body && !request.body.locked) cancel(request.body);
      }
    };
    job.controller.signal.addEventListener('abort', stop, { once: true });
    updateJob();
    async function requestSource(source) {
      const request = { controller: new AbortController(), body: null, reader: null }; job.requests.add(request);
      const active = () => currentJob() && !request.controller.signal.aborted;
      let timer, timedOut = false, rejectAbort;
      const aborted = new Promise((_, reject) => { rejectAbort = reject; });
      const onAbort = () => rejectAbort(Error(timedOut ? 'Der Grenzabruf dauert zu lange. Bitte erneut versuchen.' : unavailable));
      request.controller.signal.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(() => { timedOut = true; request.controller.abort(); }, regionalId ? 90000 : 22000);
      try {
        const block = () => {
          if (job.blocked || !currentJob()) return;
          job.blocked = true;
          publish({ phase: 'blocked', data: null, datasets: [], failures: [], error: sessionChanged });
          signedOut.current = true; job.controller.abort();
          current.current.onSessionInvalid?.(sessionChanged);
        };
        if (regionalId) {
          const pages = readRegionalMap({ sourceId: regionalId, accountKey, signal: request.controller.signal,
            current: active, owner: live, block,
            progress: (pagesDone, pagesTotal) => {
              if (active()) publish({ ...initial(origin, scope), phase: 'loading', progress: { pagesDone, pagesTotal } });
            } });
          const result = await Promise.race([pages, aborted]);
          if (active()) job.results.set(source.id, result);
          return;
        }
        const query = new URLSearchParams({ country: source.country, region: source.region, mode: 'map' });
        const work = (async () => {
          const response = await fetch(`/api/revier/boundaries?${query}`, { credentials: 'same-origin', cache: 'no-store', signal: request.controller.signal,
            headers: { [REVIER_BOUNDARY_TRANSPORT_HEADER]: REVIER_BOUNDARY_STREAM_TRANSPORT } });
          if (!active()) { cancel(response.body); return null; }
          request.body = response.body;
          if ([401, 403, 409].includes(response.status)) {
            block();
            return null;
          }
          if (!response.ok) throw Error(unavailable);
          if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) throw Error('Die Reviergrenzen konnten nicht vollständig geprüft werden.');
          const sourceLimits = getRevierMapBoundaryLimits(source.id);
          const wireLimit = sourceLimits.wireBytes || sourceLimits.bytes;
          const streamed = response.headers.get(REVIER_BOUNDARY_TRANSPORT_HEADER) === REVIER_BOUNDARY_STREAM_TRANSPORT;
          const encoded = (response.headers.get('content-encoding') || '').trim().toLowerCase();
          const decodedLimit = streamed || encoded === 'gzip' ? sourceLimits.bytes : wireLimit;
          const declaredLimit = streamed && (!encoded || encoded === 'identity') ? sourceLimits.bytes : wireLimit;
          const declared = response.headers.get('content-length');
          if (declared && (!/^\d+$/.test(declared) || Number(declared) > declaredLimit)) throw Error(tooLarge);
          const reader = response.body?.getReader(); request.reader = reader;
          let raw;
          if (reader) {
            const parts = []; let size = 0;
            try {
              while (true) {
                const next = await reader.read();
                if (!active()) { cancel(reader); return null; }
                if (next.done) break;
                size += next.value.length;
                if (size > decodedLimit) { cancel(reader); throw Error(tooLarge); }
                parts.push(next.value);
              }
              const bytes = new Uint8Array(size); let offset = 0;
              for (const part of parts) { bytes.set(part, offset); offset += part.length; }
              try { raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
              catch { throw Error('Die Reviergrenzen konnten nicht vollständig gelesen werden. Bitte erneut laden.'); }
            } finally { reader.releaseLock(); request.reader = null; }
          } else {
            raw = await response.text();
            if (new TextEncoder().encode(raw).length > decodedLimit) throw Error(tooLarge);
          }
          if (!active()) return null;
          const value = normalizeRevierMapBoundaries(JSON.parse(raw), { country: source.country, region: source.region, accountKey });
          if (!value) throw Error('Die Reviergrenzen konnten nicht vollständig geprüft werden.');
          return value;
        })();
        const result = await Promise.race([work, aborted]);
        if (currentJob() && result) job.results.set(source.id, result);
      } catch (error) {
        if (currentJob()) job.failures.set(source.id, { sourceId: source.id, error: error instanceof Error ? error.message : unavailable });
      } finally {
        clearTimeout(timer); request.controller.signal.removeEventListener('abort', onAbort); request.controller.abort();
        cancel(request.reader); if (request.body && !request.body.locked) cancel(request.body);
        job.requests.delete(request); job.pending--; updateJob();
      }
    }
    try {
      await Promise.allSettled(requested.map(source => requestSource(source)));
      return currentJob() && job.results.size > 0;
    } finally {
      job.controller.abort(); job.controller.signal.removeEventListener('abort', stop);
      if (operation.current === job) operation.current = null;
    }
  }
  useEffect(() => {
    mounted.current = origin; mountedScope.current = scope;
    const logout = () => {
      // A removed listener may already be queued. Its previous owner cannot
      // sign out, cancel or clear a successor, including same-origin mode changes.
      if (mounted.current !== origin || current.current.origin !== origin || mountedScope.current !== scope || current.current.scope !== scope) return;
      signedOut.current = true; operation.current?.controller.abort(); operation.current = null;
      const next = initial(null, null); stateRef.current = next; setState(next);
    };
    window.addEventListener('jagdlatein-logout', logout);
    window.addEventListener('jagdlatein-account-deleted', logout);
    if (enabled) void load();
    return () => {
      if (mountedScope.current === scope) { mounted.current = null; mountedScope.current = null; }
      operation.current?.controller.abort(); operation.current = null;
      window.removeEventListener('jagdlatein-logout', logout); window.removeEventListener('jagdlatein-account-deleted', logout);
    };
  }, [scope, enabled]);
  const visible = state.scope === scope ? state : initial(origin, scope);
  return { origin: visible.origin, phase: visible.phase, ...(visible.progress ? { progress: visible.progress } : {}), data: visible.data, datasets: visible.datasets, failures: visible.failures, error: visible.error, reload: load };
}

// K remains an explicit regional bounded job, never a fifteenth all-source fetch.
export default function useRevierMapBoundaries(options) {
  const kaernten = options.territory.country === 'AT' && options.territory.region === 'K';
  const { territory, selectedSourceId } = options;
  const local = regionalSource(selectedSourceId || territory.boundarySource?.sourceId ||
    (territory.country === 'AT' && territory.region === 'B' ? BURGENLAND :
      territory.country === 'CH' ? swissOrientationSource(territory.region)?.id : null));
  const regionalId = !options.allAvailable && local && local.country === territory.country && local.region === territory.region
    ? local.id : null;
  const legacy = useLegacyRevierMapBoundaries({ ...options, regionalId, enabled: options.enabled === true && !kaernten });
  const selected = useRevierKaerntenMapBoundaries({ ...options, enabled: options.enabled === true && kaernten });
  return kaernten ? selected : legacy;
}

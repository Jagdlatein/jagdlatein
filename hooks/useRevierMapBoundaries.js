import { useEffect, useRef, useState } from 'react';
import { getRevierBoundarySource } from '../lib/revier-boundary-sources';
import { normalizeRevierMapBoundaries, REVIER_MAP_BOUNDARY_LIMITS } from '../lib/revier-map-boundaries';

const initial = origin => ({ origin, phase: 'idle', data: null, error: '' });
// The request contains only the chosen jurisdiction, never a private boundary,
// pin, map viewport or account identifier. Existing API authentication applies.
export default function useRevierMapBoundaries({ territory, accountKey, origin, enabled, isCurrent, onSessionInvalid }) {
  const [state, setState] = useState(() => initial(origin));
  const current = useRef(null), mounted = useRef(null), operation = useRef(null), signedOut = useRef(false);
  const previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; signedOut.current = false; }
  current.current = { origin, enabled, isCurrent, onSessionInvalid };
  const live = () => {
    try { return mounted.current === origin && current.current.origin === origin && current.current.enabled && !signedOut.current && isCurrent() === true && current.current.isCurrent() === true; } catch { return false; }
  };
  async function load() {
    if (!live() || operation.current) return false;
    if (!getRevierBoundarySource(territory.country, territory.region)) {
      setState({ origin, phase: 'unavailable', data: null, error: '' }); return false;
    }
    const job = { controller: new AbortController() }; operation.current = job;
    setState({ origin, phase: 'loading', data: null, error: '' });
    let timer, body;
    try {
      const query = new URLSearchParams({ country: territory.country, region: territory.region, mode: 'map' });
      const work = (async () => {
        const response = await fetch(`/api/revier/boundaries?${query}`, { credentials: 'same-origin', cache: 'no-store', signal: job.controller.signal });
        if (!live() || operation.current !== job || job.controller.signal.aborted) { void response.body?.cancel().catch(() => {}); return null; }
        body = response.body;
        if ([401, 403, 409].includes(response.status)) {
          setState({ origin, phase: 'blocked', data: null, error: 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.' });
          signedOut.current = true;
          current.current.onSessionInvalid?.('Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.');
          return null;
        }
        if (!response.ok) throw Error('Die amtlichen Reviergrenzen sind gerade nicht verfügbar.');
        if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) throw Error('Die Reviergrenzen konnten nicht vollständig geprüft werden.');
        const wireLimit = REVIER_MAP_BOUNDARY_LIMITS.wireBytes || REVIER_MAP_BOUNDARY_LIMITS.bytes;
        const decodedLimit = response.headers.get('content-encoding') === 'gzip' ? REVIER_MAP_BOUNDARY_LIMITS.bytes : wireLimit;
        const declared = response.headers.get('content-length');
        if (declared && (!/^\d+$/.test(declared) || Number(declared) > wireLimit)) throw Error('Die Reviergrenzen überschreiten die Darstellungsgrenze.');
        const reader = response.body?.getReader();
        let raw;
        if (reader) {
          const parts = []; let size = 0;
          try {
            while (true) {
              const next = await reader.read();
              if (!live() || operation.current !== job || job.controller.signal.aborted) { void reader.cancel().catch(() => {}); return null; }
              if (next.done) break;
              size += next.value.length;
              if (size > decodedLimit) { void reader.cancel().catch(() => {}); throw Error('Die Reviergrenzen überschreiten die Darstellungsgrenze.'); }
              parts.push(next.value);
            }
            const bytes = new Uint8Array(size); let offset = 0;
            for (const part of parts) { bytes.set(part, offset); offset += part.length; }
            raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          } finally { reader.releaseLock(); }
        } else {
          raw = await response.text();
          if (new TextEncoder().encode(raw).length > decodedLimit) throw Error('Die Reviergrenzen überschreiten die Darstellungsgrenze.');
        }
        if (!live() || operation.current !== job || job.controller.signal.aborted) return null;
        const value = normalizeRevierMapBoundaries(JSON.parse(raw), { country: territory.country, region: territory.region, accountKey });
        if (!value) throw Error('Die Reviergrenzen konnten nicht vollständig geprüft werden.');
        return value;
      })();
      const result = await Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => { job.controller.abort(); reject(Error('Der Grenzabruf dauert zu lange. Bitte erneut versuchen.')); }, 22000); })]);
      if (!live() || operation.current !== job || !result) return false;
      setState({ origin, phase: result.available ? 'ready' : 'unavailable', data: result, error: '' }); return true;
    } catch (error) {
      if (live() && operation.current === job) setState({ origin, phase: 'error', data: null, error: error instanceof Error ? error.message : 'Die Reviergrenzen sind gerade nicht verfügbar.' });
      return false;
    } finally {
      clearTimeout(timer); job.controller.abort();
      if (body && !body.locked) void body.cancel().catch(() => {});
      if (operation.current === job) operation.current = null;
    }
  }
  useEffect(() => {
    mounted.current = origin;
    const logout = () => { signedOut.current = true; operation.current?.controller.abort(); operation.current = null; setState(initial(null)); };
    window.addEventListener('jagdlatein-logout', logout);
    if (enabled) void load();
    return () => { if (mounted.current === origin) mounted.current = null; operation.current?.controller.abort(); operation.current = null; window.removeEventListener('jagdlatein-logout', logout); };
  }, [origin, enabled]);
  return { ...(state.origin === origin ? state : initial(origin)), reload: load };
}

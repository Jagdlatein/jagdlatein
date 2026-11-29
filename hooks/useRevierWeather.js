import { useEffect, useMemo, useRef, useState } from 'react';
import { getRevierWeatherPoint, presentRevierForecast } from '../lib/revier-weather';

const ACCOUNT = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const LIMIT = 64 * 1024, TIMEOUT = 18000;
const unavailable = 'Die Prognose konnte nicht geladen werden. Bitte nutze den amtlichen Wetterdienst.';
const expired = 'Die angezeigte Prognose ist abgelaufen. Lade sie bei Bedarf erneut oder nutze den amtlichen Wetterdienst.';
const login = 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const alwaysCurrent = () => true;
const validAccount = value => typeof value === 'string' && ACCOUNT.test(value);
const initial = origin => ({ origin, phase: 'idle', data: null, error: '' });
function boundaryIdentity(value) { try { return JSON.stringify(value ?? null); } catch { return null; } }
function cancelBody(body) { try { Promise.resolve(body?.cancel()).catch(() => {}); } catch { /* An active reader owns cancellation. */ } }

// Explicit opt-in only. This hook never requests on mount, clock/focus refresh,
// route changes or expiry. Only the returned load handler starts the own API.
export default function useRevierWeather({ territory, accountKey, scopeKey = null, routePath, disabled = false, isCurrent = alwaysCurrent, onSessionInvalid } = {}) {
  const boundaryKey = boundaryIdentity(territory?.boundary);
  // Camera/UI renders do not repeat full topology/centroid work. The complete
  // serialized boundary still changes on an in-place coordinate mutation.
  const point = useMemo(() => getRevierWeatherPoint(territory), [territory?.country, boundaryKey]);
  const rawPath = pathNow();
  const expectedPath = routePath === undefined ? rawPath : routePath;
  const signature = [accountKey, territory?.id, territory?.country, territory?.region, boundaryKey, point?.lat, point?.lon, rawPath, expectedPath, scopeKey];
  const identity = useRef(null);
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature };
  const origin = identity.current, mounted = useRef(null), operation = useRef(null), latest = useRef(null), invalid = useRef(false), previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; invalid.current = false; }
  latest.current = { origin, disabled, isCurrent, onSessionInvalid };
  const [state, setState] = useState(() => initial(origin)), [clock, setClock] = useState(0);
  function active() {
    try { return validAccount(accountKey) && !invalid.current && mounted.current?.origin === origin && identity.current === origin && latest.current.origin === origin && pathNow() === rawPath && rawPath === expectedPath && isCurrent() === true && latest.current.isCurrent() === true; }
    catch { return false; }
  }
  const selected = state.origin === origin ? state : initial(origin);
  let data = null, phase = selected.phase, error = selected.error;
  if (invalid.current) { phase = 'blocked'; error = login; }
  else if (!point || !validAccount(accountKey)) phase = 'unavailable';
  else if (selected.data && active()) {
    try { data = presentRevierForecast(selected.data, point, selected.data.checkedAt, selected.data.nextFetchAt, Date.now()); }
    catch { if (phase === 'ready') { phase = 'expired'; error = expired; } }
  }
  else if (selected.data) { phase = 'idle'; error = ''; }
  function recheckClock() { if (active()) setClock(value => value + 1); }
  useEffect(() => {
    const owner = { origin }; mounted.current = owner;
    const logout = () => {
      if (mounted.current !== owner || identity.current !== origin) return;
      invalid.current = true;
      if (operation.current?.owner === owner) { operation.current.cancel(); operation.current = null; }
      setState({ origin, phase: 'blocked', data: null, error: login });
    };
    window.addEventListener('jagdlatein-logout', logout);
    window.addEventListener('jagdlatein-account-deleted', logout);
    window.addEventListener('focus', recheckClock);
    window.addEventListener('pageshow', recheckClock);
    document.addEventListener('visibilitychange', recheckClock);
    return () => {
      if (mounted.current === owner) mounted.current = null;
      if (operation.current?.owner === owner) { operation.current.cancel(); operation.current = null; }
      window.removeEventListener('jagdlatein-logout', logout);
      window.removeEventListener('jagdlatein-account-deleted', logout);
      window.removeEventListener('focus', recheckClock);
      window.removeEventListener('pageshow', recheckClock);
      document.removeEventListener('visibilitychange', recheckClock);
    };
  }, [origin]);
  useEffect(() => {
    if (!data || !active()) return;
    // Re-present cached values at the first disappearing entry/model deadline.
    // A bounded clock wake-up also handles a system-clock adjustment; no fetch.
    const next = Math.min(Date.parse(data.entries[0].time) + 1, Date.parse(data.modelUpdatedAt) + 24 * 3600000 + 1);
    const timer = setTimeout(recheckClock, Math.max(1, Math.min(60000, next - Date.now())));
    return () => clearTimeout(timer);
  }, [origin, selected.data, data?.entries[0]?.time, data?.modelUpdatedAt, phase, clock]);

  async function load() {
    if (!active() || latest.current.disabled || !point || operation.current) return false;
    const owner = mounted.current, controller = new AbortController();
    let rejectCancelled;
    const cancelled = new Promise((_, reject) => { rejectCancelled = reject; });
    const job = { owner, controller, reader: null, body: null, cancel() {
      controller.abort();
      try { Promise.resolve(job.reader?.cancel()).catch(() => {}); } catch { /* The response may already be closed. */ }
      if (!job.reader) cancelBody(job.body);
      rejectCancelled(Error('cancelled'));
    } };
    operation.current = job;
    setState({ origin, phase: 'loading', data: null, error: '' });
    const live = () => active() && operation.current === job && mounted.current === owner && !controller.signal.aborted;
    const timer = setTimeout(() => job.cancel(), TIMEOUT);
    try {
      const work = (async () => {
        const response = await fetch('/api/revier/weather', { method: 'POST', credentials: 'same-origin', mode: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'X-Jagdlatein-Revier-Account': accountKey }, body: JSON.stringify(point) });
        job.body = response.body;
        if (!live()) { cancelBody(response.body); return null; }
        if ([401, 403, 409].includes(response.status)) {
          invalid.current = true;
          setState({ origin, phase: 'blocked', data: null, error: login });
          try { latest.current.onSessionInvalid?.(login); } catch { /* Parent invalidation must not restore data. */ }
          return null;
        }
        if (response.status === 429) throw Error('limit');
        if (!response.ok || response.redirected) throw Error('response');
        if (response.url && response.url !== new URL('/api/revier/weather', window.location.href).href) throw Error('origin');
        if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) throw Error('type');
        const declared = response.headers.get('content-length');
        if (declared && (!/^\d+$/.test(declared) || Number(declared) > LIMIT)) throw Error('length');
        const reader = response.body?.getReader();
        if (!reader) throw Error('body');
        job.reader = reader;
        let size = 0, text = ''; const decoder = new TextDecoder('utf-8', { fatal: true });
        try {
          while (true) {
            const next = await reader.read();
            if (!live()) return null;
            if (next.done) break;
            size += next.value.byteLength;
            if (size > LIMIT) throw Error('length');
            text += decoder.decode(next.value, { stream: true });
          }
          if (!live()) return null;
          const value = JSON.parse(text + decoder.decode());
          // The response clock, not the earlier click/request clock, decides
          // whether cached and newly fetched model values are still usable.
          return presentRevierForecast(value, point, value.checkedAt, value.nextFetchAt, Date.now());
        } finally { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} reader.releaseLock(); job.reader = null; }
      })();
      const forecast = await Promise.race([work, cancelled]);
      if (!live() || !forecast) return false;
      setState({ origin, phase: 'ready', data: forecast, error: '' }); return true;
    } catch (failure) {
      if (active() && operation.current === job) setState({ origin, phase: 'error', data: null, error: failure?.message === 'limit' ? 'Dein Tageslimit für Wetteranfragen oder neue Prognosebereiche ist erreicht. Bitte nutze den amtlichen Wetterdienst.' : unavailable });
      return false;
    } finally {
      clearTimeout(timer); job.cancel();
      if (operation.current === job) operation.current = null;
    }
  }
  return { phase, point, data, error, load };
}

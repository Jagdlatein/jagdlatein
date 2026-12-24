import { useEffect, useMemo, useRef, useState } from 'react';
import { getRevierWeatherPoint, normalizeRevierWeatherPoint, presentRevierForecast } from '../lib/revier-weather';

const ACCOUNT = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const LIMIT = 64 * 1024, TIMEOUT = 18000;
const AUTO_MINIMUM = 15 * 60000, AUTO_BACKOFF_MAX = 60 * 60000;
const preferenceKey = account => validAccount(account) ? `jagdlatein:revier-weather-auto:v1:${account}` : null;
const preferenceEvent = 'jagdlatein-weather-auto-change';
// Session fallback and same-document coordination contain only consent flags.
// Different windows/documents and accounts never share this in-memory map.
const documentPreferences = new WeakMap();
function rememberedPreference(account) { return typeof window === 'undefined' ? null : documentPreferences.get(window)?.get(account) || null; }
function rememberPreference(account, enabled, memoryOnly, explicit = true) {
  if (typeof window === 'undefined') return;
  let entries = documentPreferences.get(window);
  if (!entries) { entries = new Map(); documentPreferences.set(window, entries); }
  entries.set(account, { enabled, memoryOnly, explicit });
}
const foreground = () => typeof document !== 'undefined' && document.visibilityState === 'visible' && (typeof navigator === 'undefined' || navigator.onLine !== false);
const unavailable = 'Die Prognose konnte nicht geladen werden. Bitte nutze den amtlichen Wetterdienst.';
const expired = 'Die angezeigte Prognose ist abgelaufen. Lade sie bei Bedarf erneut oder nutze den amtlichen Wetterdienst.';
const login = 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const alwaysCurrent = () => true;
const validAccount = value => typeof value === 'string' && ACCOUNT.test(value);
const initial = origin => ({ origin, phase: 'idle', data: null, error: '' });
function boundaryIdentity(value) { try { return JSON.stringify(value ?? null); } catch { return null; } }
function cancelBody(body) { try { Promise.resolve(body?.cancel()).catch(() => {}); } catch { /* An active reader owns cancellation. */ } }

// Manual loads stay one-off. A map may opt into the automatic default only
// when the device has no explicit choice. Automatic loads stay foreground-only
// and respect nextFetchAt plus bounded pauses. Only explicit Boolean choices
// are persisted; rendering the default never writes device preferences.
export default function useRevierWeather({ territory, accountKey, target = null, scopeKey = null, routePath, disabled = false, allowAutomatic = false, defaultAutomatic = false, isCurrent = alwaysCurrent, onSessionInvalid } = {}) {
  const boundaryKey = boundaryIdentity(territory?.boundary);
  // Camera/UI renders do not repeat full topology/centroid work. The complete
  // serialized boundary still changes on an in-place coordinate mutation.
  const areaPoint = useMemo(() => getRevierWeatherPoint(territory), [territory?.country, boundaryKey]);
  // A chosen map/GPS point is a snapshot. Camera motion and GPS updates must
  // never change the forecast location or trigger a new weather request.
  const point = useMemo(() => target && target.kind !== 'area' ? normalizeRevierWeatherPoint(target.point) : areaPoint, [target, areaPoint]);
  const rawPath = pathNow();
  const expectedPath = routePath === undefined ? rawPath : routePath;
  const signature = [accountKey, territory?.id, territory?.country, territory?.region, boundaryKey, point?.lat, point?.lon, target, rawPath, expectedPath, scopeKey];
  const identity = useRef(null);
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature };
  const origin = identity.current, mounted = useRef(null), operation = useRef(null), latest = useRef(null), invalid = useRef(false), previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; invalid.current = false; }
  latest.current = { origin, disabled, allowAutomatic, isCurrent, onSessionInvalid };
  const preferenceOwner = useRef(null);
  if (!preferenceOwner.current || preferenceOwner.current.accountKey !== accountKey || preferenceOwner.current.allowed !== allowAutomatic || preferenceOwner.current.defaultAutomatic !== (defaultAutomatic === true)) preferenceOwner.current = { accountKey, allowed: allowAutomatic, defaultAutomatic: defaultAutomatic === true };
  const preferenceScope = preferenceOwner.current;
  const automaticPreference = useRef(null), automaticPlan = useRef(null), quotaPause = useRef(null);
  if (automaticPlan.current?.origin !== origin) automaticPlan.current = { origin, due: 0, failures: 0 };
  const [preference, setPreference] = useState(null);
  const automaticAvailable = allowAutomatic === true && validAccount(accountKey);
  const automatic = automaticAvailable && preference?.owner === preferenceScope && preference.enabled === true;
  const automaticMemoryOnly = automatic && preference.memoryOnly === true;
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
  // The validated presentation is recreated on each render. Actions belong to
  // the underlying forecast revision, including renders React later discards.
  // A new response or origin gets a different opaque ticket; invalid/expired
  // data never exposes one.
  const forecastRevision = useMemo(() => ({}), [origin, selected.data]);
  function automaticCurrent() {
    return active() && latest.current.allowAutomatic === true && automaticPreference.current?.owner === preferenceScope && automaticPreference.current.enabled === true;
  }
  function cancelAutomatic() {
    const job = operation.current;
    if (!job?.automatic || job.owner !== mounted.current) return;
    operation.current = null; job.cancel();
    if (active()) setState(previous => previous.origin === origin && previous.phase === 'loading' ? { ...previous, phase: previous.data ? 'ready' : 'idle', error: '' } : previous);
  }
  function applyPreference(enabled, memoryOnly = false, explicit = true) {
    const next = { owner: preferenceScope, enabled, memoryOnly, explicit };
    automaticPreference.current = next;
    setPreference(previous => previous?.owner === next.owner && previous.enabled === enabled && previous.memoryOnly === memoryOnly && previous.explicit === explicit ? previous : next);
    if (!enabled) cancelAutomatic();
  }
  function setAutomatic(enabled) {
    if (!active() || !automaticAvailable || typeof enabled !== 'boolean' || preferenceOwner.current !== preferenceScope) return false;
    if (automaticPreference.current?.owner === preferenceScope && automaticPreference.current.enabled === enabled && automaticPreference.current.explicit === true) return false;
    let memoryOnly = false;
    try { window.localStorage.setItem(preferenceKey(accountKey), enabled ? '1' : '0'); } catch { memoryOnly = true; }
    if (enabled && !data) automaticPlan.current = { origin, due: 0, failures: 0 };
    rememberPreference(accountKey, enabled, memoryOnly);
    applyPreference(enabled, memoryOnly);
    try { window.dispatchEvent(new window.CustomEvent(preferenceEvent, { detail: { accountKey } })); } catch { /* The current hook still honours the explicit choice. */ }
    return true;
  }
  function recheckClock() {
    if (!active()) return;
    if (!automaticCurrent() || !foreground() || latest.current.disabled) cancelAutomatic();
    setClock(value => value + 1);
  }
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
    window.addEventListener('online', recheckClock);
    window.addEventListener('offline', recheckClock);
    document.addEventListener('visibilitychange', recheckClock);
    return () => {
      if (mounted.current === owner) mounted.current = null;
      if (operation.current?.owner === owner) { operation.current.cancel(); operation.current = null; }
      window.removeEventListener('jagdlatein-logout', logout);
      window.removeEventListener('jagdlatein-account-deleted', logout);
      window.removeEventListener('focus', recheckClock);
      window.removeEventListener('pageshow', recheckClock);
      window.removeEventListener('online', recheckClock);
      window.removeEventListener('offline', recheckClock);
      document.removeEventListener('visibilitychange', recheckClock);
    };
  }, [origin]);
  useEffect(() => {
    if (!automaticAvailable || !active()) return;
    const remembered = rememberedPreference(accountKey);
    let storage = null, explicit = remembered?.explicit === true;
    let enabled = explicit && remembered.enabled === true, memoryOnly = remembered?.memoryOnly === true;
    try {
      storage = window.localStorage;
      if (!memoryOnly || !explicit) {
        const stored = storage.getItem(preferenceKey(accountKey));
        memoryOnly = false;
        // A previously explicit persisted choice that disappeared was cleared
        // while this hook was absent. Do not revive its old enabled value.
        if (stored === null) enabled = explicit ? false : defaultAutomatic === true;
        else { enabled = stored === '1'; explicit = true; }
      }
    } catch {
      // An unreadable store does not grant the map's default. Keep only an
      // explicit session fallback, or an already withdrawn/disabled choice.
      if (!(remembered?.memoryOnly === true && explicit)) {
        enabled = false; explicit = explicit && remembered.enabled === false;
      }
      memoryOnly = true;
    }
    rememberPreference(accountKey, enabled, memoryOnly, explicit);
    applyPreference(enabled, memoryOnly, explicit);
    const changed = event => {
      if (!active() || preferenceOwner.current !== preferenceScope || !storage || event.storageArea !== storage || event.key !== null && event.key !== preferenceKey(accountKey)) return;
      // Events may have been queued before a newer local choice. Re-read the
      // current value; an old event must never revive a withdrawn permission.
      let enabled = false, memoryOnly = false;
      try { enabled = storage.getItem(preferenceKey(accountKey)) === '1'; } catch { memoryOnly = true; }
      rememberPreference(accountKey, enabled, memoryOnly);
      applyPreference(enabled, memoryOnly);
    };
    const localChanged = event => {
      if (!active() || preferenceOwner.current !== preferenceScope || event.detail?.accountKey !== accountKey) return;
      const current = rememberedPreference(accountKey);
      if (current) applyPreference(current.enabled, current.memoryOnly, current.explicit);
    };
    window.addEventListener('storage', changed);
    window.addEventListener(preferenceEvent, localChanged);
    return () => { window.removeEventListener('storage', changed); window.removeEventListener(preferenceEvent, localChanged); };
  }, [origin, preferenceScope]);
  useEffect(() => {
    // An explicit tap is also a single request when auto refresh is off.
    // Never replay the tap on focus, when changing accounts or on a timer.
    // The map's GPS button follows the automatic preference. A withdrawal
    // between the location callback and this effect must not start a one-off.
    if (target && !target.automaticOnly && point && !automaticCurrent() && foreground() && active() && !latest.current.disabled) void requestForecast(false);
  }, [target]);
  useEffect(() => {
    if (!automatic || !automaticCurrent() || !point || !foreground() || latest.current.disabled) { cancelAutomatic(); return; }
    if (operation.current) return;
    const now = Date.now(), pause = quotaPause.current?.accountKey === accountKey ? quotaPause.current.until : 0;
    const due = Math.max(automaticPlan.current.due, pause);
    if (due <= now) { void requestForecast(true); return; }
    const timer = setTimeout(recheckClock, Math.max(1, Math.min(60000, due - now)));
    return () => clearTimeout(timer);
  }, [origin, automatic, disabled, selected.data, phase, clock]);
  useEffect(() => {
    if (!data || !active()) return;
    // Re-present cached values at the first disappearing entry/model deadline.
    // A bounded clock wake-up also handles a system-clock adjustment; no fetch.
    const next = Math.min(Date.parse(data.entries[0].time) + 1, Date.parse(data.modelUpdatedAt) + 24 * 3600000 + 1);
    const timer = setTimeout(recheckClock, Math.max(1, Math.min(60000, next - Date.now())));
    return () => clearTimeout(timer);
  }, [origin, selected.data, data?.entries[0]?.time, data?.modelUpdatedAt, phase, clock]);

  async function requestForecast(automaticRequest = false) {
    if (!active() || latest.current.disabled || !point || operation.current || automaticRequest && (!automaticCurrent() || !foreground() || quotaPause.current?.accountKey === accountKey && quotaPause.current.until > Date.now())) return false;
    const owner = mounted.current, controller = new AbortController();
    let rejectCancelled;
    const cancelled = new Promise((_, reject) => { rejectCancelled = reject; });
    const job = { owner, controller, automatic: automaticRequest, reader: null, body: null, cancel() {
      controller.abort();
      try { Promise.resolve(job.reader?.cancel()).catch(() => {}); } catch { /* The response may already be closed. */ }
      if (!job.reader) cancelBody(job.body);
      rejectCancelled(Error('cancelled'));
    } };
    operation.current = job;
    setState(previous => ({ origin, phase: 'loading', data: automaticRequest && previous.origin === origin ? previous.data : null, error: '' }));
    const live = () => active() && operation.current === job && mounted.current === owner && !controller.signal.aborted && (!automaticRequest || automaticCurrent() && foreground() && !latest.current.disabled);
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
      automaticPlan.current = { origin, due: Math.max(Date.parse(forecast.nextFetchAt), Date.now() + AUTO_MINIMUM), failures: 0 };
      setState({ origin, phase: 'ready', data: forecast, error: '' }); return true;
    } catch (failure) {
      if (active() && operation.current === job) {
        const now = Date.now(), failures = Math.min(3, automaticPlan.current.failures + 1);
        automaticPlan.current = { origin, due: now + Math.min(AUTO_BACKOFF_MAX, AUTO_MINIMUM * 2 ** (failures - 1)), failures };
        if (failure?.message === 'limit') { const day = new Date(now); quotaPause.current = { accountKey, until: Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1) }; }
        setState(previous => ({ origin, phase: 'error', data: automaticRequest && previous.origin === origin ? previous.data : null, error: failure?.message === 'limit' ? 'Dein Tageslimit für Wetteranfragen oder neue Prognosebereiche ist erreicht. Bitte nutze den amtlichen Wetterdienst.' : unavailable }));
      }
      return false;
    } finally {
      clearTimeout(timer); job.cancel();
      if (operation.current === job) {
        operation.current = null;
        if (automaticRequest && active() && (!automaticCurrent() || !foreground() || latest.current.disabled)) setState(previous => previous.origin === origin && previous.phase === 'loading' ? { ...previous, phase: previous.data ? 'ready' : 'idle', error: '' } : previous);
      }
    }
  }
  function load() { return requestForecast(false); }
  function changeAutomatic(event) {
    if (!active() || !automaticAvailable || preferenceOwner.current !== preferenceScope) return false;
    return setAutomatic((event.currentTarget?.checked ?? event.target?.checked) === true);
  }
  return { phase, point, areaPoint, data, forecastRevision: data ? forecastRevision : null, error, load, automaticAvailable, automatic, automaticMemoryOnly, automaticCurrent, setAutomatic, changeAutomatic };
}

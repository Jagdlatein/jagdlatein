import { useEffect, useRef, useState } from 'react';
import { getRevierGoogleMapsConfig, loadRevierGoogleMaps } from '../lib/revier-google-maps';
import { createRevierPlaceRequest, normalizeRevierPlaceResults } from '../lib/revier-place-search';

const ACCOUNT = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TIMEOUT = 18000;
const unavailable = 'Die Ortssuche ist gerade nicht verfügbar. Bitte erneut versuchen.';
const timedOut = 'Die Ortssuche hat zu lange gedauert. Bitte erneut versuchen.';
const login = 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
const alwaysCurrent = () => true;
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const initial = origin => ({ origin, query: '', status: 'idle', error: '', results: [] });

// Explicit submit only: no autocomplete, background request, storage, GPS,
// account update or URL mutation. Non-cancellable SDK/geocode work is fenced.
export default function useRevierPlaceSearch({ accountKey, scopeKey = null, routePath, country, disabled = false, isCurrent = alwaysCurrent, onChoose } = {}) {
  const rawPath = pathNow(), expectedPath = routePath === undefined ? rawPath : routePath;
  const signature = [accountKey, scopeKey, country, rawPath, expectedPath], identity = useRef(null);
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature, revision: 0 };
  const origin = identity.current, mounted = useRef(null), operation = useRef(null), latest = useRef(null), invalid = useRef(false), previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; invalid.current = false; }
  latest.current = { origin, disabled, isCurrent, onChoose };
  const [state, setState] = useState(() => initial(origin)), stateRef = useRef(state); stateRef.current = state;
  const selected = state.origin === origin ? state : initial(origin), renderRevision = origin.revision, renderState = selected;
  function active() {
    try { return typeof accountKey === 'string' && ACCOUNT.test(accountKey) && !invalid.current && mounted.current?.origin === origin && identity.current === origin && latest.current.origin === origin && pathNow() === rawPath && rawPath === expectedPath && typeof isCurrent === 'function' && isCurrent() === true && latest.current.isCurrent() === true; }
    catch { return false; }
  }
  const current = () => active() && !latest.current.disabled;
  const fresh = () => current() && origin.revision === renderRevision;
  function write(value) { stateRef.current = value; setState(value); }
  function discard(job) {
    if (!job || operation.current !== job) return false;
    clearTimeout(job.timer); operation.current = null; job.origin.revision++; return true;
  }
  function invalidate() {
    if (!discard(operation.current)) origin.revision++;
  }
  useEffect(() => {
    const owner = { origin }; mounted.current = owner;
    const logout = () => {
      if (mounted.current !== owner || identity.current !== origin) return;
      invalid.current = true; invalidate(); write({ ...initial(origin), status: 'blocked', error: login });
    };
    window.addEventListener('jagdlatein-logout', logout);
    window.addEventListener('jagdlatein-account-deleted', logout);
    return () => {
      if (mounted.current === owner) mounted.current = null;
      if (operation.current?.owner === owner) discard(operation.current);
      window.removeEventListener('jagdlatein-logout', logout);
      window.removeEventListener('jagdlatein-account-deleted', logout);
    };
  }, [origin]);
  useEffect(() => {
    // Closing a competing parent panel invalidates isCurrent as well. Clearing
    // this exact mounted owner's local request is cleanup, not an action that
    // requires the parent to keep the closed search panel active.
    if (!disabled || mounted.current?.origin !== origin || identity.current !== origin || latest.current.origin !== origin) return;
    invalidate(); write(initial(origin));
  }, [origin, disabled]);

  function setQuery(value) {
    if (!fresh() || typeof value !== 'string' || value.length > 512) return false;
    invalidate(); write({ ...initial(origin), query: value }); return true;
  }
  function cancel() {
    if (!fresh()) return false;
    invalidate(); write(initial(origin)); return true;
  }
  function choose(id) {
    if (!fresh() || stateRef.current !== renderState || renderState.status !== 'ready' || typeof id !== 'string' || typeof latest.current.onChoose !== 'function') return false;
    const result = renderState.results.find(item => item.id === id);
    if (!result) return false;
    invalidate(); write(initial(origin));
    if (!current()) return false;
    try { return latest.current.onChoose(result) !== false; }
    catch { if (current()) write({ ...initial(origin), status: 'error', error: unavailable }); return false; }
  }
  function search() {
    if (!fresh() || operation.current) return false;
    const draft = stateRef.current.origin === origin ? stateRef.current.query : '';
    const request = createRevierPlaceRequest(draft, country);
    if (!request) { invalidate(); write({ ...initial(origin), query: draft, status: 'error', error: country === 'CZ' ? 'Gib einen Ort in Tschechien mit 2 bis 120 Zeichen ein.' : 'Gib einen Ort mit 2 bis 120 Zeichen ein. Die Ortssuche ist für Deutschland, Österreich und die Schweiz vorgesehen.' }); return false; }
    if (!fresh()) return false;
    let configuration;
    try { configuration = getRevierGoogleMapsConfig(); } catch { /* Configuration errors remain local and generic. */ }
    if (!fresh()) return false;
    if (!configuration) { invalidate(); write({ ...initial(origin), query: draft, status: 'error', error: 'Die Ortssuche ist noch nicht eingerichtet. Nutze die Karte.' }); return false; }
    const owner = mounted.current, job = { owner, origin, revision: ++origin.revision, startedAt: Date.now(), timer: null };
    operation.current = job;
    const owns = () => current() && operation.current === job && mounted.current === owner && origin.revision === job.revision;
    const expired = () => Date.now() >= job.startedAt + TIMEOUT;
    function finish(results, error = '') {
      if (!owns()) { discard(job); return; }
      if (!discard(job)) return;
      write({ origin, query: draft, status: error ? 'error' : results.length ? 'ready' : 'empty', error, results });
    }
    function fail(error) {
      if (!owns()) { discard(job); return; }
      let code; try { code = typeof error === 'string' ? error : error?.code; } catch { /* Do not expose provider diagnostics. */ }
      if (code === 'ZERO_RESULTS' && !expired()) { finish([]); return; }
      finish([], expired() ? timedOut : code === 'REQUEST_DENIED' ? 'Die Ortssuche ist für Jagdlatein noch nicht freigeschaltet.' : code === 'OVER_QUERY_LIMIT' ? 'Die Ortssuche ist gerade ausgelastet. Versuche es später erneut.' : unavailable);
    }
    write({ origin, query: draft, status: 'searching', error: '', results: [] });
    job.timer = setTimeout(() => finish([], timedOut), TIMEOUT);
    (async () => {
      try {
        const apiKey = configuration.apiKey;
        if (!owns()) { discard(job); return; }
        const maps = await loadRevierGoogleMaps(apiKey);
        if (!owns()) { discard(job); return; }
        if (expired()) { finish([], timedOut); return; }
        let Geocoder = maps.Geocoder;
        if (typeof Geocoder !== 'function') {
          const importLibrary = maps.importLibrary;
          if (!owns()) { discard(job); return; }
          if (typeof importLibrary !== 'function') throw Error('Unavailable geocoder');
          const library = await importLibrary.call(maps, 'geocoding');
          if (!owns()) { discard(job); return; }
          if (expired()) { finish([], timedOut); return; }
          Geocoder = library.Geocoder;
        }
        if (!owns()) { discard(job); return; }
        if (typeof Geocoder !== 'function') throw Error('Unavailable geocoder');
        const geocoder = new Geocoder();
        if (!owns()) { discard(job); return; }
        if (expired()) { finish([], timedOut); return; }
        const geocode = geocoder.geocode;
        if (!owns()) { discard(job); return; }
        if (typeof geocode !== 'function') throw Error('Unavailable geocoder');
        const response = await geocode.call(geocoder, request);
        if (!owns()) { discard(job); return; }
        if (expired()) { finish([], timedOut); return; }
        const results = normalizeRevierPlaceResults(response.results, country);
        // Even hostile/reentrant getters cannot publish into a replaced owner.
        if (!owns()) { discard(job); return; }
        if (expired()) { finish([], timedOut); return; }
        finish(results);
      } catch (error) { fail(error); }
    })();
    return true;
  }
  const hidden = !active() || disabled;
  return { query: hidden ? '' : selected.query, status: invalid.current ? 'blocked' : hidden ? 'idle' : selected.status, error: invalid.current ? login : hidden ? '' : selected.error, results: hidden ? [] : selected.results, setQuery, search, choose, cancel };
}

import { useEffect, useRef, useState } from 'react';
import { readWebCoursePlatform } from '../lib/web-course-platform';

const ACCOUNT = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TIMEOUT = 12000, MAX_AGE = 30000, MAX_LATITUDE = 85.0511287798066;
// Geolocation's acquisition timeout excludes the OS permission prompt.
// Bound a missing app callback separately, including time to read the prompt.
const APP_PERMISSION_WAIT = 60000;
// Defensive display bound, not an accuracy promise or a browser guarantee.
const MAX_ACCURACY = 1000000;
const unavailable = 'Dein Standort ist gerade nicht verfügbar. Versuche es erneut oder wähle den Punkt auf der Karte.';
const timedOut = 'Die Standortsuche hat zu lange gedauert. Versuche es erneut oder wähle den Punkt auf der Karte.';
const denied = 'Standortzugriff wurde abgelehnt. Erlaube ihn bei Bedarf in den Browser- oder App-Einstellungen.';
const appDenied = {
  android: 'Standortzugriff wurde abgelehnt. Prüfe Apps › Jagdlatein › Berechtigungen › Standort.',
  ios: 'Standortzugriff wurde abgelehnt. Prüfe Datenschutz & Sicherheit › Ortungsdienste › Jagdlatein.',
};
const unsupported = 'Dieser Browser kann den Standort hier nicht abrufen. Öffne Jagdlatein über eine sichere Verbindung oder wähle den Punkt auf der Karte.';
const nativeUnsupported = 'Diese App-Version unterstützt den Standortabruf noch nicht. Nutze den Standort im Webbrowser oder wähle den Ort auf der Karte.';
const invalidPosition = 'Der Standort konnte nicht zuverlässig angezeigt werden. Wähle den Punkt auf der Karte.';
const login = 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const alwaysCurrent = () => true;
const initial = origin => ({ origin, status: 'idle', error: '' });
function locationPlatform() {
  try {
    const bridge = window.Capacitor;
    const mapLocation = Object.getOwnPropertyDescriptor(window, 'jagdlateinMapLocationV1');
    const customNative = window.jagdlateinNativePush !== undefined || window.webkit?.messageHandlers?.jagdlateinNativePush !== undefined || window.jagdlateinPhotoCapture === true;
    if (mapLocation !== undefined) {
      // Compatibility contract for GPS-capable iOS builds only. The
      // native declarations and explicit click still lead to WebKit/OS consent;
      // this marker grants no account rights or location permission.
      return mapLocation.value === true && mapLocation.writable === false && mapLocation.configurable === false && mapLocation.enumerable === false &&
        customNative && (bridge === undefined || bridge === null) && window.top === window &&
        ['https://jagdlatein.de', 'https://www.jagdlatein.de', 'https://jagdlatein-sandbox.vercel.app'].includes(window.location.origin) ? 'ios' : false;
    }
    // The shipped iOS app is our custom WKWebView, not Capacitor. Its push
    // handler and camera marker are injected at document start on our origins.
    if (customNative) return false;
    // Android builds declare both foreground permissions before adding
    // this exact UA token. Older binaries lack those declarations.
    const androidMarker = typeof navigator.userAgent === 'string' && /(?:^|\s)JagdlateinMapLocationV1(?:\s|$)/.test(navigator.userAgent);
    if (androidMarker) return !('jagdlateinMapLocationV1' in window) && window.top === window &&
      ['https://jagdlatein.de', 'https://www.jagdlatein.de'].includes(window.location.origin) &&
      typeof bridge?.getPlatform === 'function' && bridge.getPlatform() === 'android' &&
      typeof bridge.isNativePlatform === 'function' && bridge.isNativePlatform() === true ? 'android' : false;
    // Existing native releases lack the platform location declarations. An
    // unknown/broken bridge must not fall through to unsafe WebView access.
    if (bridge !== undefined && bridge !== null && (typeof bridge.getPlatform !== 'function' || bridge.getPlatform() !== 'web' || typeof bridge.isNativePlatform === 'function' && bridge.isNativePlatform() !== false)) return false;
    // Retain the existing Android WebView, first-party UA, Cordova and iOS
    // WKWebView fallbacks. Ordinary browsers and installed web apps remain web.
    return readWebCoursePlatform({ browserWindow: window, browserNavigator: navigator, capacitor: bridge }) === 'browser' ? 'web' : false;
  } catch { return false; }
}
const browserLocationAllowed = () => Boolean(locationPlatform());

// One explicit browser request, never watchPosition, persistence or a network
// call. Native one-shot requests cannot be cancelled; stale callbacks are inert.
export default function useRevierMapLocation({ accountKey, scopeKey = null, routePath, disabled = false, hideError = false, fresh = false, isCurrent = alwaysCurrent, positionError, onPosition } = {}) {
  const rawPath = pathNow(), expectedPath = routePath === undefined ? rawPath : routePath;
  const signature = [accountKey, scopeKey, rawPath, expectedPath, fresh], identity = useRef(null);
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) identity.current = { signature, revision: 0 };
  const origin = identity.current, mounted = useRef(null), operation = useRef(null), latest = useRef(null), invalid = useRef(false), previousAccount = useRef(accountKey);
  if (previousAccount.current !== accountKey) { previousAccount.current = accountKey; invalid.current = false; }
  latest.current = { origin, disabled, isCurrent, positionError, onPosition };
  const [state, setState] = useState(() => initial(origin));
  const renderRevision = origin.revision, capturedJob = operation.current;
  function active() {
    try { return typeof accountKey === 'string' && ACCOUNT.test(accountKey) && !invalid.current && mounted.current?.origin === origin && identity.current === origin && latest.current.origin === origin && pathNow() === rawPath && rawPath === expectedPath && typeof isCurrent === 'function' && isCurrent() === true && latest.current.isCurrent() === true; }
    catch { return false; }
  }
  function discard(job) {
    if (!job || operation.current !== job) return false;
    clearTimeout(job.timer); operation.current = null; job.origin.revision++; return true;
  }
  function discardObsolete(job) {
    if (!discard(job)) return false;
    const revision = job.origin.revision;
    // This is cleanup of this owner's pending status, not a position action.
    // A newer parent intent may already be false before its passive cancel.
    const ownsStatus = () => {
      try { return typeof accountKey === 'string' && ACCOUNT.test(accountKey) && !invalid.current &&
        mounted.current === job.owner && mounted.current?.origin === job.origin && identity.current === job.origin && latest.current.origin === job.origin &&
        operation.current === null && job.origin.revision === revision && pathNow() === rawPath && rawPath === expectedPath; }
      catch { return false; }
    };
    if (ownsStatus()) setState(previous => ownsStatus() && previous.origin === job.origin && previous.status === 'locating' ? initial(job.origin) : previous);
    return true;
  }
  useEffect(() => {
    const owner = { origin }; mounted.current = owner;
    const logout = () => {
      if (mounted.current !== owner || identity.current !== origin) return;
      invalid.current = true;
      if (operation.current?.owner === owner) discard(operation.current);
      setState({ origin, status: 'blocked', error: login });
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
    if (disabled && operation.current?.owner === mounted.current && operation.current?.owner.origin === origin) {
      discard(operation.current); setState(initial(origin));
    }
  }, [origin, disabled]);

  // Keep the initiating action with this fix, even if the map rerenders
  // before permission is granted. A rejected tap cannot relabel another job.
  function request(intent) {
    if (!active() || latest.current.disabled || renderRevision !== origin.revision || operation.current) return false;
    const owner = mounted.current, job = { owner, origin, startedAt: Date.now(), revision: ++origin.revision, timer: null };
    operation.current = job;
    const platform = locationPlatform();
    const app = platform === 'android' || platform === 'ios';
    const wait = TIMEOUT + (app ? APP_PERMISSION_WAIT : 0);
    const expired = () => Date.now() >= job.startedAt + wait;
    const owns = () => active() && !latest.current.disabled && operation.current === job && mounted.current === owner && origin.revision === job.revision;
    function fail(message) { if (!owns()) { discardObsolete(job); return; } if (discard(job)) setState({ origin, status: 'error', error: message }); }
    function error(value) {
      if (!owns()) { discardObsolete(job); return; }
      let code; try { code = value?.code; } catch { /* Ignore native error details. */ }
      fail(expired() || code === 3 ? timedOut : code === 1 ? appDenied[platform] || denied : unavailable);
    }
    function success(position) {
      if (!owns()) { discardObsolete(job); return; }
      if (expired()) { fail(timedOut); return; }
      let value;
      try {
        const { longitude, latitude, accuracy } = position.coords, timestamp = position.timestamp;
        if (![longitude, latitude, accuracy, timestamp].every(number => typeof number === 'number' && Number.isFinite(number)) ||
          Math.abs(longitude) > 180 || Math.abs(latitude) > MAX_LATITUDE || accuracy < 0 || accuracy > MAX_ACCURACY ||
          timestamp < (app ? Math.max(job.startedAt, Date.now()) : job.startedAt) - MAX_AGE || timestamp > Date.now() + 5000 ||
          fresh && timestamp < job.startedAt) throw Error('position');
        value = { point: [longitude, latitude], accuracy, measuredAt: new Date(timestamp).toISOString() };
        const reason = latest.current.positionError?.(value);
        if (reason) { fail(reason); return; }
      } catch { fail(invalidPosition); return; }
      if (!owns()) { discardObsolete(job); return; }
      if (expired()) { fail(timedOut); return; }
      if (!discard(job)) return;
      setState({ origin, status: 'ready', error: '' });
      if (active() && !latest.current.disabled) { try { latest.current.onPosition?.(value, intent); } catch { if (active()) setState({ origin, status: 'error', error: unavailable }); } }
    }
    if (!owns()) { discardObsolete(job); return false; }
    setState({ origin, status: 'locating', error: '' });
    job.timer = setTimeout(() => fail(timedOut), wait);
    try {
      if (!platform) { fail(nativeUnsupported); return false; }
      const geolocation = typeof navigator === 'undefined' ? null : navigator.geolocation;
      if (typeof geolocation?.getCurrentPosition !== 'function' || window.isSecureContext === false) { fail(app ? nativeUnsupported : unsupported); return false; }
      if (!owns()) { discardObsolete(job); return false; }
      geolocation.getCurrentPosition(success, error, { enableHighAccuracy: true, timeout: TIMEOUT, maximumAge: fresh ? 0 : MAX_AGE });
      return true;
    } catch { fail(unavailable); return false; }
  }
  function cancel() {
    if (!active() || latest.current.disabled || renderRevision !== origin.revision || !capturedJob || operation.current !== capturedJob || capturedJob.owner !== mounted.current) return false;
    if (!discard(capturedJob)) return false;
    setState(initial(origin)); return true;
  }
  const selected = state.origin === origin ? state : initial(origin);
  latest.current.notice = selected.status === 'error' && !hideError ? selected : null;
  // A notice belongs to the failed attempt. A retained close/search action
  // must never dismiss a retry, even when its error message is identical.
  function isCurrentNotice() {
    return latest.current.notice === selected && active() && !latest.current.disabled && renderRevision === origin.revision && !operation.current;
  }
  function dismissError() {
    if (!isCurrentNotice()) return false;
    origin.revision++;
    setState(initial(origin));
    return true;
  }
  useEffect(() => {
    if ((disabled || hideError) && selected.status === 'error' && identity.current === origin) {
      setState(previous => previous === selected ? initial(origin) : previous);
    }
  }, [disabled, hideError, origin, selected]);
  const inactivePending = selected.status === 'locating' && (disabled || operation.current?.origin !== origin);
  return {
    status: invalid.current ? 'blocked' : inactivePending ? 'idle' : selected.status,
    error: invalid.current ? login : inactivePending ? '' : selected.error,
    unsupportedApp: selected.error === nativeUnsupported,
    canRequest: browserLocationAllowed, request, cancel, dismissError, isCurrentNotice,
  };
}

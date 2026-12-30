import { useEffect, useState } from 'react';
import { deviceBearing, screenBearingOffset } from '../lib/revier-device-heading';

// Call during the user's tap, before any await. Never request permission as
// a side effect of rendering the map, pressing GPS or returning to the tab.
export function requestRevierCompass() {
  try {
    const api = window.DeviceOrientationEvent;
    if (!api || window.isSecureContext === false) return Promise.resolve('unavailable');
    if (typeof api.requestPermission !== 'function') return Promise.resolve('granted');
    return Promise.resolve(api.requestPermission(true)).then(
      result => result === 'granted' ? 'granted' : 'denied', () => 'denied');
  } catch { return Promise.resolve('unavailable'); }
}

const waiting = { bearing: null, message: 'Handy flach halten' };

// Owned by the small GPS overlay. Sensor updates never rerender the map,
// move its camera, request a location, or feed the weather service.
export default function useRevierCompass(session) {
  const [reading, setReading] = useState(null);
  useEffect(() => {
    if (!session) return;
    let alive = true, granted = false, suspended = false, listener = null, stale = null, timer = null, last = null;
    const screen = window.screen?.orientation;
    function show(bearing, message = '') {
      if (!alive || (last && last.bearing === bearing && last.message === message)) return;
      last = { session, bearing, message };
      setReading(last);
    }
    function stop() {
      if (listener) {
        window.removeEventListener('deviceorientationabsolute', listener);
        window.removeEventListener('deviceorientation', listener);
        listener = null;
      }
      window.clearTimeout(timer);
      window.clearTimeout(stale);
      timer = stale = null;
    }
    function start() {
      stop();
      if (!alive || !granted) return;
      show(null, waiting.message);
      if (suspended || document.visibilityState !== 'visible') return;
      let next = null;
      const receive = event => {
        if (!alive || receive !== listener || document.visibilityState !== 'visible') return;
        // Chrome may deliver relative events alongside its absolute stream.
        if (event.type === 'deviceorientation' && event.absolute !== true && event.webkitCompassHeading == null) return;
        const offset = screenBearingOffset(window);
        const angle = deviceBearing(event, offset);
        window.clearTimeout(stale);
        if (angle === null) {
          window.clearTimeout(timer);
          timer = null;
          const tilted = Math.cos(event.beta * Math.PI / 180) * Math.cos(event.gamma * Math.PI / 180) < .5;
          show(null, tilted ? 'Handy flacher halten' : 'Kompass ungenau');
        } else {
          next = Math.round(angle) % 360;
          if (timer === null) timer = window.setTimeout(() => {
            if (receive !== listener || !alive || document.visibilityState !== 'visible') return;
            timer = null;
            if (screenBearingOffset(window) === offset) show(next);
          }, 65);
        }
        stale = window.setTimeout(() => { if (listener === receive) show(null, 'Kein Kompasswert'); }, 15000);
      };
      listener = receive;
      window.addEventListener('deviceorientationabsolute', receive);
      window.addEventListener('deviceorientation', receive);
      stale = window.setTimeout(() => { if (listener === receive) show(null, 'Kein Kompasswert'); }, 4500);
    }
    function pause() { suspended = true; stop(); if (granted) show(null, waiting.message); }
    function resume() { suspended = false; start(); }
    session.permission.then(result => {
      if (!alive) return;
      if (result !== 'granted') {
        show(null, result === 'denied' ? 'Kompass nicht erlaubt' : 'Kein Kompass');
        return;
      }
      granted = true;
      start();
    });
    document.addEventListener('visibilitychange', start);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    window.addEventListener('orientationchange', start);
    screen?.addEventListener?.('change', start);
    return () => {
      alive = false;
      stop();
      document.removeEventListener('visibilitychange', start);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('orientationchange', start);
      screen?.removeEventListener?.('change', start);
    };
  }, [session]);
  return session && reading?.session === session ? reading : waiting;
}

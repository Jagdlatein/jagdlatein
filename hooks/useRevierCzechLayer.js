import { useEffect, useMemo, useRef, useState } from 'react';
import { czechInfoUrl, czechMapFeatures } from '../lib/revier-czech-map';

// The only input to FeatureInfo is an explicit tap on the public preview.
// Never share the selected territory or a location fix with this provider.
export default function useRevierCzechLayer({ origin, camera, enabled, current, zoom, interactive, background }) {
  const [session, setSession] = useState(null);
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(null);
  const live = useRef(null), pending = useRef(null);
  const owner = enabled && session?.origin === origin ? session : null;
  const frame = useMemo(() => ({ owner, camera, origin, interactive, background }), [owner, camera, origin, interactive, background]);
  live.current = frame;
  const valid = () => live.current === frame && enabled && interactive && current();
  function abort() {
    const previous = pending.current;
    pending.current = null;
    if (previous) { clearTimeout(previous.timeout); previous.controller.abort(); }
  }
  useEffect(() => {
    const retire = () => { abort(); setResult(null); setSession(null); };
    if (enabled) {
      window.addEventListener('jagdlatein-logout', retire);
      window.addEventListener('jagdlatein-account-deleted', retire);
    }
    return () => {
      if (enabled) {
        window.removeEventListener('jagdlatein-logout', retire);
        window.removeEventListener('jagdlatein-account-deleted', retire);
      }
      abort();
    };
  }, [origin, enabled]);
  useEffect(() => () => { if (pending.current?.frame === frame) abort(); }, [frame]);
  const layer = useMemo(() => owner && ({
    failure() {
      if (live.current?.owner === owner && current()) setFailed(owner);
    },
  }), [owner]);
  function toggle() {
    if (!valid()) return;
    abort();
    live.current = null;
    setFailed(null);
    setResult(null);
    setSession(owner ? null : { origin });
  }
  async function inspect(point) {
    if (!owner || !valid()) return;
    abort();
    const url = czechInfoUrl(point, zoom);
    if (zoom < 10 || !url) {
      setResult({ frame, text: zoom < 10 ? 'Für Reviernamen näher zoomen.' : 'Ausserhalb der tschechischen Kartenansicht.' });
      return;
    }
    const job = { controller: new AbortController(), frame };
    pending.current = job;
    const show = (text, rows) => {
      if (pending.current === job && valid()) setResult({ frame, text, rows });
    };
    show('Revier wird gesucht …');
    job.timeout = setTimeout(() => {
      show('Keine Antwort vom Kartendienst. Erneut tippen.');
      if (pending.current === job) abort();
    }, 9000);
    try {
      const response = await fetch(url, {
        signal: job.controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store',
      });
      if (!valid() || pending.current !== job) return;
      if (!response.ok || !/^application\/(?:geo\+)?json(?:\s*;|$)/i.test(response.headers.get('content-type') || '') ||
          Number(response.headers.get('content-length')) > 16384) throw Error('Invalid information');
      const body = await response.text();
      if (body.length > 16384 || !valid() || pending.current !== job) throw Error('Invalid response');
      const rows = czechMapFeatures(JSON.parse(body));
      if (!rows) throw Error('Unexpected feature');
      show(rows.length ? '' : 'Hier liefert NLI keinen Reviernamen.', rows);
    } catch {
      show('Revierauskunft gerade nicht verfügbar.');
    } finally {
      clearTimeout(job.timeout);
      if (pending.current === job) pending.current = null;
    }
  }
  return { layer, inspect, toggle, result: result?.frame === frame ? result : null, error: !!owner && failed === owner };
}

import { useEffect, useRef, useState } from 'react';
import { exportRevierOfflineMap } from '../lib/revier-offline-map';
import { readWebCoursePlatform } from '../lib/web-course-platform';
import AppIcon from './AppIcon';
import styles from '../styles/RevierOfflineMap.module.css';

// Some app webviews do not accept a local blob download. Offer an ordinary
// image on the same page instead. No sharing sheet or server upload.
export default function RevierOfflineMap({ territory, isCurrent }) {
  const [native, setNative] = useState(false);
  const [include, setInclude] = useState(null);
  const [result, setResult] = useState(null);
  const active = useRef(null), mounted = useRef(false), pending = useRef(null);
  const latestGuard = useRef(isCurrent);
  latestGuard.current = isCurrent;
  const sightings = !!territory?.observations?.length && include === territory;
  if (!active.current || active.current.territory !== territory || active.current.sightings !== sightings) {
    active.current = { territory, sightings };
  }
  const owner = active.current;
  const visible = result?.owner === owner ? result : null;
  useEffect(() => {
    mounted.current = true;
    setNative(readWebCoursePlatform({ browserWindow: window, browserNavigator: navigator, capacitor: window.Capacitor }) === 'native');
    return () => { mounted.current = false; pending.current = null; };
  }, []);
  useEffect(() => { setInclude(null); }, [territory]);
  useEffect(() => { setResult(null); }, [owner]);

  function current() {
    return mounted.current && active.current === owner && !!territory && isCurrent?.() === true &&
      (latestGuard.current === isCurrent || latestGuard.current?.() === true);
  }
  function updateSightings(event) {
    if (!current()) return;
    const requested = event.currentTarget.checked;
    if (requested === sightings) return;
    active.current = null;
    pending.current = null;
    setInclude(requested ? territory : null);
  }
  function prepare(imageOnly) {
    if (!current()) return;
    const ticket = {};
    pending.current = ticket;
    const ready = () => current() && pending.current === ticket;
    let url, anchor;
    try {
      const svg = exportRevierOfflineMap(territory, sightings);
      if (!ready()) return;
      if (imageOnly || native || typeof URL.createObjectURL !== 'function') {
        setResult({ owner, ticket, svg: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) });
        return;
      }
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      if (!ready()) return;
      anchor = document.createElement('a');
      anchor.download = 'jagdlatein-revierkarte.svg';
      anchor.href = url;
      document.body.appendChild(anchor);
      if (!ready()) return;
      anchor.click();
      if (ready()) setResult({ owner, message: 'SVG vorbereitet. Öffne die Datei vor dem Aufbruch einmal ohne Netz.' });
    } catch {
      if (ready()) setResult({ owner, message: 'Karte nicht erstellt. Prüfe deine Einträge oder versuche es im Browser.' });
    } finally {
      anchor?.remove();
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  function makePng(event) {
    if (!visible?.svg || !current() || pending.current !== visible.ticket) return;
    const img = event.currentTarget;
    // Bound raster memory on phones. Keep the SVG when the image is too
    // tall for a mobile canvas, or when local conversion is not supported.
    if (img.naturalHeight > 10000 || !img.naturalHeight) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const png = canvas.toDataURL('image/png');
      canvas.width = canvas.height = 0;
      if (png.startsWith('data:image/png;') && current() && pending.current === visible.ticket) {
        setResult({ owner, ticket: visible.ticket, png });
      }
    } catch { /* A local vector image remains visible. */ }
  }

  const content = [territory?.boundary && 'Grenze', territory?.facilities?.length > 0 && 'Einrichtungen', sightings && 'Sichtungen'].filter(Boolean);
  const image = visible?.png || visible?.svg;
  return <div className={styles.offline} data-revier-offline-map="" data-usage-private="">
    {territory?.observations?.length > 0 && <label>
      <input type="checkbox" checked={sightings} onChange={updateSightings} /> Sichtungen mitnehmen
    </label>}
    {content.length ? <>
      <p>Privat · {content.join(' · ')}. Enthält Namen und Orte, keine Notizen. Ohne Luftbild und GPS.</p>
      <div className={styles.actions}>
        {!native && <button type="button" onClick={() => prepare(false)}><AppIcon name="download" size={18} /> Karte laden (SVG)</button>}
        {!image && <button type="button" onClick={() => prepare(true)}>Als Bild anzeigen</button>}
        {image && <button type="button" onClick={() => { if (current()) { pending.current = null; setResult(null); } }}>Bild schliessen</button>}
      </div>
      {image && <>
        <p>Bild zum Sichern gedrückt halten. Wenn die App das nicht anbietet, lade die Karte über jagdlatein.de im Browser. Die Vorschau allein bleibt nicht offline verfügbar.</p>
        <img alt="Private Revierkarte mit Nordrichtung und Massstab" src={image}
          onLoad={makePng} onError={() => {
            if (current() && pending.current === visible.ticket) setResult({ owner, message: 'Bild nicht darstellbar. Bitte die Karte im Browser als SVG laden.' });
          }} />
      </>}
      {visible?.message && <p role="status">{visible.message}</p>}
    </> : <p>Für die Offline-Karte fehlt noch eine Grenze oder ein Kartenpunkt.</p>}
  </div>;
}

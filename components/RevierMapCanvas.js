'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from './AppIcon';
import { getRevierBoundaryAttribution } from '../lib/revier-provenance';
import { fitRevierMapView, fitRevierMapPoints, clampRevierMapView, normalizeRevierMapViewport, getVisibleRevierTiles,
  revierPointToMapViewport, revierMapViewportToPoint, panRevierMapView, zoomRevierMapView } from '../lib/revier-map-view';
import styles from '../styles/RevierMapCanvas.module.css';

const alwaysCurrent = () => true;
const validAccount = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const browserPath = () => typeof window === 'undefined' ? null : window.location ? window.location.pathname + window.location.search + window.location.hash : null;
const facilityLabels = { hochsitz: 'Hochsitz', huette: 'Hütte', wildkammer: 'Wildkammer', sonstiges: 'Einrichtung' };
const emptyState = origin => ({ origin, view: null, map: false, layerPanel: false, facilities: true, observations: true, placing: false, selected: null, tileError: false, pending: false, placeError: false });
function Glyph({ name, size = 24 }) {
  const shapes = {
    plus: <path d="M12 4v16M4 12h16" />, minus: <path d="M4 12h16" />,
    layers: <><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    fit: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /><circle cx="12" cy="12" r="3" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name] || shapes.pin}</svg>;
}

// Session-only map permission. No geolocation, localStorage, proxy, prefetch,
// offline download, arbitrary provider URL or background tile scan.
export default function RevierMapCanvas({ territory, accountKey, scopeKey = '', routePath, disabled = false, isCurrent = alwaysCurrent, onCreateAt, onInfo, onBoundary }) {
  const initialPath = useRef(browserPath());
  const expectedPath = routePath === undefined ? initialPath.current : routePath;
  const identity = useRef(null);
  const signature = [accountKey, territory.id, territory.country, territory.region, territory.boundary, scopeKey, expectedPath];
  if (!identity.current || signature.some((value, i) => !Object.is(value, identity.current.signature[i]))) identity.current = { signature };
  const origin = identity.current, mounted = useRef(null), parent = useRef(isCurrent), blocked = useRef(disabled), loggedOut = useRef(false);
  const authenticated = useRef(validAccount(accountKey) ? accountKey : null);
  if (validAccount(accountKey) && authenticated.current !== accountKey) { authenticated.current = accountKey; loggedOut.current = false; }
  parent.current = isCurrent; blocked.current = disabled;
  const [state, setState] = useState(() => emptyState(origin)), stateRef = useRef(state); stateRef.current = state;
  const [viewport, setViewport] = useState(() => normalizeRevierMapViewport({ width: 390, height: 640 }));
  const frame = useRef(null), drag = useRef(null), operation = useRef(null);
  const visible = state.origin === origin ? state : emptyState(origin);
  const territoryFit = useMemo(() => fitRevierMapView(territory.boundary, viewport, 72), [territory.boundary, viewport]);
  const pointFit = useMemo(() => !territory.boundary ? fitRevierMapPoints([...territory.facilities, ...territory.observations].map(item => item.position), viewport, 72) : null, [territory.boundary, territory.facilities, territory.observations, viewport]);
  const fit = pointFit || territoryFit || fitRevierMapView(null, viewport, 32) || { center: [10, 49], zoom: 3 };
  const view = clampRevierMapView(visible.view || fit, viewport);
  const parentActive = () => {
    try { return browserPath() === expectedPath && isCurrent() === true && parent.current() === true; } catch { return false; }
  };
  const active = () => validAccount(accountKey) && parentActive() && mounted.current === origin && identity.current === origin && !loggedOut.current && !blocked.current;
  function update(transform) {
    if (!active()) return;
    const previous = stateRef.current.origin === origin ? stateRef.current : emptyState(origin);
    const next = { ...transform(previous), origin }; stateRef.current = next; setState(next);
  }
  useEffect(() => {
    mounted.current = origin; drag.current = null; operation.current = null;
    const logout = () => { loggedOut.current = true; drag.current = null; operation.current = null; const next = emptyState(null); stateRef.current = next; setState(next); };
    window.addEventListener('jagdlatein-logout', logout);
    return () => { if (mounted.current === origin) mounted.current = null; drag.current = null; operation.current = null; window.removeEventListener('jagdlatein-logout', logout); };
  }, [origin]);
  useEffect(() => {
    const measure = () => {
      if (!active()) return;
      const box = frame.current?.getBoundingClientRect();
      if (!box || box.width < 1 || box.height < 1) return;
      const next = normalizeRevierMapViewport({ width: box.width, height: box.height });
      setViewport(previous => previous.width === next.width && previous.height === next.height ? previous : next);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (frame.current) observer?.observe(frame.current);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [origin]);
  const tiles = visible.map ? getVisibleRevierTiles(view, viewport) : [];
  const rings = territory.boundary ? territory.boundary.type === 'Polygon' ? [territory.boundary.coordinates] : territory.boundary.coordinates : [];
  const boundaryPath = rings.flatMap(polygon => polygon.map(ring => ring.map((position, index) => {
    const point = revierPointToMapViewport(view, viewport, position);
    return `${index ? 'L' : 'M'}${point[0].toFixed(2)},${point[1].toFixed(2)}`;
  }).join(' ') + 'Z')).join(' ');
  const markers = [];
  for (const [kind, list] of [['facility', visible.facilities ? territory.facilities : []], ['observation', visible.observations ? territory.observations : []]]) {
    for (const record of list) {
      const point = revierPointToMapViewport(view, viewport, record.position);
      if (point[0] < 16 || point[1] < 60 || point[0] > viewport.width - 16 || point[1] > viewport.height - 54) continue;
      let group = markers.find(item => Math.hypot(item.point[0] - point[0], item.point[1] - point[1]) < 40);
      if (!group) { group = { point, records: [] }; markers.push(group); }
      group.records.push({ kind, record });
    }
  }
  const selected = visible.selected ? [...territory.facilities.map(record => ({ kind: 'facility', record })), ...territory.observations.map(record => ({ kind: 'observation', record }))]
    .filter(item => visible.selected.includes(`${item.kind}:${item.record.id}`)) : [];
  function pixel(event) {
    const box = frame.current?.getBoundingClientRect();
    return box?.width > 0 && box.height > 0 ? [(event.clientX - box.left) * viewport.width / box.width, (event.clientY - box.top) * viewport.height / box.height] : null;
  }
  async function place(position) {
    if (!active() || operation.current || typeof onCreateAt !== 'function' || !position) return;
    const ticket = {}; operation.current = ticket; update(previous => ({ ...previous, pending: true, placeError: false }));
    try { const accepted = await onCreateAt(position); if (active() && operation.current === ticket) update(previous => ({ ...previous, placing: accepted === false, placeError: accepted === false })); }
    catch { if (active() && operation.current === ticket) update(previous => ({ ...previous, placeError: true })); }
    finally { if (active() && operation.current === ticket) { operation.current = null; update(previous => ({ ...previous, pending: false })); } }
  }
  function pointerDown(event) {
    if (!active() || visible.pending || event.isPrimary === false || event.button > 0) return;
    const start = pixel(event); if (!start) return;
    drag.current = { origin, id: event.pointerId, start, view, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event) {
    if (!active()) return;
    const current = drag.current, point = pixel(event);
    if (!current || current.origin !== origin || current.id !== event.pointerId || !point) return;
    const delta = [point[0] - current.start[0], point[1] - current.start[1]];
    if (!current.moved && Math.hypot(...delta) < 6) return;
    current.moved = true;
    update(previous => ({ ...previous, view: panRevierMapView(current.view, viewport, ...delta), selected: null }));
  }
  function pointerUp(event) {
    if (!active()) return;
    const current = drag.current; drag.current = null;
    if (!current || current.origin !== origin || current.id !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (!current.moved && visible.placing) void place(revierMapViewportToPoint(view, viewport, pixel(event)));
  }
  function moveByKey(event) {
    if (!active() || event.target !== event.currentTarget) return;
    const steps = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };
    if (steps[event.key]) { event.preventDefault(); update(previous => ({ ...previous, view: panRevierMapView(view, viewport, ...steps[event.key]), selected: null })); }
    else if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); update(previous => ({ ...previous, view: zoomRevierMapView(view, viewport, event.key === '-' ? -1 : 1) })); }
    else if (event.key === 'Escape') update(previous => ({ ...previous, placing: false, selected: null, layerPanel: false }));
  }
  if (loggedOut.current || !validAccount(accountKey) || !parentActive()) return null;
  const attribution = getRevierBoundaryAttribution(territory.boundarySource);
  return <section className={styles.workspace} aria-label="Interaktive Revierkarte" data-map-tools-open={visible.layerPanel || selected.length > 0 || visible.placing ? 'true' : 'false'}>
    <div ref={frame} className={`${styles.canvas}${visible.placing ? ` ${styles.placing}` : ''}`} tabIndex={0} aria-label="Revierkarte verschieben. Pfeiltasten bewegen, Plus und Minus zoomen." onKeyDown={moveByKey}>
      <svg className={styles.surface} viewBox={`0 0 ${viewport.width} ${viewport.height}`} role="img" aria-label={`Grenze und eigene Einträge von ${territory.name}`} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { if (active()) drag.current = null; }}>
        <defs><pattern id="revier-map-grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#789b8430" strokeWidth="1" /></pattern></defs>
        <rect width={viewport.width} height={viewport.height} fill="url(#revier-map-grid)" />
        {visible.map && tiles?.map(tile => <image key={`${tile.z}/${tile.x}/${tile.y}`} href={`https://tile.openstreetmap.org/${tile.z}/${tile.x}/${tile.y}.png`} x={tile.left} y={tile.top} width="256" height="256" onError={() => update(previous => previous.map ? { ...previous, tileError: true } : previous)} />)}
        {boundaryPath && <><path d={boundaryPath} fillRule="evenodd" className={styles.boundaryHalo} /><path d={boundaryPath} fillRule="evenodd" className={styles.boundary} /></>}
      </svg>
      <div className={styles.markers}>{markers.map(group => {
        const entry = group.records[0], multiple = group.records.length > 1;
        return <button key={group.records.map(item => `${item.kind}:${item.record.id}`).join('|')} type="button" className={`${styles.marker} ${entry.kind === 'observation' ? styles.sighting : ''}`} style={{ left: `${group.point[0] / viewport.width * 100}%`, top: `${group.point[1] / viewport.height * 100}%` }} disabled={disabled || visible.placing} aria-label={multiple ? `${group.records.length} Einträge an diesem Ort anzeigen` : `${entry.record.name || entry.record.species} anzeigen`} onClick={() => update(previous => ({ ...previous, selected: group.records.map(item => `${item.kind}:${item.record.id}`), layerPanel: false }))}>
          {multiple ? group.records.length : <AppIcon name={entry.kind === 'facility' ? 'home' : 'eye'} size={19} />}
        </button>;
      })}</div>
    </div>
    <div className={styles.quickTools} aria-label="Revierinformationen">
      <button type="button" disabled={disabled || visible.pending} onClick={() => { if (active()) onInfo?.(); }}><AppIcon name="wind" size={23} /><span>Info & Wetter</span></button>
      <button type="button" disabled={disabled || visible.pending} onClick={() => { if (active()) { update(previous => ({ ...previous, layerPanel: false, selected: null, placing: false })); onBoundary?.(); } }}><Glyph name="pin" /><span>Grenze</span></button>
    </div>
    <div className={styles.tools} aria-label="Kartenwerkzeuge">
      <button type="button" title="Kartenebenen" aria-label="Kartenebenen" aria-expanded={visible.layerPanel} disabled={disabled} onClick={() => update(previous => ({ ...previous, layerPanel: !previous.layerPanel, selected: null }))}><Glyph name="layers" /></button>
      <button type="button" title="Vergrössern" aria-label="Karte vergrössern" disabled={disabled || view.zoom >= 18} onClick={() => update(previous => ({ ...previous, view: zoomRevierMapView(view, viewport, 1), selected: null }))}><Glyph name="plus" /></button>
      <button type="button" title="Verkleinern" aria-label="Karte verkleinern" disabled={disabled || view.zoom <= 3} onClick={() => update(previous => ({ ...previous, view: zoomRevierMapView(view, viewport, -1), selected: null }))}><Glyph name="minus" /></button>
      <button type="button" title="Ganzes Revier anzeigen" aria-label="Ganzes Revier anzeigen" disabled={disabled} onClick={() => update(previous => ({ ...previous, view: fit, selected: null }))}><Glyph name="fit" /></button>
      <span className={styles.north} aria-label="Norden ist oben">↑<small>N</small></span>
    </div>
    {!visible.map && !visible.layerPanel && !selected.length && !visible.placing && <aside className={styles.mapPermission} aria-label="Optionaler Kartenhintergrund"><strong>Dein Revier auf der Karte</strong><p>Mit OpenStreetMap werden auch Wege und Orte sichtbar. Dabei erhält OpenStreetMap deine IP-Adresse und den Kartenausschnitt. Namen, Kommentare und genaue Grenzlinien werden nicht mitgesendet.</p><button type="button" disabled={disabled} onClick={() => update(previous => ({ ...previous, map: true, tileError: false }))}>Kartenhintergrund laden</button></aside>}
    {visible.layerPanel && <aside className={styles.panel} aria-label="Kartenebenen"><div className={styles.panelTitle}><strong>Ebenen</strong><button type="button" aria-label="Kartenebenen schliessen" onClick={() => update(previous => ({ ...previous, layerPanel: false }))}><Glyph name="close" size={18} /></button></div>
      <label><input type="checkbox" checked={visible.facilities} onChange={event => update(previous => ({ ...previous, facilities: event.target.checked, selected: null }))} />Einrichtungen</label>
      <label><input type="checkbox" checked={visible.observations} onChange={event => update(previous => ({ ...previous, observations: event.target.checked, selected: null }))} />Sichtungen</label>
      {visible.map && <button type="button" className={styles.textButton} onClick={() => update(previous => ({ ...previous, map: false, layerPanel: false, tileError: false }))}>Kartenhintergrund ausschalten</button>}
    </aside>}
    {selected.length > 0 && <aside className={`${styles.panel} ${styles.selection}`} aria-label="Ausgewählte Karteneinträge"><div className={styles.panelTitle}><strong>{selected.length > 1 ? `${selected.length} Einträge` : 'Dein Eintrag'}</strong><button type="button" aria-label="Karteneinträge schliessen" onClick={() => update(previous => ({ ...previous, selected: null }))}><Glyph name="close" size={18} /></button></div>{selected.map(({ kind, record }) => <article key={`${kind}:${record.id}`}><strong>{record.name || `${record.species} · ${record.count}`}</strong><small>{kind === 'facility' ? facilityLabels[record.type] : 'Eigene Sichtung'}</small>{record.note && <p>{record.note}</p>}</article>)}</aside>}
    {visible.placing && <div className={styles.placingHint} role="status"><strong>Ort auf der Karte wählen</strong><span>{visible.pending ? 'Eintrag wird vorbereitet …' : visible.placeError ? 'Der Eintrag konnte nicht geöffnet werden. Bitte erneut versuchen.' : 'Antippen oder den Kartenmittelpunkt verwenden.'}</span><div><button type="button" disabled={visible.pending || disabled} onClick={() => void place(view.center)}>Mittelpunkt wählen</button><button type="button" disabled={visible.pending} onClick={() => update(previous => ({ ...previous, placing: false }))}>Abbrechen</button></div></div>}
    <button type="button" className={styles.add} disabled={disabled || visible.pending} aria-label="Neuen Eintrag auf der Karte anlegen" aria-pressed={visible.placing} onClick={() => update(previous => ({ ...previous, placing: !previous.placing, layerPanel: false, selected: null }))}><Glyph name="plus" size={31} /></button>
    <footer className={styles.attribution}>
      <span>{visible.map ? <><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · Strassenkarte</> : 'Grenzkarte · kein Luftbild'}{attribution && <> · {attribution}</>}</span>
      <span>{territory.boundary ? territoryFit ? 'Grenze ohne Rechtsbestätigung' : 'Fläche passt nicht vollständig in die Kartenansicht' : 'Noch keine Reviergrenze'}{territory.boundarySource?.changed && ' · eigene Bearbeitung'}{visible.tileError && ' · Kartenbilder teilweise nicht verfügbar'}{visible.map && !tiles && ' · Ausschnitt für Kartenbilder zu gross'}</span>
    </footer>
  </section>;
}

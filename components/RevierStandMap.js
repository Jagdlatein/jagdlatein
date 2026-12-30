'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import RevierGoogleMap from './RevierGoogleMap';
import RevierMapPin from './RevierMapPin';
import RevierDistrictCredit, { hasDistrictCredit } from './RevierDistrictCredit';
import { getRevierBounds } from '../lib/revier-core';
import { getRevierGoogleMapsConfig } from '../lib/revier-google-maps';
import { getRevierBoundaryNotices, getRevierBoundaryDateLabel } from '../lib/revier-provenance';
import { clampRevierMapView, createRevierMapProjector, fitRevierMapBounds, fitRevierMapOverview,
  fitRevierMapPoints, normalizeRevierMapViewport, panRevierMapView, revierMapViewportToPoint, rotateRevierMapPixel, zoomRevierMapView } from '../lib/revier-map-view';
import { createRevierTouchBaseline, projectRevierTouchCamera } from '../lib/revier-map-touch-gesture';
import styles from '../styles/RevierStandMap.module.css';

const googleConfig = getRevierGoogleMapsConfig();
const valid = p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
  Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
const ordinal = (stand, index) => Number.isInteger(stand.number) && stand.number > 0 && stand.number <= 999 ? stand.number : index + 1;
const different = (a, b) => Math.abs(a.zoom - b.zoom) > 1e-6 || a.center.some((v, i) => Math.abs(v - b.center[i]) > 1e-8);
const markerKey = (number, active) => `${active ? 'active' : 'stand'}-${number}`;

// A marker shows only its number. No roster text, plan ID or record ID is
// copied to a Maps feature, a marker title, an image or a provider URL.
function numberedPin(key, maps) {
  const match = /^(stand|active)-([1-9]\d{0,2})$/.exec(key);
  if (!match) return null;
  const active = match[1] === 'active', number = match[2];
  const ink = '#133f35', cream = '#fffdf4';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="${active ? '#ffd168' : ink}" stroke="${cream}" stroke-width="3"/><text x="20" y="25" text-anchor="middle" fill="${active ? ink : cream}" font-family="Arial,sans-serif" font-size="${number.length === 3 ? 14 : 16}" font-weight="700">${number}</text></svg>`;
  return { clickable: true, zIndex: active ? 21 : 20, icon: {
    url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), anchor: new maps.Point(20, 20),
  } };
}

function frameView(bounds, points, country, size) {
  const extents = points.map(([lng, lat]) => ({ west: lng, east: lng, south: lat, north: lat }));
  return (bounds ? fitRevierMapBounds([bounds, ...extents], size, 32) : fitRevierMapPoints(points, size, 32))
    || fitRevierMapOverview(country, size, 24) || { center: [10, 49], zoom: 3 };
}

function outline(boundary, project) {
  if (!boundary) return '';
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
  return polygons.flatMap(polygon => polygon.map(ring => ring.map((point, i) => {
    const [x, y] = project(point);
    return `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join('') + 'Z')).join('');
}

function StandMap({ territory, stands, activeId, rosterScope, placing, previewPoint, onSelect, onPlace, isCurrent, disabled, children }) {
  const frame = useRef(null), gesture = useRef(null), mounted = useRef(false), current = useRef(null);
  const [size, setSize] = useState({ width: 340, height: 300 });
  const [provider, setProvider] = useState(null);
  const [manual, setManual] = useState(null);
  const [heading, setHeading] = useState(0);
  const bounds = useMemo(() => getRevierBounds(territory.boundary), [territory.boundary]);
  const credit = bounds && getRevierBoundaryNotices(territory.boundarySource);
  const boundaries = useMemo(() => bounds ? [{ key: 'active', role: 'active', geometry: territory.boundary }] : [], [bounds, territory.boundary]);
  const facilities = useMemo(() => (territory.facilities || []).filter(f => valid(f.position)), [territory.facilities]);
  const pins = useMemo(() => stands.flatMap((stand, index) => {
    if (!valid(stand.point)) return [];
    const number = ordinal(stand, index), selected = stand.id === activeId;
    return [{ point: stand.point, id: stand.id, number, selected, key: markerKey(number, selected) }];
  }), [stands, activeId]);
  const active = stands.find(stand => stand.id === activeId);
  const editing = !!active && placing && !disabled;
  const preview = !!active && placing && valid(previewPoint);
  // Keep the original frame while moving. The temporary point exists in the
  // local overlay only, never alongside the confirmed marker or in GeoJSON.
  const visiblePins = useMemo(() => preview ? pins.filter(pin => !pin.selected) : pins, [pins, preview]);
  const markers = useMemo(() => visiblePins.map(pin => ({ key: pin.key, position: pin.point, role: 'observation' })), [visiblePins]);
  const fit = useMemo(() => frameView(bounds, [
    ...pins.map(pin => pin.point), ...(!bounds ? facilities.map(f => f.position) : []),
  ], territory.country, size), [bounds, pins, facilities, territory.country, size]);
  const view = manual || fit;
  const project = useMemo(() => createRevierMapProjector(view, size), [view, size]);
  const path = useMemo(() => !provider && bounds ? outline(territory.boundary, project) : '', [provider, bounds, territory.boundary, project]);
  const blank = !provider && !bounds && !pins.length && !facilities.length && !preview;
  const scope = useMemo(() => ({}), [provider, territory, stands, activeId, rosterScope, placing, previewPoint, disabled, size]);
  current.current = scope;
  const live = () => mounted.current && current.current === scope && isCurrent() === true;
  const enabled = () => live() && !disabled;
  const camera = useRef(null);
  const cameraScope = useMemo(() => ({}), [scope, view, heading]);
  camera.current = cameraScope;

  useEffect(() => {
    mounted.current = true;
    const element = frame.current;
    function measure() {
      const next = normalizeRevierMapViewport(element?.getBoundingClientRect());
      if (mounted.current && next) setSize(previous => previous.width === next.width && previous.height === next.height ? previous : next);
    }
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    const reset = () => { gesture.current = null; };
    window.addEventListener('resize', measure);
    window.addEventListener('blur', reset);
    return () => {
      mounted.current = false;
      observer?.disconnect(); reset();
      window.removeEventListener('resize', measure);
      window.removeEventListener('blur', reset);
    };
  }, []);

  // Bring an off-screen selection back into view without undoing manual pans.
  const lastPick = useRef(null);
  useEffect(() => {
    if (!enabled()) return;
    // Only a new proposal/selection or a return from preview may reframe.
    // Keep clear of Google's attribution strip, including after changing layers.
    const point = preview ? previewPoint : active?.point;
    const key = valid(point) ? JSON.stringify([activeId, preview, point, !!provider]) : null;
    if (lastPick.current === key) return;
    lastPick.current = key;
    if (!key) return;
    const [x, y] = rotateRevierMapPixel(project(point), size, heading);
    if (x < 22 || y < 22 || x > size.width - 22 || y > size.height - (provider ? 57 : 22)) {
      gesture.current = null;
      setManual(clampRevierMapView({ center: point, zoom: view.zoom }, size));
    }
  }, [scope, active, activeId, project, view, size, preview, previewPoint, heading, provider]);

  function showAll() {
    const target = preview ? frameView(bounds, [
      ...visiblePins.map(pin => pin.point), previewPoint, ...(!bounds ? facilities.map(f => f.position) : []),
    ], territory.country, size) : fit;
    setCamera(target, 0);
  }

  function setCamera(next, direction = heading) {
    if (!enabled() || !next) return;
    gesture.current = null;
    setHeading(direction);
    setManual(next);
  }
  function useProvider(next) {
    if (!enabled() || next === !!provider || next && !googleConfig) return;
    gesture.current = null;
    setHeading(0);
    setProvider(next ? {} : null);
  }
  function acceptCamera(next, angle) {
    if (!enabled() || camera.current !== cameraScope) return;
    const checked = clampRevierMapView(next, size);
    if (checked && different(checked, view)) setManual(checked);
    if (Number.isFinite(angle) && angle !== heading) setHeading(angle);
  }
  function select(id) {
    if (enabled() && !editing && pins.some(pin => pin.id === id)) onSelect(id);
  }
  function place(point) {
    if (!enabled() || !editing || blank || !valid(point) || camera.current !== cameraScope) return;
    setManual(view);
    onPlace(activeId, [...point]);
  }
  function renderPreview(aligned) {
    if (!editing || !preview) return null;
    const point = rotateRevierMapPixel(project(previewPoint), size, heading);
    if (point[0] < 0 || point[0] > size.width || point[1] < 0 || point[1] > size.height - (provider ? 56 : 0)) return null;
    const currentPin = () => enabled() && gesture.current?.scope !== scope && camera.current === cameraScope && (!provider || aligned());
    const number = ordinal(active, stands.indexOf(active));
    return <div className={styles.preview}>
      <RevierMapPin point={point} viewport={size} frame={frame} scope={cameraScope} record={active}
        label={`Vorschlag Stand ${number} verschieben`} movable current={currentPin}
        description="Ziehe die Nummer oder tippe an eine neue Stelle. Erst die Bestätigung übernimmt den Stand."
        onOpen={() => { if (currentPin()) frame.current?.focus({ preventScroll: true }); }}
        onDrop={target => {
          if (currentPin() && !(provider && target[1] > size.height - 32)) place(revierMapViewportToPoint(view, size, target, heading));
        }}>{number}</RevierMapPin>
    </div>;
  }
  function keyDown(event) {
    if (!enabled() || event.target !== event.currentTarget) return;
    const delta = { ArrowUp: [0, 48], ArrowDown: [0, -48], ArrowLeft: [48, 0], ArrowRight: [-48, 0] }[event.key];
    if (delta) setCamera(panRevierMapView(view, size, ...delta));
    else if (['+', '=', '-'].includes(event.key)) setCamera(zoomRevierMapView(view, size, event.key === '-' ? -1 : 1));
    else if (event.key === 'Enter' && editing && !event.repeat) place(view.center);
    else return;
    event.preventDefault();
  }

  // The local plan owns only contacts starting on its surface. A pinch, pan,
  // cancellation or replaced roster cannot finish as a tap on another row.
  function pixel(event) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - left) * size.width / width, (event.clientY - top) * size.height / height];
  }
  function down(event) {
    if (!enabled() || event.button > 0 || provider || blank) return;
    const p = pixel(event);
    if (!p.every(Number.isFinite)) return;
    if (gesture.current?.scope !== scope) {
      if (event.isPrimary === false) return;
      gesture.current = { scope, view, start: p, moved: false, fingers: new Map() };
    }
    const state = gesture.current;
    state.fingers.set(event.pointerId, p);
    if (state.fingers.size > 1) {
      state.moved = true;
      state.pinch = createRevierTouchBaseline(view, 0, size, [...state.fingers.values()]);
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function move(event) {
    const state = gesture.current;
    if (!enabled() || state?.scope !== scope || !state.fingers.has(event.pointerId)) return;
    const point = pixel(event);
    state.fingers.set(event.pointerId, point);
    const dx = point[0] - state.start[0], dy = point[1] - state.start[1];
    if (state.fingers.size === 1 && !state.moved && Math.hypot(dx, dy) < 6) return;
    state.moved = true;
    const next = state.fingers.size === 1 ? panRevierMapView(state.view, size, dx, dy)
      : projectRevierTouchCamera(state.pinch, [...state.fingers.values()], false)?.view;
    if (next) setManual(next);
  }
  function up(event) {
    const state = gesture.current;
    if (!enabled() || state?.scope !== scope || !state.fingers.delete(event.pointerId)) return;
    if (state.fingers.size) {
      state.view = view;
      state.start = [...state.fingers.values()][0];
      state.pinch = createRevierTouchBaseline(view, 0, size, [...state.fingers.values()]);
      return;
    }
    gesture.current = null;
    const p = pixel(event);
    if (state.moved || Math.hypot(p[0] - state.start[0], p[1] - state.start[1]) >= 6) return;
    place(revierMapViewportToPoint(state.view, size, p));
  }
  function cancel(event) {
    if (gesture.current?.scope === scope && gesture.current.fingers.has(event.pointerId)) gesture.current = null;
  }

  return <section className={styles.panel} aria-label="Standkarte">
    <div className={styles.bar}>
      <div className={styles.tabs}>
        {googleConfig ? <>
          <button type="button" disabled={disabled} aria-pressed={!provider} onClick={() => useProvider(false)}>Skizze</button>
          <button type="button" disabled={disabled} aria-pressed={!!provider} onClick={() => useProvider(true)}>Satellit</button>
        </> : <strong>Skizze</strong>}
      </div>
      <div className={styles.zoom}>
        <button type="button" aria-label="Alle Stände zeigen" disabled={disabled} onClick={showAll}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        <button type="button" aria-label="Verkleinern" disabled={disabled || view.zoom <= 3} onClick={() => setCamera(zoomRevierMapView(view, size, -1))}>−</button>
        <button type="button" aria-label="Vergrössern" disabled={disabled || view.zoom >= 18} onClick={() => setCamera(zoomRevierMapView(view, size, 1))}>+</button>
      </div>
    </div>
    <div className={styles.frame} data-placing={editing && !blank} data-blank={blank} ref={frame}
      tabIndex={provider && editing ? 0 : -1} onKeyDown={keyDown} role="group"
      aria-label={editing ? 'Standkarte, mit Enter die Kartenmitte vorschlagen' : 'Stände auf der Karte'}>
      {provider ? <RevierGoogleMap
        apiKey={googleConfig.apiKey} session={provider} mapTypeId="hybrid" isCurrent={live} disabled={disabled}
        view={view} cameraIntent={scope} heading={heading} boundaries={boundaries} markers={markers}
        markerStyle={numberedPin} placing={editing} onPlace={place} renderPlacementHandle={renderPreview}
        onMarker={key => select(pins.find(pin => pin.key === key)?.id)}
        onViewChange={next => acceptCamera(next)} onOrientationChange={next => acceptCamera(next.view, next.heading)}
      /> : <>
        <svg className={styles.canvas} viewBox={`0 0 ${size.width} ${size.height}`} aria-label={editing
          ? 'Stand vorschlagen. Karte antippen oder mit Pfeiltasten verschieben und mit Enter die Mitte markieren. Danach den Stand bestätigen.'
          : 'Standkarte. Mit Pfeiltasten verschieben und mit Plus und Minus zoomen.'}
          tabIndex={disabled || blank ? -1 : 0} role="group" onKeyDown={keyDown}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}>
          {path && <path d={path} fillRule="evenodd" />}
          {facilities.map(f => {
            const [x, y] = project(f.position);
            return <path key={f.id} transform={`translate(${x}, ${y})`} className={styles.hut} d="M-7 -1 0 -7 7 -1 5 -1 5 6 -5 6 -5 -1Z"><title>{f.name}</title></path>;
          })}
        </svg>
        <span className={styles.north} aria-hidden="true">N</span>
        {blank && <p className={styles.empty}>{googleConfig ? 'Noch keine Grenze oder Einrichtung. Wähle «Satellit», um den ersten Stand zu setzen.' : 'Für die Skizze zuerst eine Reviergrenze oder Einrichtung auf der Revierkarte eintragen.'}</p>}
        {visiblePins.map(pin => {
          const [left, top] = project(pin.point);
          // A focused off-screen button would scroll the clipped element,
          // silently offsetting its viewport from the geographic projection.
          if (left < 0 || top < 0 || left > size.width || top > size.height) return null;
          return <button type="button" key={pin.id} className={styles.pin} style={{ left, top }} aria-pressed={pin.selected}
            disabled={disabled || editing} aria-label={`Stand ${pin.number} auswählen`} onClick={() => select(pin.id)}>{pin.number}</button>;
        })}
        {renderPreview()}
      </>}
    </div>
    {children}
    {googleConfig && <p className={styles.info}>Beim Laden von «Satellit» erhält Google Maps IP-Adresse, Kartenausschnitt und angezeigte Koordinaten.</p>}
    {credit && <p className={styles.info}>
      {hasDistrictCredit(credit.sourceId) ? <RevierDistrictCredit sourceId={credit.sourceId} /> : <>
        <a href={credit.url} target="_blank" rel="noreferrer">{credit.attribution}</a>
        {credit.licenseUrl && <> · <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a></>}
      </>}
      {' · '}{getRevierBoundaryDateLabel(credit.sourceId)} {credit.datasetDate}{credit.changed ? ' · bearbeitet' : ''} · Heutige Grenze nicht bestätigt.
    </p>}
  </section>;
}

export default function RevierStandMap(props) {
  return <StandMap key={props.territory.id} {...props} />;
}

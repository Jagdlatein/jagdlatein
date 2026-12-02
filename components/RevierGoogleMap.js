'use client';

import { useEffect, useRef, useState } from 'react';
import { createRevierGoogleFeatures, loadRevierGoogleMaps, watchRevierGoogleMapsFailure } from '../lib/revier-google-maps';
import { REVIER_WIND_ARROW_PATH } from '../lib/revier-weather-display';
import { getRevierBoundaryDisplayStyle, getRevierBoundaryDisplayTier } from '../lib/revier-boundary-display';

const colours = { active: '#f9dc75', own: '#fffdf4', official: '#54e7df', protected: '#ff7c9b', facility: '#2b6955', observation: '#537b9b', cluster: '#edbf55' };
// Static, centred vector marks: roughly 30–32 px including their white outline.
// Only the existing display role selects a path; private marker data stays local.
const markerPaths = Object.freeze({
  facility: 'M -14 -2 L 0 -14 L 14 -2 L 10 -2 L 10 14 L -10 14 L -10 -2 Z M -4 14 L -4 4 L 4 4 L 4 14 Z',
  observation: 'M -15 0 Q 0 -20 15 0 Q 0 20 -15 0 Z M -5 0 A 5 5 0 1 0 5 0 A 5 5 0 1 0 -5 0 Z',
  cluster: 'M -14 -5 A 8 8 0 1 0 2 -5 A 8 8 0 1 0 -14 -5 Z M -2 -5 A 8 8 0 1 0 14 -5 A 8 8 0 1 0 -2 -5 Z M -8 6 A 8 8 0 1 0 8 6 A 8 8 0 1 0 -8 6 Z',
});
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const normalizedHeading = value => typeof value === 'number' && Number.isFinite(value) ? ((value % 360) + 360) % 360 : 0;

// Mounted after a provider choice or opening the configured Revierkarte.
// No geolocation, persistence,
// private data URL, Places service, tile endpoint or DrawingManager is used.
export default function RevierGoogleMap({ apiKey, session, isCurrent, view, heading = 0, cameraIntent = null, boundaries, markers, weather = null, placing = false, disabled = false, onViewChange, onOrientationChange, onBoundary, onMarker, onPlace }) {
  const host = useRef(null), job = useRef(null), latest = useRef(null), generation = useRef(null), loggedOut = useRef(false), pointers = useRef(new Set()), suppressPlace = useRef(false);
  const identity = useRef(null);
  if (!identity.current || identity.current.apiKey !== apiKey || identity.current.session !== session) identity.current = { apiKey, session, path: pathNow() };
  const origin = identity.current;
  const cameraIdentity = useRef(null), actualHeading = normalizedHeading(heading);
  const positionKey = JSON.stringify([view.center[0], view.center[1], view.zoom]);
  const cameraKey = JSON.stringify([view.center[0], view.center[1], view.zoom, actualHeading]);
  if (job.current && latest.current?.disabled && !disabled) job.current.resumePosition = true;
  if (!cameraIdentity.current || cameraIdentity.current.key !== cameraKey || cameraIdentity.current.intent !== cameraIntent || cameraIdentity.current.disabled !== disabled) cameraIdentity.current = { key: cameraKey, intent: cameraIntent, disabled };
  const camera = cameraIdentity.current;
  latest.current = { isCurrent, view, positionKey, cameraIntent, heading: actualHeading, camera, cameraKey, boundaries, markers, weather, placing, disabled, onViewChange, onOrientationChange, onBoundary, onMarker, onPlace };
  const [phase, setPhase] = useState({ origin, status: 'loading' });
  function alive(ticket) {
    try { return !loggedOut.current && generation.current === ticket && identity.current === origin && pathNow() === origin.path && latest.current.isCurrent() === true; } catch { return false; }
  }
  const current = ticket => alive(ticket) && !latest.current.disabled;
  const cameraCurrent = (ticket, captured) => current(ticket) && ticket.camera === captured && latest.current.camera === captured && ticket.appliedCamera === captured.key;
  function orientation(ticket) {
    let value, vector = false, setter = false;
    try { value = ticket.map?.getHeading?.(); } catch {}
    const known = typeof value === 'number' && Number.isFinite(value);
    try {
      vector = ticket.map?.getRenderingType?.() === (ticket.maps?.RenderingType?.VECTOR ?? 'VECTOR');
      setter = typeof ticket.map?.setHeading === 'function';
    } catch {}
    // Renderer capability and the measured orientation are separate. A raster
    // fallback may retain a nonzero SDK heading or have no heading yet.
    return { heading: known ? normalizedHeading(value) : 0, supported: vector && setter && known, known };
  }
  function actualView(ticket) {
    try {
      const center = ticket.map?.getCenter(), zoom = ticket.map?.getZoom();
      if (!center) return null;
      const lng = center.lng(), lat = center.lat();
      return [lng, lat, zoom].every(Number.isFinite) ? { center: [lng, lat], zoom } : null;
    } catch { return null; }
  }
  function reportOrientation(ticket, captured) {
    if (!cameraCurrent(ticket, captured) || ticket.settingCamera) return;
    // A native gesture may pan, zoom and rotate before idle. Report the SDK
    // position with its heading so the parent can adopt one coherent camera.
    const value = orientation(ticket), view = actualView(ticket), old = ticket.orientation;
    if (view) value.view = view;
    if (!cameraCurrent(ticket, captured)) return;
    try { restyle(ticket, ticket.map.getZoom()); }
    catch { ticket.dispose(); setPhase({ origin, status: 'error' }); return; }
    if (!cameraCurrent(ticket, captured)) return;
    if (old?.camera === captured && old.heading === value.heading && old.supported === value.supported && old.known === value.known &&
      old.view?.zoom === value.view?.zoom && old.view?.center[0] === value.view?.center[0] && old.view?.center[1] === value.view?.center[1]) return;
    ticket.orientation = { camera: captured, ...value };
    latest.current.onOrientationChange?.(value);
  }
  function applyHeading(ticket, captured) {
    if (!current(ticket) || latest.current.camera !== captured || !ticket.map) return;
    const rendering = ticket.map.getRenderingType?.(), vector = rendering === (ticket.maps?.RenderingType?.VECTOR ?? 'VECTOR');
    if (!current(ticket) || latest.current.camera !== captured) return;
    if (!vector) {
      ticket.headingApplied = null;
      // Try north-up once for this fallback/camera. Re-read it for reporting:
      // an ignored reset must never become a fictional zero-degree heading.
      let value;
      try { value = ticket.map.getHeading?.(); } catch {}
      if (!current(ticket) || latest.current.camera !== captured) return;
      if (rendering === (ticket.maps?.RenderingType?.RASTER ?? 'RASTER') && typeof ticket.map.setHeading === 'function' &&
          Number.isFinite(value) && normalizedHeading(value) !== 0 && ticket.northReset !== captured) {
        ticket.northReset = captured;
        try { ticket.map.setHeading(0); } catch { /* A raster renderer may reject heading changes. */ }
      }
      return;
    }
    ticket.northReset = null;
    if (typeof ticket.map.setHeading !== 'function') { ticket.headingApplied = null; return; }
    if (ticket.headingApplied === captured) return;
    const value = ticket.map.getHeading?.();
    if (!current(ticket) || latest.current.camera !== captured) return;
    if (!Number.isFinite(value) || Math.abs(normalizedHeading(value) - latest.current.heading) > 1e-6) ticket.map.setHeading(latest.current.heading);
    if (current(ticket) && latest.current.camera === captured) ticket.headingApplied = captured;
  }
  function restyle(ticket, zoom) {
    if (!current(ticket) || !ticket.map || !ticket.layer || ticket.appliedCamera !== latest.current.cameraKey) return;
    const tier = getRevierBoundaryDisplayTier(zoom), measured = orientation(ticket), styleHeading = measured.heading, styleKnown = measured.known;
    ticket.styleZoom = zoom;
    if (ticket.styleTier === tier && ticket.styleHeading === styleHeading && ticket.styleKnown === styleKnown) return;
    ticket.styleTier = tier; ticket.styleHeading = styleHeading; ticket.styleKnown = styleKnown;
    // Re-evaluate styles only; keep the existing features, rings and lookup.
    // A fresh function identity also invalidates SDK style caching; a changed
    // closure value alone is not a feature-property update.
    ticket.layer.setStyle(feature => ticket.styleForFeature(feature));
  }
  function draw(ticket) {
    if (!current(ticket) || !ticket.layer) return;
    // Invalidate old Data click handlers before changing the catalogue.
    ticket.layer.forEach(feature => ticket.layer.remove(feature)); ticket.lookup = new Map();
    const value = createRevierGoogleFeatures(latest.current.boundaries, latest.current.markers, latest.current.weather);
    ticket.layer.addGeoJson(value.geojson); ticket.lookup = value.lookup;
    ticket.boundaries = latest.current.boundaries; ticket.markers = latest.current.markers; ticket.weather = latest.current.weather;
  }
  function listenForCamera(ticket, captured) {
    for (const listener of ticket.listeners) listener?.remove?.(); ticket.listeners = [];
    if (!cameraCurrent(ticket, captured)) return;
    const binding = {}; ticket.cameraBinding = binding;
    const active = () => ticket.cameraBinding === binding && cameraCurrent(ticket, captured) && !ticket.settingCamera;
    const listen = (target, name, handler) => ticket.listeners.push(target.addListener(name, handler));
    listen(ticket.map, 'zoom_changed', () => {
      if (!active()) return;
      try { restyle(ticket, ticket.map.getZoom()); } catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
    });
    listen(ticket.map, 'dragstart', () => { if (active()) { ticket.dragging = true; suppressPlace.current = true; } });
    listen(ticket.map, 'heading_changed', () => { if (active()) { suppressPlace.current = true; reportOrientation(ticket, captured); } });
    const capability = () => {
      if (!active()) return;
      ticket.settingCamera = true;
      try { applyHeading(ticket, captured); }
      catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
      finally { ticket.settingCamera = false; }
      reportOrientation(ticket, captured);
    };
    listen(ticket.map, 'renderingtype_changed', capability);
    listen(ticket.map, 'tilesloaded', capability);
    listen(ticket.map, 'idle', () => {
      if (!active()) return;
      ticket.dragging = false;
      const view = actualView(ticket);
      reportOrientation(ticket, captured);
      if (active() && view) latest.current.onViewChange?.(view);
    });
    listen(ticket.map, 'click', event => {
      if (!active() || !latest.current.placing || ticket.dragging || suppressPlace.current || !event.latLng) return;
      const point = [event.latLng.lng(), event.latLng.lat()];
      if (active() && point.every(Number.isFinite)) latest.current.onPlace?.(point);
    });
    listen(ticket.layer, 'click', event => {
      if (!active() || ticket.dragging || !event.feature || ticket.boundaries !== latest.current.boundaries || ticket.markers !== latest.current.markers || ticket.weather !== latest.current.weather) return;
      const id = event.feature.getId();
      if (ticket.layer.getFeatureById(id) !== event.feature || !active()) return;
      event.stop?.();
      if (!active()) return;
      if (latest.current.placing) {
        if (!suppressPlace.current && event.latLng) {
          const point = [event.latLng.lng(), event.latLng.lat()];
          if (active() && point.every(Number.isFinite)) latest.current.onPlace?.(point);
        }
        return;
      }
      const item = ticket.lookup.get(id);
      if (item?.kind === 'boundary') latest.current.onBoundary?.(item.key);
      else if (item?.kind === 'marker') latest.current.onMarker?.(item.key);
    });
  }
  function applyCamera(ticket, captured) {
    if (!current(ticket) || !ticket.map || latest.current.camera !== captured) return;
    if (ticket.camera !== captured) { ticket.dragging = false; pointers.current.clear(); suppressPlace.current = true; }
    ticket.camera = captured; ticket.settingCamera = true;
    try {
      // Heading-only controls must not pull a still-uncommitted native pan or
      // zoom back to the last parent position. Only a changed parent position
      // is an instruction to apply center/zoom; heading has its own update.
      const position = latest.current.positionKey, intent = latest.current.cameraIntent;
      if (ticket.appliedPosition !== position || ticket.positionIntent !== intent || ticket.resumePosition) {
        const center = ticket.map.getCenter(), zoom = ticket.map.getZoom(), target = latest.current.view;
        if (!current(ticket) || latest.current.camera !== captured) return;
        if (!center || Math.abs(center.lng() - target.center[0]) > 1e-8 || Math.abs(center.lat() - target.center[1]) > 1e-8) ticket.map.setCenter({ lng: target.center[0], lat: target.center[1] });
        if (!current(ticket) || latest.current.camera !== captured) return;
        if (!Number.isFinite(zoom) || Math.abs(zoom - target.zoom) > 1e-6) ticket.map.setZoom(target.zoom);
        if (!current(ticket) || latest.current.camera !== captured) return;
        ticket.appliedPosition = position; ticket.positionIntent = intent; ticket.resumePosition = false;
      }
      applyHeading(ticket, captured);
      if (!current(ticket) || latest.current.camera !== captured) return;
      ticket.appliedCamera = captured.key;
    } finally { ticket.settingCamera = false; }
    if (!cameraCurrent(ticket, captured)) return;
    listenForCamera(ticket, captured); restyle(ticket, ticket.map.getZoom()); reportOrientation(ticket, captured);
  }
  useEffect(() => {
    const ticket = { map: null, layer: null, lookup: new Map(), listeners: [], dragging: false, started: false }; generation.current = ticket; job.current = ticket;
    const logout = () => { if (generation.current !== ticket || identity.current !== origin) return; loggedOut.current = true; dispose(); setPhase({ origin, status: 'closed' }); };
    function dispose() {
      if (generation.current === ticket) generation.current = null;
      ticket.cameraBinding = null;
      for (const listener of ticket.listeners) listener?.remove?.(); ticket.listeners = [];
      ticket.unwatch?.(); ticket.unwatch = null;
      if (ticket.layer) { ticket.layer.forEach(feature => ticket.layer.remove(feature)); ticket.layer.setMap(null); }
      ticket.lookup.clear(); ticket.map = null; ticket.layer = null;
      pointers.current.clear(); suppressPlace.current = true;
      if (job.current === ticket) { job.current = null; host.current?.replaceChildren(); }
    }
    window.addEventListener('jagdlatein-logout', logout);
    ticket.dispose = dispose;
    ticket.start = () => {
      if (!current(ticket) || ticket.started) return;
      ticket.started = true;
      setPhase({ origin, status: 'loading' });
      const loading = loadRevierGoogleMaps(apiKey);
      ticket.unwatch = watchRevierGoogleMapsFailure(() => {
        if (alive(ticket)) { dispose(); setPhase({ origin, status: 'error' }); }
      });
      loading.then(maps => {
        if (!current(ticket) || !host.current) { ticket.started = false; ticket.unwatch?.(); ticket.unwatch = null; return; }
        const initial = latest.current.view;
        ticket.maps = maps;
        ticket.map = new maps.Map(host.current, {
          center: { lng: initial.center[0], lat: initial.center[1] }, zoom: initial.zoom,
          mapTypeId: 'hybrid', minZoom: 3, maxZoom: 18, heading: 0, tilt: 0,
          renderingType: maps.RenderingType?.VECTOR ?? 'VECTOR',
          headingInteractionEnabled: true, tiltInteractionEnabled: false,
          gestureHandling: 'greedy', disableDefaultUI: true, clickableIcons: false,
          keyboardShortcuts: true, isFractionalZoomEnabled: true,
        });
        if (!current(ticket)) { dispose(); return; }
        ticket.layer = new maps.Data({ map: ticket.map });
        ticket.styleForFeature = feature => {
          const role = feature.getProperty('role'), point = ['facility', 'observation', 'cluster'].includes(role);
          // Point icons stay upright on the screen. Express the geographic
          // wind bearing relative to the actual SDK heading, not a pending prop.
          if (role === 'weather') {
            const direction = feature.getProperty('flowBearing'), measured = orientation(ticket), neutral = direction === null || !measured.known;
            return { clickable: false, zIndex: 12, icon: { path: neutral ? maps.SymbolPath.CIRCLE : REVIER_WIND_ARROW_PATH, rotation: neutral ? 0 : normalizedHeading((direction ?? 0) - measured.heading), scale: neutral ? 6 : 1.2, fillColor: '#f4dc90', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } };
          }
          if (point) return { clickable: true, zIndex: 8, icon: { path: markerPaths[role], scale: 1, fillColor: colours[role], fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 } };
          const boundaryStyle = getRevierBoundaryDisplayStyle(role, ticket.styleZoom);
          return boundaryStyle ? { clickable: role !== 'active', fillColor: colours[role], strokeColor: colours[role], ...boundaryStyle, zIndex: role === 'active' ? 5 : role === 'own' ? 4 : 2 } : { visible: false, clickable: false };
        };
        applyCamera(ticket, latest.current.camera);
        if (!current(ticket) || !ticket.map || !ticket.layer) return;
        draw(ticket); if (current(ticket)) setPhase({ origin, status: 'ready' });
      }).catch(() => {
        if (alive(ticket)) { dispose(); setPhase({ origin, status: 'error' }); }
      });
    };
    ticket.start();
    return () => { window.removeEventListener('jagdlatein-logout', logout); dispose(); };
  }, [origin]);
  useEffect(() => {
    const ticket = job.current;
    if (!ticket) return;
    if (alive(ticket)) ticket.map?.setOptions({ gestureHandling: disabled ? 'none' : 'greedy', keyboardShortcuts: !disabled, headingInteractionEnabled: !disabled, tiltInteractionEnabled: false });
    // Expired/replaced weather is withdrawn even while a save temporarily
    // locks interaction. Never leave an old wind arrow visible as current.
    if (alive(ticket) && ticket.layer && ticket.weather !== weather) {
      const oldWeather = ticket.layer.getFeatureById('weather');
      if (oldWeather) ticket.layer.remove(oldWeather);
    }
    if (!current(ticket)) { ticket.dragging = false; pointers.current.clear(); suppressPlace.current = true; return; }
    ticket.start();
    if (!ticket.map) return;
    try { draw(ticket); } catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, boundaries, markers, weather, disabled]);
  useEffect(() => {
    const ticket = job.current;
    if (!ticket || !current(ticket) || !ticket.map) return;
    try { applyCamera(ticket, camera); }
    catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, camera, disabled]);
  const status = phase.origin === origin ? phase.status : 'loading';
  return <><div ref={host} data-revier-google-map="" style={{ width: '100%', height: '100%' }} aria-label="Google Maps Satellitenkarte mit Reviergrenzen"
    onPointerDownCapture={event => { const ticket = job.current; if (!ticket || !cameraCurrent(ticket, camera) || event.button > 0) return; if (!pointers.current.size) suppressPlace.current = false; pointers.current.add(event.pointerId); if (pointers.current.size > 1) suppressPlace.current = true; }}
    onPointerUpCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera)) pointers.current.delete(event.pointerId); }}
    onPointerCancelCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; } }}
    onLostPointerCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; } }}
  />{status !== 'ready' && <p role={status === 'error' ? 'alert' : 'status'} style={{ position: 'absolute', left: 20, right: 90, top: 115, padding: 14, background: '#fffefa', color: '#193e35', borderRadius: 12 }}>{status === 'error' ? 'Google Maps konnte nicht geladen werden. Wähle in den Ebenen einen anderen Hintergrund oder lade Google Maps erneut.' : status === 'closed' ? 'Kartenansicht geschlossen.' : 'Google Maps wird geladen …'}</p>}</>;
}

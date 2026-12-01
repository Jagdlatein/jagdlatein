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

// Mounted after a provider choice or opening the configured Revierkarte.
// No geolocation, persistence,
// private data URL, Places service, tile endpoint or DrawingManager is used.
export default function RevierGoogleMap({ apiKey, session, isCurrent, view, boundaries, markers, weather = null, placing = false, disabled = false, onViewChange, onBoundary, onMarker, onPlace }) {
  const host = useRef(null), job = useRef(null), latest = useRef(null), generation = useRef(null), loggedOut = useRef(false), pointers = useRef(new Set()), suppressPlace = useRef(false);
  const identity = useRef(null);
  if (!identity.current || identity.current.apiKey !== apiKey || identity.current.session !== session) identity.current = { apiKey, session, path: pathNow() };
  const origin = identity.current;
  const cameraKey = JSON.stringify([view.center[0], view.center[1], view.zoom]);
  latest.current = { isCurrent, view, cameraKey, boundaries, markers, weather, placing, disabled, onViewChange, onBoundary, onMarker, onPlace };
  const [phase, setPhase] = useState({ origin, status: 'loading' });
  function alive(ticket) {
    try { return !loggedOut.current && generation.current === ticket && identity.current === origin && pathNow() === origin.path && latest.current.isCurrent() === true; } catch { return false; }
  }
  const current = ticket => alive(ticket) && !latest.current.disabled;
  function restyle(ticket, zoom) {
    if (!current(ticket) || !ticket.map || !ticket.layer || ticket.appliedCamera !== latest.current.cameraKey) return;
    const tier = getRevierBoundaryDisplayTier(zoom);
    ticket.styleZoom = zoom;
    if (ticket.styleTier === tier) return;
    ticket.styleTier = tier;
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
  useEffect(() => {
    const ticket = { map: null, layer: null, lookup: new Map(), listeners: [], dragging: false, started: false }; generation.current = ticket; job.current = ticket;
    const logout = () => { if (generation.current !== ticket || identity.current !== origin) return; loggedOut.current = true; dispose(); setPhase({ origin, status: 'closed' }); };
    function dispose() {
      if (generation.current === ticket) generation.current = null;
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
        const initialCamera = latest.current.cameraKey;
        ticket.map = new maps.Map(host.current, {
          center: { lng: initial.center[0], lat: initial.center[1] }, zoom: initial.zoom,
          mapTypeId: 'hybrid', minZoom: 3, maxZoom: 18, heading: 0, tilt: 0,
          headingInteractionEnabled: false, tiltInteractionEnabled: false,
          gestureHandling: 'greedy', disableDefaultUI: true, clickableIcons: false,
          keyboardShortcuts: true, isFractionalZoomEnabled: true,
        });
        ticket.appliedCamera = initialCamera;
        if (!current(ticket)) { dispose(); return; }
        ticket.layer = new maps.Data({ map: ticket.map });
        ticket.styleForFeature = feature => {
          const role = feature.getProperty('role'), point = ['facility', 'observation', 'cluster'].includes(role);
          if (role === 'weather') { const direction = feature.getProperty('flowBearing'); return { clickable: false, zIndex: 12, icon: { path: direction === null ? maps.SymbolPath.CIRCLE : REVIER_WIND_ARROW_PATH, rotation: direction ?? 0, scale: direction === null ? 6 : 1.2, fillColor: '#f4dc90', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } }; }
          if (point) return { clickable: true, zIndex: 8, icon: { path: markerPaths[role], scale: 1, fillColor: colours[role], fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 } };
          const boundaryStyle = getRevierBoundaryDisplayStyle(role, ticket.styleZoom);
          return boundaryStyle ? { clickable: role !== 'active', fillColor: colours[role], strokeColor: colours[role], ...boundaryStyle, zIndex: role === 'active' ? 5 : role === 'own' ? 4 : 2 } : { visible: false, clickable: false };
        };
        restyle(ticket, initial.zoom);
        ticket.listeners.push(ticket.map.addListener('zoom_changed', () => {
          if (!current(ticket) || ticket.settingCamera || ticket.appliedCamera !== latest.current.cameraKey) return;
          try { restyle(ticket, ticket.map.getZoom()); }
          catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
        }));
        ticket.listeners.push(ticket.map.addListener('dragstart', () => { if (current(ticket)) { ticket.dragging = true; suppressPlace.current = true; } }));
        ticket.listeners.push(ticket.map.addListener('idle', () => {
          ticket.dragging = false;
          if (!current(ticket) || ticket.settingCamera || ticket.appliedCamera !== latest.current.cameraKey) return;
          const center = ticket.map.getCenter(), zoom = ticket.map.getZoom();
          if (center && Number.isFinite(center.lng()) && Number.isFinite(center.lat()) && Number.isFinite(zoom)) latest.current.onViewChange?.({ center: [center.lng(), center.lat()], zoom });
        }));
        ticket.listeners.push(ticket.map.addListener('click', event => {
          if (!current(ticket) || !latest.current.placing || ticket.dragging || suppressPlace.current || !event.latLng) return;
          const point = [event.latLng.lng(), event.latLng.lat()];
          if (point.every(Number.isFinite)) latest.current.onPlace?.(point);
        }));
        ticket.listeners.push(ticket.layer.addListener('click', event => {
          if (!current(ticket) || ticket.dragging || !event.feature || ticket.boundaries !== latest.current.boundaries || ticket.markers !== latest.current.markers || ticket.weather !== latest.current.weather) return;
          // A retained old feature event is never resolved against a new ledger.
          const id = event.feature.getId();
          if (ticket.layer.getFeatureById(id) !== event.feature) return;
          event.stop?.();
          if (latest.current.placing) {
            if (!suppressPlace.current && event.latLng) {
              const point = [event.latLng.lng(), event.latLng.lat()];
              if (point.every(Number.isFinite)) latest.current.onPlace?.(point);
            }
            return;
          }
          const item = ticket.lookup.get(id);
          if (item?.kind === 'boundary') latest.current.onBoundary?.(item.key);
          else if (item?.kind === 'marker') latest.current.onMarker?.(item.key);
        }));
        draw(ticket); setPhase({ origin, status: 'ready' });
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
    if (identity.current === origin && generation.current === ticket && !loggedOut.current) ticket.map?.setOptions({ gestureHandling: disabled ? 'none' : 'greedy', keyboardShortcuts: !disabled });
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
    ticket.settingCamera = true;
    try {
      const center = ticket.map.getCenter(), zoom = ticket.map.getZoom();
      if (!center || Math.abs(center.lng() - view.center[0]) > 1e-8 || Math.abs(center.lat() - view.center[1]) > 1e-8) ticket.map.setCenter({ lng: view.center[0], lat: view.center[1] });
      if (!Number.isFinite(zoom) || Math.abs(zoom - view.zoom) > 1e-6) ticket.map.setZoom(view.zoom);
      ticket.appliedCamera = cameraKey;
    } finally { ticket.settingCamera = false; }
    try { restyle(ticket, ticket.map.getZoom()); }
    catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, view.center[0], view.center[1], view.zoom, disabled]);
  const status = phase.origin === origin ? phase.status : 'loading';
  return <><div ref={host} data-revier-google-map="" style={{ width: '100%', height: '100%' }} aria-label="Google Maps Satellitenkarte mit Reviergrenzen"
    onPointerDownCapture={event => { const ticket = job.current; if (!ticket || !current(ticket) || event.button > 0) return; if (!pointers.current.size) suppressPlace.current = false; pointers.current.add(event.pointerId); if (pointers.current.size > 1) suppressPlace.current = true; }}
    onPointerUpCapture={event => { const ticket = job.current; if (ticket && current(ticket)) pointers.current.delete(event.pointerId); }}
    onPointerCancelCapture={event => { const ticket = job.current; if (ticket && current(ticket) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; } }}
    onLostPointerCapture={event => { const ticket = job.current; if (ticket && current(ticket) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; } }}
  />{status !== 'ready' && <p role={status === 'error' ? 'alert' : 'status'} style={{ position: 'absolute', left: 20, right: 90, top: 115, padding: 14, background: '#fffefa', color: '#193e35', borderRadius: 12 }}>{status === 'error' ? 'Google Maps konnte nicht geladen werden. Wähle in den Ebenen einen anderen Hintergrund oder lade Google Maps erneut.' : status === 'closed' ? 'Kartenansicht geschlossen.' : 'Google Maps wird geladen …'}</p>}</>;
}

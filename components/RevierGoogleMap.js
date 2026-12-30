'use client';

import { useEffect, useRef, useState } from 'react';
import { createRevierGoogleFeatures, loadRevierGoogleMaps, watchRevierGoogleMapsFailure } from '../lib/revier-google-maps';
import { attachOutlineTiles } from '../lib/revier-outlines';
import { attachCzechMap } from '../lib/revier-czech-map';
import { MUENSTER } from '../lib/revier-regional-sources';
import { getRevierGoogleMapBackground } from '../lib/revier-map-backgrounds';
import { getRevierBoundaryDisplayStyle, getRevierBoundaryDisplayTier } from '../lib/revier-boundary-display';
import { createRevierTouchBaseline, projectRevierTouchCamera } from '../lib/revier-map-touch-gesture';

const colours = { active: '#f9dc75', own: '#fffdf4', official: '#54e7df', protected: '#ff7c9b', reference: '#b5c2cc', facility: '#2b6955', camera: '#2b6955', observation: '#537b9b', cluster: '#edbf55' };
// Static, centred vector marks: roughly 30–32 px including their white outline.
// Only the existing display role selects a path; private marker data stays local.
const markerPaths = Object.freeze({
  facility: 'M -14 -2 L 0 -14 L 14 -2 L 10 -2 L 10 14 L -10 14 L -10 -2 Z M -4 14 L -4 4 L 4 4 L 4 14 Z',
  camera: 'M -15 -8 L -7 -8 L -4 -13 L 4 -13 L 7 -8 L 15 -8 L 15 12 L -15 12 Z M -6 1 A 6 6 0 1 0 6 1 A 6 6 0 1 0 -6 1 Z',
  observation: 'M -15 0 Q 0 -20 15 0 Q 0 20 -15 0 Z M -5 0 A 5 5 0 1 0 5 0 A 5 5 0 1 0 -5 0 Z',
  cluster: 'M -14 -5 A 8 8 0 1 0 2 -5 A 8 8 0 1 0 -14 -5 Z M -2 -5 A 8 8 0 1 0 14 -5 A 8 8 0 1 0 -2 -5 Z M -8 6 A 8 8 0 1 0 8 6 A 8 8 0 1 0 -8 6 Z',
});
const pathNow = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const normalizedHeading = value => typeof value === 'number' && Number.isFinite(value) ? ((value % 360) + 360) % 360 : 0;

// Mounted after a provider choice or opening the configured Revierkarte.
// No geolocation, persistence,
// private data URL, Places service, tile endpoint or DrawingManager is used.
export default function RevierGoogleMap({ apiKey, session, isCurrent, mapTypeId, view, heading = 0, cameraIntent = null, boundaries, resultKeys = null, czechLayer = null, outlines = null, markers, markerStyle, weather = null, measurement = null, measureTicket = null, placing = false, disabled = false, onViewChange, onOrientationChange, onBoundary, onMarker, onPlace, renderPinHandles, renderPlacementHandle }) {
  const host = useRef(null), job = useRef(null), latest = useRef(null), generation = useRef(null), loggedOut = useRef(false), pointers = useRef(new Set()), suppressPlace = useRef(false);
  const identity = useRef(null);
  if (!identity.current || identity.current.apiKey !== apiKey || identity.current.session !== session) identity.current = { apiKey, session, path: pathNow() };
  const origin = identity.current;
  const background = getRevierGoogleMapBackground(mapTypeId);
  const cameraIdentity = useRef(null), actualHeading = normalizedHeading(heading);
  const positionKey = JSON.stringify([view.center[0], view.center[1], view.zoom]);
  const cameraKey = JSON.stringify([view.center[0], view.center[1], view.zoom, actualHeading]);
  if (job.current && latest.current?.disabled && !disabled) job.current.resumePosition = true;
  // A new ruler must retire old listeners even on an empty map. This does
  // not request a camera move: a native pan can still be waiting for idle.
  if (!cameraIdentity.current || cameraIdentity.current.key !== cameraKey || cameraIdentity.current.intent !== cameraIntent ||
      cameraIdentity.current.disabled !== disabled || cameraIdentity.current.background !== background ||
      cameraIdentity.current.measureTicket !== measureTicket || cameraIdentity.current.czechLayer !== czechLayer || cameraIdentity.current.outlines !== outlines) {
    cameraIdentity.current = { key: cameraKey, intent: cameraIntent, disabled, background, measureTicket, czechLayer, outlines };
  }
  const camera = cameraIdentity.current;
  latest.current = { isCurrent, view, positionKey, cameraIntent, heading: actualHeading, camera, cameraKey, boundaries, resultKeys, czechLayer, outlines, markers, markerStyle, weather, measurement, measureTicket, placing, disabled, onViewChange, onOrientationChange, onBoundary, onMarker, onPlace };
  const [phase, setPhase] = useState({ origin, status: 'loading' });
  useEffect(() => {
    // A disposed SDK map cannot switch styles in place. Clear the last known
    // orientation so the next selection can obtain a fresh provider session.
    if (phase.origin === origin && phase.status === 'error' && !disabled && identity.current === origin &&
        !loggedOut.current && pathNow() === origin.path && latest.current.isCurrent()) {
      latest.current.onOrientationChange?.({ heading: 0, known: false, supported: false });
    }
  }, [phase, origin, disabled]);
  function alive(ticket) {
    try { return !loggedOut.current && generation.current === ticket && identity.current === origin && pathNow() === origin.path && latest.current.isCurrent() === true; } catch { return false; }
  }
  const current = ticket => alive(ticket) && !latest.current.disabled;
  const cameraCurrent = (ticket, captured) => current(ticket) && ticket.camera === captured && latest.current.camera === captured && ticket.appliedCamera === captured.key;
  const touching = ticket => ticket.touch?.sequence === true;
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
    if (!cameraCurrent(ticket, captured) || ticket.settingCamera || touching(ticket) || ticket.touchPublicationSuppressed) return;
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
    if (ticket.styleTier === tier && ticket.styleHeading === styleHeading && ticket.styleKnown === styleKnown && ticket.styleResults === latest.current.resultKeys) return;
    ticket.styleResults = latest.current.resultKeys;
    ticket.styleTier = tier; ticket.styleHeading = styleHeading; ticket.styleKnown = styleKnown;
    // Re-evaluate styles only; keep the existing features, rings and lookup.
    // A fresh function identity also invalidates SDK style caching; a changed
    // closure value alone is not a feature-property update.
    ticket.layer.setStyle(feature => ticket.styleForFeature(feature));
  }
  function draw(ticket) {
    if (!current(ticket) || !ticket.layer) return;
    // Removing a touched Data feature can interrupt the provider's gesture.
    // Keep the current catalogue stable until every contact has lifted.
    if (touching(ticket)) { ticket.drawPending = true; return; }
    // Invalidate old Data click handlers before changing the catalogue.
    ticket.layer.forEach(feature => ticket.layer.remove(feature)); ticket.lookup = new Map();
    const value = createRevierGoogleFeatures(latest.current.boundaries, latest.current.markers, latest.current.weather, latest.current.measurement);
    // The SDK may ask for a style synchronously while inserting a feature.
    // Keep any private display key in the local lookup, outside the GeoJSON.
    ticket.lookup = value.lookup; ticket.layer.addGeoJson(value.geojson);
    ticket.boundaries = latest.current.boundaries; ticket.markers = latest.current.markers; ticket.weather = latest.current.weather; ticket.measurement = latest.current.measurement;
    // Even before the first point is drawn, a pin tap belongs to one ruler.
    ticket.measureTicket = latest.current.measureTicket;
    ticket.drawPending = false;
  }
  function cancelTouch(ticket) {
    if (!touching(ticket)) return;
    ticket.touch.cancelled = true; ticket.touch.baseline = null;
    ticket.touchSuppressed = true; suppressPlace.current = true;
  }
  function installTouch(ticket, element) {
    if (!element) return;
    ticket.host = element;
    ticket.touch = { sequence: false, count: 0 };
    const installed = () => alive(ticket) && ticket.host === element && host.current === element;
    const active = state => installed() && cameraCurrent(ticket, state.camera) && ticket.touch === state && !state.cancelled;
    const stop = event => { event.preventDefault?.(); event.stopPropagation?.(); event.stopImmediatePropagation?.(); };
    function contacts(event) {
      const list = event.touches;
      if (!list || !Number.isInteger(list.length) || list.length < 0 || list.length > 32) return null;
      const values = [], ids = new Set();
      for (let index = 0; index < list.length; index++) {
        const point = list[index];
        if (!point || !Number.isInteger(point.identifier) || !Number.isFinite(point.clientX) || !Number.isFinite(point.clientY) || ids.has(point.identifier)) return null;
        // Keep document-wide contact counts for cleanup, but never use an
        // outside contact as part of this map's camera geometry.
        let inside = true;
        if (point.target !== undefined && point.target !== null) {
          try { inside = element.contains(point.target); } catch { return null; }
        }
        ids.add(point.identifier); values.push({ id: point.identifier, x: point.clientX, y: point.clientY, inside });
      }
      return values;
    }
    function pixelPairs(values, state) {
      const ordered = state.ids.map(id => values.find(point => point.id === id));
      return ordered.every(Boolean) ? ordered.map(point => [point.x - state.rect.left, point.y - state.rect.top]) : null;
    }
    function interaction(enabled) {
      if (!installed() || !current(ticket) || !ticket.map) return;
      ticket.settingCamera = true;
      try { ticket.map.setOptions({ gestureHandling: enabled ? 'greedy' : 'none', headingInteractionEnabled: enabled, tiltInteractionEnabled: false }); }
      finally { ticket.settingCamera = false; }
    }
    const sameRect = state => {
      const rect = element.getBoundingClientRect();
      return ['left', 'top', 'width', 'height'].every(key => Number.isFinite(rect[key]) && rect[key] === state.rect[key]);
    };
    // A fixed two-pixel segment expresses pure translation through the same
    // validated camera geometry. It is not a second physical contact.
    const panPair = point => [point, [point[0] + 2, point[1]]];
    function finish(state) {
      if (!installed() || ticket.touch !== state || state.count !== 0) return;
      if (!sameRect(state)) cancelTouch(ticket);
      const publish = active(state) && state.changed && !state.cancelled;
      const suppress = state.changed || state.cancelled || state.multi;
      state.sequence = false; state.count = 0; state.baseline = null;
      ticket.dragging = false;
      ticket.touchSuppressed = suppress; suppressPlace.current = suppress;
      // A cancellation never publishes the partly manipulated old camera via
      // a delayed idle event. A new press or external camera retires this flag.
      ticket.touchPublicationSuppressed = state.cancelled && state.camera === latest.current.camera;
      if (!installed() || !current(ticket)) return;
      if (state.cancelled && state.changed && cameraCurrent(ticket, state.camera)) {
        // Cancellation rejects the tentative camera. Restore the still-current
        // controlled camera without announcing a cancelled gesture as a choice.
        ticket.resumePosition = true; ticket.headingApplied = null;
        applyCamera(ticket, state.camera);
      }
      if (!installed() || !current(ticket)) return;
      interaction(true);
      if (!installed() || !current(ticket)) return;
      if (ticket.drawPending) draw(ticket);
      if (!publish || !cameraCurrent(ticket, state.camera)) return;
      const value = actualView(ticket);
      reportOrientation(ticket, state.camera);
      if (cameraCurrent(ticket, state.camera) && !touching(ticket) && value) latest.current.onViewChange?.(value);
    }
    function finishAfterDispatch(state, event) {
      if (state.finishing || ticket.touch !== state) return;
      // A fast swipe can reach touchend without an intervening touchmove.
      // Use the same six CSS pixels as pan and pointerup, including SDK clicks
      // dispatched before the queued cleanup. This check is specific to line
      // picking. Leave regular feature and placement dispatch to the SDK.
      if (state.camera?.outlines && event.changedTouches?.length && state.mode === 'pan' &&
          state.baseline && !state.changed && !state.multi) {
        const ended = contacts({ touches: event.changedTouches });
        const point = ended?.length === 1 && ended[0];
        const [x, y] = state.baseline.points[0];
        if (!point?.inside || point.id !== state.ids[0] ||
            Math.hypot(point.x - state.rect.left - x, point.y - state.rect.top - y) >= 6) cancelTouch(ticket);
      }
      const token = {}; state.finishing = token;
      state.endingTap = !state.changed && !state.cancelled && !state.multi;
      // The SDK saw the real touchstart. Let it receive the matching end or
      // cancel under gestureHandling:none before restoring native interaction.
      queueMicrotask(() => {
        if (!installed() || ticket.touch !== state || state.finishing !== token || state.count !== 0) return;
        try { finish(state); }
        catch { if (installed()) { ticket.dispose(); setPhase({ origin, status: 'error' }); } }
      });
    }
    function begin(values) {
      const captured = ticket.camera, measured = orientation(ticket), view = actualView(ticket), rect = element.getBoundingClientRect();
      if (!values || ![1, 2].includes(values.length) || values.some(point => !point.inside) || !measured.known || ![rect.left, rect.top].every(Number.isFinite)) return false;
      const next = { sequence: true, count: values.length, camera: captured, cancelled: false, changed: false,
        mode: values.length === 1 ? 'pan' : 'pinch', multi: values.length > 1, ids: values.map(point => point.id), pointerId: pointers.current.size === 1 ? [...pointers.current][0] : null,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, baseline: null, rotatable: measured.supported };
      const points = pixelPairs(values, next);
      next.baseline = createRevierTouchBaseline(view, measured.heading, rect, values.length === 1 ? panPair(points[0]) : points);
      if (!next.baseline || !cameraCurrent(ticket, captured)) return false;
      ticket.touch = next; ticket.dragging = false; ticket.touchPublicationSuppressed = false;
      ticket.touchSuppressed = next.multi; suppressPlace.current = next.multi; ticket.boundaryClickSuppressed = next.multi;
      interaction(false);
      return true;
    }
    function move(state, values, event) {
      if (!active(state) || !state.baseline || !sameRect(state)) { cancelTouch(ticket); return; }
      const measured = orientation(ticket);
      if (!measured.known || (state.mode === 'pinch' && state.rotatable && !measured.supported)) { cancelTouch(ticket); return; }
      const points = pixelPairs(values, state);
      if (!points) { state.baseline = null; return; }
      if (state.mode === 'pan' && !state.changed && !state.multi && Math.hypot(points[0][0] - state.baseline.points[0][0], points[0][1] - state.baseline.points[0][1]) < 6) return;
      stop(event);
      const camera = projectRevierTouchCamera(state.baseline, state.mode === 'pan' ? panPair(points[0]) : points, state.mode === 'pinch' && state.rotatable && measured.supported);
      if (!camera || !active(state)) { cancelTouch(ticket); return; }
      ticket.settingCamera = true;
      try {
        const request = { center: { lng: camera.view.center[0], lat: camera.view.center[1] } };
        if (state.mode === 'pinch') request.zoom = camera.view.zoom;
        if (state.mode === 'pinch' && state.rotatable && measured.supported) request.heading = camera.heading;
        if (!active(state)) return;
        if (typeof ticket.map.moveCamera === 'function') ticket.map.moveCamera(request);
        else {
          ticket.map.setCenter(request.center);
          if (!active(state)) return;
          if (request.zoom !== undefined) ticket.map.setZoom(request.zoom);
          if (!active(state)) return;
          if (request.heading !== undefined) ticket.map.setHeading(request.heading);
        }
        if (!active(state)) return;
        state.changed = true; ticket.dragging = true;
        ticket.touchSuppressed = true; suppressPlace.current = true;
        restyle(ticket, ticket.map.getZoom());
      } finally { ticket.settingCamera = false; }
    }
    function handle(event) {
      if (!installed() || !ticket.map) return;
      let state = ticket.touch;
      const values = contacts(event), ending = event.type === 'touchend' || event.type === 'touchcancel';
      // A newer physical press retires a pending old end callback. Its camera
      // can no longer be rolled back or unlocked by that queued callback.
      if (state.finishing && event.type === 'touchstart') {
        state.finishing = null; state.sequence = false;
        ticket.touch = { sequence: false, count: 0 }; state = ticket.touch;
      }
      if (touching(ticket)) {
        if (!ending && event.type === 'touchmove' && (state.mode !== 'pan' || state.changed || state.cancelled || state.multi)) stop(event);
        // A retained queued callback cannot move or publish a retired camera.
        if (!active(state)) cancelTouch(ticket);
        if (!values) { cancelTouch(ticket); return; }
        state.count = values.length;
        if (event.type === 'touchcancel') cancelTouch(ticket);
        if (!values.length && ending) { finishAfterDispatch(state, event); return; }
        if (values.some(point => !point.inside)) { cancelTouch(ticket); return; }
        if (state.mode === 'pan' && event.type === 'touchstart' && values.length === 2 && state.ids.length === 1 && values.some(point => point.id === state.ids[0]) && active(state) && state.baseline) {
          const measured = orientation(ticket), points = values.map(point => [point.x - state.rect.left, point.y - state.rect.top]);
          if (!sameRect(state) || !measured.known) { cancelTouch(ticket); return; }
          state.baseline = createRevierTouchBaseline(actualView(ticket), measured.heading, state.rect, points);
          if (!state.baseline) { cancelTouch(ticket); return; }
          state.mode = 'pinch'; state.multi = true; state.ids = values.map(point => point.id); state.rotatable = measured.supported;
          ticket.touchSuppressed = true; suppressPlace.current = true;
          return;
        }
        if (state.mode === 'pinch' && event.type === 'touchend' && values.length === 1 && state.ids.length === 2 && state.ids.includes(values[0].id) && active(state) && state.baseline) {
          const measured = orientation(ticket), point = [values[0].x - state.rect.left, values[0].y - state.rect.top];
          if (!sameRect(state) || !measured.known || state.rotatable && !measured.supported) { cancelTouch(ticket); return; }
          state.baseline = createRevierTouchBaseline(actualView(ticket), measured.heading, state.rect, panPair(point));
          if (!state.baseline) { cancelTouch(ticket); return; }
          // The surviving original finger continues from the actual camera.
          // This remains one multi-touch gesture until every contact lifts.
          state.mode = 'pan'; state.ids = [values[0].id];
          state.pointerId = null; state.releaseCandidate = false; state.endingTap = false;
          ticket.touchSuppressed = true; suppressPlace.current = true;
          return;
        }
        if (values.length !== state.ids.length || !pixelPairs(values, state)) { state.baseline = null; state.multi = true; return; }
        if (ending || event.type !== 'touchmove') return;
        move(state, values, event);
        return;
      }
      if (!current(ticket) || !cameraCurrent(ticket, ticket.camera)) return;
      // Unknown orientation stays with native Google interaction. Known touch
      // cameras use the same deterministic pan/pinch path across WebViews.
      if (event.type === 'touchstart' && values?.length === 1 && state.count === 0) {
        ticket.touchSuppressed = false; ticket.touchPublicationSuppressed = false; suppressPlace.current = false;
      }
      if (values) state.count = values.length;
      if (!ending && event.type === 'touchstart') begin(values);
    }
    const options = { capture: true, passive: false };
    const names = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];
    const listener = event => {
      try { handle(event); }
      catch { if (installed()) { cancelTouch(ticket); ticket.dispose(); setPhase({ origin, status: 'error' }); } }
    };
    for (const name of names) element.addEventListener(name, listener, options);
    const documentObject = element.ownerDocument;
    const outsideEnd = event => {
      if (!installed() || !touching(ticket) || !ticket.map) return;
      try { if (element.contains(event.target)) return; } catch { return; }
      const state = ticket.touch, values = contacts(event);
      if (!active(state) || event.type === 'touchcancel') cancelTouch(ticket);
      if (!values) { cancelTouch(ticket); return; }
      state.count = values.length;
      if (!state.count) finishAfterDispatch(state, event);
    };
    const endListener = event => {
      try { outsideEnd(event); }
      catch { if (installed()) { cancelTouch(ticket); ticket.dispose(); setPhase({ origin, status: 'error' }); } }
    };
    documentObject?.addEventListener('touchend', endListener, options);
    documentObject?.addEventListener('touchcancel', endListener, options);
    // The local pin handles are siblings of the provider host. A press that
    // starts on the host can end on a handle or outside the map altogether.
    const releaseOutside = event => {
      if (!installed() || !pointers.current.size) return;
      if (event.type === 'blur') pointers.current.clear();
      else if (element.contains(event.target) || !pointers.current.delete(event.pointerId)) return;
      suppressPlace.current = true;
      ticket.boundaryClickSuppressed = true;
    };
    documentObject?.addEventListener('pointerup', releaseOutside, true);
    documentObject?.addEventListener('pointercancel', releaseOutside, true);
    window.addEventListener('blur', releaseOutside);
    ticket.removeTouch = () => {
      documentObject?.removeEventListener('pointerup', releaseOutside, true);
      documentObject?.removeEventListener('pointercancel', releaseOutside, true);
      window.removeEventListener('blur', releaseOutside);
      for (const name of names) element.removeEventListener(name, listener, options);
      documentObject?.removeEventListener('touchend', endListener, options);
      documentObject?.removeEventListener('touchcancel', endListener, options);
      ticket.host = null;
    };
  }
  function listenForCamera(ticket, captured) {
    for (const listener of ticket.listeners) listener?.remove?.(); ticket.listeners = [];
    if (!cameraCurrent(ticket, captured)) return;
    const binding = {}; ticket.cameraBinding = binding;
    const bound = () => ticket.cameraBinding === binding && cameraCurrent(ticket, captured) && !ticket.settingCamera;
    const active = () => bound() && !touching(ticket);
    // A genuine tap may become a Data/map click on pointerup before touchend,
    // or in the SDK's touchend handler before our end-cleanup microtask runs.
    const clickActive = () => bound() && (!touching(ticket) || (ticket.touch.endingTap || ticket.touch.releaseCandidate) && ticket.touch.mode === 'pan' && ticket.touch.baseline && !ticket.touch.changed && !ticket.touch.cancelled && !ticket.touch.multi);
    const listen = (target, name, handler) => ticket.listeners.push(target.addListener(name, handler));
    listen(ticket.map, 'zoom_changed', () => {
      if (!active()) return;
      try { restyle(ticket, ticket.map.getZoom()); } catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
    });
    listen(ticket.map, 'dragstart', () => { if (active()) { ticket.dragging = true; suppressPlace.current = true; ticket.boundaryClickSuppressed = true; } });
    listen(ticket.map, 'heading_changed', () => { if (active()) { suppressPlace.current = true; ticket.boundaryClickSuppressed = true; reportOrientation(ticket, captured); } });
    const capability = () => {
      if (!active() || ticket.touchPublicationSuppressed) return;
      ticket.settingCamera = true;
      try { applyHeading(ticket, captured); }
      catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
      finally { ticket.settingCamera = false; }
      reportOrientation(ticket, captured);
    };
    listen(ticket.map, 'renderingtype_changed', capability);
    listen(ticket.map, 'tilesloaded', capability);
    listen(ticket.map, 'idle', () => {
      if (!active() || ticket.touchPublicationSuppressed) return;
      ticket.dragging = false;
      const view = actualView(ticket);
      reportOrientation(ticket, captured);
      if (active() && view) latest.current.onViewChange?.(view);
    });
    listen(ticket.map, 'click', event => {
      if (!clickActive() || !latest.current.placing || ticket.dragging || ticket.touchSuppressed || suppressPlace.current || !event.latLng) return;
      const point = [event.latLng.lng(), event.latLng.lat()];
      // A native zoom can precede the next idle event. Pick strokes at the
      // scale that was actually tapped, not the previous React zoom.
      const zoom = captured.outlines ? ticket.map.getZoom() : undefined;
      if (clickActive() && point.every(Number.isFinite)) {
        if (captured.outlines) latest.current.onPlace?.(point, zoom);
        else latest.current.onPlace?.(point);
      }
    });
    listen(ticket.layer, 'click', event => {
      if (!clickActive() || ticket.dragging || ticket.touchSuppressed || !event.feature || ticket.boundaries !== latest.current.boundaries || ticket.markers !== latest.current.markers || ticket.weather !== latest.current.weather || ticket.measurement !== latest.current.measurement || ticket.measureTicket !== latest.current.measureTicket) return;
      const id = event.feature.getId();
      if (ticket.layer.getFeatureById(id) !== event.feature || !clickActive()) return;
      event.stop?.();
      if (!clickActive()) return;
      const item = ticket.lookup.get(id);
      if (latest.current.placing) {
        if (suppressPlace.current) return;
        if (ticket.measureTicket && item?.kind === 'marker') {
          // Let the local map resolve the record or cluster, not the tap offset.
          latest.current.onMarker?.(item.key);
        } else if (event.latLng) {
          const point = [event.latLng.lng(), event.latLng.lat()];
          if (clickActive() && point.every(Number.isFinite)) latest.current.onPlace?.(point);
        }
        return;
      }
      if (item?.kind === 'boundary' && !ticket.boundaryClickSuppressed) {
        // The data layer identifies only the top feature. Pass its actual
        // position too so coincident districts can be resolved on this device.
        if (!event.latLng) latest.current.onBoundary?.(item.key);
        else {
          const point = [event.latLng.lng(), event.latLng.lat()];
          if (clickActive() && point.every(Number.isFinite)) latest.current.onBoundary?.(item.key, point);
        }
      }
      else if (item?.kind === 'marker') latest.current.onMarker?.(item.key);
    });
  }
  function applyCamera(ticket, captured) {
    if (!current(ticket) || !ticket.map || latest.current.camera !== captured) return;
    if (ticket.camera !== captured) { cancelTouch(ticket); ticket.touchPublicationSuppressed = false; ticket.dragging = false; pointers.current.clear(); suppressPlace.current = true; }
    ticket.camera = captured; ticket.settingCamera = true;
    try {
      // Reuse the map and its data layer. A style change retires old camera
      // callbacks but does not override a native pan or zoom awaiting idle.
      if (ticket.background !== captured.background) {
        ticket.map.setOptions({ mapTypeId: captured.background.mapTypeId });
        if (!current(ticket) || latest.current.camera !== captured) return;
        ticket.background = captured.background;
      }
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
    const ticket = { map: null, layer: null, lookup: new Map(), listeners: [], dragging: false, boundaryClickSuppressed: false, started: false }; generation.current = ticket; job.current = ticket;
    const logout = () => { if (generation.current !== ticket || identity.current !== origin) return; loggedOut.current = true; dispose(); setPhase({ origin, status: 'closed' }); };
    function dispose() {
      const capturedHost = ticket.host;
      if (generation.current === ticket) generation.current = null;
      ticket.cameraBinding = null;
      cancelTouch(ticket); ticket.removeTouch?.(); ticket.removeTouch = null;
      for (const listener of ticket.listeners) listener?.remove?.(); ticket.listeners = [];
      ticket.removeOutlines?.(); ticket.removeOutlines = null;
      ticket.removeCzech?.(); ticket.removeCzech = null;
      ticket.unwatch?.(); ticket.unwatch = null;
      if (ticket.layer) { ticket.layer.forEach(feature => ticket.layer.remove(feature)); ticket.layer.setMap(null); }
      ticket.lookup.clear(); ticket.map = null; ticket.layer = null;
      pointers.current.clear(); suppressPlace.current = true;
      if (job.current === ticket) { job.current = null; capturedHost?.replaceChildren(); }
    }
    window.addEventListener('jagdlatein-logout', logout);
    ticket.dispose = dispose;
    installTouch(ticket, host.current);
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
        ticket.background = latest.current.camera.background;
        ticket.map = new maps.Map(host.current, {
          center: { lng: initial.center[0], lat: initial.center[1] }, zoom: initial.zoom,
          mapTypeId: ticket.background.mapTypeId, minZoom: ticket.background.minZoom, maxZoom: ticket.background.maxZoom, heading: 0, tilt: 0,
          renderingType: maps.RenderingType?.VECTOR ?? 'VECTOR',
          headingInteractionEnabled: true, tiltInteractionEnabled: false,
          gestureHandling: 'greedy', disableDefaultUI: true, clickableIcons: false,
          keyboardShortcuts: true, isFractionalZoomEnabled: true,
        });
        if (!current(ticket)) { dispose(); return; }
        ticket.layer = new maps.Data({ map: ticket.map });
        ticket.styleForFeature = feature => {
          const role = feature.getProperty('role'), point = ['facility', 'camera', 'observation', 'cluster'].includes(role);
          if (role === 'measurement') return { clickable: false, strokeColor: '#f9dc75', strokeWeight: 4, strokeOpacity: 1, zIndex: 10 };
          if (role === 'measurement-point') return { clickable: false, zIndex: 11, icon: { path: maps.SymbolPath.CIRCLE, scale: 7, fillColor: '#f9dc75', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } };
          // The geographic forecast position is a neutral, noninteractive dot.
          // Direction belongs to the separately labelled forecast wind rose.
          if (role === 'weather') {
            return { clickable: false, zIndex: 12, icon: { path: maps.SymbolPath.CIRCLE, rotation: 0, scale: 6, fillColor: '#f4dc90', fillOpacity: 1, strokeColor: '#173e35', strokeWeight: 2 } };
          }
          if (point && latest.current.markerStyle) {
            const custom = latest.current.markerStyle(ticket.lookup.get(feature.getId())?.key, ticket.maps);
            if (custom) return custom;
          }
          if (point) return { clickable: true, zIndex: 8, icon: { path: markerPaths[role], scale: 1, fillColor: colours[role], fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 } };
          const key = ticket.styleResults?.size && (role === 'official' || role === 'reference')
            ? ticket.lookup.get(feature.getId())?.key : undefined;
          const canHighlight = role === 'official' || (role === 'reference' && key?.startsWith(`official:${MUENSTER}:`));
          if (canHighlight && ticket.styleResults?.has(key)) {
            return { clickable: true, fillColor: '#ffbd42', fillOpacity: .30, strokeColor: '#ffd45d', strokeOpacity: 1, strokeWeight: 3.5, zIndex: 3 };
          }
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
    if (disabled) cancelTouch(ticket);
    if (alive(ticket)) ticket.map?.setOptions({ gestureHandling: disabled || touching(ticket) ? 'none' : 'greedy', keyboardShortcuts: !disabled, headingInteractionEnabled: !disabled && !touching(ticket), tiltInteractionEnabled: false });
    // Expired/replaced weather is withdrawn even while a save temporarily
    // locks interaction. Never leave an old wind arrow visible as current.
    if (alive(ticket) && ticket.layer && ticket.weather !== weather) {
      const oldWeather = ticket.layer.getFeatureById('weather');
      if (oldWeather) ticket.layer.remove(oldWeather);
    }
    if (alive(ticket) && ticket.layer && ticket.measurement !== measurement && (!measurement || !touching(ticket))) {
      for (const id of ['m0', 'm1', 'ml']) {
        const oldPoint = ticket.layer.getFeatureById(id);
        if (oldPoint) ticket.layer.remove(oldPoint);
      }
    }
    if (!current(ticket)) { ticket.dragging = false; pointers.current.clear(); suppressPlace.current = true; return; }
    ticket.start();
    if (!ticket.map) return;
    try { draw(ticket); } catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, boundaries, markers, markerStyle, weather, measurement, measureTicket, disabled]);
  useEffect(() => {
    const ticket = job.current;
    if (!ticket || !current(ticket) || !ticket.map) return;
    try { applyCamera(ticket, camera); }
    catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, camera, disabled]);
  useEffect(() => {
    const ticket = job.current;
    if (!ticket || !current(ticket) || !ticket.map || ticket.styleResults === resultKeys) return;
    try { restyle(ticket, ticket.map.getZoom()); }
    catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
  }, [origin, resultKeys, disabled]);
  useEffect(() => {
    const ticket = job.current;
    if (!czechLayer || phase.origin !== origin || phase.status !== 'ready' || disabled || !ticket?.map || !current(ticket)) return;
    try {
      ticket.removeCzech = attachCzechMap(ticket.map, ticket.maps, czechLayer,
        () => current(ticket) && latest.current.czechLayer === czechLayer);
    } catch { czechLayer.failure(); }
    return () => { ticket.removeCzech?.(); ticket.removeCzech = null; };
  }, [origin, phase, czechLayer, disabled]);
  useEffect(() => {
    const ticket = job.current;
    if (!outlines || phase.origin !== origin || phase.status !== 'ready' || disabled || !ticket?.map || !current(ticket)) return;
    try {
      ticket.removeOutlines = attachOutlineTiles(ticket.map, ticket.maps, outlines,
        () => current(ticket) && latest.current.outlines === outlines,
        () => { if (current(ticket)) { ticket.dispose(); setPhase({ origin, status: 'error' }); } });
    } catch { ticket.dispose(); setPhase({ origin, status: 'error' }); }
    return () => { ticket.removeOutlines?.(); ticket.removeOutlines = null; };
  }, [origin, phase, outlines, disabled]);
  // Only accept a drag when the provider and the local projection agree.
  // During pan, zoom, tilt or provider recovery the SDK still owns the map.
  function alignedCamera() {
    const ticket = job.current;
    if (!ticket?.map || !cameraCurrent(ticket, camera) || ticket.settingCamera || touching(ticket) ||
        ticket.dragging || pointers.current.size || ticket.markers !== markers) return false;
    const actual = actualView(ticket), direction = orientation(ticket);
    return !!actual && direction.known && Math.abs(direction.heading - actualHeading) < 1e-6 &&
      Math.abs(actual.zoom - view.zoom) < 1e-6 && actual.center.every((n, i) => Math.abs(n - view.center[i]) < 1e-8);
  }
  const status = phase.origin === origin ? phase.status : 'loading';
  return <><div ref={host} data-revier-google-map="" style={{ width: '100%', height: '100%', touchAction: 'none' }} aria-label={`${background.label} mit Reviergrenzen`}
    onPointerDownCapture={event => { const ticket = job.current; if (!ticket || !cameraCurrent(ticket, camera) || event.button > 0) return; if (!pointers.current.size && !touching(ticket) && !ticket.touch?.count) { suppressPlace.current = false; ticket.touchSuppressed = false; ticket.touchPublicationSuppressed = false; ticket.boundaryClickSuppressed = false; } pointers.current.add(event.pointerId); if (pointers.current.size > 1) { suppressPlace.current = true; ticket.touchSuppressed = true; ticket.boundaryClickSuppressed = true; } }}
    onPointerMoveCapture={event => { const ticket = job.current; if (event.pointerType && event.pointerType !== 'touch') return; if (ticket && current(ticket) && touching(ticket) && (ticket.touch.mode !== 'pan' || ticket.touch.changed || ticket.touch.cancelled || ticket.touch.multi)) { event.preventDefault?.(); event.stopPropagation?.(); event.nativeEvent?.stopImmediatePropagation?.(); } }}
    onPointerUpCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera)) { const state = ticket.touch; if (touching(ticket) && state.pointerId === event.pointerId && event.pointerType && event.pointerType !== 'touch') return; if (event.pointerType === 'touch' && state?.mode === 'pan' && state.pointerId === event.pointerId && pointers.current.has(event.pointerId) && state.baseline && !state.changed && !state.cancelled && !state.multi && Math.hypot(event.clientX - state.rect.left - state.baseline.points[0][0], event.clientY - state.rect.top - state.baseline.points[0][1]) < 6) state.releaseCandidate = true; pointers.current.delete(event.pointerId); } }}
    onPointerCancelCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; ticket.boundaryClickSuppressed = true; } }}
    onLostPointerCapture={event => { const ticket = job.current; if (ticket && cameraCurrent(ticket, camera) && pointers.current.has(event.pointerId)) { pointers.current.clear(); suppressPlace.current = true; ticket.boundaryClickSuppressed = true; } }}
  />{status === 'ready' && !disabled && (placing ? renderPlacementHandle : renderPinHandles)?.(alignedCamera)}{status !== 'ready' && <p role={status === 'error' ? 'alert' : 'status'} style={{ position: 'absolute', left: 20, right: 90, top: 115, padding: 14, background: '#fffefa', color: '#193e35', borderRadius: 12 }}>{status === 'error' ? 'Google Maps konnte nicht geladen werden. Wähle in den Ebenen einen anderen Hintergrund oder lade Google Maps erneut.' : status === 'closed' ? 'Kartenansicht geschlossen.' : 'Google Maps wird geladen …'}</p>}</>;
}

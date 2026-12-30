'use client';
import { ZURICH, ZURICH_NOTICE, matchesZurichEntry } from '../lib/revier-zurich-catalogue';

import { useEffect, useMemo, useRef, useState } from 'react';
import AppIcon from './AppIcon';
import RevierDay, { DayButton } from './RevierDay';
import dayStyles from '../styles/RevierDay.module.css';
import RevierObservationSpeciesLabel from './RevierObservationSpeciesLabel';
import RevierCoordinateCopy from './RevierCoordinateCopy';
import RevierMapPin from './RevierMapPin';
import { validOutline, outlinePaths, lineColours, paintOutlineFrame } from '../lib/revier-outlines';
import RevierGoogleMap from './RevierGoogleMap';
import RevierMapPreview from './RevierMapPreview';
import RevierMapWeather from './RevierMapWeather';
import { WeatherSymbol } from './RevierForecastDays';
import { getRevierMapHour, normalizeRevierWeatherPoint, REVIER_WEATHER_PROVIDER } from '../lib/revier-weather';
import RevierWindRose from './RevierWindRose';
import useRevierWeather from '../hooks/useRevierWeather';
import useRevierMapLocation from '../hooks/useRevierMapLocation';
import useRevierCompass, { requestRevierCompass } from '../hooks/useRevierCompass';
import { getRevierRegionView } from '../lib/revier-region-views';
import { CZECH_VIEWS, czechTileUrl } from '../lib/revier-czech-map';
import useRevierCzechLayer from '../hooks/useRevierCzechLayer';
import czechStyles from '../styles/RevierCzech.module.css';
import useRevierPlaceSearch from '../hooks/useRevierPlaceSearch';
import useRevierPanelViewport from '../hooks/useRevierPanelViewport';
import { getRevierWindDisplay, formatRevierWeatherNumber, revierWeatherTime, revierCompassPoint } from '../lib/revier-weather-display';
import { getRevierGoogleMapsConfig } from '../lib/revier-google-maps';
import { getRevierBoundaryAttribution, getRevierBoundaryDateLabel, getRevierBoundaryDateNotice, normalizeRevierBoundarySource } from '../lib/revier-provenance';
import { getRevierBoundarySource, getRevierBoundarySourceById } from '../lib/revier-boundary-sources';
import { AMMERLAND_BOUNDARY_SOURCE_ID } from '../lib/revier-ammerland';
import { isMuensterOutline } from '../lib/revier-muenster';
import { HERNE, MUENSTER, AARGAU_2027, BURGENLAND, DIEPHOLZ, HOCHSAUERLAND, KREFELD, KLEVE, VIERSEN, ZUG, FREIBURG, MOENCHENGLADBACH_ARCHIVE, OSTERHOLZ, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS, STEINFURT, NIENBURG, ESSEN, isRegionalReference } from '../lib/revier-regional-sources';
import RevierDistrictCredit, { hasDistrictCredit } from './RevierDistrictCredit';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, getChemnitzBoundaryKind } from '../lib/revier-chemnitz-catalogue';
import { KAERNTEN_SOURCE } from '../lib/revier-kaernten-catalogue';
import { getKaerntenCameraEnvelope } from '../lib/revier-kaernten-camera';
import { vorarlbergObjectLabel } from '../lib/revier-vorarlberg-label';
import { swissNumberLabel } from '../lib/revier-swiss-numbers';
import { isKaerntenGehege, kaerntenNumberLabel } from '../lib/revier-kaernten-entry';
import { BERN_BOUNDARY_SOURCE_ID, getBernBoundaryEntry } from '../lib/revier-bern-catalogue';
import { getExamProfileDetails } from '../lib/exam-profile';
import { getSwissBoundaryRegion } from '../lib/revier-swiss-regions';
import { getRevierBoundaryDisplayStyle, getRevierBoundaryDisplayTier } from '../lib/revier-boundary-display';
import { getRevierMapRequiredCredits } from '../lib/revier-map-credits';
import { REVIER_SKETCH_MAX_POINTS, appendRevierSketchPoint, undoRevierSketchPoint, finishRevierBoundarySketch } from '../lib/revier-boundary-sketch';
import { getRevierBounds } from '../lib/revier-core';
import { facilityLabels, getRevierFacilityIcon } from '../lib/revier-entry-types';
import { getRevierMapDistance, formatRevierMapDistance } from '../lib/revier-map-measure';
import { revierChoiceLabel } from '../lib/revier-choice-label';
import { getRevierMapArea, formatRevierMapArea } from '../lib/revier-map-area';
import { boundaryHits } from '../lib/revier-boundary-hits';
import { getRevierMapBackgrounds, getRevierMapTileUrl } from '../lib/revier-map-backgrounds';
import useRevierMapBoundaries from '../hooks/useRevierMapBoundaries';
import { normalizeRevierMapBoundaries } from '../lib/revier-map-boundaries';
import { fitRevierMapView, fitRevierMapPoints, fitRevierMapOverview, clampRevierMapView, normalizeRevierMapViewport, getVisibleRevierTiles,
  fitRevierMapBounds, revierMapBoundsVisible, rotateRevierMapPixel, createRevierMapProjector, revierMapViewportToPoint, panRevierMapView, zoomRevierMapView } from '../lib/revier-map-view';
import { createRevierTouchBaseline, projectRevierTouchCamera } from '../lib/revier-map-touch-gesture';
import { NearbySightings } from './RevierJournal';
import styles from '../styles/RevierMapCanvas.module.css';
import windRoseStyles from '../styles/RevierWindRose.module.css';

const alwaysCurrent = () => true;
const validEntryPosition = point => Array.isArray(point) && point.length === 2 &&
  Number.isFinite(point[0]) && Number.isFinite(point[1]) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
// A cluster can contain nearby records with different coordinates.
function sharedMarkerPosition(group) {
  const point = group.records[0].record.position;
  return group.records.every(({ record }) => record.position[0] === point[0] && record.position[1] === point[1]) ? point : null;
}
const validAccount = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const browserPath = () => typeof window === 'undefined' ? null : window.location ? window.location.pathname + window.location.search + window.location.hash : null;
const placementModes = Object.freeze([
  { id: 'facility', label: 'Einrichtung', icon: 'home' },
  { id: 'observation', label: 'Sichtung', icon: 'eye' },
  { id: 'wildkamera', label: 'Wildkamera', icon: 'camera' },
]);
const NO_TERRITORIES = Object.freeze([]);
const isChemnitzReference = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === CHEMNITZ_BOUNDARY_SOURCE_ID && getChemnitzBoundaryKind(entry.id, entry.name) === 'reference-area';
const isBernWildraum = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === BERN_BOUNDARY_SOURCE_ID && !!getBernBoundaryEntry(entry.id, entry.name);
const isApetlon = entry => entry?.kind === 'reference-area' && entry.id === '187' && entry.boundarySource?.sourceId === BURGENLAND;
const isWildSector = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === FREIBURG && isRegionalReference(FREIBURG, entry.id);
const isHerne = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === HERNE && isRegionalReference(HERNE, entry.id);
const isHistoricalDistrict = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === MOENCHENGLADBACH_ARCHIVE && isRegionalReference(MOENCHENGLADBACH_ARCHIVE, entry.id);
const isZugDistrict = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === ZUG && isRegionalReference(ZUG, entry.id);
const isNeighbour = entry => entry?.kind === 'reference-area' && [KLEVE, VIERSEN].includes(entry.boundarySource?.sourceId) && isRegionalReference(entry.boundarySource.sourceId, entry.id);
const isStateForest = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === OSTERHOLZ && isRegionalReference(OSTERHOLZ, entry.id);
const isZurichReference = entry => entry?.kind === 'reference-area' && entry.boundarySource?.sourceId === ZURICH && matchesZurichEntry(entry);
function officialMapLabel(item) {
  if (item.own || item.kind !== 'territory') return '';
  return kaerntenNumberLabel(item.boundarySource) || swissNumberLabel(item.boundarySource) || vorarlbergObjectLabel(item.boundarySource);
}
const isReferenceBoundary = entry => isHerne(entry) || isMuensterOutline(entry) || isZurichReference(entry) || isHistoricalDistrict(entry) || isStateForest(entry) || isZugDistrict(entry) || isWildSector(entry) || isNeighbour(entry) || isApetlon(entry) || isChemnitzReference(entry) || isBernWildraum(entry) || isKaerntenGehege(entry);
const boundaryKindLabel = (kind, entry) => isHerne(entry) ? 'Herne · nur zur Orientierung' : isMuensterOutline(entry) ? 'Münster · nur Orientierung' : isZurichReference(entry) ? 'Ohne Jagdbezirk · nur zur Orientierung' : isHistoricalDistrict(entry) ? 'Jagdbezirk · Archiv März 2004' : isStateForest(entry) ? 'Staatsforst · Referenzfläche' : isWildSector(entry) ? 'Wildsektor · nur zur Orientierung' : isZugDistrict(entry) ? 'Jagdbezirk · nur zur Orientierung' : isNeighbour(entry) ? 'Nachbarkreis · Referenzfläche' : isApetlon(entry) ? 'Referenzfläche · kein Jagdrevier' : isKaerntenGehege(entry) ? 'Gehege · Referenzobjekt' : isBernWildraum(entry) ? 'Wildraum' : isChemnitzReference(entry) ? 'Referenzfläche' : entry?.boundarySource?.sourceId === 'ch-sg-jagdreviere-20240819'
  ? entry.category : kind === 'special-area' ? 'Schongebiet' : 'Banngebiet';
const uniqueBoundarySources = values => [...new Map(values.filter(Boolean).map(value => [value.sourceId, value])).values()];
function observationDisplayTime(value) {
  if (typeof value !== 'string') return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!parts) return null;
  const [year, month, day, hour, minute, second = 0] = parts.slice(1).map(part => part === undefined ? 0 : Number(part));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1] || hour > 23 || minute > 59 || second > 59 || !Number.isFinite(Date.parse(value))) return null;
  try { return new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich' }).format(new Date(value)); }
  catch { return null; }
}
const googleConfiguration = getRevierGoogleMapsConfig();
const emptyState = origin => ({ origin, view: null, cameraIntent: null, heading: 0, orientationKnown: false, rotationSupported: false, map: false, background: null, backgroundTicket: null, backgroundEpoch: 0, permissionDismissed: false, layerPanel: false, infoPanel: false, placeOpen: false, location: null, weatherOpen: false, hourChoice: null, weatherTarget: null, weatherFocus: false, facilities: true, observations: true, others: true, official: true, placing: false, placingIntent: null, measure: null, sketch: null, sketchError: '', selected: null, facilityAction: null, selectedBoundary: null, boundaryTicket: null, boundaryName: null, boundaryError: '', boundaryTap: null, boundaryMatches: null, tileError: false, pending: false, placeError: false });
function Glyph({ name, size = 24 }) {
  const shapes = {
    more: <path strokeWidth="3.6" d="M5 12h.01M12 12h.01M19 12h.01" />,
    expand: <path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6" />,
    shrink: <path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6" />,
    plus: <path d="M12 4v16M4 12h16" />,
    move: <path d="M12 2v20M2 12h20M8 6l4-4 4 4m-8 12 4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4" />,
    zoomIn: <><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6M7 10h6m-3-3v6" /></>,
    zoomOut: <><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6M7 10h6" /></>,
    region: <><path d="m3 9 4-6 5 2 5-2 4 5-2 5 2 4-6 4-6-3-5 1 1-5Z" /><path d="m5 14 6-2 1-7m-1 7 4 9m-4-9 8 1" /></>,
    extras: <><path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></>,
    layers: <><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    fit: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /><circle cx="12" cy="12" r="3" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    location: <><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /><path d="M12 2v4m0 12v4M2 12h4m12 0h4" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
    draw: <><path d="m4 16 12-12 4 4-12 12H4Z" /><path d="m13 7 4 4M4 16l4 4" /></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name] || shapes.pin}</svg>;
}

// Android 1.0.5 hosts the bare domain in its WebView. Its normal external
// link handler opens www in the browser. The site redirects to the canonical
// map, keeping login, location consent and any existing session in the browser.
function androidBrowserLinkAvailable() {
  try {
    const bridge = window.Capacitor;
    return window.top === window && window.location.origin === 'https://jagdlatein.de' &&
      bridge?.getPlatform?.() === 'android' && bridge.isNativePlatform?.() === true;
  } catch { return false; }
}

function extendBounds(bounds, item) {
  return bounds ? { west: Math.min(bounds.west, item.west), south: Math.min(bounds.south, item.south),
    east: Math.max(bounds.east, item.east), north: Math.max(bounds.north, item.north) } : { ...item };
}

function fitEntryMarkers(points, viewport, google, bottomPadding) {
  const inset = 96;
  if (bottomPadding) return fitRevierMapPoints(points, viewport, inset, bottomPadding);
  const view = fitRevierMapPoints(points, viewport, inset);
  if (!view || viewport.height < 300) return view;
  // The wind rose sits beside chat on compact maps, above chat otherwise.
  // Reserve its two weather lines and a marker radius only when a pin overlaps.
  const compact = viewport.height < 600;
  const right = (compact ? Math.min(160, viewport.width / 2 - 8) : 104) + 24;
  const bottom = (google ? 64 : 16) + (compact ? 0 : 60) + 112 + 24;
  const project = createRevierMapProjector(view, viewport);
  const overlaps = points.some(point => {
    const [x, y] = project(point);
    return x <= right && y >= viewport.height - bottom;
  });
  if (!overlaps) return view;
  const reserve = Math.min(bottom - inset, viewport.height - 2 * inset - 32);
  const clear = fitRevierMapPoints(points, { ...viewport, height: viewport.height - reserve }, inset);
  return clear ? panRevierMapView(clear, viewport, 0, -reserve / 2) : view;
}

function LayerToggle({ layer, icon, label, count, checked, disabled, onChange }) {
  return <label className={styles.layerToggle} data-revier-layer={layer}>
    {icon === 'region' ? <Glyph name="region" size={20} /> : <AppIcon name={icon} size={20} />}
    <span data-revier-layer-label="">{label}</span>
    {count != null && <span className={styles.layerCount} data-revier-layer-count="">{count}</span>}
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(layer, event)} />
  </label>;
}

function BoundarySources({ source, inline = false }) {
  if (!source) return null;
  const content = <><p>{getRevierBoundaryDateLabel(source.id, 'Quellstand')} {source.datasetDate}. {source.description}</p><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">Lizenz: {source.license}</a><a href={source.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a>{source.id === KAERNTEN_SOURCE.id && <p data-kaernten-grid-credit="">Umrechnung: Bundesamt für Eich- und Vermessungswesen (BEV), GIS-Grid 2021 · GeoTIFF: OSGeo/PROJ-data. <a href="https://cdn.proj.org/at_bev_README.txt" target="_blank" rel="noopener noreferrer">Originalhinweis</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>}</>;
  return inline ? <div className={styles.sourceDetails} data-revier-boundary-source={source.id}>{content}</div> : <details className={styles.sourceDetails} data-revier-boundary-source={source.id}><summary>Quellen</summary>{content}</details>;
}

// Both marks are local overlays. Keep them out of the provider data layer,
// and rotate against the map, never against an assumed phone heading.
function GpsDirections({ sight, compass, wind, heading, stamp, estimated, style }) {
  const reading = useRevierCompass(compass);
  const bearing = compass ? reading.bearing : sight?.bearing;
  const rotation = angle => (angle - heading + 360) % 360;
  const to = wind && revierCompassPoint(wind.flowBearing);
  const windBelow = wind && Math.cos(rotation(wind.flowBearing) * Math.PI / 180) >= 0;
  const label = wind && `Windprognose am gerundeten GPS-Punkt · ${stamp}${estimated ? ', geschätzt' : ''} · aus ${wind.from} nach ${to} · ${formatRevierWeatherNumber(wind.speedKmh)} km/h`;
  return <div className={styles.gpsDirections} style={style}>
    <svg width="152" height="152" viewBox="-76 -76 152 152">
      {Number.isFinite(bearing) && <g data-revier-gps-sight={compass ? 'auto' : 'manual'} role="img"
        aria-label={`${compass ? 'Ungefähre Handyrichtung' : 'Gewählte Blickrichtung'} ${revierCompassPoint(bearing)} · symbolisches Sichtfeld`}
        transform={`rotate(${rotation(bearing)})`}>
        <path d="M0 0 L-36 -59 A69 69 0 0 1 36 -59 Z" fill="#2595ff" fillOpacity=".32" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
        <path d="M0 0 L-36 -59 A69 69 0 0 1 36 -59 Z" fill="none" stroke="#1167bc" strokeWidth="2" strokeLinejoin="round" />
      </g>}
      {wind && <g data-revier-gps-wind="" role="img" aria-label={label} transform={`rotate(${rotation(wind.flowBearing)})`}>
        <path d="M-6 -19 V-30 M6 -19 V-30 M0 -16 V-46 M-8 -38 L0 -46 L8 -38" stroke="#15352f" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M-6 -19 V-30 M6 -19 V-30 M0 -16 V-46 M-8 -38 L0 -46 L8 -38" stroke="#ffce55" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>}
    </svg>
    {wind && <span aria-hidden="true" style={{ top: windBelow ? 96 : 34 }}>Wind nach {to}</span>}
    {compass && reading.message && <span role="status" data-revier-compass-status="" style={{ top: windBelow ? 119 : 7 }}>{reading.message}</span>}
  </div>;
}

// Session-only map permission. Location is a one-shot action; automatic reuse
// is limited to a permission the device already reports as granted.
// No localStorage, proxy, prefetch,
// offline download, arbitrary provider URL or background tile scan.
export default function RevierMapCanvas({ territory, territories = NO_TERRITORIES, accountKey, scopeKey = '', routePath, autoOpenConfiguredMap = false, showAllAvailableBoundaries = false, autoLocateGranted = false, selectionHeaderHeight = 0, boundaryCatalogue = null, boundaryCatalogueOrigin = null, selectionPreview = false, previewSearch = null, outlineView = null, onResetOutline, onInspectOutline, previewGoogleOnly = false, disabled = false, externalPanelOpen = false, isCurrent = alwaysCurrent, observationSpeciesMatcher, isObservationSpeciesCurrent = alwaysCurrent, isCoordinateCopyCurrent = alwaysCurrent, onDayView, onInspectFacility, onCreateAt, onMoveEntry, onEditFacility, onRemoveFacility, onEditObservation, onRemoveObservation, onSketchBoundary, onInfo, onBoundary, onSelectTerritory, onChooseTerritory, onSessionInvalid }) {
  const panelViewportStyle = useRevierPanelViewport();
  const selectionReserve = typeof selectionHeaderHeight === 'number' && Number.isFinite(selectionHeaderHeight) && selectionHeaderHeight >= 0 && selectionHeaderHeight <= 4096 ? Math.ceil(selectionHeaderHeight) : 0;
  const initialPath = useRef(browserPath());
  const expectedPath = routePath === undefined ? initialPath.current : routePath;
  const identity = useRef(null);
  const boundaryKey = JSON.stringify(territory.boundary ?? null);
  const externalCatalogue = boundaryCatalogue !== null || boundaryCatalogueOrigin !== null;
  const signature = [accountKey, territory.id, territory.country, territory.region, boundaryKey, territories, scopeKey, expectedPath, boundaryCatalogueOrigin, selectionPreview, previewGoogleOnly, externalCatalogue];
  if (!identity.current || signature.some((value, i) => !Object.is(value, identity.current.signature[i]))) identity.current = { signature };
  const origin = identity.current, mounted = useRef(null), parent = useRef(isCurrent), blocked = useRef(disabled), loggedOut = useRef(false);
  const authenticated = useRef(validAccount(accountKey) ? accountKey : null);
  if (validAccount(accountKey) && authenticated.current !== accountKey) { authenticated.current = accountKey; loggedOut.current = false; }
  parent.current = isCurrent; blocked.current = disabled || externalPanelOpen;
  const [state, setState] = useState(() => emptyState(origin)), stateRef = useRef(state); stateRef.current = state;
  const [viewport, setViewport] = useState(() => normalizeRevierMapViewport({ width: 390, height: 640 }));
  const [cullingViewport, setCullingViewport] = useState(() => normalizeRevierMapViewport({ width: 390, height: 640 }));
  const viewportRef = useRef(viewport); viewportRef.current = viewport;
  const [footerHeight, setFooterHeight] = useState(44), [workspaceHeight, setWorkspaceHeight] = useState(null);
  const workspace = useRef(null), frame = useRef(null), footer = useRef(null), drag = useRef(null), operation = useRef(null), dragged = useRef(false), paint = useRef(null), choice = useRef(0), external = useRef(externalPanelOpen);
  const autoOpened = useRef(null), autoLocation = useRef(null);
  if (external.current !== externalPanelOpen) { external.current = externalPanelOpen; choice.current++; }
  const choiceVersion = choice.current;
  const infoHeading = useRef(null), infoSummary = useRef(null), infoWasOpen = useRef(null), placeInput = useRef(null), placeButton = useRef(null), placeWasOpen = useRef(null), weatherButton = useRef(null), boundaryNameInput = useRef(null);
  const visible = state.origin === origin ? state : emptyState(origin);
  const placingIntent = visible.placing ? visible.placingIntent : null;
  const addButton = useRef(null), placementGroup = useRef(null), placementReturn = useRef(null);
  const dayButton = useRef(null);
  const toolRow = useRef(null), moreButton = useRef(null), leaveButton = useRef(null), fieldReturn = useRef(null);
  const mapsButton = useRef(null), layersButton = useRef(null), layersClose = useRef(null), layersReturn = useRef(null);
  const measure = visible.measure;
  const measurement = useMemo(() => measure?.points.length ? { points: measure.points } : null, [measure?.points]);
  const measuredDistance = measure?.points.length === 2 ? getRevierMapDistance(measure.points[0], measure.points[1]) : null;
  const measuredLabel = measuredDistance === null ? '' : formatRevierMapDistance(measuredDistance);
  const sketchOwner = useRef(null), sketchSignature = [origin, disabled, externalPanelOpen];
  if (!sketchOwner.current || sketchSignature.some((value, index) => !Object.is(value, sketchOwner.current.signature[index]))) sketchOwner.current = { signature: sketchSignature };
  const sketchScope = sketchOwner.current;
  const sketch = visible.sketch?.owner === sketchScope ? visible.sketch : null;
  const backgrounds = getRevierMapBackgrounds(territory, !!googleConfiguration).filter(item => !previewGoogleOnly || item.kind === 'google');
  const background = backgrounds.find(item => item.id === visible.background) || backgrounds[0];
  const googleActive = visible.map && background.kind === 'google' && !!googleConfiguration;
  // The measured frame already excludes our footer, for both renderers.
  const cameraDimensions = viewport;
  // Fit for the controls that return when a tool closes. The measured map
  // viewport already excludes the footer. Pins also clear save and GPS feedback.
  const fieldTools = !selectionPreview && typeof onDayView === 'function';
  const lineBottom = fieldTools ? (googleActive ? 144 : 118) : 0;
  const pinBottom = fieldTools ? (googleActive ? 210 : 184) : 0;
  // The private K owner can expire independently of an otherwise identical
  // catalogue prop. Recheck its cheap Brand on every render, before the memo.
  const externalKaerntenData = externalCatalogue && boundaryCatalogue?.data?.source?.id === KAERNTEN_SOURCE.id
    ? normalizeRevierMapBoundaries(boundaryCatalogue.data, { country: territory.country, region: territory.region, accountKey }) : null;
  const externalBoundaries = useMemo(() => {
    if (!externalCatalogue) return null;
    // A region can have several valid, independently selectable sources.
    // Never draw one source under another district or archive's title.
    const matchesChoice = !selectionPreview || !boundaryCatalogue?.data ||
      territory.id === ':region:' + boundaryCatalogue.data.source?.id;
    const owned = matchesChoice && boundaryCatalogueOrigin !== null && boundaryCatalogue?.origin === boundaryCatalogueOrigin;
    const data = owned && boundaryCatalogue?.phase !== 'blocked' && boundaryCatalogue?.data ? boundaryCatalogue.data.source?.id === KAERNTEN_SOURCE.id ? externalKaerntenData : normalizeRevierMapBoundaries(boundaryCatalogue.data, { country: territory.country, region: territory.region, accountKey }) : null;
    const invalid = !owned || boundaryCatalogue?.phase !== 'blocked' && !!boundaryCatalogue?.data && !data;
    return { data, datasets: data ? [data] : [], failures: [], phase: invalid ? 'error' : data ? 'ready' : ['idle', 'loading', 'unavailable', 'error', 'blocked'].includes(boundaryCatalogue?.phase) ? boundaryCatalogue.phase : 'unavailable',
      error: invalid ? 'Die Reviergrenzen konnten nicht vollständig geprüft werden.' : boundaryCatalogue?.error || '' };
  }, [selectionPreview, territory.id, externalKaerntenData, externalCatalogue, boundaryCatalogueOrigin, boundaryCatalogue?.origin, boundaryCatalogue?.data, boundaryCatalogue?.phase, boundaryCatalogue?.error, territory.country, territory.region, accountKey]);
  const outlines = selectionPreview && !territories.length && !externalBoundaries?.data &&
    validOutline(outlineView, territory, accountKey) ? outlineView : null;
  const czechView = selectionPreview && territory.country === 'CZ' && territory.id === ':region:region:CZ:' + territory.region &&
    !territory.boundary && !territory.facilities.length && !territory.observations.length && !territories.length &&
    CZECH_VIEWS.find(item => item.code === territory.region);
  // Plain region previews have no source ID. Keep geometry-backed views
  // tied to the actual dataset, even while it is still loading.
  const regionView = selectionPreview && !externalBoundaries?.data &&
    territory.id === ':region:region:' + territory.country + ':' + territory.region &&
    getRevierRegionView(territory.country, territory.region);
  const previewBounds = useMemo(() => {
    if (outlines) return [outlines.bounds];
    if (regionView) return [regionView];
    if (czechView) return [czechView.bounds];
    if (!selectionPreview || !externalBoundaries?.data) return [];
    if (externalBoundaries.data.source.id === KAERNTEN_SOURCE.id) {
      const box = getKaerntenCameraEnvelope(externalBoundaries.data, { country: territory.country, region: territory.region, accountKey });
      return box ? [box] : [];
    }
    // A complete region can exceed the camera helper's collection limit.
    // Fit its envelope without dropping any of the ready outlines.
    const box = externalBoundaries.data.entries.filter(item => item.status === 'ready')
      .map(item => getRevierBounds(item.boundary)).filter(Boolean).reduce(extendBounds, null);
    return box ? [box] : [];
  }, [regionView, czechView, outlines, selectionPreview, externalBoundaries?.data, territory.country, territory.region, accountKey]);
  const previewFrame = useRef(null);
  if (previewFrame.current?.origin !== origin) previewFrame.current = { origin, bounds: null };
  // Frame a newly loaded region once, before a manual camera action. Reloads
  // retain the initial bounds and cannot pull a chosen camera back.
  if (selectionPreview && !previewFrame.current.bounds && previewBounds.length && visible.view === null && visible.cameraIntent === null) previewFrame.current.bounds = previewBounds;
  const previewFit = useMemo(() => previewBounds.length ? fitRevierMapBounds(previewBounds, cameraDimensions, 72) : null, [previewBounds, cameraDimensions]);
  const initialPreviewFit = previewFrame.current.bounds ? fitRevierMapBounds(previewFrame.current.bounds, cameraDimensions, 72) : null;
  const territoryFit = useMemo(() => !selectionPreview && territory.boundary ? fitRevierMapView(territory.boundary, cameraDimensions, 72, lineBottom) : null, [selectionPreview, territory.boundary, cameraDimensions, lineBottom]);
  const pointFit = useMemo(() => !selectionPreview && !territory.boundary ? fitRevierMapPoints([...territory.facilities, ...territory.observations].map(item => item.position), cameraDimensions, 72, pinBottom) : null, [selectionPreview, territory.boundary, territory.facilities, territory.observations, cameraDimensions, pinBottom]);
  // A search frames the union once. Keep the full catalogue and every
  // overlapping boundary available to the normal map hit test.
  const searchFrame = useMemo(() => {
    if (outlines && previewSearch === outlines) return { keys: null, bounds: outlines.bounds };
    const data = externalBoundaries?.data;
    if (!selectionPreview || !data || !previewSearch || previewSearch.dataset !== boundaryCatalogue?.data ||
        !Array.isArray(previewSearch.ids) || !previewSearch.ids.length || previewSearch.ids.length > data.entries.length) return null;
    const ids = new Set(previewSearch.ids), keys = new Set();
    let bounds = null;
    for (const entry of data.entries) {
      if (entry.status !== 'ready' || !ids.has(entry.id)) continue;
      if (data.source.id === MUENSTER ? !isMuensterOutline(entry) : entry.kind !== 'territory') continue;
      const box = getRevierBounds(entry.boundary);
      if (!box) return null;
      keys.add(`official:${data.source.id}:${entry.id}`);
      bounds = extendBounds(bounds, box);
    }
    return bounds && keys.size === previewSearch.ids.length ? { keys, bounds } : null;
  }, [selectionPreview, previewSearch, outlines, externalBoundaries?.data, boundaryCatalogue?.data]);
  const resultFrame = searchFrame && visible.results === previewSearch ? searchFrame : null;
  const resultKeys = resultFrame && visible.official ? resultFrame.keys : null;
  const resultsFit = resultFrame && fitRevierMapBounds([resultFrame.bounds], cameraDimensions, 72);
  const fit = (selectionPreview ? resultsFit || initialPreviewFit : pointFit || territoryFit) || fitRevierMapOverview(territory.country, cameraDimensions, 48, lineBottom) || { center: [10, 49], zoom: 3 };
  const view = clampRevierMapView(visible.view || fit, cameraDimensions);
  const heading = visible.heading;
  const rotationAvailable = !googleActive || visible.rotationSupported;
  const cameraIdentity = useRef(null), cameraSignature = [origin, outlines, ...view.center, view.zoom, heading, visible.cameraIntent, measure?.ticket, cameraDimensions.width, cameraDimensions.height];
  if (!cameraIdentity.current || cameraSignature.some((value, index) => !Object.is(value, cameraIdentity.current.signature[index]))) cameraIdentity.current = { signature: cameraSignature };
  const cameraToken = cameraIdentity.current;
  const northProject = useMemo(() => createRevierMapProjector(view, viewport), [view.center[0], view.center[1], view.zoom, viewport.width, viewport.height]);
  const project = useMemo(() => heading ? point => rotateRevierMapPixel(northProject(point), viewport, heading) : northProject, [northProject, viewport, heading]);
  const gestureIdentity = useRef(null), gestureSignature = [origin, outlines, visible.backgroundTicket, visible.background, visible.map, visible.cameraIntent, measure?.ticket, viewport, disabled, externalPanelOpen];
  if (!gestureIdentity.current || gestureSignature.some((value, index) => !Object.is(value, gestureIdentity.current.signature[index]))) gestureIdentity.current = { signature: gestureSignature };
  const gestureScope = gestureIdentity.current;
  const parentActive = () => {
    try { return browserPath() === expectedPath && isCurrent() === true && parent.current() === true; } catch { return false; }
  };
  const alive = () => validAccount(accountKey) && parentActive() && mounted.current === origin && identity.current === origin && !loggedOut.current;
  const active = () => alive() && !blocked.current;
  const czech = useRevierCzechLayer({
    origin, camera: cameraToken, enabled: !!czechView && !disabled && !externalPanelOpen, current: active, zoom: view.zoom,
    interactive: !visible.layerPanel && !visible.infoPanel && !visible.placeOpen && !visible.pending && !measure &&
      (visible.map || visible.permissionDismissed), background: visible.backgroundTicket,
  });
  function clearGesture() {
    const current = drag.current; drag.current = null;
    if (!current) return;
    dragged.current = true;
    for (const id of current.points.keys()) {
      try { current.element.releasePointerCapture?.(id); } catch { /* Capture may already be lost. */ }
    }
  }
  function update(transform) {
    if (!active()) return;
    const previous = stateRef.current.origin === origin ? stateRef.current : emptyState(origin);
    const next = { ...transform(previous), origin };
    // The numeric heading can stay zero while Google loses and reacquires
    // its orientation. A direction tap cannot outlive that interval.
    if (next.orientationKnown !== previous.orientationKnown) next.orientationTicket = {};
    if (next.layerPanel !== 'day') next.dayStart = null;
    if (next.pending || next.layerPanel || next.infoPanel || next.placeOpen || next.weatherOpen || next.selected ||
        next.selectedBoundary || next.placing || next.measure || next.sketch || (previous.fieldMode === 'more' && previous.cameraIntent !== next.cameraIntent)) {
      next.fieldMode = null;
    }
    if (previous.trackMark && (previous.cameraIntent !== next.cameraIntent || next.placing || next.layerPanel || next.selected || next.selectedBoundary)) next.trackMark = null;
    if (!next.placing) next.placingIntent = null;
    else if (!previous.placing && !next.placingIntent) next.placingIntent = { ticket: {}, mode: 'facility' };
    if (next.selectedBoundary !== previous.selectedBoundary || next.boundaryTicket !== previous.boundaryTicket) next.boundaryName = null;
    if (['view', 'cameraIntent', 'heading', 'map', 'background', 'layerPanel', 'infoPanel', 'placeOpen', 'weatherOpen', 'placing', 'sketch', 'selected', 'selectedBoundary'].some(key => !Object.is(previous[key], next[key]))) next.boundaryTap = null;
    // A retained panel/marker handler must not discard an in-progress sketch.
    if (previous.sketch?.owner === sketchOwner.current && next.sketch === previous.sketch &&
        ['layerPanel', 'infoPanel', 'placeOpen', 'weatherOpen', 'placing', 'selected', 'selectedBoundary'].some(key => next[key])) return;
    if (next.sketch && next.sketch !== previous.sketch) { next.layerPanel = false; next.infoPanel = false; next.placeOpen = false; next.weatherOpen = false; next.placing = false; next.selected = null; next.selectedBoundary = null; }
    if (next.placeOpen || next.layerPanel || next.infoPanel || next.weatherOpen || next.placing || next.selected || next.selectedBoundary) { next.sketch = null; next.sketchError = ''; }
    if (next.placeOpen && !previous.placeOpen) { next.infoPanel = false; next.layerPanel = false; next.selected = null; next.selectedBoundary = null; next.placing = false; next.weatherOpen = false; }
    else if (['layerPanel', 'infoPanel', 'weatherOpen', 'placing', 'selected', 'selectedBoundary'].some(key => next[key] && !Object.is(previous[key], next[key])) || !next.map) next.placeOpen = false;
    if (next.infoPanel && !previous.infoPanel) { next.layerPanel = false; next.selected = null; next.selectedBoundary = null; next.placing = false; next.weatherOpen = false; }
    else if (next.placeOpen || next.layerPanel || next.selected || next.selectedBoundary || next.placing || next.weatherOpen) next.infoPanel = false;
    if (next.layerPanel || next.selected || next.selectedBoundary || next.placing) next.weatherOpen = false;
    // The measurement ticket retires its callbacks. Closing the ruler must
    // not move the camera back while the map still has a pending pan.
    if (next.layerPanel || next.infoPanel || next.placeOpen || next.weatherOpen || next.selected || next.selectedBoundary || next.placing || next.sketch) next.measure = null;
    if (next.selected !== previous.selected || !next.selected) next.facilityAction = null;
    if (next.pending || ['map', 'background', 'layerPanel', 'infoPanel', 'placeOpen', 'weatherOpen', 'placing', 'placingIntent', 'sketch', 'measure'].some(key => !Object.is(previous[key], next[key]))) clearGesture();
    // Resizing the toolbar must not cancel an in-flight location fix.
    if (previous.fieldMode !== next.fieldMode) {
      next.fieldTicket = {};
      if (previous.fieldMode === 'more' && previous.cameraIntent !== next.cameraIntent &&
          toolRow.current?.contains(toolRow.current.ownerDocument.activeElement)) {
        fieldReturn.current = { origin, mode: null };
      }
    }
    if (['view', 'cameraIntent', 'heading', 'map', 'background', 'backgroundTicket', 'permissionDismissed', 'layerPanel', 'infoPanel', 'placeOpen', 'weatherOpen', 'weatherTarget', 'selected', 'selectedBoundary', 'boundaryTicket', 'boundaryName', 'placing', 'placingIntent', 'sketch', 'measure', 'pending', 'boundaryMatches'].some(key => !Object.is(previous[key], next[key]))) {
      if (next.boundaryMatches === previous.boundaryMatches) next.boundaryMatches = null;
      choice.current++;
      if (next.weatherFocus === previous.weatherFocus) next.weatherFocus = false;
    }
    stateRef.current = next; setState(next);
  }
  // Releasing this job's pending flag is cleanup, including while the parent
  // form owns the panel. It must never unlock a different account or job.
  function finishOperation(job) {
    if (!alive() || operation.current !== job || stateRef.current.origin !== origin) return;
    operation.current = null;
    if (!stateRef.current.pending) return;
    choice.current++;
    const next = { ...stateRef.current, pending: false };
    if (next.boundaryTap?.ticket === job && !next.boundaryTap.error) next.boundaryTap = null;
    stateRef.current = next; setState(next);
  }
  function drawingNow() { return stateRef.current.origin === origin && stateRef.current.sketch?.owner === sketchOwner.current; }
  function measuringNow() { return stateRef.current.origin === origin && !!stateRef.current.measure; }
  function sketchActive(value = sketch) {
    return active() && !!value && sketchOwner.current === sketchScope && value.owner === sketchScope && stateRef.current.origin === origin && stateRef.current.sketch === value;
  }
  function layerAction(panel = 'tools') { return active() && choice.current === choiceVersion && visible.layerPanel === panel && stateRef.current.layerPanel === panel && !stateRef.current.pending && !drawingNow(); }
  function closeLayers() {
    if (!visible.layerPanel || !layerAction(visible.layerPanel)) return;
    layersReturn.current = origin;
    update(previous => ({ ...previous, layerPanel: false }));
  }
  const lastLayerButton = useRef(null);
  function toggleLayers(panel) {
    if (!active() || choice.current !== choiceVersion || drawingNow() || stateRef.current.pending) return;
    if (visible.layerPanel === panel) return closeLayers();
    lastLayerButton.current = panel === 'maps' ? mapsButton : layersButton;
    update(previous => ({ ...previous, layerPanel: panel, selected: null, selectedBoundary: null, placing: false }));
  }
  function openDay(item = null) {
    if (!active() || selectionPreview || externalPanelOpen || choice.current !== choiceVersion ||
        drawingNow() || stateRef.current.pending || operation.current || stateRef.current.placing) return;
    if (item && (!entryActionCurrent('facility', item) || !territory.facilities.includes(item))) return;
    lastLayerButton.current = dayButton;
    update(previous => ({ ...previous, layerPanel: 'day', selected: null, selectedBoundary: null,
      placing: false, dayStart: item ? { section:'checks', itemId:item.id } : {} }));
  }
  function dayCurrent() {
    return !externalPanelOpen && !selectionPreview && layerAction('day') &&
      stateRef.current.dayStart === visible.dayStart;
  }
  function chooseTrackPoint() {
    if (!dayCurrent()) return;
    update(previous => ({ ...previous, layerPanel:false, placing:true, cameraIntent:{},
      placingIntent:{ ticket:{}, mode:'track' }, placeError:false }));
  }
  function showTrack(point) {
    if (!dayCurrent() || !validEntryPosition(point)) return;
    update(previous => ({ ...previous, layerPanel:false, trackMark:[...point], cameraIntent:{},
      view:clampRevierMapView({ center:[...point], zoom:Math.max(16, view.zoom) }, cameraDimensions) }));
  }
  function changeLayer(layer, event) {
    if (!layerAction() || stateRef.current[layer] !== visible[layer]) return;
    const checked = event.target.checked;
    if (typeof checked !== 'boolean' || checked === visible[layer]) return;
    update(previous => ({ ...previous, [layer]: checked, selected: null, selectedBoundary: null }));
  }
  useEffect(() => {
    const restore = layersReturn.current === origin;
    layersReturn.current = null;
    if (!active() || stateRef.current.origin !== origin || stateRef.current.layerPanel !== visible.layerPanel) return;
    if (visible.layerPanel) layersClose.current?.focus({ preventScroll: true });
    else if (restore && document.activeElement === document.body) (fieldTools && lastLayerButton.current !== dayButton ? moreButton : lastLayerButton.current)?.current?.focus({ preventScroll: true });
  }, [origin, visible.layerPanel]);
  function measurementCurrent(value = measure) {
    const state = stateRef.current;
    return active() && !!value && choice.current === choiceVersion && cameraIdentity.current === cameraToken && gestureIdentity.current === gestureScope &&
      state.origin === origin && state.measure === value && !state.pending && !state.placing && !state.sketch &&
      !state.placeOpen && !state.layerPanel && !state.infoPanel && !state.weatherOpen && !state.selected && !state.selectedBoundary;
  }
  function startMeasurement() {
    if (!layerAction() || operation.current || cameraIdentity.current !== cameraToken) return;
    update(previous => ({ ...previous, measure: { ticket: {}, points: Object.freeze([]) },
      layerPanel: false, infoPanel: false, placeOpen: false, weatherOpen: false, placing: false, sketch: null, selected: null, selectedBoundary: null }));
  }
  // A direction belongs to one map fix. The chosen point is neither an entry
  // nor a measurement: only its bearing lives in this map session.
  function setSightMode(mode) {
    const state = stateRef.current;
    if (!layerAction() || operation.current || cameraIdentity.current !== cameraToken ||
        !visible.location || state.location !== visible.location || state.sight !== visible.sight ||
        state.compass !== visible.compass || selectionPreview) return;
    if (mode === 'off') {
      update(previous => ({ ...previous, sight: null, compass: null, layerPanel: false }));
    } else if (roseKnown && visible.orientationTicket === state.orientationTicket && location.status !== 'locating' && !location.error) {
      if (mode === 'auto') {
        const compass = { permission: requestRevierCompass() };
        update(previous => ({ ...previous, sight: null, compass, layerPanel: false }));
        return;
      }
      update(previous => ({ ...previous, layerPanel: false, measure: {
        mode: 'sight', ticket: {}, fix: previous.location, points: Object.freeze([]),
      } }));
    }
  }
  function addMeasurementPoint(position) {
    if (!measurementCurrent() || operation.current || measure.points.length >= 2 || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite) || Math.abs(position[1]) > 85.0511287798066) return;
    const point = Object.freeze([...position]);
    if (getRevierMapDistance(point, point) === null) return;
    if (measure.mode === 'sight') {
      if (!roseKnown || visible.orientationTicket !== stateRef.current.orientationTicket ||
          measure.fix !== stateRef.current.location || location.status === 'locating') return;
      const start = northProject(measure.fix.point), target = northProject(point);
      if (!start || !target || ![...start, ...target].every(Number.isFinite)) return;
      const [x, y] = start, [px, py] = target;
      if (Math.hypot(px - x, py - y) < 12) {
        update(previous => ({ ...previous, measure: { ...measure, near: true, ambiguousView: null } }));
        return;
      }
      const bearing = (Math.atan2(px - x, y - py) * 180 / Math.PI + 360) % 360;
      update(previous => ({ ...previous, measure: null, compass: null, sight: { bearing, fix: measure.fix } }));
      return;
    }
    update(previous => ({ ...previous, measure: { ticket: measure.ticket, points: Object.freeze([...measure.points, point]) } }));
  }
  function changeMeasurementTarget() {
    if (!measurementCurrent() || operation.current || measure.points.length !== 2) return;
    update(previous => ({ ...previous, measure: { ticket: {}, points: Object.freeze([measure.points[0]]) } }));
  }
  function resetMeasurement() {
    if (!measurementCurrent() || operation.current) return;
    update(previous => ({ ...previous, measure: { ticket: {}, points: Object.freeze([]) } }));
  }
  function endMeasurement() {
    if (!measurementCurrent() || operation.current) return;
    update(previous => ({ ...previous, measure: null }));
  }
  function startSketch() {
    if (selectionPreview) return;
    if (!active() || sketchOwner.current !== sketchScope || operation.current || stateRef.current.pending || choice.current !== choiceVersion || typeof onSketchBoundary !== 'function') return;
    update(previous => ({ ...previous, sketch: { owner: sketchScope, points: Object.freeze([]) }, sketchError: '', permissionDismissed: true, layerPanel: false, infoPanel: false, placeOpen: false, weatherOpen: false, placing: false, selected: null, selectedBoundary: null }));
  }
  function addSketchPoint(point) {
    if (!sketchActive() || operation.current || stateRef.current.pending || cameraIdentity.current !== cameraToken) return;
    try { const points = appendRevierSketchPoint(sketch.points, point); update(previous => ({ ...previous, sketch: { owner: sketchScope, points }, sketchError: '' })); }
    catch (problem) { if (sketchActive()) update(previous => ({ ...previous, sketchError: problem.message })); }
  }
  function undoSketch() {
    if (!sketchActive() || operation.current || stateRef.current.pending) return;
    const points = undoRevierSketchPoint(sketch.points);
    update(previous => ({ ...previous, sketch: { owner: sketchScope, points }, sketchError: '' }));
  }
  function cancelSketch() {
    if (!sketchActive() || operation.current || stateRef.current.pending) return;
    update(previous => ({ ...previous, sketch: null, sketchError: '' }));
  }
  async function previewSketch() {
    if (!sketchActive() || operation.current || stateRef.current.pending || typeof onSketchBoundary !== 'function') return;
    let boundary;
    try { boundary = finishRevierBoundarySketch(sketch.points); }
    catch (problem) { if (sketchActive()) update(previous => ({ ...previous, sketchError: problem.message })); return; }
    const job = {}; operation.current = job;
    update(previous => ({ ...previous, pending: true, sketchError: '' }));
    try {
      const accepted = await onSketchBoundary(boundary);
      if (!sketchActive() || operation.current !== job) return;
      update(previous => ({ ...previous, sketch: accepted === true ? null : previous.sketch, sketchError: accepted === true ? '' : 'Die Vorschau konnte nicht geöffnet werden. Bitte erneut versuchen.' }));
    } catch { if (sketchActive() && operation.current === job) update(previous => ({ ...previous, sketchError: 'Die Vorschau konnte nicht geöffnet werden. Bitte erneut versuchen.' })); }
    finally { finishOperation(job); }
  }
  useEffect(() => {
    mounted.current = origin; clearGesture(); operation.current = null;
    const logout = () => { if (mounted.current !== origin || identity.current !== origin) return; loggedOut.current = true; clearGesture(); operation.current = null; const next = emptyState(null); stateRef.current = next; setState(next); };
    window.addEventListener('jagdlatein-logout', logout);
    return () => { if (mounted.current === origin) mounted.current = null; clearGesture(); operation.current = null; window.removeEventListener('jagdlatein-logout', logout); };
  }, [origin]);
  useEffect(() => {
    if (autoOpenConfiguredMap !== true || !googleConfiguration || !active() || autoOpened.current === origin || operation.current || (stateRef.current.origin === origin && stateRef.current.pending)) return;
    // Opening the authenticated Revierkarte requests its configured Google map.
    // Other embeddings/providers still require their explicit load action.
    // A deliberate background choice or dismissal is never undone on rerender.
    if (stateRef.current.origin === origin && (stateRef.current.map || stateRef.current.permissionDismissed)) { autoOpened.current = origin; return; }
    const configured = backgrounds.find(item => item.id === 'google-hybrid');
    if (configured && loadBackground(configured)) autoOpened.current = origin;
  }, [origin, autoOpenConfiguredMap, disabled, externalPanelOpen, isCurrent, visible.pending, choiceVersion]);
  const lastResults = useRef(null);
  useEffect(() => {
    if (!searchFrame || lastResults.current === previewSearch || !active() || externalPanelOpen || operation.current ||
        stateRef.current.pending || stateRef.current.origin !== origin) return;
    lastResults.current = previewSearch;
    clearGesture();
    update(previous => ({ ...previous, results: previewSearch, view: null, cameraIntent: {}, heading: 0,
      official: true, tileError: false, selected: null, selectedBoundary: null, infoPanel: false, placing: false,
      placeOpen: false, layerPanel: false, measure: null, boundaryName: null }));
  }, [previewSearch, searchFrame, origin, externalPanelOpen]);
  useEffect(() => { if (disabled) clearGesture(); }, [disabled]);
  useEffect(() => {
    const restore = placementReturn.current === origin;
    placementReturn.current = null;
    if ((!visible.placing && !restore) || !active() || stateRef.current.origin !== origin || stateRef.current.placing !== visible.placing) return;
    if (visible.placing && placingIntent?.mode === 'move') frame.current?.focus({ preventScroll: true });
    else if (visible.placing) placementGroup.current?.querySelector('button[aria-pressed="true"]')?.focus({ preventScroll: true });
    else if (restore && document.activeElement === document.body) addButton.current?.focus({ preventScroll: true });
  }, [origin, visible.placing]);
  useEffect(() => {
    if (!externalPanelOpen || !alive()) return;
    clearGesture();
    const next = { ...stateRef.current, layerPanel: false, infoPanel: false, placeOpen: false, weatherOpen: false, selected: null, selectedBoundary: null, boundaryName: null, placing: false, measure: null };
    stateRef.current = next; setState(next);
  }, [externalPanelOpen, origin]);
  useEffect(() => { clearGesture(); }, [viewport.width, viewport.height]);
  useEffect(() => {
    const previous = infoWasOpen.current; infoWasOpen.current = { origin, open: visible.infoPanel && !externalPanelOpen };
    if (!active() || choice.current !== choiceVersion) return;
    if (visible.infoPanel) infoHeading.current?.focus({ preventScroll: true });
    else if (previous?.origin === origin && previous.open && !visible.placeOpen && !visible.layerPanel && !visible.weatherOpen && !visible.selected && !visible.selectedBoundary && !visible.placing) infoSummary.current?.focus({ preventScroll: true });
  }, [origin, visible.infoPanel, externalPanelOpen]);
  // Register the owner's mount effect before the layer's automatic request.
  const ownOfficial = useRevierMapBoundaries({ territory, accountKey, origin, routePath: expectedPath, allAvailable: showAllAvailableBoundaries, enabled: !selectionPreview && !externalCatalogue && !disabled && visible.official, isCurrent: alive, onSessionInvalid });
  const official = externalCatalogue ? { ...externalBoundaries, reload: () => active() && boundaryCatalogue?.origin === boundaryCatalogueOrigin && typeof boundaryCatalogue?.reload === 'function' ? boundaryCatalogue.reload() : false } : ownOfficial;
  const weather = useRevierWeather({ territory, accountKey, target: visible.weatherTarget, scopeKey: origin, routePath: expectedPath, disabled: selectionPreview || disabled || visible.pending, allowAutomatic: !selectionPreview, defaultAutomatic: !selectionPreview, isCurrent: alive, onSessionInvalid });
  const weatherRef = useRef(weather); weatherRef.current = weather;
  const location = useRevierMapLocation({ accountKey, scopeKey: origin, routePath: expectedPath, disabled: selectionPreview || disabled || externalPanelOpen || visible.pending || visible.placeOpen,
    hideError: !!(visible.layerPanel || visible.weatherOpen || visible.infoPanel || visible.selected || visible.selectedBoundary),
    isCurrent: () => active() && choice.current === choiceVersion,
    onPosition: (result, intent) => {
      if (!active() || choice.current !== choiceVersion) return;
      const [lon, lat] = result.point;
      const point = intent === 'map-weather' && weatherRef.current.automaticCurrent()
        ? normalizeRevierWeatherPoint({ lat, lon }) : null;
      clearGesture();
      update(previous => ({
        ...previous, location: result, sight: null, mapWeatherFix: point ? result : null,
        measure: previous.measure?.mode === 'sight' ? null : previous.measure,
        view: clampRevierMapView({ center: result.point, zoom: 16 }, cameraDimensions), cameraIntent: {}, tileError: false,
        ...(point ? { weatherTarget: { kind: 'gps', point, measuredAt: result.measuredAt, automaticOnly: true }, hourChoice: null, weatherFocus: false } : {}),
      }));
    },
  });
  useEffect(() => { if (location.status === 'locating' && active()) location.cancel(); }, [choiceVersion]);
  const locationRef = useRef(location); locationRef.current = location;
  const locationHint = weather.automatic
    ? 'Standort einmalig anzeigen und Wetter am gerundeten GPS-Punkt über MET Norway aktualisieren'
    : 'Mein Standort · einmalig bestimmen, nicht speichern';
  function locateOnMap() {
    if (!active() || choice.current !== choiceVersion || stateRef.current.placeOpen || location.status === 'locating') return;
    if (autoLocation.current) autoLocation.current.live = false;
    autoLocation.current = { origin, choice: choice.current, live: false, finished: true };
    const withWeather = weather.automatic && weatherRef.current.automaticCurrent();
    location.request(withWeather ? 'map-weather' : 'map');
  }
  useEffect(() => {
    // Reuse an existing device permission only. A new permission remains an
    // explicit location-button action, never a background/watch request.
    if (selectionPreview || autoLocateGranted !== true || !googleActive || !active() || disabled || externalPanelOpen || visible.pending || visible.location || autoLocation.current?.origin === origin || !locationRef.current.canRequest()) return;
    const ticket = { origin, choice: choice.current, live: true, finished: false };
    autoLocation.current = ticket;
    const current = () => ticket.live && autoLocation.current === ticket && active() && choice.current === ticket.choice && !stateRef.current.placeOpen;
    try {
      if (typeof navigator.permissions?.query === 'function') Promise.resolve(navigator.permissions.query({ name: 'geolocation' })).then(permission => {
        if (!current()) return;
        ticket.finished = true;
        if (permission?.state === 'granted' && locationRef.current.canRequest()) locationRef.current.request();
      }).catch(() => { if (current()) ticket.finished = true; });
      else ticket.finished = true;
    } catch { ticket.finished = true; }
    return () => {
      ticket.live = false;
      // A newer panel/save/provider intent consumes this owner's initial probe.
      // Only a real owner cleanup (including StrictMode's remount) may retry it.
      if (autoLocation.current === ticket && !ticket.finished && mounted.current !== origin) autoLocation.current = null;
    };
  }, [origin, autoLocateGranted, googleActive, disabled, externalPanelOpen, visible.pending]);
  const placeSearch = useRevierPlaceSearch({ accountKey, scopeKey: origin, routePath: expectedPath, country: territory.country,
    disabled: disabled || externalPanelOpen || visible.pending || !visible.placeOpen || !googleActive,
    isCurrent: () => active() && stateRef.current.origin === origin && stateRef.current.placeOpen && choice.current === choiceVersion,
    onChoose: result => {
      if (!active() || choice.current !== choiceVersion || !stateRef.current.placeOpen) return;
      const next = result.viewport ? fitRevierMapBounds([result.viewport], cameraDimensions, 52, lineBottom) : null;
      clearGesture();
      update(previous => ({ ...previous, placeOpen: false, view: next || clampRevierMapView({ center: result.point, zoom: 13 }, cameraDimensions), cameraIntent: {}, tileError: false }));
    },
  });
  function closePlaceSearch() { if (active() && choice.current === choiceVersion && stateRef.current.placeOpen && placeSearch.cancel() !== false) update(previous => ({ ...previous, placeOpen: false })); }
  function togglePlaceSearch(fromLocationError = false) {
    const current = stateRef.current;
    if (!active() || drawingNow() || choice.current !== choiceVersion || current.pending || !current.map || !googleActive || current.background !== background.id) return;
    if (fromLocationError && !location.dismissError()) return;
    if (current.placeOpen) closePlaceSearch();
    else update(previous => ({ ...previous, placeOpen: true }));
  }
  useEffect(() => {
    const previous = placeWasOpen.current; placeWasOpen.current = { origin, open: visible.placeOpen && !externalPanelOpen };
    if (!active() || choice.current !== choiceVersion) return;
    if (visible.placeOpen) placeInput.current?.focus({ preventScroll: true });
    else if (previous?.origin === origin && previous.open && !visible.layerPanel && !visible.infoPanel && !visible.weatherOpen && !visible.selected && !visible.selectedBoundary && !visible.placing) (fieldTools ? moreButton : placeButton).current?.focus({ preventScroll: true });
  }, [origin, visible.placeOpen, externalPanelOpen]);
  const locationPosition = visible.location ? project(visible.location.point) : null;
  const locationPositionVisible = locationPosition && locationPosition[0] >= 14 && locationPosition[0] <= viewport.width - 14 && locationPosition[1] >= 14 && locationPosition[1] <= viewport.height - 14;
  // Each explicit choice owns its reset action, including A → B → A in one panel.
  const pickedHour = getRevierMapHour(weather.data, visible.hourChoice?.time);
  const weatherEntry = pickedHour || weather.data?.entries[0] || null;
  const estimate = weatherEntry?.estimated ? '≈' : '';
  const weatherStamp = weatherEntry && revierWeatherTime(weatherEntry.time, !!pickedHour);
  const wind = getRevierWindDisplay(weatherEntry);
  const weatherSymbol = weatherEntry && (weatherEntry.period?.symbol ?? weatherEntry.symbol ?? weather.data.daySamples?.find(([stamp]) => stamp === weatherEntry.time)?.[3]);
  const weatherKind = visible.weatherTarget?.kind || 'area';
  const weatherLabel = weatherKind === 'gps' ? 'GPS-Punkt' : weatherKind === 'center' ? 'Kartenpunkt' : 'Revier';
  const weatherDescription = weatherEntry
    ? `Prognose ${weatherStamp}${estimate ? ', geschätzt' : ''}: ${formatRevierWeatherNumber(weatherEntry.temperature)} Grad, Wind ${wind ? formatRevierWeatherNumber(wind.speedKmh) : '–'} Kilometer pro Stunde${wind?.from ? ` aus ${wind.from}` : ''}. Modellpunkt, keine Live-Messung.${weather.phase === 'loading' ? ' Prognose wird aktualisiert.' : weather.error ? ` ${weather.error}` : ''}${weather.automatic ? ' Automatische Aktualisierung aktiv.' : ''}`
    : weather.phase === 'loading' ? 'Wetterprognose wird geladen.' : weather.error || (weather.point ? 'Wetterprognose öffnen.' : 'Für die Wetterprognose fehlt die Reviergrenze.');
  // A forecast is not a saved map entry. Only locate it on explicit request.
  const weatherFocus = visible.weatherFocus;
  const showWeatherPoint = weatherFocus && weatherFocus.revision === weather.forecastRevision && !disabled && !externalPanelOpen;
  useEffect(() => {
    if (!weatherFocus) return;
    const clear = () => {
      if (!alive() || stateRef.current.weatherFocus !== weatherFocus) return;
      const next = { ...stateRef.current, weatherFocus: false };
      stateRef.current = next;
      setState(next);
    };
    if (!showWeatherPoint) { clear(); return; }
    const timer = window.setTimeout(clear, 6000);
    return () => window.clearTimeout(timer);
  }, [origin, weatherFocus, showWeatherPoint]);
  const weatherMarker = useMemo(() => visible.fieldMode !== 'focus' && showWeatherPoint && weatherEntry && weather.point && wind ? { point: [weather.point.lon, weather.point.lat], flowBearing: wind.flowBearing } : null,
    [visible.fieldMode, showWeatherPoint, weatherEntry?.time, weather.point?.lon, weather.point?.lat, wind?.flowBearing]);
  const weatherPosition = weatherMarker && !googleActive ? northProject(weatherMarker.point) : null;
  const weatherScreenPosition = weatherPosition && rotateRevierMapPixel(weatherPosition, viewport, heading);
  const weatherPositionVisible = weatherScreenPosition && weatherScreenPosition[0] >= 42 && weatherScreenPosition[0] <= viewport.width - 42 && weatherScreenPosition[1] >= 32 && weatherScreenPosition[1] <= viewport.height - 44;
  const weatherAction = () => active() && stateRef.current.origin === origin && stateRef.current.weatherOpen && choice.current === choiceVersion;
  const weatherPoints = {
    area: weather.areaPoint,
    center: normalizeRevierWeatherPoint({ lat: view.center[1], lon: view.center[0] }),
  };
  // The separate weather picker always asks for its own fresh fix, even
  // when a map marker exists or automatic weather is off.
  const weatherGpsScope = useMemo(() => ({}), [origin, visible.weatherOpen ? choiceVersion : null]);
  const weatherPointEnabled = !selectionPreview && visible.weatherOpen && !disabled && !externalPanelOpen &&
    !visible.pending && weather.automaticAvailable && weather.phase !== 'blocked';
  const weatherGps = useRevierMapLocation({
    accountKey, scopeKey: weatherGpsScope, routePath: expectedPath, fresh: true, disabled: !weatherPointEnabled,
    isCurrent: weatherAction,
    positionError: ({ point: [lon, lat] }) => normalizeRevierWeatherPoint({ lat, lon }) ? '' : 'Dieser Standort liegt ausserhalb der Wetterkarte. Wähle dein Revier oder die Kartenmitte.',
    onPosition: ({ point: [lon, lat], measuredAt }) => {
      if (!weatherPointEnabled || !weatherAction()) return;
      const point = normalizeRevierWeatherPoint({ lat, lon });
      if (!point) return;
      const weatherTarget = { kind: 'gps', point, measuredAt };
      update(previous => ({ ...previous, weatherTarget, hourChoice: null, weatherFocus: false }));
    },
  });
  function selectWeatherPoint(kind) {
    if (!weatherAction() || !weatherPointEnabled || stateRef.current.pending || weatherRef.current.phase === 'blocked') return;
    if (kind === 'gps') { weatherGps.request(); return; }
    if (!Object.hasOwn(weatherPoints, kind) || !weatherPoints[kind]) return;
    const point = weatherPoints[kind];
    if (kind === weatherKind && point.lat === weather.point?.lat && point.lon === weather.point?.lon) {
      // Re-selecting the current point also withdraws an outstanding GPS
      // choice, even before its pending state has finished rendering.
      choice.current++;
      update(previous => previous);
      return;
    }
    const weatherTarget = { kind, point, measuredAt: null };
    update(previous => ({ ...previous, weatherTarget, hourChoice: null, weatherFocus: false }));
  }
  function showHourOnMap(time) {
    const current = weatherRef.current;
    if (!weatherAction() || !weatherPointEnabled || stateRef.current.pending || !weather.forecastRevision ||
        current.forecastRevision !== weather.forecastRevision || !getRevierMapHour(current.data, time)) return;
    // Choosing a time changes only the readout. Centre and zoom belong to
    // the separate, explicit "Prognosepunkt ... zeigen" action.
    update(previous => ({ ...previous, hourChoice: { time }, weatherOpen: false, weatherFocus: false }));
  }
  // The clock can advance the first hour even without a new provider response.
  function sameFirstHour() {
    const latest = weatherRef.current;
    return latest.forecastRevision === weather.forecastRevision &&
      latest.data?.entries[0]?.time === weather.data?.entries[0]?.time;
  }
  function returnToFirstHour() {
    if (!weatherAction() || !weatherPointEnabled || stateRef.current.pending ||
        stateRef.current.hourChoice !== visible.hourChoice || !pickedHour || !sameFirstHour()) return false;
    // Follow the forecast again as hours expire, without pinning a timestamp.
    update(previous => ({ ...previous, hourChoice: null }));
    return true;
  }
  function openWeather(source) {
    if (selectionPreview) return;
    if (!active() || drawingNow() || stateRef.current.pending || choice.current !== choiceVersion) return;
    const fromDay = source === 'day';
    if (fromDay && (!dayCurrent() || !sameFirstHour())) return;
    update(previous => ({ ...previous, weatherOpen: true, weatherFocus: false,
      hourChoice: fromDay ? null : previous.hourChoice,
      permissionDismissed: true, layerPanel: false, selected: null, selectedBoundary: null, placing: false }));
  }
  useEffect(() => {
    let measuring = true, animation = null;
    const measure = () => {
      if (!measuring || !alive()) return;
      if (window.visualViewport && window.visualViewport.scale !== 1) return;
      const dock = document.querySelector('[data-revier-navigation]')?.getBoundingClientRect(), area = workspace.current?.getBoundingClientRect();
      const previewBox = selectionPreview ? workspace.current?.parentElement?.getBoundingClientRect() : null;
      if (selectionPreview && previewBox && previewBox.height > 0 && previewBox.width > 0) {
        const height = Math.floor(previewBox.height);
        setWorkspaceHeight(previous => previous === height ? previous : height);
      } else if (!selectionPreview && dock && area && dock.height > 0 && dock.top > area.top && dock.top <= window.innerHeight) {
        const visual = window.visualViewport;
        const visualEnd = Number.isFinite(visual?.height) && visual.height > 0 && Number.isFinite(visual.offsetTop) && visual.offsetTop >= 0 ? visual.offsetTop + visual.height : null;
        // Navigation may commit later in the same keyboard event. Reserve its
        // measured height immediately, then read its final position next frame.
        const dockTop = visualEnd === null ? dock.top : Math.min(dock.top, visualEnd - dock.height);
        const height = Math.max(0, Math.floor(dockTop - area.top));
        setWorkspaceHeight(previous => previous === height ? previous : height);
      }
      const box = frame.current?.getBoundingClientRect();
      if (!box || box.width < 1 || box.height < 1) return;
      const next = normalizeRevierMapViewport({ width: box.width, height: box.height });
      // The copyright row must not decide whether its own source survives
      // culling. Measure one conservative frame independent of row height.
      // CSS clipping and geographic projection still use the actual canvas.
      const appliedFooter = Number.parseFloat(workspace.current?.style.getPropertyValue('--map-attribution-height'));
      const outerHeight = Number.isFinite(area?.height) && area.height > 44 ? area.height : box.height + (Number.isFinite(appliedFooter) ? appliedFooter : 44);
      const culling = normalizeRevierMapViewport({ width: box.width, height: Math.max(box.height, outerHeight - 44) });
      if (viewportRef.current.width !== next.width || viewportRef.current.height !== next.height) clearGesture();
      setViewport(previous => previous.width === next.width && previous.height === next.height ? previous : next);
      setCullingViewport(previous => previous.width === culling.width && previous.height === culling.height ? previous : culling);
      const height = footer.current?.getBoundingClientRect().height;
      if (Number.isFinite(height) && height > 0) setFooterHeight(Math.ceil(height));
    };
    const schedule = () => {
      if (!measuring || !alive()) return;
      measure();
      if (animation === null && typeof window.requestAnimationFrame === 'function') animation = window.requestAnimationFrame(() => { if (!measuring || !alive()) return; animation = null; measure(); });
    };
    schedule();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    if (frame.current) observer?.observe(frame.current);
    if (footer.current) observer?.observe(footer.current);
    if (selectionPreview && workspace.current?.parentElement) observer?.observe(workspace.current.parentElement);
    const dock = document.querySelector('[data-revier-navigation]'); if (dock) observer?.observe(dock);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    return () => { measuring = false; if (animation !== null) window.cancelAnimationFrame?.(animation); observer?.disconnect(); window.removeEventListener('resize', schedule); window.visualViewport?.removeEventListener('resize', schedule); window.visualViewport?.removeEventListener('scroll', schedule); };
  }, [origin, disabled]);
  const tiles = visible.map && !googleActive ? getVisibleRevierTiles(view, viewport, heading) : [];
  const paintKey = JSON.stringify([background.id, view, viewport, heading]); paint.current = { origin, key: paintKey };
  const tileImages = (tiles || []).map(tile => ({ ...tile, href: getRevierMapTileUrl(background.id, tile) })).filter(tile => tile.href);
  const ownLines = useMemo(() => (!selectionPreview && Array.isArray(territories) && territories.length <= 10 ? territories : []).filter(item => item.id !== territory.id && item.boundary).map(item => ({ ...item, key: `own:${item.id}`, own: true, bounds: getRevierBounds(item.boundary) })).filter(item => item.bounds), [selectionPreview, territories, territory.id]);
  const officialDatasets = useMemo(() => Array.isArray(official.datasets) ? official.datasets : official.data ? [official.data] : [], [official.datasets, official.data]);
  const officialDatasetsRef = useRef(officialDatasets); officialDatasetsRef.current = officialDatasets;
  // A regional overview contains only the validated catalogue for the current
  // jurisdiction. Other saved private territories never widen this target.
  const regionalDatasets = useMemo(() => officialDatasets.filter(data => data.source.country === territory.country && data.source.region === territory.region), [officialDatasets, territory.country, territory.region]);
  const regionalFit = useMemo(() => {
    const bounds = [];
    for (const data of regionalDatasets) {
      if (data.source.id === KAERNTEN_SOURCE.id) {
        const box = getKaerntenCameraEnvelope(data, { country: territory.country, region: territory.region, accountKey });
        if (!box) return null;
        bounds.push(box);
      } else bounds.push(...data.entries.filter(item => item.status === 'ready').map(item => getRevierBounds(item.boundary)).filter(Boolean));
    }
    return bounds.length ? fitRevierMapBounds(bounds, cameraDimensions, 72, lineBottom) : null;
  }, [regionalDatasets, cameraDimensions, lineBottom, territory.country, territory.region, accountKey]);
  const regionalFrame = useRef(null); regionalFrame.current = { origin, datasets: regionalDatasets, fit: regionalFit, phase: official.phase };
  function showRegion() {
    const current = stateRef.current.origin === origin ? stateRef.current : visible, latest = regionalFrame.current;
    if (!active() || operation.current || choice.current !== choiceVersion || cameraIdentity.current !== cameraToken ||
        latest?.origin !== origin || latest.datasets !== regionalDatasets || latest.fit !== regionalFit || latest.phase !== 'ready' ||
        !regionalFit || !current.official || current.pending || current.placing || current.sketch || current.measure ||
        current.layerPanel || current.infoPanel || current.placeOpen || current.weatherOpen || current.selected || current.selectedBoundary) return;
    clearGesture();
    update(previous => ({ ...previous, view: regionalFit, cameraIntent: {}, heading: 0, tileError: false, selected: null, selectedBoundary: null }));
  }
  const boundaryActions = useRef(null); boundaryActions.current = { onSelectTerritory, onChooseTerritory };
  const areaLabel = useMemo(() => selectionPreview || externalPanelOpen || !(visible.layerPanel || visible.infoPanel) ? null : formatRevierMapArea(getRevierMapArea(territory.boundary)), [territory.boundary, boundaryKey, selectionPreview, externalPanelOpen, visible.layerPanel, visible.infoPanel]);
  const hasStGallen = officialDatasets.some(data => data.source.id === 'ch-sg-jagdreviere-20240819');
  const frSectors = officialDatasets.find(data => data.source.id === FREIBURG)?.completeness;
  // The preview is mounted while its catalogue is still loading. Keep a
  // dated label even if the request fails, and count only verified shapes.
  const hernePreview = selectionPreview && territory.id === `:region:${HERNE}`;
  const herneCount = officialDatasets.find(data => data.source.id === HERNE)?.completeness.referenceAreas || 0;
  const muensterPreview = selectionPreview && territory.id === `:region:${MUENSTER}`;
  const muensterCount = officialDatasets.find(data => data.source.id === MUENSTER)?.completeness.referenceAreas || 0;
  const archivePreview = selectionPreview && territory.id === `:region:${MOENCHENGLADBACH_ARCHIVE}`;
  const historicalDistricts = officialDatasets.find(data => data.source.id === MOENCHENGLADBACH_ARCHIVE)?.completeness.referenceAreas || 0;
  const zugDistricts = officialDatasets.find(data => data.source.id === ZUG)?.completeness.referenceAreas || 0;
  const hasNeighbour = officialDatasets.some(data => [KLEVE, VIERSEN].includes(data.source.id));
  const hasOnlyDistricts = (selectionPreview && (territory.id === `:region:${STEINFURT}` || territory.id === `:region:${NIENBURG}` || territory.id === `:region:${ESSEN}`)) ||
    (officialDatasets.length > 0 && officialDatasets.every(data => [ESSEN, NIENBURG, STEINFURT, KREFELD, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS, AMMERLAND_BOUNDARY_SOURCE_ID].includes(data.source.id)));
  const forestCount = officialDatasets.find(data => data.source.id === OSTERHOLZ)?.completeness.referenceAreas || 0;
  const hasApetlon = officialDatasets.some(data => data.source.id === BURGENLAND);
  const zhCounts = officialDatasets.find(data => data.source.id === ZURICH)?.completeness;
  const zhPreview = selectionPreview && territory.id === `:region:${ZURICH}`;
  const hasChemnitz = officialDatasets.some(data => data.source.id === CHEMNITZ_BOUNDARY_SOURCE_ID);
  const hasBern = officialDatasets.some(data => data.source.id === BERN_BOUNDARY_SOURCE_ID);
  const hasKaernten = officialDatasets.some(data => data.source.id === KAERNTEN_SOURCE.id);
  const gehege = officialDatasets.filter(data => data.source.id === KAERNTEN_SOURCE.id).reduce((count, data) => count + data.completeness.referenceAreas, 0);
  const wildraeume = officialDatasets.filter(data => data.source.id === BERN_BOUNDARY_SOURCE_ID).reduce((count, data) => count + data.completeness.referenceAreas, 0);
  const referenceAreas = officialDatasets.filter(data => [CHEMNITZ_BOUNDARY_SOURCE_ID, BURGENLAND, KLEVE, VIERSEN].includes(data.source.id)).reduce((count, data) => count + data.completeness.referenceAreas, 0);
  const officialLines = useMemo(() => officialDatasets.flatMap(data => data.entries).filter(item => item.status === 'ready').map(item => ({ ...item, key: `official:${item.boundarySource.sourceId}:${item.id}`, bounds: getRevierBounds(item.boundary) })).filter(item => item.bounds), [officialDatasets]);
  const officialCounts = officialDatasets.reduce((counts, data) => { for (const key of ['territories', 'protectedAreas', 'ready', 'unsupported', 'featureCount']) counts[key] += data.completeness[key]; return counts; }, { territories: 0, protectedAreas: 0, ready: 0, unsupported: 0, featureCount: 0 });
  const sourceCount = officialDatasets.length === 1 ? '1 Quelle' : `${officialDatasets.length} Quellen`;
  const otherAreaCount = `${officialCounts.protectedAreas} ${hasStGallen ? 'weitere Gebietsobjekte' : 'gesonderte Schutzflächen'}`;
  const referenceLegend = hernePreview || muensterPreview || archivePreview || officialDatasets.length > 0 && officialCounts.territories === 0 &&
    officialCounts.protectedAreas === 0 && officialDatasets.every(data => data.source.id === BERN_BOUNDARY_SOURCE_ID ||
      data.source.id === ZUG || data.source.id === FREIBURG || data.source.id === HERNE || data.source.id === MUENSTER || data.source.id === MOENCHENGLADBACH_ARCHIVE);
  const showProtected = officialCounts.protectedAreas > 0 || !(zhCounts || zhPreview || hasApetlon || hasChemnitz || hasBern || hasKaernten || hernePreview || herneCount || muensterPreview || muensterCount || archivePreview || historicalDistricts || zugDistricts || frSectors || hasNeighbour || hasOnlyDistricts || forestCount);
  const areaCount = [herneCount ? `${herneCount} Umrisse in Herne · nur zur Orientierung` : '', muensterCount ? `${muensterCount} Umrisse · nur zur Orientierung` : '', zhCounts?.referenceAreas ? `${zhCounts.referenceAreas} ohne Jagdbezirk · nur zur Orientierung` : '', historicalDistricts ? `${historicalDistricts} historische Jagdbezirke · März 2004` : '', frSectors ? `${frSectors.ready} von ${frSectors.referenceAreas} Wildsektoren · nur zur Orientierung` : '', forestCount ? `${forestCount} Staatsforste · nur zur Orientierung` : '', zugDistricts ? `${zugDistricts} Jagdbezirke · nur zur Orientierung` : '', hasBern ? `${wildraeume} ${wildraeume === 1 ? 'Wildraum' : 'Wildräume'}` : '', hasChemnitz || hasApetlon || hasNeighbour ? `${referenceAreas} ${referenceAreas === 1 ? 'Referenzfläche' : 'Referenzflächen'}` : '', hasKaernten ? `${gehege} Gehege · Referenzobjekte ohne Revierübernahme` : '', showProtected ? otherAreaCount : ''].filter(Boolean).join(' · ');
  const territoryCount = (herneCount || muensterCount || historicalDistricts || hasBern || zugDistricts || frSectors) && officialDatasets.length === 1 ? '' : `${officialCounts.territories} ${hasChemnitz && officialDatasets.length === 1 ? 'Jagdbezirksflächen' : 'Grenzobjekte'}${areaCount ? ' · ' : ''}`;
  const shownLines = useMemo(() => [...(visible.official ? officialLines : []), ...(visible.others ? ownLines : [])], [visible.official, visible.others, officialLines, ownLines]);
  const legendGroups = useMemo(() => {
    if (!visible.infoPanel || externalPanelOpen) return [];
    const groups = new Map();
    for (const item of shownLines) {
      const source = item.own ? null : getRevierBoundarySourceById(item.boundarySource?.sourceId);
      const key = item.own ? 'own' : source?.id;
      if (!key) continue;
      if (!groups.has(key)) {
        const profile = source && getExamProfileDetails(source);
        groups.set(key, { key, rank: item.own ? 0 : source.country === territory.country && source.region === territory.region ? 1 : 2,
          label: item.own ? 'Eigene Reviere' : `${source.country} · ${profile?.region.name || source.region}${source.country === 'DE' && source.area ? ` · ${source.area}` : ''}`, entries: [] });
      }
      groups.get(key).entries.push(item);
    }
    return [...groups.values()].sort((a,b) => a.rank - b.rank).map(group => ({ ...group,
      entries: [...group.entries].sort((a,b) => (a.kind === 'territory' || a.own ? 0 : 1) - (b.kind === 'territory' || b.own ? 0 : 1)) }));
  }, [visible.infoPanel, externalPanelOpen, shownLines, territory.country, territory.region]);
  const drawnLines = useMemo(() => shownLines.filter(item => revierMapBoundsVisible(item.bounds, view, cullingViewport, heading)), [shownLines, view.center[0], view.center[1], view.zoom, cullingViewport, heading]);
  const shownLinesRef = useRef(shownLines); shownLinesRef.current = shownLines;
  // A list of matching outlines belongs only to the original map, camera
  // and enabled layers. Retire it even across a temporary parent lock.
  const hitScope = useMemo(() => ({}), [cameraToken, shownLines, disabled, externalPanelOpen]);
  const latestHitScope = useRef(hitScope); latestHitScope.current = hitScope;
  const matches = visible.boundaryMatches?.scope === hitScope && !disabled && !externalPanelOpen ? visible.boundaryMatches : null;
  // Fit the active territory's enabled records, including points outside the
  // current camera. Rendered clusters and neighbouring territories do not count.
  const entryFit = useMemo(() => {
    if (!visible.layerPanel || externalPanelOpen || selectionPreview) return null;
    const records = [...(visible.facilities ? territory.facilities : []), ...(visible.observations ? territory.observations : [])];
    return fitEntryMarkers(records.map(record => record.position), cameraDimensions, googleActive, pinBottom);
  }, [visible.layerPanel, externalPanelOpen, selectionPreview, visible.facilities, visible.observations, territory.facilities, territory.observations, cameraDimensions, googleActive, pinBottom]);
  const latestEntryFit = useRef(null); latestEntryFit.current = entryFit;
  function showEntries() {
    const current = stateRef.current;
    if (!layerAction() || operation.current || !entryFit || latestEntryFit.current !== entryFit || cameraIdentity.current !== cameraToken ||
        current.facilities !== visible.facilities || current.observations !== visible.observations) return;
    layersReturn.current = origin;
    update(previous => ({ ...previous, view: entryFit, cameraIntent: { entryFrame: true }, heading: 0, tileError: false, layerPanel: false }));
  }
  function pathFor(boundary) {
    const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
    return polygons.flatMap(polygon => polygon.map(ring => ring.map((position, index) => {
      const point = northProject(position);
      return `${index ? 'L' : 'M'}${point[0].toFixed(2)},${point[1].toFixed(2)}`;
    }).join(' ') + 'Z')).join(' ');
  }
  // Dense district layers can otherwise produce multi-megabyte SVG strings on each drag.
  const [noCanvas, setNoCanvas] = useState(false);
  const raster = outlines && !googleActive && !noCanvas && outlines.source.positions > 100000;
  const paintFrame = useMemo(() => element => {
    if (!element) return;
    try { if (paintOutlineFrame(element, outlines, northProject, view.zoom, viewport, heading)) return; } catch {}
    setNoCanvas(true);
  }, [outlines, northProject, view.zoom, viewport.width, viewport.height, heading]);
  const outlineStrokes = useMemo(() => outlines && !googleActive && !raster ? outlinePaths(outlines, northProject, view.zoom, viewport) : [],
    [outlines, googleActive, northProject, view.zoom, viewport.width, viewport.height, raster]);
  const boundaryPath = useMemo(() => !selectionPreview && territory.boundary ? pathFor(territory.boundary) : '', [selectionPreview, territory.boundary, northProject]);
  const shownPaths = useMemo(() => googleActive ? [] : drawnLines.map(item => ({ ...item, line: item, path: pathFor(item.boundary) })), [drawnLines, northProject, googleActive]);
  const selectedBoundary = !externalPanelOpen && shownLines.find(item => item.key === visible.selectedBoundary);
  const everyBounds = [...(!selectionPreview && territory.boundary ? [getRevierBounds(territory.boundary)] : []), ...shownLines.map(item => item.bounds)].filter(Boolean).reduce(extendBounds, null);
  const everyFit = everyBounds ? fitRevierMapBounds([everyBounds], cameraDimensions, 72, lineBottom) : null;
  function loadBackground(item) {
    if (previewGoogleOnly && item?.kind !== 'google') return false;
    if (!active() || (stateRef.current.origin === origin && stateRef.current.pending) || choice.current !== choiceVersion) return false;
    // Keep the active Google map, zoom and bearing when switching its style.
    // After a failed load, renew the provider session.
    const inPlace = googleActive && item.kind === 'google' && visible.orientationKnown && !visible.tileError;
    update(previous => ({ ...previous, map: true, background: item.id,
      ...(!inPlace && { heading: 0, orientationKnown: false, rotationSupported: false, backgroundTicket: {}, backgroundEpoch: previous.backgroundEpoch + 1 }),
      permissionDismissed: false, tileError: false, layerPanel: false, selected: null, selectedBoundary: null }));
    return true;
  }
  function boundaryTapCurrent(item, expectedChoice = choiceVersion) {
    const state = stateRef.current.origin === origin ? stateRef.current : visible;
    return active() && choice.current === expectedChoice && cameraIdentity.current === cameraToken &&
      shownLinesRef.current === shownLines && shownLines.includes(item) &&
      (item.own ? state.others : state.official) && !state.placing && !state.layerPanel && !state.infoPanel &&
      !state.placeOpen && !state.weatherOpen && !state.selected && !state.selectedBoundary && !state.measure && !drawingNow();
  }
  function chooseBoundary(item, keyboard = false, point = null) {
    if (!boundaryTapCurrent(item) || operation.current || stateRef.current.pending || !keyboard && dragged.current) return;
    if (point) {
      const hits = boundaryHits(shownLines, point);
      // A stroke extends slightly beyond its polygon. Keep the clicked
      // outline available, but never resolve a shared edge by paint order.
      if (!hits.includes(item)) hits.push(item);
      if (hits.length > 1) {
        update(previous => ({ ...previous, boundaryTap: null, boundaryMatches: { scope: hitScope, hits } }));
        return;
      }
    }
    const selected = officialChoice(item);
    if (item.own && typeof onSelectTerritory === 'function' || selected && typeof onChooseTerritory === 'function') {
      void openTappedBoundary(item, selected);
      return;
    }
    // Protected objects and embeddings without a selection callback stay
    // inspectable. A selectable territory never opens this information panel.
    update(previous => ({ ...previous, selectedBoundary: item.key, boundaryTicket: {}, boundaryError: '', selected: null, layerPanel: false }));
  }
  function resolveBoundaryHit(item) {
    if (!matches || matches !== stateRef.current.boundaryMatches || latestHitScope.current !== hitScope ||
        !active() || choice.current !== choiceVersion || operation.current || stateRef.current.pending) return;
    if (item) {
      if (matches.hits.includes(item)) chooseBoundary(item, true);
    } else {
      update(previous => ({ ...previous, boundaryMatches: null }));
      frame.current?.focus({ preventScroll: true });
    }
  }
  function svgBoundaryTap(event, line) {
    if (!pointerCurrent() || dragged.current || choice.current !== choiceVersion || cameraIdentity.current !== cameraToken ||
        stateRef.current.placing || drawingNow() || measuringNow()) return;
    // Keyboard and assistive activation address a named outline, not a pixel.
    if (line && (!event || !event.detail && !event.clientX && !event.clientY)) return chooseBoundary(line, true);
    const point = revierMapViewportToPoint(view, viewport, pixel(event), heading);
    if (!point) return;
    // The SVG surface captures touches for pan/zoom. Some browsers then
    // deliver the click to that surface instead of to the original path.
    const target = line || boundaryHits(drawnLines, point)[0];
    if (target) chooseBoundary(target, false, point);
  }
  function inspectLegendObject(key) {
    const state = stateRef.current;
    if (!active() || choice.current !== choiceVersion || cameraIdentity.current !== cameraToken || shownLinesRef.current !== shownLines ||
        state.origin !== origin || !state.infoPanel || state.map !== visible.map || state.background !== visible.background || state.pending || state.placing ||
        state.official !== visible.official || state.others !== visible.others || drawingNow() || typeof key !== 'string') return;
    const item = shownLines.find(line => line.key === key);
    const next = item && fitRevierMapBounds([item.bounds], cameraDimensions, 72, lineBottom);
    if (!next) return;
    clearGesture();
    update(previous => ({ ...previous, view: next, cameraIntent: {}, heading: 0, selectedBoundary: item.key, boundaryTicket: {}, boundaryError: '', selected: null, infoPanel: false, tileError: false }));
  }
  function rotateMap(value, fromMenu = false) {
    const state = stateRef.current;
    if (!active() || choice.current !== choiceVersion || cameraIdentity.current !== cameraToken ||
        state.origin !== origin || state.heading !== heading || state.backgroundTicket !== visible.backgroundTicket ||
        state.background !== visible.background || (googleActive && (!state.map || state.background !== background.id || !state.rotationSupported)) || state.pending || state.placing || drawingNow() ||
        fromMenu && state.layerPanel !== 'tools' || typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 360) return;
    clearGesture();
    update(previous => ({ ...previous, heading: value % 360 }));
  }
  function boundarySelectionCurrent(item, selectionTicket, expectedChoice = choiceVersion) {
    const state = stateRef.current;
    return active() && choice.current === expectedChoice && cameraIdentity.current === cameraToken &&
      shownLinesRef.current === shownLines && shownLines.includes(item) && state.origin === origin &&
      state.selectedBoundary === item.key && state.boundaryTicket === selectionTicket &&
      (item.own ? state.others : state.official) && !state.placing && !state.layerPanel && !state.infoPanel && !state.placeOpen && !state.weatherOpen && !drawingNow();
  }
  function officialChoice(item) {
    if (item.own || item.kind !== 'territory' || item.status !== 'ready' || officialDatasetsRef.current !== officialDatasets) return null;
    const dataset = officialDatasets.find(value => value.source.id === item.boundarySource?.sourceId);
    const entry = dataset?.entries.find(value => value.id === item.id && value.kind === 'territory' && value.status === 'ready' && value.boundary === item.boundary);
    const source = dataset && getRevierBoundarySourceById(dataset.source.id);
    return entry && source && source.country === dataset.source.country && source.region === dataset.source.region
      ? { dataset, entry, country: source.country, region: source.region } : null;
  }
  async function openTappedBoundary(item, selected) {
    const callback = item.own ? onSelectTerritory : onChooseTerritory;
    if (!boundaryTapCurrent(item) || operation.current || stateRef.current.pending || typeof callback !== 'function' ||
        (item.own ? boundaryActions.current.onSelectTerritory !== callback : boundaryActions.current.onChooseTerritory !== callback || officialChoice(item)?.entry !== selected?.entry)) return;
    const job = {}; operation.current = job;
    const tap = { ticket: job, name: item.name, error: '' };
    update(previous => ({ ...previous, pending: true, boundaryTap: tap, boundaryError: '' }));
    const jobChoice = choice.current;
    const currentJob = () => boundaryTapCurrent(item, jobChoice) && operation.current === job && stateRef.current.boundaryTap?.ticket === job &&
      (item.own ? boundaryActions.current.onSelectTerritory === callback : boundaryActions.current.onChooseTerritory === callback && officialChoice(item)?.entry === selected.entry);
    try {
      const name = selected?.entry.name.length > 80 ? `Revier ${selected.country}-${selected.region} ${selected.entry.id}` : undefined;
      const accepted = await callback(item.own ? item.id : { ...selected, ...(name ? { name } : {}) });
      if (currentJob()) update(previous => ({ ...previous, boundaryTap: accepted === true ? null : { ...tap, error: 'Das Revier konnte nicht geöffnet werden. Bitte erneut antippen.' } }));
    } catch (problem) {
      if (currentJob()) update(previous => ({ ...previous, boundaryTap: { ...tap, error: problem instanceof Error && problem.message ? problem.message : 'Das Revier konnte nicht geöffnet werden. Bitte erneut antippen.' } }));
    } finally { finishOperation(job); }
  }
  function closeBoundarySelection() {
    if (!selectedBoundary || !boundarySelectionCurrent(selectedBoundary, visible.boundaryTicket) || operation.current || stateRef.current.pending) return;
    update(previous => ({ ...previous, selectedBoundary: null, boundaryTicket: null }));
  }
  async function openOwnBoundary(item, selectionTicket) {
    if (!item.own || !boundarySelectionCurrent(item, selectionTicket) || operation.current || stateRef.current.pending ||
        typeof onSelectTerritory !== 'function' || boundaryActions.current.onSelectTerritory !== onSelectTerritory) return;
    const job = {}; operation.current = job;
    update(previous => ({ ...previous, pending: true, boundaryError: '' }));
    const jobChoice = choice.current;
    const currentJob = () => boundarySelectionCurrent(item, selectionTicket, jobChoice) && operation.current === job;
    try {
      const accepted = await onSelectTerritory(item.id);
      if (currentJob() && accepted === false) update(previous => ({ ...previous, boundaryError: 'Das Revier konnte nicht geöffnet werden. Bitte erneut versuchen.' }));
    } catch {
      if (currentJob()) update(previous => ({ ...previous, boundaryError: 'Das Revier konnte nicht geöffnet werden. Bitte erneut versuchen.' }));
    } finally { finishOperation(job); }
  }
  async function openOfficialBoundary(item, selectionTicket, form = null) {
    const selected = officialChoice(item);
    if (!selected || !boundarySelectionCurrent(item, selectionTicket) || operation.current || stateRef.current.pending ||
        typeof onChooseTerritory !== 'function' || boundaryActions.current.onChooseTerritory !== onChooseTerritory ||
        form && stateRef.current.boundaryName !== form) return;
    const copies = territories.filter(value => value.country === selected.country && value.region === selected.region &&
      value.boundarySource?.sourceId === selected.dataset.source.id && value.boundarySource?.featureId === selected.entry.id);
    if (!form && !copies.length && selected.entry.name.length > 80) {
      update(previous => ({ ...previous, boundaryName: { session: {}, name: '', dataset: selected.dataset, entry: selected.entry }, boundaryError: '' }));
      return;
    }
    const name = form?.name.trim();
    if (form && (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name) || form.dataset !== selected.dataset || form.entry !== selected.entry)) {
      update(previous => ({ ...previous, boundaryError: 'Bitte einen Reviernamen mit höchstens 80 Zeichen eingeben.' })); return;
    }
    const job = {}; operation.current = job;
    update(previous => ({ ...previous, pending: true, boundaryError: '' }));
    const jobChoice = choice.current;
    const currentJob = () => boundarySelectionCurrent(item, selectionTicket, jobChoice) && operation.current === job &&
      officialDatasetsRef.current === officialDatasets && selected.dataset.entries.includes(selected.entry);
    try {
      const accepted = await onChooseTerritory({ ...selected, ...(form ? { name } : {}) });
      if (currentJob() && accepted !== true) update(previous => ({ ...previous, boundaryError: 'Das Revier konnte nicht geöffnet werden. Bitte erneut versuchen.' }));
    } catch (problem) {
      if (currentJob()) update(previous => ({ ...previous, boundaryError: problem instanceof Error && problem.message ? problem.message : 'Das Revier konnte nicht geöffnet werden. Bitte erneut versuchen.' }));
    } finally { finishOperation(job); }
  }
  const boundaryName = selectedBoundary && visible.boundaryName && officialChoice(selectedBoundary)?.entry === visible.boundaryName.entry &&
    officialChoice(selectedBoundary)?.dataset === visible.boundaryName.dataset ? visible.boundaryName : null;
  useEffect(() => {
    if (boundaryName && active()) { boundaryNameInput.current?.focus({ preventScroll: true }); boundaryNameInput.current?.scrollIntoView?.({ block: 'nearest' }); }
  }, [origin, boundaryName?.session]);
  function changeBoundaryName(event) {
    if (!boundaryName || !boundarySelectionCurrent(selectedBoundary, visible.boundaryTicket) || operation.current ||
        stateRef.current.pending || stateRef.current.boundaryName !== boundaryName) return;
    const name = event.currentTarget?.value ?? event.target?.value;
    if (typeof name === 'string' && name.length <= 80) update(previous => ({ ...previous, boundaryName: { ...boundaryName, name } }));
  }
  function cancelBoundaryName() {
    if (!boundaryName || !boundarySelectionCurrent(selectedBoundary, visible.boundaryTicket) || operation.current ||
        stateRef.current.pending || stateRef.current.boundaryName !== boundaryName) return;
    update(previous => ({ ...previous, boundaryName: null, boundaryError: '' }));
  }
  function submitBoundaryName(event) {
    if (!boundaryName || !boundarySelectionCurrent(selectedBoundary, visible.boundaryTicket) || operation.current ||
        stateRef.current.pending || stateRef.current.boundaryName !== boundaryName) return;
    event.preventDefault();
    void openOfficialBoundary(selectedBoundary, visible.boundaryTicket, boundaryName);
  }
  const markers = [];
  for (const [kind, list] of [['facility', !selectionPreview && visible.facilities ? territory.facilities : []], ['observation', !selectionPreview && visible.observations ? territory.observations : []]]) {
    for (const record of list) {
      const point = project(record.position);
      if (!googleActive && (point[0] < 16 || point[1] < 60 || point[0] > viewport.width - 16 || point[1] > viewport.height - 10)) continue;
      let group = markers.find(item => Math.hypot(item.point[0] - point[0], item.point[1] - point[1]) < 40);
      if (!group) { group = { point, records: [] }; markers.push(group); }
      group.records.push({ kind, record });
    }
  }
  const selected = !selectionPreview && !externalPanelOpen && visible.selected ? [...territory.facilities.map(record => ({ kind: 'facility', record })), ...territory.observations.map(record => ({ kind: 'observation', record }))]
    .filter(item => visible.selected.includes(`${item.kind}:${item.record.id}`)) : [];
  // Entry data deliberately stays outside the map/provider identity. Actions
  // additionally belong to the exact current records and this opened selection.
  const entryOwner = useRef(null), pinClose = useRef(null);
  useEffect(() => { if (visible.selected) pinClose.current?.focus({ preventScroll: true }); }, [visible.selected]);
  const entrySignature = [origin, visible.selected, disabled, externalPanelOpen, ...selected.flatMap(item => [item.kind, item.record])];
  if (!entryOwner.current || entrySignature.some((value, index) => !Object.is(value, entryOwner.current.signature[index])) || entrySignature.length !== entryOwner.current.signature.length) entryOwner.current = { signature: entrySignature };
  const entryScope = entryOwner.current;
  const entryRequest = visible.facilityAction?.owner === entryScope ? visible.facilityAction : null;
  const moveAction = useRef(onMoveEntry); moveAction.current = onMoveEntry;
  const pinOwner = useRef(null);
  const pinSignature = [origin, territory.facilities, territory.observations, disabled, externalPanelOpen, typeof onMoveEntry];
  if (!pinOwner.current || pinSignature.some((value, i) => pinOwner.current.signature[i] !== value)) pinOwner.current = { signature: pinSignature };
  const pinScope = pinOwner.current;
  const move = placingIntent?.mode === 'move' ? placingIntent : null;
  // A move belongs to one exact record, including when two kinds share an ID.
  // Never turn an expired move into a create or carry it to a new selection.
  useEffect(() => {
    if (move && move.owner !== pinScope && active() && stateRef.current.placingIntent === move)
      update(previous => ({ ...previous, placing: false, placeError: false }));
  }, [pinScope, move]);
  const entryCallbacks = { onCreateAt, onEditFacility, onRemoveFacility, onEditObservation, onRemoveObservation };
  const latestEntryCallbacks = useRef(entryCallbacks); latestEntryCallbacks.current = entryCallbacks;
  function entrySelectionCurrent(expectedChoice = choiceVersion) {
    return active() && entryOwner.current === entryScope && choice.current === expectedChoice && cameraIdentity.current === cameraToken &&
      stateRef.current.origin === origin && !!visible.selected && stateRef.current.selected === visible.selected && !drawingNow();
  }
  function entryActionCurrent(kind, record) {
    return !selectionPreview && ['facility', 'observation'].includes(kind) && entrySelectionCurrent() && !operation.current && !stateRef.current.pending &&
      selected.some(item => item.kind === kind && item.record === record);
  }
  function entryCallbackKey(kind, remove) {
    return kind === 'facility' ? remove ? 'onRemoveFacility' : 'onEditFacility' : kind === 'observation' ? remove ? 'onRemoveObservation' : 'onEditObservation' : null;
  }
  function requestEntryRemoval(kind, record) {
    const key = entryCallbackKey(kind, true), callback = entryCallbacks[key];
    if (!entryActionCurrent(kind, record) || typeof callback !== 'function' || latestEntryCallbacks.current[key] !== callback) return;
    update(previous => ({ ...previous, facilityAction: { owner: entryScope, kind, record, confirm: true, error: '' } }));
  }
  function keepEntry(request) {
    if (!request || !entryActionCurrent(request.kind, request.record) || stateRef.current.facilityAction !== request) return;
    update(previous => ({ ...previous, facilityAction: null }));
  }
  async function runEntryAction(kind, record, action = 'edit', request = null) {
    const remove = action === 'remove', observe = action === 'observe';
    const key = observe ? 'onCreateAt' : entryCallbackKey(kind, remove), callback = entryCallbacks[key];
    if (!entryActionCurrent(kind, record) || typeof callback !== 'function' || latestEntryCallbacks.current[key] !== callback ||
        remove && (!request || request.kind !== kind || request.record !== record || stateRef.current.facilityAction !== request || !request.confirm)) return;
    if (observe) {
      const current = stateRef.current.facilityAction;
      if (kind !== 'facility' || !validEntryPosition(record.position) || entryRequest?.confirm ||
          current?.owner === entryScope && current.confirm) return;
    }
    const job = {}; operation.current = job;
    update(previous => ({ ...previous, view: previous.view || view, pending: true, facilityAction: request ? { ...request, error: '' } : null }));
    const jobChoice = choice.current;
    const currentJob = () => entrySelectionCurrent(jobChoice) && operation.current === job && latestEntryCallbacks.current[key] === callback;
    const failed = () => {
      if (currentJob()) update(previous => ({ ...previous, facilityAction: { owner: entryScope, kind, record, confirm: remove,
        error: `Die ${kind === 'facility' && !observe ? 'Einrichtung' : 'Sichtung'} konnte nicht ${remove ? 'entfernt' : 'geöffnet'} werden. Bitte erneut versuchen.` } }));
    };
    try {
      // A group marker's display position belongs to its first record only.
      let accepted = observe ? callback([...record.position], { kind: 'observation' }, record) : callback(record);
      if (accepted && typeof accepted.then === 'function') accepted = await accepted;
      if (accepted === false) failed();
      else if (currentJob()) update(previous => ({ ...previous, selected: null }));
    } catch { failed(); }
    finally { finishOperation(job); }
  }
  function addFacilityFromSelection() {
    if (selectionPreview) return;
    if (!entrySelectionCurrent() || operation.current || stateRef.current.pending || typeof onCreateAt !== 'function' ||
        !selected.some(item => item.kind === 'facility')) return;
    update(previous => ({ ...previous, view: previous.view || view, selected: null, selectedBoundary: null,
      layerPanel: false, placing: true, cameraIntent: {}, placeError: false }));
  }
  function closeEntrySelection() {
    if (!entrySelectionCurrent() || operation.current || stateRef.current.pending) return;
    update(previous => ({ ...previous, selected: null }));
  }
  function beginMove(kind, record) {
    if (!entryActionCurrent(kind, record) || pinOwner.current !== pinScope || typeof moveAction.current !== 'function' || stateRef.current.facilityAction?.confirm) return;
    update(previous => ({ ...previous, view: previous.view || view, selected: null, selectedBoundary: null,
      placing: true, placingIntent: { mode: 'move', owner: pinScope, kind, record }, placeError: false, cameraIntent: {} }));
  }
  // Keep a placed symbol reachable when the map controls return. Only
  // reframe edge placements and keep the current zoom and orientation.
  function viewAfterPin(position, previous) {
    const [x, y] = project(position);
    const cx = viewport.width / 2, cy = viewport.height / 2;
    const left = Math.min(32, cx), right = Math.max(cx, viewport.width - (fieldTools ? 32 : 88));
    const top = Math.min(cy, fieldTools ? 32 : selectionReserve + 80);
    const bottom = fieldTools ? Math.max(top, viewport.height - pinBottom) : Math.max(cy, viewport.height - (googleActive ? 76 : 32));
    const shiftX = x - Math.max(left, Math.min(x, right));
    const shiftY = y - Math.max(top, Math.min(y, bottom));
    if (!shiftX && !shiftY) return previous.view || view;
    const center = revierMapViewportToPoint(view, viewport, [cx + shiftX, cy + shiftY], heading);
    return clampRevierMapView({ center: center || position, zoom: view.zoom }, cameraDimensions) || view;
  }
  function commitMove(kind, record, position) {
    if (selectionPreview || !active() || operation.current || stateRef.current.pending || pinOwner.current !== pinScope ||
        choice.current !== choiceVersion || cameraIdentity.current !== cameraToken || typeof moveAction.current !== 'function' ||
        !(kind === 'facility' ? territory.facilities : territory.observations).includes(record) ||
        !validEntryPosition(position)) return;
    const job = {}; operation.current = job;
    let accepted = false;
    try { accepted = moveAction.current(kind, record, [...position]) === true; }
    catch { /* Keep the current pin and let the user try another location. */ }
    finally { if (operation.current === job) operation.current = null; }
    if (pinOwner.current !== pinScope || choice.current !== choiceVersion || !active()) return;
    if (accepted) update(previous => ({ ...previous, view: viewAfterPin(position, previous), placing: false, placeError: false, cameraIntent: {} }));
    else update(previous => ({ ...previous, placing: true, placingIntent: move || { mode: 'move', owner: pinScope, kind, record }, placeError: true }));
  }
  const nextGoogleBoundaries = useMemo(() => [
    ...drawnLines.map(item => ({ key: item.key, role: item.own ? 'own' : item.kind === 'territory' ? 'official' : isReferenceBoundary(item) ? 'reference' : 'protected', geometry: item.boundary })),
    ...(!selectionPreview && territory.boundary ? [{ key: 'active', role: 'active', geometry: territory.boundary }] : []),
  ], [selectionPreview, drawnLines, territory.boundary]);
  const googleBoundaryCache = useRef([]);
  if (googleBoundaryCache.current.length !== nextGoogleBoundaries.length || nextGoogleBoundaries.some((item, index) => { const previous = googleBoundaryCache.current[index]; return previous.key !== item.key || previous.role !== item.role || previous.geometry !== item.geometry; })) googleBoundaryCache.current = nextGoogleBoundaries;
  const googleBoundaries = googleBoundaryCache.current;
  const nextGoogleMarkers = markers.map((group, index) => ({ key: `marker:${index}`, role: group.records.length > 1 ? 'cluster' : group.records[0].kind === 'facility' && group.records[0].record.type === 'wildkamera' ? 'camera' : group.records[0].kind, position: group.records[0].record.position }));
  // Membership stays local. Replacing an entry at identical coordinates must
  // invalidate old SDK feature events without exposing private IDs to Google.
  // Moving a second record can make an ambiguous cluster a single location
  // without changing the visible pin, its ID or the membership list.
  const markerMembership = JSON.stringify(markers.map(group => group.records.map(({ kind, record }) =>
    [kind, record.id, record.position[0], record.position[1]])));
  const googleMarkerCache = useRef({ membership: null, markers: [] });
  if (googleMarkerCache.current.membership !== markerMembership || googleMarkerCache.current.markers.length !== nextGoogleMarkers.length || nextGoogleMarkers.some((item, index) => { const previous = googleMarkerCache.current.markers[index]; return previous.key !== item.key || previous.role !== item.role || previous.position[0] !== item.position[0] || previous.position[1] !== item.position[1]; })) googleMarkerCache.current = { membership: markerMembership, markers: nextGoogleMarkers };
  const googleMarkers = googleMarkerCache.current.markers;
  // A keyboard resize may make Google report a different camera. Never let
  // that callback discard the selected boundary while its name is being edited.
  const googleCurrent = () => active() && !stateRef.current.placeOpen && !stateRef.current.boundaryName && stateRef.current.origin === origin && stateRef.current.map && stateRef.current.cameraIntent === visible.cameraIntent && stateRef.current.backgroundTicket === visible.backgroundTicket && googleActive && stateRef.current.background === background.id;
  const selectionSnapshot = useRef(null);
  selectionSnapshot.current = { origin, markers: visible.selected, boundary: visible.selectedBoundary, hasMarkers: selected.length > 0, hasBoundary: !!selectedBoundary };
  const googleInputCurrent = () => {
    if (!googleCurrent() || stateRef.current.layerPanel || stateRef.current.infoPanel || stateRef.current.weatherOpen) return false;
    const current = stateRef.current, snapshot = selectionSnapshot.current;
    return snapshot.origin === origin && current.measure?.ticket === measure?.ticket &&
      (current.selected === snapshot.markers ? !snapshot.hasMarkers : !current.selected) &&
      (current.selectedBoundary === snapshot.boundary ? !snapshot.hasBoundary : !current.selectedBoundary);
  };
  const googleAlive = () => alive() && stateRef.current.origin === origin && stateRef.current.map && stateRef.current.backgroundTicket === visible.backgroundTicket && googleActive && stateRef.current.background === background.id;
  function pixel(event) {
    const box = frame.current?.getBoundingClientRect();
    return box?.width > 0 && box.height > 0 && Number.isFinite(event.clientX) && Number.isFinite(event.clientY) ? [(event.clientX - box.left) * viewport.width / box.width, (event.clientY - box.top) * viewport.height / box.height] : null;
  }
  const canMovePins = !selectionPreview && !disabled && !externalPanelOpen && !visible.pending && !visible.placing &&
    !sketch && !measure && !visible.selected && !visible.selectedBoundary && !visible.infoPanel && !visible.placeOpen &&
    !visible.layerPanel && !visible.weatherOpen && typeof onMoveEntry === 'function';
  function pinCurrent() {
    return active() && pinOwner.current === pinScope && cameraIdentity.current === cameraToken && choice.current === choiceVersion &&
      gestureIdentity.current === gestureScope && !operation.current && !stateRef.current.pending && !drawingNow();
  }
  function openPin(group) {
    if (!group || !pinCurrent() || stateRef.current.placing) return;
    if (measuringNow()) {
      if (!measurementCurrent() || measure.points.length >= 2) return;
      const point = sharedMarkerPosition(group);
      if (point) addMeasurementPoint(point);
      else if (measure.ambiguousView !== cameraToken) update(previous => ({ ...previous, measure: { ...measure, ambiguousView: cameraToken } }));
      return;
    }
    update(previous => ({ ...previous, selected: group.records.map(item => `${item.kind}:${item.record.id}`), selectedBoundary: null, layerPanel: false }));
  }
  function renderPins(alignedCamera) {
    return <div className={styles.markers}>{markers.map(group => {
      const entry = group.records[0], multiple = group.records.length > 1, movable = !multiple && canMovePins;
      const [x, y] = group.point;
      // Google renders the symbols itself. Only add a local touch target for
      // single pins in the visible map, clear of the provider credit strip.
      if (googleActive && (!movable || x < 20 || x > viewport.width - 20 || y < 20 || y > viewport.height - 64)) return null;
      const current = () => pinCurrent() && !drag.current && (!googleActive || (googleInputCurrent() && alignedCamera()));
      const label = entry.record.name || entry.record.species;
      const measureLabel = !measure ? null : measure.mode === 'sight' && sharedMarkerPosition(group) ? `${label} als Blickrichtung wählen`
        : !multiple ? `${label} als Messpunkt wählen`
        : sharedMarkerPosition(group) ? `${group.records.length} Einträge am selben Ort als Messpunkt wählen`
        : `${group.records.length} Einträge an verschiedenen Orten`;
      return <RevierMapPin key={group.records.map(item => `${item.kind}:${item.record.id}`).join('|')}
        point={group.point} viewport={viewport} frame={frame} scope={cameraToken} record={entry.record}
        google={googleActive} movable={movable} disabled={disabled || visible.placing || !!sketch} sighting={entry.kind === 'observation'}
        label={measure ? measureLabel : multiple ? `${group.records.length} Einträge an diesem Ort anzeigen` : `${label} anzeigen`}
        current={current} onOpen={() => { if (!googleActive || current()) openPin(group); }}
        onDrop={point => {
          if (!movable || !current() || googleActive && point[1] > viewport.height - 44) return;
          commitMove(entry.kind, entry.record, revierMapViewportToPoint(view, viewport, point, heading));
        }}>
        {multiple ? group.records.length : <AppIcon name={entry.kind === 'facility' ? getRevierFacilityIcon(entry.record.type) : 'eye'} size={19} />}
      </RevierMapPin>;
    })}</div>;
  }
  function placingCurrent(intent = placingIntent, expectedChoice = choiceVersion) {
    const state = stateRef.current;
    return !selectionPreview && active() && !!intent && choice.current === expectedChoice && cameraIdentity.current === cameraToken &&
      state.origin === origin && state.placing && state.placingIntent === intent && !state.placeOpen &&
      !state.layerPanel && !state.infoPanel && !state.weatherOpen && !state.selected && !state.selectedBoundary && !state.measure && !drawingNow();
  }
  function changePlacementMode(mode) {
    if (!placingCurrent() || move || operation.current || stateRef.current.pending || !placementModes.some(item => item.id === mode) || placingIntent.mode === mode) return;
    update(previous => ({ ...previous, placingIntent: { ticket: {}, mode }, cameraIntent: {}, placeError: false }));
  }
  function cancelPlacing() {
    if (!placingCurrent() || operation.current || stateRef.current.pending) return;
    placementReturn.current = origin;
    update(previous => ({ ...previous, placing: false, cameraIntent: {}, placeError: false }));
  }
  function togglePlacing() {
    if (selectionPreview) return;
    if (!active() || operation.current || stateRef.current.pending || choice.current !== choiceVersion || cameraIdentity.current !== cameraToken || drawingNow()) return;
    update(previous => ({ ...previous, placing: !previous.placing, cameraIntent: {}, layerPanel: false, selected: null, selectedBoundary: null, placeError: false }));
  }
  async function place(position) {
    if (placingIntent?.mode === 'track') {
      if (!placingCurrent() || operation.current || stateRef.current.pending || !validEntryPosition(position)) return;
      update(previous => ({ ...previous, placing:false, layerPanel:'day', dayStart:{ section:'tracks', point:[...position] } }));
      return;
    }
    if (move) {
      if (move.owner === pinScope && placingCurrent()) commitMove(move.kind, move.record, position);
      return;
    }
    if (!placingCurrent() || operation.current || stateRef.current.pending || typeof onCreateAt !== 'function' ||
        latestEntryCallbacks.current.onCreateAt !== onCreateAt || !validEntryPosition(position)) return;
    const point = [...position], intent = placingIntent;
    const options = intent.mode === 'observation' ? { kind: 'observation' } : intent.mode === 'wildkamera' ? { kind: 'facility', type: 'wildkamera' } : null;
    const ticket = {}; operation.current = ticket; update(previous => ({ ...previous, pending: true, placeError: false }));
    const jobChoice = choice.current;
    const currentJob = () => placingCurrent(intent, jobChoice) && operation.current === ticket && latestEntryCallbacks.current.onCreateAt === onCreateAt;
    try {
      const accepted = await (options ? onCreateAt(point, options) : onCreateAt(point));
      if (currentJob()) update(previous => ({ ...previous, placing: accepted === false, placeError: accepted === false,
        ...(accepted === false ? {} : { view: viewAfterPin(position, previous) }) }));
    } catch { if (currentJob()) update(previous => ({ ...previous, placeError: true })); }
    finally { finishOperation(ticket); }
  }
  const gestureState = () => stateRef.current.origin === origin ? stateRef.current : visible;
  function pointerCurrent(current = null) {
    const state = gestureState();
    return active() && gestureIdentity.current === gestureScope && !googleActive && viewportRef.current === viewport &&
      state.origin === origin && !state.pending && !state.placeOpen && !state.layerPanel && !state.infoPanel && !state.weatherOpen && !state.selected && !state.selectedBoundary &&
      (!current || current.origin === origin && current.scope === gestureScope && current.viewport === viewport);
  }
  function pointerDown(event) {
    if (!pointerCurrent()) { if (drag.current?.scope === gestureScope) clearGesture(); return; }
    if (event.button > 0 || !Number.isInteger(event.pointerId) || event.pointerId < 0 || viewportRef.current !== viewport) return;
    const touch = event.pointerType === 'touch', previous = drag.current;
    if (event.isPrimary === false && (!touch || !previous)) return;
    const start = pixel(event); if (!start) return;
    if (previous) {
      if (!pointerCurrent(previous) || !touch || !previous.touch || previous.points.has(event.pointerId) || previous.points.size >= 10) return;
      // Keep extra contacts until they lift, but never replace the chosen pair.
      previous.points.set(event.pointerId, start);
      try { previous.element.setPointerCapture?.(event.pointerId); } catch { /* Touch tracking still works without capture. */ }
      previous.pinched = true; previous.moved = true; dragged.current = true;
      if (previous.ids.length !== 1 || previous.points.size !== 2) return;
      previous.ids.push(event.pointerId);
      const first = previous.points.get(previous.ids[0]);
      previous.baseline = createRevierTouchBaseline(gestureState().view || view, gestureState().heading, viewport, [first, start]);
      return;
    }
    dragged.current = false;
    drag.current = { origin, scope: gestureScope, czechLayer: czech.layer, touch, ids: [event.pointerId], points: new Map([[event.pointerId, start]]), element: event.currentTarget, viewport, start, view: clampRevierMapView(gestureState().view || view, viewport), heading: gestureState().heading, moved: false, pinched: false, baseline: null };
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* Capture is optional on older webviews. */ }
  }
  function pointerMove(event) {
    if (!pointerCurrent()) { if (drag.current?.scope === gestureScope) clearGesture(); return; }
    const current = drag.current, point = pixel(event);
    if (!current || !pointerCurrent(current) || !current.ids.includes(event.pointerId) || !point) return;
    current.points.set(event.pointerId, point);
    if (current.ids.length === 2) {
      const [first, second] = current.ids.map(id => current.points.get(id));
      if (!current.baseline) {
        current.baseline = createRevierTouchBaseline(gestureState().view || view, gestureState().heading, viewport, [first, second]);
        return;
      }
      const next = projectRevierTouchCamera(current.baseline, [first, second]);
      if (next) update(previous => ({ ...previous, view: next.view, heading: next.heading, tileError: false, selected: null, selectedBoundary: null }));
      return;
    }
    const delta = [point[0] - current.start[0], point[1] - current.start[1]];
    if (!current.moved && Math.hypot(...delta) < 6) return;
    current.moved = true;
    dragged.current = true;
    const north = rotateRevierMapPixel([viewport.width / 2 + delta[0], viewport.height / 2 + delta[1]], viewport, -current.heading);
    update(previous => ({ ...previous, view: panRevierMapView(current.view, viewport, north[0] - viewport.width / 2, north[1] - viewport.height / 2), tileError: false, selected: null, selectedBoundary: null }));
  }
  function pointerUp(event) {
    if (!pointerCurrent()) { if (drag.current?.scope === gestureScope) clearGesture(); return; }
    const current = drag.current;
    if (!current || !pointerCurrent(current) || !current.points.has(event.pointerId)) return;
    current.points.delete(event.pointerId); current.ids = current.ids.filter(id => id !== event.pointerId);
    // Remove the contact before release: the browser may synchronously emit
    // lostpointercapture, which must not cancel the remaining valid contact.
    try { current.element.releasePointerCapture?.(event.pointerId); } catch { /* Capture may already be lost. */ }
    if (current.ids.length === 1) {
      current.start = current.points.get(current.ids[0]); current.view = clampRevierMapView(gestureState().view || view, viewport); current.heading = gestureState().heading; current.baseline = null;
    }
    if (current.points.size) return;
    drag.current = null;
    if (!current.moved && !current.pinched && !stateRef.current.pending) {
      const point = revierMapViewportToPoint(gestureState().view || view, viewport, pixel(event), gestureState().heading);
      if (drawingNow()) addSketchPoint(point);
      else if (measuringNow()) {
        // Completing the direction can close this tool before the browser's
        // synthetic click reaches an underlying district.
        dragged.current = true;
        addMeasurementPoint(point);
      }
      else if (outlines && onInspectOutline && point) {
        dragged.current = true;
        const end = pixel(event);
        if (end && cameraIdentity.current === cameraToken && Math.hypot(end[0] - current.start[0], end[1] - current.start[1]) < 6)
          onInspectOutline(point, view.zoom);
      }
      else if (czech.layer && point) {
        dragged.current = true;
        const end = pixel(event);
        if (end && current.czechLayer === czech.layer && Math.hypot(end[0] - current.start[0], end[1] - current.start[1]) < 6) void czech.inspect(point);
      }
      else if (stateRef.current.placing) void place(point);
    }
  }
  function pointerCancel(event) {
    const current = drag.current;
    if (current?.origin === origin && current.scope === gestureScope && current.points.has(event.pointerId)) clearGesture();
  }
  function moveByKey(event) {
    if (!active() || event.target !== event.currentTarget) return;
    clearGesture();
    const steps = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };
    if (steps[event.key]) {
      event.preventDefault();
      const delta = steps[event.key], moved = rotateRevierMapPixel([viewport.width / 2 + delta[0], viewport.height / 2 + delta[1]], viewport, -heading);
      update(previous => ({ ...previous, view: panRevierMapView(view, viewport, moved[0] - viewport.width / 2, moved[1] - viewport.height / 2), selected: null, selectedBoundary: null }));
    }
    else if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); update(previous => ({ ...previous, view: zoomRevierMapView(view, viewport, event.key === '-' ? -1 : 1) })); }
    else if (event.key === 'Escape' && !stateRef.current.pending) update(previous => ({ ...previous, placing: false, measure: null, sketch: null, sketchError: '', selected: null, selectedBoundary: null, layerPanel: false, infoPanel: false, placeOpen: false, weatherOpen: false }));
  }
  const locationMessage = location.status === 'locating' ? <>Standort wird bestimmt … <button type="button" onClick={location.cancel}>Abbrechen</button></> : location.error || (visible.location ? <>Standort {new Date(visible.location.measuredAt).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })} · ±{Math.ceil(visible.location.accuracy)} m</> : null);
  const available = !loggedOut.current && validAccount(accountKey) && parentActive();
  // The selector and app-wide chat button belong to sibling components.
  // Align them with the measured attribution, including multi-line credits.
  const hasDay = available && fieldTools;
  useEffect(() => {
    if (!hasDay || !workspace.current?.ownerDocument) return;
    const root = workspace.current.ownerDocument.documentElement.style;
    root.setProperty('--field-bottom', (footerHeight + (googleActive ? 32 : 6)) + 'px');
    return () => root.removeProperty('--field-bottom');
  }, [hasDay, googleActive, footerHeight]);
  // Full map is a layout of the existing renderer. Keep its camera, markers
  // and location session mounted, including when leaving through the legend.
  useEffect(() => {
    const target = fieldReturn.current;
    fieldReturn.current = null;
    if (target?.origin === origin && target.mode === visible.fieldMode && active()) {
      (target.mode === 'focus' ? leaveButton : moreButton).current?.focus({ preventScroll: true });
    }
  }, [origin, visible.fieldMode]);
  useEffect(() => {
    if (hasDay && !disabled && !externalPanelOpen) return;
    if (stateRef.current.origin === origin && stateRef.current.fieldMode) {
      stateRef.current = { ...stateRef.current, fieldMode: null };
      setState(stateRef.current);
    }
  }, [origin, hasDay, disabled, externalPanelOpen]);
  if (!available) return null;
  if (official.phase === 'blocked' || weather.phase === 'blocked') return <p role="alert">Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.</p>;
  const attribution = getRevierBoundaryAttribution(territory.boundarySource);
  const otherSourceRefs = uniqueBoundarySources(shownLines.map(item => item.boundarySource));
  const otherCredits = [...new Set(otherSourceRefs.map(value => getRevierBoundaryAttribution(value)).filter(value => value && value !== attribution))];
  const drawnSourceRefs = [...(territory.boundary ? [territory.boundarySource] : []), ...drawnLines.map(item => item.boundarySource)];
  const requiredCredits = getRevierMapRequiredCredits(uniqueBoundarySources(drawnSourceRefs));
  const modifiedSources = uniqueBoundarySources(drawnSourceRefs.map(value => normalizeRevierBoundarySource(value)).filter(value => value?.changed)).map(value => getRevierBoundarySourceById(value.sourceId));
  const legendSources = [...new Map([...officialDatasets.map(data => data.source), ...[territory.boundarySource, ...otherSourceRefs].map(value => getRevierBoundarySourceById(value?.sourceId))].filter(Boolean).map(source => [source.id, source])).values()];
  const boundaryTier = getRevierBoundaryDisplayTier(view.zoom), officialStyle = getRevierBoundaryDisplayStyle('official', view.zoom), protectedStyle = getRevierBoundaryDisplayStyle('protected', view.zoom), referenceStyle = getRevierBoundaryDisplayStyle('reference', view.zoom);
  const swissRegion = territory.country === 'CH' ? getSwissBoundaryRegion(territory.region) : null;
  const missingBoundaryLabel = swissRegion && ['patent', 'regie'].includes(swissRegion.system) ? 'Gebietsskizze · amtliche Karten'
    : swissRegion && !getRevierBoundarySource('CH', territory.region) ? `${swissRegion.name} · Grenzebene noch offen` : 'Reviergrenze fehlt · zuweisen';
  const sketchPixels = sketch ? sketch.points.map(project) : [];
  const measurePixels = measure ? measure.points.map(northProject) : [];
  const permissionOpen = !matches && !(autoOpenConfiguredMap === true && googleConfiguration) && !externalPanelOpen && !visible.map && !visible.permissionDismissed && !visible.layerPanel && !visible.infoPanel && !visible.placeOpen && !visible.weatherOpen && !selected.length && !selectedBoundary && !visible.placing && !sketch && !measure;
  const panelOpen = externalPanelOpen || !!visible.layerPanel || visible.infoPanel || visible.placeOpen || selected.length > 0 || !!selectedBoundary || visible.weatherOpen;
  const showBoundaryHint = !matches && !permissionOpen && !panelOpen && !visible.placing && !sketch && !measure && !territory.boundary && !visible.cameraIntent?.entryFrame;
  const footerBlocked = panelOpen && (externalPanelOpen || !visible.infoPanel);
  const showLocationStatus = !panelOpen && !permissionOpen && !selectionPreview;
  const canDismissLocation = location.status === 'error' && !disabled && !visible.pending;
  const canSearchInstead = canDismissLocation && googleActive && !measure && !sketch && !visible.placing;
  const offerBrowserGps = showLocationStatus && canDismissLocation && location.unsupportedApp &&
    !measure && !sketch && !visible.placing && androidBrowserLinkAvailable();
  const roseKnown = !googleActive || visible.orientationKnown;
  const roseVisible = !matches && !externalPanelOpen && !panelOpen && !permissionOpen && !visible.placing && !sketch && !measure && viewport.height >= 300;
  const dock = hasDay && !panelOpen && !permissionOpen && !visible.placing && !measure && !sketch;
  const expanded = dock && visible.fieldMode === 'more';
  const focused = dock && visible.fieldMode === 'focus';
  const settingSight = measure?.mode === 'sight';
  const sight = visible.sight && visible.sight.fix === visible.location ? visible.sight : null;
  const directionsVisible = locationPositionVisible && (!googleActive || locationPosition[1] < viewport.height - 52) &&
    roseKnown && !disabled && !visible.pending &&
    !panelOpen && !permissionOpen && !matches && !sketch && !visible.placing && (!measure || settingSight) &&
    !selectionPreview && location.status !== 'locating' && !location.error;
  // An area forecast, a rounded map centre or a second, separate GPS request
  // in the weather menu must never be presented as wind at this blue dot.
  const gpsWind = directionsVisible && weatherKind === 'gps' && visible.weatherTarget.automaticOnly &&
    visible.location === visible.mapWeatherFix && visible.weatherTarget.measuredAt === visible.location.measuredAt &&
    weather.phase === 'ready' && !weather.error && weather.point && !showWeatherPoint &&
    weather.point.lat === visible.weatherTarget.point.lat && weather.point.lon === visible.weatherTarget.point.lon &&
    Number.isFinite(wind?.flowBearing) ? wind : null;
  // In the field view the weather credit travels with the forecast in Info.
  // A bare Google map already contains its own attribution. Never change the
  // culling area based on the set of geometries currently inside the frame.
  const bareMap = dock && googleActive && !territory.boundary && !shownLines.length &&
    !location.error && !(visible.official && official.phase === 'ready' && officialCounts.unsupported > 0);
  function changeFieldMode(mode) {
    if (!dock || !active() || choice.current !== choiceVersion || stateRef.current.pending ||
        drawingNow() || visible.fieldTicket !== stateRef.current.fieldTicket || visible.fieldMode !== stateRef.current.fieldMode || (mode === 'focus' && !expanded)) return;
    clearGesture();
    fieldReturn.current = { origin, mode };
    update(previous => ({ ...previous, fieldMode: mode }));
  }
  const trackMark = !panelOpen && visible.trackMark ? project(visible.trackMark) : null;
  return <section ref={workspace} className={styles.workspace} data-field-dock={dock ? 'true' : undefined}
    data-field-empty={bareMap || undefined} data-field-expanded={expanded || undefined} data-field-focus={focused || undefined}
    onKeyDown={event => {
      if (matches && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        resolveBoundaryHit(null);
      } else if ((expanded || focused) && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        changeFieldMode(null);
      }
    }}
    onClick={selected.length ? event => { if (event.target === event.currentTarget) closeEntrySelection(); } : undefined} style={{ ...panelViewportStyle, '--revier-selection-header-height': `${selectionReserve}px`, '--map-attribution-height': `${footerHeight}px`, '--map-canvas-height': `${viewport.height}px`, '--official-boundary-width': `${officialStyle.strokeWeight}px`, '--official-boundary-opacity': officialStyle.strokeOpacity, '--official-boundary-fill-opacity': officialStyle.fillOpacity, '--protected-boundary-width': `${protectedStyle.strokeWeight}px`, '--protected-boundary-opacity': protectedStyle.strokeOpacity, '--protected-boundary-fill-opacity': protectedStyle.fillOpacity, '--boundary-line-shadow': boundaryTier === 'overview' ? 'none' : 'drop-shadow(0 1px 1px #000)', ...(workspaceHeight !== null ? { '--revier-map-height': `${workspaceHeight}px` } : {}) }} aria-label="Interaktive Revierkarte" data-revier-map="" data-map-selection-preview={selectionPreview ? 'true' : 'false'} data-map-boundary-detail={boundaryTier} data-map-compact={viewport.height < 600 ? 'true' : 'false'} data-map-short={viewport.height < 350 ? 'true' : 'false'} data-map-north-up={heading === 0 ? 'true' : 'false'} data-map-windrose={roseVisible ? 'true' : 'false'} data-map-sketch-open={sketch ? 'true' : 'false'} data-map-tiny={viewport.height < 200 ? 'true' : 'false'} data-map-google={googleActive ? 'true' : 'false'} data-map-weather-open={!externalPanelOpen && visible.weatherOpen ? 'true' : 'false'} data-map-panel-open={panelOpen ? 'true' : 'false'} data-map-permission-open={permissionOpen ? 'true' : 'false'} data-map-tools-open={panelOpen || visible.placing || !!measure ? 'true' : 'false'}>
    <div ref={frame} className={`${styles.canvas}${visible.placing ? ` ${styles.placing}` : ''}`} tabIndex={panelOpen ? -1 : 0} inert={panelOpen ? true : undefined} aria-hidden={panelOpen ? true : undefined} aria-label="Revierkarte verschieben. Pfeiltasten bewegen, Plus und Minus zoomen." onKeyDown={moveByKey}>
      {googleActive ? <div className={styles.googleCanvas}><RevierGoogleMap key={visible.backgroundEpoch} mapTypeId={background.mapTypeId} apiKey={googleConfiguration.apiKey} session={visible.backgroundTicket} isCurrent={googleAlive} disabled={disabled || externalPanelOpen || visible.pending || visible.placeOpen || !!boundaryName} view={view} cameraIntent={visible.cameraIntent} heading={heading} boundaries={googleBoundaries} resultKeys={resultKeys} markers={googleMarkers} renderPinHandles={canMovePins && visible.orientationKnown ? renderPins : undefined} weather={weatherMarker} measurement={measurement} czechLayer={czech.layer} outlines={outlines} placing={(!!czech.layer || !!(outlines && onInspectOutline) || visible.placing || !!sketch || !!measure) && !externalPanelOpen}
        measureTicket={measure?.ticket}
        onOrientationChange={next => {
          if (!googleCurrent() || cameraIdentity.current !== cameraToken || stateRef.current.heading !== heading || !next ||
              typeof next.supported !== 'boolean' || typeof next.heading !== 'number' || !Number.isFinite(next.heading) ||
              next.heading < 0 || next.heading >= 360 || Object.hasOwn(next, 'known') && typeof next.known !== 'boolean' || next.supported && next.known === false) return;
          const currentView = clampRevierMapView(stateRef.current.view || fit, cameraDimensions);
          if (currentView.zoom !== view.zoom || currentView.center.some((value,index) => value !== view.center[index])) return;
          const nextView = next.view === undefined ? currentView : clampRevierMapView(next.view, cameraDimensions);
          if (!nextView) return;
          const moved = Math.abs(nextView.zoom - currentView.zoom) > 1e-6 || nextView.center.some((value,index) => Math.abs(value - currentView.center[index]) > 1e-8);
          const known = next.known !== false;
          if (stateRef.current.heading !== next.heading || stateRef.current.rotationSupported !== next.supported || stateRef.current.orientationKnown !== known || moved)
            update(previous => ({ ...previous, ...(moved ? { view: nextView, selected: null, selectedBoundary: null } : {}), heading: next.heading, orientationKnown: known, rotationSupported: next.supported }));
        }}
        onViewChange={next => { if (!googleCurrent() || cameraIdentity.current !== cameraToken || stateRef.current.heading !== heading) return; const currentView = clampRevierMapView(stateRef.current.view || fit, cameraDimensions); if (currentView.zoom !== view.zoom || currentView.center.some((value,index) => value !== view.center[index])) return; const checked = clampRevierMapView(next, cameraDimensions); if (!checked || (Math.abs(checked.center[0] - view.center[0]) < 1e-8 && Math.abs(checked.center[1] - view.center[1]) < 1e-8 && Math.abs(checked.zoom - view.zoom) < 1e-6)) return; update(previous => ({ ...previous, view: checked, selected: null, selectedBoundary: null })); }}
        onBoundary={(key, point) => { if (googleInputCurrent() && !stateRef.current.pending && !stateRef.current.placing && !stateRef.current.measure) { const item = drawnLines.find(line => line.key === key); if (item) chooseBoundary(item, true, point); } }}
        onMarker={key => { if (googleInputCurrent() && googleMarkerCache.current.markers === googleMarkers) openPin(markers[googleMarkers.findIndex(marker => marker.key === key)]); }}
        onPlace={(point, zoom) => {
          if (!googleInputCurrent() || stateRef.current.pending) return;
          if (drawingNow()) addSketchPoint(point);
          else if (measuringNow()) addMeasurementPoint(point);
          else if (czech.layer) void czech.inspect(point);
          else if (outlines && cameraIdentity.current === cameraToken) onInspectOutline?.(point, zoom);
          else if (stateRef.current.placing) void place(point);
        }}
      /></div> : <><svg className={styles.surface} viewBox={`0 0 ${viewport.width} ${viewport.height}`} role="img" aria-label={`Grenze und eigene Einträge von ${territory.name}`} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel} onLostPointerCapture={pointerCancel}
        onClick={event => { if (event.target === event.currentTarget) svgBoundaryTap(event); }}>
        <defs><pattern id="revier-map-grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#789b8430" strokeWidth="1" /></pattern></defs>
        <rect width={viewport.width} height={viewport.height} fill="url(#revier-map-grid)" />
        <g data-revier-north-plane="" transform={`rotate(${-heading} ${viewport.width / 2} ${viewport.height / 2})`}>
        {visible.map && tileImages.map(tile => <image key={`${visible.backgroundEpoch}/${background.id}/${tile.z}/${tile.x}/${tile.y}`} href={tile.href} crossOrigin="anonymous" x={tile.left} y={tile.top} width={tile.size} height={tile.size} onError={() => { if (paint.current.origin === origin && paint.current.key === paintKey && stateRef.current.backgroundTicket === visible.backgroundTicket) update(previous => previous.map && (previous.background || backgrounds[0].id) === background.id ? { ...previous, tileError: true } : previous); }} />)}
        {outlineStrokes.map((path, i) => path && <g key={i} data-revier-strokes={i} fill="none" pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={path} stroke="#0a342d" strokeWidth={view.zoom < 10 ? 1.8 : 3.4} />
          <path d={path} stroke={lineColours[i]} strokeWidth={view.zoom < 10 ? 1 : 2} />
        </g>)}
        {czech.layer && (getVisibleRevierTiles(view, viewport, heading) || []).map(tile => {
          const url = czechTileUrl(tile);
          return url && <image key={'nli/' + tile.key} href={url} x={tile.left} y={tile.top} width={tile.size} height={tile.size}
            pointerEvents="none" style={{ filter: 'drop-shadow(0 0 1px white)' }} opacity={tile.z < 9 ? .68 : 1}
            referrerPolicy="no-referrer" crossOrigin="anonymous" onError={() => {
              if (cameraIdentity.current === cameraToken && paint.current.origin === origin && paint.current.key === paintKey && active()) czech.layer.failure();
            }} />;
        })}
        {shownPaths.map(item => <path key={item.key} data-revier-search-hit={resultKeys?.has(item.key) || undefined} d={item.path} fillRule="evenodd" className={item.own ? styles.otherBoundary : item.kind === 'territory' ? styles.officialBoundary : isReferenceBoundary(item) ? styles.referenceBoundary : styles.protectedBoundary} style={isReferenceBoundary(item) && !resultKeys?.has(item.key) ? { strokeWidth: referenceStyle.strokeWeight, strokeOpacity: referenceStyle.strokeOpacity, fillOpacity: referenceStyle.fillOpacity } : undefined} role="button" tabIndex={visible.placing ? -1 : 0} aria-label={`${item.own ? 'Eigenes Revier' : item.kind === 'territory' ? 'Amtliches Grenzobjekt' : boundaryKindLabel(item.kind, item)}: ${item.name}${officialMapLabel(item) ? ' · ' + officialMapLabel(item) : ''}`} onClick={event => svgBoundaryTap(event, item.line)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chooseBoundary(item.line, true); } }}><title>{item.name}</title></path>)}
        {boundaryPath && <><path d={boundaryPath} fillRule="evenodd" className={styles.boundaryHalo} /><path d={boundaryPath} fillRule="evenodd" className={styles.boundary} /></>}
        {measurePixels.length > 0 && <g className={styles.measureOverlay} data-revier-distance-measure="" role="img" aria-label={measuredLabel ? `${measuredLabel} Luftlinie` : 'Startpunkt der Abstandsmessung'}>
          {measurePixels.length === 2 && <><line className={styles.measureHalo} x1={measurePixels[0][0]} y1={measurePixels[0][1]} x2={measurePixels[1][0]} y2={measurePixels[1][1]} /><line className={styles.measureLine} data-revier-measure-line="" x1={measurePixels[0][0]} y1={measurePixels[0][1]} x2={measurePixels[1][0]} y2={measurePixels[1][1]} /></>}
          {measurePixels.map((point, index) => <g key={index} transform={`translate(${point[0]} ${point[1]})`} data-revier-measure-point={index + 1}><circle r="8" /><g transform={`rotate(${heading})`}><text textAnchor="middle" y="4">{index + 1}</text></g></g>)}
          {measurePixels.length === 2 && measuredLabel && <g transform={`translate(${(measurePixels[0][0] + measurePixels[1][0]) / 2} ${(measurePixels[0][1] + measurePixels[1][1]) / 2}) rotate(${heading})`}><text className={styles.measureLabel} textAnchor="middle" y="-13">{measuredLabel}</text></g>}
        </g>}
        {weatherPositionVisible && <g data-revier-wind-point="" className={styles.weatherPoint} transform={`translate(${weatherPosition[0]} ${weatherPosition[1]})`} role="img" aria-label={`Windprognose am gerundeten Modellpunkt für ${weatherStamp}${estimate ? ', geschätzt' : ''}: ${formatRevierWeatherNumber(wind.speedKmh)} km/h${wind.from ? ` aus ${wind.from}` : ''}`}><title>Ein einzelner Modellpunkt · kein flächiges Windfeld</title><circle r="9" fill="#f4dc90" stroke="#173e35" strokeWidth="2" /><circle r="3" fill="#173e35" /><g transform={`rotate(${heading})`}><text y="24" textAnchor="middle">{estimate}{formatRevierWeatherNumber(weatherEntry.temperature)} °C</text></g></g>}
        </g>
      </svg>
      {raster && <canvas ref={paintFrame} aria-hidden="true" data-revier-line-frame=""
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />}
      {renderPins()}
      </>}
      {sketch && !externalPanelOpen && <svg className={styles.sketchOverlay} viewBox={`0 0 ${viewport.width} ${viewport.height}`} role="img" aria-label={`Eigene Grenzskizze mit ${sketch.points.length} Punkten`}>
        {sketchPixels.length > 1 && <polyline points={sketchPixels.map(point => point.join(',')).join(' ')} />}
        {sketchPixels.length > 2 && <path d={`M${sketchPixels[sketchPixels.length - 1].join(',')} L${sketchPixels[0].join(',')}`} />}
        {sketchPixels.map((point, index) => <circle key={index} cx={point[0]} cy={point[1]} r={index === 0 ? 6 : 4} />)}
      </svg>}
      {trackMark && <span className={dayStyles.trackMark} role="img" aria-label="Fundort der Fährte"
        style={{left:trackMark[0],top:trackMark[1]}}><AppIcon name="paw" size={22} /></span>}
      {directionsVisible && (gpsWind || (sight || visible.compass) && !settingSight) && <GpsDirections
        compass={!settingSight && visible.compass}
        sight={!settingSight && sight} wind={gpsWind} heading={heading} stamp={weatherStamp} estimated={estimate}
        style={{ left: `${locationPosition[0] / viewport.width * 100}%`, top: `${locationPosition[1] / viewport.height * 100}%`,
          clipPath: googleActive ? `inset(0 0 ${Math.max(0, locationPosition[1] + 76 + 44 - viewport.height)}px 0)` : undefined }} />}
      {!externalPanelOpen && locationPositionVisible && <div className={styles.locationPoint} role="img" aria-label={`Dein einmalig bestimmter Standort, gemeldete Genauigkeit ${Math.ceil(visible.location.accuracy)} Meter`} style={{ left: `${locationPosition[0] / viewport.width * 100}%`, top: `${locationPosition[1] / viewport.height * 100}%` }} />}
    </div>
    {!externalPanelOpen && !panelOpen && visible.boundaryTap && <p className={styles.tapStatus} role={visible.boundaryTap.error ? 'alert' : 'status'} data-revier-map-selection-status="">{visible.boundaryTap.error || `Revier ${visible.boundaryTap.name} wird geöffnet …`}</p>}
    {resultKeys && !panelOpen && <span role="status" className={styles.screenReader}>{resultKeys.size} Suchtreffer auf der Karte hervorgehoben. Mit Region zur Übersicht.</span>}
    {matches && !panelOpen && <div className={styles.hitChoices} role="group" aria-label="Mehrere Flächen an dieser Stelle" data-revier-boundary-hits="">
      <div><strong role="status">{matches.hits.length} Flächen an dieser Stelle</strong>
        <button type="button" aria-label="Flächenauswahl schliessen" onClick={() => resolveBoundaryHit(null)}><Glyph name="close" size={18} /></button>
      </div>
      <div>{matches.hits.map(item => {
        const source = !item.own && getRevierBoundarySourceById(item.boundarySource?.sourceId);
        const numberLabel = officialMapLabel(item);
        const label = item.own ? 'Eigenes Revier' : item.kind === 'territory' ? source?.area || source?.region || 'Revier' : boundaryKindLabel(item.kind, item);
        return <button type="button" key={item.key} onClick={() => resolveBoundaryHit(item)}>
          <strong>{item.own ? revierChoiceLabel(item, territories) : item.name}</strong>
          <small>{numberLabel || label}{!numberLabel && !item.own && matches.hits.some(line => line !== item && !line.own && line.name === item.name &&
            line.boundarySource?.sourceId === item.boundarySource?.sourceId) ? ' · Nr. ' + item.id : ''}</small>
        </button>;
      })}</div>
    </div>}
    {dock && <DayButton buttonRef={dayButton} area={territory} point={weather.areaPoint} disabled={disabled || visible.pending} onClick={() => openDay()} />}
    {!externalPanelOpen && hasDay && visible.layerPanel === 'day' && <aside data-revier-day="" data-revier-editor=""
      className={`${styles.panel} ${dayStyles.panel}`} aria-label="Tagesüberblick"
      onKeyDown={event => { if (event.key === 'Escape' && dayCurrent()) closeLayers(); }}>
      <div className={styles.panelTitle} data-revier-editor-title=""><h2>Heute im Revier</h2>
        <button type="button" ref={layersClose} aria-label="Tagesüberblick schliessen" onClick={closeLayers}><Glyph name="close" size={18} /></button>
      </div>
      <RevierDay key={JSON.stringify([accountKey, territory.id])} area={territory} point={weather.areaPoint}
        accountKey={accountKey} start={visible.dayStart} isCurrent={dayCurrent}
        weatherLabel={weatherLabel} weatherEntry={weather.data?.entries[0] || null} onWeather={() => openWeather('day')}
        onInspect={(item, check) => dayCurrent() && territory.facilities.includes(item) && onInspectFacility?.(item, check)}
        onView={onDayView} onChoose={chooseTrackPoint} onShow={showTrack} onClear={() => {
          if (dayCurrent()) update(previous => ({...previous, dayStart:{section:'tracks'}}));
        }} />
    </aside>}
    {!selectionPreview && <div className={styles.quickTools} role="group" aria-label="Revierinformationen">
      <button ref={weatherButton} type="button" className={styles.weatherControl} title={`Wind & Wetter · ${weatherDescription}`} aria-label="Wind & Wetter" aria-description={weatherLabel + ' · ' + weatherDescription} aria-expanded={visible.weatherOpen} data-revier-map-weather-control="" data-weather-phase={weather.phase} data-weather-automatic={weather.automatic ? 'true' : 'false'} disabled={disabled || externalPanelOpen || visible.pending || !!sketch} onClick={() => openWeather('map')}>{weatherSymbol ? <WeatherSymbol code={weatherSymbol} size={23}/> : <AppIcon name="wind" size={21} />}<small aria-hidden="true">{weatherEntry ? `${estimate}${formatRevierWeatherNumber(weatherEntry.temperature)}°C` : weather.phase === 'loading' ? '…' : '–'}</small><i className={styles.weatherDot} aria-hidden="true" /></button>
    </div>}
    {dock && (focused
      ? <button type="button" ref={leaveButton} className={styles.leaveMap} aria-label="Vollbild beenden"
          onClick={() => changeFieldMode(null)}><Glyph name="shrink" size={18} />Zurück</button>
      : <button type="button" ref={moreButton} className={styles.moreTools} aria-label="Weitere Kartenwerkzeuge"
          aria-expanded={expanded} aria-controls="revier-field-tools" disabled={disabled || visible.pending}
          onClick={() => changeFieldMode(expanded ? null : 'more')}>
          <Glyph name={expanded ? 'close' : 'more'} size={21} /><small>Mehr</small>
        </button>)}
    <div ref={toolRow} className={styles.tools} role="group" aria-label="Kartensteuerung" id={dock ? 'revier-field-tools' : undefined} hidden={dock && !expanded}>
      {expanded && <button type="button" className={styles.toolLabel} aria-label="Karte im Vollbild anzeigen"
        disabled={disabled || visible.pending} onClick={() => changeFieldMode('focus')}><Glyph name="expand" size={20} /><small>Vollbild</small></button>}
      <button ref={placeButton} type="button" className={styles.toolLabel} title="Ort oder Postleitzahl suchen" aria-label="Ort suchen" aria-expanded={visible.placeOpen} disabled={disabled || externalPanelOpen || visible.pending || !googleActive || !!sketch} onClick={() => togglePlaceSearch()}><Glyph name="search" size={20} /><small aria-hidden="true">Ort</small></button>
      <button ref={mapsButton} type="button" className={styles.toolLabel} title="Kartenansicht wählen" aria-label="Kartenebenen" aria-expanded={visible.layerPanel === 'maps'} disabled={disabled || visible.pending || !!sketch} onClick={() => toggleLayers('maps')}><Glyph name="layers" size={20} /><small aria-hidden="true">Ebenen</small></button>
      <button ref={layersButton} type="button" className={styles.toolLabel} title="Filter, Messen und Zeichnen" aria-label="Kartenwerkzeuge" aria-expanded={visible.layerPanel === 'tools'} disabled={disabled || visible.pending || !!sketch} onClick={() => toggleLayers('tools')}><Glyph name="extras" size={20} /><small aria-hidden="true">Extras</small></button>
      <button type="button" title="Vergrössern" aria-label="Karte vergrössern" disabled={disabled || view.zoom >= 18} onClick={() => { if (active()) { clearGesture(); update(previous => ({ ...previous, view: zoomRevierMapView(view, cameraDimensions, 1), tileError: false, selected: null, selectedBoundary: null })); } }}><Glyph name="zoomIn" /></button>
      <button type="button" title="Verkleinern" aria-label="Karte verkleinern" disabled={disabled || view.zoom <= 3} onClick={() => { if (active()) { clearGesture(); update(previous => ({ ...previous, view: zoomRevierMapView(view, cameraDimensions, -1), tileError: false, selected: null, selectedBoundary: null })); } }}><Glyph name="zoomOut" /></button>
      <button type="button" className={styles.fitTarget} title={selectionPreview ? "Region anzeigen" : "Ganzes Revier anzeigen"} aria-label={selectionPreview ? "Region anzeigen" : "Ganzes Revier anzeigen"} disabled={disabled} onClick={() => { if (active()) { if (outlines && onResetOutline) { onResetOutline(); return; } clearGesture(); update(previous => ({ ...previous, view: selectionPreview ? previewFit || fit : fit, results: null, cameraIntent: {}, heading: 0, tileError: false, selected: null, selectedBoundary: null })); } }}><Glyph name={selectionPreview ? "region" : "fit"} size={20} /><small aria-hidden="true">{selectionPreview ? 'Region' : 'Revier'}</small></button>
      {!selectionPreview && <button type="button" className={styles.fitTarget} title={`Region ${getExamProfileDetails(territory)?.region.name || territory.region} anzeigen`} aria-label="Region anzeigen" disabled={disabled || externalPanelOpen || visible.pending || !!sketch || !!measure || visible.placing || !visible.official || official.phase !== 'ready' || !regionalFit} onClick={showRegion}><Glyph name="region" size={20} /><small aria-hidden="true">Region</small></button>}
    </div>
    {roseVisible && <button type="button" className={windRoseStyles.control} title={roseKnown ? 'Windrose · nach Norden ausrichten' : 'Kartenausrichtung nicht verfügbar'} aria-label={!roseKnown ? 'Kartenausrichtung nicht verfügbar' : rotationAvailable ? 'Karte nach Norden ausrichten' : heading ? `Karte um ${Math.round(heading)} Grad gedreht` : 'Norden ist oben'} disabled={disabled || visible.pending || !rotationAvailable || !roseKnown} onClick={() => { if (!active() || choice.current !== choiceVersion || stateRef.current.pending || drawingNow() || googleActive && (!stateRef.current.orientationKnown || !stateRef.current.rotationSupported)) return; rotateMap(0); }}><RevierWindRose wind={wind} heading={heading} known={roseKnown} /><small>{weatherEntry && wind ? `${estimate}${wind.from || (wind.calm ? 'Still' : 'Wind')} · ${Math.round(wind.speedKmh)} km/h` : roseKnown ? 'Norden' : 'Unbekannt'}</small>{pickedHour
      ? <small data-map-forecast-time={pickedHour.time} className={windRoseStyles.forecastTime}>{weatherStamp}{estimate && ' · geschätzt'}</small>
      : roseKnown && weatherEntry && <small className={windRoseStyles.forecastTime}>{weatherKind === 'area' ? 'Prognose' : weatherLabel}<span> · {revierWeatherTime(weatherEntry.time)}</span></small>}</button>}
    {!externalPanelOpen && visible.placeOpen && <aside className={`${styles.panel} ${styles.placePanel}`} aria-label="Ortssuche" data-revier-editor="" onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && !event.nativeEvent?.isComposing && active() && choice.current === choiceVersion) { event.preventDefault(); event.stopPropagation(); closePlaceSearch(); } }}>
      <div className={styles.panelTitle} data-revier-editor-title=""><h2>Ort suchen</h2><button type="button" aria-label="Ortssuche schliessen" onClick={closePlaceSearch}><Glyph name="close" size={18} /></button></div>
      <form onSubmit={event => { event.preventDefault(); if (active() && choice.current === choiceVersion && stateRef.current.placeOpen) void placeSearch.search(); }}>
        <label htmlFor="revier-place-query">Ort oder Postleitzahl</label><div className={styles.placeQuery}><input ref={placeInput} id="revier-place-query" type="search" value={placeSearch.query} maxLength={120} placeholder={czechView ? 'z. B. Brno, Plzeň, Ostrava' : 'z. B. Valens, Innsbruck, Freiburg'} autoComplete="off" onChange={event => placeSearch.setQuery(event.target.value)} /><button type="submit" disabled={placeSearch.status === 'searching' || !placeSearch.query.trim()}>Suchen</button></div>
      </form>
      {placeSearch.status === 'searching' && <p role="status">Ort wird gesucht …</p>}{placeSearch.status === 'empty' && <p role="status">Kein passender Ort gefunden. Ergänze die Postleitzahl oder das Land.</p>}{placeSearch.error && <p role="alert">{placeSearch.error}</p>}
      {placeSearch.results.length > 0 && <><ul className={styles.placeResults} aria-label="Gefundene Orte">{placeSearch.results.map(result => <li key={result.id}><button type="button" onClick={() => placeSearch.choose(result.id)}><Glyph name="pin" size={19} /><span>{result.label}</span></button></li>)}</ul><p className={styles.panelNote}>Suchergebnisse: <a href="https://maps.google.com/" target="_blank" rel="noopener noreferrer">Google Maps</a></p></>}
      <p className={styles.panelNote}>{territory.country === 'CZ' ? 'Tschechien.' : 'Schweiz · Österreich · Deutschland.'} Wähle einen Treffer, um die Karte dort zu öffnen. Der Ortsname legt keine Reviergrenze fest.</p><details className={styles.sourceDetails}><summary>Suchquelle und Datenschutz</summary><p>Erst mit «Suchen» wird dein Suchtext an Google gesendet. Die Suche speichert keinen Heimatort und ändert dein Revier nicht.</p><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google-Datenschutzhinweise</a></details>
    </aside>}
    {!selectionPreview && <RevierMapWeather weather={weather} entry={weatherEntry} country={territory.country} open={visible.weatherOpen} hidden={externalPanelOpen || !visible.weatherOpen && panelOpen} disabled={disabled || visible.pending} triggerRef={weatherButton}
      target={visible.weatherTarget} points={weatherPoints} onTarget={selectWeatherPoint}
      gpsState={{ loading: weatherGps.status === 'locating', error: weatherGps.error }}
      onClose={() => { if (weatherAction()) update(previous => ({ ...previous, weatherOpen: false })); }}
      onLoad={() => { if (weatherAction()) void weather.load(); }}
      onAutomaticChange={event => { if (weatherAction()) weatherRef.current.changeAutomatic(event); }}
      onMapHour={showHourOnMap} onFirstHour={returnToFirstHour}
      onSelect={time => { if (weatherAction() && stateRef.current.hourChoice === visible.hourChoice && weather.forecastRevision && weatherRef.current.forecastRevision === weather.forecastRevision && weatherRef.current.data?.entries.some(entry => entry.time === time)) update(previous => ({ ...previous, hourChoice: { time } })); }}
      onFit={() => { if (weatherAction() && weather.forecastRevision && weatherRef.current.forecastRevision === weather.forecastRevision && weatherRef.current.data && weather.point) update(previous => ({ ...previous, weatherOpen: false, weatherFocus: { revision: weather.forecastRevision }, view: clampRevierMapView({ center: [weather.point.lon, weather.point.lat], zoom: Math.max(view.zoom, 12) }, cameraDimensions), cameraIntent: {} })); }}
      onInfo={typeof onInfo === 'function' ? () => { if (weatherAction()) onInfo(); } : undefined}
    />}
    {permissionOpen && <aside className={styles.mapPermission} aria-label="Optionaler Kartenhintergrund"><strong>{background.label}</strong><p>{background.kind === 'google' ? 'Google erhält IP-Adresse, Kartenausschnitt und angezeigte Koordinaten.' : `${background.id === 'ch-swissimage' ? 'swisstopo' : background.provider} erhält IP-Adresse und Kartenausschnitt.`}</p>{locationMessage && <p className={styles.permissionLocation} role="status">{locationMessage}</p>}<div className={styles.permissionActions}><button type="button" aria-label={background.kind === 'google' ? `${background.label} laden` : 'Kartenhintergrund laden'} disabled={disabled || visible.pending} onClick={() => loadBackground(background)}>Karte laden</button><button type="button" aria-label="Nur Grenzen anzeigen" disabled={disabled} onClick={() => update(previous => ({ ...previous, permissionDismissed: true }))}>Später</button></div><details className={styles.permissionDetails}><summary>Datenschutz & Bildstand</summary><p>{background.provider} erhält beim Laden deine IP-Adresse und den Kartenausschnitt. {background.kind === 'google' ? 'Googles Kartensoftware verarbeitet auch die genauen angezeigten Grenz- und Eintragskoordinaten. Namen und Kommentare werden nicht als Objektdaten übergeben.' : 'Namen, Kommentare und genaue Grenzlinien werden nicht mitgesendet.'} {background.dateHint}</p></details></aside>}
    {showBoundaryHint && !selectionPreview && <div className={styles.boundaryActions} data-revier-boundary-actions="">
      <button className={styles.boundaryHint} type="button" disabled={disabled} onClick={() => { if (active()) onBoundary?.(); }}>{missingBoundaryLabel}</button>
      {swissRegion?.code === 'SG' && <a className={styles.officialMapLink} href={swissRegion.mapUrl} target="_blank" rel="noopener noreferrer" onClick={event => { if (!active() || sketchOwner.current !== sketchScope || choice.current !== choiceVersion) event.preventDefault(); }}>Amtliche Jagdkarte öffnen ↗</a>}
    </div>}
    {!externalPanelOpen && visible.layerPanel === 'maps' && <aside className={styles.panel} aria-label="Kartenebenen" data-revier-basemaps="" onKeyDown={event => {
      if (event.key !== 'Escape' || !layerAction('maps')) return;
      event.preventDefault();
      event.stopPropagation();
      closeLayers();
    }}>
      <div className={styles.panelTitle}><strong>Kartenansicht</strong><button ref={layersClose} type="button" aria-label="Kartenebenen schliessen" onClick={closeLayers}><Glyph name="close" size={18} /></button></div>
      <p className={styles.mapPrivacy}>Beim Laden erhält der Anbieter IP-Adresse und Kartenausschnitt.{googleConfiguration && ' Google Maps verarbeitet auch angezeigte Koordinaten.'}</p>
      <div className={styles.backgrounds} role="group" aria-label="Kartenhintergrund wählen">
        {backgrounds.map(item => <button key={item.id} type="button" disabled={disabled || visible.pending}
          data-map-choice={item.id} aria-description={item.id === 'google-hybrid' ? 'Hybrid · Satellitenbild mit Beschriftung' : undefined} aria-label={`${item.label} laden`} aria-pressed={visible.map && background.id === item.id}
          onClick={() => { if (layerAction('maps')) { layersReturn.current = origin; loadBackground(item); } }}>
          <RevierMapPreview id={item.id} />
        </button>)}
        <button type="button" data-map-choice="none" aria-label="Kartenhintergrund ausschalten" aria-pressed={!visible.map} disabled={disabled || visible.pending}
          onClick={() => {
            if (!layerAction('maps')) return;
            layersReturn.current = origin;
            update(previous => ({ ...previous, map: false, permissionDismissed: true, layerPanel: false, tileError: false, heading: 0, orientationKnown: false, rotationSupported: false }));
          }}><RevierMapPreview id="none" /></button>
      </div>
    </aside>}
    {!externalPanelOpen && visible.layerPanel === 'tools' && <aside className={styles.panel} aria-label="Kartenwerkzeuge" data-revier-layers="" onKeyDown={event => {
      if (event.key !== 'Escape' || !layerAction()) return;
      event.preventDefault();
      event.stopPropagation();
      closeLayers();
    }}>
      <div className={styles.panelTitle}><strong>Werkzeuge</strong><button ref={layersClose} type="button" aria-label="Kartenwerkzeuge schliessen" onClick={closeLayers}><Glyph name="close" size={18} /></button></div>
      <section className={styles.layerSection} aria-label="Revierwerkzeuge"><h3 className={styles.layerCurrent}>{territory.name}</h3>
      {areaLabel && <p className={styles.panelNote} data-revier-map-area="">Fläche · {areaLabel}</p>}
        <div className={styles.layerActions} role="group" aria-label="Grenze und Messung">
          {!selectionPreview && <button type="button" className={styles.layerAction} title="Reviergrenze verwalten" aria-label="Reviergrenze verwalten" disabled={disabled || externalPanelOpen || visible.pending || !!sketch} onClick={() => { if (layerAction()) { update(previous => ({ ...previous, layerPanel: false, selected: null, selectedBoundary: null, placing: false })); onBoundary?.(); } }}><Glyph name="pin" size={20} /><span>Grenze</span></button>}
          {!selectionPreview && typeof onSketchBoundary === 'function' && <button type="button" className={styles.layerAction} title="Eigene Grenze zeichnen" aria-label="Eigene Grenze zeichnen" aria-pressed={!!sketch} disabled={disabled || externalPanelOpen || visible.pending || !!sketch} onClick={() => { if (layerAction()) startSketch(); }}><Glyph name="draw" size={20} /><span>Zeichnen</span></button>}
          <button type="button" className={styles.layerAction} title="Abstand messen" aria-label="Abstand messen" disabled={disabled || externalPanelOpen || visible.pending || !!sketch} onClick={startMeasurement}><AppIcon name="ruler" size={20} /><span>Abstand messen</span></button>
          {!selectionPreview && visible.location && <button type="button" className={styles.layerAction} aria-label="Sichtfeld per Handykompass"
            aria-pressed={!!visible.compass} aria-describedby="revier-compass-hint"
            disabled={disabled || externalPanelOpen || visible.pending || !!sketch || (!visible.compass && (!roseKnown || location.status === 'locating' || !!location.error))}
            onClick={() => setSightMode(visible.compass ? 'off' : 'auto')}><AppIcon name="eye" size={20} /><span>{visible.compass ? 'Sichtfeld aus' : 'Sichtfeld'}</span></button>}
        </div>
        {!selectionPreview && visible.location && <>
          <p className={styles.panelNote} id="revier-compass-hint">Sichtfeld mit Handykompass · Handy flach halten. Blau zeigt ungefähr, wohin die obere Bildschirmkante weist. Nur auf diesem Gerät, ohne Geländeprüfung.</p>
          <button type="button" className={styles.textButton} aria-label="Sichtfeld ausrichten" disabled={!roseKnown || location.status === 'locating' || !!location.error}
            onClick={() => setSightMode('manual')}>Richtung selbst wählen</button>
          {sight && <button type="button" className={styles.textButton} onClick={() => setSightMode('off')}>Sichtfeld entfernen</button>}
        </>}
        {outlines ? <p className={styles.layerStatus} role="status">{outlines.source.title} · nur Grenzlinien</p> : czechView ? <p className={styles.layerStatus} role="status">NLI · {czech.layer ? 'Grenzen eingeblendet' : 'Grenzen über die Karte laden'}. Nur zur Orientierung.</p> :
        <p className={styles.layerStatus} role="status">
          {!visible.official ? 'Amtliche Ebene ausgeblendet. ' : official.phase === 'loading'
            ? official.progress?.pagesTotal ? `${territory.country === 'AT' && territory.region === 'K' ? 'Kärnten' : 'Karte'}: ${official.progress.pagesDone} von ${official.progress.pagesTotal} Kartenteilen … ` : 'Amtliche Grenzen werden geladen … '
            : official.phase === 'error' ? `${official.error} `
            : official.phase !== 'ready' ? 'Für diese Region fehlen amtliche Grenzdaten. '
            : officialCounts.unsupported > 0 ? `${officialCounts.unsupported} nicht darstellbar. ` : ''}
          Teilabdeckung · Grenzstand rechtlich nicht bestätigt.
        </p>}
      </section>
      <h3 className={styles.layerHeading}>Auf der Karte</h3>
      <div className={styles.layerList}>
        {!selectionPreview && <LayerToggle layer="facilities" label="Einrichtungen" icon="home" count={territory.facilities.length} checked={visible.facilities} disabled={disabled || visible.pending} onChange={changeLayer} />}
        {!selectionPreview && <LayerToggle layer="observations" label="Sichtungen" icon="eye" count={territory.observations.length} checked={visible.observations} disabled={disabled || visible.pending} onChange={changeLayer} />}
        {!selectionPreview && <LayerToggle layer="others" label="Weitere eigene Reviere" icon="foldedMap" count={ownLines.length} checked={visible.others} disabled={disabled || visible.pending} onChange={changeLayer} />}
        {!outlines && !czechView && <LayerToggle layer="official" icon="region" checked={visible.official} disabled={disabled || visible.pending} onChange={changeLayer}
          label={hernePreview || herneCount ? 'Herne · Jagdbezirke und befriedete Bezirke' : muensterPreview || muensterCount ? 'Münster · Umrisse zur Orientierung' : zhPreview || (zhCounts && officialDatasets.length === 1) ? 'Amtliche Grenzobjekte · Reviere und Flächen ohne Jagdbezirk' : archivePreview || historicalDistricts ? 'Historische Jagdbezirke · März 2004' : frSectors ? 'Wildsektoren · keine Pachtreviere' : zugDistricts ? 'Jagdbezirke · keine Pachtreviere' : hasNeighbour ? 'Jagdbezirke und Referenzflächen' : forestCount ? 'Jagdbezirke und Staatsforste' : hasOnlyDistricts ? 'Jagdbezirke' : hasBern ? officialDatasets.length === 1 ? 'Wildräume · keine Pachtreviere' : 'Amtliche Grenzobjekte, Wildräume und weitere Gebiete' : hasApetlon || hasChemnitz ? officialCounts.protectedAreas ? 'Amtliche Grenzobjekte, weitere Gebiete und Referenzfläche' : 'Amtliche Grenzobjekte und Referenzfläche' : hasStGallen ? 'Amtliche Grenzobjekte und weitere Gebiete' : 'Amtliche Grenzobjekte und Banngebiete / Schongebiete'} />}
      </div>
      {(official.phase === 'error' || official.failures?.length > 0) && <><p className={styles.panelNote}>Einzelne Grenzquellen konnten nicht geladen werden.</p><button type="button" className={styles.textButton} onClick={() => { if (layerAction()) void official.reload(); }}>Amtliche Grenzen erneut laden</button></>}
      <div className={styles.frameActions}>
        {!selectionPreview && territory.facilities.length + territory.observations.length > 0 &&
          <button type="button" aria-label="Einträge anzeigen" title="Auf eingeblendete Einrichtungen und Sichtungen zoomen" disabled={disabled || visible.pending || !entryFit} onClick={showEntries}>
            <Glyph name="fit" size={18} />Einträge anzeigen
          </button>}
        <button type="button" aria-label="Alle Grenzen anzeigen" disabled={disabled || visible.pending || !everyFit || visible.official && official.phase === 'loading'} onClick={() => {
          if (!layerAction() || !everyFit || cameraIdentity.current !== cameraToken || shownLinesRef.current !== shownLines ||
              visible.official && official.phase === 'loading' || visible.others !== stateRef.current.others || visible.official !== stateRef.current.official) return;
          layersReturn.current = origin;
          update(previous => ({ ...previous, view: everyFit, cameraIntent: {}, heading: 0, tileError: false, selected: null, selectedBoundary: null, layerPanel: false }));
        }}><Glyph name="region" size={18} />Alle Grenzen anzeigen</button>
      </div>
      {rotationAvailable && <div className={styles.rotationControl}><label htmlFor="revier-map-heading">Karte drehen <output htmlFor="revier-map-heading">{Math.round(heading)}°</output></label><input id="revier-map-heading" aria-label="Kartendrehung" type="range" min="0" max="360" step="1" value={heading} disabled={visible.pending || !!sketch || visible.placing} onChange={event => { const value = event.target.value; if (typeof value === 'string' && /^(?:0|[1-9]\d{0,2})$/.test(value)) rotateMap(Number(value), true); }} /><button type="button" className={styles.textButton} disabled={visible.pending} onClick={() => rotateMap(0, true)}>Norden</button></div>}
      {googleActive && !visible.rotationSupported && <p className={styles.panelNote}>Falls Google Maps hier nicht frei dreht: Wähle ein Luftbild oder schalte den Kartenhintergrund aus. Dort kannst du mit zwei Fingern zoomen und drehen.</p>}
    </aside>}
    {selectedBoundary && <aside className={`${styles.panel} ${styles.selection}`} aria-label={isHerne(selectedBoundary) ? "Umriss in Herne" : isMuensterOutline(selectedBoundary) ? "Umriss in Münster" : isHistoricalDistrict(selectedBoundary) ? "Historischer Jagdbezirk" : isWildSector(selectedBoundary) ? "Ausgewählter Wildsektor" : "Ausgewählte Reviergrenze"} data-revier-editor=""><div className={styles.panelTitle} data-revier-editor-title=""><strong>{selectedBoundary.name}</strong><button type="button" aria-label={isHerne(selectedBoundary) || isMuensterOutline(selectedBoundary) ? "Umriss schliessen" : isHistoricalDistrict(selectedBoundary) ? "Archivansicht schliessen" : isWildSector(selectedBoundary) ? "Wildsektor schliessen" : "Reviergrenze schliessen"} disabled={visible.pending} onClick={closeBoundarySelection}><Glyph name="close" size={18} /></button></div><p>{selectedBoundary.own ? 'Weiteres eigenes Revier' : selectedBoundary.kind === 'territory' ? officialMapLabel(selectedBoundary) || 'Amtliches Grenzobjekt im datierten Quelldatensatz.' : isHerne(selectedBoundary) ? 'Umriss der Stadt Herne · nur zur Orientierung. Keine Revierübernahme. Die Jagdbezirke überlappen sich.' : isStateForest(selectedBoundary) ? 'Staatsforst laut Kreiskarte · nur zur Orientierung. Keine Revierübernahme.' : isWildSector(selectedBoundary) ? 'Wildsektor · kein Pachtrevier. Keine Revierübernahme oder Auskunft über Schutzgebiete.' : isMuensterOutline(selectedBoundary) ? (selectedBoundary.name.endsWith(' · Jagd-Bogen') ? 'Jagdbogen · Teilgebiet eines Jagdbezirks. Nur zur Orientierung.' : 'Umriss der Stadt Münster · nur zur Orientierung.') : isHistoricalDistrict(selectedBoundary) ? 'Historischer Jagdbezirk. Heutige Pachtgrenzen und Jagdrechte sind nicht bestätigt.' : isZugDistrict(selectedBoundary) ? 'Jagdbezirk für die jährliche Jagdplanung · kein Pachtrevier. Keine Revierübernahme. Diese Ebene zeigt keine Schutzgebietsregeln.' : isNeighbour(selectedBoundary) ? 'Bezeichnung mit Bezug zum Nachbarkreis · nur zur Orientierung. Keine Revierübernahme.' : isApetlon(selectedBoundary) ? 'Referenzfläche Apetlon · kein Jagdrevier. Keine Revierübernahme.' : isKaerntenGehege(selectedBoundary) ? 'Gehege laut Originaltyp · Referenzobjekt ohne Revierübernahme. Diese Einstufung weist keine Schutzgebietsregeln aus; überlagernde Regeln gesondert prüfen.' : isBernWildraum(selectedBoundary) ? 'Wildraum für die grossräumige Wildbewirtschaftung · kein Pachtrevier. Diese Ebene weist keine Schutzgebietsregeln aus. Keine Revierübernahme oder Bestätigung einer Jagdberechtigung.' : isZurichReference(selectedBoundary) ? ZURICH_NOTICE : isChemnitzReference(selectedBoundary) ? 'Referenzfläche laut Quelldatensatz · Rolle nicht näher klassifiziert. Keine Revierübernahme; örtliche Berechtigungen werden damit nicht bestätigt.' : selectedBoundary.boundarySource?.sourceId === 'ch-sg-jagdreviere-20240819' ? `${selectedBoundary.category} laut Quelldatensatz · keine Revierübernahme. Die örtlichen Regeln sind gesondert zu prüfen.` : selectedBoundary.kind === 'special-area' ? 'Schongebiet laut Quelldatensatz · keine Revierübernahme. Die örtlichen Regeln sind damit nicht bestätigt.' : 'Banngebiet · kein Jagdrevier und keine Revierübernahme.'}</p><p className={styles.panelNote}>{hasDistrictCredit(selectedBoundary.boundarySource?.sourceId) ? <RevierDistrictCredit sourceId={selectedBoundary.boundarySource.sourceId} /> : getRevierBoundaryAttribution(selectedBoundary.boundarySource)}{selectedBoundary.boundarySource?.changed && ' · eigene Bearbeitung'}</p>{getRevierBoundaryDateNotice(selectedBoundary.boundarySource?.sourceId) && <p className={styles.panelNote}>{getRevierBoundaryDateNotice(selectedBoundary.boundarySource?.sourceId)}</p>}{visible.boundaryError && <p role="alert">{visible.boundaryError}</p>}{boundaryName ? <form className={styles.boundaryNameForm} onSubmit={submitBoundaryName}>
        <p>Der Originalname ist länger als 80 Zeichen. Wähle einen kurzen Namen für deine eigene Revierkopie. Die Herkunft bleibt erhalten.</p>
        <label>Name im Revierkonto<input ref={boundaryNameInput} aria-label="Name im Revierkonto" required maxLength={80} value={boundaryName.name} disabled={disabled || visible.pending} onChange={changeBoundaryName} /></label>
        <button type="submit" className={styles.textButton} disabled={disabled || visible.pending}>{visible.pending ? 'Revier wird geöffnet …' : 'Revier öffnen'}</button>
        <button type="button" className={styles.textButton} disabled={disabled || visible.pending} onClick={cancelBoundaryName}>Zur Reviergrenze</button>
      </form> : (selectedBoundary.own && typeof onSelectTerritory === 'function' || officialChoice(selectedBoundary) && typeof onChooseTerritory === 'function') && <button type="button" className={styles.textButton} disabled={disabled || visible.pending} onClick={() => void (selectedBoundary.own ? openOwnBoundary(selectedBoundary, visible.boundaryTicket) : openOfficialBoundary(selectedBoundary, visible.boundaryTicket))}>{visible.pending ? 'Revier wird geöffnet …' : 'Dieses Revier öffnen'}</button>}<BoundarySources source={getRevierBoundarySourceById(selectedBoundary.boundarySource?.sourceId)} /></aside>}
    {selected.length > 0 && <aside className={`${styles.panel} ${styles.selection}`} aria-label="Ausgewählte Karteneinträge"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeEntrySelection(); } }}
      data-revier-pin-card={selected.length === 1 ? "single" : "group"}>
      <div className={styles.panelTitle}><strong>{selected.length > 1 ? `${selected.length} Einträge` : 'Dein Eintrag'}</strong><button type="button" ref={pinClose} aria-label="Karteneinträge schliessen" disabled={visible.pending} onClick={closeEntrySelection}><Glyph name="close" size={18} /></button></div>
      {selected.map(({ kind, record }) => {
        const observedTime = kind === 'observation' ? observationDisplayTime(record.observedAt) : null;
        const label = kind === 'facility' ? `Einrichtung ${record.name}` : `Sichtung ${record.species}`;
        const canEdit = typeof entryCallbacks[entryCallbackKey(kind, false)] === 'function';
        const canRemove = typeof entryCallbacks[entryCallbackKey(kind, true)] === 'function';
        const canObserve = kind === 'facility' && typeof onCreateAt === 'function' && validEntryPosition(record.position);
        const request = entryRequest?.kind === kind && entryRequest.record === record ? entryRequest : null;
        return <article key={`${kind}:${record.id}`}>
        <strong>{kind === 'facility' ? record.name : <><RevierObservationSpeciesLabel label={record.species} portrait={typeof observationSpeciesMatcher === 'function' ? observationSpeciesMatcher(record.species) : null} isCurrent={() => entryActionCurrent('observation', record) && isObservationSpeciesCurrent(record) === true} />{` · ${record.count}`}</>}</strong>
        {kind === 'facility' ? record.name !== facilityLabels[record.type] && <small>{facilityLabels[record.type]}</small> : <small>Eigene Sichtung</small>}
        {kind === 'observation' && <small>{observedTime ? <time dateTime={record.observedAt}>{observedTime}</time> : 'Zeitpunkt nicht verfügbar'}</small>}
        {(canObserve || canEdit || canRemove || onMoveEntry || request) && <>
          <div className={styles.entryActions} data-revier-pin-actions="">
            {canObserve && <button type="button" data-revier-sighting-here="" aria-label={`Sichtung hier eintragen · ${label}`} disabled={disabled || visible.pending || !!entryRequest?.confirm} onClick={() => void runEntryAction(kind, record, 'observe')}><AppIcon name="eye" size={19} />Sichtung hier eintragen</button>}
            {typeof onMoveEntry === 'function' && <button type="button" aria-label={`${label} verschieben`} disabled={disabled || visible.pending || !!entryRequest?.confirm} onClick={() => beginMove(kind, record)}><Glyph name="move" size={19} />Verschieben</button>}
            {canEdit && <button type="button" aria-label={`${label} bearbeiten`} disabled={disabled || visible.pending} onClick={() => void runEntryAction(kind, record)}><Glyph name="draw" size={18} />Bearbeiten</button>}
            {canRemove && <button type="button" aria-label={`${label} entfernen`} disabled={disabled || visible.pending} onClick={() => requestEntryRemoval(kind, record)}><Glyph name="trash" size={18} />Entfernen</button>}
          </div>
          {request && <div className={styles.entryConfirmation}>
            {request.confirm && <><p>Diese {kind === 'facility' ? 'Einrichtung' : 'Sichtung'} entfernen?</p><small>Die Änderung wird erst mit dem Speichern im Konto gesichert.</small><div className={styles.entryActions}><button type="button" disabled={disabled || visible.pending || !canRemove} onClick={() => void runEntryAction(kind, record, 'remove', request)}>Entfernen bestätigen</button><button type="button" disabled={disabled || visible.pending} onClick={() => keepEntry(request)}>Behalten</button></div></>}
            {request.error && <p role="alert">{request.error}</p>}
          </div>}
        </>}
        {kind === 'facility' && hasDay && onInspectFacility &&
          <button className={dayStyles.inspect} type="button" disabled={disabled || visible.pending || !!entryRequest?.confirm}
            onClick={() => openDay(record)}><AppIcon name={record.type === 'wildkamera' ? 'camera' : 'calendar'} size={18} />
            {record.type === 'wildkamera' ? 'Batterie & Kontrolle' : 'Kontrolle & Schäden'}</button>}
        {kind === 'facility' && visible.observations && territory.observations.length > 0 &&
          <NearbySightings position={record.position} observations={territory.observations} displayTime={observationDisplayTime} />}
        <details className={styles.pinDetails}>
          <summary>{record.note ? 'Notiz & Details' : 'Details'}</summary>
          {record.note && <p>{record.note}</p>}
          <RevierCoordinateCopy record={record} scopeKey={entryScope} disabled={disabled || visible.pending} isCurrent={() => entryActionCurrent(kind, record) && isCoordinateCopyCurrent(kind, record) === true} actionsClassName={styles.entryActions} textClassName={styles.panelNote} />
        </details>
      </article>; })}
      {typeof onCreateAt === 'function' && selected.some(item => item.kind === 'facility') && <button type="button" className={styles.entryAdd} disabled={disabled || visible.pending} onClick={addFacilityFromSelection}><Glyph name="plus" size={18} />Einrichtung hinzufügen</button>}
    </aside>}
    {!externalPanelOpen && settingSight && <div className={`${styles.placingHint} ${styles.measureHint}`} role="status" data-revier-sight-prompt="">
      <strong>{!roseKnown ? 'Kartenausrichtung fehlt' : measure.near ? 'Weiter vom GPS-Punkt weg tippen' : 'Blickrichtung antippen'}</strong>
      <span>{measure.ambiguousView === cameraToken ? 'Mehrere Orte. Vergrössere die Karte.' : 'Blaues Sichtfeld ab GPS · symbolisch, ohne Geländeprüfung.'}</span>
      <div>
        <button type="button" disabled={disabled || visible.pending || !roseKnown} onClick={() => addMeasurementPoint(view.center)}>Zur Kartenmitte</button>
        <button type="button" disabled={disabled || visible.pending} onClick={endMeasurement}>Abbrechen</button>
      </div>
    </div>}
    {!externalPanelOpen && measure && !settingSight && <div className={`${styles.placingHint} ${styles.measureHint}`} role="status" data-revier-map-measure="">
      <strong>{measuredLabel ? `${measuredLabel} · Luftlinie` : 'Abstand messen'}</strong>
      <span>{measure.ambiguousView === cameraToken
        ? view.zoom < 18 ? 'Mehrere Orte. Vergrössere die Karte oder nutze die Kartenmitte.' : 'Mehrere Orte. Verschiebe die Karte und nutze die Kartenmitte.'
        : measure.points.length === 0 ? 'Tippe den Startpunkt auf der Karte an.' : measure.points.length === 1 ? 'Tippe den zweiten Punkt auf der Karte an.' : 'Ungefähre Luftlinie, keine Gelände- oder Wegstrecke.'}</span>
      <div>
        {measure.points.length === 2
          ? <button type="button" disabled={disabled || visible.pending} onClick={changeMeasurementTarget}>Ziel ändern</button>
          : <button type="button" disabled={disabled || visible.pending} onClick={() => addMeasurementPoint(view.center)}>Punkt in Kartenmitte</button>}
        <button type="button" disabled={disabled || visible.pending} onClick={resetMeasurement}>Neu messen</button>
        <button type="button" disabled={disabled || visible.pending} onClick={endMeasurement}>Beenden</button>
      </div>
    </div>}
    {!externalPanelOpen && visible.placing && <div className={styles.placingHint} data-revier-placement-mode={placingIntent?.mode || 'facility'}>
      {!move && <strong className={styles.screenReader}>Ort auf der Karte wählen</strong>}
      {placingIntent?.mode === 'track' && <strong>Fährte · Fundort auf der Karte antippen</strong>}
      {!move && placingIntent?.mode !== 'track' && <div className={styles.placingModes} ref={placementGroup} role="group" aria-label="Eintrag wählen">
        {placementModes.map(mode => <button key={mode.id} type="button" aria-label={`${mode.label} einzeichnen`} aria-pressed={placingIntent?.mode === mode.id} disabled={visible.pending || disabled} onClick={() => changePlacementMode(mode.id)}><AppIcon name={mode.icon} size={22} /><span>{mode.label}</span></button>)}
      </div>}
      <div className={styles.placementActions}>
        <span role="status">{visible.pending ? 'Eintrag wird vorbereitet …' : visible.placeError ? (move ? 'Verschieben fehlgeschlagen. Erneut antippen.' : 'Der Eintrag konnte nicht geöffnet werden. Bitte erneut versuchen.') : move ? 'Neuen Ort antippen' : <><span className={styles.screenReader}>{placementModes.find(item => item.id === placingIntent?.mode)?.label} · </span>Ort antippen</>}</span>
        <button type="button" title="Mittelpunkt wählen" disabled={visible.pending || disabled} onClick={() => void place(view.center)}><Glyph name="fit" size={21} /><span className={styles.screenReader}>Mittelpunkt wählen</span></button>
        {visible.location && <button type="button" title="Standort wählen" disabled={visible.pending || disabled} onClick={() => void place(visible.location.point)}><Glyph name="location" size={21} /><span className={styles.screenReader}>Standort wählen</span></button>}
        <button type="button" title="Abbrechen" disabled={visible.pending || disabled} onClick={cancelPlacing}><Glyph name="close" size={19} /><span className={styles.screenReader}>Abbrechen</span></button>
      </div>
    </div>}
    {sketch && !externalPanelOpen && <div className={`${styles.placingHint} ${styles.sketchTools}`} aria-label="Eigene Grenze zeichnen">
      <strong>Eigene Grenze · {sketch.points.length}/{REVIER_SKETCH_MAX_POINTS} Punkte</strong>
      <span>Karte verschieben und Eckpunkte antippen oder die Mitte setzen. Eigene Skizze, keine amtliche Grenze.</span>
      {territory.boundary && <span>Die bestehende Grenze wird erst mit deiner Übernahme ersetzt. Bei einer neuen einfachen Fläche bleiben Innenlöcher und Teilflächen der alten Grenze nicht erhalten.</span>}
      {visible.sketchError && <p role="alert">{visible.sketchError}</p>}
      <div><button type="button" disabled={visible.pending || disabled || sketch.points.length >= REVIER_SKETCH_MAX_POINTS} onClick={() => addSketchPoint(view.center)}>Punkt in Kartenmitte</button><button type="button" disabled={visible.pending || disabled || !sketch.points.length} onClick={undoSketch}>Rückgängig</button><button type="button" disabled={visible.pending || disabled || sketch.points.length < 3} onClick={() => void previewSketch()}>{visible.pending ? 'Vorschau wird vorbereitet …' : 'Grenze zur Vorschau'}</button><button type="button" disabled={visible.pending || disabled} onClick={cancelSketch}>Abbrechen</button></div>
    </div>}
    {!selectionPreview && <button type="button" className={styles.locate} title={locationHint} aria-label="Mein Standort anzeigen" aria-description={locationHint} disabled={disabled || externalPanelOpen || visible.pending || visible.placeOpen || location.status === 'locating'} onClick={locateOnMap}><Glyph name="location" size={20} /><small aria-hidden="true">GPS</small></button>}
    {czechView && !permissionOpen && !panelOpen && !measure && (visible.map || visible.permissionDismissed) && <aside className={czechStyles.control} aria-label="Reviergrenzen Tschechien">
      {czech.layer ? <>
        <button type="button" aria-label="NLI-Grenzen ausblenden" onClick={czech.toggle}>NLI · Grenzen aus</button>
        <div role="status">
          {czech.error && <strong>Grenzen unvollständig. Aus- und wieder einschalten.</strong>}
          {czech.result?.rows?.length > 1 && <strong>Mehrere Flächen in der Nähe</strong>}
          {czech.result?.rows?.map((row, index) => <span key={index}><strong>{row.name}</strong>{row.nonHunting && 'NLI · keine Jagdfläche · '}{row.id}</span>)}
          {czech.result?.text || (!czech.result?.rows?.length && (view.zoom < 5 ? 'Für Grenzen näher zoomen.' : view.zoom < 10 ? 'Für Namen näher zoomen.' : 'Für Namen ins Revier tippen.'))}
        </div>
      </> : <>
        <button type="button" onClick={czech.toggle}>Grenzen laden</button>
        <span>NLI erhält IP und Kartenausschnitt, beim Antippen den Kartenpunkt.</span>
      </>}
    </aside>}
    {showLocationStatus && !matches && !measure && (!visible.placing || location.status === 'locating') && !location.error && locationMessage && <div data-field-gps={dock ? 'true' : undefined} className={`${styles.locationStatus}${roseVisible && !dock ? ` ${windRoseStyles.locationRaised}` : ''}`} role="status">{locationMessage}</div>}
    {!selectionPreview && <button ref={addButton} type="button" className={styles.add} title={visible.placing ? "Eintrag abbrechen" : "Neuer Eintrag"} disabled={disabled || externalPanelOpen || visible.pending || !!sketch} aria-label="Neuen Eintrag auf der Karte anlegen" aria-pressed={visible.placing} onClick={togglePlacing}>{visible.placing ? <Glyph name="close" /> : <><Glyph name="plus" size={25} /><small aria-hidden="true">Neu</small></>}</button>}
    <footer ref={footer} className={styles.attribution} tabIndex={footerBlocked ? -1 : 0} inert={footerBlocked ? true : undefined} aria-hidden={footerBlocked ? true : undefined} aria-label="Kartenquellen, Bildstand und Grenzlegende">
      {showLocationStatus && location.error && <div className={styles.locationStatus} data-revier-gps-notice="" data-browser-gps={offerBrowserGps || undefined}>
        <span role="status">{offerBrowserGps ? 'Diese App-Version kann keinen Standort anfragen. Tippe im Browser auf GPS.' : canSearchInstead && location.unsupportedApp ? 'GPS in dieser App-Version nicht verfügbar. Öffne jagdlatein.de/mein-revier im Browser.' : location.error}</span>
        {offerBrowserGps && <a href="https://www.jagdlatein.de/mein-revier" referrerPolicy="no-referrer" rel="external noreferrer noopener" onClick={event => {
          if (!active() || choice.current !== choiceVersion || !location.isCurrentNotice() ||
              !event.currentTarget?.isConnected || !androidBrowserLinkAvailable()) event.preventDefault();
        }}>GPS im Browser <span aria-hidden="true">↗</span></a>}
        {canSearchInstead && <button type="button" onClick={() => togglePlaceSearch(true)}>Ort eingeben</button>}
        {canDismissLocation && <button type="button" aria-label="Standorthinweis schliessen" onClick={location.dismissError}><Glyph name="close" size={18} /></button>}
      </div>}
      <div className={styles.creditLine}><div className={styles.mapCredits}>
        {visible.map && !googleActive && <><a href={background.attributionUrl} target="_blank" rel="noopener noreferrer">{background.attribution}</a>{' '}</>}
        {(requiredCredits.length > 0 || (weatherEntry && !dock)) && <span className={styles.boundaryCredits} aria-label="Pflichtangaben der sichtbaren Kartenebenen">
          {requiredCredits.map(credit => {
            if (hasDistrictCredit(credit.sourceId)) return <span key={credit.sourceId}><RevierDistrictCredit sourceId={credit.sourceId} />{' '}</span>;
            const license = credit.sourceId === NIENBURG ? 'DL-DE Zero 2.0' : credit.license === 'CC BY 4.0' ? 'CC BY 4.0'
              : credit.license === 'Datenlizenz Deutschland – Namensnennung – Version 2.0' ? 'dl-de/by-2-0' : null;
            // Link an existing licence suffix in place, preserving the prescribed credit.
            const hasSuffix = license && credit.text.endsWith(`, ${license}`);
            return <span key={credit.sourceId}>
              <a href={credit.url} target="_blank" rel="noopener noreferrer">{hasSuffix ? credit.text.slice(0, -license.length - 2) : credit.text}</a>
              {license && <>{hasSuffix ? ', ' : ' · '}<a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{license}</a></>}{' '}
            </span>;
          })}
          {weatherEntry && !dock && <><a href="https://api.met.no/" target="_blank" rel="noopener noreferrer">Wetter: MET Norway</a>{' '}</>}
        </span>}
        {resultKeys && !panelOpen && <strong className={styles.hitCount} aria-hidden="true" data-revier-hit-count="">{resultKeys.size} Treffer</strong>}
        <span className={styles.compactCoverage} role="note" aria-label="Grenzstand auf der Karte">
          {requiredCredits.some(credit => credit.sourceId === 'ch-sg-jagdreviere-20240819') && <span>{dock ? 'SG · Archiv 19.08.2024 · unbestätigt. ' : 'SG · Archiv 2024-08-19 · heute nicht bestätigt. '}</span>}
          {requiredCredits.some(credit => credit.sourceId === KAERNTEN_SOURCE.id) && <span>K · STAND 2026 / RECHTSSTAN 2021 · heutige Grenzen nicht bestätigt. </span>}
          {requiredCredits.some(credit => credit.sourceId === 'ch-ag-jagdreviere-20190101') && <span>AG · Grenzen 2019–2026 · ab 2027 geändert. </span>}
          {requiredCredits.some(credit => credit.sourceId === AARGAU_2027) && <span>AG · ab 1. Januar 2027. </span>}
          {requiredCredits.some(credit => credit.sourceId === BURGENLAND) && <span>Burgenland · Stand 2021. </span>}
          {requiredCredits.some(credit => credit.sourceId === DIEPHOLZ) && <span>Diepholz · Teilabdeckung. </span>}
          {requiredCredits.some(credit => credit.sourceId === FREIBURG) && <span>FR · Wildsektoren zur Orientierung. </span>}
          {requiredCredits.some(credit => credit.sourceId === HERNE) && <span>Herne · nur Orientierung. Jagdbezirke überlappen sich. </span>}
          {requiredCredits.some(credit => credit.sourceId === MUENSTER) && <span>Münster · nur Orientierung. Überlappungen möglich. </span>}
          {requiredCredits.some(credit => credit.sourceId === MOENCHENGLADBACH_ARCHIVE) && <span>Archiv März 2004 · keine aktuelle Grenzangabe. </span>}
          {requiredCredits.some(credit => credit.sourceId === ZUG) && <span>ZG · Erfassung 2008 · nur zur Orientierung. </span>}
          {requiredCredits.some(credit => [KREFELD, KLEVE, VIERSEN].includes(credit.sourceId)) && <span>NRW · Teilabdeckung. </span>}
          {requiredCredits.some(credit => credit.sourceId === HOCHSAUERLAND) && <span>HSK · Stand 01.11.2026. </span>}
          {territory.boundary && territory.boundarySource?.sourceId === ODENWALDKREIS && territory.boundarySource.featureId === '140' &&
            <span>Nr. 140 · Quellstand 16.02.2014. </span>}
          {requiredCredits.some(credit => credit.sourceId === NIENBURG) && <span>Nienburg · Grenzstand unbekannt. </span>}
          {requiredCredits.some(credit => credit.sourceId === STEINFURT) && <span>Grenzstand unbekannt · keine Rechtsbestätigung. </span>}
          {requiredCredits.some(credit => credit.sourceId === WETTERAUKREIS) &&
            <span>{territory.boundary && territory.boundarySource?.sourceId === WETTERAUKREIS && territory.boundarySource.featureId === '10_09'
              ? '10_09 · Quellstand 22.06.2026. ' : 'Einzelstand meist unbekannt. '}</span>}
          {requiredCredits.some(credit => hasDistrictCredit(credit.sourceId)) && <span>Teilabdeckung · Grenzen unbestätigt. </span>}
          {(territory.boundary || drawnLines.length > 0) && <span>Ohne Rechtswirkung. </span>}
          {visible.official && official.phase === 'ready' && officialCounts.unsupported > 0 && <span role="status" aria-label="Grenzabdeckung">{officialCounts.unsupported} {officialCounts.unsupported === 1 ? 'Grenzobjekt' : 'Grenzobjekte'} nicht darstellbar · Teilabdeckung</span>}
        </span>
      </div><details open={!externalPanelOpen && visible.infoPanel} onToggle={event => { if (!active() || choice.current !== choiceVersion || event.target !== event.currentTarget || event.currentTarget.open === stateRef.current.infoPanel) return; update(previous => ({ ...previous, infoPanel: event.currentTarget.open })); }}><summary ref={infoSummary} onClick={event => { event.preventDefault(); if (active() && !drawingNow() && choice.current === choiceVersion) update(previous => ({ ...previous, infoPanel: !previous.infoPanel })); }} title="Karteninfo" aria-label="Legende & Quellen"><Glyph name="info" size={22} /><span className={styles.screenReader}>Legende & Quellen</span></summary><div className={styles.infoBody} onKeyDown={event => { if (event.key === 'Escape' && active() && choice.current === choiceVersion && stateRef.current.infoPanel) { event.preventDefault(); event.stopPropagation(); update(previous => ({ ...previous, infoPanel: false })); } }}>
      <div className={styles.panelTitle}><h2 ref={infoHeading} tabIndex={-1}>Karteninfo</h2><button type="button" aria-label="Kartenlegende schliessen" onClick={() => { if (active() && choice.current === choiceVersion) update(previous => ({ ...previous, infoPanel: false })); }}><Glyph name="close" size={18} /></button></div>
      {weatherEntry && <span data-revier-weather-status="">Wetterprognose {revierWeatherTime(weatherEntry.time, true)}{estimate && " · geschätzt"} · {formatRevierWeatherNumber(weatherEntry.temperature)} °C · Wind {formatRevierWeatherNumber(wind.speedKmh)} km/h{wind.from ? ` aus ${wind.from}` : ''} · <a href="https://api.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href={REVIER_WEATHER_PROVIDER.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · gerundeter Modellpunkt, keine Live-Messung.</span>}
      {outlines ? <span data-revier-boundary-legend="">{outlines.source.title} · {outlines.source.date} · {outlines.source.notice} Keine Übernahme als Revier.</span> : czechView ? <span data-revier-boundary-legend="">Orange bis Rot · Umrisse von Revieren und weiteren Flächen, auch «nehonební» (keine Jagdfläche), aus der <a href="https://nli.gov.cz/portfolio/webove-mapove-sluzby/" target="_blank" rel="noopener noreferrer">NLI-Karte</a>. Änderungen werden freiwillig gemeldet. Für verbindliche Auskünfte ist die örtliche Jagdbehörde zuständig.</span> :
      <span data-revier-boundary-legend="">{selectionPreview ? (resultKeys ? 'Goldgelb: Suchtreffer · ' : '') : 'Gelb: ausgewähltes Revier · Weiss: weitere eigene · '}{referenceLegend ? 'Nur zur Orientierung' : 'Türkis: amtliche Grenzobjekte'}{herneCount > 0 && <> · Blaugrau: zwei überlappende Jagdbezirke und 22 befriedete Bezirke in Herne.</>}{muensterCount > 0 && <> · Blaugrau: Umrisse in Münster. Jagdbögen sind Teilgebiete. Vier Flächen sind ausgenommen.</>}{historicalDistricts > 0 && <> · Blaugrau: historische Jagdbezirke · März 2004</>}{frSectors && <> · Blaugrau: Wildsektoren · keine Pachtreviere</>}{zugDistricts > 0 && <> · Blaugrau: Jagdbezirke · keine Pachtreviere</>}{forestCount > 0 && <> · Blaugrau: Staatsforste · nur zur Orientierung</>}{hasNeighbour && <> · Blaugrau: Referenzflächen mit Bezug zum Nachbarkreis</>}{showProtected && <> · Rot: {hasStGallen ? 'Bann-, Schon- und Nichtjagdgebiete / weitere Originalflächen' : 'Bann- und Schongebiete'}</>}{hasApetlon && <> · Blaugrau: Referenzfläche Apetlon · kein Jagdrevier</>}{!!zhCounts?.referenceAreas && <> · Blaugrau: Ohne Jagdbezirk · nur zur Orientierung</>}{hasChemnitz && <> · Blaugrau: Referenzfläche · Rolle nicht näher klassifiziert</>}{hasBern && <> · Blaugrau: Wildräume · keine Pachtreviere oder Schutzgebietsausweisung</>}{hasKaernten && <> · Blaugrau: Gehege · Referenzobjekte ohne Revierübernahme, keine Schutzgebietsausweisung</>}. {!visible.official ? 'Amtliche Ebene ausgeblendet.' : official.phase === 'loading' ? 'Amtliche Grenzen werden geladen …' : official.phase === 'error' ? 'Amtliche Grenzen nicht geladen.' : official.phase === 'ready' ? `${sourceCount}: ${officialCounts.ready}/${officialCounts.featureCount} Geometrien unterstützt, ${officialCounts.unsupported} nicht darstellbar.` : 'Amtliche Grenzen für diese Region noch nicht eingebunden.'} Keine vollständige DACH-Abdeckung.</span>}
      {frSectors && <span>0907, 1108 und 1603 ohne Umriss. Bei 0805, 0906 und 1301 sind Kurven als Linienzüge dargestellt.</span>}
      {legendGroups.length > 0 && <select className={styles.legendObject} aria-label="Kartenobjekt ansehen" value="" disabled={disabled || visible.pending} onChange={event => inspectLegendObject(event.target.value)}>
        <option value="">Kartenobjekt ansehen</option>
        {legendGroups.map(group => <optgroup key={group.key} label={group.label}>
          {group.entries.map(item => <option key={item.key} value={item.key}>{item.name}{officialMapLabel(item) ? ' · ' + officialMapLabel(item) : isHerne(item) || isMuensterOutline(item) || isWildSector(item) ? '' : item.own ? ' · eigen' : ` · Objekt ${item.id} · ${item.kind === 'territory' ? 'amtlich' : boundaryKindLabel(item.kind, item)}`}</option>)}
        </optgroup>)}
      </select>}
      <span>{outlines ? 'Grenzlinien · nur zur Orientierung' : czechView ? 'NLI · nur zur Orientierung' : hernePreview ? 'Herne · nur Orientierung' : muensterPreview ? 'Münster · nur Orientierung' : archivePreview ? 'Archiv März 2004 · nur zur Orientierung' : territory.boundary ? territoryFit ? 'Grenze ohne Rechtsbestätigung' : 'Fläche passt nicht vollständig in die Kartenansicht' : 'Noch keine Reviergrenze'}{territory.boundarySource?.changed && ' · eigene Bearbeitung'}{visible.tileError && ' · Kartenbilder teilweise nicht verfügbar'}{visible.map && !googleActive && (!tiles || !tileImages.length) && ' · Für diesen Ausschnitt keine Bildkacheln verfügbar'}</span>
      {modifiedSources.length > 0 && <span data-revier-boundary-changes="">Sichtbare bearbeitete Grenzkopien: {modifiedSources.map(source => source.title).join(' · ')}. Eigene Skizzen, keine amtlichen Grenzänderungen.</span>}
      <span>Mit zwei Fingern zoomen · mit einem Finger verschieben.</span>
      {czechView && <p>In dieser Vorschau ist GPS ausgeschaltet. Erst mit «Grenzen laden» erhält NLI deine IP-Adresse und den Kartenausschnitt. Wenn du einen Namen abfragst, erhält NLI auch den gewählten Bildpunkt.</p>}
      {!selectionPreview && <p>«Mein Standort» fragt nach deinem Klick einmalig die Geräteposition ab. Wenn die Gerätefreigabe bereits vorliegt, wird die Position beim Öffnen der eingerichteten Google-Karte einmalig bestimmt. Kein laufendes Tracking und kein automatisches Speichern. Ein geladener Kartenanbieter erhält den Kartenausschnitt beim Zentrieren. Erst «Standort wählen» und deine ausdrückliche Übernahme machen daraus einen Reviereintrag.</p>}
      {requiredCredits.some(credit => credit.sourceId === KAERNTEN_SOURCE.id) && <span className={styles.coverageWarning} role="status" aria-label="Kärntner Datenstand">K · STAND 2026 / RECHTSSTAN 2021 · heutige Grenzen nicht bestätigt.</span>}
      {requiredCredits.some(credit => credit.sourceId === 'ch-ag-jagdreviere-20190101') && <span className={styles.coverageWarning} role="status" aria-label="Aargauer Pachtperiode">Aargau: Grenzen 2019–2026 · ab 2027 geänderte Grenzen</span>}
      {requiredCredits.some(credit => credit.sourceId === 'ch-sg-jagdreviere-20240819') && <span className={styles.coverageWarning} role="status" aria-label="St. Galler Grenzstand">SG · Archiv 2024-08-19 · Produktprofil 2016–2024 · 10–25 m · heutige Pachtgrenzen nicht bestätigt.</span>}
      <div className={styles.sourceDetails}>
        {googleConfiguration && <p>Google Maps verarbeitet mit dem Kartenausschnitt auch die genauen angezeigten Grenz- und Eintragskoordinaten.</p>}
        {officialDatasets.length > 0 && <span>{officialDatasets.map(data => `${data.source.title}: ${getRevierBoundaryDateLabel(data.source.id, 'Stand')} ${data.source.datasetDate}${data.source.partial ? ` · Teilabdeckung ${data.source.area}` : ''}.`).join(' ')}</span>}
        {official.phase === 'ready' && <p data-revier-layer-counts="">{sourceCount} · {territoryCount}{areaCount} · {officialCounts.unsupported} ohne unterstützte Geometrie. Keine vollständige DACH-Abdeckung.</p>}
        <span>{visible.map ? <a href={background.attributionUrl} target="_blank" rel="noopener noreferrer">{background.attribution}</a> : 'Grenzkarte · kein Luftbild'}{attribution && <> · {attribution}</>}{otherCredits.map(value => <span key={value}>{value}</span>)}</span>
        {visible.map && <span>{background.label}{background.nativeResolution && <> · {background.nativeResolution}</>} · {background.dateHint}</span>}
        {backgrounds.filter((item, index) => backgrounds.findIndex(row => row.sourceUrl === item.sourceUrl) === index).map(item => <div key={item.id}><a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.label}</a><a href={item.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen</a></div>)}
      </div>
      {legendSources.map(source => <BoundarySources key={source.id} source={source} inline />)}
      {areaLabel && <div className={styles.sourceDetails} data-revier-area-sources=""><p>Sphärische Näherung aus den gespeicherten GeoJSON-Linien: zwischen den Eckpunkten linear in Längen- und Breitengrad. Keine amtliche, vermessene oder Geländefläche. Eine genaue Übereinstimmung mit der Darstellung des Kartenanbieters wird nicht zugesichert.</p><a href="https://www.rfc-editor.org/rfc/rfc7946#section-3.1.1" target="_blank" rel="noopener noreferrer">GeoJSON · gespeicherte Linien</a><a href="https://arxiv.org/pdf/2303.14555v3" target="_blank" rel="noopener noreferrer">Chern / Ishida · Kugelfläche und Linienintegral · arXiv v3, 2025</a></div>}
      <div className={styles.sourceDetails} data-revier-measure-sources=""><p>Messmodell: ungefähre Grosskreisentfernung auf einer Kugel. Keine Gelände-, Weg- oder vermessene Grenzstrecke.</p><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html" target="_blank" rel="noopener noreferrer">NASA · Earth Fact Sheet: Modellradius</a><a href="https://www.movable-type.co.uk/scripts/latlong.html" target="_blank" rel="noopener noreferrer">Movable Type · Grosskreisformel</a></div>
      </div></details></div>
    </footer>
  </section>;
}

// Public provider metadata and deterministic request construction only.
// No requests, consent, storage, account data or private boundaries belong here.
// Sources and capability snapshots: work/revier-aerial-nov29 (chat workspace).
const bounds = (west, south, east, north) => Object.freeze({ west, south, east, north });
const SWISS_SOURCE = 'https://www.swisstopo.admin.ch/de/orthobilder-swissimage-10-cm';
const NRW_SOURCE = 'https://www.bezreg-koeln.nrw.de/geobasis-nrw/produkte-und-dienste/luftbild-und-satellitenbildinformationen/aktuelle-luftbild-und-0';
const BKG_SOURCE = 'https://gdz.bkg.bund.de/index.php/default/open-data/wms-europamosaik-aus-sentinel-2-daten-wms-sen2europe.html';

const googleBackground = (mapTypeId, label, imagery) => Object.freeze({
  id: `google-${mapTypeId}`, label: `Google Maps · ${label}`, kind: 'google', mapTypeId,
  provider: 'Google Maps', attribution: 'Google Maps', attributionUrl: 'https://maps.google.com/',
  termsUrl: 'https://www.google.com/help/terms_maps/', sourceUrl: 'https://developers.google.com/maps/documentation/javascript/maptypes',
  nativeResolution: imagery ? 'Auflösung je nach Gebiet unterschiedlich' : null,
  dateHint: imagery ? 'Aufnahmejahr regional verschieden · kein Livebild' : 'Bearbeitete Karte · kein Luftbild',
  minZoom: 3, maxZoom: 18, extent: null,
});
const GOOGLE_BACKGROUNDS = Object.freeze([
  googleBackground('hybrid', 'Satellit', true),
  googleBackground('satellite', 'Satellit ohne Beschriftung', true),
  googleBackground('terrain', 'Gelände', false),
  googleBackground('roadmap', 'Strassenkarte', false),
]);

// Only built-in map types may reach the SDK. Keep the existing hybrid default.
export function getRevierGoogleMapBackground(mapTypeId) {
  return GOOGLE_BACKGROUNDS.find(item => item.mapTypeId === mapTypeId) || GOOGLE_BACKGROUNDS[0];
}

const BACKGROUNDS = Object.freeze({
  'ch-swissimage': Object.freeze({
    id: 'ch-swissimage', label: 'Luftbild Schweiz', kind: 'aerial',
    provider: 'Bundesamt für Landestopografie swisstopo',
    attribution: '©swisstopo', attributionUrl: SWISS_SOURCE,
    termsUrl: 'https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices',
    sourceUrl: SWISS_SOURCE, minZoom: 0, maxZoom: 20,
    nativeResolution: '10 cm im Flachland und in wichtigen Alpentälern; 20–25 cm im Alpengebiet',
    dateHint: 'Aufnahmejahr regional verschieden · kein Livebild',
    extent: bounds(5.140242, 45.398181, 11.47757, 48.230651),
  }),
  'at-orthofoto': Object.freeze({
    id: 'at-orthofoto', label: 'Luftbild Österreich', kind: 'aerial',
    provider: 'Stadt Wien und österreichische Länder',
    attribution: 'Grundkarte: basemap.at', attributionUrl: 'https://basemap.at/',
    termsUrl: 'https://basemap.at/', sourceUrl: 'https://basemap.at/orthofoto/',
    minZoom: 0, maxZoom: 20, nativeResolution: '29 cm; in einzelnen Regionen 15 cm',
    dateHint: 'Aufnahmejahr regional verschieden · kein Livebild',
    extent: bounds(8.782379, 46.358770, 17.5, 49.037872),
  }),
  'de-nrw-dop': Object.freeze({
    id: 'de-nrw-dop', label: 'Luftbild Nordrhein-Westfalen', kind: 'aerial',
    provider: 'Bezirksregierung Köln · Geobasis NRW',
    attribution: 'Luftbild: Geobasis NRW · DOP · Datenlizenz Deutschland – Zero 2.0', attributionUrl: NRW_SOURCE,
    termsUrl: 'https://www.govdata.de/dl-de/zero-2-0', sourceUrl: NRW_SOURCE,
    minZoom: 5, maxZoom: 21, nativeResolution: '10 cm Quellauflösung',
    dateHint: 'Aufnahmejahr regional verschieden · kein Livebild',
    extent: bounds(5.6989, 50.2651, 9.6835, 52.5704),
  }),
  'eu-sentinel2021': Object.freeze({
    id: 'eu-sentinel2021', label: 'Satellitenbild Europa · 2021', kind: 'satellite',
    provider: 'Bundesamt für Kartographie und Geodäsie · Copernicus',
    attribution: 'Europäische Union, enthält veränderte Copernicus Sentinel-Daten (2026)', attributionUrl: BKG_SOURCE,
    termsUrl: 'https://sgx.geodatenzentrum.de/web_public/gdz/lizenz/deu/sentinel_data_legal_notice_deu.pdf',
    sourceUrl: BKG_SOURCE,
    // WMS has no native XYZ zoom range; this is the existing viewer's limit.
    minZoom: 3, maxZoom: 18, nativeResolution: '10 m; Vergrössern ergänzt keine Bilddetails',
    dateHint: 'Mosaik 2021 · kein Livebild',
    extent: bounds(-49.277499182871246, 26.18880767272983, 63.310910646937586, 72.16776262337258),
  }),
  osm: Object.freeze({
    id: 'osm', label: 'Strassenkarte', kind: 'street', provider: 'OpenStreetMap',
    attribution: '© OpenStreetMap contributors', attributionUrl: 'https://www.openstreetmap.org/copyright',
    termsUrl: 'https://operations.osmfoundation.org/policies/tiles/', sourceUrl: 'https://www.openstreetmap.org/',
    // Deliberately limited to the existing viewer, not a claim about all OSM zoom levels.
    minZoom: 3, maxZoom: 18, nativeResolution: null,
    dateHint: 'Bearbeitete Karte · kein Luftbild', extent: null,
  }),
});
const frozenList = (...ids) => Object.freeze(ids.map(id => BACKGROUNDS[id]));
const OSM_ONLY = frozenList('osm');
const DACH_SATELLITE = frozenList('eu-sentinel2021', 'osm');
const SWISS = frozenList('ch-swissimage', 'eu-sentinel2021', 'osm');
const AUSTRIAN = frozenList('at-orthofoto', 'eu-sentinel2021', 'osm');
const NORTH_RHINE_WESTPHALIA = frozenList('de-nrw-dop', 'eu-sentinel2021', 'osm');
const code = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

export function getRevierMapBackgrounds(value, googleEnabled = false) {
  const standard = getRegionalBackgrounds(value);
  return googleEnabled === true ? Object.freeze([...GOOGLE_BACKGROUNDS, ...standard]) : standard;
}

function getRegionalBackgrounds(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return OSM_ONLY;
  const country = code(value.country), region = code(value.region);
  if (country === 'CH') return SWISS;
  if (country === 'AT') return AUSTRIAN;
  if (country === 'DE') return region === 'NW' ? NORTH_RHINE_WESTPHALIA : DACH_SATELLITE;
  return OSM_ONLY;
}

export function getRevierMapTileUrl(id, tile) {
  // Google backgrounds are SDK-only and deliberately absent from this tile catalogue.
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(BACKGROUNDS, id) ||
      !tile || typeof tile !== 'object' || Array.isArray(tile)) return null;
  const { x, y, z } = tile, source = BACKGROUNDS[id];
  if (![x, y, z].every(Number.isInteger) || z < source.minZoom || z > source.maxZoom ||
      x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return null;
  if (id === 'ch-swissimage') return `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage-product/default/current/3857/${z}/${x}/${y}.jpeg`;
  if (id === 'at-orthofoto') return `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`;
  if (id === 'de-nrw-dop') return `https://www.wmts.nrw.de/geobasis/wmts_nw_dop/tiles/nw_dop/EPSG_3857_16/${String(z - 5).padStart(2, '0')}/${x}/${y}`;
  if (id === 'osm') return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  // Numeric bounds are one public XYZ grid cell in EPSG:3857, never a private polygon.
  const halfWorld = 20037508.342789244, span = 2 * halfWorld / 2 ** z;
  const west = -halfWorld + x * span, east = -halfWorld + (x + 1) * span;
  const north = halfWorld - y * span, south = halfWorld - (y + 1) * span;
  return `https://sgx.geodatenzentrum.de/wms_sen2europe?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=rgb&STYLES=&CRS=EPSG:3857&FORMAT=image/jpeg&WIDTH=256&HEIGHT=256&TIME=2021-01-01&BBOX=${west},${south},${east},${north}`;
}

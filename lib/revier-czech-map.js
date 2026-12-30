// The rectangles only position a camera. They are never territories.
// © ČÚZK, RÚIAN / VÚSC, 30.12.2026, CC BY 4.0. WGS84 envelopes rounded outwards.
export const CZECH_VIEWS = Object.freeze([
  ['CZ', 'Tschechien · Gesamtansicht', 12.09, 48.55, 18.86, 51.06],
  ['CZ010', 'Hlavní město Praha', 14.22, 49.94, 14.71, 50.18],
  ['CZ020', 'Středočeský kraj', 13.39, 49.5, 15.54, 50.62],
  ['CZ031', 'Jihočeský kraj', 13.53, 48.55, 15.61, 49.63],
  ['CZ032', 'Plzeňský kraj', 12.4, 48.94, 13.85, 50.11],
  ['CZ041', 'Karlovarský kraj', 12.09, 49.89, 13.31, 50.47],
  ['CZ042', 'Ústecký kraj', 12.94, 50.07, 14.66, 51.06],
  ['CZ051', 'Liberecký kraj', 14.34, 50.47, 15.64, 51.03],
  ['CZ052', 'Královéhradecký kraj', 15.1, 50.03, 16.59, 50.79],
  ['CZ053', 'Pardubický kraj', 15.36, 49.57, 16.87, 50.21],
  ['CZ063', 'Kraj Vysočina', 14.88, 48.93, 16.42, 49.87],
  ['CZ064', 'Jihomoravský kraj', 15.54, 48.61, 17.65, 49.64],
  ['CZ071', 'Olomoucký kraj', 16.71, 49.26, 17.92, 50.45],
  ['CZ072', 'Zlínský kraj', 17.1, 48.85, 18.42, 49.54],
  ['CZ080', 'Moravskoslezský kraj', 17.14, 49.39, 18.86, 50.33],
].map(([code, name, west, south, east, north]) => Object.freeze({
  code, name, bounds: Object.freeze({ west, south, east, north }),
})));

const country = CZECH_VIEWS[0].bounds;
const endpoint = 'https://gp1.nli.gov.cz/wms_mysl/service.svc/get';
const half = 20037508.342789244;
const nliSource = 'Honitby_hranice';
function grid(lon, lat, count) {
  return [(lon + 180) / 360 * count, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * count / 2];
}

// Use the public Web Mercator grid for both renderers. Never transmit the
// user's actual map centre, a private geometry, an account ID or a GPS fix.
export function czechTileUrl(tile) {
  if (!tile || typeof tile !== 'object' || Array.isArray(tile)) return null;
  const { x, y, z } = tile;
  if (![x, y, z].every(Number.isInteger) || z < 5 || z > 19) return null;
  const count = 2 ** z;
  const [left, top] = grid(country.west, country.north, count);
  const [right, bottom] = grid(country.east, country.south, count);
  if (x + 1 <= left || y + 1 <= top || x >= right || y >= bottom) return null;
  const size = 2 * half / count;
  const bbox = [x * size - half, half - (y + 1) * size, (x + 1) * size - half, half - y * size].map(n => n.toFixed(5));
  return endpoint + '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' + nliSource +
    '&STYLES=&CRS=EPSG%3A3857&FORMAT=image%2Fpng&TRANSPARENT=TRUE&WIDTH=256&HEIGHT=256&BBOX=' + bbox.join(',');
}

export function czechInfoUrl(point, zoom) {
  if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite) ||
      !Number.isFinite(zoom) || zoom < 5 || zoom > 19) return null;
  const [lon, lat] = point;
  if (lon < country.west || lon > country.east || lat < country.south || lat > country.north) return null;
  // At small scales a pixel can represent several square kilometres.
  // Limit the outgoing tap precision even at the closest camera zoom.
  const z = Math.min(15, Math.max(12, Math.floor(zoom)));
  const [u, v] = grid(lon, lat, 2 ** z), x = Math.floor(u), y = Math.floor(v);
  const tile = czechTileUrl({ x, y, z });
  if (!tile) return null;
  return tile.replace('REQUEST=GetMap', 'REQUEST=GetFeatureInfo') +
    '&QUERY_LAYERS=' + nliSource + '&INFO_FORMAT=application%2Fgeo%2Bjson&FEATURE_COUNT=5&I=' +
    Math.floor((u - x) * 256) + '&J=' + Math.floor((v - y) * 256);
}

export function czechMapFeatures(data) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) || data.features.length > 5) return null;
  const results = [];
  for (const row of data.features) {
    const id = row?.properties?.['Označení'], name = row?.properties?.['Název'];
    if (row?.type !== 'Feature' || row.layerName !== nliSource ||
        typeof id !== 'string' || !/^CZ[0-9]{4}[0-9A][0-9]{5}$/.test(id) ||
        typeof name !== 'string' || !name.trim() || name.length > 150 || /[\p{C}<>]/u.test(name)) return null;
    const label = name.trim();
    // Do not infer legal status or a hunting right from the identifier.
    const nonHunting = label.normalize('NFC').toLowerCase() === 'nehonební';
    results.push({ id, name: label, ...(nonHunting ? { nonHunting: true } : {}) });
  }
  return results;
}

// Native map overlay. Each tile stays registered to the SDK's projection
// during pan, fractional zoom and rotation. Dispose only our own map type.
export function attachCzechMap(map, maps, layer, current) {
  const layers = map?.overlayMapTypes;
  if (typeof maps?.Size !== 'function' || ['push', 'getLength', 'getAt', 'removeAt'].some(key => typeof layers?.[key] !== 'function')) {
    layer.failure();
    return;
  }
  let live = true;
  const images = new Set();
  function release(image) {
    if (!images.delete(image)) return;
    image.onload = image.onerror = null;
    image.removeAttribute('src');
  }
  const overlay = {
    tileSize: new maps.Size(256, 256),
    getTile(coord, zoom, doc) {
      const url = live && current() && czechTileUrl({ x: coord?.x, y: coord?.y, z: zoom });
      if (!url) return doc.createElement('div');
      const image = doc.createElement('img');
      image.width = image.height = 256;
      image.alt = '';
      image.style.pointerEvents = 'none';
      image.style.filter = 'drop-shadow(0 0 1px #fff)';
      image.style.opacity = zoom < 9 ? '0.68' : '1';
      image.crossOrigin = 'anonymous';
      image.referrerPolicy = 'no-referrer';
      images.add(image);
      image.onerror = () => {
        if (live && images.has(image) && current()) { image.style.visibility = 'hidden'; layer.failure(); }
      };
      image.src = url;
      return image;
    },
    releaseTile: release,
  };
  layers.push(overlay);
  return () => {
    live = false;
    for (let i = layers.getLength() - 1; i >= 0; i--) {
      if (layers.getAt(i) === overlay) layers.removeAt(i);
    }
    for (const image of images) release(image);
  };
}

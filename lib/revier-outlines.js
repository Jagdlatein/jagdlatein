import index from './revier-outline-index.json';
import { fetchArchivePage } from './revier-regional-pages';

export const outlineSources = Object.freeze(Object.values(index).map(source => Object.freeze({
  ...source, pages: Object.freeze(source.pages.map(pin => Object.freeze(pin))),
})));
const issued = new WeakMap();
const valid = condition => { if (!condition) throw new Error('Grenzlinien unvollständig.'); };
const x = lon => (lon + 180) / 360;
const y = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;

// Keep closed original paths as strokes, never as selectable polygons. A
// repeated vertex is harmless here. Never join distinct rings or objects.
// Chunk extents avoid redrawing a whole canton for each 256px map tile.
function projectedRow([label, kind, rings], stats) {
  valid(typeof label === 'string' && label.trim() && label.length <= 180 && (kind === 0 || kind === 1) && Array.isArray(rings) && rings.length);
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  const chunks = [];
  for (const ring of rings) {
    valid(Array.isArray(ring) && ring.length >= 4 && ring.length <= 60000);
    const xy = new Float64Array(ring.length * 2);
    let left = 1, top = 1, right = 0, bottom = 0, start = 0;
    for (let i = 0; i < ring.length; i++) {
      const pair = ring[i];
      valid(Array.isArray(pair) && pair.length === 2);
      const [lon, lat] = pair;
      valid(Number.isFinite(lon) && lon >= 5 && lon < 19 && Number.isFinite(lat) && lat > 45 && lat < 56);
      west = Math.min(west, lon); east = Math.max(east, lon);
      south = Math.min(south, lat); north = Math.max(north, lat);
      const u = x(lon), v = y(lat);
      xy[2*i] = u; xy[2*i+1] = v;
      left = Math.min(left, u); right = Math.max(right, u);
      top = Math.min(top, v); bottom = Math.max(bottom, v);
      if (i - start === 96 || i === ring.length - 1) {
        chunks.push({ xy, start, end: i, left, right, top, bottom });
        start = i; left = right = u; top = bottom = v;
      }
    }
    valid(ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]);
    stats.positions += ring.length;
  }
  valid(west < east && south < north);
  stats.secondary += kind;
  return { label, kind, chunks, bounds: { west, south, east, north } };
}

export async function readOutlines({ source, accountKey, signal, current, block, progress }) {
  valid(outlineSources.includes(source) && source.pages.length <= 48 && source.count <= 2500 &&
    typeof accountKey === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountKey));
  const rows = [], stats = { positions: 0, secondary: 0 };
  let page = 0, done = 0;
  async function worker() {
    while (page < source.pages.length) {
      const ordinal = page++, meta = source.pages[ordinal];
      const data = await fetchArchivePage({ source, page: ordinal, meta, accountKey, signal, current, block });
      valid(!signal.aborted && current() && Array.isArray(data) && data.length === meta.count);
      const before = stats.positions;
      for (const row of data) rows.push(projectedRow(row, stats));
      valid(stats.positions - before === meta.positions);
      progress(++done, source.pages.length);
    }
  }
  await Promise.all([worker(), worker()]);
  valid(current() && !signal.aborted && rows.length === source.count &&
    stats.positions === source.positions && stats.secondary === source.secondary);
  const compare = new Intl.Collator('de-CH', { numeric: true }).compare;
  rows.sort((a,b) => a.kind - b.kind || compare(a.label,b.label));
  const all = { west: 180, south: 90, east: -180, north: -90 };
  for (const { bounds } of rows) {
    all.west = Math.min(all.west, bounds.west); all.south = Math.min(all.south, bounds.south);
    all.east = Math.max(all.east, bounds.east); all.north = Math.max(all.north, bounds.north);
  }
  const map = { source, labels: rows.map(row => row.label), select(i) {
    if (!current() || signal.aborted || !Number.isSafeInteger(i) || i < -1 || i >= rows.length) return null;
    const view = Object.freeze({ source, bounds: Object.freeze(i === -1 ? all : rows[i].bounds) });
    issued.set(view, { index: i, rows: i === -1 ? rows : [rows[i]], accountKey, live: () => !signal.aborted && current() });
    return view;
  } };
  return map;
}

export function validOutline(view, territory, accountKey) {
  const ticket = issued.get(view);
  return !!ticket && ticket.accountKey === accountKey && ticket.live() &&
    territory.id === ':region:' + view.source.id && territory.country === view.source.country &&
    territory.region === view.source.region && !territory.boundary && !territory.facilities.length && !territory.observations.length;
}

// A tap is close to a stroke or it is not. Never infer the area inside
// a path: some of these source rings touch or cross. Working in projected
// screen pixels keeps the tolerance independent of latitude and rotation.
export function nearbyOutlineLines(view, point, zoom) {
  const ticket = issued.get(view);
  if (!ticket?.live() || ticket.index !== -1 || !Array.isArray(point) || point.length !== 2 ||
      !Number.isFinite(point[0]) || !Number.isFinite(point[1]) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 85 ||
      !Number.isFinite(zoom) || zoom < 3 || zoom > 22) return null;
  const scale = 256 * 2 ** zoom, threshold = 12 / scale;
  const px = x(point[0]), py = y(point[1]);
  const hits = [];
  for (const [index, row] of ticket.rows.entries()) {
    let best = Infinity;
    for (const { left, top, right, bottom, xy, start, end } of row.chunks) {
      if (px < left - threshold || px > right + threshold || py < top - threshold || py > bottom + threshold) continue;
      for (let j = start * 2; j < end * 2; j += 2) {
        const ax = xy[j] - px, ay = xy[j+1] - py;
        const dx = xy[j+2] - xy[j], dy = xy[j+3] - xy[j+1];
        const length2 = dx*dx + dy*dy;
        const t = length2 ? Math.max(0, Math.min(1, -(ax*dx + ay*dy) / length2)) : 0;
        const u = ax + t*dx, v = ay + t*dy;
        best = Math.min(best, u*u + v*v);
      }
    }
    if (best <= threshold * threshold) hits.push({ index, best });
    // A crowded overview needs a closer zoom, never an arbitrary first six.
    if (hits.length > 6) return { crowded: true, indices: [] };
  }
  hits.sort((a,b) => a.best - b.best || a.index - b.index);
  return { crowded: false, indices: hits.map(hit => hit.index) };
}

// Both map engines paint the same Web Mercator paths. No coordinates or
// identifiers are ever sent to a geocoder or a tile server by this overlay.
function trace(view, scale, dx, dy, margin, width, height, pen) {
  const ticket = issued.get(view);
  if (!ticket?.live()) return;
  for (const { chunks, kind } of ticket.rows) {
    for (const { left, right, top, bottom, start, end, xy } of chunks) {
      if (left*scale + dx > width + margin || right*scale + dx < -margin ||
          top*scale + dy > height + margin || bottom*scale + dy < -margin) continue;
      for (let i = start; i <= end; i++) pen(kind, i === start, xy[2*i]*scale + dx, xy[2*i+1]*scale + dy);
    }
  }
}

export const lineColours = ['#36e6cd', '#ffb449'];
export function outlinePaths(view, project, zoom, viewport) {
  const { west, north } = view.bounds;
  const anchor = project([west, north]), scale = 256 * 2 ** zoom;
  const paths = ['', ''];
  if (anchor) trace(view, scale, anchor[0]-x(west)*scale, anchor[1]-y(north)*scale,
    Math.max(viewport.width, viewport.height), viewport.width, viewport.height,
    (kind, move, u, v) => { paths[kind] += (move ? 'M' : 'L') + u.toFixed(2) + ',' + v.toFixed(2); });
  return paths;
}

function paint(context, view, zoom, dx, dy, margin, width, height) {
  context.lineCap = context.lineJoin = 'round';
  let last = -1;
  function stroke() {
    if (last < 0) return;
    context.lineWidth = zoom < 10 ? 1.8 : 3.4; context.strokeStyle = '#0a342d'; context.stroke();
    context.lineWidth = zoom < 10 ? 1 : 2; context.strokeStyle = lineColours[last]; context.stroke();
  }
  trace(view, 256 * 2 ** zoom, dx, dy, margin, width, height, (kind, move, u, v) => {
    if (last !== kind) { stroke(); context.beginPath(); last = kind; }
    if (move) context.moveTo(u, v); else context.lineTo(u, v);
  });
  stroke();
}

export function paintOutlineFrame(canvas, view, project, zoom, viewport, heading) {
  const context = canvas.getContext('2d');
  if (!context) return false;
  const { width, height } = viewport;
  const { west, north } = view.bounds;
  const anchor = project([west, north]), scale = 256 * 2 ** zoom;
  canvas.width = width * 2; canvas.height = height * 2;
  if (!anchor || !issued.get(view)?.live()) return false;
  context.scale(2, 2);
  context.translate(width/2, height/2);
  context.rotate(-heading * Math.PI / 180);
  context.translate(-width/2, -height/2);
  paint(context, view, zoom, anchor[0] - x(west)*scale, anchor[1] - y(north)*scale, Math.max(width, height), width, height);
  return true;
}

export function attachOutlineTiles(map, maps, view, current, failure = () => {}) {
  const layers = map.overlayMapTypes;
  let live = true;
  const tiles = new Set();
  const release = canvas => { if (tiles.delete(canvas)) canvas.width = canvas.height = 0; };
  const overlay = {
    tileSize: new maps.Size(256, 256),
    getTile(coord, zoom, doc) {
      if (!live || !current() || !issued.get(view)?.live()) return doc.createElement('div');
      const canvas = doc.createElement('canvas');
      canvas.width = canvas.height = 512;
      canvas.style.cssText = 'width:256px;height:256px;pointer-events:none';
      const context = canvas.getContext('2d');
      if (!context) {
        queueMicrotask(() => { if (live && current() && issued.get(view)?.live()) failure(); });
        return doc.createElement('div');
      }
      context.scale(2, 2);
      paint(context, view, zoom, -coord.x * 256, -coord.y * 256, 3, 256, 256);
      tiles.add(canvas);
      return canvas;
    },
    releaseTile: release,
  };
  layers.push(overlay);
  return () => {
    live = false;
    for (let i = layers.getLength()-1; i >= 0; i--) if (layers.getAt(i) === overlay) layers.removeAt(i);
    tiles.forEach(release);
  };
}

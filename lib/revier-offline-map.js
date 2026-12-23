import { EMPTY_REVIER_SETTINGS, normalizeRevierSettings } from './revier-core';
import { getRevierBoundaryDateLabel, getRevierBoundaryDateNotice, getRevierBoundaryNotices } from './revier-provenance';
import { facilityLabels } from './revier-entry-types';
import { getRevierMapDistance } from './revier-map-measure';

// Portable, passive vector document. No basemap, scripts, imported markup,
// links, fonts or images. Only XML text nodes receive user-supplied strings.
function escapeText(value) {
  return String(value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffe\uffff\ud800-\udfff]/gu, ' ')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function lines(value, max) {
  const result = [];
  let current = '';
  for (const word of value.trim().split(/\s+/)) {
    if (current && current.length + word.length + 1 > max) {
      result.push(current);
      current = '';
    }
    if (current) current += ' ';
    for (const char of word) {
      if (current.length + char.length > max) { result.push(current); current = ''; }
      current += char;
    }
  }
  if (current) result.push(current);
  return result;
}

const labelTime = new Intl.DateTimeFormat('de-CH', {
  timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short',
});
const ink = '#153f33', muted = '#405e52', gold = '#8a510d';
const W = 1040, size = 944, left = 48;
const text = (x, y, value, fontSize = 26, colour = ink, weight = 400, anchor = 'start') =>
  '<text x="' + x + '" y="' + y + '" fill="' + colour + '" font-size="' + fontSize +
  '" font-weight="' + weight + '" text-anchor="' + anchor + '">' + escapeText(value) + '</text>';

function mapProjection(polygons, points, top) {
  const all = [...polygons.flat(2), ...points.map(p => p.position)];
  if (!all.length) throw new Error('Zum Speichern fehlt eine Grenze oder ein Kartenpunkt.');
  const lon = all.map(p => p[0]), lat = all.map(p => p[1]);
  const west = Math.min(...lon), east = Math.max(...lon), south = Math.min(...lat), north = Math.max(...lat);
  const midLon = (west + east) / 2, midLat = (south + north) / 2;
  if (east - west >= 180 || Math.abs(midLat) >= 89) throw new Error('Dieser Ausschnitt kann nicht zuverlässig dargestellt werden.');
  // Local equirectangular projection, with the ruler calibrated at mid-latitude.
  const dx = getRevierMapDistance([0, midLat], [1, midLat]);
  const dy = getRevierMapDistance([0, 0], [0, 1]);
  const scale = (size - 144) / Math.max((east - west) * dx, (north - south) * dy, 200);
  const target = 220 / scale, power = 10 ** Math.floor(Math.log10(target));
  const metres = [5, 2, 1].find(n => n * power <= target) * power;
  function project([x, y]) {
    return [left + size / 2 + (x - midLon) * dx * scale, top + size / 2 - (y - midLat) * dy * scale];
  }
  return { project, metres, length: metres * scale };
}

// Preserve the exact plotted position of every record. Group only the numbered
// labels, and give each group the same number in the key below the drawing.
function numberPoints(points, project) {
  const groups = [];
  for (const point of points) {
    const [x, y] = project(point.position);
    let group = groups.find(g => Math.hypot(x - g.x, y - g.y) < 54);
    if (!group) {
      group = { x, y, index: groups.length + 1, entries: [] };
      groups.push(group);
    }
    group.entries.push({ ...point, x, y });
  }
  return groups;
}

function sourceLines(source) {
  if (!source) return [];
  const info = getRevierBoundaryNotices(source);
  const dates = getRevierBoundaryDateLabel(info.sourceId) + ' ' + info.datasetDate;
  return [
    info.attribution, info.title + ' · Objekt ' + info.featureId + ' · ' + dates,
    'Abrufangabe ' + info.fetchedAt + ' · ' + (info.changed ? 'Bearbeitete Grenzskizze' : 'Übernommene Grenzskizze'),
    getRevierBoundaryDateNotice(info.sourceId), info.description,
    'Lizenz · ' + info.license, ...new Set([info.url, info.licenseUrl, info.termsUrl]),
  ].filter(Boolean);
}

export function exportRevierOfflineMap(territory, includeObservations = false, now = new Date()) {
  const area = normalizeRevierSettings({ ...EMPTY_REVIER_SETTINGS, territories: [territory] })?.territories[0];
  if (!area || typeof includeObservations !== 'boolean') throw new Error('Bitte das Revier und seine Einträge prüfen.');
  const polygons = area.boundary === null ? [] : area.boundary.type === 'Polygon'
    ? [area.boundary.coordinates] : area.boundary.coordinates;
  const points = area.facilities.map(f => ({
    position: f.position, title: f.name, detail: facilityLabels[f.type], colour: ink,
  }));
  if (includeObservations) {
    const recent = [...area.observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt));
    for (const o of recent) points.push({
      position: o.position, title: o.species + ' · ' + o.count,
      detail: 'Sichtung · ' + labelTime.format(Date.parse(o.observedAt)), colour: gold,
    });
  }

  const drawing = [];
  let y = 48;
  drawing.push(text(left, y, 'JAGDLATEIN   /   PRIVAT', 25, gold, 700),
    text(W-left, y, labelTime.format(now), 24, muted, 400, 'end'));
  y += 58;
  for (const line of lines(area.name, 23)) { drawing.push(text(left, y, line, 40, ink, 700)); y += 47; }
  drawing.push(text(left, y, polygons.length ? 'Grenzskizze · ohne Rechtswirkung oder GPS' : 'Nur Punkte · keine Reviergrenze oder GPS', 28, ink, 600));
  y += 34;
  const top = y;
  const { project, metres, length } = mapProjection(polygons, points, top);
  drawing.push('<rect x="48" y="' + y + '" width="944" height="944" rx="22" fill="#e7eee4"/>');
  for (const polygon of polygons) {
    const shape = polygon.map(ring => 'M' + ring.map(coord => project(coord).join(',')).join('L') + 'Z').join('');
    drawing.push('<path d="' + shape + '" fill-rule="evenodd" stroke-linejoin="round" stroke="#195442" stroke-width="4" fill="#b2d5b4"/>');
  }
  for (let i = 1; i < 4; i++) {
    const delta = i * size / 4;
    drawing.push('<path d="M' + left + ' ' + (top + delta) + 'h' + size + 'M' + (left + delta) + ' ' + top +
      'v' + size + '" stroke="#2d6151" stroke-opacity=".3" stroke-width="1.5" stroke-dasharray="7 6"/>');
  }
  const groups = numberPoints(points, project);
  for (const group of groups) {
    const { x, y, entries } = group;
    for (const p of entries) {
      drawing.push('<path d="M' + p.x + ' ' + p.y + 'L' + x + ' ' + (y-34) + '" stroke="#496252" stroke-width="2"/>');
    }
  }
  for (const group of groups) for (const p of group.entries) {
    drawing.push('<circle cx="' + p.x + '" cy="' + p.y + '" r="6" stroke="#fff" stroke-width="2" fill="' + p.colour + '"/>');
  }
  for (const { x, y, index, entries } of groups) {
    drawing.push('<circle cx="' + x + '" cy="' + (y-36) + '" r="24" fill="' + entries[0].colour + '" stroke="#fff" stroke-width="3"/>',
      text(x, y-27, index, index > 99 ? 18 : 26, '#fff', 700, 'middle'));
  }
  drawing.push(text(956, top + 36, 'N', 25, ink, 700, 'middle'),
    '<path d="M956 ' + (top + 45) + 'l-13 37 13-9 13 9Z" fill="#153f33"/>');
  y += size + 39;
  drawing.push('<path d="M48 ' + (y-12) + 'v12h' + length + 'v-12" stroke="#153f33" stroke-width="4" fill="none"/>',
    text(64 + length, y, 'ca. ' + (metres >= 1000 ? metres/1000 + ' km' : metres + ' m'), 25, ink, 600),
    text(W-left, y, 'Massstab in der Kartenmitte', 26, muted, 400, 'end'));
  if (points.length) {
    y += 65;
    drawing.push(text(left, y, 'Einrichtungen' + (includeObservations ? ' und Sichtungen' : ''), 32, ink, 700));
    if (groups.length < points.length) {
      y += 39;
      drawing.push(text(left, y, 'Nahe Punkte teilen sich eine Nummer.', 26, muted));
    }
    for (const {index, entries} of groups) for (const entry of entries) {
      y += 48;
      drawing.push(text(left, y, index, 30, entry.colour, 700));
      for (const line of lines(entry.title, 26)) {
        drawing.push(text(122, y, line, 32, ink, 600));
        y += 39;
      }
      drawing.push(text(122, y, entry.detail, 28, entry.colour));
    }
  }
  y += 64;
  drawing.push(text(left, y, 'Hinweise', 29, ink, 700));
  for (const paragraph of ['Private Momentaufnahme zur Orientierung. Angaben und Grenzverlauf vor Ort prüfen.',
    ...sourceLines(area.boundarySource)]) {
    y += 8;
    for (const line of lines(paragraph, 39)) { y += 31; drawing.push(text(left, y, line, 24, muted)); }
  }
  const height = y + 45;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + height + '" viewBox="0 0 ' + W + ' ' + height +
    '" font-family="Arial, sans-serif" xml:lang="de-CH"><title>Offline-Karte · ' + escapeText(area.name) + '</title>' +
    '<rect width="100%" height="100%" fill="#fffdf6"/>' + drawing.join('') + '</svg>';
}

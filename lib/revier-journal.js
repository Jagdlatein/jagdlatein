import { facilityLabels } from './revier-entry-types';
import { getRevierMapDistance } from './revier-map-measure';

// Same calendar as the existing sighting labels. A local day can span 23 or
// 25 hours, so compare dates, not elapsed milliseconds since the observation.
const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function journalDay(timestamp) {
  if (!Number.isFinite(timestamp)) return null;
  const parts = Object.fromEntries(calendar.formatToParts(timestamp).map(p => [p.type, p.value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86400000;
}

function normalise(text) {
  return text.toLowerCase().normalize('NFC').replace(/ä/g, 'ae').replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');
}
const newestFirst = (a, b) => b.time - a.time;

export function journalRows(territory, { query = '', kind = 'all', type = '', days = 0 } = {}, today = journalDay(Date.now())) {
  const terms = normalise(query.trim()).split(/\s+/).filter(Boolean);
  const matches = (...fields) => {
    if (!terms.length) return true;
    const text = normalise(fields.join(' '));
    return terms.every(term => text.includes(term));
  };
  const facilities = kind === 'observation' ? [] : territory.facilities
    .filter(item => (!type || type === item.type) &&
      matches(item.name, facilityLabels[item.type], item.note, item.inspection?.note))
    .map(record => ({ kind: 'facility', record }));
  const sightings = kind === 'facility' ? [] : territory.observations
    .filter(item => matches(item.species, item.note))
    .map(record => ({ kind: 'observation', record, time: Date.parse(record.observedAt) }))
    .filter(({ time }) => {
      if (!days) return true;
      const day = journalDay(time);
      return day !== null && today !== null && day <= today && day > today - days;
    })
    .sort(newestFirst);
  return [...facilities, ...sightings];
}

// Only compare the selected territory's own recorded points, never map
// boundaries, device position or records from another territory.
export function nearbySightings(position, sightings, radius) {
  if (![100, 250, 500, 1000].includes(radius)) return [];
  return sightings.map(record => ({
    record, distance: getRevierMapDistance(position, record.position), time: Date.parse(record.observedAt),
  })).filter(row => row.distance !== null && row.distance <= radius && Number.isFinite(row.time))
    .sort(newestFirst);
}

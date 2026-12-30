import { MUENSTER, isDrawableRegionalReference } from './revier-regional-sources';

// These three labels belong to jagd01. They are not the land-use
// classifications from jagd02, and a Jagd-Bogen is only a subarea.
const types = ['Eigenjagd', 'Jagd', 'Jagd-Bogen'];

export function isMuensterOutline(entry) {
  return entry?.kind === 'reference-area' && entry.status === 'ready' &&
    entry.boundarySource?.sourceId === MUENSTER && entry.boundarySource.featureId === entry.id &&
    isDrawableRegionalReference(MUENSTER, entry.id);
}

export function muensterRows(dataset) {
  if (dataset?.source?.id !== MUENSTER) return [];
  const rows = [];
  for (const entry of dataset.entries) {
    if (!isMuensterOutline(entry)) continue;
    const type = types.find(name => entry.name === entry.id + ' · ' + name);
    if (type) rows.push({ entry, type });
  }
  return rows;
}

export function muensterMapChoices(rows, query) {
  if (query.trim()) return [];
  return types.map(type => ({
    town: type, entries: rows.filter(row => row.type === type).map(row => row.entry),
  })).filter(choice => choice.entries.length);
}

export function matchMuensterAreas(rows, query) {
  const text = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text) return rows;
  const label = text === 'jagdbogen' || text === 'jagd bogen' ? 'jagd-bogen' : text;
  if (types.some(type => type.toLowerCase() === label)) return rows.filter(row => row.type.toLowerCase() === label);
  // The letter is part of the identifier. Never map a bare number or
  // a withdrawn identifier (e.g. O_7) to a different area.
  const code = /^([aosw])(?:[ _]?([1-9]\d?))?(?: · (eigenjagd|jagd|jagd-bogen))?$/.exec(text);
  if (!code || (!code[2] && code[3])) return [];
  const prefix = code[1].toUpperCase() + '_';
  return rows.filter(({ entry, type }) => (!code[3] || type.toLowerCase() === code[3]) &&
    (code[2] ? entry.id === prefix + code[2] : entry.id.startsWith(prefix)));
}

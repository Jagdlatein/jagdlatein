import { WETTERAUKREIS } from './revier-regional-sources';

// Search only the active, validated catalogue. Never turn a display name,
// numeric fragment or a saved alias into a feature identity.
const fold = value => value.normalize('NFC').toLowerCase().replace(/ß/g, 'ss');
const plain = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const spelled = value => plain(value.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));
const words = value => value.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function forms(value) {
  const folded = fold(value);
  return [...new Set([plain(folded), spelled(folded)])].map(words);
}

export function findTerritoryCopies(territories, source, entry) {
  return territories.filter(item => item.country === source.country && item.region === source.region &&
    item.boundarySource?.sourceId === source.id && item.boundarySource.featureId === entry.id);
}

export function territorySearchRows(dataset, territories) {
  const rows = [];
  if (!dataset) return rows;
  const labels = new Map();
  for (const entry of dataset.entries) {
    if (entry.kind !== 'territory') continue;
    const copies = findTerritoryCopies(territories, dataset.source, entry);
    const names = forms(entry.name);
    const aliases = copies.length === 1 ? forms(copies[0].name) : [];
    const id = words(plain(fold(entry.id)));
    const number = entry.districtNumber || (dataset.source?.districtNumberAsName ? entry.name : '');
    const district = number ? words(plain(fold(number))) : '';
    const label = JSON.stringify([entry.name, district]);
    const previous = labels.get(label);
    const row = { entry, sourceId: dataset.source.id, copies, names, aliases, id, district, duplicate: !!previous, fields: [...names, ...aliases, id, district] };
    if (previous) previous.duplicate = true;
    else labels.set(label, row);
    rows.push(row);
  }
  return rows;
}

function exactNumber(field, query) {
  return field === query || (/\d/.test(query) && field.replaceAll(' ', '') === query.replaceAll(' ', ''));
}

function score(row, query) {
  // The two halves of a Wetterau number are ordered. In particular 10_08
  // has no approved outline and must never point at the polygon for 08_10.
  if (row.sourceId === WETTERAUKREIS) {
    const number = /(?:^| )(\d{2}) ?(\d{2})(?= |$)/.exec(query);
    if (number) {
      if (row.aliases.includes(query) && !/^(?:(?:revier|reviernummer|nr|nummer) )?\d{2} ?\d{2}$/.test(query)) return 3;
      const ordered = number[1] + ' ' + number[2];
      if (row.id !== ordered) return Infinity;
      if (query.trim() === number[0].trim()) return 1;
      query = query.replace(number[0], ' ' + ordered).trim();
    }
  }
  if (exactNumber(row.district, query)) return 0;
  if (exactNumber(row.id, query)) return 1;
  if (row.names.includes(query)) return 2;
  if (row.aliases.includes(query)) return 3;
  const terms = query.split(' ');
  if (!terms.every(term => row.fields.some(field => field.includes(term)))) return Infinity;
  if (terms.every(term => row.fields.some(field => (' ' + field + ' ').includes(' ' + term + ' ')))) return 4;
  return row.fields.some(field => field.startsWith(query)) ? 5 : 6;
}

export function matchRevierTerritories(rows, query) {
  if (!query.trim()) return rows;
  const needles = forms(query).filter(Boolean);
  for (const value of [...needles]) {
    const number = value.replace(/^(?:revier |reviernummer |nr |nummer )(?=[a-z]?\d)/, '');
    if (number !== value) needles.push(number);
  }
  if (!needles.length) return [];
  const groups = Array.from({ length: 7 }, () => []);
  for (const row of rows) {
    const rank = Math.min(...needles.map(needle => score(row, needle)));
    if (Number.isFinite(rank)) groups[rank].push(row);
  }
  return groups.flat();
}

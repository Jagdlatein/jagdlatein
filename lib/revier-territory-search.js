import { WETTERAUKREIS } from './revier-regional-sources';
import { AMMERLAND_BOUNDARY_SOURCE_ID, AMMERLAND_TOWNS, ammerlandTown } from './revier-ammerland';
import { SG_ARCHIVE, stGallenMunicipalities } from './revier-stgallen-municipalities';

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
    const town = ammerlandTown(dataset.source.id, entry.id);
    const municipalities = stGallenMunicipalities(dataset.source.id, entry);
    const municipalityNames = municipalities?.flatMap(forms) || [];
    const fields = [...names, ...aliases, id, district];
    if (town) fields.push(...forms(town));
    fields.push(...municipalityNames);
    const row = { entry, sourceId: dataset.source.id, copies, names, aliases, id, district, town, municipalities, municipalityNames, duplicate: !!previous, fields };
    if (previous) previous.duplicate = true;
    else labels.set(label, row);
    rows.push(row);
  }
  return rows;
}

function exactNumber(field, query) {
  return field === query || (/\d/.test(query) && field.replaceAll(' ', '') === query.replaceAll(' ', ''));
}

function score(row, query, reservedNumber) {
  // The two halves of a Wetterau number are ordered. In particular 10_08
  // has no approved outline and must never point at the polygon for 08_10.
  if (row.sourceId === WETTERAUKREIS) {
    const number = /(?:^| )(\d{2}) ?(\d{2})(?= |$)/.exec(query);
    if (number) {
      if (!reservedNumber && row.aliases.includes(query) && !/^(?:(?:revier|reviernummer|nr|nummer) )?\d{2} ?\d{2}$/.test(query)) return 3;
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

function ammerlandMatches(rows, needle) {
  // Scope an explicit municipality first. Neither an alias nor a technical
  // object number should expand a search for the number printed in a name.
  const towns = AMMERLAND_TOWNS.filter(town => (' ' + needle + ' ').includes(' ' + fold(town) + ' '));
  if (towns.length > 1) return [];
  const town = towns[0];
  const objectId = /(?:^| )(?:objekt|jagdbezirke) (\d+)(?= |$)/.exec(needle);
  const number = /(?:^| )(?:nr|nummer) (\d+[a-z]?(?: \d+[a-z]?)?)(?= |$)/.exec(needle);
  if (!town && !objectId && !number) return null;
  const rest = needle.replace(objectId?.[0] || '', ' ').replace(number?.[0] || '', ' ').trim().split(/ +/).filter(Boolean);
  return rows.filter(row => {
    if (!row.town || (town && row.town !== town) || (objectId && objectId[1] !== row.entry.id)) return false;
    if (number) {
      const printed = /\bnr\.?\s*(\d+[a-z]?(?:\/\d+[a-z]?)?)(?=\s|$)/i.exec(row.entry.name);
      if (!printed || words(fold(printed[1])) !== number[1]) return false;
    }
    return rest.every(term => [fold(row.town), ...row.names].some(field => field.includes(term)));
  });
}

// A complete SG municipality identifies a set of outlines, even for short
// names such as Au or Wil. Do not match other towns merely containing it.
function stGallenMatches(rows, needles) {
  const explicit = /(?:^| )(?:nr|nummer|reviernummer|revier) (\d+)(?= |$)/;
  const number = explicit.exec(needles[0]);
  const digits = /(?:^| )(\d+)(?= |$)/;
  const id = (number || digits.exec(needles[0]))?.[1];
  const terms = needles.map(value => value.replace(number ? explicit : digits, ' ').trim()
    .replace(/^gemeinde /, '').replace(/\bsankt /g, 'st ').replace(/ +/g, ' '));
  const compact = terms.map(term => term.replaceAll(' ', ''));
  const local = rows.filter(row => row.municipalityNames.some(name => compact.includes(name.replaceAll(' ', ''))));
  if (local.length) {
    if (id) return local.filter(row => row.id === id);
    const exact = row => row.names.some(name => terms.includes(name));
    return local.sort((a,b) => Number(exact(b)) - Number(exact(a)));
  }
  if (!id) return null;
  // A bare number still offers partial results. With a municipality, keep
  // its complete words even when a district name is also supplied (Au ≠ Wartau).
  const towns = new Set(rows.flatMap(row => row.municipalityNames));
  const required = [...towns].filter(name => terms.some(term => (' ' + term + ' ').includes(' ' + name + ' ')));
  if (!number && !required.length) return null;
  const precise = rows.filter(row => row.id === id && required.every(name => row.municipalityNames.includes(name)) &&
    terms.some(term => !term || term.split(/ +/).every(part => row.fields.some(field => field.includes(part)))));
  if (!terms[0] && precise.length) {
    // Retain a saved copy with this exact alias after the original number.
    return precise.concat(rows.filter(row => row.id !== id && row.aliases.includes(id)));
  }
  return precise;
}

export function matchRevierTerritories(rows, query) {
  if (!query.trim()) return rows;
  const needles = forms(query).filter(Boolean);
  if (!needles.length) return [];
  if (rows[0]?.sourceId === AMMERLAND_BOUNDARY_SOURCE_ID) {
    const filtered = ammerlandMatches(rows, needles[0]);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === SG_ARCHIVE && rows.some(row => row.municipalities)) {
    const filtered = stGallenMatches(rows, needles);
    if (filtered) return filtered;
  }
  const code = rows[0]?.sourceId === WETTERAUKREIS && /(?:^| )(\d{2}) ?(\d{2})(?= |$)/.exec(needles[0]);
  const reservedNumber = code && rows.some(row => row.id === code[1] + ' ' + code[2]);
  for (const value of [...needles]) {
    const number = value.replace(/^(?:revier |reviernummer |nr |nummer )(?=[a-z]?\d)/, '');
    if (number !== value) needles.push(number);
  }
  const groups = Array.from({ length: 7 }, () => []);
  for (const row of rows) {
    const rank = Math.min(...needles.map(needle => score(row, needle, reservedNumber)));
    if (Number.isFinite(rank)) groups[rank].push(row);
  }
  return groups.flat();
}

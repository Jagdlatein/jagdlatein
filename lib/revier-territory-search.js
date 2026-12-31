import { VORARLBERG } from './revier-vorarlberg-label';
import { AG_ORIGINAL_CATALOGUE, getAargauBoundaryKind } from './revier-aargau-catalogue';
import { hasSwissNumber, isAargau, aargauKind, aargauPeriod, AARGAU_2019 } from './revier-swiss-numbers';
import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';
import { matchesKaerntenTerritory } from './revier-kaernten-entry';
import { ZURICH, ZURICH_DISTRICTS, ZURICH_REFERENCE_NAMES, matchesZurichEntry, zurichEntry } from './revier-zurich-catalogue';
import { AARGAU_2027, BURGENLAND, CHAM, ESSEN, NIENBURG, STEINFURT, WETTERAUKREIS, regionalTerritoryId } from './revier-regional-sources';
import { SOLOTHURN, municipalityDetails } from './revier-municipality-register';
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

function townForms(town) {
  const original = forms(town);
  const shorter = town.replace(/ \(SO\)$/, '').replace(/\bSankt /g, 'St. ');
  return shorter === town ? original : [...original, ...forms(shorter)];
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
    if (entry.kind !== 'territory' || (dataset.source.id === ZURICH && !matchesZurichEntry(entry))) continue;
    if (dataset.source.id === KAERNTEN_SOURCE.id && !matchesKaerntenTerritory(entry)) continue;
    if (dataset.source.id === AARGAU_2019 && getAargauBoundaryKind(entry.id, entry.name) !== 'territory') continue;
    if (isAargau(dataset.source.id) && aargauKind(dataset.source.id, entry.id) !== 'territory') continue;
    const copies = findTerritoryCopies(territories, dataset.source, entry);
    const names = forms(entry.name);
    const aliases = copies.length === 1 ? forms(copies[0].name) : [];
    const id = words(plain(fold(entry.id)));
    const number = entry.districtNumber || (dataset.source?.districtNumberAsName ? entry.name : '');
    const district = number ? words(plain(fold(number))) : '';
    const label = JSON.stringify([entry.name, district]);
    const previous = labels.get(label);
    const town = ammerlandTown(dataset.source.id, entry.id);
    const details = municipalityDetails(dataset.source.id, entry);
    const municipalities = details?.municipalities || (dataset.source.id === STEINFURT ? steinfurtTowns(entry) : stGallenMunicipalities(dataset.source.id, entry));
    const municipalityNames = municipalities?.flatMap(details ? townForms : forms) || [];
    const fields = [...names, ...aliases, id, district];
    if (town) fields.push(...forms(town));
    fields.push(...municipalityNames);
    const row = { entry, sourceId: dataset.source.id, copies, names, aliases, id, district, town, ...details, municipalities, municipalityNames, duplicate: !!previous, fields };
    if (dataset.source.id === VORARLBERG) row.vorarlbergNames = vorarlbergNames(entry.name.slice(3));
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

const explicitSG = /(?:^| )(?:nr|nummer|reviernummer|revier) (\d+)(?= |$)/;
export function stGallenMapNumber(query, matches) {
  const value = forms(query)[0];
  if (/^\d+$/.test(value) && matches.some(row => row.entry.id === value)) return value;
  return explicitSG.exec(value)?.[1];
}

// A complete SG municipality identifies a set of outlines, even for short
// names such as Au or Wil. Do not match other towns merely containing it.
function stGallenMatches(rows, needles) {
  const number = explicitSG.exec(needles[0]);
  const digits = /(?:^| )(\d+)(?= |$)/;
  const id = (number || digits.exec(needles[0]))?.[1];
  const terms = needles.map(value => value.replace(number ? explicitSG : digits, ' ').trim()
    .replace(/^gemeinde /, '').replace(/\bsankt /g, 'st ').replace(/ +/g, ' '));
  const compact = terms.map(term => term.replaceAll(' ', ''));
  const local = rows.filter(row => row.municipalityNames.some(name => compact.includes(name.replaceAll(' ', ''))));
  if (local.length) {
    if (id) return local.filter(row => row.id === id);
    const exact = row => row.names.some(name => terms.includes(name));
    return local.sort((a,b) => Number(exact(b)) - Number(exact(a)));
  }
  if (!id) {
    // If the whole query consists of several named municipalities, it
    // describes their common records. A private alias cannot add another.
    const known = [...new Set(rows.flatMap(row => row.municipalityNames))].sort((a,b) => b.length - a.length);
    for (const term of terms) {
      const required = [];
      let rest = term;
      while (rest) {
        const town = known.find(name => rest === name || rest.startsWith(name + ' '));
        if (!town) break;
        required.push(town);
        rest = rest.slice(town.length).trim();
      }
      if (!rest && required.length > 1) return rows.filter(row => required.every(name => row.municipalityNames.includes(name)));
    }
    return null;
  }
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

// Only names from the reviewed Steinfurt catalogue carry a municipality
// list. A private alias, even one with the same separators, never supplies it.
function steinfurtTowns(entry) {
  const prefix = entry.id + ' · ';
  if (!/^\d{2}-\d{3}$/.test(entry.id) || !entry.name.startsWith(prefix)) return null;
  const towns = entry.name.slice(prefix.length).split('/');
  return towns.every(town => town && town.trim() === town) ? towns : null;
}

// The two groups identify one district. Never use partial word matches on
// a complete number, including one whose outline was withheld.
function steinfurtMatches(rows, needles) {
  const pattern = /(?:^| )(\d{2})(\d{3})(?= |$)|(?:^| )(\d{1,2}) (\d{1,3})(?= |$)/;
  const match = pattern.exec(needles[0]);
  const id = match && (match[1] || match[3]).padStart(2, '0') + '-' + (match[2] || match[4]).padStart(3, '0');
  const parts = needles.map(value => (match ? value.replace(pattern, ' ').replace(/\b(?:bezirk|jagdbezirk|revier|reviernummer|nr|nummer)\b/g, ' ') : value)
    .trim().replace(/^gemeinde /, '').trim().split(/ +/).filter(Boolean));
  if (id) return rows.filter(row => row.entry.id === id &&
    parts.some(names => names.every(name => row.municipalityNames.some(town => town.startsWith(name)))));
  if (/\d+ \d+|\d{5,}/.test(needles[0])) return [];
  const towns = new Set(rows.flatMap(row => row.municipalityNames));
  const known = parts.find(names => names.length && names.every(name => towns.has(name)));
  return known ? rows.filter(row => known.every(name => row.municipalityNames.includes(name))) : null;
}

// In Burgenland all nine district codes are also object IDs. Eight district
// names double as towns. Only a labelled district query selects that level.
function registeredMatches(rows, needles) {
  const at = rows[0].sourceId === BURGENLAND;
  const first = needles[0];
  if (at && /^bezirk(?: |$)/.test(first)) {
    const names = needles.map(text => text.slice(6).trim());
    if (/\d/.test(names[0])) return rows.filter(row => row.county && (row.countyCode === names[0] ||
      forms(row.county).some(name => names.includes(name + ' ' + row.countyCode) || names.includes(row.countyCode + ' ' + name))));
    const matches = rows.filter(row => row.county && forms(row.county).some(name => names.includes(name)));
    return matches.length ? matches : rows.filter(row => row.county && forms(row.county).some(name => names.some(term => name.startsWith(term))));
  }
  if (at && /^(?:gemeinde (?:(?:nummer|nr) )?|gemeindenummer |gemnr )?\d{5}$/.test(first)) {
    return rows.filter(row => row.municipalCode === first.slice(-5));
  }
  if (/^(?:gemeinde (?:(?:nummer|nr|id) )?\d+\b|gemeindenummer |gemnr )/.test(first)) return [];
  const townOnly = /^gemeinde(?: |$)/.test(first);
  const numberPattern = /(?:^| )(?:(?:quell id|id|objekt|nr|nummer|reviernummer|revier) )?(\d+)(?= |$)/;
  const id = numberPattern.exec(first)?.[1];
  const terms = needles.map(text => text.replace(numberPattern, ' ').trim().replace(/^gemeinde(?: |$)/, '').trim());
  if (id && /\d/.test(terms[0])) return [];
  const candidates = id ? rows.filter(row => row.id === id) : rows;
  if (!terms[0]) return candidates;
  const local = candidates.filter(row => row.municipalityNames.some(name => terms.includes(name)));
  if (local.length) return local.sort((a,b) => Number(b.names.some(name => terms.includes(name))) - Number(a.names.some(name => terms.includes(name))));
  if (rows.some(row => row.municipalityNames.some(name => terms.includes(name)))) return [];
  if (townOnly) return candidates.filter(row => row.municipalityNames.some(name => terms.some(term => name.startsWith(term))));
  if (id || terms.some(term => term.includes(' '))) {
    // Several full town names describe their intersection. Match the
    // longest first so that e.g. Wangen bei Olten does not imply Olten.
    const towns = [...new Set(rows.flatMap(row => row.municipalityNames))].sort((a,b) => b.length - a.length);
    for (const text of terms) {
      let rest = ' ' + text + ' ';
      const required = [];
      for (const name of towns) {
        if (!rest.includes(' ' + name + ' ')) continue;
        required.push(name);
        rest = rest.replace(' ' + name + ' ', ' ');
      }
      if (!required.length) continue;
      const parts = rest.split(' ').filter(Boolean);
      return candidates.filter(row => required.every(name => row.municipalityNames.includes(name)) &&
        parts.every(part => row.names.some(name => name.includes(part))));
    }
    if (id) return candidates.filter(row => terms.some(term => term.split(' ').every(part => row.fields.some(field => field.includes(part)))));
  }
  return null;
}

export function burgenlandDistrictChoices(rows, query) {
  const accepted = query.trim() ? matchRevierTerritories(rows, query) : rows;
  const groups = new Map();
  for (const { entry, county, sourceId } of accepted) {
    if (sourceId !== BURGENLAND || !county || entry.status !== 'ready') continue;
    if (!groups.has(county)) groups.set(county, []);
    groups.get(county).push(entry);
  }
  if (query.trim() && groups.size === 1) return [];
  return Array.from(groups, ([county, entries]) => ({ town: 'Bezirk ' + county, entries }))
    .sort((a,b) => a.town.localeCompare(b.town, 'de'));
}

// The buttons show the districts listed for a municipality, never an
// administrative boundary. A multi-town district occurs once per town.
export function municipalityMapChoices(rows, query) {
  const groups = new Map();
  const registered = [SOLOTHURN, BURGENLAND].includes(rows[0]?.sourceId);
  const filter = forms(query.trim()).filter(Boolean).map(term => registered ? term.replace(/^gemeinde(?: |$)/, '') : term);
  if (query.trim() && !filter.length) return [];
  for (const { entry, municipalities } of rows) {
    if (entry.status !== 'ready' || !municipalities) continue;
    for (const town of municipalities) {
      if (!groups.has(town)) groups.set(town, []);
      groups.get(town).push(entry);
    }
  }
  const choices = Array.from(groups, ([town, entries]) => ({ town, entries }));
  const names = registered ? townForms : forms;
  if (filter.length && choices.some(({ town }) => names(town).some(name => filter.includes(name)))) return [];
  return choices.filter(({ town }) => !filter.length || names(town).some(name => filter.some(term => name.startsWith(term))))
    .sort((a, b) => a.town.localeCompare(b.town, 'de'));
}

// In Essen the municipal labels (e.g. I/1 vs 44 II) differ from the
// technical IDs. These shortcuts group labels only, never jurisdictions.
const essenGroups = ['I/…', '13–29', '30–39', '40–46'];

function essenLabel({ entry, sourceId }) {
  if (sourceId !== ESSEN || entry.kind !== 'territory') return '';
  const label = /^Jagdbezirk (I\/\d+|\d+(?: a| I{1,3}| \+ 36)?)$/.exec(entry.name)?.[1];
  return label ? fold(label).replaceAll(' ', '') : '';
}

function essenGroup(row) {
  const label = essenLabel(row);
  if (label.startsWith('i/')) return essenGroups[0];
  const number = parseInt(label, 10);
  return number >= 13 && number <= 46 ? essenGroups[number < 30 ? 1 : number < 40 ? 2 : 3] : null;
}

export function essenMapChoices(rows, query) {
  if (query.trim()) return [];
  return essenGroups.map(town => ({
    town,
    entries: rows.filter(row => row.entry.status === 'ready' && regionalTerritoryId(ESSEN, row.entry.id) &&
      essenGroup(row) === town).map(row => row.entry),
  })).filter(option => option.entries.length);
}

function essenMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  const value = text.replace(/^(?:jagdbezirk |bezirk |revier )/, '').replace(/^(?:nr\.?|nummer) */, '');
  const group = value === 'i/' ? essenGroups[0] : essenGroups.find(label => fold(label) === value);
  if (group) return rows.filter(row => essenGroup(row) === group);
  if (/^(?:i *\/ *\d+|\d+(?: *(?:a|i{1,3}|\+ *36))?)$/.test(value)) {
    const key = value.replaceAll(' ', '');
    return rows.filter(row => {
      const label = essenLabel(row);
      if (key === '44') return /^44i{1,3}$/.test(label);
      if (key === '35' || key === '36') return label === '35+36';
      return label === key;
    });
  }
  if (text === 'jagdbezirk' || text === 'essen') return rows;
  // Keep aliases searchable, but don't fold mis-typed numbers into a hit.
  if (!/^\p{L}/u.test(text) ||
      /^(?:(?:nr|nummer|jagdbezirk|bezirk|revier|id|objekt|kennung|quell[- ]?id|i)(?:\b|\d))/.test(text)) return [];
  return rows.filter(row => {
    if (row.copies.length !== 1) return false;
    const alias = fold(row.copies[0].name);
    return /\p{N}/u.test(text) ? alias === text : alias.includes(text);
  });
}

// Nienburg publishes a running number and district type. Only these
// two parts of the archive label may satisfy a district lookup.
const nienburgTypes = [
  { label: 'Gemeinschaftlicher Jagdbezirk', short: 'Gemeinschaftsjagd' },
  { label: 'Eigenjagdbezirk', short: 'Eigenjagd' },
];

function nienburgType({ sourceId, entry }) {
  if (sourceId !== NIENBURG || entry.kind !== 'territory' || !/^[1-9]\d*$/.test(entry.id)) return null;
  return nienburgTypes.find(type => entry.name === 'Nr. ' + entry.id + ' · ' + type.label);
}

export function nienburgMapChoices(rows, query) {
  if (query.trim()) return [];
  return nienburgTypes.map(type => ({
    town: type.short,
    entries: rows.filter(row => row.entry.status === 'ready' && nienburgType(row) === type).map(row => row.entry),
  })).filter(option => option.entries.length);
}

function nienburgMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  // Inspect the original punctuation before generic word folding can
  // convert e.g. "-1" or "1.2" to a different district number.
  const number = /^(?:(?:nr\.?|nummer|lfdnr\.?|revier|jagdbezirk) *)?([1-9]\d*)(?: (?:· )?(.+))?$/.exec(text);
  const reversed = !number && /^([a-z ]+?) (?:nr\.? *)?([1-9]\d*)$/.exec(text);
  const id = number?.[1] || reversed?.[2];
  if (!id && /\p{N}/u.test(text)) return [];
  const kind = number ? number[2] : reversed ? reversed[1] : words(text);
  if (!id && !kind) return [];
  const types = nienburgTypes.filter(type => !kind || [type.label, type.short].some(name =>
    id ? fold(name) === kind : fold(name).startsWith(kind)));
  if (!id && !types.length) return null; // Allow text searches for personal names.
  return rows.filter(row => (!id || row.entry.id === id) && types.includes(nienburgType(row)));
}

// Aargau numbers depend on the edition. Thurgau supplies irnummer as
// a string, not an ordinal or an ogc_fid. Preserve every digit.
const swissNumber = /^(?:(?:nr\.?|nummer|reviernummer|revier|kennung) *)?(\d{1,6})$/;
const agProtected = AG_ORIGINAL_CATALOGUE.filter(entry => entry.kind === 'special-area').flatMap(entry => forms(entry.name));
const agReserved = new Set([...AG_ORIGINAL_CATALOGUE.flatMap(entry => forms(entry.name)), ...forms('Wessenberg'), ...forms('Wesseberg')]);

// The two protected areas have the same identifiers in both editions.
// Explain an exact query without turning it into a selectable result.
export function swissEmptySearchMessage(sourceId, query) {
  if (!isAargau(sourceId)) return 'Kein passendes Revier gefunden.';
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  const id = swissNumber.exec(text)?.[1];
  const area = AG_ORIGINAL_CATALOGUE.find(entry => entry.kind === 'special-area' &&
    (String(entry.number) === id || fold(entry.name) === text));
  if (area) return area.name + ' · Nr. ' + area.number + ' ist ein Schonrevier. Nur auf der Karte sichtbar.';
  if (sourceId === AARGAU_2027 && text === 'wesseberg') {
    return 'Die Pachtliste schreibt «Wesseberg». Suche auf der Karte nach «Wessenberg» oder Nr. 69.';
  }
  return 'Kein Treffer für ' + aargauPeriod(sourceId) + '.';
}

// Offer only an explicit change of edition. Never send an unsuccessful
// number straight to another map or replace a saved copy.
export function earlierAargauNumber(sourceId, query) {
  if (sourceId !== AARGAU_2027) return null;
  const number = swissNumber.exec(fold(query.trim()).replace(/\s+/g, ' '))?.[1];
  return number && !aargauKind(sourceId, number) && aargauKind(AARGAU_2019, number) === 'territory' ? number : null;
}

function swissMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  const ag = isAargau(rows[0].sourceId);
  const number = swissNumber.exec(text)?.[1];
  if (number) return rows.filter(row => row.entry.id === number);
  // The two special areas are displayed on the map only. A saved alias
  // cannot borrow either name, even with an added number or type.
  const needles = forms(text);
  if (ag && agProtected.some(name => needles.some(term => (' ' + term.replace(/\p{N}+/gu, ' ') + ' ').includes(' ' + name + ' ')))) return [];
  const names = terms => rows.filter(row => row.names.some(name => terms.includes(name)));
  const hasDigits = /\p{N}/u.test(text);
  const reserved = terms => ag && terms.some(name => agReserved.has(name));
  if (!hasDigits) {
    const exact = names(needles);
    return exact.length || reserved(needles) ? exact : null;
  }
  if (!/^[\p{L}\d]/u.test(text) || /[+−‐‑–—-] *\p{N}/u.test(text)) return [];
  // An original name may itself include a number. Match that name before
  // splitting a name and a trailing bare number into two distinct fields.
  if (/^\p{L}/u.test(text) && !/^(?:nr\.?|nummer|kennung|reviernummer)(?!\p{L})/u.test(text)) {
    const original = names(needles);
    if (original.length) return original;
  }
  const first = !/ · nr\.? *\d+$/.test(text) && /^(?:(?:nr\.?|nummer|kennung|reviernummer|revier) *)?(\d{1,6}) (?:· )?(\p{L}.*)$/u.exec(text);
  const last = !first && /^(\p{L}.*?) (?:· )?((?:nr\.?|nummer|kennung|reviernummer) *)?(\d{1,6})$/u.exec(text);
  if (first || last) {
    const id = first ? first[1] : last[3];
    const terms = forms(first ? first[2] : last[1]);
    const original = names(terms);
    if (original.length || reserved(terms)) return original.filter(row => row.entry.id === id);
    if (first || last[2] || text.includes('·')) return [];
  }
  // An attached number must not turn an official name (including a
  // different edition or spelling) into the alias of another territory.
  const stem = forms(text.replace(/[\s\p{N}]+$/u, ''));
  if (reserved(stem) || names(stem).length) return [];
  // Only an exact, unambiguous personal label may contain other numbers.
  if (!/^\p{L}/u.test(text) || text.includes('·') ||
      /(?:^|[^\p{L}])(?:nr|nummer|revier(?:nummer)?|kennung|objekt|id)(?!\p{L})/u.test(text)) return [];
  return rows.filter(row => row.copies.length === 1 && fold(row.copies[0].name) === text);
}

// A decimal point inside a VoGIS name is significant. Keep 4.3 distinct
// from 43, 4.30 and 14.3, including when a user omits the EJ / GJ prefix.
function vorarlbergNames(value) {
  const normalized = fold(value);
  return [...new Set([plain(normalized), spelled(normalized)])].map(name =>
    (name.match(/\d+\.\d+|[\p{L}\p{N}]+/gu) || []).join(' '));
}

export function vorarlbergMapChoices(rows, query) {
  if (query.trim()) return [];
  return ['EJ', 'GJ'].map(town => ({
    town,
    entries: rows.filter(row => row.sourceId === VORARLBERG && row.entry.status === 'ready' &&
      row.entry.name.startsWith(town + ' ')).map(row => row.entry),
  })).filter(choice => choice.entries.length);
}

function vorarlbergMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  // Parse the WFS object reference before normalising separators. The
  // identifier and the printed name must belong to the very same row.
  const bare = /^(?:reviere\.)?([1-9]\d{0,5})$/.exec(text);
  const first = /^(?:objekt|kennung) ([1-9]\d{0,5})(?: (?:· )?(\p{L}.*))?$/u.exec(text);
  const last = /^(\p{L}.*?) (?:· )?(?:objekt|kennung) ([1-9]\d{0,5})$/u.exec(text);
  const id = bare?.[1] || first?.[1] || last?.[2];
  const label = id ? first?.[2] || last?.[1] || '' : text;
  if (id && !label) return rows.filter(row => row.entry.id === id);
  if (/(?:^|[^\p{L}])(?:objekt|kennung)(?!\p{L})/u.test(label) || label.includes('·') ||
      /[+−‐‑–—-] *\p{N}/u.test(label) || /(?:\d[.,/-]{2,}|\d[,/-]\d)/.test(label)) return [];
  // Punctuation after the category must not send an official query
  // to the private alias search. Keep the same scope for "EJ." and "EJ".
  const type = /^(ej|gj)(?!\p{L})/u.exec(label)?.[1];
  const term = type ? label.slice(2).replace(/^[\s.:/_-]+/, '') : label;
  const candidates = rows.filter(row => (!id || row.entry.id === id) &&
    (!type || row.entry.name.startsWith(type.toUpperCase() + ' ')));
  if (!term) return candidates;
  const needles = vorarlbergNames(term).filter(Boolean);
  if (!needles.length) return [];
  const exact = candidates.filter(row => row.vorarlbergNames.some(name => needles.includes(name)));
  if (exact.length || id) return exact;
  // Digits in a name are complete tokens. A query can never borrow a
  // missing token from an object number or a personal copy.
  if (/\p{N}/u.test(term)) {
    if (!type && /^[\d.]+$/.test(term) && !/^\d+\.\d+$/.test(term)) return [];
    const matches = candidates.filter(row => needles.some(needle => row.vorarlbergNames.some(name =>
      (' ' + name + ' ').includes(' ' + needle + ' '))));
    if (matches.length || type || !/^\p{L}/u.test(term) || /^(?:nr|nummer|reviere?|reviernummer)(?!\p{L})/u.test(term)) return matches;
    return candidates.filter(row => row.copies.length === 1 && fold(row.copies[0].name) === text);
  }
  const roman = word => /^[ivx]+$/.test(word);
  if (!type && !needles.some(needle => needle.split(' ').some(roman))) return null;
  return candidates.filter(row => needles.some(needle => row.vorarlbergNames.some(name =>
    needle.split(' ').every(word => roman(word) ? name.split(' ').includes(word) : name.includes(word)))));
}

// One Kärntner REVIER_ID can identify several separate archive objects.
// Use only their original metadata. A copied name must never add a polygon
// to a number or a type, even if the genuine object has no usable outline.
const kaerntenTypes = ['Eigenjagd', 'Gemeindejagd', 'Sonderjagd'];

export function kaerntenMapChoices(rows, query) {
  if (query.trim()) return [];
  return kaerntenTypes.map(town => ({
    town,
    entries: rows.filter(row => row.sourceId === KAERNTEN_SOURCE.id && row.entry.status === 'ready' &&
      row.entry.category === town && matchesKaerntenTerritory(row.entry)).map(row => row.entry),
  })).filter(option => option.entries.length);
}

function kaerntenMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  const label = /^(?:(.+?) (?:· )?)?nr\. ([1-9]\d{5}) · (eigenjagd|gemeindejagd|sonderjagd) · objekt ([1-9]\d*)$/.exec(text);
  if (label) return rows.filter(({ entry }) => entry.districtNumber === label[2] &&
    fold(entry.category) === label[3] && entry.id === label[4] &&
    (!label[1] || fold(entry.name).replace(/\s+/g, ' ') === label[1]));
  const object = /^(?:objekt|kennung|originalobjekt) (?:nr\.? *)?([1-9]\d*)$/.exec(text);
  if (object) return rows.filter(row => row.entry.id === object[1]);
  if (/(?:^|[^\p{L}])(?:gehege|objekt|kennung|originalobjekt)(?!\p{L})/u.test(text)) return [];

  // Parse punctuation before folding words. Separate the two ordered
  // blocks in "206 137" from the technical ID in "Objekt 1137".
  if (/[+−‐‑–—-] *\p{N}/u.test(text)) return [];
  const match = /(?:^| )(?:· )?(?:(?:(?:bezirk|revier) )?(?:nr\.?|nummer) *|(?:reviernummer|revier_id|revier) )?([1-9]\d{2} ?\d{3})(?= |$)/.exec(text);
  const number = match?.[1].replace(' ', '');
  const candidates = number ? rows.filter(row => row.entry.districtNumber === number) : rows;
  const rest = match ? text.replace(match[0], ' ').trim().replace(/^· /, '') : text;
  if (!rest) return candidates;
  // Resolve type tokens before generic punctuation/alias matching.
  // "Eigenjagd." must not resolve to a saved copy of a Gemeindejagd.
  const terms = forms(rest).filter(Boolean);
  if (!terms.length || (number && /\b(?:nummer|nr|reviernummer|bezirk|id)\b/.test(terms[0]))) return [];
  const type = kaerntenTypes.find(label => terms.includes(fold(label)));
  if (type) return candidates.filter(row => row.entry.category === type);
  if (/(?:^|[^\p{L}])(?:eigenjagd|gemeindejagd|sonderjagd)(?!\p{L})/u.test(rest)) return [];

  // Pisweg 1 and Pisweg 2 are literal names. Do not parse arbitrary
  // remaining digits or signs as fuzzy fragments of another number.
  if (/\p{N}/u.test(rest)) {
    const named = candidates.filter(row => fold(row.entry.name) === rest);
    if (named.length || number || !/^\p{L}/u.test(rest) || rest.replace(/\D/g, '').length >= 6 ||
        /(?:^|[^\p{L}])(?:nummer|nr|revier(?:nummer|_id)?|bezirk|pisweg)(?!\p{L})/u.test(rest)) return named;
    return rows.filter(row => row.copies.length === 1 && fold(row.copies[0].name) === rest);
  }
  const exact = rows.filter(row => row.names.some(name => terms.includes(name)));
  if (exact.length) return number ? exact.filter(row => row.entry.districtNumber === number) : exact;
  if (!number) return null;
  return candidates.filter(row => row.aliases.some(alias => terms.includes(alias)) ||
    terms.some(term => term.split(' ').every(word => row.names.some(name => name.includes(word)))));
}

const zurichReferenceNames = ZURICH_REFERENCE_NAMES.flatMap(forms);

// The number of a district must never be treated as a revnr. Use names
// from the register, not unverified fields or aliases on saved copies.
function zurichRecord(row) {
  if (row.sourceId !== ZURICH || row.entry.kind !== 'territory') return null;
  const record = zurichEntry(row.entry.id, row.entry.name);
  return record?.kind === 'territory' ? record : null;
}

export function zurichMapChoices(rows, query) {
  if (query.trim()) return [];
  return ZURICH_DISTRICTS.map(title => ({
    town: 'Jagdbezirk ' + title, title,
    entries: rows.filter(row => row.entry.status === 'ready' && zurichRecord(row)?.district === title).map(row => row.entry),
  })).filter(option => option.entries.length);
}

function zurichMatches(rows, query) {
  const text = fold(query.trim()).replace(/\s+/g, ' ');
  const district = /^(?:jagdbezirk|bezirk) (.+)$/.exec(text);
  const index = ZURICH_DISTRICTS.findIndex((name, i) =>
    district ? district[1] === String(i + 1) || fold(name) === district[1] : fold(name) === text);
  if (index >= 0) return rows.filter(row => zurichRecord(row)?.code === index + 1);
  if (district) return [];
  const id = /^(?:(?:nr\.?|nummer|revier|reviernummer) *)?([1-9]\d*)$/.exec(text)?.[1];
  if (id) return rows.filter(row => zurichRecord(row)?.id === id);
  if (/\p{N}/u.test(text)) {
    const named = /^(\p{L}.*?) (?:· )?(?:nr\.? *)?([1-9]\d*)$/u.exec(text);
    if (named) {
      const terms = forms(named[1]);
      if (zurichReferenceNames.some(name => terms.includes(name))) return [];
      const official = rows.filter(row => row.names.some(name => terms.includes(name)));
      if (official.length) return official.filter(row => zurichRecord(row)?.id === named[2]);
      const identified = rows.filter(row => zurichRecord(row)?.id === named[2] &&
        row.aliases.some(name => terms.includes(name)));
      if (identified.length || / (?:· |nr\.? *)/i.test(text)) return identified;
    }
    // Keep private labels containing numbers searchable without guessing an ID.
    if (!/^\p{L}/u.test(text) || /^(?:nr\b|nummer\b|revier(?:nummer)?\b|jagdbezirk\b|bezirk\b)/.test(text)) return [];
    return rows.filter(row => row.copies.length === 1 && fold(row.copies[0].name) === text);
  }
  const terms = forms(text);
  if (zurichReferenceNames.some(name => terms.includes(name))) return [];
  const exact = rows.filter(row => row.names.some(name => terms.includes(name)));
  return exact.length ? exact : null;
}

// Both the catalogue and the overview use "REV_ID · type name". A missing
// number must never lead to a different district. Resolve whole names before
// substring search, even for unavailable shapes (Berndorf vs. Oberndorf).
export function chamMatches(items, query, nameOf) {
  const raw = query.trim();
  if (/\d/.test(raw)) {
    const number = /^(?:(?:nr\.?|nummer|revier|reviernummer)\s*)?0*([1-9]\d*)$/i.exec(raw);
    return items.filter(item => {
      const label = nameOf(item);
      return number ? label.startsWith(number[1] + ' · ') :
        [label, label.replace(/ · nur Linie$/, '')].some(value => fold(value) === fold(raw));
    });
  }
  const names = forms(raw).filter(Boolean);
  if (!names.length) return null;
  const exact = items.filter(item => {
    const label = nameOf(item).replace(/^\d+ · /, '').replace(/ · nur Linie$/, '');
    return forms(label).some(name => names.includes(name) || names.includes(name.replace(/^(?:gjr|ejr|stjr|sjr) /, '')));
  });
  return exact.length ? exact : null;
}

export function matchRevierTerritories(rows, query) {
  if (!query.trim()) return rows;
  if (rows[0]?.sourceId === VORARLBERG) {
    const filtered = vorarlbergMatches(rows, query);
    if (filtered) return filtered;
  }
  if (hasSwissNumber(rows[0]?.sourceId)) {
    const filtered = swissMatches(rows, query);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === KAERNTEN_SOURCE.id) {
    const filtered = kaerntenMatches(rows, query);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === ESSEN) return essenMatches(rows, query);
  if (rows[0]?.sourceId === ZURICH) {
    const filtered = zurichMatches(rows, query);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === NIENBURG) {
    const filtered = nienburgMatches(rows, query);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === CHAM) {
    const exact = chamMatches(rows, query, row => row.entry.name);
    if (exact) return exact;
  }
  const needles = forms(query).filter(Boolean);
  if (!needles.length) return [];
  if ([SOLOTHURN, BURGENLAND].includes(rows[0]?.sourceId)) {
    // Word folding discards punctuation. Never turn a signed number into
    // an existing ID. Keep hyphenated place names and Quell-ID intact.
    if (/(?:^|\s)[+−-]\d/.test(query)) return [];
    const filtered = registeredMatches(rows, needles);
    if (filtered) return filtered;
  }
  if (rows[0]?.sourceId === STEINFURT) {
    const filtered = steinfurtMatches(rows, needles);
    if (filtered) return filtered;
  }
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

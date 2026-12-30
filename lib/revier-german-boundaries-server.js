// Server-only adapters for two separately reviewed local German catalogues.
// Their complete original objects do not establish statewide coverage or rights.
import { createRevierGeometryBudget, validateRevierGeometry } from './revier-geometry';
import { RevierError } from './revier-server';
import { XMLParser, XMLValidator } from 'fast-xml-parser';

import { AMMERLAND_BOUNDARY_SOURCE_ID, ammerlandTown } from './revier-ammerland';
export { AMMERLAND_BOUNDARY_SOURCE_ID };
export const TRIER_BOUNDARY_SOURCE_ID = 'de-rp-trier-jagdbezirke-20240716';
export const GERMAN_BOUNDARY_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, hitsBytes: 64 * 1024,
  features: 500, positions: 250000, operations: 12000000, timeoutMs: 18000 });
const NI_BASE = 'https://inspire.govconnect.de/ows/services/org.21.a264226f-813c-472f-8ee5-b6bd5b642406_wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ft1%3AJagdbezirke';
// This WFS ignores PROPERTYNAME, so the five reviewed non-contact attributes
// are pinned below. No account, private address, location or query is forwarded.
export const AMMERLAND_BOUNDARY_URL = NI_BASE + '&OUTPUTFORMAT=application%2Fgeo%2Bjson&SRSNAME=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F4326&COUNT=200&STARTINDEX=0';
export const AMMERLAND_BOUNDARY_HITS_URL = NI_BASE + '&RESULTTYPE=hits';
export const TRIER_BOUNDARY_URL = 'https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=0';
export const TRIER_BOUNDARY_HITS_URL = 'https://geoportal.trier.de/trier/mod_ogc/wfs_getmap.php?mapfile=ordnungsrecht&SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:jagdbezirke&RESULTTYPE=hits';
const TRIER_NEXT = TRIER_BOUNDARY_URL.replace('offset=0', 'offset=100');
const TRIER_HITS_NEXT = 'https://geoportal.trier.de/trier/mod_ogc/wfs_getmap.php?mapfile=ordnungsrecht&mapfile=ordnungsrecht&SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms%3Ajagdbezirke';
const WFS = 'http://www.opengis.net/wfs/2.0';
// Dated original ID/name catalogues. A changed identity needs a source review;
// the business district number inside a name is never used for deduplication.
const AMMERLAND_CATALOGUE = Object.freeze({
  "0": [
    "Nr. 9 Godensholt - Rothenmethen",
    "Apen"
  ],
  "1": [
    "Nr. 8 Godensholterfeld",
    "Apen"
  ],
  "2": [
    "Nr. 1 Espern",
    "Apen"
  ],
  "3": [
    "Nr. 2 Augustfehn",
    "Apen"
  ],
  "4": [
    "Nr. 6 Hengstforderfeld",
    "Apen"
  ],
  "5": [
    "Nr. 3 Hengstforde",
    "Apen"
  ],
  "6": [
    "Nr. 5 Tange",
    "Apen"
  ],
  "7": [
    "Nr. 1 Fintlandsmoor",
    "Edewecht"
  ],
  "8": [
    "Nr. 2 Westerscheps",
    "Edewecht"
  ],
  "9": [
    "E. Nr. 19 Budden",
    "Edewecht"
  ],
  "10": [
    "Nr. 3 Osterscheps",
    "Edewecht"
  ],
  "11": [
    "Nr. 4 Holttange",
    "Edewecht"
  ],
  "12": [
    "Nr. 5 Gählwischen",
    "Edewecht"
  ],
  "13": [
    "Nr. 6 Brannen",
    "Edewecht"
  ],
  "14": [
    "Nr. 7 Süddorf",
    "Edewecht"
  ],
  "15": [
    "Nr. 13 Nord - Edewecht",
    "Edewecht"
  ],
  "16": [
    "Nr. 12 Jeddeloh",
    "Edewecht"
  ],
  "17": [
    "Nr. 8 Husbäke",
    "Edewecht"
  ],
  "18": [
    "Nr. 9 Langendamm",
    "Edewecht"
  ],
  "19": [
    "Nr. 10 Klein Scharrel",
    "Edewecht"
  ],
  "20": [
    "Nr. 11 Kleefeld",
    "Edewecht"
  ],
  "21": [
    "E. Staatsforst Wildenloh",
    "Edewecht"
  ],
  "22": [
    "Nr. 13 Petersfehn I",
    "Bad Zwischenahn"
  ],
  "23": [
    "Nr. 12 Petersfehn II",
    "Bad Zwischenahn"
  ],
  "24": [
    "Nr. 9 Kayhauser Moor",
    "Bad Zwischenahn"
  ],
  "25": [
    "Nr. 8 Ekern",
    "Bad Zwischenahn"
  ],
  "26": [
    "E. Nr. 8 Woltmann",
    "Bad Zwischenahn"
  ],
  "27": [
    "E. Dänikhorster Moor",
    "Bad Zwischenahn"
  ],
  "28": [
    "E. Nr. 11 Golfplatz am Meer",
    "Bad Zwischenahn"
  ],
  "29": [
    "Nr. 4 Langebrügge",
    "Bad Zwischenahn"
  ],
  "30": [
    "E. Nr. 4 Döpker",
    "Bad Zwischenahn"
  ],
  "31": [
    "Nr. 2 Aschhausen",
    "Bad Zwischenahn"
  ],
  "32": [
    "Nr. 10 Aschhauserfeld - Haarenstroth",
    "Bad Zwischenahn"
  ],
  "33": [
    "Nr. 11 Westerholtsfelde",
    "Bad Zwischenahn"
  ],
  "34": [
    "E. Staatsforst Bloh",
    "Bad Zwischenahn"
  ],
  "35": [
    "Nr. 14 Ofen",
    "Bad Zwischenahn"
  ],
  "36": [
    "Nr. 3 Helle - Meyerhausen",
    "Bad Zwischenahn"
  ],
  "37": [
    "E. Nr. 9 Baasen",
    "Bad Zwischenahn"
  ],
  "38": [
    "Nr. 20 Karlshof",
    "Westerstede"
  ],
  "39": [
    "Nr. 21 Ocholt - Lindenerfeld",
    "Westerstede"
  ],
  "40": [
    "E. Nr. 10 Zu Jeddeloh",
    "Westerstede"
  ],
  "41": [
    "Nr. 19 Howiek - Ollenharde",
    "Westerstede"
  ],
  "42": [
    "E. Nr. 5 Ohlroggen",
    "Westerstede"
  ],
  "43": [
    "Nr. 18 Torsholt",
    "Westerstede"
  ],
  "44": [
    "E. Staatsforst Südholt",
    "Westerstede"
  ],
  "45": [
    "E. Nr. 11 Kreye",
    "Westerstede"
  ],
  "46": [
    "Nr. 17 Seggern - Mansie",
    "Westerstede"
  ],
  "47": [
    "Nr. 8 Westerstederfeld",
    "Westerstede"
  ],
  "48": [
    "Nr. 7 Ihausen",
    "Westerstede"
  ],
  "49": [
    "Nr. 6 Hollwegerfeld",
    "Westerstede"
  ],
  "50": [
    "Nr. 4 Kielburg",
    "Westerstede"
  ],
  "51": [
    "E. Nr. 13 Giesmann",
    "Westerstede"
  ],
  "52": [
    "Nr. 3 Hollriede",
    "Westerstede"
  ],
  "53": [
    "Nr. 1 Tarbarg",
    "Westerstede"
  ],
  "54": [
    "Nr. 2 Halsbek - Eggeloge",
    "Westerstede"
  ],
  "55": [
    "Nr. 10 Burgforde",
    "Westerstede"
  ],
  "56": [
    "E. Nr. 2 Reents",
    "Westerstede"
  ],
  "57": [
    "E. Nr. 3 Hümme",
    "Westerstede"
  ],
  "58": [
    "Nr. 9 Halstrup - Westestede",
    "Westerstede"
  ],
  "59": [
    "Nr. 11 Linswege",
    "Westerstede"
  ],
  "60": [
    "E. Nr. 12 Reiners",
    "Westerstede"
  ],
  "61": [
    "Nr. 12 Petersfeld",
    "Westerstede"
  ],
  "62": [
    "E. Nr. 8 Deye",
    "Westerstede"
  ],
  "63": [
    "Nr. 14 Garnholt",
    "Westerstede"
  ],
  "64": [
    "E. Nr. 9 Borgmann",
    "Westerstede"
  ],
  "65": [
    "Nr. 13 Garnholterdamm",
    "Westerstede"
  ],
  "66": [
    "Nr. 7 Mansholt",
    "Wiefelstede"
  ],
  "67": [
    "Nr. 8 Neuenkruge",
    "Wiefelstede"
  ],
  "68": [
    "E. Nr. 16 Weinland",
    "Wiefelstede"
  ],
  "69": [
    "Nr. 10 Heidkamperfeld",
    "Wiefelstede"
  ],
  "70": [
    "E. Nr. 15 Büsing",
    "Wiefelstede"
  ],
  "71": [
    "E. Staatsforst Mansholter Büsche",
    "Wiefelstede"
  ],
  "72": [
    "Nr. 9 Bokel",
    "Wiefelstede"
  ],
  "73": [
    "Nr. 5 Dingsfelde",
    "Wiefelstede"
  ],
  "74": [
    "E. Staatsforst Horstbüsche",
    "Wiefelstede"
  ],
  "75": [
    "Nr. 3 Wiefelstedermoor",
    "Wiefelstede"
  ],
  "76": [
    "Nr. 4 Wemkendorf",
    "Wiefelstede"
  ],
  "77": [
    "Nr. 2 Mollberg",
    "Wiefelstede"
  ],
  "78": [
    "Nr. 1a Hollen",
    "Wiefelstede"
  ],
  "79": [
    "Nr. 8a Spohle",
    "Wiefelstede"
  ],
  "80": [
    "Nr. 1 Dringenburg",
    "Wiefelstede"
  ],
  "81": [
    "E. Nr. 11 Kaeseberg",
    "Wiefelstede"
  ],
  "82": [
    "Nr. 7a Liethermoor",
    "Wiefelstede"
  ],
  "83": [
    "Nr. 12 Wahnbek",
    "Rastede"
  ],
  "84": [
    "E. Nr. 11 Zur Horst",
    "Rastede"
  ],
  "85": [
    "E. Nr. 1 Hullmann",
    "Rastede"
  ],
  "86": [
    "E. Nr. 9 Funch",
    "Rastede"
  ],
  "87": [
    "Nr. 10/11 Ipwege/Ipweger Moor",
    "Rastede"
  ],
  "88": [
    "E. Nr. 5 Folte",
    "Rastede"
  ],
  "89": [
    "Nr. 9 Barghorn",
    "Rastede"
  ],
  "90": [
    "Nr. 8 Südende",
    "Rastede"
  ],
  "91": [
    "E. Nr. 10 Erbgroßherzog",
    "Rastede"
  ],
  "92": [
    "Nr. 7 Leuchtenburg - Kleinenfelde",
    "Rastede"
  ],
  "93": [
    "E. Nr. 3 von Essen",
    "Rastede"
  ],
  "94": [
    "E. Nr. 8 Daun",
    "Rastede"
  ],
  "95": [
    "E. Nr. 7 Büsselmann",
    "Rastede"
  ],
  "96": [
    "Nr. 6 Hankhausen - Kleibrok",
    "Rastede"
  ],
  "97": [
    "Nr. 5 Delfhausen",
    "Rastede"
  ],
  "98": [
    "Nr. 4 Lehmden",
    "Rastede"
  ],
  "99": [
    "E. Nr. 6 Hümme",
    "Rastede"
  ],
  "100": [
    "E. Nr. 4 Gut Hahn",
    "Rastede"
  ],
  "101": [
    "E. Nr. 2 Bulling",
    "Rastede"
  ],
  "102": [
    "Nr. 2 Bekhausen",
    "Rastede"
  ],
  "103": [
    "Nr. 3 Hahnermoor - Rastederberg",
    "Rastede"
  ],
  "104": [
    "Nr. 1 Heubült",
    "Rastede"
  ],
  "105": [
    "E. Nr. 14 Hollwegermoor (NSG)",
    "Westerstede"
  ],
  "106": [
    "Nr. 5 Moorburg",
    "Westerstede"
  ],
  "107": [
    "Nr. 7 Dänikhorst",
    "Bad Zwischenahn"
  ],
  "108": [
    "Nr. 7 Nordloh",
    "Apen"
  ],
  "109": [
    "Nr. 16 Fikensolt - Maxwald",
    "Westerstede"
  ],
  "110": [
    "Nr. 15 Hüllstede- -Gießelhorst",
    "Westerstede"
  ],
  "111": [
    "E. Staatsforst Wittenheim - Herrenkamp",
    "Westerstede"
  ],
  "112": [
    "E. Nr. 11 Meyerhausen",
    "Bad Zwischenahn"
  ],
  "113": [
    "E. Nr. 12 Meyer - Hullmann",
    "Rastede"
  ],
  "114": [
    "E. Nr. 2 Oltmanns",
    "Apen"
  ],
  "115": [
    "Nr. 9a Conneforde",
    "Wiefelstede"
  ],
  "116": [
    "E. Nr. 16 Ocholter Moor",
    "Edewecht"
  ],
  "117": [
    "E. Nr. 1 Schröder Holtgast",
    "Apen"
  ],
  "118": [
    "Nr. 4 Vreschen - Bokel",
    "Apen"
  ],
  "119": [
    "Nr. 15 Wehnen",
    "Bad Zwischenahn"
  ],
  "120": [
    "E. Nr. 12 Struß/Dringenburg",
    "Wiefelstede"
  ],
  "121": [
    "Nr. 6 Ohrwege",
    "Bad Zwischenahn"
  ],
  "122": [
    "Nr. 5 Rostrup",
    "Bad Zwischenahn"
  ],
  "123": [
    "Nr. 1 Zwischenahner Meer",
    "Bad Zwischenahn"
  ],
  "124": [
    "E. Nr. 7 Deetjen",
    "Westerstede"
  ],
  "125": [
    "E. Nr. 2 Bloh",
    "Bad Zwischenahn"
  ],
  "126": [
    "Nr. 6 Gristede",
    "Wiefelstede"
  ],
  "127": [
    "E. Nr. 18 Bruns",
    "Wiefelstede"
  ]
});
const TRIER_CATALOGUE = Object.freeze({
  "1": [
    "gemeinschaftlicher Teiljagdbezirk Trier-Pfalzel",
    "JB Trier-Pfalzel"
  ],
  "2": [
    "Teileigenjagdbezirk Pfalzel-Nord",
    "JB Pfalzel-Nord"
  ],
  "3": [
    "gemeinschaftlicher Teiljagdbezirk Trier IV (Biewer)",
    "JB Trier IV (Biewer)"
  ],
  "4": [
    "Teileigenjagdbezirk Pfalzel-Süd",
    "JB Pfalzel-Süd"
  ],
  "5": [
    "gemeinschaftlicher Teiljagdbezirk Zewen",
    "JB Zewen"
  ],
  "8": [
    "gemeinschaftlicher Teiljagdbezirk Trier-Ehrang",
    "JB Trier-Ehrang"
  ],
  "9": [
    "gemeinschaftlicher Teiljagdbezirk Kernscheid",
    "JB Kernscheid"
  ],
  "10": [
    "gemeinschaftlicher Teiljagdbezirk Irsch",
    "JB Irsch"
  ],
  "11": [
    "gemeinschaftlicher Teiljagdbezirk Trier Ia",
    "JB Trier Ia"
  ],
  "12": [
    "Eigenjagdbezirk Domäne Avelsbach",
    "EJB Domäne Avelsbach"
  ],
  "13": [
    "gemeinschaftlicher Teiljagdbezirk Ruwer-Paulin",
    "JB Ruwer-Paulin"
  ],
  "14": [
    "Eigenjagdbezirk Karthäuser Hof",
    "EJB Karthäuser Hof"
  ],
  "15": [
    "Staatswald",
    "JB Staatswald"
  ],
  "18": [
    "Eigenjagdbezirk Staatsforst Altenhof",
    "EJB Staatsforst Altenhof"
  ],
  "19": [
    "Eigenjagdbezirk VH Sievenicher Hof",
    "EJB VH Sievenicher Hof"
  ],
  "24": [
    "Eigenjagdbezirk VH Kockelsberg",
    "EJB VH Kockelsberg"
  ],
  "25": [
    "gemeinschaftlicher Teiljagdbezirk Kürenz",
    "JB Kürenz"
  ],
  "26": [
    "gemeinschaftlicher Teiljagdbezirk Ruwer-Eitelsbach",
    "EJB Grüneberg"
  ],
  "27": [
    "Eigenjagdbezirk Grünhaus",
    "EJB Grünhaus"
  ],
  "28": [
    "gemeinschaftlicher Teiljagdbezirk Tarforst-Filsch",
    "JB Tarforst-Filsch"
  ],
  "29": [
    "Eigenjagdbezirk Grüneberg",
    "EJB Grünhaus"
  ],
  "31": [
    "gemeinschaftlicher Teiljagdbezirk Trier III-C",
    "JB Trier III-C"
  ],
  "37": [
    "gemeinschaftlicher Teiljagdbezirk Trier III-A",
    "JB Trier III-A"
  ],
  "38": [
    "gemeinschaftlicher Teiljagdbezirk Trier III-B",
    "JB Trier III-B"
  ],
  "41": [
    "Eigenjagdbezirk Kobenbach",
    "EJB Kobenbach"
  ],
  "50": [
    "Bund",
    "JB Bund"
  ],
  "53": [
    "gemeinschaftlicher Teiljagdbezirk Trier Ib",
    "JB Trier Ib"
  ],
  "54": [
    "Eigenjagdbezirk Mattheiser Wald",
    "EJB Mattheiser Wald"
  ]
});
const object = value => value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value, max = 160) => typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim() && !/[\u0000-\u001f\u007f]/.test(value);
const bbox = value => Array.isArray(value) && value.length === 4 && value.every(n => typeof n === 'number' && Number.isFinite(n)) &&
  Math.abs(value[0]) <= 180 && Math.abs(value[2]) <= 180 && Math.abs(value[1]) <= 90 && Math.abs(value[3]) <= 90 && value[0] <= value[2] && value[1] <= value[3];
function unavailable() { return new RevierError('REVIER_BOUNDARIES_UNAVAILABLE', 503, 'Die amtlichen Reviergrenzen konnten nicht vollständig abgerufen werden. Bitte später erneut versuchen.'); }
function profile(source) {
  if (source?.id === AMMERLAND_BOUNDARY_SOURCE_ID && source.country === 'DE' && source.region === 'NI' && source.datasetDate === '2025-06-19') return { ni: true, count: 128, catalogue: AMMERLAND_CATALOGUE, featuresUrl: AMMERLAND_BOUNDARY_URL, hitsUrl: AMMERLAND_BOUNDARY_HITS_URL };
  if (source?.id === TRIER_BOUNDARY_SOURCE_ID && source.country === 'DE' && source.region === 'RP' && source.datasetDate === '2024-07-16') return { ni: false, count: 28, catalogue: TRIER_CATALOGUE, featuresUrl: TRIER_BOUNDARY_URL, hitsUrl: TRIER_BOUNDARY_HITS_URL };
  throw unavailable();
}
function iso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value;
}
function parseHits(raw, settings) {
  if (typeof raw !== 'string' || /<!|<\?(?!xml(?:\s|\?))/i.test(raw) || /&(?!(?:amp|lt|gt|apos|quot);)/.test(raw) || XMLValidator.validate(raw) !== true) throw unavailable();
  const value = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false,
    processEntities: false, ignoreDeclaration: true }).parse(raw);
  if (!object(value) || Object.keys(value).length !== 1) throw unavailable();
  const name = Object.keys(value)[0], prefix = /^([A-Za-z_][\w.-]*):FeatureCollection$/.exec(name)?.[1], root = value[name];
  if (!prefix || !object(root) || root[`@_xmlns:${prefix}`] !== WFS) throw unavailable();
  const namespaces = { ms: 'http://mapserver.gis.umn.edu/mapserver', gml: 'http://www.opengis.net/gml/3.2', xsi: 'http://www.w3.org/2001/XMLSchema-instance' };
  const allowed = [`@_xmlns:${prefix}`, '@_xmlns:xsi', '@_xsi:schemaLocation', '@_timeStamp', '@_numberMatched', '@_numberReturned',
    ...(!settings.ni ? ['@_xmlns:ms', '@_xmlns:gml', '@_next'] : [])];
  if (Object.keys(root).some(key => !allowed.includes(key)) ||
      Object.entries(namespaces).some(([key, uri]) => root[`@_xmlns:${key}`] !== undefined && root[`@_xmlns:${key}`] !== uri) ||
      root['@_xsi:schemaLocation'] !== undefined && root['@_xmlns:xsi'] !== namespaces.xsi ||
      root['@_numberMatched'] !== String(settings.count) || root['@_numberReturned'] !== '0') throw unavailable();
  // The reviewed Trier hits response points at the first result, not another
  // count page. Its exact inert URL is accepted but never requested.
  if (root['@_next'] !== undefined && (settings.ni || root['@_next'].replaceAll('&amp;', '&') !== TRIER_HITS_NEXT)) throw unavailable();
  return Object.freeze({ count: settings.count });
}
function trierEnvelope(value) {
  const keys = ['serviceTitle', 'collectionId', 'collectionName', 'collectionTitle', 'title', 'id', 'description', 'extent', 'type', 'links', 'numberMatched', 'numberReturned', 'timeStamp', 'genTime', 'features'];
  if (!exact(value, keys) || value.serviceTitle !== 'Ordnungsrecht Trier' || value.collectionId !== '4350' ||
      value.collectionName !== 'ms:jagdbezirke' || value.id !== 'ms:jagdbezirke' || value.collectionTitle !== 'Jagdbezirke Trier' || value.title !== 'Jagdbezirke Trier' ||
      value.description !== 'Jagdbezirke der Stadt Trier untergliedert in Jagdbezirk (Abkürzung JB) und Eigenjagdbezirk (Abkürzung EJB). (Polygon)' ||
      !exact(value.extent, ['spatial', 'temporal']) || !exact(value.extent.spatial, ['minx', 'miny', 'maxx', 'maxy']) ||
      !['minx', 'miny', 'maxx', 'maxy'].every(key => typeof value.extent.spatial[key] === 'string' && /^\d{1,3}\.\d{1,8}$/.test(value.extent.spatial[key])) ||
      !bbox(['minx', 'miny', 'maxx', 'maxy'].map(key => Number(value.extent.spatial[key]))) ||
      !Array.isArray(value.extent.temporal) || value.extent.temporal.length !== 0 ||
      typeof value.timeStamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{1,6}Z$/.test(value.timeStamp) ||
      typeof value.genTime !== 'number' || !Number.isFinite(value.genTime) || value.genTime < 0 ||
      !Array.isArray(value.links) || value.links.length !== 3) throw unavailable();
  const links = [['self', 'this document', TRIER_BOUNDARY_URL], ['next', 'next page', TRIER_NEXT], ['last', 'last page', TRIER_BOUNDARY_URL]];
  // This provider emits a spurious offset100 next link even for all28 objects.
  // Only this exact observed envelope is accepted with the independent count.
  if (value.links.some((link, i) => !exact(link, ['rel', 'type', 'title', 'href']) || link.rel !== links[i][0] ||
      link.type !== 'application/geo+json' || link.title !== links[i][1] || link.href !== links[i][2])) throw unavailable();
}
export function parseGermanBoundaries(value, fetchedAt, source, confirmation) {
  const settings = profile(source);
  if (!iso(fetchedAt) || fetchedAt.slice(0, 10) < source.datasetDate || !object(value) || value.type !== 'FeatureCollection' ||
      !Array.isArray(value.features) || value.features.length !== settings.count || value.features.length > GERMAN_BOUNDARY_LIMITS.features ||
      !exact(confirmation, ['count']) || confirmation.count !== settings.count) throw unavailable();
  if (settings.ni) { if (!exact(value, ['type', 'features'])) throw unavailable(); }
  else { trierEnvelope(value); if (value.numberMatched !== settings.count || value.numberReturned !== settings.count) throw unavailable(); }
  const ids = new Set(), budget = createRevierGeometryBudget(GERMAN_BOUNDARY_LIMITS.operations);
  let positions = 0, arrayNodes = 0;
  const entries = value.features.map(feature => {
    const p = feature?.properties, match = settings.ni && typeof feature?.id === 'string' && /^JAGDBEZIRKE_(0|[1-9]\d{0,5})$/.exec(feature.id);
    const id = settings.ni ? match?.[1] : Number.isSafeInteger(p?.ID1) && p.ID1 > 0 && p.ID1 <= 999999 ? String(p.ID1) : null;
    if (!id || ids.has(id) || !Object.hasOwn(settings.catalogue, id) || feature?.type !== 'Feature' || !text(p?.Jagdbezirk)) throw unavailable();
    const identity = settings.catalogue[id];
    if (settings.ni) {
      if (!exact(feature, ['type', 'id', 'geometry', 'properties']) || !exact(p, ['Gemeinde', 'Jagdbezirk', 'Hegering', 'Hektar', 'Flaeche_qm']) ||
          p.Jagdbezirk !== identity[0] || p.Gemeinde !== identity[1] || p.Gemeinde !== ammerlandTown(source.id, id) ||
          !text(p.Hegering, 5) || !/^[1-9]\d?(?:\/[1-9]\d?)?$/.test(p.Hegering) ||
          !['Hektar', 'Flaeche_qm'].every(key => typeof p[key] === 'number' && Number.isFinite(p[key]) && p[key] > 0)) throw unavailable();
    } else if (!exact(feature, ['type', 'properties', 'bbox', 'geometry', '$schema', '$context']) ||
        !exact(p, ['ID1', 'Jagdbezirk', 'Kurzname']) || p.Jagdbezirk !== identity[0] || p.Kurzname !== identity[1] ||
        !bbox(feature.bbox) || feature.$schema !== null || feature.$context !== null) throw unavailable();
    ids.add(id);
    // Include unsupported/malformed original coordinate arrays in both caps.
    // These bounds never round, clip, repair or omit an original position.
    const stack = [feature.geometry?.coordinates];
    while (stack.length) {
      const part = stack.pop(); if (!Array.isArray(part)) continue;
      if (++arrayNodes > GERMAN_BOUNDARY_LIMITS.positions * 4) throw unavailable();
      if (typeof part[0] === 'number') { if (++positions > GERMAN_BOUNDARY_LIMITS.positions) throw unavailable(); }
      else for (const child of part) if (Array.isArray(child)) { stack.push(child); if (stack.length > GERMAN_BOUNDARY_LIMITS.positions * 4) throw unavailable(); }
    }
    let boundary = null;
    try { boundary = validateRevierGeometry(feature.geometry, budget); } catch {}
    const caution = settings.ni && id === '105' ? ' Der Originalname enthält «NSG»; die örtlichen Schutzregelungen sind gesondert zu prüfen. Das ist keine Aussage über ein pauschales Jagdverbot.' : '';
    return Object.freeze({ id, name: p.Jagdbezirk, kind: 'territory', boundary, status: boundary ? 'ready' : 'unsupported',
      message: (boundary ? 'Vollständige Originalgeometrie abrufbar; Datenstand, Genauigkeit und örtliche Geltung weiterhin prüfen.' :
        'Diese Originalgeometrie wird noch nicht vollständig unterstützt. Sie wird nicht vereinfacht oder teilweise übernommen.') + caution });
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return Object.freeze({ source, fetchedAt, entries: Object.freeze(entries), completeness: Object.freeze({
    numberMatched: settings.count, numberReturned: settings.count, featureCount: entries.length, complete: true,
    territories: entries.length, protectedAreas: 0, ready: entries.filter(entry => entry.status === 'ready').length,
    unsupported: entries.filter(entry => entry.status !== 'ready').length }) });
}
function validMime(type, xml, ni) {
  const parts = type.split(';').map(part => part.trim()), mime = parts.shift().toLowerCase();
  if (!(xml ? ['text/xml', 'application/xml', 'application/gml+xml'].includes(mime) :
      ['application/json', 'application/geo+json', ...(!ni ? ['application/vnd.geo+json'] : [])].includes(mime))) return false;
  const seen = new Set();
  return parts.every(part => {
    const match = /^(charset|version)\s*=\s*([^;]+)$/i.exec(part); if (!match) return false;
    const key = match[1].toLowerCase(); if (seen.has(key)) return false; seen.add(key);
    return key === 'charset' ? /^(?:utf-8|"utf-8")$/i.test(match[2]) : xml && mime === 'application/gml+xml' && /^(?:3\.2|"3\.2")$/.test(match[2]);
  });
}
export async function fetchGermanBoundaries({ source, fetcher = fetch, now = Date.now } = {}) {
  const settings = profile(source), controller = new AbortController(), readers = new Set(); let timer, totalSize = 0;
  const cancel = () => { for (const reader of readers) { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} } };
  const cancelBody = response => { try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {} };
  async function readText(url, xml) {
    if (controller.signal.aborted) throw unavailable();
    const response = await fetcher(url, { redirect: 'error', signal: controller.signal,
      headers: { Accept: xml ? 'text/xml, application/xml, application/gml+xml' : 'application/geo+json, application/json, application/vnd.geo+json', 'Accept-Encoding': 'identity' } });
    const type = response.headers.get('content-type') || '', encoding = response.headers.get('content-encoding');
    if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url && response.url !== url ||
        !validMime(type, xml, settings.ni) || encoding !== null && encoding !== 'identity') { cancelBody(response); throw unavailable(); }
    const limit = xml ? GERMAN_BOUNDARY_LIMITS.hitsBytes : GERMAN_BOUNDARY_LIMITS.bytes, declared = response.headers.get('content-length');
    if (declared !== null && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > limit)) { cancelBody(response); throw unavailable(); }
    const reader = response.body?.getReader(); if (!reader) { cancelBody(response); throw unavailable(); } readers.add(reader);
    let size = 0; const chunks = [];
    for (;;) {
      if (controller.signal.aborted) throw unavailable();
      const result = await reader.read();
      if (controller.signal.aborted) throw unavailable();
      if (result.done) break;
      if (!(result.value instanceof Uint8Array)) throw unavailable();
      size += result.value.byteLength; totalSize += result.value.byteLength;
      if (size > limit || totalSize > GERMAN_BOUNDARY_LIMITS.bytes) throw unavailable();
      chunks.push(result.value);
    }
    if (declared !== null && Number(declared) !== size) throw unavailable();
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    if (controller.signal.aborted) throw unavailable();
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  try {
    const operation = (async () => {
      const [raw, hits] = await Promise.all([readText(settings.featuresUrl, false), readText(settings.hitsUrl, true)]);
      if (controller.signal.aborted) throw unavailable();
      const result = parseGermanBoundaries(JSON.parse(raw), new Date(now()).toISOString(), source, parseHits(hits, settings));
      if (controller.signal.aborted) throw unavailable();
      return result;
    })();
    const result = await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); cancel(); reject(unavailable()); }, GERMAN_BOUNDARY_LIMITS.timeoutMs);
    })]);
    if (controller.signal.aborted) throw unavailable();
    return result;
  } catch { throw unavailable(); }
  finally { clearTimeout(timer); controller.abort(); cancel(); for (const reader of readers) { try { reader.releaseLock(); } catch {} } }
}

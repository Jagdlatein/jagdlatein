// Extra catalogues are loaded only in a selected region. They do not join
// the 14-source background request, nor replace identities of saved copies.
import index from './revier-regional-index.json';

export const DIEPHOLZ = 'de-ni-diepholz-jagdreviere-20250423';
export const BURGENLAND = 'at-b-jagdgebiete-2021';
export const AARGAU_2027 = 'ch-ag-jagdreviere-20270101';
export const HOCHSAUERLAND = 'de-nw-hochsauerlandkreis-jagdreviere-20261101';
export const REGIONAL_MAP_SOURCES = Object.freeze([
  Object.freeze({
    id: DIEPHOLZ, country: 'DE', region: 'NI', area: 'Landkreis Diepholz', partial: true,
    title: 'Landkreis Diepholz · Eigen- und Gemeinschaftsjagden',
    datasetDate: '2025-04-23', dateLabel: 'Metadatenstand',
    url: 'https://geo.diepholz.de/arcgis/rest/services/Download/Jagdreviere_Download_AGO/MapServer?f=pjson',
    termsUrl: 'https://www.govdata.de/dl-de/by-2-0', licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Quelle: Landkreis Diepholz · Jagdreviere · bearbeitet, dl-de/by-2-0',
    notice: 'Diepholz · DTK25 · Teilabdeckung, keine verbindliche Grenzauskunft.',
    description: 'Nur Eigenjagd und Gemeinschaftsjagd des Landkreises. Von 318 Quellobjekten sind 312 darstellbar. Sechs Geometrien wurden ohne Reparatur zurückgehalten. Der Landkreis liefert die Koordinaten in WGS84. Jagdlatein hat Felder ausgewählt und Anzeigenamen aus Reviernummer und gegebenenfalls Hegering gebildet. Die Kennungen gelten für diesen Abruf. Die Metadaten nennen die DTK25 als Grundlage. Der Stand bestätigt weder aktuelle Pachtgrenzen noch eine Jagdberechtigung.',
  }),
  Object.freeze({
    id: BURGENLAND, country: 'AT', region: 'B', area: 'Burgenland', partial: true,
    title: 'Land Burgenland · Jagdgebiete 2021',
    datasetDate: '2026-12-22', dateLabel: 'Archivstand',
    url: 'https://www.burgenland.at/service/open-government-data/bestandsliste/detail/jagdgebiete-2021-burgenland/',
    termsUrl: 'https://creativecommons.org/licenses/by/4.0/', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    license: 'CC BY 4.0',
    attribution: 'Land Burgenland · Jagdgebiete 2021 · BEV GIS-Grid 2021 · bearbeitet, CC BY 4.0',
    notice: 'Jagdgebietsfeststellung 2021 · keine Bestätigung heutiger Pachtgrenzen.',
    description: 'Jagdgebietsfeststellung 2021. Der Archivstand bezeichnet den Dateiabruf. 484 Quellobjekte, davon 424 auswählbare Jagdgebietsflächen, eine separate Referenzfläche in Apetlon und 59 nicht unterstützte Geometrien. Jagdlatein zeigt Gemeinde, Art und Quell-ID. Ausgewählte Attribute und Umrechnung von EPSG:31259 nach WGS84 mit BEV GIS-Grid 2021 über PROJ. Keine Vereinfachung der angezeigten Umrisse. Zur Orientierung, ohne Katastergenauigkeit oder Nachweis eines Jagdrechts.',
  }),
  Object.freeze({
    id: AARGAU_2027, country: 'CH', region: 'AG', area: 'Aargau · 2027–2034',
    title: 'Kanton Aargau · Jagdreviere ab 1. Januar 2027',
    datasetDate: '2026-12-22', dateLabel: 'Archivstand',
    url: 'https://www.ag.ch/geoportal/geodatenshop/Datendokumentation?Datensatzelement=241',
    termsUrl: 'https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1',
    licenseUrl: 'https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1',
    license: 'Nutzungsbedingungen AGIS für frei zugängliche Geodaten',
    attribution: 'Daten des Kantons Aargau · AGIS · 2027–2034',
    notice: 'Aargau · erst ab 1. Januar 2027 · keine Bestätigung der Jagdberechtigung.',
    description: 'Pachtperiode vom 1. Januar 2027 bis 31. Dezember 2034. 174 Jagdreviere und zwei getrennte Schonreviere. Klingnauer Stausee und Flachsee können nicht als Jagdrevier übernommen werden. Nummer 69 heisst bei AGIS «Wessenberg», in der Pachtliste «Wesseberg». Angezeigt wird der AGIS-Name. Archivstand bezeichnet den Abruf. Ältere eigene Kopien behalten ihre bisherigen Grenzen und ihren Quellenstand.',
  }),
  Object.freeze({
    id: HOCHSAUERLAND, country: 'DE', region: 'NW', area: 'Hochsauerlandkreis', partial: true,
    title: 'Hochsauerlandkreis · Jagdreviere',
    datasetDate: '2026-11-01', dateLabel: 'Datenbestand',
    url: 'https://registry.gdi-de.org/id/de.nw/HSK_Jagdreviere',
    portalUrl: 'https://www.hochsauerlandkreis.de/hochsauerlandkreis/offene-daten/jagdreviere',
    termsUrl: 'https://www.govdata.de/dl-de/by-2-0', licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Land NRW - Hochsauerlandkreis (2026) · Abruf 30.12.2026 · bearbeitet, dl-de/by-2-0',
    notice: 'Hochsauerlandkreis · Stand 01.11.2026 · keine Bestätigung heutiger Grenzen oder Jagdrechte.',
    description: 'Suche nach der Reviernummer auf der Karte oder in der Liste. Von 575 Reviernummern sind 568 mit Umriss verfügbar. Sieben Formen konnten nicht sicher dargestellt werden. Jagdlatein verwendet nur die Nummer und die Geometrie aus der Shape-Datei des Kreises. Die Koordinaten wurden von ETRS89 / UTM 32N nach WGS84 umgerechnet. Die Karte dient der Orientierung.',
  }),
]);

export function regionalSource(id) {
  return REGIONAL_MAP_SOURCES.find(item => item.id === id) || null;
}
export function regionalIndex(id) {
  return typeof id === 'string' && Object.hasOwn(index, id) ? index[id] : null;
}
export function regionalTerritoryId(sourceId, id) {
  const entry = regionalIndex(sourceId);
  return !!entry && entry.ids.includes(id) && !entry.blocked.includes(id);
}

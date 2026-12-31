// Extra catalogues are loaded only in a selected region. They do not join
// the 14-source background request, nor replace identities of saved copies.
import index from './revier-regional-index.json';

export const DIEPHOLZ = 'de-ni-diepholz-jagdreviere-20250423';
export const BURGENLAND = 'at-b-jagdgebiete-2021';
export const AARGAU_2027 = 'ch-ag-jagdreviere-20270101';
export const HOCHSAUERLAND = 'de-nw-hochsauerlandkreis-jagdreviere-20261101';
export const KREFELD = 'de-nw-krefeld-jagdbezirke-20261120';
export const KLEVE = 'de-nw-kleve-jagdbezirke-20260212';
export const VIERSEN = 'de-nw-viersen-jagdbezirke-20260728';
export const ZUG = 'ch-zg-jagdbezirke-20080312';
export const FREIBURG = 'ch-fr-wildsektoren-20261214';
export const OSTERHOLZ = 'de-ni-osterholz-jagdbezirke-20250716';
export const MAERKISCHER_KREIS = 'de-nw-maerkischer-kreis-jagdbezirke-20261115';
export const ODENWALDKREIS = 'de-he-odenwaldkreis-jagdbezirke-20261110';
export const WETTERAUKREIS = 'de-he-wetteraukreis-jagdbezirke-20260824';
export const STEINFURT = 'de-nw-steinfurt-jagdbezirke-20261230';
export const CHAM = 'de-by-cham-jagdreviere-20260908';
export const HERNE = 'de-nw-herne-jagdbezirke-20261230';
export const MUENSTER = 'de-nw-muenster-jagdbezirke-20261014';
export const ESSEN = 'de-nw-essen-jagdbezirke-20260402';
export const NIENBURG = 'de-ni-nienburg-jagdbezirke-20261230';
export const MOENCHENGLADBACH_ARCHIVE = 'de-nw-moenchengladbach-jagdbezirke-200403';
const lowerRhine = {
  country: 'DE', region: 'NW', partial: true, districtNumberAsName: true, dateLabel: 'Metadatenstand',
  license: 'Datenlizenz Deutschland – Zero – Version 2.0',
  termsUrl: 'https://www.govdata.de/dl-de/zero-2-0', licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0',
};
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
  Object.freeze({
    ...lowerRhine, id: KREFELD, area: 'Stadt Krefeld', title: 'Stadt Krefeld · Jagdbezirke',
    datasetDate: '2026-11-20',
    url: 'https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=d46d39f2-4e5c-4d82-b53b-809d596009bc',
    attribution: 'Stadt Krefeld · Jagdbezirke · dl-de/zero-2-0',
    notice: 'Krefeld · Publikation 14.09.2026. Heutige Grenzen und Jagdrechte sind nicht bestätigt.',
    description: 'Die Stadt führt 24 Bezirke. 21 Umrisse sind darstellbar. Bei drei Bezirken unterstützt die Karte die Form nicht. Zur Suche dient die Bezirksnummer. Die Publikation ist vom 14. September 2026. Der spätere Metadatenstand bestätigt keine Grenzänderung.',
  }),
  Object.freeze({
    ...lowerRhine, id: KLEVE, area: 'Kreis Kleve', title: 'Kreis Kleve · Jagdbezirke',
    datasetDate: '2026-02-12',
    url: 'https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=99d51357-e9b4-4e41-bfee-8658297e5fa7',
    attribution: 'Kreis Kleve · Jagdbezirke · dl-de/zero-2-0',
    notice: 'Kleve · teils nicht grundstücksscharf. Heutige Grenzen und Jagdrechte sind nicht bestätigt.',
    description: 'Von 295 Flächen sind 293 als Revier wählbar. Eine Form fehlt in der Karte. Die Fläche «EJ (Viersen)» dient nur der Orientierung. Der Kreis nennt den 8. Januar 2025 als Publikationsdatum. Er aktualisiert die Daten unregelmässig und weist auf Abweichungen von Grundstücksgrenzen hin.',
  }),
  Object.freeze({
    ...lowerRhine, id: VIERSEN, area: 'Kreis Viersen', title: 'Kreis Viersen · Jagdbezirke',
    datasetDate: '2026-07-28',
    url: 'https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=db128521-8cfa-4638-b95d-3fdac43a6efa',
    attribution: 'Kreis Viersen · Jagdbezirke · dl-de/zero-2-0',
    notice: 'Viersen · fünf Flächen nur zur Orientierung. Heutige Grenzen und Jagdrechte sind nicht bestätigt.',
    description: 'Die Karte zeigt 138 Flächen. 133 sind als Revier wählbar. Fünf Flächen mit Bezug zum Nachbarkreis bleiben als Orientierung sichtbar. Die Erstellung ist auf den 18. November 2024 datiert. Der spätere Metadatenstand bestätigt keine aktuelle Vermessung.',
  }),
  Object.freeze({
    id: ZUG, country: 'CH', region: 'ZG', area: 'Zug · Jagdbezirke', referenceOnly: true, areaType: 'Jagdbezirke',
    title: 'Kanton Zug · Jagdbezirke', datasetDate: '2008-03-12', dateLabel: 'Erfassung',
    url: 'https://zg.ch/de/natur-umwelt-tiere/arten-und-lebensraeume/jagen',
    termsUrl: 'https://zg.ch/de/planen-bauen/geoinformation/geoinformationen-nutzen/nutzungsbedingungen',
    licenseUrl: 'https://zg.ch/de/planen-bauen/geoinformation/geoinformationen-nutzen/nutzungsbedingungen',
    license: 'Nutzungsbedingungen GIS Kanton Zug', attribution: 'Quelle: GIS Kanton Zug',
    notice: 'Zug · Erfassung 2008 · nur zur Orientierung. Keine Pachtreviere oder Bestätigung heutiger Jagdrechte.',
    description: 'Zug hat Patentjagd. Die sechs Jagdbezirke dienen der jährlichen Jagdplanung. Die Ebene zeigt keine Schutzgebietsregeln. Das Erfassungsdatum stammt aus den sechs Originalobjekten. Die Metadaten sind vom 27. Februar 2015. Abruf am 30. Dezember 2026. Die Linien wurden von LV95 nach WGS84 umgerechnet.',
  }),
  Object.freeze({
    id: OSTERHOLZ, country: 'DE', region: 'NI', area: 'Landkreis Osterholz', partial: true, districtNumberAsName: true,
    title: 'Landkreis Osterholz · Jagdbezirke',
    datasetDate: '2025-07-16', dateLabel: 'Metadatenstand',
    url: 'https://registry.gdi-de.org/id/de.ni.lk.ohz/98d2b2e7-83e5-49bc-a7bb-ba370cf68e30',
    providerUrl: 'https://www.landkreis-osterholz.de',
    termsUrl: 'https://www.landkreis-osterholz.de/downloads/datei/Yjk2MDUxMzMwNzhjOTA0YlZJandpWDVreEJKVzF3ZzMrZ1FFNHp0dENLVzNKVWZlbHlxWGxYRFFpZXZDVjlxbkJ6NERVZGtXTHlMUEJOOUx6T1JKRTJvVEl0VGE0bEtkOWhRaTkrZUY0dXMrTnE1NEJ6dnErYmlUSVlLd3hXeWcrKzQ2ZjNWZXZPS0w1ZnhmMnI0NG41ejJPSlFuUDE5WmRnZXI0OUVCL2RJdTQ0Lzd6T0llWitMZzZEZz0',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: '© Landkreis Osterholz 2026 (dl-de/by-2-0) · bearbeitet',
    notice: 'Osterholz · Staatsforste nur zur Orientierung. Heutige Grenzen und Jagdrechte sind nicht bestätigt.',
    description: 'Der Kreis unterscheidet 121 Jagdbezirke und acht Staatsforste. Auf der Karte sind 114 Jagdbezirke wählbar und sechs Staatsforste als Referenz sichtbar. Neun Formen sind nicht darstellbar. Der Datensatz wurde am 30. September 2010 publiziert. Das Metadatendatum belegt keine Änderung einzelner Grenzen. Jagdlatein hat am 30. Dezember 2026 die Bezirksnummern, Objektkennungen, Flächenarten und Geometrien abgeglichen und die Koordinaten von ETRS89 / UTM 32N nach WGS84 umgerechnet.',
  }),
  Object.freeze({
    id: MAERKISCHER_KREIS, country: 'DE', region: 'NW', area: 'Märkischer Kreis', partial: true, districtNumberAsName: true,
    title: 'Märkischer Kreis · Jagdbezirke (ZIP)',
    datasetDate: '2026-11-15', dateLabel: 'Downloadliste',
    url: 'https://gdi.maerkischer-kreis.de/OpenData/Jagdbezirke/Jagdbezirke_MK_EPSG25832_SHAPE.zip',
    termsUrl: 'https://gdi.maerkischer-kreis.de/portal/index.html#opendata',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Land NRW – Märkischer Kreis (2026) · bearbeitet, dl-de/by-2-0',
    notice: 'Märkischer Kreis · 12020 ist zweimal vergeben. Auf EJB oder GJB achten. Keine Bestätigung heutiger Grenzen oder Jagdrechte.',
    description: 'Von 344 nummerierten Jagdbezirken sind 325 wählbar. 19 Formen kann die Karte nicht darstellen. Sechs weitere Flächen liegen laut Kreis in der Zuständigkeit eines Nachbarkreises und sind ausgenommen. Die beiden Bezirke mit Nummer 12020 bleiben anhand der Originalkürzel EJB und GJB getrennt. Der 15. November 2026 ist das Datum der Downloadliste. Abruf der Shape-Datei am 30. Dezember 2026. Jagdlatein hat die Felder ausgewählt und die Koordinaten von ETRS89 / UTM 32N nach WGS84 umgerechnet.',
  }),
  Object.freeze({
    id: FREIBURG, country: 'CH', region: 'FR', area: 'Freiburg · Wildsektoren', referenceOnly: true, areaType: 'Wildsektoren',
    title: 'Kanton Freiburg · Wildsektoren', datasetDate: '2026-12-14', dateLabel: 'Metadatenstand',
    url: 'https://maps.fr.ch/portal/home/item.html?id=665eabf7c037426ab4ccf1caa454d242',
    termsUrl: 'https://maps.fr.ch/portal/sharing/rest/content/items/665eabf7c037426ab4ccf1caa454d242?f=json',
    licenseUrl: 'https://www.fr.ch/de/find/geoa/news/das-geoportal-des-staates-freiburg-fuer-frei-zugaengliche-oeffentliche-geodaten',
    license: 'Open Government Data · Quellenangabe erforderlich', attribution: '© Staat Freiburg',
    notice: 'Freiburg · nur zur Orientierung. Die Linien bestätigen weder heutige Grenzen noch ein Jagdrecht.',
    description: '100 von 103 Wildsektoren sind sichtbar. Für 0907, 1108 und 1603 kann die Karte keine Linie anzeigen. Bei 0805, 0906 und 1301 stellt der kantonale Dienst Kurven als Linienzüge dar. Der 14. Dezember 2026 ist der Stand des Katalogeintrags. Abruf am 30. Dezember 2026 in WGS84.',
  }),
  Object.freeze({
    id: ODENWALDKREIS, country: 'DE', region: 'HE', area: 'Odenwaldkreis', partial: true, districtNumberAsName: true,
    title: 'Odenwaldkreis · Jagdbezirke', datasetDate: '2026-11-10', dateLabel: 'Datenbestand',
    url: 'https://www.geoportal.hessen.de/spatial-objects/893',
    termsUrl: 'https://www.gdi-suedhessen.de/geoportal/#Fachthemen',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle Odenwaldkreis · bearbeitet durch Jagdlatein, dl-de/by-2-0',
    notice: 'Odenwaldkreis · Nr. 140 hat Stand 16.02.2014. Grenzen können sich überschneiden. Kein Nachweis heutiger Jagdrechte.',
    description: '161 von 163 Bezirken sind wählbar. Bei Nr. 33 und 93 lassen sich die Teilflächen nicht zuverlässig darstellen. «136 Bergstrasse» mit anderer Kreiskennung ist ausgenommen. Der Gesamtstand vom 10. November 2026 gilt nicht für jede einzelne Linie. 144 Bezirke tragen den Einzelstand 25. Oktober 2023, Nr. 140 den 16. Februar 2014. Die Karte dient zur Orientierung. Abruf am 30. Dezember 2026. Jagdlatein hat Nummern und Umrisse ausgewählt und ETRS89 / UTM 32N in WGS84 umgerechnet. Datensatzkennung https://registry.gdi-de.org/id/de.he.inst.gdi_suedhessen.ndi.jagd/29c315cb-ca6f-4e9a-8250-0b6b6974e8e3',
  }),
  Object.freeze({
    id: WETTERAUKREIS, country: 'DE', region: 'HE', area: 'Wetteraukreis', partial: true,
    title: 'Wetteraukreis · Jagdbezirke', datasetDate: '2026-08-24', dateLabel: 'Datensatzrevision',
    url: 'https://www.geoportal.hessen.de/spatial-objects/874',
    termsUrl: 'https://www.gdi-suedhessen.de/geoportal/#Fachthemen',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle Wetteraukreis · bearbeitet durch Jagdlatein, dl-de/by-2-0',
    notice: 'Einzelstand meist unbekannt. Grenzen können sich überschneiden. Keine Bestätigung heutiger Jagdrechte.',
    description: 'Suche nach Gemeinde oder Bezirksnummer. 218 Umrisse sind wählbar. Von 236 Objekten fehlen drei ohne Nummer und zwölf mit doppelten Nummern in der Liste. Bei 02_16 und 05_04 kreuzt sich die Grenzlinie selbst. Bei 10_08 stimmt die angegebene Fläche nicht mit dem Umriss überein. Diese drei Nummern bleiben ohne Umriss. Nur 10_08 und 10_09 tragen den Einzelstand 22.06.2026. Die Datensatzrevision datiert keine einzelne Grenze. Jagdlatein hat am 30.12.2026 Bezirksnummern und Gemeindeangaben zur Anzeige verbunden und Umrisse aus ETRS89 / UTM 32N nach WGS84 umgerechnet. Datensatzkennung https://registry.gdi-de.org/id/de.he.inst.gdi_suedhessen.ndi.jagd/f14c9fd6-5e27-424b-81ad-4baca4af6206',
  }),
  Object.freeze({
    id: STEINFURT, country: 'DE', region: 'NW', area: 'Kreis Steinfurt', partial: true,
    title: 'Kreis Steinfurt · Jagdbezirke', datasetDate: '2026-12-30', dateLabel: 'Metadatenstand',
    url: 'https://gis.kreis-steinfurt.de/arcgis14/rest/services/OpenData/OpenData_Umwelt/MapServer/4',
    termsUrl: 'https://kreis-steinfurt.maps.arcgis.com/sharing/rest/content/items/414ca7b4f0464d73b1922b1e1218a5b7?f=json',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Kreis Steinfurt · Jagdbezirke · Daten geändert durch Jagdlatein · dl-de/by-2-0',
    notice: 'Grenzstand unbekannt. Keine Bestätigung heutiger Grenzen oder Jagdrechte.',
    description: '412 Umrisse in 24 Gemeinden sind wählbar. 23 weitere Nummern bleiben wegen unklarer Geometrie ohne Umriss. 14 Objekte ohne Reviernummer sind ausgenommen. Eine Nummer kann zu mehreren Gemeinden gehören. Das Datum vom 30. Dezember 2026 betrifft den Katalog und den Abruf. Der Kreis nennt keinen Stand der einzelnen Grenzen. Jagdlatein hat die Auswahl der Bezirke, die Kombination von Reviernummer und Gemeinde sowie die Aufteilung der WGS84-Daten für die Karte vorgenommen.',
  }),
  Object.freeze({
    id: NIENBURG, country: 'DE', region: 'NI', area: 'Landkreis Nienburg/Weser', partial: true,
    title: 'Landkreis Nienburg/Weser · Jagdbezirke', datasetDate: '2026-12-30', dateLabel: 'Archivstand',
    url: 'https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer/0',
    termsUrl: 'https://www.govdata.de/dl-de/zero-2-0', licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0',
    license: 'Datenlizenz Deutschland – Zero – Version 2.0',
    attribution: 'Untere Jagdbehörde Landkreis Nienburg/Weser, GIS-Büro · Jagdbezirke',
    notice: 'Teilabdeckung · 247 von 256 Nummern mit Umriss. Nummern gelten für diesen Abruf. Grenzstand unbekannt, keine Bestätigung heutiger Jagdrechte.',
    description: '247 Umrisse sind wählbar. Davon sind 165 gemeinschaftliche Jagdbezirke und 82 Eigenjagdbezirke. Die laufende Nummer stammt aus der Spalte Jagdbezirk_Lfdnr und gilt für diesen Abruf. Vier Objekte ohne Nummer fehlen. Neun weitere bleiben wegen sich berührender Teilflächen ohne Umriss. Jagdlatein hat Nummer und Bezirksart zur Anzeige verbunden und die Umrisse aus Ebene 0 in Kartenteile aufgeteilt. Der Archivstand ist der Abruf vom 30. Dezember 2026. Weder heutige Pachtgrenzen noch Jagdrechte sind bestätigt.',
  }),
  Object.freeze({
    id: MOENCHENGLADBACH_ARCHIVE, country: 'DE', region: 'NW', area: 'Mönchengladbach · Archiv 2004',
    title: 'Stadt Mönchengladbach · Jagdbezirke (Archiv März 2004)', areaType: 'Historische Jagdbezirke',
    partial: true, referenceOnly: true, datasetDate: '2004-03', dateLabel: 'Archivstand',
    url: 'https://geoportal.moenchengladbach.de/portal/home/item.html?id=9cb726747f684ca8ad58c6523dc198cd',
    termsUrl: 'https://www.moenchengladbach.de/rathaus/buergerinfo-a-z/planen-bauen-mobilitaet-umwelt-dezernat-vi/fachbereich-geoinformation-62/geoportalmg/mit-bebauungsplansuche/nutzungsbedingungen-und-copyright',
    license: 'Datenlizenz Deutschland – Zero – Version 2.0', licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0',
    attribution: 'Stadt Mönchengladbach · Jagdbezirke',
    notice: 'Archiv März 2004 · nur historischer Vergleich. Keine heutige Grenzbestätigung oder Revierübernahme.',
    description: 'Die Stadt nennt März 2004 als letzte Änderung. Gezeigt werden die 30 ausdrücklich als Jagdbezirk bezeichneten Flächen in Mönchengladbach, Rheydt und Wickrath. Abschussbezirke und BFA Hardt sind ausgenommen. Originalnamen und Innenring bleiben erhalten. Objektkennungen sind technische Angaben. Keine Aussage zu heutigen Pachtgrenzen oder Jagdrechten.',
  }),
  Object.freeze({
    id: ESSEN, country: 'DE', region: 'NW', area: 'Stadt Essen', partial: true,
    title: 'Stadt Essen · Jagdbezirkskarte', datasetDate: '2026-04-02', dateLabel: 'Datensatzrevision',
    url: 'https://opendata.essen.de/dataset/jagdbezirkskarte-der-stadt-essen',
    termsUrl: 'https://www.govdata.de/dl-de/by-2-0', licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Stadt Essen · Jagdbezirkskarte · Daten geändert durch Jagdlatein · dl-de/by-2-0',
    notice: 'Essen · Grenzstand unbekannt. Das Datum betrifft die Datei. Heutige Grenzen und Jagdrechte sind nicht bestätigt.',
    description: '38 von 41 Jagdbezirken sind auf der Karte wählbar. I/3, I/23 und 35 + 36 bleiben wegen unklarer Geometrie ohne Umriss. Die Stadt Essen (Fachbereich 67 – Grün und Gruga) liefert die Bezeichnungen in JB_UJB_ESS und die technischen Kennungen in ID. Nummerngruppen dienen der Suche. Der 2. April 2026 bezeichnet die Revision des Downloads. Der Grenzstand ist unbekannt. Jagdlatein hat die Beschriftung ergänzt und die Auswahl für die Karte aufbereitet. Die 38 Umrisse enthalten alle ursprünglichen Koordinaten. Keine Bestätigung heutiger Grenzen oder Jagdrechte.',
  }),
  Object.freeze({
    id: MUENSTER, country: 'DE', region: 'NW', area: 'Stadt Münster · Orientierung', areaType: 'Jagdumrisse',
    title: 'Stadt Münster · Jagdbezirke', partial: true, referenceOnly: true, datasetDate: '2026-10-14', dateLabel: 'Datensatzrevision',
    url: 'https://opendata.stadt-muenster.de/dataset/jagdbezirke-der-stadt-m%C3%BCnster',
    termsUrl: 'https://www.govdata.de/dl-de/by-2-0', licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    attribution: 'Stadt Münster · Jagdbezirke · Daten geändert durch Jagdlatein · dl-de/by-2-0',
    notice: 'Grenzstand unbekannt. Umrisse können sich überlappen. Keine Revierübernahme oder Bestätigung von Jagdrechten.',
    description: 'Die Karte zeigt 86 von 90 Umrissen der städtischen Ebene jagd01. Die Bezeichnungen der Stadt bleiben erhalten. 45 Umrisse sind als Eigenjagd, 14 als Jagd und 27 als Jagd-Bogen erfasst. Ein Jagdbogen ist ein Teilgebiet. Die Karte ordnet ihn keinem übergeordneten Bezirk zu. Die Suche leitet aus den Kürzeln keine Ortsnamen ab. O_30 ist doppelt vergeben, O_7 überschneidet sich mit O_30 und W_25 lässt sich nicht zuverlässig darstellen. Alle vier Flächen bleiben ausgeblendet. Kleine Überschneidungen bestehen auch bei den übrigen Umrissen. Der 14. Oktober 2026 ist das Änderungsdatum des Datenangebots. Jagdlatein hat Kürzel und Art für die Suche kombiniert und die Auswahl sortiert. Die ursprünglichen Koordinaten bleiben erhalten.',
  }),
  Object.freeze({
    ...lowerRhine, id: HERNE, area: 'Stadt Herne · Orientierung', referenceOnly: true, districtNumberAsName: false,
    areaType: 'Jagdbezirke und befriedete Bezirke', title: 'Stadt Herne · Jagdbezirke',
    datasetDate: '2026-12-30', dateLabel: 'Abrufstand',
    url: 'https://geodaten.herne.de/geoserver/jagd/jagdbezirke?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetCapabilities',
    attribution: 'Stadt Herne · dl-de/zero-2-0',
    notice: 'Zwei überlappende Jagdbezirke und 22 befriedete Bezirke. Nur zur Orientierung.',
    description: 'Gemeinschaftlicher Jagdbezirk und Eigenjagdbezirk RVR (Resser Wald) überlagern sich. Die Stadt führt befriedete Bezirke auf einer eigenen Ebene. Deren Nummern sind technische Objektkennungen. Die Umrisse wurden ins Kartenformat umgerechnet. Aktuelle Grenzverläufe und Jagdrechte sind damit nicht bestätigt.',
  }),
  Object.freeze({
    id: CHAM, country: 'DE', region: 'BY', area: 'Landkreis Cham', partial: true,
    title: 'Landkreis Cham · Jagdreviere', datasetDate: '2026-09-08', dateLabel: 'Metadatenstand',
    url: 'https://data-lra-cha.opendata.arcgis.com/datasets/d973d1156a184d1facfedeabeb34b382_90',
    termsUrl: 'https://creativecommons.org/licenses/by/4.0/', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    license: 'CC BY 4.0', attribution: '© Landkreis Cham et al. · bearbeitet durch Jagdlatein · CC BY 4.0',
    notice: 'Nur Landkreis Cham. Der aktuelle Grenzverlauf und Jagdrechte sind nicht bestätigt.',
    description: '294 Reviere zur Auswahl. 21 weitere Umrisse nur unter Revierlinien wegen Überschneidungen oder unklarer Ringkontakte. Zwei Platzhalter ohne bekannte Geometrie und 15 Nachbarflächen entfallen. Nummern aus REV_ID, Bezeichnungen der Eigenjagdreviere gekürzt. Der Stand der Metadaten ist kein Grenzstichtag.',
  }),
]);

// Reference objects cannot become personal territories, even if a caller
// supplies a geometry or uses a number from a neighbouring catalogue.
const referenceIds = new Map([
  [BURGENLAND, ['187']],
  [KLEVE, ['214']],
  [VIERSEN, ['1636', '1853', '1854', '2065', '4465']],
  [ZUG, ['1', '2', '3', '4', '5', '6']],
  [FREIBURG, index[FREIBURG].ids],
  [MOENCHENGLADBACH_ARCHIVE, index[MOENCHENGLADBACH_ARCHIVE].ids],
  [MUENSTER, index[MUENSTER].ids],
  [HERNE, index[HERNE].ids],
  [OSTERHOLZ, ['1233', '1237', '1260', '1261', '1262', '1264', '1294', '1296']],
]);
export function isRegionalReference(sourceId, id) {
  return referenceIds.get(sourceId)?.includes(id) === true;
}

// Undrawable reference objects keep their original role without a substitute polygon.
const missingReferences = new Map([
  [OSTERHOLZ, ['1237', '1262']],
  [FREIBURG, ['0907', '1108', '1603']],
]);
export function isDrawableRegionalReference(sourceId, id) {
  return isRegionalReference(sourceId, id) && !missingReferences.get(sourceId)?.includes(id);
}

export function swissOrientationSource(region) {
  return REGIONAL_MAP_SOURCES.find(source => source.referenceOnly && source.country === 'CH' && source.region === region) || null;
}

export function regionalSource(id) {
  return REGIONAL_MAP_SOURCES.find(item => item.id === id) || null;
}
export function regionalIndex(id) {
  return typeof id === 'string' && Object.hasOwn(index, id) ? index[id] : null;
}
export function regionalTerritoryId(sourceId, id) {
  const entry = regionalIndex(sourceId);
  return !!entry && !regionalSource(sourceId)?.referenceOnly && !isRegionalReference(sourceId, id) &&
    entry.ids.includes(id) && !entry.blocked.includes(id);
}

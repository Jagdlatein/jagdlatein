// Versioned public dataset metadata. Keep older versions when a provider's
// dataset changes: saved boundaries must retain their original attribution.
export const REVIER_BOUNDARY_SOURCES = Object.freeze([
  Object.freeze({
    id: 'ch-zh-jagdreviere-20240909', country: 'CH', region: 'ZH',
    title: 'Kanton Zürich · Jagdreviere (84.1)',
    url: 'https://geolion.zh.ch/geodatensatz/321',
    license: 'CC0 1.0',
    licenseUrl: 'https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_',
    termsUrl: 'https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_',
    datasetDate: '2024-09-09', attribution: 'Quelle: Kanton Zürich · Jagdreviere (84.1), CC0 1.0',
    description: 'Datierter Zürcher OGD-Datensatz mit Revier- und Schutzgebietsobjekten. Die vollständigen Geometrien werden geprüft und nicht vereinfacht. Rechtliche Aktualität und Jagdberechtigung sind damit nicht bestätigt.',
  }),
  Object.freeze({
    id: 'de-nw-wesel-jagdbezirke-20261124', country: 'DE', region: 'NW', area: 'Kreis Wesel', partial: true,
    title: 'Kreis Wesel · Jagdbezirke',
    url: 'https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=6163ad2e-2453-4d58-bde0-fc262ac4c5ca',
    license: 'Datenlizenz Deutschland – Zero – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0',
    termsUrl: 'https://www.govdata.de/dl-de/zero-2-0',
    datasetDate: '2026-11-24', attribution: 'Quelle: Kreis Wesel · Jagdbezirke, Datenlizenz Deutschland – Zero – Version 2.0',
    description: 'Teilabdeckung Nordrhein-Westfalen: amtliche Jagdbezirksobjekte für den Kreis Wesel, teilweise kreisübergreifend. Mehrere Originalobjekte können dieselbe Jagdbezirksnummer tragen; jedes wird mit seiner eigenen Objektkennung unverändert geführt. Keine vollständige Abdeckung des Bundeslandes und keine Bestätigung einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'ch-lu-jagdrevx-20241003', country: 'CH', region: 'LU',
    title: 'Kanton Luzern · Jagdreviere (JAGDREVX_COL, Reviere)',
    url: 'https://daten.geo.lu.ch/produkt/jagdrevx_col_v1',
    license: 'Open-By · Quellenangabe erforderlich',
    licenseUrl: 'https://daten.geo.lu.ch/download/jagdrevx_col_v1',
    termsUrl: 'https://geoportal.lu.ch/Nutzungsbedingungen',
    datasetDate: '2024-10-03', attribution: 'rawi Kanton Luzern',
    description: 'Datierter amtlicher Polygon-Datensatz mit Jagdrevieren sowie eidgenössischen und kantonalen Banngebieten. Banngebiete werden getrennt bezeichnet. Die Geodaten dienen Informationszwecken und entfalten keine Rechtswirkung; sie bestätigen weder aktuelle Jagdzeiten noch eine Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'ch-tg-jagdreviere-20260106', country: 'CH', region: 'TG', partial: true,
    area: 'Kanton Thurgau · veröffentlichte Revierebene',
    title: 'Kanton Thurgau · Jagdreviere (adressfreie Teilebene)',
    url: 'https://data.tg.ch/explore/dataset/jagdreviere/',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    termsUrl: 'https://data.tg.ch/terms/terms-and-conditions/',
    datasetDate: '2026-01-06', dateLabel: 'Metadatenstand',
    attribution: 'Quelle: Kanton Thurgau, Jagd- und Fischereiverwaltung · Jagdreviere, CC BY 4.0',
    description: 'Teilabdeckung: adressfreie amtliche Revierebene des Kantons Thurgau. Der 6. Januar 2026 bezeichnet den Katalog-/Metadatenstand, keinen bestätigten Geometriestand. Geometriestandsdatum, zugehörige Pachtperiode und rechtliche Aktualität sind nicht bestätigt. Die JFV-Übersichtsseite nennt 89 Reviere im Text zur Pachtperiode 2018–2025; daraus folgt keine Gesamtzahl für die heutige Pachtperiode. Keine vollständige Kantonsabdeckung und keine Bestätigung einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'ch-sh-jagdreviere-20261125', country: 'CH', region: 'SH', partial: true,
    area: 'Kanton Schaffhausen · veröffentlichte Revierebene',
    title: 'Kanton Schaffhausen · Jagdreviere (Teilabdeckung)',
    url: 'https://opendata.swiss/de/dataset/jagdreviere-kanton-schaffhausen',
    license: 'Freie Nutzung · opendata.swiss',
    licenseUrl: 'https://opendata.swiss/terms-of-use#terms_open',
    termsUrl: 'https://sh.ch/CMS/get/file/d29ded58-2747-4cb3-9410-a2d7fc55e0a0',
    datasetDate: '2026-11-25', dateLabel: 'Metadatenstand',
    attribution: 'Quelle: Geodaten Kanton Schaffhausen · Jagdreviere',
    description: 'Teilabdeckung: veröffentlichte amtliche Revierebene des Kantons Schaffhausen. Nicht unterstützte Originalgeometrien bleiben ohne Form und können nicht übernommen werden; sie werden nicht vereinfacht oder repariert. Der 25. November 2026 bezeichnet den Katalog-/Metadatenstand, keinen bestätigten Geometriestand. Geometriestandsdatum, zugehörige Pachtperiode und rechtliche Aktualität sind nicht bestätigt. Freie kommerzielle und nicht-kommerzielle Nutzung gemäss opendata.swiss und kantonalen AGB; die Quellenangabe wird empfohlen. Keine vollständige Kantonsabdeckung und keine Bestätigung einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'ch-so-jagdreviere-20230301', country: 'CH', region: 'SO', partial: true,
    area: 'Kanton Solothurn · veröffentlichte Revierebene',
    title: 'Kanton Solothurn · Jagdreviere und Schongebiete (Teilabdeckung)',
    url: 'https://data.geo.so.ch?filter=ch.so.awjf.jagdreviere',
    license: 'Freie Nutzung · opendata.swiss',
    licenseUrl: 'https://opendata.swiss/terms-of-use#terms_open',
    termsUrl: 'https://opendata.swiss/terms-of-use#terms_open',
    datasetDate: '2023-03-01', dateLabel: 'Metadatenstand',
    attribution: 'Quelle: Kanton Solothurn, Amt für Wald, Jagd und Fischerei · Jagdreviere und Jagdbanngebiete',
    description: 'Teilabdeckung: veröffentlichte amtliche Revierebene des Kantons Solothurn. Als Schongebiet bezeichnete Originalobjekte bleiben mit ihrem genauen Namen getrennt und sind nicht als Jagdrevier übernehmbar; ihre Bezeichnung bestätigt kein pauschales Jagdverbot. Nicht unterstützte Originalgeometrien bleiben ohne Form und werden nicht vereinfacht oder repariert. Der 1. März 2023 bezeichnet den Katalog-/Metadatenstand, keinen bestätigten Geometriestand. Die amtliche Jagdseite nennt die Pachtperiode 2021–2028; die heutige örtliche Geltung der abgerufenen Grenzen und eine Jagdberechtigung sind nicht bestätigt. Freie kommerzielle und nicht-kommerzielle Nutzung gemäss opendata.swiss; die Quellenangabe wird empfohlen. Keine vollständige Kantonsabdeckung.',
  }),
  Object.freeze({
    id: 'ch-ag-jagdreviere-20190101', country: 'CH', region: 'AG',
    title: 'Kanton Aargau · Jagdreviere (2019–2026)',
    url: 'https://www.ag.ch/geoportal/geodatenshop/Datendokumentation.aspx?Datensatzelement=241',
    license: 'Freie Nutzung · kantonale Nutzungsbedingungen',
    licenseUrl: 'https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere3',
    termsUrl: 'https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1',
    datasetDate: '2019-01-01', attribution: 'Daten des Kantons Aargau',
    description: 'Amtlicher Datenstand 1. Januar 2019 für die Pachtperiode 2019–2026: 178 Reviere und die zwei gesonderten Schonreviere Klingnauer Stausee und Flachsee. Für 2027–2034 gelten geänderte Grenzen; diese Ebene ist dafür nicht bestätigt. Der amtliche Dienst rechnet LV95 nach WGS84 um; die ausgegebenen Koordinaten werden nicht vereinfacht oder repariert. Die Nutzungsbedingungen und Quellenangabe gelten auch bei Weitergabe. Informative Darstellung ohne Gewähr für Richtigkeit, Vollständigkeit und Genauigkeit, ohne Rechtswirkung oder Bestätigung einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'at-v-jagdreviere-20260420', country: 'AT', region: 'V', partial: true,
    area: 'Vorarlberg · veröffentlichte Revierebene',
    title: 'Land Vorarlberg · Jagdreviere (Teilabdeckung)',
    url: 'https://vogis.cnv.at/geonetwork/srv/ger/catalog.search#/metadata/bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253',
    license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    termsUrl: 'https://vogis.cnv.at/geonetwork/srv/eng/csw?request=GetRecordById&service=CSW&version=2.0.2&outputSchema=http://www.isotc211.org/2005/gmd&ElementSetName=full&id=bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253',
    datasetDate: '2026-04-20', dateLabel: 'Datensatzrevision', attribution: '© Land Vorarlberg · Jagdreviere',
    description: 'Teilabdeckung: vollständiger veröffentlichter Katalog mit 503 Grenzobjekten, nicht zwingend 503 verschiedenen Revieren. Originalnamen und mehrfache Objektkennungen bleiben getrennt; ihre Beständigkeit über Aktualisierungen ist nicht bestätigt. Nicht unterstützte Geometrien bleiben ohne Form und werden nicht repariert oder vereinfacht. Der 20. April 2026 ist die in den amtlichen Metadaten genannte Datensatzrevision, kein rechtliches Prüfdatum jeder Grenze. Der amtliche Dienst rechnet nach WGS84 um. Kommerzielle Nutzung unter CC BY 4.0 mit Quellen- und Änderungshinweis; keine Bestätigung heutiger Rechtsgrenzen oder einer Jagdberechtigung.',
  }),
]);

export function getRevierBoundarySourceById(id) {
  return typeof id === 'string' ? REVIER_BOUNDARY_SOURCES.find(source => source.id === id) || null : null;
}

export function getRevierBoundarySource(country, region) {
  return REVIER_BOUNDARY_SOURCES.find(source => source.country === country && source.region === region) || null;
}

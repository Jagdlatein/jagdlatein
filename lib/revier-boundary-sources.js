import { regionalSource } from './revier-regional-sources';
import { ZURICH } from './revier-zurich-catalogue';
// Versioned public dataset metadata. Keep older versions when a provider's
// dataset changes: saved boundaries must retain their original attribution.
import { KAERNTEN_SOURCE } from './revier-kaernten-catalogue';

const previousZurich = Object.freeze({
    id: 'ch-zh-jagdreviere-20240909', country: 'CH', region: 'ZH',
    title: 'Kanton Zürich · Jagdreviere (84.1)',
    url: 'https://geolion.zh.ch/geodatensatz/321',
    license: 'CC0 1.0',
    licenseUrl: 'https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_',
    termsUrl: 'https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_',
    datasetDate: '2024-09-09', attribution: 'Quelle: Kanton Zürich · Jagdreviere (84.1), CC0 1.0',
    description: 'Datierter Zürcher OGD-Datensatz mit Revier- und Schutzgebietsobjekten. Die vollständigen Geometrien werden geprüft und nicht vereinfacht. Rechtliche Aktualität und Jagdberechtigung sind damit nicht bestätigt.',
});

export const REVIER_BOUNDARY_SOURCES = Object.freeze([
  Object.freeze({
    id: ZURICH, country: 'CH', region: 'ZH', partial: true, area: 'Kanton Zürich',
    title: 'Kanton Zürich · Jagdreviere (84.1)',
    url: 'https://geolion.zh.ch/geodatensatz/321',
    license: 'OGD – freie Nutzung und Weitergabe',
    licenseUrl: 'https://opendata.swiss/de/terms-of-use#terms_open',
    termsUrl: 'https://opendata.swiss/de/terms-of-use#terms_open',
    datasetDate: '2026-12-03', attribution: 'Kanton Zürich · Jagdreviere (84.1)',
    description: '161 Reviere sind fünf Jagdbezirken zugeordnet. Nr. 181 bleibt ohne darstellbaren Umriss. Elf Objekte ohne Jagdbezirk dienen nur zur Orientierung. Das Datum gilt für den Gesamtbestand GIS-ZH 84. Der Kartendienst wird laufend abgerufen. Heutige Grenzen, Schutzstatus und Jagdrechte sind nicht bestätigt.',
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
  Object.freeze({
    id: 'de-ni-ammerland-jagdbezirke-20250619', country: 'DE', region: 'NI', partial: true,
    area: 'Landkreis Ammerland', title: 'Landkreis Ammerland · Jagdbezirke (Teilabdeckung)',
    url: 'https://numis.niedersachsen.de/trefferanzeige?docuuid=0c7a95e7-9e4a-4a53-b68b-57696fac94a6',
    license: 'Datenlizenz Deutschland – Zero – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0', termsUrl: 'https://www.govdata.de/dl-de/zero-2-0',
    datasetDate: '2025-06-19', dateLabel: 'Metadatenstand',
    attribution: 'Quelle: Landkreis Ammerland · Jagdbezirke, Datenlizenz Deutschland – Zero – Version 2.0',
    description: 'Teilabdeckung Niedersachsen: 128 veröffentlichte Jagdbezirksobjekte des Landkreises Ammerland. Der 19. Juni 2025 ist der Metadatenstand, kein bestätigtes Datum jeder Grenzlinie. Die Metadaten nennen den Massstab 1:50 000 und eine Digitalisierung aus TK50 und Liegenschaftskataster; daraus folgt keine grundstücks- oder metergenaue Abgrenzung. Ein Originalname enthält den Zusatz (NSG); Schutzgebietsregeln sind gesondert zu prüfen und werden weder als pauschales Jagdverbot noch als Jagderlaubnis ausgelegt. Nicht unterstützte Geometrien bleiben ohne Form. Keine vollständige Landesabdeckung und keine Bestätigung heutiger Rechtsgrenzen oder einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'de-rp-trier-jagdbezirke-20240716', country: 'DE', region: 'RP', partial: true,
    area: 'Stadt Trier', title: 'Stadt Trier · Jagdbezirke (Teilabdeckung)',
    url: 'https://www.geoportal.rlp.de/mapbender/php/mod_showMetadata.php?id=81585&languageCode=de&layout=tabs&resource=layer',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0', termsUrl: 'https://www.govdata.de/dl-de/by-2-0',
    datasetDate: '2024-07-16', dateLabel: 'Metadatenstand',
    attribution: '(c) Stadt Trier / dl-de/by2-0, www.trier.de',
    description: 'Teilabdeckung Rheinland-Pfalz: 28 veröffentlichte Jagdbezirksobjekte der Stadt Trier. Der 16. Juli 2024 ist die Aktualitätsangabe der Metadaten, kein rechtlicher Prüfstand jeder Grenze. Originalobjekte und Namen bleiben getrennt; nicht unterstützte Geometrien bleiben ohne Form. Nutzung und Weitergabe unter Datenlizenz Deutschland – Namensnennung – Version 2.0 mit Quellen-, Lizenz- und Änderungshinweis. Keine vollständige Landesabdeckung, keine metergenaue Grenzgarantie und keine Bestätigung heutiger Rechtsgrenzen oder einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'ch-sg-jagdreviere-20240819', country: 'CH', region: 'SG', partial: true,
    area: 'St. Gallen · datierte Archivebene', title: 'Kanton St.Gallen · Jagdreviere (Archivstand 2024)',
    url: 'https://metadata.geo.sg.ch/geo_records/33',
    license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    termsUrl: 'https://www.sg.ch/bauen/geoinformation/datenbezug/agb.html',
    datasetDate: '2024-08-19', dateLabel: 'Archivstand', attribution: '© Kanton St.Gallen · ANJF / AREG',
    description: 'Amtliches, datiertes Archiv mit 144 Jagdgebieten und 44 weiteren Objekten. Nichtjagdgebiete, Autobahnen, Wildasyle und die verschiedenen Schutzgebietskategorien behalten ihre genaue Originalbezeichnung und sind nicht als eigenes Jagdrevier übernehmbar. Quelle: Amt für Natur, Jagd und Fischerei sowie Amt für Raumentwicklung und Geoinformation. Lagegenauigkeit laut Quelle 10–25 m, Erhebungsmassstab 1:25 000. Das Produktprofil nennt 2016–2024; eine Geltung für heutige Pachtgrenzen ist nicht bestätigt. LV95 wurde mit PROJ und EPSG:1676 nach WGS84 umgerechnet; alle Punkte und Ringe bleiben erhalten, ohne Vereinfachung oder Reparatur. Die Operationsangabe von 1 m verbessert nicht die Genauigkeit der Quelldaten. Quellen-, Lizenz-, Umrechnungs- und spätere Änderungshinweise sind bei Weitergabe zu erhalten. Informative Darstellung ohne Rechtswirkung, Gewähr für Aktualität, Vollständigkeit oder Genauigkeit und ohne Bestätigung einer Jagdberechtigung.',
  }),
  Object.freeze({
    id: 'de-he-gross-gerau-jagdbezirke-20260914', country: 'DE', region: 'HE', partial: true,
    area: 'Kreis Groß-Gerau', title: 'Kreis Groß-Gerau · Jagdbezirke (Teilabdeckung)',
    url: 'https://www.geoportal.hessen.de/spatial-objects/872',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0', termsUrl: 'https://www.govdata.de/dl-de/by-2-0',
    datasetDate: '2026-09-14', dateLabel: 'Datenbestand',
    attribution: 'Quelle: Kreis Groß-Gerau · Jagdbezirke, dl-de/by-2-0',
    description: 'Teilabdeckung Hessen: 87 veröffentlichte Jagdbezirksobjekte des Kreises Groß-Gerau mit stabiler lokaler Objektkennung. Die Originaltypen «privater Eigenjagdbezirk» und «staatlicher Eigenjagdbezirk» bleiben erhalten; gleiche Namen oder Nummern werden nicht zusammengeführt. Datenbestand 14. September 2026, Einzeldatensatz-Angabe 23. Dezember 2023, Metadatenrevision 19. November 2026. Diese Angaben sind keine aktuelle rechtliche Grenzprüfung. Attribute werden auf öffentliche Revierkennungen und Typen reduziert; Kontaktverweise werden nicht übernommen. Der amtliche WFS liefert WGS84; alle übernommenen Punkte und Ringe bleiben unverändert, ohne Vereinfachung oder Reparatur. Nicht unterstützte Originalgeometrien bleiben ohne Form. Die Grenzfläche bestätigt nicht, dass jeder Teil bejagbar ist. Keine vollständige Hessen-Abdeckung, keine metergenaue Grenzgarantie und keine Bestätigung heutiger Rechtsgrenzen oder einer Jagdberechtigung. Quellen-, Lizenz- und Änderungshinweis bei Weitergabe erhalten.',
  }),
  Object.freeze({
    id: 'de-sn-chemnitz-jagdbezirke-20260917', country: 'DE', region: 'SN', partial: true,
    area: 'Stadt Chemnitz', title: 'Stadt Chemnitz · Jagdbezirksflächen (Teilabdeckung)',
    url: 'https://www-11.stadt-chemnitz.de/wss/service/MetaDoku/guest/Internet/HTML/Jagdgenossenschaften.html',
    license: 'Datenlizenz Deutschland – Namensnennung – Version 2.0',
    licenseUrl: 'https://www.govdata.de/dl-de/by-2-0', termsUrl: 'https://www.govdata.de/dl-de/by-2-0',
    datasetDate: '2026-09-17', dateLabel: 'Metadatenstand',
    attribution: 'Quelle: Stadt Chemnitz · Jagdgenossenschaften / Jagdbezirksflächen, dl-de/by-2-0',
    description: 'Teilabdeckung Sachsen: 20 veröffentlichte Gebietsobjekte der Stadt Chemnitz. 19 sind originale Jagdbezirksflächen, ohne gesondert codierte Unterkategorie. «Chemnitz Zentrum» bleibt eine getrennte Referenzfläche; ihre Revier- oder Schutzgebietsrolle ist nicht belegt und sie ist nicht als eigenes Revier übernehmbar. Der 17. September 2026 ist der Metadatenstand, keine neue rechtliche Grenzprüfung. Anbieterprojektion nach WGS84; alle Punkte und Ringe des Exports bleiben unverändert, ohne Vereinfachung oder Reparatur. Nicht unterstützte Geometrien bleiben ohne Form. OBJECTID gilt für diese datierte Veröffentlichung, nicht als dauerhaft garantierte Kennung. Keine vollständige Sachsen-Abdeckung, keine metergenaue Grenzgarantie, keine Bestätigung heutiger Rechtsgrenzen, der Bejagbarkeit jeder Teilfläche oder einer Jagdberechtigung. Quelle, Lizenz, Datensatzlink und Änderungshinweise bei Weitergabe erhalten.',
  }),
  Object.freeze({
    id: 'ch-be-wildraeume-20260101', country: 'CH', region: 'BE', partial: true,
    area: 'Bern · Wildbewirtschaftungsräume', title: 'Kanton Bern · Wildräume',
    url: 'https://www.agi.dij.be.ch/de/start/geoportal/geodaten/detail.html?code=WILDR&type=layer',
    license: 'Freie Nutzung mit Quellenangabe · Nutzungsbedingungen Kanton Bern',
    licenseUrl: 'https://geofiles.be.ch/internet/geo/geodaten/agi-dv-nutzungsbedingungen-de.pdf',
    termsUrl: 'https://geofiles.be.ch/internet/geo/geodaten/agi-dv-nutzungsbedingungen-de.pdf',
    datasetDate: '2026-01-01', dateLabel: 'Datenbestand',
    attribution: 'Wildräume des Kantons Bern © Jagdinspektorat des Kantons Bern',
    description: '17 amtliche Wildräume zur grossräumigen Wildbewirtschaftung im Patentkanton Bern. Diese Managementflächen sind keine privaten Pachtreviere; die Wildraumebene weist keine Schutzgebietsregeln aus. Überlagernde Schutzgebiete und örtliche Regeln bleiben gesondert zu prüfen. Keine Übernahme als eigenes Jagdrevier. Nachführung 1. Januar 2026, Publikation 8. Januar 2026. Eine nicht vollständig unterstützte Originalgeometrie bleibt ohne Form. Freie private und gewerbliche Nutzung nach den kantonalen Nutzungsbedingungen vom 20. Januar 2026, mit gut sichtbarem Quellenvermerk und Verknüpfung der Onlinekarte zu den Metadaten. Bei Weitergabe sind die Empfänger über diese Bedingungen zu informieren; Quellen-, Umrechnungs- und spätere Änderungshinweise erhalten. LV95 wurde mit PROJ und EPSG:1676 nach WGS84 umgerechnet; sämtliche Punkte und Ringe bleiben ohne Vereinfachung oder Reparatur erhalten. Die Operationsangabe von 1 m bestätigt nicht die Genauigkeit der Quelldaten. Keine Rechtswirkung, keine Garantie für Aktualität, Vollständigkeit oder Genauigkeit und keine Bestätigung einer Jagdberechtigung. Keine vollständige DACH-Abdeckung.',
  }),
]);

// K is selectable only; never a fifteenth automatic catalogue download.
export const REVIER_SELECTABLE_BOUNDARY_SOURCES = Object.freeze([...REVIER_BOUNDARY_SOURCES, KAERNTEN_SOURCE]);

export function getRevierBoundarySourceById(id) {
  if (id === previousZurich.id) return previousZurich;
  return typeof id === 'string' ? REVIER_BOUNDARY_SOURCES.find(source => source.id === id) || (id === KAERNTEN_SOURCE.id ? KAERNTEN_SOURCE : regionalSource(id)) : null;
}

export function getRevierBoundarySource(country, region) {
  return REVIER_SELECTABLE_BOUNDARY_SOURCES.find(source => source.country === country && source.region === region) || null;
}

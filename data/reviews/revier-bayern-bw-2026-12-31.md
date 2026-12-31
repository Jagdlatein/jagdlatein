# Mein Revier in Bayern und Baden-Württemberg

Geprüft am 31. Dezember 2026. Die Karten dienen der Orientierung. Keine landesweite Abdeckung und keine Prüfung von Jagdrechten oder heutigen Pachtgrenzen.

## Bayern

In der Revierauswahl führt «Bayern · Kreiskarten» zum Landkreis Cham und zu zwei externen Karten. «Landkreis Cham · Bayern» öffnet die Auswahl unmittelbar.

- 332 Objekte im Quellbestand. Ausgelassen wurden 15 Nachbarflächen ohne eigene gültige REV_ID und zwei ausdrücklich als unbekannt bezeichnete Geometrien (Arrach II und Eggersberg II).
- 315 nummerierte Reviere mit 329 Polygonteilen und vier Innenringen. Der Abgleich umfasst den GeoJSON- und den Shapefile-Export desselben Landkreises. Diese Formate sind keine unabhängigen amtlichen Bestätigungen.
- 17 Reviernummern mit flächigen Überschneidungen, einschliesslich der Prüfung gegen die Nachbarflächen. Sieben Umrisse scheitern an der strengeren Ringprüfung der App, davon drei bereits wegen Überschneidungen. Die Vereinigung der beiden Sperrlisten enthält 21 Nummern. Es wurde keine Linie verschoben.
- 294 direkt auswählbare Flächen. Die übrigen 21 haben keine übernehmbare Geometrie. Die separate Linienansicht zeigt die 315 Umrisse mit 218’979 Koordinatenpaaren und markiert die 21 in Orange. Nummern und vollständige Namen haben in beiden Ansichten Vorrang. «Berndorf» darf bei ausgeblendeten nicht verfügbaren Flächen nicht zu «Oberndorf» führen.
- REV_ID dient als lokale Kennung. Die Namen der 61 Eigenjagdreviere sind auf Nummer und EJR gekürzt. Keine Übernahme von Personenattributen.
- Der 8. September 2026 bezeichnet die Revision der Metadaten. Der GeoJSON-Download vom 31. Dezember meldete als HTTP-Änderungsdatum den 24. Juni 2025. Ein fachlicher Grenzstichtag ist daraus nicht ableitbar.

## Baden-Württemberg

Freiburg im Breisgau, Emmendingen, Waldshut, Rottweil, Schwarzwald-Baar-Kreis und Stadt Bruchsal sind über externe Karten erreichbar. Für die eigenständige Übernahme der Vektordaten war keine hinreichende Freigabe belegt. Die städtischen Karten von Freiburg und Bruchsal decken nicht ihre gesamte Umgebung ab. Öffentliche Aufrufe der Karten und der zugehörigen Dienste wurden getrennt geprüft. Sie belegen weder Aktualität noch vollständige mobile Darstellung.

Die separate FVA-Übersicht enthält Odenwald, nördlichen und südlichen Schwarzwald, Schönbuch und Allgäu. Die fünf Objekte sind Rotwildgebiete. Sämtliche sechs Ringe mit 5’436 Positionen sind ausschliesslich Orientierungslinien und lassen sich nicht als eigenes Revier übernehmen. Das Erstellungsdatum des Datensatzes ist der 24. Februar 2021.

## Eigene Grenzen

Im Kartenwerkzeug «Grenze» für ein eigenes Revier in BY oder BW steht neben KML und GeoJSON der lokale Shape-ZIP-Import bereit. Im Wildtierportal können Berechtigte laut Anleitung in der Ebene «Reviere (JAB)» ein einzelnes Revier auswählen und ausschliesslich die Auswahl exportieren.

ZIP32 bis 1 MiB, ein einzelner 2D-Polygon-Datensatz (SHP bis 256 KiB) und gleichnamige PRJ-Datei (bis 8 KiB), höchstens 8’192 Positionen. Unterstützt werden die geprüften WKT1-Definitionen für WGS 84, UTM 32N und 33N mit ETRS89 oder WGS 84 sowie die ESRI-Definition für Web Mercator. Es werden keine freien Projektionstexte ausgeführt. Nicht unterstützte Definitionen und unklare Geometrien werden abgewiesen. Die Prüfung gegen den gerundeten Kartenausschnitt bestätigt keine Zugehörigkeit zum Bundesland.

SHP und PRJ werden lokal ausgewertet. Die Datei und DBF-Attribute gehen nicht an einen Server. Der Import zeigt zunächst eine schematische Vorschau, die Übernahme ändert nur den Entwurf. Danach die Lage auf der Karte prüfen und bei Bedarf im Konto speichern. Es entsteht kein amtlicher Herkunftsnachweis.

Die Prüfung verwendete synthetische lokale Dateien mit unabhängigen Sollkoordinaten, manipulierte und abgebrochene Imports, isolierte Konten und echte Archivseiten. Kein eingeloggter Export aus dem Wildtierportal, kein Test auf einem physischen Gerät.

## Quellen und Bearbeitung

- [Jagdreviere – Landkreis Cham](https://data-lra-cha.opendata.arcgis.com/datasets/d973d1156a184d1facfedeabeb34b382_90), [Layer 90](https://gis.landkreis-cham.de/arcgis/rest/services/opendata/opendata_jagd_wald/FeatureServer/90), © Landkreis Cham et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Auswahl, Attributkürzung und Darstellung durch Jagdlatein. Zuordnung anhand der [Fachmetadaten](https://www.arcgis.com/sharing/rest/content/items/d973d1156a184d1facfedeabeb34b382/info/metadata/metadata.xml) und der Kreisverzeichnisse [DCAT-AP](https://data-lra-cha.opendata.arcgis.com/api/feed/dcat-ap/2.0.1.json) und [DCAT-US](https://data-lra-cha.opendata.arcgis.com/api/feed/dcat-us/1.1.json). Der übergeordnete [GovData-Eintrag](https://data.gov.de/suche/daten/jagdreviere-landkreis-cham5b30f) verwendet eine abweichende allgemeine Kategorie. Massgeblich für diesen Import sind die beiden konkreten Lizenzangaben des Anbieters zum Layer und seinen Downloads.
- [FVA, INSPIRE BW Schutzgebiete Rotwildgebiete](https://www.govdata.de/suche/daten/inspire-bw-schutzgebiete-rotwildgebiete) über den [öffentlichen INSPIRE-WFS](https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_INSP_BW_Schutzgebiete_Rotwildgebiete?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities). Datengrundlage: FVA, www.fva-bw.de · Datenquelle: FVA, www.fva-bw.de. [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0). Gebietsnamen extrahiert und Linien aus ETRS89 / UTM 32N in WGS 84 umgerechnet und auf sechs Nachkommastellen gerundet.
- [Anleitung für den Revierexport im Wildtierportal](https://www.wildtierportal-bw.de/filefly/api?action=download&path=%2Fbenutzerinfos%2Fbenutzerinfoexportreviergrenzen.pdf).
- [Landkreis Starnberg](https://www.lk-starnberg.de/?NavID=613.2204), [Landkreis Neustadt a.d. Waldnaab](https://www.neustadt.de/landratsamt/abteilungen-und-sachgebiete/digitalisierung/newgis/interaktive-karten/) mit [Datenstand 27.09.2018](https://www.arcgis.com/home/item.html?id=c90eb0521782415797912090def2bcb1). Die externen Karten-URLs stehen in [revier-south-maps.js](../../lib/revier-south-maps.js).

| Originaldownload | SHA-256 |
| --- | --- |
| Cham GeoJSON | `41fcbf48a3eee07002a1282abe27b3f6c204f28fb442aa3333dbe0abc262096c` |
| Cham SHP-ZIP | `496a1484ece8d8afbc8eb5b14aa1c5726edc24d3163ddfdf4bec2f88c8b6e7e5` |
| FVA GML | `c426d58d10d94b05472ca98f36ffb058226589000eed5994e4042c4c9396a91d` |

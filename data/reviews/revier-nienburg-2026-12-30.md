# Nienburg/Weser · Revierkarte vom 30. Dezember 2026

Unter **Deutschland → Niedersachsen → Landkreis Nienburg/Weser** sind 247 Umrisse direkt auf der Karte auswählbar. Die Suche zeigt die laufende Nummer aus dem Abruf und die Art des Jagdbezirks. «Gemeinschaftsjagd» markiert 165 Umrisse, «Eigenjagd» 82. «Region» stellt die Übersicht wieder her. Wer nur einen Umriss ansehen möchte, tippt in der Trefferliste auf «Karte». Erst die ausdrückliche Auswahl öffnet ein Revier. Die Vorschau speichert nichts.

**Teilabdeckung.** Der Abruf belegt keinen aktuellen Stand der Pachtgrenzen oder Jagdrechte. Die Nummern dienen zur Zuordnung innerhalb dieses Archivs. Die technischen Bearbeitungsdaten vom 15. August 2025 bis zum 16. November 2026 lassen offen, ob eine Grenze geändert wurde. Der 30. Dezember 2026 bezeichnet den Archivabruf.

## Welche Daten übernommen wurden

Der Kartendienst der Unteren Jagdbehörde des Landkreises liefert in Ebene 0 insgesamt 260 Objekte. Die Ebene 1 für Hegeringe blieb unberücksichtigt. Die Abfragen waren auf die Geometrie und vier Felder begrenzt. Aus `Jagdbezirk_Lfdnr` und `Jagdbezirksart` bildet Jagdlatein die Anzeige. `OBJECTID` und `last_edited_date` dienten der Kontrolle. Vier Objekte ohne laufende Nummer entfallen. Nur 33 der 256 laufenden Nummern stimmen mit der technischen Objekt-ID überein. Die Lücken bleiben erhalten.

| Art | Nummeriert | Ohne darstellbaren Umriss | Auswählbar |
| --- | ---: | ---: | ---: |
| Gemeinschaftlicher Jagdbezirk | 171 | 6 | 165 |
| Eigenjagdbezirk | 85 | 3 | 82 |
| Zusammen | 256 | 9 | 247 |

Bei den Nummern 10, 11, 24, 64, 76, 99, 129, 167 und 177 berühren sich Aussenringe verschiedener Teilflächen. Der bestehende Geometrieprüfer schliesst solche Formen aus. Das allein belegt keine Flächenüberschneidung. Diese Nummern bleiben in der Liste sichtbar und gesperrt. Keine Teilfläche wurde versetzt, verbunden oder entfernt, um die Prüfung zu bestehen.

## Abgleich und Bedienung

Die Ausgaben in WGS84 und ETRS89 / UTM 32N desselben Dienstes wurden separat gelesen. Die unabhängige Gegenrechnung verglich alle 112 093 Positionen der 260 Objekte einschliesslich Ringschluss und umgekehrter Reihenfolge. Sie prüft die Übertragung, keine zweite Vermessung. Der Vergleich der übernommenen Umrisse umfasst 234 Polygone und 13 MultiPolygone mit 276 Aussenringen, 15 Innenringen und insgesamt 108 541 Koordinatenpaaren. Das Archiv enthält drei nach laufender Nummer sortierte Seiten mit eigenen Prüfsummen. Die Grenzen bleiben in der Zahlendarstellung der App unverändert.

- Die Eingabe «1» bezeichnet genau die Nummer 1. «12» ist eine Lücke. Die Suche wählt weder die technische ID noch ein anderes Revier mit ähnlich lautendem privatem Namen als Ersatz.
- Bei der Vorschau nennt die Karte die Anzahl der hervorgehobenen Treffer. Die zwei Bezirksarten dürfen auf schmalen Bildschirmen umbrechen. Die Suche bleibt lokal.
- Prüfumfang umfasst Katalog, Auswahl, Kartenvorschau, Rückkehr zur Übersicht, Quellennachweis, KML und Sperren. Für Karte und Konto wurden Testdaten und lokale Ersatzdienste verwendet. Keine Prüfung am echten Gerät oder mit einem Nutzerstandort.

## Herkunft und Prüfbelege

- [Landkreis Nienburg/Weser, Untere Jagdbehörde und GIS-Büro, Kartendienst Jagd](https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer) und [Ebene 0 Jagdbezirke](https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer/0).
- [Katalogeintrag zum Dienst](https://geoportal.lk-ni.de/portal/sharing/rest/content/items/c10a0f8ccb1a41bc9ead615b36c0f931?f=json) und [NUMIS](https://numis.niedersachsen.de/trefferanzeige?docuuid=ca20f4e1-ce9e-469d-858e-28a9fadc04a7) führen die [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0). Zuordnung und Lizenz sind an der Karte verlinkt.
- [GeoJSON WGS84](https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer/0/query?where=1%3D1&outFields=OBJECTID%2CJagdbezirksart%2CJagdbezirk_Lfdnr%2Clast_edited_date&returnGeometry=true&orderByFields=OBJECTID+ASC&f=geojson&outSR=4326) vom 30.12.2026 um 14:00:55 MEZ, SHA-256 `0f8b2136af06c0d61716a43dda4fc10d9e34bb08e6b2a8b22fa59abc3414551b`.
- [Esri JSON EPSG 25832](https://geoportal.lk-ni.de/server/rest/services/opengov/Jagd/MapServer/0/query?where=1%3D1&outFields=OBJECTID%2CJagdbezirksart%2CJagdbezirk_Lfdnr%2Clast_edited_date&returnGeometry=true&orderByFields=OBJECTID+ASC&f=json&outSR=25832) vom 30.12.2026 um 14:00:56 MEZ, SHA-256 `1ae7b87a311eacaa16517e5eabec15294434abc74e0fe182ec8c8ef013858e32`.

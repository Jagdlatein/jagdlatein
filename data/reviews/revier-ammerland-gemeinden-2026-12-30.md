# Gemeindeauswahl für die Jagdbezirke im Landkreis Ammerland

Technische und redaktionelle Gegenprüfung vom 30. Dezember 2026. Die Karte nutzt weiterhin dieselbe Quelle in Niedersachsen mit denselben 128 Objektkennungen. Bei 124 Bezirken fehlt der vollständige Gemeindename im Bezirksnamen. Das eigene Gemeindeattribut des Landkreises ermöglicht jetzt die gezielte Suche.

## Bedienung

Bei leerer Suche im Landkreis Ammerland zeigt «Revier suchen» die sechs Gemeinden. Ein Tipp grenzt die Treffer ein und hebt die darstellbaren Umrisse auf der Karte hervor. Erst die Auswahl eines Bezirks übernimmt dessen Umriss. Die Vorschau allein ändert kein gespeichertes Revier. Der separate Import gruppiert dieselben Bezirke nach Gemeinde.

| Gemeinde | Im Dienst | Auf der Karte auswählbar |
| --- | ---: | ---: |
| Apen | 11 | 11 |
| Bad Zwischenahn | 23 | 21 |
| Edewecht | 16 | 16 |
| Rastede | 23 | 23 |
| Westerstede | 34 | 34 |
| Wiefelstede | 21 | 21 |
| Gesamt | 128 | 126 |

«Nr. 1» sucht die Nummer im amtlichen Namen, «Objekt 1» sucht die technische Kennung. Auch kombinierte Nummern wie «Nr. 10/11» bleiben erhalten. Eine private Benennung eines anderen Reviers darf weder Gemeinden umdeuten noch im Wetteraukreis eine zurückgehaltene Nummer wie 10_08 als auswählbare Ersatzfläche erscheinen lassen. Die Bezeichnung mit NSG bei Objekt 105 bleibt erhalten. Aus einer Bezeichnung folgt keine Aussage zu Nutzungsrechten oder Schutzvorschriften.

## Prüfumfang und Grenzen

- Der WFS meldete am Prüftag 128 Treffer. Im bestehenden Adapter wurden die Originalkennungen und zugehörigen Gemeindeangaben anhand der amtlichen Ausgabe geprüft. Der neue clientseitige Schlüssel ordnet nur diese Kennungen der zugehörigen Gemeinde zu. Die Reihenfolge der Antwort darf variieren. Kennung 0 ist gültig.
- Eine unabhängige Gegenprobe der GML-Ausgaben in EPSG 25832 und 4326 sowie des Original-GeoJSON bestätigte 128 Gemeindezuordnungen und beide Flächenattribute. 133 Polygone mit 133 Aussenringen und drei Innenringen umfassen 14’174 Positionen einschliesslich Ringschlüssen. Der Vergleich mit der UTM-Ausgabe bestätigt die Zuordnung und Reihenfolge der GeoJSON-Positionen. Der zweite GeoJSON-Abruf stimmte im SHA-256 mit dem [Nachweis vom 2. Dezember](dach-boundaries-2026-12-02.md) überein.
- Die Objekte 22 und 121 in Bad Zwischenahn haben sich berührende Teilpolygone und bleiben nach den Geometrieprüfungen der App gesperrt. Bei 127 tritt die Punktwiederholung nur in der gerundeten geografischen GML-Ausgabe auf. Das höher aufgelöste Original-GeoJSON entspricht dort der UTM-Geometrie und bleibt nutzbar. Keine Glättung, Ersatzgrenze oder Flächenverschmelzung.
- Der Datenstand vom 19. Juni 2025 und die Kartengrundlage im Massstab 1 zu 50’000 erlauben keine Zusage heutiger Pachtverhältnisse oder metergenauer Grenzen. Die verschiedenen Formate stammen aus derselben Erhebung. Die Prüfung erweitert die Auffindbarkeit im Landkreis und belegt keine flächendeckende Erfassung Niedersachsens.
- Automatisierte Prüfungen mit isolierten Kartennachbildungen prüfen unter anderem alle Originalnamen und Kennungen, die sechs Treffergruppen, zurückgehaltene Geometrien, das Verwerfen veralteter Aktionen sowie die Trennung von Vorschau und Übernahme.

## Quellen und Nutzung

- Landkreis Ammerland, [Datensatzbeschreibung](https://inspire.govconnect.de/services/bsp/org.21.a264226f-813c-472f-8ee5-b6bd5b642406/md/dataset/dataset1), [NUMIS-Datensatz](https://numis.niedersachsen.de/trefferanzeige?docuuid=237a0cf9-0f25-4ae7-9959-01a5bd2bf60f) und [Dienstprofil](https://numis.niedersachsen.de/trefferanzeige?docuuid=0c7a95e7-9e4a-4a53-b68b-57696fac94a6).
- [WFS des Landkreises](https://inspire.govconnect.de/ows/services/org.21.a264226f-813c-472f-8ee5-b6bd5b642406_wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities), Ebene ft1:Jagdbezirke, Zuordnung aus Gemeinde und Objektkennung. Abgleich der Ortsnamen mit [Stadt und Gemeinden](https://www.ammerland.de/Landkreis/Ammerland/Stadt-Gemeinden/index.php).
- [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0) erlaubt auch kommerzielle Nutzung und Bearbeitung.

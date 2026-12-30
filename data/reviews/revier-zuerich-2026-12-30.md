# Zürich · Jagdbezirke in «Mein Revier»

Geprüft am 30. Dezember 2026. Die Karte verwendet die Einzelobjekte der Ebene GIS-ZH 84.1 und die Bezirksangabe jedes Objekts. Ein Tipp auf den Jagdbezirk markiert die darstellbaren Reviere gemeinsam. Der Tipp verändert kein gespeichertes Revier. Die Suche unterscheidet «1» (Aesch) und «Jagdbezirk 1» (Amt).

| Jagdbezirk | Zugeordnet | Auf der Karte auswählbar |
| --- | ---: | ---: |
| Amt | 25 | 25 |
| Pfannenstiel | 19 | 19 |
| Oberland | 36 | 36 |
| Weinland | 39 | 38 |
| Unterland | 42 | 42 |
| Gesamt | 161 | 160 |

Die Nummer 181 (Adlikon Humlikon) bleibt als Suchtreffer ohne auswählbaren Umriss erhalten. Ein Innenring berührt den Aussenring. Die bestehende Geometrieprüfung verwirft diesen Umriss vollständig. Es wurde kein Ersatzpolygon konstruiert.

Die elf Nummern 259, 911, 913, 914, 915, 916, 917, 919, 920, 941 und 946 tragen den Bezirkscode 0 und ein leeres Bezirksfeld. Blaugrau zeigt diese Flächen ausschliesslich zur Orientierung. Daraus lässt sich für einzelne Objekte weder ein Schutzstatus noch eine Jagdberechtigung ableiten. Keine dieser elf Flächen lässt sich als neues Revier übernehmen.

## Stand und Prüfung

Der 3. Dezember 2026 gilt für den Gesamtbestand GIS-ZH 84. Die Geometrien werden weiterhin beim kantonalen Dienst abgerufen. Die Aktualität einzelner Grenzen und örtliche Jagdrechte sind unbestätigt. Bestehende Kopien behalten die bisherige Quellenkennung und den dort hinterlegten Stand. Eine historische Geometriefassung lässt sich aus dem laufenden Dienst allein nicht rekonstruieren.

- Bei der Kontrolle des WFS enthielten 172 eindeutige Objekte jeweils eine Nummer, einen Namen, einen Bezirkscode und einen Bezirksnamen sowie die Geometrie in WGS84. Der Katalog speichert die drei unabhängigen Angaben. Die Zuordnung Code zu Bezirksname wird beim Lesen separat validiert. Die generalisierte Ebene 84.2 dient ausschliesslich der Einordnung.
- 171 vollständige Geometrien mit 76 749 Koordinatenpaaren sind darstellbar. Der Abruf als GeoJSON umfasste 3 336 002 Bytes mit SHA-256 `5be419994768398afe9bd59e8674f0042321d5703e12f2ad1d88185259301dc0`. Das nach Reviernummer sortierte Register in kompakter JSON-Schreibweise hat SHA-256 `76e6807e6d3a08b76d87863e6955a0e7a3beb3935a3e9d8c51be54a0901b566f`. Die Prüfsummen dokumentieren den Abruf. Sie ersetzen keine laufende Prüfung.
- Änderungen der Objektmenge, Identität oder Bezirkszuordnung erfordern eine erneute Kontrolle. Über die Auswahl, die Kartendarstellung und den KML-Import dürfen ausgeschlossene Nummern keine neue amtliche Revierzuordnung erhalten.
- Für die mobile Auswahl wurden synthetische Positionen und ein simuliertes Kartenmodul eingesetzt. Es erfolgte kein Zugriff auf Geräte, Standort oder Kontodaten.

## Quellen und Nutzung

1. [Kanton Zürich · Jagdreviere (84.1)](https://geolion.zh.ch/geodatensatz/321) verzeichnet Zuständigkeit, Datenstand, Felder und die freie Nutzung und Weitergabe als OGD. Für die neue Fassung wird keine zusätzliche CC0-Widmung angenommen.
2. [Kantonaler WFS · Abfrage der vier Sachfelder und der Geometrie](https://maps.zh.ch/wfs/OGDZHWFS?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms%3Aogd-0084_giszhpub_jagdreviere_f&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A4326&OUTPUTFORMAT=application%2Fjson&COUNT=500&PROPERTYNAME=revnr%2Creviername%2Cjagdbeznr%2Cjagdbezirk%2Cgeometry) liefert die geprüften Nummern, Namen, Bezirke und Polygone. Die [Beschreibung des Schemas](https://maps.zh.ch/wfs/OGDZHWFS?SERVICE=WFS&VERSION=2.0.0&REQUEST=DescribeFeatureType&TYPENAMES=ms%3Aogd-0084_giszhpub_jagdreviere_f) enthält keinen gesonderten Änderungszeitpunkt der Einzelgrenze.
3. [Fischerei- und Jagdverwaltung · Jagdreviere](https://www.zh.ch/de/umwelt-tiere/tiere/jagd/jagdreviere.html) nennt 161 Reviere. Katalog und Dienst betreffen denselben kantonalen Bestand.
4. Die [kantonale Anleitung](https://maps.zh.ch/help/index.html) und die [offenen Nutzungsbedingungen von opendata.swiss](https://opendata.swiss/de/terms-of-use#terms_open) erläutern die kommerzielle Nutzung. Der Herausgeber bleibt in den Karteninformationen und bei der Übernahme sichtbar.

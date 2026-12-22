# Mein Revier · Wetterstunden und regionale Karten

Geprüft am 22. Dezember 2026. Die Karte dient der Orientierung. Aus den Linien folgen weder eine aktuelle Pachtgrenze noch eine Jagdberechtigung. Die drei zusätzlichen Ebenen schliessen die Lücken in Deutschland, Österreich und der Schweiz nur teilweise. Bestehende eigene Kopien werden nicht umgestellt.

## Bedienung

In der Fünftagesansicht führt eine gewählte Stunde direkt zurück in den bisherigen Kartenausschnitt. Datum und Uhrzeit gehören zur Windrose. Das Wettersymbol zeigt die Temperatur. Jeder Wechsel nutzt den vorhandenen Wetterbericht. Die Karte löst die UTC-Stunde nach einer Aktualisierung neu auf und zeigt keinen alten Messwert für einen neuen Ort. Wind bezeichnet die Herkunftsrichtung. Temperatur und Wind zwischen weiter auseinanderliegenden Prognosepunkten tragen ein Näherungszeichen und den Hinweis «geschätzt». Die gemeinsame Niederschlagszelle bezeichnet weiterhin eine Sechs-Stunden-Summe. Die Auswahl löst keine zusätzliche Standortfreigabe aus.

Regionen mit mehreren Datensätzen sind nach Landkreis oder Pachtperiode getrennt. Die Karte lädt die gewählte Ebene in einzeln geprüften Teilen. Nur der vollständige, kontogebundene Datensatz lässt sich auswählen. Eine neue Kopie bleibt bis zum Speichern ein Entwurf. Im Grenzimport für ein bestehendes Revier gibt es weiterhin eine Vorschau.

## Geprüfte Bestände

| Gebiet | Objekte | Als Revier wählbar | Andere Flächen | Ohne darstellbare Geometrie | Gezeigte Koordinatenpaare |
| --- | ---: | ---: | ---: | ---: | ---: |
| Landkreis Diepholz | 318 | 312 | 0 | 6 | 74 408 |
| Burgenland | 484 | 424 | 1 | 59 | 389 569 |
| Aargau 2027–2034 | 176 | 174 | 2 | 0 | 114 272 |
| Gesamt | 978 | 910 | 3 | 65 | 578 249 |

Die Summe zählt auswählbare Flächen in den drei Datenständen. Eine Zahl heutiger Pachtverhältnisse oder zusätzlicher, geografisch einmaliger Reviere lässt sich daraus nicht ableiten. Die nicht verarbeitbaren Formen bleiben im Verzeichnis gekennzeichnet. Es wurden keine Ersatzumrisse geschätzt. Die Seiten in data/geodata/regional-v1 enthalten nur Kennung, Anzeigename, Flächentyp und Geometrie oder null. Das Verzeichnis lib/revier-regional-index.json dokumentiert Reihenfolge, gesperrte Kennungen, Abrufzeiten, Seitenlängen, SHA-256, Zahl der Formen und Koordinatenpaare. Die bisherige Sammelabfrage bleibt unverändert begrenzt.

## Deutschland

Quelle Landkreis Diepholz · Jagdreviere, bearbeitet, [Datenlizenz Deutschland – Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0). Der [Dienst des Landkreises](https://geo.diepholz.de/arcgis/rest/services/Download/Jagdreviere_Download_AGO/MapServer?f=pjson) lieferte die Ebenen 1 und 2 mit 133 und 185 Objekten am 22. Dezember 2026 in WGS84 als GeoJSON. Die Anzeigenamen verwenden die Reviernummer und, soweit vorhanden, den Hegering. Keine dauerhafte Objektidentität über mehrere Datenstände angenommen. Die Ebene 0 «Forstreviere» ist in dieser Auswahl nicht enthalten. Der Metadatenstand 23. April 2025 und die Kartengrundlage DTK25 ergeben keine metergenaue Grenzauskunft. Siehe [NUMIS-Eintrag 1](https://numis.niedersachsen.de/trefferanzeige?docuuid=cbdabb7c-f31d-4991-b884-2a4ecea1e61d) und [NUMIS-Eintrag 2](https://numis.niedersachsen.de/trefferanzeige?docuuid=b1200f21-7a20-4c03-a9aa-cf8c4a7359f1).

## Österreich

[Land Burgenland · Jagdgebiete 2021](https://www.burgenland.at/service/open-government-data/bestandsliste/detail/jagdgebiete-2021-burgenland/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), bearbeitet. Die Feststellung von 2021 umfasst 338 Genossenschaftsjagden, 145 Eigenjagden und die Referenzfläche Apetlon Nr. 187 mit der Angabe «Jagdrecht nicht anwendbar». Übernommen wurden Gemeinde, Art, Objektkennung und die unterstützten Umrisse. Umrechnung von EPSG 31259 über die inverse Operation 18009, EPSG 9910 mit [BEV GIS-Grid 2021](https://cdn.proj.org/at_bev_README.txt) unter CC BY 4.0 und EPSG 1149 nach WGS84. Diese Umrechnung begründet keine Katastergenauigkeit. Das [Katalogdatum](https://www.data.gv.at/datasets/94fb1257-178f-48cb-a759-84a446c2cf13) und das Abrufdatum des Archivs ändern das Feststellungsjahr nicht.

## Schweiz

Daten des Kantons Aargau · [AGIS](https://www.ag.ch/geoportal/rest/services/w_jagdreviere/MapServer/0) nach [Nutzungsbedingungen](https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1), Ziffer 5. Der Kartendienst liefert bereits die [neue Pachtperiode](https://www.ag.ch/de/themen/landwirtschaft-tiere/wild-wassertiere/jagd/neuverpachtung-jagdreviere). Laut [Dokumentation des Datensatzes 241](https://www.ag.ch/geoportal/geodatenshop/Datendokumentation?Datensatzelement=241) gilt dieser Stand erst ab 1. Januar 2027. Die 174 Reviernummern wurden mit der Pachtliste verglichen. Bei Nr. 69 bleibt der AGIS-Name «Wessenberg» erhalten, die Liste schreibt «Wesseberg». Die Schonreviere Klingnauer Stausee und Flachsee sind getrennt und gesperrt.

Für 2019–2026 enthält das separat geprüfte Archiv vom 2. Dezember 2026 alle 180 früheren Originalformen, davon 178 Reviere und zwei Schonreviere. Anzahl, Kennungen und Formen sind an dieselbe alte Quelle gebunden. Ein ungültiges Archiv darf keine automatische Übernahme der neuen Pachtperiode auslösen.

## Prüfumfang

Lokale Tests prüfen Stundenwahl, Rückkehr zur Karte, Aktualität und Schätzkennzeichnung sowie Auswahl per Kartenumriss, Suche, Herkunft, Import und Ausgabe. Sie nutzen echte Kartendaten und isolierte Konten und Netzwerkantworten. Kein Test an einem physischen Telefon und keine amtliche Vermessungsprüfung.

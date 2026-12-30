# Revierkarte und regionale Suche

Geprüft am 30. Dezember 2026. Die neuen Umrisse decken einen Teil von Nordrhein-Westfalen ab. Die Kartenansicht belegt weder eine Jagdberechtigung noch den aktuellen Verlauf einer Pachtgrenze.

## Auswahl im Hochsauerlandkreis

In der Revierauswahl stehen Wesel und der Hochsauerlandkreis getrennt. Beim Wechsel lädt die Karte nur den gewählten Katalog. Im Hochsauerlandkreis führt eine Reviernummer wie A0-01 zum zugehörigen Umriss. Beim Antippen einer auswählbaren Fläche wird eine vorhandene eindeutige Kopie geöffnet oder ein eigener Entwurf angelegt. Für eine dauerhafte Änderung im Konto bleibt bewusstes Speichern erforderlich.

Die Datei vom 1. November 2026 enthält 575 verschiedene Nummern, 596 Ringe und 340’018 Koordinatenpaare. Die Karte enthält 568 Umrisse mit zusammen 335’399 Koordinatenpaaren. Sieben Nummern bleiben mit Hinweis in der Liste und können nicht als Grenze übernommen werden.

| Reviernummern | Grund für die Sperre im bestehenden Geometrieprüfer |
| --- | --- |
| M1-12, M5-26 | Mindestens eine Fläche ist leer oder für die Vorschau zu klein. |
| M4-18, M5-13, M5-27 | Wiederholte oder sich berührende Eckpunkte |
| M6-40, M6-49 | Nicht unterstützte Überschneidung oder Berührung zwischen Ringen oder Teilflächen |

## Verarbeitung und Kontrolle

Der Import übernimmt ausschliesslich das Feld NUMMER und die öffentlichen Flächen. Die Nummer dient als Name und Kennung innerhalb dieses Datenstands. Die Shape-Datei in ETRS89 / UTM 32N wurde mit PROJ nach WGS84 in der Reihenfolge Länge und Breite umgerechnet. Verwendet wurden die inverse UTM-Abbildung, EPSG 1149 und der Achsentausch. Die darstellbaren Ringe bleiben vollständig und in ihrer ursprünglichen Punktfolge erhalten. Die Prüfung umfasste einen Rückvergleich mit dem Original und eine separate Auslesung der binären Geometrie. Die anderen Angebote des Kreises wurden nicht mit der Shape-Datei vermischt. Die Prüfschritte ersetzen keine unabhängige Vermessung.

Das Originalarchiv hat den SHA-256-Wert `223e584d88090fa38ddd1b5846c553cb00bc7813392d9bd8a5e25dc240833153`. Alle neun Kartenteile haben eigene Prüfsummen. Erst der vollständige und zum Konto gehörende Satz ist auswählbar. Die Sondergrenze von 575 Objekten gilt allein für diese Ausgabe. Die übrigen Kataloge und Grössenlimits bleiben erhalten.

## Reviersuche

Die Suche bleibt lokal im gewählten Katalog. Sie berücksichtigt getrennt die Bezirksnummer, die Objektkennung, den amtlichen Namen und den Namen einer eindeutig zugeordneten eigenen Kopie. Umlaute, ausgeschriebene Umlaute und verschiedene Wortreihenfolgen führen zum Originaleintrag. Gleichnamige Teilflächen bleiben getrennt. Die Suche umfasst keine reinen Referenzflächen. Ohne verfügbare amtliche Revierliste führt die Auswahl direkt zur eigenen Einrichtung. Auch die bestehende Dateiprüfung der Berner Wildräume bleibt auf Windows durch festgelegte Zeilenenden reproduzierbar.

## Quellen und Lizenz

Land NRW - Hochsauerlandkreis (2026) · Abruf 30.12.2026 · bearbeitet, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0).

- [Hochsauerlandkreis, Jagdreviere](https://www.hochsauerlandkreis.de/hochsauerlandkreis/offene-daten/jagdreviere) mit Projektion und [Shape-Original](https://gis.hochsauerlandkreis.de/webdaten/OpenData/INSPIRE/HSK-Jagdreviere_EPSG25832_SHAPE.zip). Die beiliegende Datei Metadaten_Nutzungsbedingungen.txt nennt den Datenstand und die verlangte Quellenangabe.
- [Datensatz im GDI-DE-Register](https://registry.gdi-de.org/id/de.nw/HSK_Jagdreviere) mit Anbieter und Nutzungsbedingungen. [GovData](https://data.gov.de/suche/daten/hochsauerlandkreis-jagdreviere84c44) ordnet die Shape-Ausgabe dem Kreis zu. Die Katalogdaten sind keine neue Datierung der einzelnen Umrisse.

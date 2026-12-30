# Mein Revier · Vorarlberg · 30. Dezember 2026

## Auswahl und Vorschau

Die Suche unterscheidet die Bezeichnung im Originalnamen von der Kennung einer einzelnen Kartenfläche. Für die beiden Tosters-Einträge führen 4.3 und 5.3 zu den Objekten 457 und 50. Wer 43 eingibt, sucht das Objekt 43. «Objekt 311», «Kennung 311» und «reviere.311» suchen dieselbe technische Kennung. Stehen Kennung und vollständiger Name zusammen, müssen beide zur selben Zeile gehören. Nummernteile aus verschiedenen Feldern werden nicht zusammengefügt.

Die Tasten EJ und GJ zeigen alle darstellbaren Umrisse mit dem jeweiligen Namenspräfix. Sie lösen keine Übernahme aus. In den Suchergebnissen, der Kartenvorschau und beim Import bleibt die Kennung sichtbar. Gleichnamige Teilflächen kann man einzeln ansehen, auch wenn die kleinere in der gemeinsamen Übersicht kaum zu erkennen ist.

- EJ Unterdiedams umfasst im Abzug die beiden getrennten Objekte 311 und 314.
- GJ Nenzing III (Gurtis-Mittelberg) steht bei den Objekten 118 und 132.

Erst die ausdrückliche Wahl öffnet eine Fläche als Revier. Bei Änderung von Kennung, Name, Typ oder Status zwischen Liste und Detail muss die Liste neu geladen werden. Die Anzeige ändert keine gespeicherten Namen oder vorhandenen Grenzen.

## Prüfung des vorhandenen Bestands

Der am 2. Dezember 2026 gesicherte Abzug enthält 503 Kartenobjekte mit 501 unterschiedlichen Namen. Er belegt keine Anzahl selbständiger Reviere. Die aktuelle technische Prüfung der unveränderten Geometrien ergab folgende Ergebnisse.

| Originalpräfix | Objekte | Darstellbar | Ohne Umriss |
|---|---:|---:|---:|
| EJ | 318 | 317 | 1 |
| GJ | 185 | 181 | 4 |

Die Objekte 6, 22, 213 und 255 überschreiten die unterstützte Positionszahl. Objekt 300 besteht die Topologieprüfung nicht. Alle fünf bleiben gesperrt. Die übrigen 498 wurden für Karte und Import mit dem Abzug verglichen. Der ältere technische Prüfstand von 407 darstellbaren Objekten ist auf den heutigen Parser nicht übertragbar. Bereits vor der Suchanpassung konnte dieser die 91 weiteren Geometrien mit exakten Punktwiederholungen unverändert verarbeiten.

Die Offlineprüfung umfasste 6’504 Suchfälle. Der Namensvergleich verwendet den früheren Status als feste Testeingabe. Darstellbarkeit und Import wurden separat mit dem aktuellen Parser geprüft. Bei der Auswahlprüfung mit simulierter Karte stimmten die hervorgehobenen Originalgeometrien für beide Gruppen und alle vier gleichnamigen Einzelobjekte überein. Eine geänderte Detailantwort konnte nicht übernommen werden. Ergänzende Regressionen mit erfundenen Testdaten liegen in `scripts/test-revier-vorarlberg-lookup-dec30.cjs` und `scripts/test-revier-vorarlberg-selection-dec30.cjs`.

## Herkunft und Grenzen

© Land Vorarlberg · [Jagdreviere, VoGIS](https://vogis.cnv.at/geonetwork/srv/ger/catalog.search#/metadata/bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Datensatzrevision vom 20. April 2026. Teilabdeckung. Die Darstellung übernimmt `art_neu` sowie die technische Kennung aus `reviere.<id>`. Weder die Beständigkeit der Kennungen über Revisionen hinweg noch heutige Rechtsgrenzen oder eine Jagdberechtigung sind bestätigt.

[Dokumentation des vorhandenen Abzugs](./revier-aargau-vorarlberg-2026-12-02.md). SHA-256 der Originaldatei `564ed688e60ebb49890b2c2506b979f1e4a0640d083e0cca359b488b2b15789a`. Keine neue Datenquelle, keine Veränderung der Geometrien, keine Geräteprüfung und kein Standortabruf.

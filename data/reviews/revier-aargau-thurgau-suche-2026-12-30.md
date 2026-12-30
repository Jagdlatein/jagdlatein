# Mein Revier · Aargau und Thurgau · 30. Dezember 2026

## Revier auf der Karte finden

Die Suche vergleicht Nummern als vollständige Zeichenfolge. Wer Nr. 71 tippt, soll weder 171 noch eine gleichnamige eigene Kopie einer anderen Nummer erhalten. Bei Name und Nummer müssen beide Angaben zum selben Objekt gehören. Ein vollständiger Name wie Wil hat Vorrang vor Namen mit derselben Buchstabenfolge. Die Eingabe bleibt auf dem Gerät.

Im Aargau zeigt die Suche die Pachtperiode. In der Fassung 2027–2034 fehlen die früheren Nummern 71, 82, 191 und 210. Bei einer solchen Nummer kann man mit einem Tipp dieselbe Nummer in 2019–2026 nachschlagen. Erst dann lädt diese Ebene. Die Suche bleibt offen. Ein Revier wird nur auf ausdrückliche Wahl geöffnet. Das gilt auch für die Kartenvorschau. Es gibt keine automatische Zuweisung eines Nachfolgereviers.

Nr. 69 bezeichnet im älteren Archiv Hottwil, im neuen Wessenberg. Wer im neuen Stand die abweichende Schreibweise Wesseberg aus der Pachtliste eingibt, erhält einen Hinweis auf den Kartennamen. Gleichnamige Kopien werden im Menü anhand der Periode unterschieden. Der gespeicherte Name bleibt erhalten.

## Flächen und Herkunft

- [Daten des Kantons Aargau](https://www.ag.ch/geoportal/geodatenshop/Datendokumentation?Datensatzelement=241) nach den [Nutzungsbedingungen AGIS](https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1). Vorhandene Bestände [2019–2026](./revier-aargau-vorarlberg-2026-12-02.md) mit 178 sowie [2027–2034](./revier-regional-weather-2026-12-22.md) mit 174 Revierobjekten. Jeweils zusätzlich die beiden Schonreviere Klingnauer Stausee (301) und Flachsee (900). Diese sind auf der Karte als solche sichtbar. Nummern und Namen dürfen keine fremde Revierkopie auswählen. Die Herkunftsprüfung weist sie ebenso wie erfundene Nummern bei Übernahme und Weitergabe als eigenes Revier zurück.
- [Kanton Thurgau, Jagd- und Fischereiverwaltung · Jagdreviere](https://data.tg.ch/explore/dataset/jagdreviere/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adressfreie Teilebene. Der 6. Januar 2026 bezeichnet den Metadatenstand. Die Nummer aus dem Feld `irnummer` behält führende Nullen. Beim Import muss der Detailabruf zur gewählten Zeile passen. Bei abweichender Nummer, Bezeichnung, Art oder Verfügbarkeit wird die Liste verworfen. Eine neue Auswahl ist erforderlich.

Keine neuen Geometrien, keine Änderung an Datenständen, Quellenvermerken, Verträgen oder gespeicherten Daten. Der technische Vergleich bestätigt weder die heutigen Grenzen noch eine Jagdberechtigung.

## Prüfungen

Die beiden Tests `scripts/test-revier-ag-tg-lookup-dec30.cjs` und `scripts/test-revier-ag-tg-selection-dec30.cjs` prüfen Originalnamen und Nummern, private Testnamen, Periodenwechsel, alte Schaltflächen, Kartenvorschau, die Trennung von Schonrevieren und Revierkopien sowie den Import mit simulierten Thurgauer Antworten. Im bestehenden Importtest trägt die Testantwort jetzt wie die echte Detailantwort den Status der Zeile.

Eine getrennte Offlineprüfung verwendete die beiden Aargauer Archive und 85 Objekte eines früheren Thurgauer Abrufs. 2’688 Suchfälle wurden verglichen. An 4’871 Innenpunkten war der jeweilige Treffer eindeutig. An 123’433 gemeinsamen Eckpunkten und 123’322 gemeinsamen Segmentmitten fehlte keine der dort erwarteten Flächen. An 22 Aargauer Ecken lagen weitere Treffer vor. Die Mehrfachauswahl bleibt erhalten. Die Stichprobe zählt keine heute verfügbaren Thurgauer Reviere. Keine Geräteprüfung und kein Standortabruf.

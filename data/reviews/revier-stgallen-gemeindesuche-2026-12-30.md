# St. Gallen nach Gemeinde suchen und einzelne Reviere vorab ansehen

Geprüft am 30. Dezember 2026. Die Erweiterung betrifft die Suche und die Vorschau. Der Grenzstand bleibt der 19. August 2024. Weder ein neuer Vermessungsstand noch eine aktuelle Pachtperiode werden daraus abgeleitet.

## Was sich auf der Karte ändert

- In der St. Galler Revierauswahl zeigt jeder Treffer seine amtliche Reviernummer und die im Archiv genannten Gemeinden. «Pfäfers» oder «Pfaefers» findet elf Jagdgebiete, darunter Valens mit Nr. 56. «Steinach» findet die Nummern 7 und 9. «Wil» findet nur 138 und 139. «Au 41» ergibt keinen Treffer, denn Nr. 41 gehört laut Archiv zu Wartau.
- Die Eingabetaste zeigt die darstellbaren Treffer einer eingegrenzten Suche auf der Karte. Bei leerer Suche, während einer laufenden Zeicheneingabe oder ohne darstellbare Treffer übernimmt sie kein Revier.
- In den Revierlisten für die Schweiz, Österreich und Deutschland zeigt «Karte» neben einem Ergebnis den ausgewählten Originalumriss in Gold. Die Nachbarn bleiben sichtbar, soweit sie im Ausschnitt liegen. Die Schaltfläche mit dem Namen öffnet das Revier wie bisher. Einzelvorschau und Suche speichern nichts. Auch wenn mehrere eigene Kopien die direkte Übernahme ausschliessen, kann die Originalgrenze angesehen werden.
- Die Vorschau verwendet die vorhandenen geladenen Daten und den vorhandenen Kartenhintergrund. Es gibt keine neue Standortabfrage, keine zusätzliche Ortssuche und keinen Versand des eingegebenen Texts oder eigener Reviernamen an den Kartenanbieter.

In der reinen Gebietsvorschau für Bern, Zug und Freiburg erläutert die Legende die blaugrauen Orientierungsflächen. Den Farbhinweis für auswählbare türkisfarbene Reviere blendet sie dort aus. Ein älterer Berner Test suchte die Legende über «Gelb», obwohl die Vorschau keine eigene Revierauswahl enthält. Er prüft nun ausdrücklich die sichtbare Bedeutung und den Ausschluss fremder Farbcodes bei SVG und Google. Die bisherigen Prüfungen der Originalflächen und des Übernahmeschutzes bleiben bestehen.

## Datenumfang und Prüfung

Das bestehende Archiv `Jagdreviere_JR_shp.zip` stimmt mit dem [ursprünglichen Nachweis](st-gallen-boundaries-2026-12-02.md) überein. SHA-256 des Archivs ist `09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d`. Der Abgleich von R_NR, R_NAME und R_KAT mit dem bestehenden Katalog umfasst alle 188 Objekte. Die 44 anderen Objekte verbleiben ausserhalb der Auswahl eigener Jagdreviere.

Die Zuordnung beruht ausschliesslich auf GEMEINDE für die 144 Jagdgebiete. Zwei getrennte Auslesungen der UTF-8-DBF mit direkter Feldprojektion und pyshp ergeben denselben Inhalt. Ihre Übereinstimmung prüft die Übertragung aus einer gemeinsamen Originalquelle. Die nach numerischer R_NR geordnete Zuordnung als kompaktes UTF-8-JSON hat SHA-256 `752d5eb4181f22461be05e17c8830c92b8304380eb1a331b9be00dac03533830`.

Es gibt 70 unterschiedliche Feldinhalte. Aufteilung nur an Kommas ergibt 74 verschiedene Gemeindebezeichnungen und 150 Zuordnungen. Fünf Gebiete nennen mehrere Gemeinden. Bindestriche bleiben erhalten.

| Reviernummer | Angabe im Archiv |
| --- | --- |
| 7 | Mörschwil, Tübach, Steinach |
| 9 | Berg, Steinach |
| 13 | Thal, Rheineck |
| 139 | Wil, Zuzwil |
| 152 | Untereggen, Goldach |

Die Angaben belegen keine flächendeckende Aufnahme aller heutigen Gemeinden. Kein Umriss wurde aus Gemeindegrenzen abgeleitet, zugeschnitten oder verändert. Das Produktprofil nennt 2016–2024. Die ursprüngliche Lagegenauigkeit beträgt laut Datenbeschreibung 10–25 m. Die Abbildung dient der Orientierung ohne Rechtswirkung, Gewähr für Aktualität oder Bestätigung einer Jagdberechtigung.

Die automatisierten Prüfungen nutzen das lokale Originalarchiv, künstliche Konten und lokale Nachbildungen für HTTP, Kartenanbieter und Gerätefunktionen. Unter anderem prüfen sie alle 144 Namen und Nummern, alle Gemeindegruppen, die Kartenrückkehr nach Einzelvorschau, die Abgrenzung privater Kopien, die Zurückweisung veralteter Aktionen und die Suche bei mehrdeutigen Teiltreffern. Es handelt sich um keine Prüfung auf einem echten Endgerät.

## Quellen und Bearbeitung

© Kanton St.Gallen · Amt für Natur, Jagd und Fischerei (ANJF) / Amt für Raumentwicklung und Geoinformation (AREG). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bearbeitung durch Jagdlatein für Anzeige und Suche nach Reviernummer und Gemeinde.

- [Amtliches Datenangebot Jagdreviere](https://daten.sg.ch/api/explore/v2.1/catalog/datasets/jagdreviere) mit Downloadverweis, Rechtehinweis und Lizenz. Der Katalogzeitstempel ist kein neuer Stand der Grenzdaten.
- [Kantonale Datenbeschreibung](https://services.geo.sg.ch/wss/service/metadaten/guest/datenbeschreibung/ANJF_JR_Datenbeschreibung.pdf) für Massstab, Lagegenauigkeit und Bedeutung der Felder. [Produktprofil SG00020](https://metadata.geo.sg.ch/produkte/20) zum ursprünglichen Zeitraum.
- [Nutzungsbedingungen des Datenportals](https://daten.sg.ch/terms/terms-and-conditions/), die im Archiv enthaltenen Bestimmungen sowie [Lizenztext](https://creativecommons.org/licenses/by/4.0/legalcode.de). Lizenz, Urhebervermerk, bearbeitete Zuordnung und zeitliche Grenzen sind in der Auswahl nachlesbar.

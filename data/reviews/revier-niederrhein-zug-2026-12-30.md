# Mein Revier · Niederrhein und Zug

Die Karte zeigt datierte Ausschnitte aus vier amtlichen Verzeichnissen. Der Abruf vom 30. Dezember 2026 bestätigt weder heutige Pachtgrenzen noch die Berechtigung zur Jagd. Die Flächen decken Nordrhein-Westfalen und die Schweiz nur teilweise ab.

## Was lässt sich auswählen?

| Gebiet | Verzeichnis | Wählbar | Nur Orientierung | Ohne Umriss |
| --- | ---: | ---: | ---: | ---: |
| Stadt Krefeld | 24 | 21 | 0 | 3 |
| Kreis Kleve | 295 | 293 | 1 | 1 |
| Kreis Viersen | 138 | 133 | 5 | 0 |
| Kanton Zug | 6 | 0 | 6 | 0 |

Die drei Niederrhein-Kataloge nutzen die Originalnummer als sichtbaren Namen. 16 Nummern kommen in Krefeld und Viersen vor. Beim Wechseln und Teilen unterscheidet die Oberfläche gleichnamige eigene Reviere durch den Herkunftsort. Gespeicherte Namen und Kennungen bleiben gleich. Datenquelle und Objektkennung bestimmen zusammen die Herkunft.

Die Klever Kennung 214 und die Viersener Kennungen 1636, 1853, 1854, 2065 und 4465 enthalten in der Originalnummer oder Bezeichnung Hinweise auf einen Nachbarkreis. Jagdlatein zeigt sie vorsorglich nur zur Orientierung. Diese Zuordnung ist eine Darstellungsentscheidung. Sie besagt nichts über den genauen Grenzverlauf. Vier Objekte bestehen die konservative Ring- und Teilflächenprüfung der App nicht. Die Kennungen 3538, 3856 und 5870 in Krefeld sowie 190 in Kleve bleiben ohne Umriss gesperrt. Es wurde keine Geometrie nachgezeichnet.

Zug hat Patentjagd. Die sechs Jagdbezirke dienen der jährlichen Jagdplanung. Sie lassen sich antippen und einordnen. Sie sind keine Pachtreviere. Eine Übernahme als amtliches Revier ist gesperrt. Die Ebene enthält keine Aussage über Schutzgebietsregeln. Die Erfassung aller sechs Objekte ist auf den 12. März 2008 datiert. Die Metadaten vom 27. Februar 2015 und der spätere Abruf ändern diesen Stand nicht.

## Technischer Abgleich

Die deutschen OGC-Sammlungen liefern CRS84 mit Länge vor Breite. Übernommen wurden Objektkennung, Bezirksnummer und unterstützte Geometrie. Keine Pächterangaben oder Kontaktdaten. Die WFS-Abfrage diente der Kontrolle der Anzahl und der Bezeichnungen. Sie ist ein zweiter Zugriffsweg auf denselben Datenbestand. Alle 146 296 dargestellten Positionen der drei deutschen Sammlungen blieben erhalten.

Die Zuger WFS-Auswahl umfasst t_id, jagdbezirk, erfassungsdatum und geometry. Alle 6 736 Positionen aus LV95 wurden nach WGS84 umgerechnet und gegen die zweite Ausgabe des kantonalen Dienstes verglichen. Die numerische Übereinstimmung ist keine Genauigkeitsgarantie für den Verlauf im Gelände.

Die vier Verzeichnisse sind getrennt paginiert und auf den vollständigen Abruf im jeweiligen Konto beschränkt. Die Tests verankern die geprüften Seiten mit SHA-256, zählen die Rollen, kontrollieren die Übernahme einschliesslich KML und simulieren den Kartenbetrieb. Die Prüfungen ersetzen keine Messung vor Ort.

## Originalquellen und Nutzung

- [Stadt Krefeld](https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=d46d39f2-4e5c-4d82-b53b-809d596009bc) · [Objektsammlung](https://gdi-api.krzn.de/skre_jagdbezirke/collections/jagdbezirke?f=json). Publikation 14.09.2026, Metadaten 20.11.2026.
- [Kreis Kleve](https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=99d51357-e9b4-4e41-bfee-8658297e5fa7) · [Objektsammlung](https://gdi-api.krzn.de/kkle_jagdbezirke/collections/jagdbezirke?f=json). Publikation 08.01.2025, Metadaten 12.02.2026. Die Erfassung ist teils nicht grundstücksscharf.
- [Kreis Viersen](https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=db128521-8cfa-4638-b95d-3fdac43a6efa) · [Objektsammlung](https://gdi-api.krzn.de/kvie_jagdbezirke/collections/jagdbezirke?f=json). Erstellung 18.11.2024, Metadaten 28.07.2026.
- Die drei deutschen Kataloge nennen die [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0). Der Hochsauerlandkreis hat gesonderte Bedingungen.
- Quelle: GIS Kanton Zug · [Nutzungsbedingungen](https://zg.ch/de/planen-bauen/geoinformation/geoinformationen-nutzen/nutzungsbedingungen) · [Metadaten und Zweck](https://ckan.opendata.swiss/api/3/action/package_show?id=jagdbezirke) · [WFS-Originalobjekte](https://services.geo.zg.ch/ows/jagdbezirke?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=zg_jagdbezirk&PROPERTYNAME=t_id,jagdbezirk,erfassungsdatum,geometry&SRSNAME=EPSG:2056). Der Quellenvermerk bleibt auf der Karte sichtbar.
- [Kanton Zug zur Jagd](https://zg.ch/de/natur-umwelt-tiere/arten-und-lebensraeume/jagen) und [BAFU zu den Jagdsystemen](https://www.bafu.admin.ch/de/jagd) ordnen die Patentjagd ein.

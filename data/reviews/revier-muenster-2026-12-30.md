# Münster · Umrisse zur Orientierung

Geprüft und abgerufen am 30. Dezember 2026. **86 von 90 Umrissen** aus der städtischen Ebene jagd01 sind in «Mein Revier» sichtbar. Der fachliche Grenzstand ist unbekannt. Die Ansicht bestätigt kein Jagdrecht. Alle Umrisse sind für die Übernahme als persönliches Revier gesperrt.

## Bedienung

Unter Nordrhein-Westfalen die Option «Stadt Münster · Orientierung» wählen. «Umriss suchen» zeigt die drei Bezeichnungen der Stadt. Ein Tipp auf die Art hebt die passenden Umrisse hervor. Die Suche akzeptiert beispielsweise W_2, W2 und W 2. Mit «Region» kehrt die Karte zur Übersicht zurück. Teilen sich mehrere Flächen eine Stelle, bleiben alle Treffer zur Ansicht verfügbar, auch wenn nur einer hervorgehoben ist.

| Angabe der Stadt | Umrisse in der Karte | Positionen mit Ringschluss |
| --- | ---: | ---: |
| Eigenjagd | 45 | 19 664 |
| Jagd | 14 | 10 011 |
| Jagd-Bogen | 27 | 19 960 |

Die Stadt beschreibt Jagdbögen als Teilgebiete. Die App ordnet sie keinem übergeordneten Jagdbezirk zu. «Jagd» bleibt die Originalbezeichnung der Umrissklasse. Die separate Ebene jagd02 stellt Nutzungsarten dar und wurde nicht übernommen. Aus den Kürzeln werden weder Eigentümer noch Gemeinden abgeleitet.

## Nicht dargestellte Umrisse

- O_30 steht für zwei verschiedene Geometrien. Ein Umriss enthält zudem eine Selbstberührung. Beide bleiben ausgeblendet.
- O_7 überschneidet sich mit dem grösseren Umriss O_30. Die Abgrenzung ist ungeklärt.
- Bei W_25 unterschreitet ein Innenring die technische Mindestgrösse der App. Er wurde nicht entfernt. Der gesamte Umriss bleibt ausgeblendet.

In der unabhängigen Flächenprüfung der städtischen Ausgabe in EPSG 25832 blieben auch unter den gezeigten Umrissen kleine Überlagerungen. Darauf weist die Karte hin. Keine Fläche wurde geglättet, korrigiert oder mit einer anderen verschmolzen.

## Gegenprüfung

Die selektive WFS-Anfrage forderte ausschliesslich Kürzel, Art und Geometrie an. Die Ausgabe um 15:49 MEZ umfasste 90 Objekte und 89 verschiedene Kürzel. Der zusätzliche Vergleich von GeoJSON und GML derselben Quelle erfasste 91 Polygone, 92 Ringe und 53 959 Positionen. Die Achsenfolge wurde beim Vergleich berücksichtigt, die GML-Koordinaten sind auf sechs Nachkommastellen angegeben. Beide Ausgaben haben dieselbe Punktfolge innerhalb dieser Rundung.

Bei einer früheren Vorprüfung war die GeoJSON-Datei fünf Bytes kürzer. Die Ursache ist offen. Mehrere aktuelle Abrufe einschliesslich eines unabhängigen Abrufs bestätigten die unten genannte Version. Nur diese Version wurde verarbeitet. Der Einzelvergleich bestätigte für alle 86 dargestellten Umrisse die Typen, Kürzel und die vollständige ursprüngliche Folge von 49 635 Koordinatenpaaren. Alle Dateiprüfsummen sind SHA-256.

| Datei | Bytes | Prüfsumme |
| --- | ---: | --- |
| Geprüfte WFS-Ausgabe | 2 320 892 | `b79ca3c1b6ea154945f336ee51afcfda763be216970d8848af9271a5dee5559a` |
| Archivseite 0 | 1 105 470 | `923f5328d3873dffccb8c10ff82e4b459b9a33c0cded3bc20f1052d2033bb4cc` |
| Archivseite 1 | 795 246 | `1c56d20c33fb5752abd0fffffa45099811ba95bb856d833f6ff0a08ddcdfa382` |

Die lokalen Tests prüfen die zwei gebundenen Seiten, die Vorschau in SVG und mit einem Google-Karten-Double, den gemeinsamen Grenzpunkt dreier Flächen, die Quellenangabe und die Sperren für Konto, Import und KML. Kein Test mit echtem Konto, Standort oder Mobilgerät.

## Quellen und Weitergabe

Stadt Münster · [Jagdbezirke der Stadt Münster](https://opendata.stadt-muenster.de/dataset/jagdbezirke-der-stadt-m%C3%BCnster) · [Datenlizenz Deutschland – Namensnennung – Version 2.0 (dl-de/by-2-0)](https://www.govdata.de/dl-de/by-2-0). Daten geändert durch Jagdlatein. Teilmenge, Sortierung, Beschriftung aus Kürzel und Art, Suchgruppen und Aufbereitung in zwei Archivseiten.

- [WFS der Stadt, Umrisse jagd01](https://geo.stadt-muenster.de/mapserv/jagdbezirke_serv?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=jagd01&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A4326&OUTPUTFORMAT=jagd01GEOJSON&COUNT=500&PROPERTYNAME=k%C3%BCrzel%2Cjagdart%2CmsGeometry) und [Feldschema](https://geo.stadt-muenster.de/mapserv/jagdbezirke_serv?SERVICE=WFS&VERSION=2.0.0&REQUEST=DescribeFeatureType&TYPENAME=jagd01).
- [Städtische WFS-Ressource](https://opendata.stadt-muenster.de/dataset/jagdbezirke-der-stadt-m%C3%BCnster/resource/f21ff2c4-30c4-414e-a422-2f0478cf0b54), [GovData](https://data.gov.de/suche/daten/jagdbezirke-der-stadt-munster) und [DCAT](https://www.govdata.de/ckan/dataset/jagdbezirke-der-stadt-munster.ttl). Der 14. Oktober 2026 bezeichnet die Änderung der WFS-Ressource, der 15. Oktober die Änderung des Katalogeintrags. Beide Daten lassen den Stand der einzelnen Grenzen offen.

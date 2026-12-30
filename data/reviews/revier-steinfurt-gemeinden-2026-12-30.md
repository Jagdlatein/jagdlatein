# Mein Revier · Kreis Steinfurt und Gemeindeauswahl

## Was die Karte zeigt

Für den Kreis Steinfurt in Nordrhein-Westfalen sind **412 Umrisse in 24 Gemeinden** anwählbar. Der Dienst enthält 449 Objekte. 14 haben keine Reviernummer und fehlen daher in der Liste. Von 435 eindeutig nummerierten Bezirken sind 23 nur als Suchtreffer verfügbar. Für diese gibt es keine Übernahme, keine ersatzweise Darstellung eines Nachbarbezirks und keine Freigabe über das Importmenü.

Der 30. Dezember 2026 ist der Stand der **Metadaten** und der Abruf dieser Ausgabe. Ein fachlicher Stichtag für die einzelnen Grenzen ist nicht belegt. Weder die Karte noch ein Export bestätigen heutige Pachtgrenzen, Jagdrechte oder Schutzgebietsregeln. Teilabdeckung von Nordrhein-Westfalen.

## Finden und vergleichen

In der Reviersuche lassen sich die zu einer Gemeinde gehörenden Bezirke mit einem Tipp gemeinsam auf der Karte anzeigen. Das gilt auch für die 74 im St. Galler Archiv vom 19. August 2024 genannten Gemeinden. Die Zahl neben einer Gemeinde nennt die darstellbaren Umrisse. Die Auswahl zeigt die vollständigen zugeordneten Jagdgebiete, einschliesslich gemeindeübergreifender Flächen. Sie ersetzt keine Gemeindegrenze. Zum Übernehmen ist weiterhin die Auswahl eines Reviers nötig. Die Vorschau speichert nichts und sendet keine Suchbegriffe an den Kartenanbieter.

Im Kreis Steinfurt bleiben die beiden Teile einer Reviernummer und die führenden Nullen erhalten. Die Suche nach «01-001», «01001» und «1-1» führt zum gleichen Objekt. Gemeinden mit mehreren Zuordnungen bleiben einzeln auffindbar. Die 57 Mehrfachangaben stammen aus dem Feld Gemeinde. Private Namen verändern die amtliche Zuordnung nicht. In St. Gallen bleibt eine persönliche Kopie mit numerischem Namen in der Liste sichtbar. Bei einer vollständigen Reviernummer hebt die Karte nur den passenden Bezirk hervor. Das gilt auch bei «Nr. 41.» mit abschliessendem Punkt. Die Liste behält bei reinen Ziffern weitere Teiltreffer.

## Datenverarbeitung und Gegenprüfung am 30. Dezember 2026

Der Katalogeintrag trägt die Änderungszeit 07:00:34 UTC. Im kurzen Vorschautext steht abweichend «Satzungen». Titel, Beschreibung, Dienstadresse und verknüpfte Ebene 4 bezeichnen übereinstimmend die Jagdbezirke des Kreises. Die Untere Jagdbehörde beschreibt die gemeinsame Erarbeitung der grafischen Grenzen mit den Jagdgenossenschaften und Jagdausübungsberechtigten.

Ausser der Geometrie wurden nur OBJECTID, Gemeinde und Revier_Nr abgefragt. Die technische OBJECTID diente dem Abgleich. Jagdlatein nutzt die Reviernummer als Textkennung, verbindet sie mit dem amtlichen Gemeindefeld und sortiert die Auswahl nach dieser Nummer. Der Abruf der verwendeten WGS84-Ausgabe erfolgte am 30. Dezember 2026 um 12:09:11 UTC. Die App speichert vier auf Vollständigkeit und Integrität geprüfte Teile. Keine Glättung oder eigenmächtige Reparatur.

Eine unabhängige technische Kontrolle beider Ausgaben verglich 136 403 Positionen mit Ringschluss. Die Laufrichtung jedes Rings ist zwischen Esri und GeoJSON umgekehrt. Die grösste Abweichung nach der Kontrollumrechnung lag unter 10⁻⁹ Grad je Achse. Beide Ausgaben stammen aus demselben Dienst. Das ist keine zweite Vermessung oder Angabe zur Genauigkeit im Gelände.

Zehn nummerierte Objekte enthielten Eigenkontakte, sechs weitere Berührungen zwischen Ringen. Bei sieben weiteren scheitert die Prüfung sehr kleiner Flächen. Gesperrt sind 01-010, 02-021, 03-005, 03-007, 04-007, 05-011, 05-020, 06-021, 07-024, 07-026, 11-023, 11-024, 13-020, 13-024, 14-020, 14-023, 16-005, 17-032, 18-022, 19-031, 19-038, 23-024, 24-024. Kontakte unterschiedlicher Reviere wurden dadurch nicht ausgeschlossen. Die Auswahl bei Mehrfachtreffern bleibt erhalten.

Die Gegenprüfung verglich alle 435 Namen und Nummern sowie 125 248 Positionen der übernommenen Umrisse mit der amtlichen GeoJSON-Ausgabe. Alle 414 Aussenringe und 25 Innenringe stimmen in der Zahlendarstellung der App. Die Tests prüfen auch den Umgang mit alten Suchaktionen, die Beschriftung, gesperrte Umrisse und den KML-Rundlauf mit Herkunft. Lokale Konto-, Netzwerk- und Kartenattrappen, keine echten Standort- oder Gerätezugriffe.

## Quellen und Nachweise

- [Kreis Steinfurt · Jagdbezirke](https://gis.kreis-steinfurt.de/arcgis14/rest/services/OpenData/OpenData_Umwelt/MapServer/4) · [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) · Daten geändert durch Jagdlatein. Auswahl der Einträge, aufbereitete Beschriftung und Aufteilung in Seiten.
- [Kreis Steinfurt, Untere Jagdbehörde](https://www.kreis-steinfurt.de/kv_steinfurt/Kreisverwaltung/%C3%84mter/Amt%20f%C3%BCr%20Bev%C3%B6lkerungsschutz/%C3%96ffentliche%20Sicherheit%20und%20Ordnung/Jagdwesen/Jagdbezirke/) zur Herkunft der Grenzen. [Öffentlicher Katalogeintrag](https://kreis-steinfurt.maps.arcgis.com/sharing/rest/content/items/414ca7b4f0464d73b1922b1e1218a5b7?f=json) für Lizenz, Metadaten und Verweis auf den Dienst.
- [GeoJSON, EPSG 4326](https://gis.kreis-steinfurt.de/arcgis14/rest/services/OpenData/OpenData_Umwelt/MapServer/4/query?where=1%3D1&outFields=OBJECTID%2CGemeinde%2CRevier_Nr&returnGeometry=true&orderByFields=OBJECTID+ASC&f=geojson&outSR=4326) mit SHA-256 `d67cab25d5c02be60172df7c222a72a5ef04caa9aebbf1917c8763da755f7478`.
- [Kontrollausgabe, EPSG 25832](https://gis.kreis-steinfurt.de/arcgis14/rest/services/OpenData/OpenData_Umwelt/MapServer/4/query?where=1%3D1&outFields=OBJECTID%2CGemeinde%2CRevier_Nr&returnGeometry=true&orderByFields=OBJECTID+ASC&f=json&outSR=25832) mit SHA-256 `72fea532eb27729b45dd79711e0799b9ba119ba5211ad0e9dbb9d395110c68ca`.
- [Kanton St.Gallen · ANJF / AREG](https://metadata.geo.sg.ch/geo_records/33), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Gemeindefeld des unveränderten [bestehenden Archivs](revier-stgallen-gemeindesuche-2026-12-30.md) für die neuen Schaltflächen gruppiert.

# Reviergrenzen: Lebenszeit der Auswahl

Technische Prüfung am 28. November 2026. Die Änderung betrifft ausschliesslich die bestehende Auswahl amtlicher Grenzdaten.

`MeinRevier` übergibt seine aktuelle Konto-/Routen-Lebenszeit an `RevierBoundaryPicker`. Der Picker prüft sowohl die ursprünglich übergebene als auch die neueste Elternfunktion. Nach Navigation, Abmeldung oder einer ersetzten Elternansicht starten aufbewahrte Schaltflächen dadurch keinen neuen Abruf und übernehmen keine alte Vorschau. Fehlerhafte Elternfunktionen werden wie eine beendete Ansicht behandelt.

Die Prüfung erfolgt auch unmittelbar nach den Antwort-Headern, bevor JSON gelesen wird, sowie erneut nach dem Lesen. Bestehende Mounted-, Origin-, Ticket-, Auswahl- und Abortgrenzen bleiben erhalten. Der optionale Standardwert erhält die bisherige Bedienung ausserhalb dieses Elternkontexts. Quelle, Polygonprüfung, Importbestätigung, Speicherformat, KML-Sichtbarkeit und Grenzdatenstand bleiben unverändert.

Sieben zusätzliche Regressionen verwenden echte ReactDOM-Effekte und StrictMode in isoliertem JSDOM. Sie prüfen manuelle Abrufe, einmalige Übernahme, Navigation vor einem Klick, Navigation vor dem JSON-Lesen, Navigation während des Lesens, aufbewahrte Vorschauknöpfe, ersetzte Elternfunktionen sowie Unmount/Fehler. Die bisherigen 17 Boundarytests wurden nicht verändert. Zusammen mit den passenden Hauptansichttests bestehen 47 Prüfungen ohne übersprungene Fälle; ein unabhängiger Reviewer hat sie erneut ausgeführt und den Produktdiff geprüft.

Keine Nutzer-, Wetter- oder Behördenabfrage wurde von diesen Tests ausgelöst. Diese technische Prüfung ist keine visuelle Geräteprüfung und keine Bestätigung amtlicher Grenzaktualität.

## Weitere amtliche Quellen: Forschungsstand

Luzern wurde als möglicher weiterer Adapter untersucht. Die Originalmetadaten nennen 126 Flächen mit Datenstand 3. Oktober 2024 und unterscheiden Reviere von Banngebieten. Der vollständige Geometrieabruf wurde separat mit Anzahl und ID-Liste abgeglichen. Die kommerziell erlaubte Open-By-Nutzung verlangt eine erhaltene sichtbare Quellenangabe und Weitergabe der Bedingungen. Der aktuelle Geometriekern kann jedoch nur elf der 122 Revierflächen unverändert übernehmen. Deshalb ist daraus noch keine neue Gebietsabdeckung freigegeben; es werden weder Grenzen vereinfacht noch Punkt-/CPU-Grenzen pauschal erhöht. Die zugehörigen Rohdaten-, Lizenz- und Prüfnachweise liegen ausserhalb des Repositories im Chatworkspace.

## Ergänzende Originalquellen

- [Luzern: amtliche Metadaten Jagdreviere](https://www.geo.lu.ch/metadaten/geoportal?metauid=JAGDREVX_DS&version=1) – Root und unabhängiger Rechercheur lasen Datenstand, Objektarten und Nutzungskategorie; Aktualisierung der Metadatenseite ist kein neuer Geometriestand.
- [Luzern: Nutzungsbedingungen](https://geoportal.lu.ch/Nutzungsbedingungen) – kommerzielle Nutzung, Quellenangabe und Weitergabe; keine Rechtswirkung der Geodaten. Keine daraus abgeleitete Jagdberechtigung.

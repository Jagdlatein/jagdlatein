# Reviergrenzen: eigene Skizze direkt auf der Karte

Prüfung vom 1. Dezember 2026. Eigenständige Erweiterung von Jagdlatein; kein Code, keine Grenzdaten und keine Markenmaterialien einer anderen App übernommen.

## Bedienung und Geltungsbereich

- «Eigene Grenze zeichnen» öffnet den Zeichenmodus auf der vorhandenen Karte. Eckpunkte werden durch bewusstes Antippen oder «Punkt in Kartenmitte» gesetzt. Verschieben und Zoomen bleiben möglich; ein Ziehen oder Zweifingergesten setzen keine Eckpunkte.
- Rückgängig und Abbrechen bleiben lokal. Höchstens 128 eingegebene Eckpunkte; allein ein erforderlicher exakter Ringschluss wird ergänzt. Keine Reparatur, Vereinfachung, automatische Grenzsuche oder Übernahme aus einem Reviernamen.
- Die neue Fläche ist eine eigene einfache Gebietsskizze, keine amtliche Grenze oder Jagdberechtigung. Beim Ersetzen einer vorhandenen komplexen Fläche wird ausdrücklich auf den Verlust ihrer Innenlöcher und getrennten Teilflächen hingewiesen.
- «Grenze zur Vorschau» verwendet die bestehende kontrollierte Importvorschau. Diese steht vor weiteren Import-/Quellenwerkzeugen, erhält den Fokus und beginnt oben im bestehenden Panel. Erst ausdrückliche Übernahme ersetzt die Grenze im Entwurf; «Im Konto speichern» bleibt ein weiterer bewusster Schritt.
- Einrichtungen, Sichtungen und nicht importierte Einträge bleiben erhalten. Eine bestehende amtliche Herkunft wird bei Grenzersatz entsprechend dem bisherigen Importverfahren als bearbeitet bewahrt. Neue eigene Skizzen erhalten keine erfundene amtliche Quellenkennung.
- Das SVG-Overlay bleibt lokal, folgt dem tatsächlich gemessenen Zeichenbereich, nimmt keine Zeigerereignisse entgegen und lässt den unteren Google-Markenbereich frei. Die Skizzenpunkte werden nicht als neue SDK-Features an Google übergeben.

## Lebenszeit und Datenschutz

Zeichenaktionen prüfen Konto/Revier/Region/Raw-URL-Ursprung, Mounted-Zustand, aktuelle Skizzen- und Punktlistenidentität, Sperren sowie beim Hinzufügen die aktuelle Kamera. Disabled-/externe-Panel-Rundreisen machen alte Skizzen unbrauchbar. Alte Start-, Punkt-, Undo-, Cancel- und Vorschauaktionen dürfen neue Zeichnungen nicht verändern. Pending-Vorschauen sind ein einzelner laufender Vorgang; Annahme, Ablehnung und Fehler prüfen den passenden Vorgang vor Fortsetzung. Alte Marker-/Panelaktionen verwerfen keine laufende Zeichnung.

Zeichnen und Vorschau lösen keine zusätzliche Speicherung, Provider-, Standort-, Wetter- oder Ortssuchanfrage aus. Nach ausdrücklicher Grenzübernahme lädt der bestehende Karten-Ursprungswechsel die sechs bekannten Kataloge erneut über eigene begrenzte GET-Endpunkte; keine privaten Namen, Kommentare oder Koordinaten gehören in diese Anfragen. Die vorhandenen GPS-, Quellen- und Zugangsschutzregeln bleiben erhalten.

## St. Gallen

Bei fehlender eigener SG-Grenze bietet die Karte einen direkten, bewusst anzuklickenden Link auf die amtliche Jagdkarte. Ausschliesslich die geprüfte feste Registry-Adresse; kein ergänzter Reviername, Standort oder vermeintlicher Valens-Mittelpunkt.

Keine SG-Geometrie hinzugefügt, keine zusätzliche amtliche Abdeckung behauptet. Die erneute Prüfung der OGD-Angabe und der mitgelieferten Nutzungsbedingungen hat den dokumentierten konkreten Lizenzwiderspruch für kommerzielle Weitergabe und KML nicht eindeutig aufgelöst. Eine Freigabeanfrage wurde ausserhalb des Repos vorbereitet, aber nicht versendet. Alte Metadaten-/Archivdaten sind keine neue Bestätigung aktueller Pachtgrenzen.

## Prüfung

680 unterschiedliche Tests in 39 Dateien bestanden, ohne übersprungene oder abgebrochene Fälle. Darin 11 neue Helper- und 20 neue echte DOM-/SDK-Double-Fälle. Historische Tests wurden nicht verändert. Überlappende Vorläufe werden nicht addiert.

Die neuen Prüfungen umfassen dichte eigene unveränderliche Koordinatenlisten, Bounds/Quoten/ungültige Flächen, Originalreihenfolge, SVG-Tap/Drag/Pinch, Google-Platzierung, Undo/Abbruch, Pending/Doppelklick/Ablehnung/Fehler, Konto/Revier/Raw-URL/Unmount/Sperren, kontrollierte Elternvorschau mit Fokus, erhaltene private Einträge/Quellen und den direkten SG-Link. Zwei unabhängige statische Produktprüfungen ohne offene schwerwiegende Befunde. Keine echte Browser-/Geräteprüfung, keine echten Konten-, Provider- oder GPS-Anfragen.

## Originalnachweise und weitere Einordnung

- St. Gallen, konkreter Datensatz: https://daten.sg.ch/api/explore/v2.1/catalog/datasets/jagdreviere
- St. Gallen, Datensatzbedingungen: https://daten.sg.ch/terms/terms-and-conditions/
- St. Gallen, Geometadaten: https://metadata.geo.sg.ch/geo_records/33
- St. Gallen, elektronisch veröffentlichte Geodatenbedingungen: https://www.sg.ch/bauen/geoinformation/datenbezug/agb.html
- St. Gallen, amtliche Jagdkarte: https://www.geoportal.ch/ktsg/map/537?y=2741051.60&x=1255906.40&scale=10000&rotation=0

Bestehende Quellenprofile, Originalgeometrien, Daten-/Fachprüfdaten, API-Budgets, Kontoschema und KML-Regeln bleiben unverändert. Diese Bedienprüfung ist keine vollständige fachliche Zertifizierung der Plattform.

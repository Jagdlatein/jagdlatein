# Freiburg und die Einrichtung eines eigenen Reviers

Geprüft am 30. Dezember 2026. In der Regionsauswahl zeigt «Freiburg · Wildsektoren» 100 von 103 Flächen. Antippen öffnet die Sektornummer und die Einordnung. Die Legende kann eine Nummer auf der Karte zentrieren. Die Sektoren dienen der Orientierung. Sie begründen keine Revierpacht, belegen keine Jagdberechtigung und zeigen keine Schutzgebietsregeln.

## Grenzen der Darstellung

- Der Kanton führt vierstellige Nummern. Die führende Null bleibt auch im technischen Schlüssel erhalten. Kein Sektor steht für die Übernahme als eigene Reviergrenze zur Verfügung.
- 0907 bleibt wegen der Mindestfläche der Vorschau ohne Linie. Bei 1108 und 1603 unterstützt die Karte die Ring- oder Teilflächentopologie nicht. Die drei Nummern bleiben im Katalog. Keine Ersatzgeometrie, keine Verbindung getrennter Flächen.
- Der kantonale Dienst bildet Kurven bei 0805, 0906 und 1301 in der WGS84-Ausgabe durch Linienzüge ab. Der Abruf in LV95 liefert für diese drei Umrisse eine andere Anzahl Zwischenpunkte. Der 14. Dezember 2026 bezeichnet die Änderung des Portaleintrags. Eine neue Vermessung ist damit nicht nachgewiesen.
- Für Aargau nennt der Kartenwegweiser nun beide bereits verfügbaren Fassungen 2019–2026 und 2027–2034. Die Auswahl und die Herkunft früher gespeicherter Revierkopien bleiben erhalten.

## Technischer Vergleich

Die Originalausgabe GeoJSON in WGS84 vom 30. Dezember 2026 hat SHA-256 `5a0be13234239e5f123aa4427fafbd14ab6209d9779a008d65086a770b7aa251`. Alle 103 Sektoren mit 109 Ringen und 81 616 Punkten stimmen mit der ESRI-JSON-Ausgabe in WGS84 bei umgekehrter Laufrichtung der Ringe überein. Der separate Abruf mit Kreisbögen bestätigt die drei Kurvenfälle. Die verschiedenen Ausgaben desselben Diensts sind technische Gegenproben. Sie sind keine zweite Vermessung.

Jagdlatein behält die Nummer sowie die vom kantonalen Dienst gelieferten darstellbaren Linien mit 79 765 Punkten. Es gibt drei einzeln geprüfte Archivteile. Erst nach vollständigem Empfang im selben Kontokontext darf die Karte erscheinen. Die Prüfung deckt den SVG-Modus, einen simulierten Google-Kartendienst, die normale Revierkarte, die Vorschau, die Quellenzeile, den Regionswechsel und eine abweichende Kontokennung ab. Kein GPS-Abruf oder Gerätetest.

## Eigene Reviere

«Eigenes Revier einrichten» steht bei der Suche vor den Treffern. Die Wahl eines Kantons oder Bundeslands kann das leere Formular nach dem tatsächlichen Seitenwechsel vorbelegen. Land und Region bleiben editierbar. Wer Felder selbst bearbeitet oder leert, behält die Eingabe. Es gibt keine automatische Speicherung und keinen Eintrag der vorgeschlagenen Region in die URL. Die bisherigen Prüfungen für Kontowechsel, die Grenze von zehn Revieren und fehlgeschlagene Navigation bleiben bestehen.

## Amtliche Grundlagen

- [BAFU · Jagdsysteme](https://www.bafu.admin.ch/de/jagd) ordnet Freiburg den Patentkantonen zu. Die [kantonalen Jagdinformationen](https://www.fr.ch/sport-et-loisirs/sport-de-loisirs/informations-et-periodes-de-chasse) verwenden unter «Permis B» die vierstelligen Sektornummern. Die Ebene enthält keine Übertragung dieser örtlichen Vorschriften.
- © Staat Freiburg, Amt für Wald und Natur. [Katalogeintrag mit Quellenpflicht](https://maps.fr.ch/portal/sharing/rest/content/items/665eabf7c037426ab4ccf1caa454d242?f=json), [französische Fassung](https://maps.fr.ch/portal/sharing/rest/content/items/ef0cb4e17b9b4b24a5d0eb43da3ba7d0?f=json), [OGD und kommerzielle Weiternutzung](https://www.fr.ch/de/find/geoa/news/das-geoportal-des-staates-freiburg-fuer-frei-zugaengliche-oeffentliche-geodaten). Das Portal selbst nennt den [Link zur Kartenebene](https://maps.fr.ch/?portalitems=ef0cb4e17b9b4b24a5d0eb43da3ba7d0&theme=noTheme).
- [GeoJSON WGS84](https://maps.fr.ch/ags/rest/services/OpenData/Secteurs_de_faune/FeatureServer/0/query?where=1%3D1&outFields=OBJECTID%2CNUMMER&returnGeometry=true&outSR=4326&orderByFields=OBJECTID&f=geojson), [ESRI JSON WGS84](https://maps.fr.ch/ags/rest/services/OpenData/Secteurs_de_faune/FeatureServer/0/query?where=1%3D1&outFields=OBJECTID%2CNUMMER&returnGeometry=true&outSR=4326&orderByFields=OBJECTID&f=json), [LV95](https://maps.fr.ch/ags/rest/services/OpenData/Secteurs_de_faune/FeatureServer/0/query?where=1%3D1&outFields=OBJECTID%2CNUMMER&returnGeometry=true&outSR=2056&orderByFields=OBJECTID&f=json) und [Geometrien mit Kurven](https://maps.fr.ch/ags/rest/services/OpenData/Secteurs_de_faune/FeatureServer/0/query?where=1%3D1&outFields=OBJECTID%2CNUMMER&returnGeometry=true&outSR=2056&orderByFields=OBJECTID&returnTrueCurves=true&f=json). Aus diesen kantonalen Ausgaben stammen die Geometrien, Nummern und der Vergleich der Kurven.
- [Aargau · Neuverpachtung 2027–2034](https://www.ag.ch/de/medien/medienmitteilungen?mm=neuverpachtung-der-jagdreviere-fuer-die-pachtperiode-20272034-5b419fe9-bf6e-450d-868b-2d224b966949_de) und [AGIS · Jagdreviere](https://www.ag.ch/geoportal/geodatenshop/Datendokumentation?Datensatzelement=241). Bezug der bereits integrierten Ebenen siehe auch [Stand vom 22. Dezember](revier-regional-weather-2026-12-22.md).

# Revierkarte: Übersicht und Quellenbereich

## Ausgangspunkt

Die vom Betreiber bereitgestellte Handyaufnahme `5037.jpg` zeigt bei weiter Ansicht dicht zusammenlaufende türkisfarbene Revierlinien und einen hohen Quellenfuss. Valens hat in dieser Aufnahme keine gespeicherte Grenze; für St. Gallen ist weiterhin keine freigegebene Geometrieebene registriert. Eine Länderübersicht darf deshalb nicht als genaue Lage dieses Reviers ausgegeben werden.

## Darstellung

Amtliche Grenz- und Schutzflächen bekommen in Google Maps und der SVG-Alternative dieselben zoomabhängigen Anzeigeparameter. Unter Zoom 10 sind die Linien fein und die Flächen ungefüllt, von 10 bis unter 12 etwas deutlicher und ab 12 detaillierter. Dies sind Gestaltungswerte, keine räumlichen Genauigkeitsangaben. Aktive und weitere eigene Google-Grenzen sowie Einrichtungs-, Sichtungs- und Wetterzeichen behalten ihre bisherigen Rollen, Farben und Grössen.

Ein Zoomwechsel ändert ausschliesslich den Darstellungsstil. Ganze Originalformen, sämtliche Inselteile und Löcher, Quellrollen, Objektkennungen, Auswahl und Speicher-/Exportlogik werden nicht vereinfacht, zusammengeführt oder gekürzt. Google wertet den Stil beim Wechsel der Zoomstufe erneut aus, ohne den bestehenden GeoJSON-Bestand allein dafür neu zu importieren. Alte Ereignisse bleiben an aktuelle Ansicht, Anmeldung, Lebenszeit und Kamera gebunden.

Die Quellenpflichtzeile verwendet dieselben Fremdlinien wie die tatsächlichen Renderer, zusätzlich zur stets gelieferten aktiven Grenze. Sie enthält nur die erforderlichen LU-/TG-Angaben sowie gegebenenfalls den Wetterlink. Bei LU bleibt das Copyright im bestehenden Wortlaut mit aktuellem Jahr sichtbar; bei TG bleiben der kurze Datensatzcredit und der direkte CC-BY-4.0-Link sichtbar. Vollständige Quellen, Bedingungen, Metadatenstände und Lizenzlinks stehen in der vorhandenen geschlossenen Legende. Ein Änderungsvermerk für tatsächlich gelieferte bearbeitete Grenzkopien nennt dort kanonische Quellentitel. Der Änderungsfilter erfolgt vor der Deduplizierung, damit eine zweite bearbeitete Kopie derselben Quelle nicht verloren geht. Private Reviernamen, Kommentare oder Positionen werden nicht in Quellenlinks übernommen.

Die Teilabdeckungswarnung bleibt unverändert sichtbar ausserhalb geschlossener Details. Die gesetzlich oder vertraglich erforderlichen Quellen werden nicht abgeschnitten oder ausgeblendet. Die bisherige lange freiwillige Attributionswand erscheint geschlossen in der Legende. Für nicht integrierte Schweizer Revierkantone nennt der bestehende Grenzverwaltungsbutton den Kanton und die offene Grenzebene, statt eine bereits vorhandene amtliche Übernahmemöglichkeit anzudeuten.

Eine zusätzliche echte DOM-Prüfung deckte eine Rückkopplung am Kartenrand auf: Erscheint eine Pflichtquellenzeile, verkleinert sie den sichtbaren Kartenrahmen; ihr Grenzobjekt konnte dadurch verschwinden und mit der wieder kleineren Quellenzeile erneut erscheinen. Deshalb erfolgt die gemeinsame Auswahl der an beide Renderer und an den Credit-Helfer gelieferten vollständigen Fremdlinien in einem konservativen Referenzrahmen, der von der Höhe dieser Zeile unabhängig ist. Reale Projektion und CSS-Clipping verwenden weiterhin den tatsächlichen Kartenrahmen. Der Referenzrahmen wird aus der gemessenen Gesamthöhe abzüglich der festen 44-Pixel-Grundzeile bestimmt; bei fehlender Gesamtmessung aus zusammengehöriger Canvasmessung und tatsächlich angewendetem CSS-Fussabstand. Er ist nie kleiner als der reale Rahmen. Eine Randgeometrie kann damit als vollständiges Objekt im Rendererinput bleiben, während ihr äusserer Teil wie üblich ausserhalb des sichtbaren Fensters liegt. Es wird keine Geometrie zugeschnitten oder neue Ortsinformation eingeführt.

## Prüfung und Grenzen

Isolierte echte React-/DOM-/SDK-Doubles prüfen Zoomstufen, Gesten- und Kameragrenzen, unveränderte Featureinstanzen und Ringe, SVG-Parameter, Pflichthinweise, ausgeblendete und ausserhalb des Ausschnitts liegende Daten, Wetter, bearbeitete Kopien sowie Anmeldung und Unmount. Die sechs freigegebenen Quellprofile, Rollenverzeichnis, Provenienzschema, Datenschutzeinstellungen, GPS-Freigabe und reine Ortsuche bleiben erhalten.

Ein zusätzlicher Offline-SVG-Vergleich mit den bereits geprüften öffentlichen SO-/SH-Originaldaten rendert dieselben 83 unterstützten vollständigen Formen vor und nach der Stiländerung. Er wurde visuell gelesen. Dies ist eine SVG-Projektionsprüfung auf neutralem Hintergrund, keine Google-Kartenaufnahme und keine Geräteprüfung. Keine Google-, Standort-, Wetter- oder neuen Geometrieabrufe werden für diese Prüfung ausgeführt.

Der Name Valens wird nicht heimlich geocodiert und nicht zur erfundenen Reviergrenze. Ohne gespeicherte Grenze oder Eintragspositionen bleibt die Länderübersicht ein Überblick; die bereits vorhandene Gerätefreigabe bzw. eine ausdrückliche Standort-/Ortsauswahl bleibt Voraussetzung für eine genaue Zentrierung. Der bestehende SG-Lizenzwiderspruch wird durch die Gestaltung nicht gelöst. Keine neuen amtlichen Geometrien oder vollständigere Schweizer Abdeckung werden behauptet.

## Tatsächlich gelesene Grundlagen

- Google Maps Data: https://developers.google.com/maps/documentation/javascript/reference/data — `Data.setStyle`, Stylingfunktion sowie Pixelbreite und Deckkraft.
- Google Maps Map: https://developers.google.com/maps/documentation/javascript/reference/map — `zoom_changed`; die Anzeige wird beim Zoom explizit neu ausgewertet.
- Luzern: https://geoportal.lu.ch/Nutzungsbedingungen — offene Daten, Quellenpflicht und gut lesbares Copyright bei digitaler Nutzung.
- Thurgau: https://data.tg.ch/terms/terms-and-conditions/ und das bereits genehmigte Jagdreviere-Quellprofil — Quellenangabe und CC-BY-Nachweis.
- Creative Commons: https://creativecommons.org/licenses/by/4.0/ — Quellen-, Lizenz- und Änderungsvermerk in angemessener Darstellung. Keine behördliche Unterstützung wird behauptet.
- Die unveränderten bestehenden Quellenbelege für ZH-CC0, Wesel-Zero und SH/SO-terms_open tragen deren vollständige freiwillige Angaben in der Legende und im unveränderten KML. Eine fehlgeschlagene erneute ZH-Seitenabfrage ist keine neue Quellenprüfung.

Getrennte Quellen-/Bild-/Code-Gegenprüfungen, Testlogs, Offline-SVG, eingefrorener Build und tatsächliche Produktionsauslieferung werden im Chat-Arbeitsordner `work/revier-map-overview-dec01` dokumentiert. Kundendaten und fremde Änderungen gehören nicht zum Paket.

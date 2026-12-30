# Mein Revier · Odenwaldkreis und Orientierung am GPS-Punkt

Geprüft am 30. Dezember 2026. Die Karte dient zur Orientierung. Aus den Umrissen lassen sich keine aktuellen Jagdrechte, Pachtverhältnisse oder Grundstücksgrenzen ableiten.

## Was die Karte zeigt

Unter Deutschland → Hessen → Odenwaldkreis führt die Suche 163 Bezirksnummern. «Region» bringt die 161 darstellbaren Umrisse in den Kartenausschnitt. Ein eindeutiger Treffer öffnet das Revier direkt. An einer gemeinsamen Kante oder in einer Überschneidung erscheinen die treffenden Objekte zur Wahl. Die Zeichenreihenfolge entscheidet bei diesen Treffern nicht über die Auswahl. Geschützte Gebiete und Referenzflächen behalten ihren jeweiligen Typ.

Der 10. November 2026 bezeichnet den Datenbestand. Die Katalogrevision ist vom 11. November 2026. Bei 144 Bezirken ist als Einzelstand der 25. Oktober 2023 vermerkt, bei Nr. 140 der 16. Februar 2014. Für Nr. 140 steht der Einzelstand auch im Suchergebnis und bei der eigenen Revierkopie im Kartenfuss.

## Geometrie und Auswahl

- Der WFS meldete und lieferte 164 Objekte. Die 163 lokalen Kennungen mit Präfix 6437_ haben jeweils die zugehörige JB_NUMMER als Suffix. Unter ihnen sind 90 gemeinschaftliche, 54 private und 19 staatliche Bezirke. Die sechs Teile 108a-1 bis 108a-6 sowie Nr. 136 bleiben eigenständig. Das anders gekennzeichnete Objekt 6431_136 «136 Bergstrasse» wird wegen ungeklärter Zuordnung ausgelassen. Es wird keinem anderen Kreis zugeteilt.
- Bei Nr. 33 berühren sich zwei Teilflächen an einem Stützpunkt. Bei Nr. 93 hat ein Teilring keine Fläche. Die Liste zeigt beide ohne wählbare Geometrie. Keine künstliche Reparatur, Zusammenlegung oder Ersetzung durch einen vereinfachten Umriss.
- Der Abruf beschränkte sich auf LOKAL_ID, JB_NUMMER, TYP, ART_JAGDB, AKT_DATENB, AKT_DATENS und geometry. Zwei GML-Ausgaben desselben Dienstes wurden nach Kennung, Fachfeldern, Ringfolge und Koordinaten verglichen. Die Gegenprobe ist keine unabhängige Vermessung.
- ETRS89 / UTM 32N → WGS84 mit PROJ, Schritten 16032, 1149 und 15498, Ausgabe Länge vor Breite. Die Kontrollausgabe des WFS in EPSG 4326 hat Breite vor Länge. Vergleich für alle 39’828 gelieferten Positionen mit höchstens 0,000000507 Grad Differenz pro Achse. Das ist eine Umrechnungsprüfung und keine Aussage zur Vermessungsgenauigkeit. Die 161 freigegebenen Umrisse behalten alle 39’073 Positionen einschliesslich wiederholter Folgepunkte. Zwei Archivseiten mit 146 und 17 Einträgen, Hashprüfung im regionalen Index.
- SHA256 der GML-Ausgaben vom 30. Dezember 2026 in EPSG 25832 `0a7ed7aed74464f4791271906170b931d9172abfb12c2a80313d4e092ea8406a` und EPSG 4326 `d1056ab52fd999f0aa0ca649cdc90870205ef62a1915ef3ec1f75621bf74e934`.

## Wind und Blickrichtung

Bei aktivem automatischem Wetter ordnet ein bewusster Tipp auf GPS die Prognose dem auf zwei Dezimalstellen gerundeten Punkt zu. Gelb zeigt, wohin der Wind laut Modell weht. Die Windrose nennt die Herkunft. Ein Revierwert, eine getrennte Standortabfrage im Wettermenü oder eine unbekannte Kartendrehung lösen keinen Windpfeil am blauen Punkt aus. Bei Windstille entfällt er. Der Standort ist eine Momentaufnahme.

Nach der Ortung unter «Mehr → Extras → Sichtfeld» den Handykompass einschalten und das Gerät möglichst flach halten. Der blaue Fächer folgt der oberen Bildschirmkante. Er ist eine Orientierungshilfe ohne Distanz, Gelände- oder Sichtbarkeitsberechnung. Magnetische Einflüsse, örtliche Missweisung und Sensorfehler können die Anzeige verändern. «Richtung selbst wählen» erlaubt eine manuell ausgerichtete Markierung.

Der Kompass arbeitet lokal und nur für die sichtbare Karte. Er löst weder eine Standort- noch eine Wetterabfrage aus. Keine Übernahme von Sensorwerten oder Blickrichtung in Einträge, Kontodaten oder Links. Relative Drehraten oder die GPS-Bewegungsrichtung ersetzen keinen Kompass. Bei mehr als 60° Neigung, ungültigen Werten oder gemeldeter WebKit-Ungenauigkeit über 45° entfällt die automatische Richtung. Diese Anzeigeschwellen sind Produktentscheidungen. Prüfung mit simulierten Geräten und Eingaben, keine Messung im Gelände.

## Herkunft und Rechte

Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle Odenwaldkreis · [Jagdbezirke Odenwaldkreis](https://www.geoportal.hessen.de/spatial-objects/893) · [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0). Auswahl, Umrechnung und Aufteilung durch Jagdlatein. Die Datensatzkennung `https://registry.gdi-de.org/id/de.he.inst.gdi_suedhessen.ndi.jagd/29c315cb-ca6f-4e9a-8250-0b6b6974e8e3` war beim Abruf nicht auflösbar. Der verlinkte Landesnachweis führt zum Dienst.

- [WFS 2.0, ft1:Jagdbezirke](https://www.gdi-inspireumsetzer.de/ows/services/org.5.48f8ca39-9d59-48cc-a7d3-5de12fd9f84e_wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities), [ISO der GDI](https://www.gdi-inspireumsetzer.de/services/bsp/org.5.48f8ca39-9d59-48cc-a7d3-5de12fd9f84e/md/dataset/dataset1) und [ISO des Landes](https://www.geoportal.hessen.de/mapbender/php/mod_dataISOMetadata.php?outputFormat=iso19139&id=7644cd77-0cf5-4195-a451-ae8f0c2776dd).
- [Pflichtenheft 1.1](https://www.gdi-suedhessen.de/wp-content/uploads/2026/02/pflichtenheft_jagdbezirke_V_1_1_oeffentlich.pdf), S. 4–5, 8, 12 und Anlage 2. Die Portalüberschrift nennt noch 1.0. Das allgemeine INSPIRE-Feld otherConstraints enthält «Bedingungen unbekannt». Das datensatzbezogene useLimitation, das Landesportal und Anlage 2 nennen ausdrücklich die Datenlizenz Deutschland – Namensnennung 2.0. Kontaktinformationen wurden ausgeschlossen.
- [W3C Geräteorientierung](https://www.w3.org/TR/orientation-event/), [Bildschirmausrichtung](https://www.w3.org/TR/screen-orientation/), [Apple Kompass](https://developer.apple.com/documentation/webkitjs/deviceorientationevent/1804777-webkitcompassheading) und [Sensorfreigabe](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static).

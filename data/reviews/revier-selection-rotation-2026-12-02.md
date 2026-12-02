# Revierauswahl und Kartendrehung

Geprüfter Umfang am 2. Dezember 2026: Bedienung der vorhandenen Kartenebenen. Dieses Paket ergänzt keine neue Grenzdatenquelle und bestätigt keine heutigen Rechtsgrenzen.

## Auswahl und Übersicht

- Die vorhandenen amtlichen Grenzobjekte sind nach Land und Kanton/Bundesland gruppiert; die deutschen Teilabdeckungen nennen zusätzlich ihr Gebiet. Eigene Reviere stehen zuerst, danach folgt die gewählte Region. Innerhalb einer Quelle stehen Revierobjekte vor den gesonderten weiteren Flächen. Amtliche Original-Objektkennungen unterscheiden gleichnamige Objekte. Private Revier-UUIDs erscheinen nicht als Auswahltext.
- Die Auswahl passt den Kartenausschnitt an und öffnet die Information zum konkreten Objekt. Sie funktioniert mit Google Maps, den bestehenden Bildhintergründen und der reinen Grenzansicht. Sie übernimmt oder speichert keine Reviergrenze.
- Die vorhandenen vollständigen Quellenbeschreibungen und Links bleiben erhalten. Im Ebenenmenü stehen sie gemeinsam unter einer geschlossenen Quellenklappe, in der Legende ohne weitere verschachtelte Klappen. Erforderliche Quellen-/Lizenzangaben bleiben sichtbar. Der St. Galler Standhinweis ist gekürzt, enthält aber weiterhin Archivdatum, Produktperiode, Lagegenauigkeit und fehlende Bestätigung heutiger Pachtgrenzen.

## Drehung

- Die eingerichtete Google-Karte fordert den Vektorrenderer an. Erst eine tatsächliche positive Renderer- und Winkelmeldung aktiviert den Drehregler und den Nord-Kompass. Beim Raster-Fallback wird ein Nordreset versucht und der Drehregler ausgeblendet. Bleibt die Karte tatsächlich gedreht, folgt die statische Nordmarkierung dem gemeldeten Winkel. Ein nicht bestimmbarer Winkel erhält keine falsche Nordzusage.
- Drehregler, native SDK-Drehinteraktion und Kompass verwenden den tatsächlichen Kamerawinkel. Neigung bleibt ausgeschaltet. Es wird weder eine neue Map-ID noch ein weiteres Google-Produkt eingerichtet.
- Die Wahl einer Grenze sowie die Befehle zum Anzeigen des ganzen Reviers/aller Grenzen richten nach Norden aus, damit die vorhandene Einpassung die vollständige Fläche umfasst. Verschieben und Zoomen bewahren die Orientierung.
- Skizzenvorschau und Windpfeil berücksichtigen die gedrehte Ansicht. Die Tastaturbewegung folgt den Bildschirmrichtungen. Die Sichtbarkeitsprüfung ist bei Drehung konservativ und verwirft keine Flächen allein deshalb, weil sie in eine gedrehte Ecke eintreten.
- Bei nicht bestimmbarer Kameraausrichtung bleibt nur ein neutraler Wetterpunkt anstelle eines möglicherweise falsch gerichteten Pfeils. Die Wetterwerte bleiben in der vorhandenen Wetteransicht erreichbar.
- Kamera-, Hintergrund-, Auswahl-, Konten-, URL- und Lebenszeitgrenzen schützen vor zurückbehaltenen alten Bedienaktionen und SDK-Rückmeldungen. Drehung ändert keine gespeicherte Grenze, Einrichtung, Sichtung oder GPS-Koordinate.

## Tatsächlich gelesene technische Originalquellen

- Google Maps Platform: [Rendering type (raster and vector)](https://developers.google.com/maps/documentation/javascript/map-rendering-type). Vektorrendering kann ausdrücklich mit der `renderingType`-Option ohne Map-ID gewählt werden; der tatsächliche Renderer kann abgefragt werden. Das ist keine Garantie der Vektorunterstützung auf jedem Gerät.
- Google Maps Platform: [Vector map features](https://developers.google.com/maps/documentation/javascript/vector-map). Heading bezeichnet die Kamerarichtung im Uhrzeigersinn ab Norden; `setHeading` normalisiert den Winkel. Kameramittelpunkt, Zoom und Orientierung sind getrennte Eigenschaften.
- Google Maps Platform: [Map-Referenz](https://developers.google.com/maps/documentation/javascript/reference/map), [Symbol.rotation](https://developers.google.com/maps/documentation/javascript/reference/marker#Symbol.rotation) und [Data.StyleOptions](https://developers.google.com/maps/documentation/javascript/reference/data). Der unabhängige Implementierungsreview las die Ereignisse sowie den Einsatz von Symbolen für Datenpunkte. Die Bildschirmkorrektur des Windpfeils um den tatsächlichen Kamerawinkel ist eine technische Ableitung daraus; sie ist durch isolierte SDK-Prüfungen, nicht durch eine visuelle Handyprüfung, abgesichert.

## Prüfgrenzen

Die Regressionen verwenden isolierte Renderer, SDK-, Netz-, Konto- und GPS-Doubles. Unabhängige Rechenprüfungen betrachten die Drehrichtung, Randflächen und alle vorhandenen St. Galler Originalpositionen. Es gibt keine neue Vermessung oder fachliche Zertifizierung. Eine visuelle Geräteprüfung, ein angemeldeter Produktions-Kartentest und die tatsächliche Bedienung eines Google-SDK auf dem Handy sind damit nicht behauptet. Test-, Build- und Auslieferungsnachweise werden ausserhalb des Repositorys separat festgehalten.

Benutzer-/Abo-/Zahlungsdaten, Benachrichtigungen, bestehende Berechtigungen, die elf Grenzquellen und sämtliche Originalgeometrien bleiben unverändert. Die fremde Afternoon-Datei und das nicht zu diesem Paket gehörende Marketingverzeichnis gehören nicht zum Commit.

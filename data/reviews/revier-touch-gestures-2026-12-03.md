# Revierkarte: Fingergesten

Technische Prüfung vom 3. Dezember 2026. Ausgangspunkt: Pinch und Drehung funktionieren laut Betreiber in allen benutzten Ansichten nicht zuverlässig. Das ist keine dokumentierte Geräte- oder SDK-Sitzung des Prüfers.

## Verhalten

Google erhält eine eigene Zwei-Finger-Steuerung am stabilen Kartenhost: geografisch verankerte gemeinsame Verschiebung, Distanzzoom und – bei gemessener SDK-Unterstützung – Drehung über die offiziellen Kameramethoden. Einfingerbedienung bleibt beim Anbieter. Während einer Zwei-Finger-Geste werden Kameraquittierungen und Katalogneuaufbau zurückgestellt, bis alle Kontakte beendet sind. Der verbleibende einzelne Finger löst keine Platzierung oder Gebietsauswahl aus. Abbruch setzt eine noch aktuelle vorläufige Kamera zurück; neuere externe Kameraentscheidungen werden bewahrt.

Luftbild-/Grenzansicht erhält dieselbe reine Gestengeometrie. Tiles und vollständige ursprüngliche Grenzringe liegen in einer gemeinsamen gedrehten SVG-Ebene; Marker bleiben aufrecht. Tippen, Skizzen, GPS-Punkt und Bildschirmverschiebung berücksichtigen die inverse Drehung. Tileanzahl und sonstige Geometriegrenzen bleiben bestehen. Kompass und vorhandene Drehsteuerung funktionieren auch ohne Google. Bei Googles Rasterausweichmodus gibt es keine behauptete freie SDK-Drehung; ein kurzer Hinweis im bestehenden Ebenenmenü nennt die verfügbare Luftbild-/Grenzansicht. Kein automatischer Anbieterwechsel.

## Lebenszeit und Daten

Tatsächlicher CSS-Ausschnitt, stabile Kontaktidentitäten und vollständiges Anheben begrenzen die Geste. Falsche Kontaktziele, ungültige Zahlen/Listen, veränderter Ausschnitt, neue Kameraabsicht, gesperrte Ansicht, anderer Account/Pfad, Abmeldung und Unmount können keine alte Bewegung oder Auswahl übernehmen. Abgelaufenes Wetter wird weiterhin zurückgezogen. Keine neuen GPS-, Orts-, Wetter-, Speicher- oder privaten Anbieteranfragen; Grenzquellen und ursprüngliche Geometrien bleiben unverändert.

## SDK und Quellen

Der explizit unterstützte Google-Stand 3.67 ersetzt quarterly (aktuell 3.66). Googles am 2. Dezember veröffentlichte 3.67.3d nennt Korrekturen für unerwarteten Pinch-Minimalzoom und das Entfernen berührter Marker während einer Geste. Dies ist ein belegter Versionsunterschied, kein Nachweis, dass jeder gemeldete Gerätefehler dadurch verursacht wurde. Keine Beta-/Alpha-Version.

- Google Maps JavaScript API, Release notes: https://developers.google.com/maps/documentation/javascript/releases
- Versionierung: https://developers.google.com/maps/documentation/javascript/versions
- Offizielle Vektorkamera: https://developers.google.com/maps/documentation/javascript/vector-map
- WebGL und mobile Einschränkungen: https://developers.google.com/maps/documentation/javascript/webgl/support
- Gestensteuerung: https://developers.google.com/maps/documentation/javascript/interaction

Mehrere Google-Seiten sind eine technische Anbieterquelle. Die getrennte Code-/Testgegenprüfung ist keine unabhängige experimentelle Gerätebestätigung.

## Prüfung

Neue reine Geometrieprüfungen, echte DOM-Touchereignisse durch den Google-Host und echte ReactDOM-Pointerprüfungen für SVG ergänzen die bestehenden Karten-, Rotation-, Kamera-, Grenz-, Datenschutz- und Lebenszeittests. SDK/DOM/Standort bleiben isolierte Doubles. Vier historische Assertions/Harnessstellen werden eng an die ausdrücklich beauftragten neuen Bedienelemente und SDK-Version angepasst; vorhandene fachliche Assertions werden nicht reduziert. Finale Gesamtergebnisse, Build und tatsächliche Auslieferung werden ausserhalb des Repos im Chat-Arbeitsordner `work/revier-gestures-dec03/` dokumentiert. Keine reale Geräteprüfung und kein vollständiger Nachweis aller Google-/WebView-Varianten.

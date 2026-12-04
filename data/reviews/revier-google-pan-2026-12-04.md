# Google-Revierkarte: Einfinger-Verschiebung

Technische Prüfung vom 4. Dezember 2026. Der Betreiber meldet fehlendes Links-/Rechtsverschieben bereits unmittelbar nach dem Neuöffnen. Ausgangspunkt ist der tatsächlich ausgelieferte Commit `63390b4f26de1a69c06220c2bd2d3480ff0fbf22`; eine physische Gerätesitzung des Betreibers wurde nicht beobachtet.

## Befund

Die vorherige Einfinger-Prüfung verlangte nach einer tatsächlichen Touchbewegung ausdrücklich eine unveränderte Kamera. Damit prüfte sie nur die Weiterleitung an Googles Gestenerkennung. Sie wies keine funktionierende Kartenverschiebung nach. Die neue positive Kameraprüfung schlägt auf diesem Ausgangsstand fehl.

Ausserdem wurden nach dem Übergang von einem auf zwei Finger native Abschlussereignisse verschluckt. Ein SDK-Unterelement sah den ursprünglichen Kontakt, aber dessen Ende nicht. Ein weiterer isolierter DOM-Nachweis zeigt einen bleibenden Zustand `gestureHandling:none`, wenn ein zusätzlicher Kontakt ausserhalb der Karte zuletzt endet. Diese beiden Ereignislücken sind gemessen; ihre genaue Wirkung innerhalb Googles tatsächlicher Geräteimplementation wird nicht behauptet. Insbesondere ist der zusätzliche Mehrfinger-Hänger keine vollständige Erklärung des gemeldeten Fehlers beim ersten Ziehen.

## Änderung

Die bekannte tatsächliche Google-Kamera wird mit einem Finger unmittelbar über die offiziellen SDK-Kameramethoden verschoben. Eine Schwelle von sechs CSS-Pixeln trennt Ziehen von Tap-Jitter. Die Geometrie berücksichtigt die gemessene Kartenausrichtung; Zoom und Heading bleiben bei reinem Einfingerziehen erhalten. Die reine bestehende verankerte Gestengeometrie wird für Translation wiederverwendet. Unbekannte Orientierung wird nicht erfunden. Maus-/Stiftbedienung bleibt beim SDK.

Der Wechsel zu zwei Fingern beginnt an der tatsächlichen aktuellen Kamera. Eine gemeinsame Geste wird erst nach dem Ende aller Kontakte übernommen. SDK-Abschlussereignisse werden weitergeleitet; die abgesicherte Freigabe nach deren Auslieferung verhindert die Konkurrenz mit der eigenen Kamerabewegung. Dokumentweite End-/Cancel-Beobachtung dient ausschliesslich der Auflösung einer aktiven Kartengeste und übernimmt keine Bewegung oder Auswahl fremder Kontakte. Echte unbewegte Taps können weiterhin Karteneinträge oder die ausdrückliche Platzierung auslösen; Ziehen und Mehrfinger-Nachlauf können das nicht.

Neue Kameraentscheidungen, andere Accounts, Pfadwechsel, Sperre, Panelöffnung, Layoutänderung, Abmeldung und Unmount sperren alte Bewegungen und verspätete Abschlussaktionen. Ein noch aktueller abgebrochener Kameraversuch wird zurückgesetzt; neuere Entscheidungen bleiben erhalten. Quellenkataloge, ursprüngliche Geometrien, Kartenanbieter, Standort-/Wetterabrufe, Speicher- und Schutzregeln werden nicht erweitert.

## Prüfung und Grenzen

Die neue unabhängige native DOM-Pan-Suite prüft tatsächliche Kamerabewegung in beide horizontalen und vertikalen Richtungen bei mehreren Ausgangsausrichtungen, Tap-Reihenfolgen, Jitter, Ein-/Zweifingerwechsel, Kontakte ausserhalb der Karte und Lebenszeitgrenzen. Der bestehende Einfinger-Test wird gezielt von einer unbewegten Kamera auf die mathematisch erwartete tatsächliche Kamera und deren Übernahme nach dem Anheben umgestellt. Bestehende Pinch-, Dreh-, Auswahl-, Datenschutz- und Lebenszeitprüfungen bleiben erhalten.

Endergebnisse, isolierter Produktionsbuild und tatsächliche Auslieferung stehen im Chat-Arbeitsordner `work/revier-pan-dec04/`. Isolierte SDK-/DOM-Doubles ersetzen keine physische Handy- oder Google-SDK-Geräteprüfung. Keine Zugangsdaten, privaten Standortdaten oder Kundendaten werden für diese Tests benutzt.

Technische Anbieterreferenzen, am 4. Dezember 2026 gelesen:

- Google Maps JavaScript API, Interaktion: https://developers.google.com/maps/documentation/javascript/interaction
- Google Maps JavaScript API, Kameramethoden: https://developers.google.com/maps/documentation/javascript/reference/map

Diese zwei Seiten sind eine Anbieterquelle. Der lokale Ereignisnachweis und die unabhängige Codegegenprüfung werden nicht als unabhängige experimentelle Gerätebestätigung ausgegeben.

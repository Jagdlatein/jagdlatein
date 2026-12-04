# Revierkarte: nahtlos von zwei Fingern zu einem wechseln

Technische Prüfung vom 4. Dezember 2026. Ausgangspunkt ist der tatsächlich ausgelieferte Commit `af4b3e25232423d0f539656535995c1eea24a7ec`. Das Paket verbessert die Bedienfolge in Google Maps; es erweitert keine fachlichen Inhalte oder Grenzkataloge.

## Verhalten

Nach einer gültigen Zweifingerbewegung kann der verbleibende ursprünglich ausgewählte Finger sofort weiter verschieben. Das Anheben selbst ändert die sichtbare Kamera nicht. Die Fortsetzung beginnt an der tatsächlich gemessenen SDK-Position, dem tatsächlichen Zoom und der tatsächlichen Ausrichtung. Auch ein weiterer Wechsel zu zwei Fingern beginnt dort. Die komplette Bewegung wird erst übernommen, wenn alle Kontakte beendet sind.

Die Kennzeichnung als Mehrfingergeste bleibt bis dahin erhalten. Fortsetzen, Anheben und mögliche nachgelagerte SDK-Klicks können deshalb weder einen Eintrag auswählen noch eine Platzierung auslösen. Die Sechs-Pixel-Schwelle für einen neuen einzelnen Tap bleibt bestehen; eine bereits begonnene Mehrfingergeste benötigt beim Fortsetzen keine zusätzliche Tapschwelle. Ein hinzugefügter Kontakt darf den verbleibenden Originalkontakt nicht unbemerkt ersetzen.

Ungültige, fremde oder zuvor durch einen dritten Kontakt unterbrochene Kontaktfolgen werden nicht als gültige Fortsetzung übernommen. Abbruch, veränderter Ausschnitt, unbekannte Kameraausrichtung, neue Kameraentscheidung, andere Accounts oder Pfade, Sperre, Abmeldung und Unmount behalten ihre Grenzen. Native SDK-Abschlussereignisse und deren abgesicherte spätere Freigabe bleiben erhalten.

## Bestehende Ansichten und Daten

SVG-/Luftbildansichten unterstützen diese Folge bereits und werden nicht verändert. Eine getrennte ReactDOM-Gegenprüfung verfolgt dort bei gedrehter Ansicht die ursprünglichen Grenzpunkte über die Folge zwei–eins–zwei–eins–null; sie prüft auch die weiter bestehende Platzierungssperre bis zum letzten Anheben. Es werden keine unveränderten Produktdateien allein zur Vereinheitlichung umgeschrieben.

Originalgeometrien, Quellen, Medien, fachliche Prüfdaten, Anbieterwahl, Benutzer-/Zahlungsdaten, Standort-/Wetterabrufe und Speicherregeln bleiben unverändert. Es kommen keine Karten- oder Hintergrunddienste hinzu.

## Nachweise

Die unabhängige neue native DOM-Suite zeigt zunächst die auf dem Ausgangsstand tatsächlich eingefrorene Kamera. Danach prüft sie die erwartete geografische Fortsetzung, beide Originalkontakt-IDs, angenommene Drehwinkel, wiederholte Phasenwechsel, fehlende Zwischenübernahme sowie Abbruch- und Lebenszeitgrenzen. Ein bestehender Pan-Test verlangte ausdrücklich eine unbewegte Kamera nach dem ersten Anheben. Genau diese einzelne Erwartung wird durch die mathematisch erwartete Fortsetzung und weiterhin fehlende Zwischenübernahme ersetzt; seine übrigen Zoom-/End-/Schutzprüfungen bleiben erhalten.

Fokussierte Regressionen, isolierter Produktionsbuild und tatsächliche Auslieferung werden im Chat-Arbeitsordner `work/revier-map-next-dec04/` dokumentiert. Diese isolierten SDK-/DOM-Prüfungen sind keine physische Handy- oder Google-SDK-Geräteprüfung. Es werden keine echten GPS-, Anbieter- oder Kundendatenabrufe für die Tests ausgeführt.

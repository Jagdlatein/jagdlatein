# Revierkarte: ruhigere Übersicht und direkte Revierwerkzeuge

Technisches Paket vom 5. Dezember 2026, ausgehend vom tatsächlich ausgelieferten Stand `b4e44db086b9f4599fb645110250aeca13904d82`. Es ändert die Darstellung und Bedienung der Revierkarte, keine Grenzdaten oder fachlichen Prüfdaten.

## Darstellung und Bedienung

Grenzverwaltung und Zeichnen stehen als beschriftete Aktionen im bestehenden Bereich «Karte & Revier». Auf der Karte gibt es dafür keine zusätzlichen versteckten Doppelknöpfe. Die Revierauswahl steht im oberen Revierabschnitt, gemeinsam mit der bisherigen Einschränkung zur Verfügbarkeit und fehlenden aktuellen Rechtsbestätigung. Anbieterinformation bleibt unmittelbar vor den Laden-Aktionen; ergänzende Quellen bleiben am Ende. Die Kameraauswahl übernimmt keine Grenze und speichert kein Revier automatisch.

Zwei statt drei Kopfknöpfe geben der Revierbezeichnung mehr Breite. Der Nordknopf wird erst bei einer tatsächlichen Drehung benötigt; die Drehsteuerung bleibt erreichbar. Wetterwerte und die Kennzeichnung als Modellpunkt ohne Live-Messung bleiben sichtbar, bei kompakterer Schrift-Hierarchie und geringeren Abständen. Lizenzangaben, Grenzstand- und Teilabdeckungshinweise bleiben erhalten. Die zuvor korrigierten ganzen Werkzeugseiten über der Tastatur werden weiterverwendet.

Bestätigungen lassen sich ausdrücklich schliessen. Jede neue Meldung hat eine eigene Objektidentität, auch bei identischem Text. Ein alter Schliessen-Handler kann weder eine neuere Meldung noch einen anderen Account oder Pfad beeinflussen. Nur der Hinweis verschwindet; Entwurf, Fehler, Speicherrevision und Zahlungs-/Benutzerdaten werden nicht verändert. Eine Fokus-Rückgabe erfolgt nur, wenn der tatsächlich betätigte Schliessen-Knopf selbst den Fokus hatte. Es gibt keinen automatischen Timer und kein zusätzliches Speichern.

Eine bestätigte Auswahlregression wird mitbehoben: Nach dem Austausch eines zuvor gewählten Markers konnten verwaiste Auswahl-IDs neue Kartenklicks blockieren, obwohl keine Auswahlseite mehr sichtbar war. Ein origin-gebundener Snapshot unterscheidet tatsächlich sichtbare Auswahl von solchen IDs und blockiert neue noch nicht gerenderte Auswahlen weiterhin. Programmatische Kameraaktionen und der Google-Disabled-Vertrag bleiben unverändert.

## Prüfung und Grenzen

Eine neue unabhängige ReactDOM-Suite prüft beide Renderer, die tatsächlichen Layerwege, veraltete Aktionen, Auswahlersatz und drei gleichlautende Speichererfolge. Die bestehenden geometrischen, Datenschutz-, Speicher-, Pending- und Lebenszeitprüfungen bleiben erhalten. Vier historische Tests erhalten eng begrenzte Anpassungen: echte Ebenen-Schritte für die verlagerten Knöpfe, positive Prüfung ihres neuen Ortes sowie die neue 64-Pixel-Kopfposition. Tests dürfen keine unsichtbaren früheren Knöpfe betätigen oder fachliche Aussagen lockern.

Eine lokale Vorher-/Nachhergalerie verwendet eingefrorenen Baseline-Code, aktuelle Produkt-Markups, tatsächliche Styles und synthetische Revierdaten. Dabei müssen PageMenu-Inhalte wie im Produkt in den geschlossenen Navigationsbereich gelangen; ein zuvor inline gerenderter Test-Mock ist keine tatsächliche Produktansicht. Kleine Breiten, Drehung, Wetter, Hinweise und Werkzeugseiten werden visuell geprüft. Dies ist keine native Handy-, Google-SDK-, Standort- oder Zustellprüfung. Es werden dafür keine echten Kundendaten, GPS-, Wetter- oder Kartenanbieterabrufe benötigt.

Regressionen, isolierter Produktionsbuild und tatsächliche Online-Auslieferung sind separat unter `work/revier-view-dec05/` im Chat-Arbeitsordner dokumentiert. Es werden weder vollständige DACH-Abdeckung noch eine neue fachliche Zertifizierung behauptet.

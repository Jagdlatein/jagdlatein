# Revierkarte: Eingabe über der Tastatur und getrennte Kartenknöpfe

Technische Prüfung am 5. Dezember 2026. Ausgangspunkt ist der tatsächlich öffentlich ausgelieferte Commit `422a884e707756c742c54b614657b702f1f49019`. Die zugesandten Handyaufnahmen zeigen einen stark beschnittenen Eingabebereich und einen gelben Eintragsknopf über der rechten Kartenleiste.

## Korrektur

Mobile Ortssuche, Ebenen, Legende, Wetter sowie die Eintrags- und Grenzverwaltung nutzen eine undurchsichtige Werkzeugseite oberhalb der Navigation. Die sichtbare Fläche wird aus dem unskalierten Visual Viewport und dem gemessenen Navigationsbereich bestimmt. Ein hoher Kartenquellenfuss und Googles Brandingreserve werden nicht zusätzlich vom Formular abgezogen. Kopf und Schliessen bleiben beim Scrollen erreichbar. Die Desktopdarstellung bleibt eine Kartenansicht mit Werkzeugkarten.

Der neue gemeinsame Viewport-Helfer reagiert auf Resize und Scroll. Bei noch nicht versetzter Navigation schützt bereits deren gemessene Höhe die sichtbare Fläche; ein begrenzter nächster Animationsframe misst nach dem Navigations-Commit nach. Seitengrössenänderungen und das Ende der Tastatur werden ebenfalls berücksichtigt. Seitenvergrösserung wird nicht als Tastaturöffnung behandelt. Listener, Observer und ausstehende Frames werden freigegeben; veraltete Aktionen gehören nicht zu einer neu aktivierten Instanz.

Auch die Höhenmessung der Karte reagiert auf Visual-Viewport-Scroll. Die Kompaktstufe richtet sich nach der tatsächlichen Kartenfläche ohne Quellenfuss. Die rechte Kartenleiste hat einen begrenzten, bei Bedarf scrollbar erreichbaren Bereich. Für den Eintragsknopf bleibt ein eigener Abstand; in kurzen Ansichten werden getrennte Spalten und die nötige Brandingreserve berücksichtigt. Bei extrem wenig Platz werden die nicht mehr vollständig darstellbaren Kartenknöpfe ausgeblendet. Die normale Seitennavigation bleibt zugänglich.

Während einer Werkzeugseite bleibt die Karte erhalten und ist für Eingabe und Fokus gesperrt. Die Quellenzeile hinter einer anderen Werkzeugseite ist ebenfalls nicht über Tab erreichbar; die eigene geöffnete Legende bleibt davon ausgenommen. Beim Schliessen werden Karte und Quellen wieder zugänglich. Eingabewerte, Fokus, Entwürfe, ausdrückliche Übernahme und Speicherung werden nicht durch eine Tastaturänderung ersetzt oder automatisch ausgelöst.

Die ausdrückliche Grenzauswahl und Drehsteuerung innerhalb eines Werkzeugs bleiben wirksam. Die Sicherung des Kartenhintergrunds darf diese Werkzeugaktionen nicht unterbinden. Verspätete Kartenklicks dürfen keine andere Auswahl über eine offene Werkzeugseite legen. Ein Dock-Observer wird erst bei tatsächlich vorhandener Navigation angelegt; eine allein eingebundene Karte erhält keinen ungenutzten zweiten Observer.

## Nachweise und Grenzen

Neue unabhängige ReactDOM-Prüfungen reproduzieren den vorherigen Fehler und prüfen getrennte Karten-/Footerhöhen, begrenzte Knopfflächen, einen vollständig sichtbaren Bedienknopf, Hintergrundsperren und den Wechsel zwischen Tastaturhöhen mit erhaltenem Eingabewert. Die Viewport-Suite prüft zusätzlich Navigation vor und nach dem Commit, Scroll, Frame-Zusammenfassung, ungültige Messungen, Seitenzoom, StrictMode und Unmount. Bestehende Regressionen bleiben erhalten.

Eine lokale Browsergalerie verwendet echte Produkt-Markups und die aktuellen Styles mit synthetischer Karte, eigenen Testeingaben, hohem Testfooter und schmalen Ansichten. Sie prüft die sichtbare CSS-Darstellung und Formularbewegung; sie ersetzt weder eine native Android-Tastatur noch einen echten Google-SDK-/GPS-/Gerätetest. Ein anfänglich falscher Fixture-Navigationszeitpunkt wurde im Testaufbau korrigiert: Der synthetische Dock besteht nun bereits vor dem echten Viewport-Hook, statt dessen gemessene Werte nachträglich zu überschreiben.

Die fachlichen Texte, Originalgeometrien, Quellenprofile, Lizenzangaben und sichtbaren Grenzstand-/Teilabdeckungshinweise werden nicht geändert. Es kommen keine Standort-, Wetter- oder Kundendatenabrufe, Dienste oder Speicherregeln hinzu. Build, Regressionen, Browserbeobachtung und tatsächliche Auslieferung sind separat im Chat-Arbeitsordner `work/revier-ui-dec05/` dokumentiert. Dies ist keine fachliche Neuprüfung der Grenzdaten.

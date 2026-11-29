# Revierkarte: Einstieg, Standort und direkte Einträge

29. November 2026. Anlass ist ein tatsächlich übergebener Handy-Screenshot mit
leerer Rasterfläche, übergrosser Freigabekarte, abgeschnittenem Buttontext und
einem Importbereich hinter der unteren Navigation.

Die Karte erhält eine kompakte Revierwahl und Symbolknöpfe. Die vorhandene,
ausdrücklich freizugebende Hintergrundkarte bleibt erhalten. Kartendetails sind
zunächst geschlossen; erforderliche Bild- und Grenznennungen bleiben sichtbar.
Die gemessene freie Kartenfläche schliesst die Quellenzeile genau einmal aus.
Grenzverwaltung und Eintragsformular liegen einzeln über derselben Karte.
Eine neue Einrichtung oder Sichtung entsteht erst nach ausdrücklicher Übernahme
als Entwurf und erst durch anschliessendes Speichern im Konto dauerhaft.

Ein Reviername ist keine Ortsbestimmung. Ohne Grenze oder Eintragspositionen wird
die Länderübersicht verwendet. Für Regionen ohne eingebundenen nutzbaren
Originaldatensatz wird eine eigene KML-/GeoJSON-Grenze angeboten; es werden keine
amtlichen Linien oder vollständige DACH-Abdeckung erfunden.

«Mein Standort anzeigen» fragt im Webbrowser nach einem Klick einmalig die
Position ab. Gemeldete Genauigkeit und tatsächlicher Zeitstempel werden angezeigt;
keine kontinuierliche Verfolgung, automatische Speicherung oder Wetteranfrage.
Ein neuer manueller Kartenintent verwirft eine noch laufende Standortsuche.
Die bestehenden nativen App-Versionen haben keine Standortdeklarationen; diese
WebViews starten keinen Standortabruf und bieten stattdessen den Browser oder
einen selbst gewählten Kartenpunkt an. Es wurde kein nativer Build veröffentlicht.

Technische Originalquelle: W3C, Geolocation, Fassung 18. November 2026,
https://www.w3.org/TR/geolocation/ — tatsächlich gelesen: Einmalabruf,
Browserfreigabe, Optionen, Fehler, Zeitstempel und gemeldete Genauigkeit.
Hohe Genauigkeit ist eine Anfrage, keine Zusicherung einer GPS-Messung.

Unabhängige ReactDOM-Prüfungen verwenden isolierte Konten, Positionen, native
Callbacks, Dateien und eigene API-Doubles. Geprüft werden auch Raw-URL-, Konto-,
Revier-, Panelticket-, Formularsession- und echte Unmountgrenzen sowie ausdrücklich
übernommene Entwürfe. Importvorschauen bleiben an das aktuelle Grenzpanel gebunden.
Die bisherigen Daten-/Geometriegrenzen, Provenienz und Speicherrevisionen bleiben.

Der Desktop-/Browserzugriff war verweigert. Quellcode-, DOM-, CSS-Budget-, Build-
und Auslieferungsprüfungen sind keine visuelle Handy- oder Live-GPS-Prüfung.
Keine echten Standortdaten, Google-/Wetterabrufe oder Benachrichtigungen wurden
für diese Tests verwendet. Google Maps bleibt an die vorhandene ausdrückliche
Betreiberkonfiguration gebunden; Abrechnung oder Kontorechte wurden nicht geändert.

# Mein Revier: kartenbetonte Bedienung

Datum der technischen Prüfung: 29. November 2026. Gestaltung nach der vom Betreiber gelieferten Kartenapp-Referenz, mit eigenem Jagdlatein-Aufbau und vorhandenen Funktionen. Keine kopierten Bildschirmaufnahmen, Kartenbilder, Texte oder Marken des Referenzanbieters.

## Verhalten

Der erste bereite Einstieg in ein vorhandenes Revier zeigt die Karte. Die bisherige Übersicht bleibt ausdrücklich unter ansicht=uebersicht erreichbar. Im gemeinsamen unteren App-Dock erscheinen nur für die genaue Route /mein-revier Karte, Einträge, Plan, Gruppe und das bestehende Menü. Alle sieben Revierbereiche, Zurück und der Lernbereich bleiben erreichbar. Andere Routen behalten ihre bisherige Navigation. Es wird kein zweiter fester Dock erzeugt.

Die Kartenansicht hat eine kompakte Revierwahl, Info/Wetter, Grenzverwaltung, Ebenen, Zoom, Gesamtansicht und einen Plusknopf. Norden ist oben; es gibt keinen vorgetäuschten Gerätestandort oder magnetischen Kompass. Nahe eigene Einträge werden zusammengefasst und auf ausdrückliches Öffnen als Liste gelesen. Bei fehlender Grenze kann die Ansicht vorhandene echte Eintragspositionen einpassen; daraus wird keine neue Grenze erzeugt. Ohne Grenze und Einträge ist die lokale Ausgangsansicht ein DACH-Ausschnitt.

Der Plusknopf bereitet lediglich eine Position für das vorhandene Eintragsformular vor. Erst ein tatsächlich passender URL-Commit mit derselben vollständigen Zielquery übernimmt sie. Ein abweichender View, Revier-, Query- oder Hashkontext verwirft den alten Punkt. Eine abgelehnte Navigation speichert nichts. Konto- und Revierdaten werden weiterhin nur ausdrücklich und revisionsgebunden gespeichert. Quellen, amtliche Datenstände, Lizenzen und Google-Earth-Dateien werden durch die Gestaltung nicht verändert.

Die Karte liegt im normalen Dokument, damit der vorhandene Seitenstart bei einer Auswahl weiterhin nach oben führt. Grenzimport bleibt ein einzelner aufklappbarer Dokumentbereich. Eine erfolgreiche Übernahme führt zur Karte und zur sichtbaren Speicheraufforderung zurück. Während einer Kartenwerkzeug-Auswahl werden überlagernde Statusflächen verborgen und nach dem Schliessen wieder angezeigt. Der runde Chatlauncher bleibt erreichbar und liegt in der Kartenansicht links unter der Revierwahl, ausserhalb der Pflichtquellenangaben.

## Optionaler echter Kartenhintergrund

Die eigene Grenz- und Eintragsdarstellung funktioniert ohne externen Kartenabruf. Ausschliesslich nach «Kartenhintergrund laden» werden sichtbare Standard-Strassenkartenkacheln von https://tile.openstreetmap.org/{z}/{x}/{y}.png als Browserbilder geladen. Dies sind keine Luftbilder und keine Live-Satellitenaufnahmen. Die beschränkte Ansicht lädt höchstens 32 aktuelle Kacheln, ohne Vorladerand, Kachelsuche, Hintergrundscan, Proxy, Downloadarchiv oder Offline-Kartenfunktion. Browsercache und die vorhandene HTTP-Referrer-Policy strict-origin-when-cross-origin bleiben erhalten. Es werden keine Cache-Buster, no-cache-Header oder fremden User-Agents eingefügt.

Vor dem Klick wird erklärt, dass OpenStreetMap IP-Adresse und Kartenausschnitt erhält. Der Ausschnitt kann die Revierlage erkennen lassen. Reviername, Konto-Adresse, genaue Grenzgeometrie und Pin-/Kommentartexte werden nicht an den Kartendienst übertragen. Die Entscheidung liegt nur im Arbeitsspeicher dieser Kontobindung/Revier-/URL-Lebenszeit und wird nach einem Wechsel nicht automatisch übernommen. Eine Geräteortung und neue Push-/E-Mail-Anmeldung finden nicht statt. Alte Ereignisse nach Abmeldung, Browser-URL-Wechsel, Grenzersatz, Revierwechsel oder Unmount können keine Freigabe oder neue Aktion starten. Ein Logout-Latch wird nicht durch einen blossen Scopewechsel derselben alten Kontokennung aufgehoben.

© OpenStreetMap contributors und die Herkunft einer übernommenen Reviergeometrie bleiben direkt an der Karte sichtbar. Änderungen an solchen Geometrien werden gekennzeichnet. Die reguläre und eigenständige Datenschutzerklärung enthalten denselben neuen Datenflusshinweis. Der Kartendienst ist eine freiwillige, bestmöglich verfügbare Zusatzansicht; aus ihm wird weder eine amtliche Reviergrenze noch eine Jagdberechtigung abgeleitet. Die bestehende unvollständige DACH-Grenzabdeckung und die weiterhin deaktivierte automatische Meldungsfunktion werden nicht als erledigt ausgegeben.

## Technische Prüfung und Grenzen

Reine Web-Mercator-Funktionen prüfen vollständige Flächen und Eintragsausschnitte, Vorwärts-/Rückprojektion, Zoom 3–18, Pan-Grenzen und das begrenzte sichtbare XYZ-Raster. Echte ReactDOM-/StrictMode-Tests verwenden nur synthetische Konten, Reviere und lokale Netzwerk-/Viewport-Doubles. Sie überprüfen Freigabe, Parent-/URL-/Kontogrenzen, Logout, Unmount, Resize-Cleanup, Cluster, Ebenen, Fehler und die reine Vorbereitung des Eintragsformulars. Bestehende History-, Menü-, PageMenu-, Speicher-, Import- und Datenschutzprüfungen bleiben erhalten; geänderte Darstellungsannahmen werden auf die echte neue Renderer-Grenze angepasst.

Es wurden keine echten Tileabrufe oder automatisierten Headless-Kartenbewegungen durchgeführt. Das Computerinventar scheiterte mit «GetCursorPos: Zugriff verweigert». Es wurde kein alternativer Browserzugriff über Shell gestartet und keine visuelle Handy-/Geräteprüfung behauptet. Die Veröffentlichung erfordert zusätzlich Produktionsbuild, tatsächliche Versions-/Ressourcenprüfung und eine unabhängige Gegenprüfung. Die jeweiligen vollständigen Laufprotokolle liegen ausserhalb des Repositorys im Chat-Arbeitsordner work/revier-style-nov29.

## Tatsächlich gelesene Originalquellen

- OpenStreetMap Foundation: https://operations.osmfoundation.org/policies/tiles/ – sichtbare Attribution, Browser-Referer und Cache, ausschliesslich aktuell betrachtete Kacheln; kein Prefetch, Kartenarchiv oder Offline-Download.
- OpenStreetMap Foundation: https://osmfoundation.org/wiki/Privacy_Policy – technische Daten bei Nutzung der Dienste; im Produkt und beiden Datenschutzdokumenten verlinkt.
- Bestehende, bereits geprüfte Revier-Geometrie- und KML-Quellen bleiben unverändert. Für dieses Gestaltungspaket wurden keine neuen Rechtsaussagen, Jagdzeiten, Lehrfotos oder fachlichen Prüfdaten hinzugefügt.

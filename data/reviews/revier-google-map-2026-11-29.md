# Revierkarte: Fingerzoom und vorbereitete Google-Maps-Einbindung

Prüfung am 29. November 2026. Dies ist eine technische Kartenprüfung, keine
Bestätigung aller Reviergrenzen oder einer aktuellen Jagdberechtigung.

## Verhalten und Freigabegrenze

Die bestehende Karte unterstützt kontinuierliches Zweifinger-Zoomen und
Verschieben um den Fingermittelpunkt. Die öffentlichen XYZ-Bilder behalten
ganzzahlige Quellstufen; Rasterbilder und vollständige Grenzringe werden
gemeinsam skaliert. Eine Zweifingergeste legt keinen Eintrag an.

Eine zusätzliche Google-Maps-Hybridkarte ist technisch vorbereitet. Sie wird
nur angeboten, wenn **beide** Bereitstellungseinstellungen gesetzt sind:

- `NEXT_PUBLIC_REVIER_GOOGLE_MAPS_ENABLED=true`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` mit einem eigenen geeigneten Browserkey.

Ohne diese Einstellungen bleibt die bestehende Karte funktionsfähig und es
wird kein Google-Skript geladen. Auch mit Konfiguration erfolgt das Laden erst
nach dem ausdrücklichen Anbieter-Klick in der aktuellen Revieransicht.
Der Quellcode enthält keinen Schlüssel. Ein Firebase-Schlüssel wird nicht
zweckentfremdet. Eine Abrechnungsaktivierung wurde hier nicht vorgenommen.

Google Maps JavaScript API verlangt ein geeignetes Google-Cloud-Projekt mit
aktiver Abrechnung. Vor Produktivaktivierung sind Betreiberfreigabe,
API-Beschränkung auf Maps JavaScript API, passende HTTPS-Referrer, gewünschte
Quoten und Kostenkontrolle erforderlich. Budgetwarnungen sind kein Ausgabenstopp.
Nicht ungeprüft einen Demo- oder unbeschränkten Schlüssel einsetzen. Die
bestehende App lädt Jagdlatein über HTTPS; für abweichende lokale WebView-URLs
muss die zulässige Schlüsselbeschränkung separat geprüft werden.

## Darstellung und Daten

Google dient als Bildhintergrund und als Renderer der vorhandenen Daten.
Die Datenebene verwendet vollständiges GeoJSON mit Polygonen, Teilflächen und
Löchern. Gültige dreidimensionale Importgrenzen werden ausschliesslich für die
flache Anzeige auf Längen-/Breitengrad projiziert; jeder Ringpunkt und die
unveränderte gespeicherte Originalhöhe bleiben erhalten. Aktives Revier,
weitere eigene Reviere, amtliche Grenzobjekte und
Banngebiete bleiben verschieden gekennzeichnet. Die native Kartenbedienung
erlaubt Fingerzoom. Karte und Datenebene werden bei Kamerabewegungen aktualisiert,
statt für jede Bewegung eine neue kostenpflichtige Karteninstanz zu erzeugen.

Das SDK erhält Koordinaten, Darstellungsrollen und kurzlebige laufende Nummern.
Namen, Kommentare, Konto-Adressen und Originalkennungen bleiben ausserhalb des
SDK. Das bedeutet ausdrücklich **nicht**, dass Google die Grenz- oder
Eintragskoordinaten nicht verarbeitet. Der Ladehinweis und beide
Datenschutzerklärungsvarianten erklären diesen Unterschied zum Rasterdienst.
Google-Logo, Anbieter- und Rechtshinweise dürfen nicht verdeckt werden.

Es werden keine Google-Kacheln nachgebaut, gespiegelt, vorausgeladen oder als
Offlinearchiv angelegt. Weder Places, Street View noch die entfernte
DrawingManager-Bibliothek werden benötigt. Eine Kartenfreigabe löst keine
Geräteortung, Eintragsübernahme, Speicherung oder Nachricht aus.

SDK-Laden und Karteninstanz besitzen getrennte Lebenszeitgrenzen. Späte
Fortsetzungen erzeugen nach Abmeldung, Routen-, Revier- oder Anbieterwechsel
keine neue Karte. Skript-, Zeitüberschreitungs- und Authentifizierungsfehler
werden behandelt. Abschalten entfernt die Karteninstanz und Datenobjekte;
bereits ausgeführte Fremdsoftware ist dadurch nicht vollständig aus der Seite
entladen. Dafür ist ein Neuladen oder Schliessen der Seite erforderlich.

## Abdeckung

Amtlich eingebunden bleiben die bereits geprüften Quellen für Zürich, Luzern
und den Kreis Wesel. Es gibt keine vollständige CH/A/D-Abdeckung. Google Maps
liefert selbst keinen vollständigen Katalog von Jagdreviergrenzen.

Die zusätzliche reine Quellenrecherche zu Krefeld ergab 24 Originalobjekte,
von denen der vorhandene Geometrieprüfer 21 unterstützt und drei ausdrücklich
ablehnt. Sie werden in diesem Paket nicht integriert oder still gekürzt.
St.Gallen wird wegen nicht geklärter Nutzung im kostenpflichtigen Angebot und
alter Pachtperiodenmetadaten zurückgehalten. Thurgau bleibt ein noch nicht
vollständig geprüfter Kandidat. Die Recherchebelege liegen ausserhalb des
Repos unter `work/revier-google-nov29` im Chat-Arbeitsordner.

## Tatsächlich gelesene Originaldokumentation

- [Google: Maps JavaScript API laden](https://developers.google.com/maps/documentation/javascript/load-maps-js-api)
- [Google: Data Layer und GeoJSON](https://developers.google.com/maps/documentation/javascript/datalayer)
- [Google: Gesten und Zoom](https://developers.google.com/maps/documentation/javascript/interaction)
- [Google: Kartenarten](https://developers.google.com/maps/documentation/javascript/maptypes)
- [Google: Nutzung und Abrechnung](https://developers.google.com/maps/documentation/javascript/usage-and-billing)
- [Google: aktuelle Preisliste](https://developers.google.com/maps/billing-and-pricing/pricing)
- [Google: Schlüsselbeschränkungen](https://developers.google.com/maps/api-security-best-practices)
- [Google: Datenschutz](https://policies.google.com/privacy)
- [Google Maps: Nutzungsbedingungen](https://www.google.com/help/terms_maps/)

Ausführliche, unabhängig gelesene Originalquellenrollen: 27 Dokumente im
externen Bericht `work/revier-google-nov29/google-source-review.json`.
Offline-Tests verwenden synthetische Geometrien und ein isoliertes SDK-Double;
sie belegen keine echte Google-Kartenladung oder visuelle Geräteprüfung.

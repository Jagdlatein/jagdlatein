# Bern: amtliche Wildräume

Quellenprüfung und Originaldaten-Aufbereitung: 12. Dezember 2026. Diese Prüfung betrifft die neue Berner Kartenebene, nicht sämtliche Jagdlatein-Inhalte oder heutige Jagdberechtigungen.

## Bedeutung und Grenzen

Die 17 Wildräume sind Perimeter für die grossräumige Wildbewirtschaftung im Patentkanton Bern. Sie sind keine privaten Pachtreviere. Die Wildraumebene weist keine Schutzgebietsregeln aus; überlagernde Schutzgebiete und örtliche Regeln sind gesondert zu prüfen. Kein Wildraum ist aus dieser Ebene als eigenes Jagdrevier übernehmbar. Eine dargestellte Fläche bestätigt keine Jagdberechtigung.

Die Quelle nennt als Nachführung **1. Januar 2026**, als Publikation **8. Januar 2026**. Das am 12. Dezember erzeugte Metadaten-PDF und die spätere Aktualisierung anderer Geodienst-Ebenen werden nicht als neues Grenzdatum ausgegeben. Der GeoPackage-interne `last_change`-Wert lautet `2025-12-18T21:12:15.916Z`.

Die vollständige Veröffentlichung enthält 17 Objekte, 20 Polygonteile, 22 Ringe und 36 370 Positionen. Der unveränderte bestehende Geometrieprüfer unterstützt 16 Objekte. Wildraum 2, **Berner Jura Ost**, enthält eine nicht unterstützte Originalgeometrie. Er bleibt in der Vollständigkeitszählung erhalten und wird ohne Form ausgewiesen. Keine Reparatur, Vereinfachung oder teilweise Übernahme.

## Originalquelle, Nutzungsbedingungen und Einordnung

1. [Kanton Bern: Wildräume, vollständiges Metadaten-PDF](https://www.geo2.apps.be.ch/de/pdf/layer/WILDR), sieben Seiten tatsächlich gelesen. Angaben zu Zweck, Nachführung, Publikation, öffentlicher Klasse A, Quelle, LV95, Attributen und Download. [Metadaten für die Onlinekarte](https://www.agi.dij.be.ch/de/start/geoportal/geodaten/detail.html?code=WILDR&type=layer).
2. [Amtliche Produktmetadaten als JSON](https://www.metawarehouse.apps.be.ch/geoportal_geoproduct?code=eq.WILDRAUM) und [STAC-Collection](https://geofiles.be.ch/geoportal/pub/stac/de/WILDRAUM/collection.json?.language=de-CH), tatsächlich gelesen. Sie bestätigen die konkrete öffentliche Download- und Internetpublikationsfreigabe. Mehrere Angebote derselben Organisation sind keine unabhängige zweite Vermessung.
3. [Nutzungsbedingungen kantonaler Geodaten](https://geofiles.be.ch/internet/geo/geodaten/agi-dv-nutzungsbedingungen-de.pdf), vier Seiten, Bearbeitungsdatum 20. Januar 2026, tatsächlich vollständig gelesen. Private und gewerbliche Nutzung sowie Reproduktion öffentlicher Daten mit Quellenvermerk sind erlaubt. Online ist die Verknüpfung zu den zugehörigen Metadaten sicherzustellen. Bei Weitergabe sind Empfänger über die Bedingungen zu informieren. Die abgegebenen Daten entfalten keine Rechtswirkung. Diese Bedingungen werden **nicht** als Creative-Commons-Lizenz bezeichnet.
4. [Amtlicher GPKG-Originaldownload](https://geofiles.be.ch/geoportal/pub/download/WILDRAUM/wildraum.gpkg.zip), tatsächlich bezogen. ZIP: 826 161 Bytes, SHA256 `3044fa94a504d0f2e47ca63b10f771ac63713851d64b9382296dcea84118d205`. Enthaltenes GeoPackage: 733 184 Bytes, SHA256 `1afd10b4eb6271f6edd428a55bb9be0acb151fcdb4bd638199471891ea5e12ab`.
5. [BAFU: Jagd, Abschnitte Jagdsysteme und Patentjagd](https://www.bafu.admin.ch/de/jagd), tatsächlich gelesen. Die unabhängige Bundesstelle ordnet Bern dem Patentjagdsystem zu. Dies stützt die Trennung von privaten Pachtrevieren; es bestätigt nicht unabhängig die einzelnen Koordinaten.
6. [Vorstehhundjägerverein des Kantons Bern: Wildräume](https://www.vhjv.ch/jagd/wilrdaeume), tatsächlich gelesen. Der Verein nennt 17 Wildräume und verweist auf die amtliche Jagdkarte. Auch dies ist keine zweite Vermessung und keine Bestätigung aktueller einzelner Jagdregeln.

Das heruntergeladene ZIP enthält zusätzlich Nutzungsbedingungen mit Bearbeitungsdatum 24. März 2021. Auch diese vier Seiten wurden vollständig gelesen. Die für diese Veröffentlichung wesentlichen Vorgaben stimmen mit der aktuell verlinkten Fassung vom 20. Januar 2026 überein: freie private und gewerbliche Nutzung öffentlicher Daten, Quellenvermerk und Metadatenverknüpfung, Weitergabe der Bedingungen, keine Rechtswirkung. Der ältere Beileger wird nicht als aktuelle Fassung ausgegeben.

Pflichtvermerk: **Wildräume des Kantons Bern © Jagdinspektorat des Kantons Bern**. Kurzer Vermerk und Metadaten-/Bedingungslinks bleiben in der Karte sichtbar; ergänzende vollständige Informationen stehen in den bestehenden geschlossenen Quelldetails.

## Reproduzierbare Aufbereitung

`scripts/prepare-revier-bern-snapshot.py` liest ausschliesslich das lokal bereitgestellte, exakt gepinnte amtliche ZIP. Parameter: `--runtime` mit dem vorhandenen isolierten pyproj-3.7.2-Verzeichnis, `--archive` mit dem Original-ZIP, `--output` mit einer neuen Ausgabedatei und `--report` mit einem neuen Prüfbericht. Keine Netzwerkfunktion, kein neuer Paketbezug und kein Überschreiben vorhandener Ausgaben.

LV95 / EPSG:2056 wurde mit bestehendem PROJ 9.5.1 und der ausdrücklich geprüften Operation EPSG:1676 nach WGS84 / EPSG:4326 umgerechnet. Alle ursprünglichen Teile, Ringe, Punkte und deren Reihenfolge bleiben erhalten. Die öffentliche Wildraumnummer `wrnr` und die genauen deutschen/französischen Namen bleiben erhalten. Exporter-spezifische `fid`/`objectid` und nicht benötigte Flächenattribute werden nicht in die Anwendung kopiert. Die aktuellen Metadaten nennen andere `OBJECTID`-Werte als das GPKG; deshalb bildet die Wildraumnummer die datierte semantische Kennung. Eine dauerhafte Kennung über alle zukünftigen Veröffentlichungen wird nicht versprochen.

Die Operationsmetadaten nennen 1 m; dies ist keine Genauigkeitsangabe der ursprünglichen Wildraumgrenzen. Die maximale numerische Rückabweichung von rund 0,00129 m prüft nur die Rechenkonsistenz. Quellengenauigkeit und heutige Rechtsgültigkeit werden daraus nicht abgeleitet.

Der feste Abrufvermerk `2026-12-12T07:35:41.543Z` stammt vom lokalen Empfang des tatsächlich heruntergeladenen ZIP (Dateierstellungszeit in UTC). Er ist weder ein behaupteter HTTP-`Date`-Header noch das Erhebungsdatum, eine neue fachliche Zertifizierung oder eine spätere Live-Abfrage. Cache- und Kartenaufrufe erhalten diesen ursprünglichen Beleg.

Die resultierende vollständige JSON-Datei enthält 1 392 940 Bytes; SHA256 `13c73f4d887dbf3f6dbff6f9e9e972a777660380fc31dd234e39959a39a38584`. Das serverseitige Modul lädt sie nur bei einer passenden Berner Anfrage. Es gibt keinen Laufzeit-WFS- oder Anbieter-Fallback. Die vollständigen Inhalte und Herkunftsangaben sind zusätzlich unter `JSON.stringify` gepinnt. Der unveränderte globale Geometrieprüfer und die 13 bisherigen Quellenprofile bleiben erhalten. Bern erhält ausschliesslich eine eigene endliche Grenze von 17 Objekten, 40 000 Positionen, 2 MiB dekodiert, 1 MiB komprimiert und vier Millionen Prüfoperationen.

Der offiziell verlinkte WFS lieferte bei der einen öffentlichen Prüfung eine ArcGIS-Anwendungsfehlermeldung. Er wurde nicht erneut versucht; keine Anmeldung oder Schutzumgehung. Die Geometrie stammt ausschliesslich aus dem freien Originaldownload. Es wurden keine Personendaten, privaten Revierdaten, Konten, Nachrichten oder kostenpflichtigen Dienste verwendet.

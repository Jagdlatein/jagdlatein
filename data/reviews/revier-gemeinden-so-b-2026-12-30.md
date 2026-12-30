# Mein Revier · Gemeinden in Solothurn und im Burgenland

Geprüft am 30. Dezember 2026. Die Suche gruppiert bereits verfügbare Revierumrisse anhand veröffentlichter Attribute. Ein Tipp rahmt die passenden Umrisse gemeinsam ein. Er legt kein Revier an und ändert keine eigene Grenze. Die Suche bleibt lokal. Die Daten weisen weder aktuelle Pachtgrenzen noch Jagdrechte nach.

## Solothurn

Der separate Abgleich des Kantonsdienstes für die Suchhilfe beschränkte sich auf `nummer`, `aname` und `gemeinden`. Die 72 Paare aus Nummer und Originalname stimmen mit dem bestehenden Katalog überein. Sechs Schongebiete bleiben ausgeschlossen. Die 66 Reviere nennen 345-mal eine Gemeinde, davon nennen 63 Reviere mehrere Gemeinden. Die 107 verschiedenen Schreibweisen der Quelle sind keine heutige Gemeindezählung. Die Anzeige behält den Zusatz «(SO)» bei allen zehn betroffenen Namen. Eine Suche ohne den Zusatz findet dieselben Einträge. Die Suche nach «Olten» erfasst ausschliesslich entsprechend zugeordnete Reviere, «Wangen bei Olten» bleibt separat suchbar.

Die Geometrieabfrage der bestehenden App lieferte beim Kontrollabruf am 30. Dezember um 13:39 MEZ 72 Objekte. 59 der 66 Revierumrisse bestanden die bestehende Geometrieprüfung. Bei den Nummern 8, 16, 17, 27, 29, 49 und 58 blieb der Umriss gesperrt. Jede der 107 Gemeindebezeichnungen hatte mindestens einen darstellbaren Umriss. Zwei der sechs getrennt geführten Schongebiete blieben ebenfalls ohne darstellbare Geometrie. Die Suchhilfe verwendet jeweils den geladenen Stand, keine festgeschriebene Trefferzahl. Der 1. März 2023 ist das Datum im Katalog. Der Zeitpunkt des Abrufs gibt keine Auskunft über die letzte Änderung einer einzelnen Grenze.

## Burgenland

Die Karte zeigt den Stand der Jagdgebietsfeststellung 2021. Am 22. Dezember 2026 wurde der vorhandene Originalexport abgerufen. Die Kontrolle umfasste alle 484 Quellobjekte, ihre Kennungen und die aus den Originalattributen gebildeten Namen. Die Referenzfläche in Apetlon mit der Kennung 187 bleibt ausserhalb der Reviersuche. Für 483 Revierobjekte sind die Felder GEMNR, GEMNAME, BEZNR und BEZNAME über die Quell-ID, die Gemeinde und die Art der Jagd zugeordnet. 424 Umrisse sind wählbar. Von den 170 Gemeinden haben 159 mindestens einen solchen Umriss. Bei den anderen bleiben die Treffer mit ihrem Hinweis auf die fehlende Geometrie in der Liste.

Die neun Bezirksnummern kommen auch als Quell-IDs vor und acht Bezirksnamen zugleich als Gemeindenamen. «Oberwart» bezeichnet die Gemeinde. «Bezirk Oberwart» und «Bezirk 109» bezeichnen die Bezirksgruppe. «109» findet das Quellobjekt in Deutsch Schützen-Eisenberg. «Gemeinde 10917» wählt die Gemeinde Oberwart. Die Gruppen zeigen die zugeordneten Umrisse ohne ergänzte Verwaltungsgrenzen.

## Kontrolle

Unabhängige Kontrollen verglichen die Zuordnungen mit den Originaldaten. Für Solothurn wurden dieselben drei Attribute vom Kanton zweimal unabhängig ausgelesen. Die Prüfsummen belegen die Übereinstimmung mit dem veröffentlichten Material. Sie ersetzen keine unabhängige Vermessung. Die bestehende Geometrieübertragung und die Speicherformate blieben unverändert.

- Solothurn, gefilterte WFS-Antwort ohne Geometrie, SHA-256 `3cf607b06bcd70996beadcce65eb474fc531986c5e74d4b53238f43cc92681e7`.
- Solothurn, Nummer auf Originalfeld der 66 Reviere, SHA-256 `54a80f9f4ba283dbe89d36b12e0c585115e9e654c624049cfbb9878fb4bc8c3b`.
- Burgenland, ZIP des Landes, SHA-256 `ebd2a5e6aa5d22e683655465c65ee96c256a832f404f677d881d0bf2b7ed7bd5`. Bestehende WGS84-Vorstufe `0c7e9edbfb0cebb3819e021e594c2eac78a14b6665f2afff5f60c15d509819c3`.
- Burgenland, Quell-ID auf vier Originalattribute der 483 Revierobjekte als Zeichenketten, SHA-256 `fecf09ea81cfc1bb4fc0da5c507248ae505aebcbf73a7d4f2d897dceaeb092e6`.

## Quellen und Nutzung

- [Kanton Solothurn, Amt für Wald, Jagd und Fischerei · Jagdreviere und Jagdbanngebiete](https://data.geo.so.ch?filter=ch.so.awjf.jagdreviere). [Gemeindefeld im kantonalen WFS](https://geo.so.ch/api/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=ch.so.awjf.jagdreviere&PROPERTYNAME=nummer%2Caname%2Cgemeinden&MAXFEATURES=100&OUTPUTFORMAT=application%2Fvnd.geo%2Bjson) für die Suche aufgeteilt und zugeordnet. [Katalog der Ressource](https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere-und-jagdbanngebiete2) und [freie Nutzung](https://opendata.swiss/de/terms-of-use#terms_open). Kommerzielle Verwendung erlaubt, Quellenangabe empfohlen.
- [Land Burgenland · Jagdgebiete 2021](https://www.burgenland.at/service/open-government-data/bestandsliste/detail/jagdgebiete-2021-burgenland/) · [BEV GIS-Grid 2021](https://www.bev.gv.at/Services/Produkte/Grundlagenvermessung/GIS-Grid.html) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Jagdlatein hat für die Suche die veröffentlichten Gemeinde- und Bezirksfelder ausgewählt und gruppiert. Bestehende Umrechnung nach WGS84 und gesperrte Geometrien unverändert.

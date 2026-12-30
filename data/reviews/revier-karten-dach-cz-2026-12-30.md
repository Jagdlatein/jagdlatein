# Mein Revier · Karten für DACH und Tschechien

Prüfung vom 30. Dezember 2026. Die Regionswahl öffnet einen Kartenausschnitt. Ob Grenzen in Jagdlatein sichtbar sind und als eigenes Revier übernommen werden können, entscheidet die jeweilige Quelle. Ein Kartenausschnitt enthält keine Reviergeometrie und belegt keine Jagdberechtigung.

## Bedienung und Reichweite

- In der Revierauswahl bleiben die bisherigen Quellen und datierten Fassungen einzeln anwählbar. Der Stand nach dieser Ergänzung umfasst unter anderem zehn Schweizer Kantone, drei österreichische und fünf deutsche Bundesländer mit mindestens einer eingebundenen Ebene. Das schliesst Archive, Orientierungsebenen und einzelne Kreise ein. Die Zählung beschreibt keine flächendeckende Abdeckung.
- Für die übrigen 16 Kantone, sechs österreichischen und elf deutschen Bundesländer öffnet sich die Karte am jeweiligen Ort. Der Link zur Karte oder zur zuständigen Stelle ist als solcher beschriftet. Im Saarland führt er zum Regionalverband Saarbrücken, in Thüringen zur Stadt Gera. Die Tiroler Jagdteilgebiete sind nur im externen Kataster verlinkt. Vor einer Übernahme ist die [Mitteilung an das Land](https://www.tirol.gv.at/data/nutzungsbedingungen/) zu berücksichtigen.
- Tschechien hat eine Gesamtansicht und 14 Regionen. «Grenzen laden» blendet die Orientierungskarte ein. Für die Auskunft zum Namen ab Zoomstufe 10 näher zoomen und auf die Karte tippen. Bei mehreren Treffern erscheinen die einzelnen Namen und Kennungen. Der Wert «nehonební» ist direkt als Nichtjagdfläche erläutert. Es gibt keine automatische Auswahl des ersten Treffers.
- Die tschechische Vorschau hat weder GPS noch eigene Reviereinträge, Wetterübermittlung oder Übernahme in ein Konto. Die Ortssuche in dieser Vorschau berücksichtigt tschechische Orte. Länder der Prüfung, gespeicherte Reviere und Berechtigungen bleiben unverändert.

## Verifikation

Die Geometrie des Kartenausschnitts wurde mit den amtlichen Extrema verglichen. Die Programmtests verwenden isolierte Browser-, Karten- und HTTP-Simulationen. Ein Test vertauscht den Herner Katalog mit der Münsteraner Auswahl desselben Bundeslandes. Die Vorschau muss die fremden Umrisse ausblenden. Die Prüfung des NLI-Kartendienstes benutzte öffentlich gewählte Rasterpunkte ohne Gerätepositionen. Sieben Zoomstufen lieferten Bilder. 22 reale Punktantworten enthielten 15 Mehrfachtreffer und eine leere Liste. Unter anderem trafen in Pardubice ein Revier und eine mit «nehonební» bezeichnete Fläche zusammen. Die Prüfung bestätigt den Dienst an diesen Stichproben. Es fand kein Test mit privaten Gerätepositionen statt.

## Quellen und Bearbeitung

### Tschechien

Die [WMS-Nutzungsbeschreibung des Národní lesnický institut](https://nli.gov.cz/portfolio/webove-mapove-sluzby/) sieht Anzeige in webbasierten Kartenanwendungen vor. Der [amtliche WMS](https://geoportal.nli.gov.cz/wms_mysl/WMService.aspx?SERVICE=WMS&REQUEST=GetCapabilities) liefert Honitby_hranice in EPSG 3857. Jagdlatein lädt die originalen Bildkacheln erst nach Aktivierung vom Anbieter und fragt beim Tippen höchstens fünf Namen und Kennungen ab. Dabei erhält NLI die IP-Adresse und die öffentlichen Rasterausschnitte, bei einer Punktabfrage auch den angetippten Bildpunkt. Kein Export der Ebene, keine eigene dauerhafte Kopie oder Vektorisierung. Die Aktivierung endet mit dem Regionswechsel. Hinweise zur Datenübertragung stehen in der Vorschau und in der Datenschutzerklärung.

[Hinweise des NLI](https://nli.gov.cz/portfolio/data-o-myslivosti/) und [Landeskarte](https://ga.nli.gov.cz/DsNli/Mysl/) erläutern die unverbindliche Übersicht. Änderungen werden freiwillig gemeldet. Für verbindliche Abgrenzungen ist die zuständige Stelle massgebend. Siehe auch [Landwirtschaftsministerium, § 29](https://mze.gov.cz/public/portal/mze/legislativa/vap51914-8938).

### Herne, Nordrhein-Westfalen

Die [Stadt Herne](https://geodaten.herne.de/geoserver/jagd/jagdbezirke?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetCapabilities) veröffentlicht die drei Ebenen unter [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0). Die Bezeichnungen wurden im [GovData-Katalog](https://data.gov.de/suche?sourceportal=ec74990f-c51f-4378-845d-132b1f75a550&tags=herne&tags=jagd&type=all) abgeglichen. Die beiden Nachweise beziehen sich auf dieselbe städtische Quelle. Abruf 30.12.2026, fachliche Aktualität offen.

| Ebene | Objekte | Stützpunkte | Einordnung |
| --- | ---: | ---: | --- |
| jagdbezirk | 1 | 2716 | Gemeinschaftlicher Jagdbezirk Herne |
| eigenjagdbezirkrvr | 1 | 204 | Eigenjagdbezirk RVR, Resser Wald |
| befriedete_bezirke | 22 | 1085 | Befriedete Bezirke, separat bezeichnet |

Die kleinere Jagdfläche überlagert sich fast vollständig mit dem grösseren Umriss. Alle 24 Objekte bleiben reine Orientierung. Die technischen WFS-IDs erhalten als Trennzeichen Bindestriche. Nur Kennungen und Geometrien wurden übernommen. Umrechnung von ETRS89 / UTM 32N nach WGS84 mit Umkehrung der Ringrichtung. Alle 4005 Stützpunkte bleiben erhalten. Die Seitendatei ist mit SHA-256 `57e6db3248d08bcbbc09f28cfef3f1a826411a1c2e455fdb303eb5093bfdf85b` im regionalen Index festgelegt. Der Herne-Test vergleicht alle drei Ebenen mit den unabhängig aus den Originalen berechneten Ringprüfsummen.

### Kartenausschnitte

Verwaltungsgebiete wurden auf das umschliessende Rechteck in WGS84 reduziert und nach aussen auf 0,01 Grad gerundet. Diese Werte steuern ausschliesslich die Ansicht.

- Schweiz, Januar 2026. [©swisstopo, swissBOUNDARIES3D](https://www.swisstopo.admin.ch/de/kantons-bezirks-gemeindegrenzen), TLM_KANTONSGEBIET, [Nutzungsbedingungen](https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste).
- Österreich, 01.04.2026. [© BEV, Verwaltungsgrenzen](https://data.bev.gv.at/geonetwork/srv/api/records/2d7b8f24-deb9-42eb-82f2-c7c1c7ff7075), Katastralgemeinden je Bundesland zusammengefasst, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Deutschland, 01.01.2026. [VG250](https://gdz.bkg.bund.de/index.php/default/open-data/wfs-verwaltungsgebiete-1-250-000-stand-01-01-wfs-vg250.html), © [BKG](https://www.bkg.bund.de) (2026) [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), [Datenquellen](https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf). Alle Landesteile je Bundesland zusammengefasst.
- Tschechien, Abruf 30.12.2026. [© ČÚZK, RÚIAN – VÚSC](https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/Prohlizeci_sluzba_nad_daty_RUIAN/MapServer/17), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [Nutzungsbedingungen](https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-prostorovych-dat-CUZK.aspx).

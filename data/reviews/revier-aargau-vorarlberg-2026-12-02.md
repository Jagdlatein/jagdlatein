# Amtliche Reviergrenzen Aargau und Vorarlberg

Am 2. Dezember 2026 wurden zwei zusätzliche, einzeln geprüfte öffentliche Quellen in die bestehende Revierkarte und Grenzauswahl eingebunden. Das ist keine vollständige DACH-Abdeckung und keine Bestätigung einer Jagdberechtigung. Die sechs bisherigen Quellenprofile bleiben vollständig und in derselben Reihenfolge erhalten. Bestehende Reviere, Einträge, Konten und Abonnements werden nicht geändert.

## Aargau

Der amtliche ArcGIS-Dienst `w_jagdreviere/MapServer/0` liefert 180 vollständige Originalpolygone. Separate Anzahl- und Objektlisten bestätigen den vollständigen Abruf. Angefordert werden ausschliesslich `OBJECTID,NUMMER,NAME` und Geometrie in WGS84; keine Pacht- oder Kontaktfelder. Die ursprünglichen LV95-Koordinaten werden vom amtlichen Dienst umgerechnet, die ausgegebenen Koordinaten bleiben in Jagdlatein unverändert.

Alle 180 Geometrien bestehen den bestehenden Validator mit gemeinsamem Rechenbudget. Ein positives Verzeichnis sämtlicher Originalnummer-/Name-Paare trennt 178 Reviere von den zwei Schonrevieren Nr. 301 «Klingnauer Stausee» und Nr. 900 «Flachsee». Unbekannte oder geänderte Paare erfordern eine neue Prüfung. Schonreviere werden dargestellt, aber nicht über die amtliche Detailfunktion als normale Reviere übernommen. Ihre genaue örtliche Regelung wird dadurch nicht bestätigt.

Das Datum 1. Januar 2019 ist der ausdrücklich dokumentierte Datenzeitstand, kein Datum einer heutigen rechtlichen Prüfung. Der übergeordnete Geobasisdatensatz nennt die Pachtperiode 2019–2026. Die amtliche Neuverpachtungsinformation bestätigt geänderte Grenzen für 2027–2034. Diese Abgrenzung bleibt in Auswahl, Vorschau, Karte und KML sichtbar; die alte Ebene wird nicht automatisch zu einer bestätigten Grenze für 2027. Der Kartenhinweis zur Pachtperiode steht bei sichtbaren Aargauer Grenzen ausserhalb geschlossener Quelldetails.

Der konkrete Bundes-OGD-Katalog kennzeichnet den Datensatz als frei kommerziell nutzbar. Die kantonale KGeoIV §16a Abs.4 lässt bei offenen Verwaltungsdaten die Nutzungseinwilligung als erteilt gelten; §18 erhält Quellen- und Datenschutzpflichten auch für empfangende Dritte. Die AGIS-Bedingungen vom August 2024 sowie der genaue Quellenvermerk «Daten des Kantons Aargau» bleiben erhalten. Kein CC-Lizenzname wird erfunden. Der Pflichtvermerk ist in der Karte sichtbar und bleibt bei Speicherung und KML-Weitergabe enthalten. Die API-Bedingungen nennen höchstens 20 REST-Anfragen pro Minute; jeder vollständige Abruf verwendet drei feste Anfragen und den vorhandenen einstündigen Quellcache samt paralleler Abrufzusammenfassung.

Originalabruf: 4’125’628 Byte, SHA256 `5c11299a8472039c8d8ada9dbcd0d3d7c122f6f259879f79fad862d2e280dcd3`, 103’093 Positionen. Die normalisierte vollständige Kartenantwort wird bei Bedarf begrenzt gzip-kodiert, niemals gekürzt. Unabhängiger Abgleich sämtlicher Originalgeometrien und 180 KML-Rückimporte ist ausserhalb des Repos dokumentiert.

## Vorarlberg

Der in den spezifischen ISO-Metadaten verknüpfte VoGIS-WFS `vogis:reviere` liefert 503 vollständige Originalobjekte, separat durch eine WFS-Zählerantwort bestätigt. Nur Geometrie und die dokumentierten Felder `reviere_,reviere_id,art_neu,gemeinde` werden angefordert. Die Antwort umfasst 7’888’025 Byte und 310’755 Originalpositionen; SHA256 `564ed688e60ebb49890b2c2506b979f1e4a0640d083e0cca359b488b2b15789a`.

503 Grenzobjekte bedeuten nicht 503 nachgewiesene unterschiedliche Reviere. Geschäftskennungen und manche Originalnamen sind mehrfach vorhanden. Die eindeutigen ursprünglichen Featurekennungen bleiben deshalb getrennt; ihre Beständigkeit über Revisionen wird nicht behauptet. Originalnamen werden unverändert angezeigt. 407 Geometrien bestehen die unveränderte strenge Prüfung, 96 bleiben ohne Form. Wiederholte oder berührende Punkte werden nicht gelöscht, zu grosse Flächen nicht vereinfacht. Die Teilabdeckung ist sichtbar.

Der spezifische Metadatensatz gewährt CC BY 4.0 und nennt `(c) Land Vorarlberg` sowie uneingeschränkten öffentlichen Zugang. Die Quellenangabe, der Lizenzlink und der Hinweis auf die amtliche WGS84-Umrechnung bleiben in Karte, gespeicherter Herkunft und KML erhalten. Der 20. April 2026 ist die in den amtlichen Metadaten genannte Datensatzrevision. Er wird ausdrücklich so bezeichnet und nicht als heutige Prüfung jeder Rechtsgrenze ausgegeben.

Nur dieser zusätzliche Adapter besitzt einen gesonderten begrenzten Rahmen von 503 Objekten und 311’000 Originalpositionen. Für jede bisherige Quelle bleiben 500 Objekte und 250’000 Kartenpositionen unverändert. 8 MiB Gesamttransport einschliesslich Zählerantwort, 64 KiB XML, 18 Sekunden, 12 Millionen Geometrieoperationen sowie die bestehenden Einzelgeometriegrenzen bleiben begrenzt. Der originale `next`-Verweis der leeren GeoServer-Zählerantwort zeigt auf `STARTINDEX=0`; nur dieser genaue, nicht nachverfolgte Metadatenwert wird akzeptiert. Eine Fortsetzungsseite ist keine vollständige Kartenebene.

## Gemeinsame Grenzen und Prüfung

Der Gesamtrahmen erlaubt genau acht geprüfte Kataloge: 64 MiB dekodiert, 24 MiB kodierter Transport, 4’003 Katalogobjekte, 2’061’000 Kartenpositionen und acht getrennte Rechenbudgets. Eine neunte Quelle startet ohne erneute Anpassung keine Abrufe. Die Google-Darstellung reserviert zusätzlich zehn eigene Flächen und die aktive Fläche (4’014 Objekte, 2’151’112 Positionen). Kamera, Ausschnitt, GPS, private Namen und Kommentare werden durch amtliche Katalogabrufe nicht übertragen. Die bisherige ausdrückliche Freigabe der Google-Karte und ihre Datenschutzangaben bleiben unverändert.

Tests verwenden ausschliesslich isolierte Provider-, Konto-, Speicher-, Karten- und DOM-Doubles. Die tatsächlichen öffentlichen Adapterabrufe wurden separat durchgeführt. Quelltext-, Geometrie-, Schema-, Transport-, Rollen-, Konto-, Herkunfts-, Export- und Lifecycle-Prüfungen sind keine visuelle Geräteprüfung oder vollständige fachliche Zertifizierung. Es wurden keine Nachrichten versendet, kostenpflichtigen Kartenproben ausgeführt oder Datenbankänderungen vorgenommen.

St.Gallen bleibt über die amtliche Originalkarte erreichbar. Die konkrete öffentliche CC-BY-Zusage ist positiv; ein möglicher separater Bezugvertrag ist weiter ungeklärt. Eine persönliche Einzelbewilligung wird nicht pauschal vorausgesetzt. Das vorhandene Archiv wurde intern datensparsam auf 188 Objekte geprüft, jedoch nicht als neue Kartenebene veröffentlicht. Eine vollständige Einbindung aller Schweizer, deutschen und österreichischen Reviere wird nicht behauptet.

## Tatsächlich gelesene Originalnachweise

- Aargau Datendokumentation und Zeitstand: https://www.ag.ch/geoportal/geodatenshop/Datendokumentation.aspx?Datensatzelement=241 und https://www.ag.ch/geoportal/geodatenshop/Datendokumentation?Datensatzelement=5571
- Aargau spezifischer OGD-Katalog: https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere3
- Aargau öffentlicher Dienst: https://www.ag.ch/geoportal/rest/services/w_jagdreviere/MapServer/0?f=pjson
- Aargau Nutzungsbedingungen: https://www.ag.ch/geoportal/geodatenshop/Nutzungsbedingungen?Typ=NutzungsbedingungenAGIS1 ; KGeoIV, Stand 1. Januar 2026, §§16a/18: https://gesetzessammlungen.ag.ch/api/de/versions/3871/pdf_file
- Aargau 178 Reviere der Periode 2019–2026: https://www.ag.ch/de/medien/medienmitteilungen?mm=jagdreviergrenzen-und-jagdpachteinnahmen-festgelegt-2f9786ee-6f9f-43a1-97d2-ed8ebcfaff0c_de
- Aargau Schonreviere und neue Grenzen 2027–2034: https://www.ag.ch/de/medien/medienmitteilungen?mm=festlegung-der-jaehrlichen-pachtzinseinnahmen-und-der-jagdreviergrenzen-fuer-die-jagdpachtperiode-20272034-844fae64-b3fe-4f07-a9d9-46fe183953e1_de ; Verpachtungsunterlagen: https://www.ag.ch/de/themen/landwirtschaft-tiere/wild-wassertiere/jagd/neuverpachtung-jagdreviere
- Vorarlberg produktspezifische Originalmetadaten mit Lizenz, Revision und Datenverweisen: https://vogis.cnv.at/geonetwork/srv/eng/csw?request=GetRecordById&service=CSW&version=2.0.2&outputSchema=http://www.isotc211.org/2005/gmd&ElementSetName=full&id=bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253
- Vorarlberg dokumentierter Dienst: https://vogis.cnv.at/geoserver/vogis/wfs?service=WFS&version=2.0.0&request=GetCapabilities ; Lizenztext: https://creativecommons.org/licenses/by/4.0/legalcode.de

Rohdaten, HTTP-/Hashnachweise, unabhängige Reviews, Testprotokolle, Build und Auslieferungsnachweise verbleiben im Chat-Arbeitsordner `work/revier-boundaries-dec02`. Rohe Geometrien, fremde Änderungen und Marketingdateien werden nicht mit veröffentlicht.

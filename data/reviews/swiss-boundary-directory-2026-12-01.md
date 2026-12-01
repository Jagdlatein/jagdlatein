# Schweizer Kantone und Solothurner Grenzebene

## Umfang und Aussagegrenzen

Am 1. Dezember 2026 wurden amtliche Einstiege für alle 26 Schweizer Kantone zusammengestellt. Die Auswahl steht in der bestehenden Grenzverwaltung. Sie ändert weder das gespeicherte Revier noch das Prüfungsprofil und löst keinen Datenabruf aus. Allgemeine Geoportale, dokumentierte Themenlinks, Datenseiten und die Zuger PDF von 2020 bleiben als solche bezeichnet. Dies ist keine vollständige Einbindung sämtlicher Kantonsgeometrien und keine neue rechtliche Grenzprüfung.

Die Einteilung folgt der tatsächlich gelesenen Darstellung des Bundesamts für Umwelt und den kantonalen Originalquellen im Verzeichnis: neun Revierkantone, sechzehn Patentkantone und Genf mit Regiejagd. Schutz-, Jagd- und Verwaltungsgebiete in Patentkantonen werden nicht zu privaten Pachtrevieren erklärt. Auch der Originaltitel «Jagdreviere Kt AI» begründet keine private Revierpacht.

Der ausgewählte Kanton zeigt seine wesentlichen Grenzen unmittelbar: insbesondere Zuger Kartenstand 19. Mai 2020, Tessiner Bandite 2021–2026, laufende Neudefinition der jurassischen Managementeinheiten, nicht rechtsverbindlicher Bündner Kartenausdruck und nicht visuell geprüfte Themenansichten. Ergänzende Originalnachweise stehen darunter geschlossen. Keine Kartenansicht, Geodatenkopie oder Auswahl bestätigt eine Jagdberechtigung.

## St. Gallen

Die kantonale Jagdseite nennt St. Gallen als Revierkanton und verlinkt «Jagdreviere im Geoportal» über `https://www.sg.ch/bauen/geoinformation/gi/geodaten/jr.html`. Der tatsächlich aufgelöste Originalverweis `https://www.geoportal.ch/ktsg/map/537?y=2741051.60&x=1255906.40&scale=10000&rotation=0` wird direkt angeboten; die amtliche Zwischenstation bleibt im Nachweis. Kein visueller Nachweis einer angemeldeten Jagdlatein-Kartenansicht oder eines physischen Geräts liegt vor.

Eine direkte kommerzielle Weiterverwendung der SG-Geometrien wird zurückgehalten. Das amtliche Portal `https://daten.sg.ch/api/explore/v2.1/catalog/datasets/jagdreviere` weist CC BY 4.0 und kommerzielle Nutzung mit Quellenangabe aus; der Bundesdatenkatalog nennt freie Nutzung. Die dort exakt verlinkte öffentliche ZIP `Jagdreviere_JR_shp.zip` vom 19. August 2024 enthält jedoch die Datennutzungsbestimmungen vom 6. Dezember 2021. Deren Ziffer 18b beschränkt eigene öffentliche Anwendungen auf unentgeltliche Nutzung und verlangt eine ausdrückliche Genehmigung für Weitergabe und eigene Geodienste. Ziffer 23 verweist zudem auf die aktuellen publizierten Bedingungen. Dieser konkrete Widerspruch ist noch nicht geklärt. Daher keine SG-Kopie, kein SG-Importangebot und kein daraus bereitgestellter KML-Export. Eine individuelle Genehmigung wurde nicht behauptet oder eingeholt.

Der öffentliche Download wurde auf dem von Nextcloud 35 dokumentierten anonymen Gastweg genau für den amtlich verlinkten Ordner und genau eine Datei durchgeführt. Keine Anmeldung, Zugangsdaten, andere Ordner oder gesamte Freigabe wurden verwendet. Die ZIP ist 3 383 494 Byte gross; SHA256 `09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d`. Lizenztext und Datenbeschreibung wurden gelesen; Geometrien und Attributdatensätze wurden nicht für eine Integration übernommen.

## Solothurn

Neu freigegebene Quelle: `ch-so-jagdreviere-20230301`. Der kantonal dokumentierte WFS `https://geo.so.ch/api/wfs` liefert die getrennte Ebene `ch.so.awjf.jagdreviere`. Angefordert werden ausschliesslich `geometry,nummer,aname`, EPSG:4326 und höchstens 100 Objekte. Pacht- und Kontaktfelder werden nicht angefordert. Die separate Ebene `ch.so.awjf.jagdbanngebiete` ist nicht Teil dieses Pakets.

Der Originalabruf enthält 72 vollständige MultiPolygon-Objekte mit 41 374 Positionen: 66 Reviernamen und sechs ausdrücklich mit «Schongebiet » beginnende Originalnamen. Der kantonale Bericht «Waldverjüngung und Wildeinfluss im Kanton Solothurn 2025», datiert 19. März 2026, nennt auf gedruckter Seite 5 ebenfalls 66 Jagdreviere ohne Schon- und Jagdbanngebiete. Dies ist eine fachliche Einordnung der Zählung, keine unabhängige Vermessung oder Bestätigung heutiger Rechtswirkung.

Die Originalnummer bleibt die Objektkennung der App; der interne WFS-Feature-Identifier wird nicht als dauerhaft stabil behauptet. Alle Originalnamen bleiben erhalten. Insbesondere ist Seewen kein Schongebiet allein wegen der Buchstaben «See». Sechs ausdrücklich benannte Schongebiete werden als `special-area` getrennt dargestellt. Sie sind über die amtliche Detail-/Übernahmefunktion nicht als Jagdrevier übernehmbar. Ihre Bezeichnung begründet kein pauschales Jagdverbot; die örtlichen Regeln bleiben gesondert zu prüfen. Eigene importierte Gebietsskizzen sind weiterhin keine amtliche Revierzuteilung.

Die 72 gelesenen Originalnummer-/Originalname-Paare sind ohne Geometrie oder Personendaten als Rollenverzeichnis eingefroren. Parser, Kartenantwort und Auswahlliste verwenden diese genaue positive Zuordnung. Der tatsächliche Providerabruf muss sämtliche 72 bekannten Paare mit 66 Revier- und sechs Schongebietsobjekten liefern; neue, umbenannte oder fehlende Objekte erfordern eine erneute Quellenprüfung. So wird eine künftige unbekannte Sonderfläche nicht durch blosse Ausschlusslogik zum Jagdrevier.

51 Geometrien bestehen die unveränderte strenge Prüfung: 48 Revierobjekte und drei Schongebiete. 21 Originalgeometrien bleiben ohne Form und ohne Übernahmeangebot. Es werden keine Koordinaten entfernt, Polygone abgeschnitten, Grenzen vereinfacht oder berührende Punkte repariert. Die Teilabdeckung ist im Quellenprofil sowie bei fehlenden Formen ausserhalb geschlossener Quelldetails sichtbar.

Das Datum 1. März 2023 stammt aus dem Katalog und wird ausschliesslich als Metadatenstand bezeichnet. Die kantonale Verpachtungsseite nennt 2021–2028; sie bestätigt nicht die aktuelle örtliche Rechtswirkung jeder abgerufenen Linie. Die fünf veröffentlichten Vorgängerprofile bleiben in Reihenfolge vollständig erhalten.

## Rechte und technische Prüfung

Der Solothurner Originaldatensatz `jagdreviere-und-jagdbanngebiete2` ist im Bundesdatenkatalog bei allen fünf Ressourcen mit `https://opendata.swiss/terms-of-use#terms_open` gekennzeichnet. Das tatsächlich gelesene Modell erlaubt kommerzielle und nicht kommerzielle Nutzung und empfiehlt Autor, Titel und Datensatzlink. Die Quelle wird weiterhin genannt, auch in gespeicherten Kopien und im vollständigen KML mit Nutzungsnachweis. Sie wird nicht als CC0 oder CC BY umbenannt. Die kantonale Geodatenbezugsseite und GeoIG §§ 7–10 wurden ergänzend gelesen; sie begründen keine Jagdrechte.

Die sechs freigegebenen Kataloge bleiben durch eine explizite Gesamtgrenze beschränkt; ein siebter Katalog startet ohne weitere Prüfung keinen Abruf. Pro Quelle bleiben 8 MiB dekodiert, 3 MiB Kartenantwort, 500 Objekte, 250 000 Positionen und 12 Millionen Geometrieoperationen erhalten. Der SO-Providerabruf ist zusätzlich auf 100 Objekte und 3 MiB tatsächliche Identitätskodierung beschränkt; Weiterleitungen, abweichende Kodierung, unbekannte Felder und unvollständige Zähler werden verworfen.

Getrennte Prüfungen betreffen Originalobjektvergleich, unveränderte Koordinaten, Parser und Transport, Konto-/Routen-/Unmountgrenzen, Schongebietauswahl, persönliche und gemeinsame Speicherschemata sowie vollständige KML-Rückimporte. Tests verwenden isolierte Konto-, Karten-, HTTP- und Browser-Doubles; sie sind keine Geräteprüfung. Ein tatsächlicher öffentlicher Default-Abruf des SO-Adapters wird separat dokumentiert. Keine Datenbankmigration, Kundendatenänderung, Nachricht, GPS-Abfrage, Wetterabfrage oder kostenpflichtige Kartenprobe gehört zu diesem Paket.

## Gelesene Originalquellen

- Bundesamt für Umwelt: https://www.bafu.admin.ch/de/jagd — Systemzuordnung 9/16/1; keine Vermessungsreplikation.
- Kantonale Fachstellen und Kartenbetreiber: vollständige konkrete Verweise je Kanton in `lib/revier-swiss-regions.js`; getrennte Leseprotokolle West, Ost und Mitte im Chat-Arbeitsordner `work/revier-all-cantons-dec01`.
- St. Gallen: https://www.sg.ch/umwelt-natur/jagd-fischerei/jagd/jagdgesellschaften.html ; https://metadata.geo.sg.ch/geo_records/33 ; https://daten.sg.ch/terms/terms-and-conditions/ ; https://www.sg.ch/bauen/geoinformation/datenbezug/agb.html ; die exakt veröffentlichte ZIP und ihr beigepackter Lizenztext. Die Widersprüche bleiben offen.
- Solothurn WFS: https://so.ch/verwaltung/bau-und-justizdepartement/amt-fuer-geoinformation/geoportal/geodienste/wfs-web-feature-service/ — tatsächlicher Datenzugang und Formatschema.
- Solothurn Datensatz: https://data.geo.so.ch?filter=ch.so.awjf.jagdreviere ; https://ckan.opendata.swiss/api/3/action/package_show?id=jagdreviere-und-jagdbanngebiete2 — Datenidentität, Ressourcenrechte und Datumsrolle; kein mehrfach unabhängiger Geometrienachweis.
- Solothurn Verpachtung: https://so.ch/verwaltung/volkswirtschaftsdepartement/amt-fuer-wald-jagd-und-fischerei/jagd/jagdrevierverpachtung-2021-2028/ — benannte Pachtperiode.
- Solothurn Bericht: https://so.ch/fileadmin/internet/vwd/vwd-awjf-wald/pdf/Waldbewirtschaftung/00_Bericht_Waldverjuengung_und_Wildeinfluss_Kt._Solothurn_2025.pdf — Einordnung der 66 Reviere.
- Nutzungsmodell: https://opendata.swiss/de/terms-of-use#terms_open ; Solothurn Datenbezug: https://so.ch/services/geodaten-beziehen/ ; GeoIG: https://bgs.so.ch/api/de/versions/4288/pdf_file .

Ausführbare technische Nachweise, Rohdatenhashes, getrennte Reviews, Build und tatsächliche Auslieferungsprüfung bleiben ausserhalb des Repos im Chat-Arbeitsordner. Rohe Geodaten und private Informationen werden nicht mit veröffentlicht.

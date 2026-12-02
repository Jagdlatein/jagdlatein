# St. Gallen: datierte amtliche Reviergrenzen

Prüfung und Integrationsentscheidung: 2. Dezember 2026. Ausgangsstand `4c0f1974335d0002610014fa585f436128c30371`.

## Eingebundener Umfang und sichtbare Grenzen

Das amtlich verknüpfte Archiv vom 19. August 2024 enthält 188 Objekte: 144 «Jagdgebiet», 19 «Nichtjagdgebiet», neun «Autobahn», acht «Federwildschongebiet», vier «Nat. Wasservogelschutzgebiet», drei «Kant. Wildasyl» und ein «Eidg. Jagdbanngebiet». Alle 188 Formen werden vollständig unterstützt. Valens bleibt die originale Nummer 56, ein Ring mit 327 Positionen. Dies ist keine neue Vermessung und keine Bestätigung einer Jagdberechtigung oder der heutigen Pachtgrenze von Valens.

Die Quelle nennt Erhebungsmassstab 1:25 000 und Lagegenauigkeit 10–25 m. Ihr Produktprofil nennt die Periode 2016–2024, während das Nachführ-/Archivdatum 19. August 2024 lautet. Daraus wird keine bestätigte Geltung für die heutige Pachtperiode abgeleitet. Archivstand, Genauigkeit und fehlende Bestätigung heutiger Grenzen stehen ausserhalb geschlossener Quelldetails bei sichtbaren SG-Formen, auch bei eigenen übernommenen Kopien. Es gibt keine Garantie für jeden Quadratmeter oder GPS-Genauigkeit.

Die 44 anderen Objekte bleiben mit ihrer exakten Originalkategorie sichtbar und sind nicht als eigenes Jagdrevier übernehmbar. Eine Autobahn oder ein Nichtjagdgebiet wird nicht als Schongebiet umbenannt. Die Kategorie begründet keine selbst erfundene Aussage über ein pauschales Jagdverbot. Für alle 188 Objekte sind Nummer, Name und Kategorie positiv gebunden; eine unbekannte oder umbenannte Kombination wird zurückgewiesen.

Die sieben nun eingebundenen Schweizer Revierkantone sind ZH, LU, TG, SH, SO, AG und SG. Das ist keine vollständige oder rechtlich aktuelle Abdeckung dieser Kantone. Für BL und BS fehlt weiterhin ein bestätigter verwendbarer aktueller Perimeter. Die amtlich geführte BL-Datenrolle 168A belegt für sich noch keinen Download mit Koordinatenbezug. Für BS genügt weder der gesetzliche Ausgangspunkt Riehen/Bettingen noch die Nennung «Riehen-Bettingen» im amtlichen Finanzplan, um daraus ohne aktuelle Grenzkarte einen sicheren Zuschnitt zu erzeugen. Gemeindegrenzen wurden nicht als Jagdreviere übernommen. Die 16 Patentkantone und Genf bleiben von Pachtrevieren getrennt; die bisherigen 26 kantonalen Kartenverweise und Jagdsysteme bleiben erhalten.

## Konkrete Nutzungsgrundlage

Das vom AREG publizierte amtliche OGD-Objekt `jagdreviere` erklärt für genau den mit geo33 und dem Downloadordner verknüpften Datensatz CC BY 4.0 und `NonCommercialAllowed-CommercialAllowed-ReferenceRequired`. Diese Erklärung ist eine datensatzbezogene öffentliche Erlaubnis, nicht nur eine allgemeine OGD-Vermutung. Die Portalbedingungen verweisen auf die Bedingungen des jeweiligen Datensatzes.

Die allgemeinen Geodatenbedingungen wurden ebenfalls gelesen. Ziffer 18b verlangt für weitergehende Nutzung eine ausdrückliche Genehmigung, ohne eine persönliche Einzelbewilligung oder eine besondere Vorrangklausel zu verlangen. Root und die unabhängige Gegenprüfung legen den konkreten öffentlichen CC-BY-Grant des gleichen Anbieters für genau dieses Archiv als diese ausdrückliche Genehmigung aus. Das ist die dokumentierte enge Nutzungsentscheidung; eine zusätzliche behördliche Einzelauskunft oder Gerichtsentscheidung wird nicht behauptet. Die übrigen Bedingungen, insbesondere Quellen-, Aktualitäts-, Haftungs- und Datenschutzangaben, bleiben bestehen. Es wird keine allgemeine Aufhebung der AGB erklärt.

Die Integration verwendet ausschliesslich das bereits vorhandene, eindeutig verknüpfte Archiv. Der separate WFS wurde nicht zur Produktquelle gemacht. Root hat dessen öffentlich verlinkte Capabilities zur technischen Einordnung gelesen, aber keine WFS-Geometrien zur Veröffentlichung abgerufen. Kein neuer ZIP-Bezug, keine Anmeldung, kein Vertragsschalter, keine Kontaktaufnahme und keine Zahlung wurden ausgeführt.

Sichtbare Quellenangabe: `© Kanton St.Gallen · ANJF / AREG` samt CC-BY-4.0-Link. Die vollständigen Behördennamen, Quelle, Archivstand, ursprünglicher Abruf, Umrechnung, Lizenz, Bedingungen und spätere Bearbeitungen bleiben in den Quelldetails und im KML-Nachweis erhalten. Die Datenlizenz darf nicht als CC0 oder als Unterstützung von Jagdlatein durch den Kanton dargestellt werden.

## Archiv, Koordinatenumrechnung und Prüfbarkeit

- Original: `Jagdreviere_JR_shp.zip`, 3 383 494 Bytes, SHA256 `09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d`.
- Ursprünglicher vollständig belegter Downloadabschluss: **1. Dezember 2026, 12:25:17.219 UTC**. Dieser Wert bleibt als `fetchedAt` auch nach späteren Seitenaufrufen erhalten; es wird kein frischer Datenabruf erfunden.
- Drei kontaktfreie Originalattribute: R_NR/R_NAME/R_KAT. 188 eindeutige Nummern, keine Zusammenlegung gleicher Namen.
- Original CRS: CH1903+ / LV95, EPSG:2056. Ziel: WGS84, EPSG:4326, ausdrücklich Längengrad/Breitengrad.
- Isolierte Erzeugung mit pyproj 3.7.2 / PROJ 9.5.1 und pyshp 2.3.1, ohne neue Laufzeitabhängigkeit der App. Netzwerk während der Umrechnung abgeschaltet; `authority=EPSG`, `always_xy=True`, `allow_ballpark=False`, `only_best=True`.
- Verwendet wird inverse Swiss Oblique Mercator 1995 und **EPSG:1676, CH1903+ to WGS 84 (1)**. Die Operationsangabe 1 m ersetzt oder verbessert nicht die Quellgenauigkeit 10–25 m.
- Alle 271 geschlossenen Ringe und 131 201 Positionen bleiben erhalten. Die 252 äusseren Ringe und 19 Löcher werden zu 145 Polygonen und 43 MultiPolygonen zugeordnet. Jeder Ring und seine Punktreihenfolge werden vor der Umrechnung gegen das Original geprüft; keine Rundung, Vereinfachung, Umkehrung, Reparatur oder ausgelassene Position.
- Unabhängige Zuordnung durch eigene Punkt-in-Ring-Prüfung bestätigt alle 19 Löcher im kleinsten passenden Aussenring; sie verwendet nicht erneut pyshps Gruppierung als vermeintlich unabhängige Bestätigung. Jede Ausgabekoordinate stimmt mit der getrennten formalen Umrechnung überein.
- Maximale numerische Vor-/Rücktransformationsabweichung rund 0,001304 m. Dies ist ausschliesslich ein Konsistenztest, ausdrücklich keine millimetergenaue Lagebestätigung.
- Snapshot `data/geodata/sg-jagdreviere-20240819.json`: 5 017 133 Bytes, SHA256 `397338745bd726f87ac3e8c18b76d11cfb4799d9bf1771e0cc0bbf2f796841ba`. Seine LF-Endung ist gezielt plattformübergreifend festgelegt. Der zusätzlich gepinnte `JSON.stringify`-Inhaltshash lautet `2a4c3b9b33ea516354c8f04c22e44adb79983980979a9fba744e5c11acbb600a`.

Der reproduzierbare Konverter liegt unter `scripts/prepare-revier-stgallen-snapshot.py`. Er erwartet eine isolierte Laufzeit mit den genannten Versionen sowie ausdrücklich angegebene lokale Archiv-, Ausgabe- und Berichtspfade. Er prüft den Originalhash und schreibt nur neue Dateien; Netzabruf und Überschreiben bestehender Ausgaben sind nicht Teil des Skripts.

## Technische Integration

Der vollständige gemeinsame Lauf umfasst 865 unterschiedliche bestandene Tests in 49 Dateien, ohne übersprungene oder abgebrochene Fälle. Überlappende Teil- und Gegenprüfungen werden nicht hinzuaddiert. Der anfängliche Fokuslauf und der abgebrochene doppelte Reviewer-Lauf werden nicht als erfolgreiche Abschlussprüfung gezählt.

Der serverseitige Adapter prüft unveränderlichen Snapshot, Metadaten, vollständige 188 Identitäten, Kategorien, Gesamt-/Objektmengen und Inhaltshash. Ein geänderter Snapshot scheitert, statt stillschweigend teilweise veröffentlicht zu werden. Erst eine gültige SG-Quellenwahl lädt die feste lokale JSON-Datei; die zehn anderen Quellen müssen nicht zusätzlich dieses 5-MB-Archiv einlesen. Kein Laufzeitnetzabruf und kein nutzergesteuerter Dateipfad.

Der gemeinsame Validator nimmt 188/188 Formen mit einem einzigen unveränderten 12-Millionen-Arbeitsbudget an. Grenzen von 8 192 Punkten pro Form, 64 Ringen und 32 Teilflächen bleiben unverändert. Die vollständige kontogebundene Kartenantwort misst im unabhängigen Test 5 083 904 Bytes dekodiert / 1 971 371 Bytes gzip und passt in die bisherigen Einzelgrenzen von 8 MiB / 3 MiB.

SG erhält allein das zusätzliche, exakt kataloggebundene Feld `category`. Die bisherigen zehn Quellenprofile bleiben vollobjektgleich. Auswahl, Vorschau und tatsächliche Übernahme bleiben getrennt: Kartenlesen, Auswahl von Valens und das Öffnen einer Quellenangabe ändern kein gespeichertes Revier, keine Einrichtungen oder Sichtungen und speichern nichts automatisch. Alle 44 anderen Gebiete bleiben über den gemeinsamen Detailweg mit 422 gesperrt. Kontowechsel, Routenwechsel, verspätete Aktionen und Unmount bleiben geschützt.

Das ausdrücklich geprüfte Elf-Quellen-Budget umfasst 5 503 Objekte / 2 811 000 Positionen, 88 MiB dekodiert / 33 MiB Übertragung und 132 Millionen Operationen als Summe getrennter Quellen. Die alten Einzelgrenzen bleiben unverändert. Die Google-Darstellung reserviert zusätzlich elf eigene Formen (5 514 / 2 901 112). Eine unbekannte zwölfte Quelle darf keine Anfragen auslösen. Historische Acht-/Zehn-Quellen-Grenztests bleiben mit ihrem jeweiligen isolierten Register bestehen.

Unabhängig geprüft wurden Originalarchiv, Operation, alle Ringe/Koordinaten, gemeinsame Liste/Karte/Detail, Validierung persönlicher und geteilter Einstellungen, KML-Rückimport sowie die unveränderten zehn Quellprofile. Das ist kein Nachweis echter Datenbank-Schreibvorgänge. Neue isolierte UI-Tests prüfen Valens, sämtliche anderen Kategorien, Quellen-/Genauigkeitshinweise und alte Aktionsgrenzen. Zeichenprüfungen ohne Quellenabrufe nutzen jetzt ausdrücklich den weiterhin nicht integrierten Kanton BL; konkrete SG-Fälle werden zusätzlich ausdrücklich mit SG geprüft. Kein bestehender Nebenwirkungs- oder Schutztest wurde dafür entfernt.

Keine echte Geräte-, GPS-, angemeldete Karten- oder native Storeprüfung. Keine Testnachrichten, Kundendaten- oder Zahlungsänderungen. Belege liegen unter `work/revier-ch-followup-dec02/`; die tatsächliche Produktionsauslieferung wird getrennt geprüft.

## Weitere vorbereitete Daten

Für Tirol liegt ein gesonderter, noch **nicht integrierter** Entwurf vor: atomarer Manifestvertrag mit drei vollständig gezählten und zusammengehörigen Teilpaketen. Lokal gemessen jeweils etwa 6,8 MB dekodiert / 2,56 MB gzip, ohne Geometrieschnitt. Dadurch müssen die zehn bisherigen Einzelquellgrenzen nicht pauschal erweitert werden. Das ist kein Nachweis einer bereits veröffentlichten Tirol-Ebene.

## Tatsächlich gelesene Originalquellen

- [AREG · amtliches OGD-Objekt Jagdreviere](https://daten.sg.ch/api/explore/v2.1/catalog/datasets/jagdreviere), insbesondere Anbieter, CC BY 4.0, kommerzielle Nutzung und genauer geo33-/Archivverweis.
- [OGD-Portal · Nutzungsbedingungen](https://daten.sg.ch/terms/terms-and-conditions/) und [AREG · Geodatenbedingungen](https://www.sg.ch/bauen/geoinformation/datenbezug/agb.html), vollständige Fassung vom 6. Dezember 2021, insbesondere Ziffern 16, 18b, 20 und 23.
- [Creative Commons · CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode.de), besonders Lizenzumfang, technische Formatänderungen, Quellen-/Änderungshinweise und getrennte sonstige Vereinbarungen.
- [AREG · Geodatensatz geo33](https://metadata.geo.sg.ch/geo_records/33), Genauigkeit, CRS, Nachführdatum, Datenherkunft und exakt verknüpfter Download; [Produkt SG00020](https://metadata.geo.sg.ch/produkte/20), unter anderem ursprüngliche Periodenangabe und Copyright.
- Amtliches Archiv samt beigepackter Daten-/Darstellungsbeschreibung und Nutzungsbedingungen, eindeutig über den geo33-Download bezogen. Das ist eine Originaldatenquelle, keine unabhängig erneut vermessene Grenzreihe.
- [pyproj · Transformer-Dokumentation](https://pyproj4.github.io/pyproj/stable/api/transformer.html) und die tatsächlich verwendete EPSG-Operationsdefinition in PROJ: Achsenfolge, Verbot von Ballpark-Transformationen, Auswahl der besten verfügbaren Operation und Bedeutung der Genauigkeitsangabe.

# Reviergrenzen DACH: Erweiterung und Darstellungsprüfung

Prüfung: 2. Dezember 2026. Ausgangsstand: `622e88cbd00fd98b516dda65c4a93026e5b9217e`.

## Ergebnis und Grenzen

Zwei weitere örtliche amtliche Kataloge kommen hinzu: Landkreis Ammerland (Niedersachsen) und Stadt Trier (Rheinland-Pfalz). Damit sind zehn getrennte Originalquellen eingebunden. Das bedeutet weder vollständige DACH-Abdeckung noch vollständige Abdeckung der betroffenen Bundesländer. Eine Garantie für «jeden m²», rechtsgültige Grenzfeststellungen, aktuelle Pachtberechtigungen oder GPS-Genauigkeit ist nicht belegt.

Die systematische Quellenübersicht umfasst alle 16 deutschen und neun österreichischen Bundesländer sowie 26 Schweizer Kantone. Für die Schweiz wurden die kantonalen Originallektüren vom 1. Dezember mit den am 2. Dezember geprüften System-, Aargau- und Quellenangaben zusammengeführt; dies ist keine neue vollständige Rechts- oder Geometrieprüfung aller Kantone. Ein nicht bestätigter Download oder Lizenzweg beweist nicht, dass die Daten nicht existieren. Öffentliche Kartenanzeige, offener Vektordownload, kommerzielle Weiterverwendung und rechtliche Grenzverbindlichkeit bleiben getrennte Fragen. Verwaltungs-, Forst-, Grundstücks- und Schutzgebietsgrenzen ersetzen keine Jagdreviergrenzen.

## Landkreis Ammerland

- Originalquelle: Landkreis Ammerland, «Jagdbezirke», NUMIS-Katalog; ID `de-ni-ammerland-jagdbezirke-20250619`.
- 128 vollständige Originalobjekte, durch gesonderten WFS-2-Hits-Abruf bestätigt. 126 darstellbar, zwei wegen echter nicht unterstützter Topologie ohne Form (Objektkennungen 22 und 121).
- Der 19. Juni 2025 bezeichnet den Metadatenstand. Die Metadaten nennen 1:50 000 und Digitalisierung aus TK50 sowie Liegenschaftskataster. Das ist keine grundstücks- oder metergenaue Grenzgarantie; der Hinweis ist auch vor den geschlossenen Quelldetails sichtbar.
- Datenlizenz Deutschland – Zero – Version 2.0. Feste Originalkennung `JAGDBEZIRKE_n`, Originalname und Gemeinde sind positiv zugeordnet. Nicht nach Jagdbezirksnummern im Namen zusammengeführt. Der Provider ignoriert die geprüfte Attributprojektion; deshalb werden nur seine fünf tatsächlich gelesenen, kontaktfreien Felder akzeptiert. Es werden keine Pächterkontakte verarbeitet.
- Objekt 105 trägt den Originalzusatz «(NSG)». Es bleibt entsprechend der Jagdbezirksebene ein Jagdbezirksobjekt. Der Zusatz begründet weder ein pauschales Jagdverbot noch eine Jagderlaubnis; örtliche Schutzregeln sind gesondert zu prüfen.
- Originaldatei: 1 499 817 Bytes, SHA256 `859b29a5247b04962c271e8215f442c0e69c6a05e7ea284ac34244a60e009e51`.

## Stadt Trier

- Originalquelle: Stadt Trier, «Jagdbezirke Trier», Geoportal Rheinland-Pfalz; ID `de-rp-trier-jagdbezirke-20240716`.
- 28 vollständige Originalobjekte, zusätzlich durch direktes WFS-2-Hits der Stadt bestätigt. 25 darstellbar, drei ohne Form (Objektkennungen 11, 12 und 25).
- Der 16. Juli 2024 ist die Aktualitätsangabe der Metadaten, kein Datum einer neuen rechtlichen Prüfung aller Grenzlinien.
- Datenlizenz Deutschland – Namensnennung – Version 2.0. Geforderte Nennung «(c) Stadt Trier (Jahr) / dl-de/by2-0, www.trier.de» mit tatsächlichem Ausgabejahr, Quellen-, Lizenz- und Änderungshinweis. Die erforderliche Nennung samt Lizenzlink bleibt auf der Karte ausserhalb der geschlossenen Legende sichtbar und wird in KML weitergegeben.
- Die drei Originalattribute ID1/Jagdbezirk/Kurzname sind positiv zugeordnet. Der originale OGC-API-Antwortumschlag meldet alle 28 Objekte und dennoch einen überzähligen `next`-Link mit offset100. Nur genau diese beobachtete Konstellation mit unabhängig bestätigter Gesamtzahl wird akzeptiert; kein Link wird verfolgt. Geänderte oder unvollständige Kataloge werden zurückgewiesen.
- Originaldatei: 384 780 Bytes, SHA256 `ff4cf896427631bc23abaefe5bdddb0539990ba6861769e6194a39a0cf95f58d`.

## Exakte Nullkanten bei bestehenden Originalen

Der allgemeine Validator verwendet für die Topologie eine interne Ansicht ohne exakt konsekutive, in allen Dimensionen identische Positionen. Die gespeicherte, ausgegebene und gezählte Geometrie behält **jede Originalposition in Originalreihenfolge**. Es werden keine Punkte gerundet, versetzt oder nachgezeichnet. Gleiche XY mit anderer Höhe, nicht benachbarte Wiederholungen, Selbstberührungen, Rückläufe, Kreuzungen, sich berührende Innenringe und überlappende Teilflächen bleiben unzulässig. Eine spärlich besetzte Koordinatenliste wird nun ausdrücklich abgewiesen.

Unverändert: 8 192 Originalpositionen pro Geometrie, 64 Ringe, 32 Teilflächen sowie die Arbeits- und Exaktarithmetikgrenzen. Auch redundante Positionen verbrauchen ihr ursprüngliches Mengenbudget. Manuelle Skizzen behalten die strengere Eingaberegel gegen doppelt gesetzte Ecken; nur ein einzelner ausdrücklicher Ringschluss ist erlaubt.

Unabhängiger vollständiger Koordinatenvergleich mit aufgenommenen Originalantworten:

| Originalkatalog | Vorher darstellbar | Jetzt darstellbar | Originalobjekte |
| --- | ---: | ---: | ---: |
| Vorarlberg | 407 | 498 | 503 |
| Solothurn | 51 | 63 | 72 |
| Aargau | 180 | 180 | 180 |
| Luzern | 126 | 126 | 126 |
| Tirol, nur vorbereiteter Datentest | 1 320 | 1 320 | 1 334 |

Alle 103 zusätzlichen Annahmen in bereits eingebundenen Katalogen sind ausschliesslich durch exakte konsekutive Nullkanten erklärt. Keine zuvor angenommene Originalform oder ihr Schwerpunktwert hat sich geändert. Die Originalformen bleiben vollständig; der technische Test ist keine unabhängige Vermessung oder rechtliche Grenzbestätigung. Tirol ist in diesem Paket **nicht eingebunden**.

## Noch offene flächendeckende Erweiterung

Tirol: Der amtliche Jagdkataster wurde mit 1 334 Objektkennungen und 567 999 Originalpositionen in vom Anbieter erzeugtem WGS84 tatsächlich gelesen (STAND 12. März 2026, CC BY 4.0). Es sind 1 311 unterschiedliche Teilgebietsnummern, nicht 1 334 behauptete eigenständige Reviere. Die vollständige Originalantwort umfasst 20 653 989 Bytes; die projizierte Antwort etwa 20 MB bzw. 7,6 MB gzip und passt nicht in die bisherigen Antwortgrenzen. Dafür ist eine gesondert geprüfte vollständige Mehrteil-Auslieferung nötig; keine unbemerkte Kürzung und keine pauschale Grenzerhöhung. Laut amtlicher Quelle sind die behördlichen Bescheide rechtsgültig.

Burgenland: Originalarchiv mit 484 Objekten und 479 259 Positionen geprüft, CC BY 4.0, EPSG:31259. 338 Genossenschaftsjagden, 145 Eigenjagden und ein ausdrücklich «Jagdrecht nicht anwendbar» bezeichnetes Objekt. Ein geprüfter Anbieterweg nach WGS84 beziehungsweise eine nachgewiesen genaue Datumstransformation ist offen; mindestens eine Form überschreitet die bestehende Einzelgrenze. Keine angenäherte Transformation, keine Verwendung eines tokenpflichtigen fremden Dienstes.

Schweiz: Die neun Revierkantone, 16 Patentkantone und Genf werden entsprechend dem amtlichen System unterschieden. BL, BS und SG haben hier noch keine freigegebene Vektorebene. Für St. Gallen sind die konkrete CC-BY4-Freigabe und die daneben stehenden Vertragsbestimmungen getrennt zu klären; daraus wird kein allgemeines kommerzielles Nutzungsverbot abgeleitet. Amtliche Jagdbanngebiete wären eine zusätzliche Schutzgebietsebene, kein Ersatz für fehlende Reviere. In Graubünden darf die Warnung vor einem nicht rechtsverbindlichen **Kartenausdruck** nicht pauschal auf alle amtlichen digitalen Perimeter übertragen werden.

Deutschland: Drei örtliche Quellen sind eingebunden (Wesel, Ammerland, Trier). Weitere konkrete amtliche Ansatzpunkte liegen unter anderem für Chemnitz, Gross-Gerau, Waldshut, Starnberg und Havelland vor. Gegenstand, Originalrollen, Vollständigkeit und konkrete Weiterverwendungsrechte müssen vor jeder Übernahme einzeln bestätigt werden. Eine Forstrevier-Ebene des Saarlands wurde ausdrücklich nicht als Jagdrevierdaten übernommen.

## Technische Gegenprüfung

830 unterschiedliche passende Tests in 47 Dateien bestanden, ohne übersprungene oder abgebrochene Fälle. Das Ergebnis zählt den vollständigen gemeinsamen Lauf einmal; überlappende Teil- und Reviewerläufe werden nicht hinzuaddiert.

Neue isolierte Tests decken Nullkanten, echte Topologiefehler, Quoten, Höhen, Löcher, Teilflächen, Schwerpunkt, Speicherung, Vorschau, KML und Wettermittelpunkt ab. Neue Quellenprüfungen verwenden vollständige synthetische Kataloge mit positiv gebundenen Originalidentitäten und getrennte aufgezeichnete Originalantworten. Eine einobjektige, ausdrücklich synthetische Karten-Darstellung dient nur den UI-Harnesses; sie ersetzt keine Vollständigkeitsprüfung des Providers.

Die bestehende Quellenreihenfolge und die acht alten Quellprofile bleiben exakt. Der Übersichtshook erhält ein ausdrücklich geprüftes Zehn-Quellen-Budget: 5 003 Objekte / 2 561 000 Positionen, höchstens 80 MiB dekodiert / 30 MiB Übertragung als Summe getrennter Quellen. Die übrigen Einzelquellen behalten ihre bisherigen Grenzen; nur Vorarlberg behält seine bereits freigegebenen 503/311 000. Google-Darstellung reserviert zusätzlich elf eigene Formen (5 014/2 651 112). Eine elfte unbekannte Quelle startet keinen Abruf. Abbruch, Zeitüberschreitung, Teilfehler, Konto-/Routenwechsel, verspätete Aktionen, Unmount und unveränderte private Einträge bleiben geprüft.

Keine echte Geräte-, GPS-, angemeldete Karten- oder native Storeprüfung in diesem Paket. Kein Google-SDK- oder Standortabruf zur Prüfung, keine Testnachrichten und keine Kundendatenänderungen. Die tatsächliche öffentliche Auslieferung wird separat gegen den veröffentlichten Commit geprüft. Testprotokolle und Originalantworten liegen im Chat-Arbeitsordner `work/revier-dach-dec02/`.

## Tatsächlich gelesene Originalquellen

- [NUMIS · Landkreis Ammerland · Jagdbezirke](https://numis.niedersachsen.de/trefferanzeige?docuuid=0c7a95e7-9e4a-4a53-b68b-57696fac94a6), zugehörige ISO-Metadaten, WFS-Geometrien und gesonderte Hits. Eine Originaldatenquelle; keine unabhängige Wiedervermessung.
- [Geoportal Rheinland-Pfalz · Jagdbezirke Trier](https://www.geoportal.rlp.de/mapbender/php/mod_showMetadata.php?id=81585&languageCode=de&layout=tabs&resource=layer), OGC-API-Kollektion 630/ms:jagdbezirke sowie direktes Stadt-Trier-WFS-Hits. Eine Originaldatenquelle mit getrennten Vollständigkeitsbelegen.
- [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0) und [Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0): jeweilige kommerzielle Weiterverwendung und konkrete Bedingungen.
- [Land Vorarlberg · Jagdreviere](https://vogis.cnv.at/geonetwork/srv/ger/catalog.search#/metadata/bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253) und [Solothurn · Jagdreviere](https://data.geo.so.ch?filter=ch.so.awjf.jagdreviere): unveränderte aufgenommene Originalantworten für den vollständigen technischen Vergleich; frühere Quellenrollen bleiben erhalten.
- [Land Tirol · Jagdkataster](https://www.datahub.tirol/leistungen/datenkatalog%26genericpageid%3D4679) und amtlicher ArcGIS-Dienst `services3.arcgis.com/hG7UfxX49PQ8XkXh/arcgis/rest/services/Jagdkataster/FeatureServer/0`: Metadaten, Felder, Rechte, vollständige WGS84-Originalgeometrien; noch keine Produktintegration.
- [Land Burgenland · Jagdgebiete 2021](https://www.burgenland.at/service/open-government-data/bestandsliste/detail/jagdgebiete-2021-burgenland/): Rechte, Originalarchiv und tatsächlich gelesene Objektrollen; noch keine Produktintegration.
- [BAFU · Jagd](https://www.bafu.admin.ch/de/jagd): Schweizer Jagdsysteme; kein Nachweis jeder einzelnen Reviergrenze.

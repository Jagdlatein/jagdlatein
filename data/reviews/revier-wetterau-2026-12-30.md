# Wetteraukreis und Kartenansicht der Suchtreffer

Prüfung am 30. Dezember 2026. In «Mein Revier» unter Deutschland, Hessen, Wetteraukreis stehen **218 auswählbare Umrisse** aus einer amtlichen Datenlieferung zur Orientierung bereit. Der Kartenausschnitt kann Überschneidungen zeigen. Weder der heutige Grenzverlauf noch eine Pacht, ein Jagdrecht oder die Bejagbarkeit einer Fläche sind bestätigt. Das Gebiet ist nur teilweise erfasst.

## Was die Auswahl zeigt

In der Reviersuche zeigt «Treffer auf Karte zeigen» alle darstellbaren Treffer der eingegrenzten Suche gemeinsam in Goldgelb. Die Auswahl erfolgt per Kartentipp oder direkt über einen Listeneintrag. Die Vorschau speichert kein Revier. Nachbarn bleiben verfügbar. Wo sich Umrisse überdecken, bleibt die Auswahl aller betroffenen Flächen möglich. «Region» stellt die Übersicht wieder her, auch bei mehr als 510 Grenzen. Die Anpassung berechnet dafür eine gemeinsame Umgrenzung. Die Begrenzung des Kameramoduls bleibt unverändert.

Der Wetteraukreis wird nach Gemeinde oder Bezirksnummer durchsucht. Die Kombination ist eine Suchbezeichnung. Die Spalten für Nummer, Gemeinde und amtliche Bezeichnung sind getrennt. Sechs Einträge mit mehreren Gemeinden behalten alle Gemeinden in der Originalreihenfolge. Auch das Leerzeichen in «04 17» bleibt in der Kennung erhalten. Die Suche nach «0417» findet denselben Bezirk in Florstadt. Die beiden Zahlengruppen werden in der vorgegebenen Reihenfolge abgeglichen. Beispielsweise bleibt die Suche nach «10_08» ohne Kartentreffer, obwohl «08_10» einen Umriss hat.

## Herkunft und Abgrenzung

Die [Dienste des Wetteraukreises](https://wetteraukreis.de/wetterau/kreiskarten/wms-dienste/) und das [Geoportal Hessen, Datensatz 874](https://www.geoportal.hessen.de/spatial-objects/874) führen zum selben [WFS 2.0](https://www.gdi-inspireumsetzer.de/ows/services/org.60.1064815d-51dc-4dd7-bace-e7fd290e5508_wfs?SERVICE=WFS&Request=GetCapabilities). Die [Originalmetadaten](https://www.gdi-inspireumsetzer.de/services/bsp/org.60.1064815d-51dc-4dd7-bace-e7fd290e5508/md/dataset/dataset1) und der [Landeskatalog](https://www.geoportal.hessen.de/mapbender/php/mod_dataISOMetadata.php?outputFormat=iso19139&id=c71e6cc6-22e3-42d7-851e-6fa09a14cc9f) führen die Erstellung und Veröffentlichung am 14.12.2023 sowie die Datensatzrevision am 24.08.2026. Lediglich 10_08 und 10_09 enthalten als Einzelstand den 22.06.2026. Bei 234 Objekten fehlt diese Datierung. TYP und ART_JAGDB bleiben unbestimmt. Die Kataloge und die zwei Projektionen gehen auf dieselbe Datenerhebung zurück.

Das Landesportal verweist auf [Pflichtenheft 1.0](https://www.gdi-suedhessen.de/wp-content/uploads/2024/09/pflichtenheft_jagdbezirke_V_1_0_oeffentlich.pdf), die [GDI-Südhessen](https://www.gdi-suedhessen.de/geoportal/) auf [Fassung 1.1](https://www.gdi-suedhessen.de/wp-content/uploads/2026/02/pflichtenheft_jagdbezirke_V_1_1_oeffentlich.pdf). Verglichen wurden insbesondere die Feldbedeutungen auf S. 4 und 8 und die Nutzungsangaben in Anlage 2 auf S. 14–15. Der konkrete Versionsstand pro Objekt ist offen.

## Prüfung der Übernahme

Abruf der Objektklasse `ft1:Jagdbezirke` am 30.12.2026, lokale Abrufzeit 08:30:00.835 UTC. Die geprüften Felder waren LOKAL_ID, JB_NUMMER, TYP, ART_JAGDB, KOMMUNE, AKT_DATENB, AKT_DATENS und geometry. Ein gesonderter Abgleich der Flächenangaben bestätigte den Widerspruch bei 10_08. Keine Übernahme von Inhaber- oder Kontaktdaten.

- Die Trefferabfrage und die tatsächlich gezählten Objekte beider GML-Ausgaben ergeben jeweils 236 Objekte mit 50’854 Punkten. Die unzuverlässigen Kopfzähler der Vollantwort dienten nicht als Nachweis.
- Drei Objekte ohne Nummer und beide Vorkommen der Nummern 07_04, 07_09, 09_02, 09_03, 09_12 und 09_32 entfallen. Eine Nummer bleibt nur innerhalb des geprüften Datenstands zugeordnet. Die verbleibenden 221 Einträge sind eindeutig.
- Die Ringe von 02_16 und 05_04 schneiden sich selbst. Bei 10_08 in Gedern stehen rund 480,664 ha aus dem ebenen UTM-Ring einer Attributangabe von 513,8 ha gegenüber. Alle drei Einträge bleiben sichtbar und ohne auswählbare Geometrie. Die Ursache der Flächendifferenz bleibt offen.
- Die Umrechnung von ETRS89 / UTM 32N in WGS84 wurde unabhängig aus dem Original nachgerechnet. Maximale Abweichung gegenüber der auf sechs Nachkommastellen gerundeten Dienstausgabe rund 0,000000507 Grad. Das ist ein Vergleich der Transformationen und keine Vermessungsgenauigkeit. Alle 46’906 veröffentlichten Punkte wurden in Reihenfolge verglichen. Elf unmittelbar wiederholte Punkte in zehn geprüften Ringen bleiben im Archiv erhalten. Keine Vereinfachung oder eigenmächtige Grenzreparatur.
- Eine echte Überschneidung in Karben zwischen 05_08 und 05_09 dient als Regressionstest. Es liegt keine flächendeckende Prüfung sämtlicher gegenseitiger Überschneidungen vor. Karten- und Auswahltests nutzen lokale Testdaten und einen simulierten Google-Adapter.

| Gesicherter WFS-Auszug | SHA-256 |
| --- | --- |
| EPSG:25832 | `9922c3a9979a8ff3068007b43a11defd15a1ec25f322688fb02298a0b499cab4` |
| EPSG:4326 | `ee7a7270b597a1e8d8a8892a510b846e5169c2dbf5e16a35cfa8b8a1e96773c9` |

## Nachnutzung

Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle Wetteraukreis · [Jagdbezirke](https://www.geoportal.hessen.de/spatial-objects/874) · [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0) · dl-de/by-2-0. Bearbeitung durch Jagdlatein mit Feldauswahl, Prüfung, Umrechnung, Suchbezeichnungen und Aufteilung in zwei Archivseiten.

Der allgemeine Eintrag «Bedingungen unbekannt» in otherConstraints steht neben der ausdrücklichen Lizenz in useLimitation. Die Lizenz wird auch im Landeskatalog und im Objektportal benannt. Die Datensatzkennung endet auf `f14c9fd6-5e27-424b-81ad-4baca4af6206`. Der Registeraufruf ergab HTTP 404. Als abrufbare Quellenangabe dient das hessische Objektportal.

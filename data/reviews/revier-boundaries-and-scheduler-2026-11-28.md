# Mein Revier: Grenzquellen und geschützte Terminsteuerung

Bearbeitungsdatum: 28. November 2026. Technische Integration und Datenquellenprüfung, keine fachliche Neuprüfung des gesamten Lernbestands und keine flächendeckende amtliche DACH-Karte.

## Eingebundene Originaldaten

- Zürich: versionierter OGD-Datensatz vom 9. September 2024, bestehender WFS. Datenstand und Abrufdatum bleiben getrennt; kein Nachweis der heute geltenden Grenzen oder persönlicher Jagdberechtigung.
- Luzern: JAGDREVX_COL / JAGDREVX_V1_PY, Datenstand 3. Oktober 2024. Der tatsächliche vollständige Transfer wurde gegen eine separate Objektzahl und Objekt-ID-Liste geprüft: 126 Objekte, davon 122 Revierobjekte, ein eidgenössisches und drei kantonale Banngebietsobjekte. Banngebiete erscheinen getrennt und können nicht als Revier übernommen werden. Alle 126 Geometrien sind unterstützt und koordinatenidentisch. Die geltenden Open-By-Bedingungen verlangen die sichtbare Quellenangabe «© aktuelles Jahr, rawi Kanton Luzern» sowie die Weitergabe der Bedingungen.
- Deutschland, Nordrhein-Westfalen: ausschliesslich Kreis Wesel mit teilweise grenzübergreifenden Objekten. Der Originaldatensatz nennt als letzte Änderung den 24. November 2026; die Metadatenänderung vom 25. November wird nicht als Geometriedatum ausgegeben. Tatsächlicher OGC-API-Transfer: 288 vollständige Objekte, 280 Polygon- und acht MultiPolygon-Geometrien. 286 Geometrien werden unverändert unterstützt; die Objekte 690 und 2157 werden wegen nicht unterstützter Berührungs-/Topologiefälle zurückgehalten. Mehrere Objekte können dieselbe Bezirksnummer haben; 288 Objekte sind keine behaupteten 288 unterschiedlichen Reviere. Lizenz: Datenlizenz Deutschland – Zero 2.0.

Provider, Endpunkte, Metadaten und Nutzungsbedingungen sind statisch zugelassen. Importdateien, Reviernamen und Browserparameter können keine Netzwerkziele vorgeben. Redirects, unvollständige Zählungen, Folgeseiten, ungeeignete Koordinatensysteme, ungültiges UTF-8, überschrittene Byte- oder Zeitgrenzen führen zur Ablehnung.

Die Herkunft wird als genau fünf validierte Felder gespeichert: sourceId, featureId, datasetDate, fetchedAt und changed. Quelle und Bedingungen werden über einen versionierten öffentlichen Katalog aufgelöst. Diese Angabe ist keine kryptografische Echtheitsbescheinigung. Eigene Veränderungen bleiben gekennzeichnet; der Austausch gegen eine Datei ohne Herkunft entfernt eine bereits vorhandene Quellenpflicht nicht. Persönliche und gemeinsame Speicherung sowie vollständige KML-Weitergabe erhalten die Angaben. Ein reiner Grenzimport darf vorhandene Quellenangaben nicht still abschneiden.

## Geometrie und Google Earth

Polygone mit Innenlöchern und getrennte MultiPolygon-Teile werden vollständig geprüft, gespeichert, als SVG mit evenodd-Füllung dargestellt und nach KML exportiert. Es wird weder vereinfacht noch nur die erste Fläche übernommen. Harte Obergrenzen: 8192 Positionen, 64 Ringe, 32 Teile; zusätzlich begrenzte Topologiearbeit und exakte Orientierungsberechnungen. Die bisherigen Dateigrössen und privaten Datenlimits bleiben bestehen.

KML richtet Ringrichtungen für Google Earth aus; ein begrenzter Reversierungsnachweis erlaubt die exakte Wiederherstellung der ursprünglichen Koordinatenreihenfolge. Sichtbarkeit und hervorgehobene Grenzlinie bleiben voreingestellt. Google Earth verwaltet eigene Ebenen und Aufnahmezeiten; es gibt keine zugesicherte Dauersichtbarkeit, Live-Satellitenbilder oder automatische Synchronisation.

Der freiwillige Wetterabruf berücksichtigt den schematischen flächengewichteten Schwerpunkt aller Teile abzüglich der Innenlöcher. Nur der unverändert auf zwei Dezimalstellen gerundete Punkt wird nach einem Nutzerklick übermittelt. Ein solcher Schwerpunkt kann ausserhalb einer konkaven oder geteilten Fläche liegen und ist keine geodätische Vermessung.

## Weitere DACH-Quellen und Grenzen

Vorarlberg: Original-WFS und zugehöriger Original-Metadatensatz tatsächlich gelesen. Die Metadaten nennen eine Revision im April 2026, aber einen zeitlichen Datenbereich von Januar 2013 bis März 2017. Daraus wird kein aktueller amtlicher Grenzbestand abgeleitet und in diesem Paket keine neue Österreich-Vollabdeckung behauptet.

Burgenland: amtliche Bestandsliste für Jagdgebiete 2021 mit CC BY 4.0 positiv gelesen. Der Download ist eine ZIP mit GIS-Dateien, kein fertig geprüfter GeoJSON-Provider; noch nicht integriert. Tirols OGD-Nutzungsbedingungen verlangen eine aktive Information des Landes über eine neue Anwendung. Es wird dafür keine unautorisierte Nachricht an Dritte versendet. Andere noch nicht verifizierte Landes-/Kantonsbestände werden nicht geraten oder mit privaten Daten gefüllt.

## Terminsteuerung ohne persönliche Testmeldungen

Der Nutzer hat persönliche Zustelltests abgelehnt. Es werden weder Test-E-Mails noch Test-Pushnachrichten an echte Konten oder Geräte gesendet. Das getrennte technische Probeverfahren prüft nur SMTP-Verbindung/TLS/Authentifizierung sowie Firebase-OAuth und die genaue Projektberechtigung; es liest keine Empfänger, Geräte oder Outbox und beweist keine tatsächliche Zustellung.

Die neue Datenbankmigration legt zunächst einen deaktivierten minütlichen Cron-Job an. Ein neuer zufälliger Bearer wird ausschliesslich innerhalb der Datenbank erzeugt und verschlüsselt in Vault gespeichert; im privaten Worker-Steuerdatensatz steht sein SHA256. Der Schedulerbefehl enthält keinen Rohschlüssel. Postgres ruft nur den festen eigenen HTTPS-Endpunkt auf. Öffentliche und angemeldete Browserrollen haben keinen Zugriff auf die privaten Wrapper oder die neuen Netzwerk-Tabellen. Die bestehenden privilegierten Backendrechte an Vault werden nicht pauschal verändert.

Ein einziger Tick wählt zwischen dem fälligen Quellenmonitor (15 Minuten) und dem Versand vorhandener gültiger Opt-ins. Fehlgeschlagene Monitore berücksichtigen einen Startabstand, damit sie nicht jeden Tick blockieren. Ein 55-Sekunden-Lease, begrenzte Chargen, aktuelle Konto-/Zustimmungs-/Gruppenprüfungen und ein Send-Cutoff schützen gegen überlappende oder verspätete Aktionen. Unklare Zustellungen werden nicht automatisch wiederholt. Details und isolierte Regressionsprüfungen stehen im separaten Aktivierungsbericht.

Die Live-Rückprüfung hat einen konkreten Plattformblocker gefunden: Die neue pg_net-Erweiterung 0.19.5 gehört auf dem verwalteten Projekt supabase_admin und vergibt öffentliche Rechte auf Netzwerk-Tabellen. Die Rolle postgres besitzt dafür keine Grant-Option. Ihre REVOKE-Anweisungen können mit Warnungen wirkungslos bleiben, obwohl die Migration erfolgreich gemeldet wird. Öffentliche Tabellenrechte allein beweisen keinen Zugriff über die Web-API; sie erfüllen aber die beabsichtigte Geheimhaltungsgarantie für eingereihte Header nicht. Es wurde deshalb kein HTTP-Aufruf mit dem Bearer ausgeführt und keine technische Anbieterprobe gestartet.

Eine unabhängig geprüfte zusätzliche Migration sperrt den Dispatcher vor jedem Vault-Zugriff, falls Objekte fehlen oder effektive Schema-, Tabellen-, Spalten-, Sequenz- oder Funktionsrechte für Browser-/Backendrollen bestehen. Die frische, noch ungenutzte pg_net-Installation wurde mit Leerstands-, Fremdaufrufer- und Webhookprüfungen unter Tabellensperren ohne CASCADE wieder entfernt. Keine fremde bestehende Netzwerkintegration wurde entfernt. Der eigene Cron-Job bleibt inaktiv, der Worker deaktiviert, Baselines und Outbox leer. Die Live-Rückprüfung bestätigt den fehlenden Netzwerkpfad und die Sperre vor dem Schlüsselzugriff. Vorbestehende Vault-Rechte, Rollen und Supabase-interne Trigger wurden nicht verändert; es erfolgte keine Rechteeskalation.

Automatische Meldungen sind somit **nicht aktiviert**. Eine spätere sichere Aktivierung benötigt einen zulässigen geschützten Zeitgeber bzw. eine vom Plattformbetreiber unterstützte Rechtekonfiguration. Der aktuelle Vercel-Tarif wurde nicht als minutentauglich bestätigt und kein Tarifwechsel oder neuer kostenpflichtiger Dienst eingerichtet. Die erste gültige Quellenfassung wäre nur eine Baseline und löst keinen Nachrichtenversand aus. Reguläre Hinweise setzen ausdrückliche, gespeicherte Einwilligung voraus und betreffen nur die eingebundenen Quellen, keine beliebigen lokalen Meldungen im gesamten DACH-Raum. Betriebsnachweise liegen separat ausserhalb des Repositorys.

## Tatsächlich gelesene Originalquellen

- Zürich: https://geolion.zh.ch/geodatensatz/321 und https://data.stadt-zuerich.ch/dataset/ktzh_jagdreviergrenzen__ogd_
- Luzern: https://daten.geo.lu.ch/produkt/jagdrevx_col_v1, https://daten.geo.lu.ch/download/jagdrevx_col_v1, https://geoportal.lu.ch/Nutzungsbedingungen und der dortige öffentliche ArcGIS-Dienst JAGDREVX_COL_V1_MP, Polygon-Layer 1.
- Wesel: https://geodatenkatalog-niederrhein.de/trefferanzeige?docuuid=6163ad2e-2453-4d58-bde0-fc262ac4c5ca; verknüpfter OGC-Dienst: https://gdi-api.krzn.de/kwes_jagdbezirke/collections?f=json und dessen OpenAPI. Lizenzrahmen zusätzlich: https://data.gov.de/informationen/lizenzen und https://data.gov.de/informationen/faq. Der alte direkte GovData-Lizenzpfad war beim Abruf nicht als Lizenztext lesbar; das wird nicht als gelesener Volltext behauptet.
- Vorarlberg: https://vogis.cnv.at/geoserver/vogis/wfs (Capabilities und DescribeFeatureType), verknüpfter CSW-Datensatz bd2fc8fd-18fc-4610-9ddd-be0c5b9e6253; Nutzungsbedingungen: https://vorarlberg.at/-/geodaten-des-vorarlberger-geografischen-informationssystems-vogis-nutzen?article_id=327499
- Burgenland: https://www.burgenland.at/service/open-government-data/bestandsliste/detail/jagdgebiete-2021-burgenland/
- Tirol: https://www.tirol.gv.at/data/nutzungsbedingungen
- Supabase: https://supabase.com/docs/guides/cron, https://supabase.com/docs/guides/cron/install, https://supabase.com/docs/guides/cron/quickstart, https://supabase.com/docs/guides/database/extensions/pg_net und https://supabase.com/docs/guides/database/vault
- Konkreter verwalteter Rechteblocker: https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16 und https://supabase.com/kb/troubleshooting/database-roles-can-read-request-headers-queued-by-pg_net-ad6357. Tatsächliche Original-Extension-ACLs und Nicht-Owner-REVOKE wurden zusätzlich unabhängig reproduziert; isolierte Erstinstallations-Doubles hatten die abweichende verwaltete Eigentümerschaft nicht abgebildet.

Originaltransfers, Hashes, individuelle Prüfprotokolle und Produktionsnachweise liegen getrennt im Chat-Arbeitsordner work/mein-revier-nov28. Keine Änderung von Lehrtexten oder fachlichen Prüfdaten in diesem Paket; keine visuelle Geräteprüfung behauptet.

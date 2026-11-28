# Vorbereitung des automatischen Revier-Änderungsdiensts

## Auftrag und Grenze der Überprüfung

Der Betreiber hat automatische E-Mail- und App-Hinweise ausdrücklich beauftragt und persönliche Testnachrichten sowie die Verwendung seiner Adresse oder Gerätetoken für Tests ausdrücklich abgelehnt. Deshalb enthält dieses Paket keinen Zustelltest, keinen Testempfänger und keine Testnachricht an ein echtes Gerät. Technische Authentifizierung und tatsächliche Zustellung bleiben getrennte Aussagen.

Die vorhandenen SMTP- und Firebase-Zugangsdaten werden ausschliesslich serverseitig durch die bestehenden Anbieterbibliotheken benutzt. Sie werden weder in Antworten noch in Logs ausgegeben oder in die Revierdatenbank kopiert. Alle lokalen Tests verwenden isolierte Provider-Doubles, synthetische Adressen unter `example.invalid` und künstliche Token.

## Aktivierungsvertrag

Die CLI-erzeugte Migration `20261128193938_revier_notification_activation.sql` erzeugt nur eine private Kontrolltabelle, zwei öffentliche technische Zeitfelder und beschränkte Worker-RPCs. Sie erzeugt keinen Bearer, aktiviert weder `enabled` noch einen Scheduler und sendet keine Nachricht. Die Terminsteuerung wird separat in der vom Root vorbereiteten Scheduler-Migration behandelt.

Ein neuer, zufälliger Scheduler-Bearer wird bei der späteren Einrichtung ausschliesslich in Supabase Vault hinterlegt. Der öffentliche HTTPS-Endpunkt erhält ihn als Authorization-Header, bildet SHA256 und übergibt nur den Digest an `authorize_revier_worker`. Die Kontrolltabelle speichert ausschliesslich diesen Digest. Weder Bearer noch Digest werden in Status- oder Kontodaten ausgegeben. Cron-Befehle referenzieren den Vault-Namen statt eines ausgeschriebenen Geheimnisses.

`public.revier_worker_control` hat RLS und keine direkten Tabellenrechte für PUBLIC, `anon`, `authenticated` oder `service_role`. Die neuen RPCs sind nur für `service_role` ausführbar, verwenden feste Suchpfade und geben keine Schlüssel zurück. Die Tabelle hat keine Nutzer-Fremdschlüssel; bestehende Regeln zur Kontolöschung werden nicht geändert.

Der Worker läuft ausschliesslich in einer echten Produktionsumgebung ohne die markierte Testumgebung. Seine Aktivierung wird durch das vorhandene Datenbankfeld `revier_worker_settings.enabled` bestimmt. Die alten unbestätigten Vercel-Umgebungsflags werden nicht als fingierter Zustellnachweis gesetzt oder weiter vorausgesetzt.

## Getrennte Laufarten

- `probe` prüft ausschliesslich SMTP-Verbindung/TLS/Authentifizierung und die Firebase-OAuth-/IAM-Berechtigung. Dieser Pfad liest keine Empfänger, Gerätetoken, Quellen oder Outbox-Nachrichten und kann auch bei deaktiviertem Versand ausgeführt werden. Er bestätigt keinen regulären Monitor-Heartbeat.
- `monitor` prüft den ausdrücklich eingebundenen amtlichen Quellenbestand. Die erste erfolgreiche Fassung ist nur die Baseline und löst keinen Versand aus. Erst eine später festgestellte Änderung kann für ausdrücklich angemeldete Konten in die Outbox aufgenommen werden. Netz- oder Dokumentfehler erzeugen keinen Änderungshinweis. Bei null erfolgreich geprüften Quellen wird kein erfolgreicher Monitor-Heartbeat gesetzt; eine Teilprüfung bleibt als `partial` ausgewiesen.
- `drain` verarbeitet ausschliesslich aktuelle, bereits gespeicherte Opt-ins und die jeweils technisch authentifizierten Kanäle. Die separate minütliche Terminsteuerung entscheidet zwischen einem fälligen Monitor und dem Abbau des Rückstands. Sie ist kein Versand an alle registrierten Konten.

Ein atomarer globaler Datenbank-Lease von 55 Sekunden verhindert überlappende Läufe. Zusätzliche Startabstände betragen zehn Minuten für Monitor-Versuche, 45 Sekunden für Drain und zehn Sekunden für Probe. Die Scheduler-Auswahl berücksichtigt fehlgeschlagene Monitor-Versuche, damit der Versandrückstand nicht durch wiederholte gedrosselte Scan-Aufrufe blockiert wird.

## Technische Anbieterprüfung und Anzeige

SMTP wird mit `transporter.verify()` geprüft. Dabei wird keine E-Mail erzeugt. DNS, Verbindung, TLS und Authentifizierung können damit geprüft werden; die Annahme einer bestimmten Absenderadresse oder der Empfang einer E-Mail werden dadurch ausdrücklich nicht bestätigt.

Firebase wird ausschliesslich im vorhandenen Projekt `jagdlatein-a17b1` geprüft: Nach OAuth-Authentifizierung wird am festen Resource-Manager-Endpunkt `projects/jagdlatein-a17b1:testIamPermissions` nur `cloudmessaging.messages.create` abgefragt. Es gibt in dieser Prüfung keine FCM-Nachricht, keinen Gerätetoken, keinen Empfänger und keinen `validate_only`-Sendeaufruf. Die Antwort ist auf vier KiB und sechs Sekunden begrenzt; fehlende Berechtigung, Redirect, falscher MIME-Typ oder ein Fehler lassen Push nicht als bereit gelten.

Die Kontoanzeige verlangt einen aktivierten Worker sowie höchstens 30 Minuten alte technische Anbieter-, Worker- und Monitor-Prüfstände. Sie nennt die Dienste dann technisch authentifiziert und weist weiterhin auf den fehlenden Zustelltest hin. `verification` bleibt `provider_authentication_only`, `deliveryConfirmed` bleibt `false`. Ein SMTP-Ausfall sperrt nur E-Mail, ein Firebase-Ausfall nur Push; der andere aktuelle Kanal kann weiterarbeiten.

## Versandgrenzen und Identität

Ein Drain verarbeitet höchstens 40 Nachrichten, mit maximal vier parallelen Zustellungen. Weitere Nachrichten verbleiben für spätere Ticks. Das Arbeitsbudget beträgt höchstens 45 Sekunden. Datenbankaufrufe sind clientseitig auf vier Sekunden, ein Provideraufruf auf acht Sekunden begrenzt. Eine neue Charge startet nur mit mindestens 24 Sekunden Restbudget; acht Sekunden am Ende bleiben für die dauerhafte Nachrichtenbestätigung und die Laufbestätigung reserviert. Nach dem Send-Cutoff und nach einem Timeout können aufbewahrte Promise-Fortsetzungen keinen weiteren Plattformversand starten.

Jede Nachricht wird unmittelbar vor dem Anbieteraufruf erneut gegen aktuelle Kontogeneration, persönliche Zustimmungsrevision, Quellenregion und aktuelle Gruppenmitgliedschaft geprüft. Push prüft zusätzlich je Plattformgruppe die aktuelle Token-Zuordnung, Plattform, Registrierungsart und Änderungszeit. Neue Konten mit derselben E-Mail-Adresse erhalten keine alten Kontoberechtigungen durch diese Prüfung. Gruppenmitgliedschaft aktiviert niemals selbst einen Kanal.

Providerannahme und Datenbankbestätigung sind keine gemeinsame Transaktion. Bei Timeout, Teilerfolg oder fehlender eindeutiger Bestätigung bleibt die Nachricht `uncertain`; sie wird nicht automatisch wiederholt. Alte aufgegebene `sending`-Leases werden ebenfalls nicht automatisch erneut versendet. Ein als `sent` bestätigter Provideraufruf bezeichnet die Annahme durch SMTP/FCM, keinen nachgewiesenen Empfang auf einem Endgerät.

Ein bereits gestarteter Datenbankaufruf kann nach einer clientseitigen Frist noch fertig werden. Die zusätzlichen datenbankseitigen Mode- und Leaseprüfungen sowie die lokale Sendesperre verhindern daraus einen verspäteten neuen Provideraufruf. Die bestehende Bereinigung der Pending-Outbox prüft weiterhin die ausstehenden Datensätze; bei sehr grossem Bestand sind zusätzliche Archivierung und Kapazitätsmessungen erforderlich. Die feste Versandgrenze allein ist keine unbegrenzte Skalierungszusage.

## Lokale und anschliessende Prüfung

Die PGlite-Regressionen führen die tatsächlichen Migrationen gegen synthetische Konten aus. Sie prüfen insbesondere den inaktiven Ausgangszustand, private Tabellenrechte, reine Digest-Autorisierung, Konkurrenz um den globalen Lease, abgelaufene Tokens, reine Probe ohne Claim, Baseline ohne Nachrichten, persönliche und gruppenabhängige letzte Versandgrenzen sowie den Ausschluss automatischer Wiederholung unklarer Sendungen.

Die Serverregressionen prüfen echte Adapterpfade mit isolierten Doubles: SMTP-`verify()` ohne `sendMail`, den begrenzten Firebase-IAM-Request ohne Empfänger, getrennte Kanalfehler, 40er-Drain mit höchstens vier parallelen Adaptern, Zeitreserve vor Claim, Send-Cutoff, späte Push-Fortsetzungen und den geschützten HTTP-Endpunkt. Die bisherigen Quellen-/PDF-, Kontogenerations-, Revisions- und SQL-Prüfungen bleiben erhalten.

Dieser Bericht behauptet noch keine Live-Aktivierung. Nach separater Anwendung und Bereitstellung sind ausschliesslich folgende echte, nicht zustellende Schritte vorgesehen: technische Probe mit dem Vault-Bearer, erster Quellen-Monitor zur Baseline, Prüfung der sicheren Statusfelder und anschliessende ausdrückliche Aktivierung der beauftragten regulären Terminsteuerung. Es werden dafür weder persönliche Testnachrichten noch künstlich veränderte Quellenereignisse erzeugt.

## Ergänzende technische Originalquellen

Live-Ergebnis nach der Root-Rückprüfung: Die technische Probe und Aktivierung wurden nicht ausgeführt. Verwaltete pg_net-Objekte gehören supabase_admin; postgres konnte die öffentlichen Netzwerk-Tabellenrechte nicht wirksam entziehen. Eine zusätzliche, unabhängig geprüfte Laufzeitsperre prüft effektive Rechte vor jedem Vault-Zugriff. Die ausschliesslich für diesen Versuch neu installierte, unbenutzte pg_net-Erweiterung wurde unter strikten Leerstands- und Fremdaufrufer-Prüfungen ohne CASCADE wieder entfernt. Worker und eigener Cron-Job bleiben deaktiviert; Outbox und Baselines sind leer. Es wurden keine Test- oder regulären Meldungen gesendet und kein Bearer in eine Netzwerkanfrage eingereiht. Die sichere Aktivierung bleibt an einer geeigneten Plattformkonfiguration blockiert. Isolierte Anbieter-Doubles und erfolgreich angewendete DDL sind kein Ersatz für diese Live-Rückprüfung.

- [Nodemailer: SMTP-Verifikation](https://nodemailer.com/smtp#verifying-the-configuration) – tatsächlich gelesen; `verify()` sendet keine Nachricht und bestätigt keinen bestimmten Absenderempfang.
- [Google Cloud: projects.testIamPermissions](https://docs.cloud.google.com/resource-manager/reference/rest/v3/projects/testIamPermissions) – tatsächlich gelesen; reiner Berechtigungsabgleich am festen Projekt ohne Gerätebezug.
- [Google Cloud: Firebase-Cloud-Messaging-Berechtigungen](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging) – tatsächlich gelesen; genaue Berechtigung `cloudmessaging.messages.create`.
- Die lokal gelesene vorhandene Firebase-Admin-Implementierung 14.4.0 in `credential-internal.js` bestätigt den für die Prüfung verwendeten OAuth-Scope `cloud-platform`.
- Supabase-Skills sowie die gelesene Postgres-Referenz zu `FOR UPDATE SKIP LOCKED` wurden für die vorhandene atomare Queue und die zusätzlichen Leasegrenzen berücksichtigt. Die Root-Prüfung der aktuellen Supabase-Dokumentation zu Cron, pg_net und Vault erfolgt vor der separaten Scheduler-Aktivierung.

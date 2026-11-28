# Enges Datenbank-Hardening am 28. November 2026

## Umfang und tatsächliche Vorprüfung

Dieses Paket ändert ausschliesslich den festen Suchpfad von vier vorhandenen Funktionen und ergänzt drei Indizes für neue Revier-Fremdschlüssel. Es ergänzt keine Lerninhalte und ist keine fachliche oder vollständige Sicherheitszertifizierung.

Die Katalogmetadaten des Projekts `tjbcmhhwazioyosvrezo` wurden am 28. November 2026 tatsächlich gelesen. Dabei wurden keine Konten-, Beitrags-, Revier- oder anderen Nutzerzeilen abgefragt. Der Vorher-Nachweis mit Originaldefinitionen, ACL und Katalogmetadaten liegt ausserhalb des Repositories unter `work/mein-revier-nov28/legacy-function-hardening-before.json` im Chatworkspace.

| Vorhandene Funktion | Ursprünglicher Körper: MD5 zur Driftprüfung | Vorher |
| --- | --- | --- |
| `public.add_comment(text,jsonb)` | `266835dd46fa1ee2d1b31f6467cacd9d` | plpgsql, INVOKER, kein fester Suchpfad |
| `public.get_server_time()` | `b55058b147039dc74834aac9b6d04553` | plpgsql, INVOKER, kein fester Suchpfad |
| `public.increment_likes(integer)` | `7402dc0d4cf03b5644442b3232f4636f` | plpgsql, INVOKER, kein fester Suchpfad |
| `public.set_updated_at()` | `87807d1fea78a778b13c706920cebcc4` | plpgsql, INVOKER, kein fester Suchpfad |

Alle vier gehörten `postgres`. Ihre bestehenden EXECUTE-Rechte für PUBLIC, `anon`, `authenticated` und `service_role` werden bewahrt. Die drei API-Rollen hatten tatsächlich kein CREATE-Recht im Schema `public`. Die Migration überprüft diesen Zustand erneut und bricht bei Abweichungen ab. Die MD5-Werte dienen ausschliesslich zum Erkennen einer abweichenden Definition, nicht als kryptografische Sicherheitszusage.

## Konkrete Änderung und Grenzen

`20261128173201_revier_schema_hardening.sql` wurde mit der zuvor anhand offizieller NPM-Metadaten geprüften Supabase CLI 3.4.0 durch `supabase migration new revier_schema_hardening` angelegt. Die Migration verwendet nur vier `ALTER FUNCTION ... SET search_path` und drei `CREATE INDEX IF NOT EXISTS`, umgeben von Transaktion und Driftprüfungen. Sie erzeugt keine neuen Funktionen, schreibt keine Anwendungsdaten um und ändert keine Rechte, Eigentümer oder Funktionskörper.

Der feste Pfad lautet `pg_catalog, public, pg_temp`. Der ausdrücklich letzte temporäre Suchpfad ist wesentlich: Bei dessen Weglassen würde eine temporäre Relation vor einer vorhandenen Tabelle `public.posts` aufgelöst. Der Pfad bevorzugt `public` vor dem temporären Schema, qualifiziert die noch unqualifizierte Referenz in `add_comment` jedoch nicht vollständig. `public.posts` fehlt im tatsächlich geprüften Live-Katalog. Ohne passende temporäre Tabelle bleibt deshalb der Fehler `undefined_table` bestehen. Mit einer passenden temporären Tabelle kann `add_comment` weiterhin auf diese zurückfallen, ausschliesslich mit den Rechten des aufrufenden Kontos. Die bereits qualifizierte Referenz in `increment_likes` erhält diesen Fallback nicht. Aufgerufene Katalogfunktionen stehen vor gleichnamigen Funktionen in anderen Schemas. Die bestehenden INVOKER-Regeln sowie Tabellenrechte und RLS gelten weiter; es werden weder Tabellen angelegt noch Funktionskörper geändert. Ein leerer Suchpfad mit vollständig qualifizierten Referenzen würde eine zusätzliche Änderung des alten Funktionskörpers verlangen und gehört nicht zu diesem engen Paket.

Folgende nicht eindeutigen Btree-Indizes decken jeweils die führende Fremdschlüsselspalte ab:

| Neuer Index | Tabelle und Spalte |
| --- | --- |
| `revier_outbox_account_generation_idx` | `public.revier_notification_outbox(account_generation)` |
| `revier_team_invites_team_id_idx` | `public.revier_team_invites(team_id)` |
| `revier_teams_owner_generation_idx` | `public.revier_teams(owner_generation)` |

Die drei konkreten Fremdschlüssel samt CASCADE-Regel werden vor der Änderung geprüft. Ein gleichnamiger fremder oder abweichender Index wird durch `IF NOT EXISTS` nicht stillschweigend akzeptiert: Eine anschliessende Katalogprüfung verlangt genau den erwarteten gültigen, bereiten, einfachen UUID-Btree-Index. Bei einem Fehler wird die gesamte Transaktion zurückgerollt. Vorhandene Indizes werden weder gelöscht noch verändert. Transaktionslokale Grenzen von fünf Sekunden für Sperren und 30 Sekunden pro Statement verhindern unbegrenztes Warten; sie bleiben nach Transaktionsende nicht in der Sitzung gesetzt.

Die vorhandenen öffentlichen EXECUTE-Rechte bleiben ausdrücklich bestehen, da die Nutzung durch ältere Clients nicht abschliessend bekannt ist. Dieses Paket behauptet daher weder eine vollständige Prüfung dieser alten öffentlichen Schnittstellen noch einen vollständigen Schutz der Datenbank vor Angriffen.

## Isolierte Prüfung

`scripts/test-revier-schema-hardening.cjs` verwendet die vorhandene PGlite-Laufzeit und ausschliesslich synthetische Tabellen, Rollen und Daten. Die vier tatsächlich gelesenen Originaldefinitionen sind als Literale im Test enthalten; der Test benötigt keine Workspace-Datei und kontaktiert weder Supabase noch einen Anbieter.

17 unterschiedliche Tests ohne übersprungene Fälle bestehen. Sie prüfen insbesondere:

- Originalkörper als exakt gleiche UTF-8-Bytes, OID, Signatur, Rückgabetyp, Owner, ACL, INVOKER und übrige Funktionsattribute vor und nach der Migration.
- Wiederholte Anwendung, exakte drei neue Indizes und unveränderte vollständige Metadaten sämtlicher vorher vorhandener Indizes.
- Echte Schattenrelationen in einem Callerschema und `pg_temp` sowie eine eigene `now()`-Funktion; ein positiver Kontrollaufruf reproduziert das vorherige Verhalten. Bei vorhandener `public.posts` wird diese danach vor der temporären Relation verwendet; Katalogzeit wird vor der Schattenfunktion aufgelöst.
- Fehlende `public.posts` ohne temporäre Tabelle behält vor und nach dem Patch den Fehler `undefined_table`. Ein eigener synthetischer TEMP-Fallback bleibt unter INVOKER nutzbar, ohne geschützte Tabellen oder eine temporäre Tabelle eines anderen aufrufenden Rolleninhabers verändern zu können.
- Unverändertes Kommentar-/Like-Verhalten, Filterung und Transaktionszeit; fehlende Tabellenrechte und bestehende RLS werden durch INVOKER weiterhin beachtet.
- Vollständiger Abbruch bei fremdem Körper, ACL, Owner, DEFINER-Status, Suchpfad, Schema-CREATE-Rechten oder geändertem Fremdschlüssel.
- Ein abweichender gleichnamiger Index führt nachweislich zum Rollback aller vier Suchpfade und der anderen neu angelegten Indizes.

Testaufruf mit bereits vorhandener isolierter Laufzeit:

```powershell
$env:JL_PAYPAL_TEST_PGLITE_PATH = '<bestehender PGlite-Paketordner>'
node --test scripts/test-revier-schema-hardening.cjs
```

Die lokalen Testergebnisse sind keine Behauptung einer bereits erfolgten produktiven Anwendung. Der produktive Zustand muss nach gesonderter Anwendung durch eine erneute Katalogabfrage und die Supabase-Advisors überprüft werden. Es wurden für diese Tests keine echten Nutzer-, Zahlungs- oder privaten Revierdaten gelesen oder verändert.

## Produktive Rückprüfung

Die unabhängig gegengeprüfte Migration wurde am 28. November 2026 über die bestehende Supabase-Anbindung angewendet. Die anschliessende Katalogabfrage bestätigt vier feste Suchpfade bei exakt erhaltenen Funktionskörpern, ACLs, Eigentümern und Aufruferattributen sowie genau drei zusätzliche gültige, bereite Indizes. Alle vorher erfassten Indizes sind unverändert. Ein tatsächlicher, rein lesender Aufruf von `get_server_time()` stimmt mit der Transaktionszeit überein. Die zehn Reviertabellen behalten RLS und gesperrte Direktrechte; der Benachrichtigungsworker bleibt ausgeschaltet.

Die frisch gelesenen Advisors melden keine veränderlichen Funktionssuchpfade mehr und keine fehlenden Fremdschlüsselindizes bei den drei betroffenen Reviertabellen. Die Gesundheitsprüfung liefert keine Hinweise. Allgemeine Hinweise ausserhalb dieses Pakets, bewusst fehlende direkte RLS-Policies bei RPC-geschützten Tabellen sowie noch unbenutzte neue Indizes sind davon getrennt. Der vollständige technische Vorher-/Nachher-Nachweis liegt unter `work/mein-revier-nov28/legacy-function-hardening-before.json` und `legacy-function-hardening-after.json` im Chatworkspace. Es erfolgte kein Versand und keine Änderung von Nutzer- oder Zahlungszeilen.

## Ergänzende technische Quellen

- [PostgreSQL 17: CREATE FUNCTION, sichere Suchpfade und temporäre Schemas](https://www.postgresql.org/docs/17/sql-createfunction.html) – vom Root vor dem Patch gelesen; Begründung für die ausdrückliche letzte Position von `pg_temp`.
- [Supabase: Database Functions](https://supabase.com/docs/guides/database/functions) – vom Root aktuell gelesen; INVOKER und feste Suchpfade, ohne zusätzliche DEFINER-Rechte.
- [Supabase: Changelog](https://supabase.com/changelog.md) – vom Root vor dem Patch auf relevante Breaking Changes geprüft.
- [Supabase: Query Optimization](https://supabase.com/docs/guides/database/query-optimization) und die tatsächlich gelesene Skill-Referenz `query-missing-indexes.md` – Index auf der referenzierenden Fremdschlüsselseite; keine aus Messungen erfundenen Beschleunigungswerte.

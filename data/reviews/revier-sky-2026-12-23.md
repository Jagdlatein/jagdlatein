# Sonne und Mond im Revier

Geprüft am 23. Dezember 2026. Die Anzeige berechnet für die übergebene Reviermitte Aufgang und Untergang von Sonne und Mond sowie den beleuchteten Anteil der Mondscheibe um 12 Uhr Ortszeit. Die Tagesauswahl folgt wie die Revierplanung der Zeitzone Europe/Zurich für den Zeitraum 2000 bis 2099. Die Koordinatenschranken entsprechen dem Wetterwerkzeug und prüfen keine Landeszugehörigkeit. Ohne gültigen Punkt gibt es keine Zeiten. Der Reviermittelpunkt kann bei mehreren Teilflächen ausserhalb des Geländes liegen.

## Grenzen und Bestandsabgleich

Die Werte sind gerundete Rechenergebnisse für freien Horizont. Geländehöhe, Berge, Bewölkung und tatsächliche Atmosphäre vor Ort werden nicht erfasst. Der Mond kann an einem Tag nur aufgehen oder nur untergehen. Das Symbol zeigt die Phase schematisch. Ein gerundeter Wert von 0 oder 100 Prozent bestimmt keinen exakten Phasenzeitpunkt. Die Anzeige macht keine Aussagen über Jagdzeiten, Sicherheit oder Wildaktivität. Die Lektion zum Gelände und ihre fünfte Frage in `lib/learning-practice.js` bleiben unverändert. Das Modul gibt keine Erfolgsprognose aus.

## Gelesene Quellen und Zuordnung

- Das [U.S. Naval Observatory, Rise, Set, and Twilight Definitions](https://aa.usno.navy.mil/faq/RST_defs) definiert Aufgang und Untergang für Sonne und Mond am freien Horizont und beschreibt fehlende Mondereignisse, den Einfluss der Atmosphäre sowie örtliche Hindernisse.
- [NOAA Global Monitoring Laboratory, Solar Calculation Details](https://gml.noaa.gov/grad/solcalc/calcdetails.html) erläutert unabhängig den Näherungscharakter berechneter Sonnenzeiten und die Wirkung der Atmosphäre. Die Seite dient zur Methodeneinordnung.
- [NASA Science, Moon Phases](https://science.nasa.gov/moon/moon-phases/) und [USNO, Phases of the Moon and Percent of the Moon Illuminated](https://aa.usno.navy.mil/faq/moon_phases) erklären die sichtbare Beleuchtung der Mondscheibe, Zunahme und Abnahme. [USNO, Complete Sun and Moon Data for One Day](https://aa.usno.navy.mil/data/RS_OneDay) legt den Zeitpunkt für den Tageswert auf lokalen Mittag.
- Die [Physikalisch-Technische Bundesanstalt, Darstellung und Verbreitung der gesetzlichen Zeit in Deutschland](https://www.ptb.de/cms/fileadmin/internet/presse_aktuelles/broschueren/zur_zeit/Flyer_Zeit_2017_web-print.pdf) erläutert MEZ, MESZ und die wiederholte Stunde im Oktober. Die Anwendung folgt den Zeitzonendaten des Geräts.
- [SunCalc von Volodymyr Agafonkin](https://github.com/mourner/suncalc) in Version 2.1.4 liefert die lokale Berechnung. Verwendet wurden die Bibliotheksdokumentation, die installierten Funktionssignaturen und die Implementierung der 24-Stunden-Suche. Der Vergleich mit USNO prüft die Einbindung, keine unabhängige Messreihe. Die Datei `public/licenses/suncalc.txt` enthält den vollständigen BSD-Lizenztext. Es wurden keine Fotos oder Fremdgrafiken eingebunden.

## Kontrollwerte

Die folgenden Referenzwerte stammen aus einzelnen Abfragen der [USNO-Datenschnittstelle](https://aa.usno.navy.mil/data/api) am Prüftag. Alle Punkte sind öffentliche Stadtkoordinaten. Die App ruft diese Schnittstelle nicht auf. Ein separater Versionsstand ist für die hier genutzten Tageswerte nicht angegeben. Zeiten sind Stunden und Minuten, die Prozentwerte gelten für 12 Uhr in der jeweils angefragten Zone.

| Ort und Datum mit Originalantwort | Zeitzone | Sonne auf / unter | Mond auf / unter | Beleuchtung |
| --- | --- | --- | --- | --- |
| [Zürich 23.12.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-23&coords=47.37,8.54&tz=1) | UTC+1 | 08:11 / 16:39 | 15:39 / 07:52 | 99 % |
| [Wien 21.06.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-06-21&coords=48.21,16.37&tz=2) | UTC+2 | 04:54 / 20:59 | 12:31 / 00:26 | 45 % |
| [Berlin 29.03.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-03-29&coords=52.52,13.41&tz=2) | UTC+2 | 06:48 / 19:35 | 15:22 / 05:43 | 86 % |
| [Berlin 25.10.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-10-25&coords=52.52,13.41&tz=1) | UTC+1 | 06:50 / 16:50 | 16:04 / 05:54 | 99 % |
| [Zürich 01.12.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-01&coords=47.37,8.54&tz=1) | UTC+1 | 07:52 / 16:37 | – / 13:00 | 48 % |
| [Zürich 16.12.2026](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-16&coords=47.37,8.54&tz=1) | UTC+1 | 08:07 / 16:36 | 12:06 / – | 42 % |

Die Berliner Kontrollwerte liegen an beiden Umstellungstagen nach der Zeitumstellung. Für Zeiten in der doppelten Oktoberstunde wurden die Ereignisse deshalb zusätzlich direkt in UTC geprüft. In Zürich ergaben sich [am 27.10.2024](https://aa.usno.navy.mil/api/rstt/oneday?date=2024-10-27&coords=47.37,8.54&tz=0) 00:37 UTC für den Mondaufgang und [am 26.10.2031](https://aa.usno.navy.mil/api/rstt/oneday?date=2031-10-26&coords=47.37,8.54&tz=0) 01:25 UTC für den Monduntergang. Die App berechnet dafür 02:36 MESZ und 02:25 MEZ. Der Test toleriert eine Minute Differenz bei den Zeitvergleichen. Dies ist keine Zusage für tatsächlich beobachtbare Zeiten.

Die Tests in `scripts/test-revier-sky.cjs` prüfen zusätzlich die Zeitzonenunabhängigkeit, den Datumswechsel, ungültige Angaben und die eingebettete Bedienung mit gesperrtem Netz, Standort und Speicher.

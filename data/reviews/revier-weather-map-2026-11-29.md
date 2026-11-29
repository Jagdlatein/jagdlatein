# Wind und Temperatur direkt auf der Revierkarte

Technische und begrenzte fachliche Prüfung am 29. November 2026.

## Nutzungsverhalten

«Wind & Wetter» öffnet einen einzelnen Bereich auf der bestehenden Karte.
Erst der weitere ausdrückliche Klick auf «Prognose laden» fordert Daten an.
Die vorhandene Übermittlung bleibt auf den auf zwei Dezimalstellen gerundeten
Flächenmittelpunkt über Jagdlateins Server an MET Norway beschränkt. Keine
Geräteortung, Reviernamen, Kommentare, Grenzen, Konto-Adressen oder
Eintragspositionen werden für diesen Wetterabruf mitgesendet.

Nach dem Laden bleiben Temperatur, Windgeschwindigkeit und Prognosezeit in
einer kompakten Anzeige sichtbar. Die Stundenauswahl benutzt ausschliesslich
die tatsächlich gelieferten, noch gültigen Zeitpunkte. Es werden keine
fehlenden Stunden interpoliert. Kartenbewegung, Stundenauswahl, Fokuswechsel
und die laufende Frischeprüfung starten keinen weiteren Abruf.

Ein einzelner Windpfeil wird am gerundeten Prognosepunkt geografisch verankert.
Bei nicht sichtbarem Punkt gibt es keine erfundene Verankerung am Bildschirm;
«Prognosepunkt auf der Karte zeigen» richtet die Karte ausdrücklich auf ihn.
Der Punkt kann bei konkaven oder getrennten Teilflächen ausserhalb der
Reviergrenze liegen. Das begründet weder eine Messstation noch einen Standort
im eigenen Revier. Grenzen, Einträge und Formulare werden nicht verändert.
Beim ausdrücklichen Punktzeigen wird der kompakte Streifen vorübergehend
ausgeblendet, damit er den Punkt auf kleinen Karten nicht überdeckt. Die
Wetter-Schnellaktion stellt dieselben Werte ohne Neuabruf wieder dar. Auch
im Punktfokus bleiben Prognosezeit, Quelle und Modellhinweis im Kartenfuss.

Es gibt kein flächiges Windraster, keine vervielfachten Modellpfeile und keine
abgeleitete Geruchs-, Gefahren- oder Schusszone. Die Karte zeigt keine
garantierte lokale Strömung am Sitz, im Wald oder in einem bestimmten Tal.

## Konkrete Aussagen und Grenzen

- MET beschreibt `air_temperature` als Temperaturprognose in 2 m und
  `wind_speed` als 10-Minutenmittel der Windgeschwindigkeit in 10 m über Grund.
  Die Anzeige rechnet m/s mit dem Faktor 3,6 in km/h um.
- `wind_from_direction` bezeichnet die Herkunft: 0° ist Nord, 90° Ost.
  Der angezeigte Strömungspfeil verwendet die Gegenrichtung, also
  `(Herkunft + 180°) modulo 360°`. Die Herkunft bleibt zusätzlich als
  «aus N/O/…» lesbar. 360° und 0° werden nur für die Anzeige gleich behandelt;
  das eingelesene Original bleibt unverändert.
- Bei fehlender Richtung wird kein Nordpfeil ergänzt. Bei exakt gelieferter
  Windgeschwindigkeit 0 zeigt die Ansicht keinen Richtungspfeil. Es wird kein
  zusätzlicher meteorologischer Schwellenwert für Windstille erfunden.
- Böen sind streng optional. Der bisherige MET-Compact-Endpunkt liefert sie
  nicht zugesichert; seine URL wird nicht verändert. Fehlende Werte bleiben
  fehlend. Eine vorhandene Böenangabe wird nur mit korrekter Einheit und
  endlicher Zahl übernommen. Die Darstellung verspricht keine Böendaten.
- Der MET-Globalbereich verwendet laut dessen Dokumentation ein Modell mit
  ungefähr 9 km horizontaler Auflösung. MET warnt besonders bei Wind und
  komplexem Gelände vor örtlichen Abweichungen. Diese Angabe beschreibt das
  Modell, keine unabhängige Bestätigung seiner Vorhersagegüte.

Modellstand, Datenabruf, Quellenprüfung und frühester neuer Quellenabruf bleiben
getrennte Angaben. Eine Modellprognose ist keine Live-Messung oder amtliche
Warnung. Die passenden amtlichen Wetter-/Warnlinks bleiben am Ende verfügbar.
Wesentliche Modell-, Standort- und Geländegrenzen sind direkt bei den Werten
sichtbar, die ergänzenden Quellen standardmässig geschlossen unten.

## Technik, Datenschutz und Erhalt

Der neue Hook bindet vollständige URL inklusive Query/Hash, Konto-Generation,
Revier, Land/Region, tatsächlichen Grenzinhalt und gerundeten Punkt. Alte
Aktionen, Antworten und Leser sind nach Abmeldung, Entwurfs-/Kontowechsel oder
Unmount gesperrt. Nur ein Abruf gleichzeitig; Zeitlimit, Herkunft,
Content-Type, UTF-8 und ein gestreamtes 64-KiB-Limit werden geprüft. 401/403/409
werden vor dem Lesen des Antwortinhalts an die Kontoinvalidierung übergeben.
Abgelaufene Werte und ihr Pfeil verschwinden ohne automatischen Neuabruf.

Der Mittelpunkt wird bei Kamerabewegungen wiederverwendet. Eine in-place
geänderte Grenze wird weiterhin erkannt. Die zusätzliche Darstellung in der
vorbereiteten Google-Karte nutzt dieselbe einzelne Geometrie; keine neue
Maps-Instanz pro Wetter-/Stundenwechsel. Der Google-Dienst bleibt von seiner
separaten Konfiguration und Kostenfreigabe abhängig.

Das bestehende JSONB-Wettercacheformat erlaubt die optionalen Windfelder ohne
Migration. Alte gespeicherte Prognosen ohne Richtung bleiben lesbar. Vorhandene
Zwischenspeicherung, Mindestwartezeit, globale Abrufbegrenzung, Tageslimits,
Kontoprüfung und Datenschutz bleiben erhalten. Keine produktive Migration,
keine Direktabfrage von Wettercachezeilen und keine Testnachricht.

Die tatsächliche Supabase-Metadatenprüfung bestätigte die drei Wettertabellen
mit RLS und ohne Leserecht für `anon`/`authenticated`; alle fünf Wetter-RPCs
sind für diese Rollen gesperrt und nur für die vorhandene Serverrolle
ausführbar. Dabei wurden keine Kundendaten oder Standortzeilen gelesen.
Dies ist kein Nachweis eines authentifizierten produktiven Wetterabrufs.

## Tatsächlich gelesene Originalquellen

- MET Norway: [Locationforecast-Datenmodell und Variablentabelle](https://api.met.no/doc/locationforecast/datamodel),
  [JSON-Format](https://docs.api.met.no/doc/ForecastJSON.html),
  [Nutzungsbedingungen](https://api.met.no/doc/TermsOfService).
  Primärbeleg für Bedeutung, Einheit, Verfügbarkeit und Modellgrenzen der
  verwendeten Prognosefelder; nicht als unabhängige Messung dargestellt.
- Met Office: [Windmessung](https://weather.metoffice.gov.uk/guides/observations/how-we-measure-wind)
  und [Prognosezeichen](https://weather.metoffice.gov.uk/guides/what-does-this-forecast-mean).
  Unabhängige methodische Erläuterung von Herkunft, Höhe und Richtungspfeilen;
  keine Validierung einer konkreten MET-Vorhersage.
- MeteoSchweiz: [Original-Beobachterhandbuch](https://www.meteoschweiz.admin.ch/dam/jcr%3A6816453e-7eb1-4d7c-974f-64a0660997c2/Beobachterhandbuch.pdf), PDF-Seite 200, tatsächlich
  gelesener Abschnitt zur Herkunftsrichtung und Winkelkonvention. Genaue
  Original-URL, Dateihash und Textauszug im externen Quellennachweis.
- ESA: [Allgemeine Beschreibung des Wetters](https://www.esa.int/SPECIALS/Eduspace_Weather_DE/SEMM4TJ37SG_2.html),
  Abschnitt Wind. Unabhängige Erläuterung der Herkunftskonvention.
- Google: [Symbolrotation](https://developers.google.com/maps/documentation/javascript/reference/marker#Symbol),
  [Kameraoptionen](https://developers.google.com/maps/documentation/javascript/reference/map).
  Technische Dokumentation der nativen Darstellung, kein Wetterdatenbeleg.

Originalquellensnapshots, genaue Rollen und unabhängige Prüflogs liegen ausserhalb
des Repos unter `work/revier-weather-map-nov29` im Chat-Arbeitsordner. Tests
verwenden ausschliesslich synthetische Prognosen, Standorte, Konten, Uhren und
SDK-Doubles. Keine echte Prognose-, Google-Karten- oder visuelle Geräteprüfung.

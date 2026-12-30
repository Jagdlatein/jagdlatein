# Mein Revier · Mönchengladbach und direkter Revierwechsel

## Stand und Grenzen

Die [Stadt Mönchengladbach](https://geoportal.moenchengladbach.de/portal/sharing/rest/content/items/9cb726747f684ca8ad58c6523dc198cd?f=json) nennt **März 2004** als letzte Änderung am Datenbestand. Die Region «Mönchengladbach · Archiv 2004» ist eine freiwillige historische Ansicht. Sie bestätigt weder heutige Jagdbezirke noch Jagdrechte. Das Datum im Katalog vom 28. November 2024 und der Abruf am 30. Dezember 2026 sind keine fachlichen Aktualisierungen. Ein Tag im März ist nicht belegt.

In der Vorschau sind 30 historische Jagdbezirke blaugrau zu sehen. Sie lassen sich antippen und vergleichen. Weder die Suchliste noch die Übernahme oder der Import als eigenes amtliches Revier stehen für diese Objekte zur Verfügung. Eine technische Kennung ist keine fachliche Reviernummer. Die Einordnung als historische Referenz gilt auch während des Ladens oder bei Ladefehlern.

## Auswahl und Geometrie

Aus den 46 Objekten der [städtischen Ebene 93](https://geoportal.moenchengladbach.de/server/rest/services/K09_Sicherheit_und_Ordnung/Jagdbezirke/FeatureServer/93) stammen 17 Jagdbezirke in Mönchengladbach, sechs in Rheydt und sieben in Wickrath. Die 15 Abschussbezirke und BFA Hardt gehören nicht zur Auswahl. Der [städtische Hinweis zu den Jagdgenossenschaften](https://www.moenchengladbach.de/rathaus/buergerinfo-a-z/allgemeine-verwaltung-buergerservice-ordnung-feuerwehr-dezernat-iii/ordnungsamt-32/allgemeine-ordnungsangelegenheiten/jagdangelegenheiten/informationen-zur-jagdgenossenschaft) ordnet die drei Bereiche ein. Diese Einordnung ist keine zweite Vermessung.

Der [gefilterte Auszug in EPSG 4326](https://geoportal.moenchengladbach.de/server/rest/services/K09_Sicherheit_und_Ordnung/Jagdbezirke/FeatureServer/93/query?where=Bezeichnung+LIKE+%27Jagdbezirk+%25%27+OR+Bezeichnung+LIKE+%27Jadgbezirk+%25%27&outFields=OBJECTID%2CBezeichnung&returnGeometry=true&outSR=4326&orderByFields=OBJECTID+ASC&f=json) enthält nur OBJECTID, Bezeichnung und Polygonringe. Die beiden Schreibweisen «Jagdbezirk» und «Jadgbezirk» bleiben erhalten, auch bei Objekt 22. Die Kennungen 16 bis 32 und 34 bis 46 beziehen sich nur auf diese Ausgabe. Keine Verknüpfung mit dem älteren ZIP mit abweichenden Kennungen und Geometrien.

Jagdlatein hat die Reihenfolge der Punkte pro Ring für GeoJSON umgekehrt. Die unabhängige Gegenprüfung erfasste sämtliche Bezeichnungen, Kennungen, 31 geschlossene Ringe und 6 857 Koordinatenpaare. Die Koordinaten in der Zahlendarstellung der App stimmen nach Umkehr exakt überein. Objekt 34 behält die Aussparung mit acht Positionen im Aussenring mit 161 Positionen. Keine Glättung oder Vereinigung von Flächen. Der Kontrollvergleich mit der UTM-Ausgabe der Stadt in EPSG 25832 ergab höchstens 9,22 × 10⁻¹⁰ Grad Differenz je Achse. Beide Ausgaben beruhen auf derselben amtlichen Quelle. Die Linien von acht Paaren unterschiedlicher Objekte kreuzen sich abseits der Endpunkte. Die Karte behält die getrennten Objekte und die Auswahl bei Mehrfachtreffern bei.

| Stand | Bytes | SHA-256 |
| --- | ---: | --- |
| Städtische Antwort, 30. Dezember 2026 | 276043 | `2acb628ecdc64e57679954cddbfaeaeb8c1bdc74591751c4743b7accea334a72` |
| Jagdlatein Archivseite 0 | 265671 | `98b68b135688b25d6573f6cc2e89109469bee25e2ea73fc31f88d2f75f1718b5` |

## Bedienung und Prüfung

Unter «Revier oder Region» stehen zuerst die vorhandenen Einträge unter «Meine Reviere». Der direkte Wechsel bleibt auch möglich, wenn eine amtliche Quelle noch lädt oder ausfällt. Gleichnamige Einträge erhalten die bisherigen Orts- und Zählzusätze. Ein Wechsel übernimmt das ausgewählte Revier in den Entwurf erst mit der passenden Kartenadresse. Er speichert nichts automatisch und erzeugt keine Kopie. Bestehende Einrichtungen, Beobachtungen und Planungen bleiben erhalten.

Die Prüfungen verwenden lokale Konten- und Transportattrappen, die echte Archivseite, eine SVG-Karte und eine simulierte Google-Kartenschnittstelle. Keine Ortsabfrage, kein Zugriff auf ein Nutzerkonto und keine Prüfung an einem echten Mobilgerät.

## Quelle und Lizenz

Stadt Mönchengladbach, Fachbereich Geoinformation, Quelle Ordnungsamt. [Jagdbezirke im Geoportal](https://geoportal.moenchengladbach.de/portal/home/item.html?id=9cb726747f684ca8ad58c6523dc198cd), [Nutzungsbedingungen](https://www.moenchengladbach.de/rathaus/buergerinfo-a-z/planen-bauen-mobilitaet-umwelt-dezernat-vi/fachbereich-geoinformation-62/geoportalmg/mit-bebauungsplansuche/nutzungsbedingungen-und-copyright), [Open Data der Stadt](https://www.moenchengladbach.de/open-data), [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0).

# Kärnten: direkte Revierwahl auf der Karte

Technischer Änderungsstand: 12. Dezember 2026. Keine neue rechtliche Prüfung der Grenzen.

Die ausdrücklich gewählte Region Österreich / Kärnten nutzt den bestehenden begrenzten Abruf: ein Index und 31 einzeln geprüfte private Kartenteile, zwei parallele Abrufe und unveränderte Antwort- und Zeitgrenzen. Der ganze Katalog wird erst nach vollständiger Prüfung sichtbar. Die 14 bisherigen automatischen Quellen bleiben unverändert; Kärnten ist die fünfzehnte ausdrücklich auswählbare Quelle.

Die 1815 Originalobjekte, ihre Kennungen, Typen, Punkte und Ringe bleiben unverändert. 1800 Formen sind darstellbar, darunter 83 Gehege als Referenzobjekte ohne Revierübernahme; 15 Originalgeometrien bleiben ohne Form. Original-STAND 2026 und RECHTSSTAN 2021 bestätigen keine heutigen Pacht- oder Rechtsgrenzen. Quelle und sichtbare Geltungsgrenzen bleiben auf der Karte erhalten.

Ein Revier lässt sich im bestehenden Auswahlbild direkt antippen. Die Übernahme verwendet die aktuelle geprüfte Daten- und Eintragsidentität. Sie erstellt nur einen lokalen Entwurf; erst die ausdrückliche Speicherung ändert das Revierkonto. Abgelehnte Navigation, alte Kartenaktionen, Kontowechsel, beobachtete Adresswechsel und abgebrochene Antworten dürfen keinen fremden Stand übernehmen.

Für den Ausschnitt werden die Grenzen aller 1800 unterstützten Originalformen vollständig zu einer einzigen Kamera-Hülle zusammengefasst. Diese Hülle ersetzt keine gespeicherte Reviergeometrie. Die allgemeinen Geometrie-, Abruf- und Kameragrenzen anderer Quellen bleiben unverändert. Manuelles Verschieben oder Zoomen wird durch einen erneuten Datenabruf nicht zurückgesetzt.

Die regulären K-Datenzugriffe verwenden dieselbe angemeldete Kontenidentität und aktuelle Kontoprüfung wie die übrigen Revier-APIs. Die separate reine Admin-Vorschau behält ihre frische Adminprüfung. Ihr exakter Middleware-Durchlass führt auch anonyme Aufrufe zur vorhandenen serverseitigen Prüfung; benachbarte Adminpfade erhalten keine Ausnahme.

## Herkunft und Nachweise

- [Land Kärnten – KAGIS](https://kagis.ktn.gv.at/) und [Originaldatensatz](https://www.data.gv.at/datasets/2cc07986-34a4-4d2b-b1de-ce3f5ba48a26), Datensatzrevision 17. Februar 2026. Die Datenquelle ist keine unabhängige Wiederholung ihrer eigenen Geometrien.
- [KAGIS-Nutzungsbedingungen](https://kagis.ktn.gv.at/Geodaten/Nutzungsbedingungen), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Quellen-, Lizenz- und Änderungshinweise bleiben erhalten.
- Die bereits dokumentierte Umrechnung mit BEV-GIS-Grid 2021 und der EPSG:1149-Pipeline bleibt unverändert. [BEV / OSGeo-PROJ-Herkunft](https://cdn.proj.org/at_bev_README.txt) beschreibt die Umrechnung, keine neue Vermessung oder Genauigkeitszertifizierung.
- Regressionen prüfen den vollständigen begrenzten Abruf, Originalformen, direkte SDK-Auswahl bis zur echten Revier-Entwurfsverwaltung, Navigationsfehler, Konto-/Adresslebenszeiten und Kamera-Verhalten mit isolierten HTTP-, Speicher- und SDK-Doubles. Eine solche Prüfung ist kein Test auf einem physischen Android- oder iOS-Gerät.

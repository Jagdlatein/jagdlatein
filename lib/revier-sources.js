import { normalizeExamProfile } from "./exam-profile";
import { REGIONAL_MAP_SOURCES } from "./revier-regional-sources";
import { getRevierBoundarySource } from "./revier-boundary-sources";

// Browser-safe gateways only. No protected learning texts, personal territory
// data, inferred hunting permissions or unverified DACH-wide news feeds.
// gatewayCheckedOn records the source entry check, not legal certification.
export const revierSources = Object.freeze([
  {
    id: "ch-zh-meldungen", country: "CH", region: "ZH", scope: "region", kind: "meldungen",
    title: "FJV-Bulletins und kantonale Informationen", publisher: "Kanton Zürich · Fischerei- und Jagdverwaltung",
    url: "https://www.zh.ch/de/umwelt-tiere/tiere/jagd.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Merkblätter & Downloads", endText: "Jagdverwaltungen der Nachbarkantone" },
    note: "Beobachtet wird der Abschnitt mit Merkblättern und Bulletins. Eine Seitenänderung ist noch keine bestätigte Rechtsänderung.",
  },
  {
    id: "ch-zh-rechtsgrundlagen", country: "CH", region: "ZH", scope: "region", kind: "jagdzeiten",
    title: "Rechtsgrundlagen und Jagdbetriebsvorschriften", publisher: "Kanton Zürich · Fischerei- und Jagdverwaltung",
    url: "https://www.zh.ch/de/umwelt-tiere/tiere/jagd.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Rechtliche Grundlagen", endText: "Daten & Statistiken" },
    note: "Dieser Zugang verweist auf kantonales Recht und Jagdbetriebsvorschriften. Die verlinkten Originalregelungen und örtlichen Besonderheiten müssen geprüft werden; keine vollständige Jagdzeitentabelle in Jagdlatein.",
  },
  {
    id: "ch-zh-reviere", country: "CH", region: "ZH", scope: "region", kind: "karte",
    title: "Amtliches Revierverzeichnis und GIS", publisher: "Kanton Zürich · Fischerei- und Jagdverwaltung",
    url: "https://www.zh.ch/de/umwelt-tiere/tiere/jagd/jagdreviere.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Im Kanton Zürich wird die Revierjagd ausgeübt.", endText: "Neuverpachtung der Jagdreviere" },
    note: "Amtlicher Zugang zu Revierverzeichnis und Karte. Die Kartengeometrien werden dadurch nicht automatisch in Jagdlatein übernommen.",
  },
  {
    id: "ch-be-meldungen", country: "CH", region: "BE", scope: "region", kind: "meldungen",
    title: "Aktuelles zum Jagen", publisher: "Kanton Bern · Jagdinspektorat",
    url: "https://www.weu.be.ch/de/start/themen/jagd-fischerei/jagd-wildtiere/jagen-kanton-bern.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Auf dieser Seite finden Jägerinnen und Jäger allgemeine Informationen", endText: "Weitere Informationen" },
    note: "Kantonaler Einstieg zur aktuellen Jagdperiode. Verlinkte Dokumente und örtliche Sonderregelungen müssen gesondert geprüft werden.",
  },
  {
    id: "ch-be-jagdzeiten", country: "CH", region: "BE", scope: "region", kind: "jagdzeiten",
    title: "Jagdzeiten und wildraumbezogene Mitteilungen", publisher: "Kanton Bern · Jagdinspektorat",
    url: "https://www.weu.be.ch/de/start/themen/jagd-fischerei/jagd-wildtiere/jagen-kanton-bern/jagdzeiten.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Jagdzeiten im Kanton Bern", endText: "Kontakt" },
    note: "Die Originalseite enthält auch künftige Entwürfe. Datum, Wildraum und geltende Sonderregelungen im Original beachten; kein automatisch berechneter Jagdstatus.",
  },
  {
    id: "at-ooe-schonzeiten", country: "AT", region: "OOE", scope: "region", kind: "jagdzeiten",
    title: "Schonzeiten und geltende Verordnung", publisher: "Land Oberösterreich",
    url: "https://www.land-oberoesterreich.gv.at/19748.htm",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Die entsprechenden Schonzeiten, innerhalb derer", endText: "Wenn Sie Fragen dazu haben" },
    note: "Amtlicher Einstieg mit Verweis auf die geltende Jagdverordnung. Lokale Ausnahmen und persönliche Berechtigungen sind damit nicht vollständig erfasst.",
  },
  {
    id: "de-bw-jagdzeiten", country: "DE", region: "BW", scope: "region", kind: "jagdzeiten",
    title: "Jagd- und Schonzeiten", publisher: "Wildtierportal Baden-Württemberg",
    url: "https://www.wildtierportal-bw.de/de/p/jagd-und-jagdrecht-in-bw/jagdzeiten-1166.html",
    gatewayCheckedOn: "2026-11-28",
    extraction: { startText: "Die Jagd darf im Jahresverlauf", endText: "bleiben unberührt." },
    note: "Die Originalregelung unterscheidet Tiergruppen und gebietsabhängige Ausnahmen. Ein Kalendereintrag allein ist keine Jagdfreigabe.",
  },
].map(source => Object.freeze({ ...source, extraction: Object.freeze(source.extraction) })));

export function getRevierSources(country, region) {
  const target = normalizeExamProfile({ country, region });
  return target ? revierSources.filter(source => source.country === target.country && source.region === target.region) : [];
}

export function getRevierCoverage(country, region, sourceId) {
  const target = normalizeExamProfile({ country, region });
  const sources = getRevierSources(country, region);
  const local = target ? REGIONAL_MAP_SOURCES.filter(item => item.country === target.country && item.region === target.region) : [];
  const legacy = target && getRevierBoundarySource(target.country, target.region);
  const boundarySource = local.find(item => item.id === sourceId) || legacy || local[0];
  const boundary = boundarySource ? {
    status: "available", label: boundarySource.referenceOnly ? (boundarySource.area?.endsWith(" · Orientierung") ? boundarySource.area : boundarySource.area + " zur Orientierung") : boundarySource.partial ? "Amtlicher Quelldatensatz · " + boundarySource.area + " (Teilabdeckung)" : "Amtlicher Quelldatensatz abrufbar",
    description: boundarySource.description,
    url: boundarySource.url, licenseUrl: boundarySource.licenseUrl, termsUrl: boundarySource.termsUrl,
    license: boundarySource.license, datasetDate: boundarySource.datasetDate, serviceVerified: true,
  } : {
    status: "unavailable", label: "Amtliche Reviergrenzen noch nicht eingerichtet",
    description: "Du kannst eine eigene Reviergrenze importieren. Sie wird als eigene Angabe geführt und bestätigt keine amtliche Grenze oder Jagdberechtigung.",
  };
  return {
    status: sources.length ? "pilot" : "unavailable",
    label: sources.length ? "Ausgewählte amtliche Quellen" : "Noch keine geprüften Meldungsquellen eingerichtet",
    description: sources.length
      ? "Diese Quellen gelten für den gewählten Kanton beziehungsweise das Bundesland. Eine vollständige Erfassung aller revierbezogenen Verfügungen und Jagdzeiten ist noch nicht bestätigt."
      : "Die Gebietsauswahl ist verfügbar. Für diese Region werden noch keine aktuellen Meldungen oder vollständigen Jagdzeiten in Jagdlatein bestätigt.",
    boundary,
  };
}

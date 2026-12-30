import { isAargau, aargauKind, AARGAU_2019 } from './revier-swiss-numbers';
import { regionalIndex, regionalSource, regionalTerritoryId } from './revier-regional-sources';
import { ZURICH, zurichEntry, zurichSelectable } from './revier-zurich-catalogue';
import { KAERNTEN_SOURCE, KAERNTEN_FETCHED_AT, getKaerntenBoundaryEntry } from './revier-kaernten-catalogue';
import { getRevierBoundarySourceById } from './revier-boundary-sources';
import { HESSEN_GG_BOUNDARY_SOURCE_ID, getHessenGrossGerauEntry } from './revier-hessen-catalogue';
import { CHEMNITZ_BOUNDARY_SOURCE_ID, getChemnitzBoundaryEntry } from './revier-chemnitz-catalogue';
import { BERN_BOUNDARY_SOURCE_ID, BERN_SNAPSHOT_FETCHED_AT, getBernBoundaryEntry } from './revier-bern-catalogue';

const FIELDS = Object.freeze(['sourceId', 'featureId', 'datasetDate', 'fetchedAt', 'changed']);

// The county's immutable LOKAL_ID is used instead of transient WFS sequence
// numbers. Existing source ID contracts remain strictly numeric and unchanged.
export function isRevierBoundaryFeatureId(sourceId, value) {
  if (isAargau(sourceId)) return !!aargauKind(sourceId, value);
  if (sourceId === ZURICH) return !!zurichEntry(value);
  const local = regionalIndex(sourceId);
  if (local) return local.ids.includes(value);
  return typeof value === 'string' && (sourceId === KAERNTEN_SOURCE.id ? !!getKaerntenBoundaryEntry(value) : sourceId === BERN_BOUNDARY_SOURCE_ID ? !!getBernBoundaryEntry(value) : sourceId === CHEMNITZ_BOUNDARY_SOURCE_ID ? !!getChemnitzBoundaryEntry(value) : sourceId === HESSEN_GG_BOUNDARY_SOURCE_ID ? !!getHessenGrossGerauEntry(value) : /^\d{1,6}$/.test(value));
}

// Date roles come from our versioned source registry, never from imported text.
// A catalogue update must not become an asserted geometry or legal review date.
export function getRevierBoundaryDateLabel(sourceId, fallback = 'Datenstand') {
  const source = getRevierBoundarySourceById(sourceId);
  return ['Metadatenstand', 'Datensatzrevision', 'Archivstand', 'Datenbestand', 'Erfassung', 'Downloadliste'].includes(source?.dateLabel) ? source.dateLabel : fallback;
}

export function getRevierBoundaryDateNotice(sourceId) {
  if (sourceId === ZURICH) return 'Stand des Gesamtbestands GIS-ZH 84. Die einzelne Grenze und das Jagdrecht vor Ort separat prüfen.';
  const source = regionalSource(sourceId);
  if (source) return source.notice;
  if (sourceId === KAERNTEN_SOURCE.id) return 'Kärnten: Original-STAND 2026, RECHTSSTAN 2021; Datensatzrevision 17. Februar 2026, Metadatenrevision 18. Februar 2026 und Katalogrevision 25. August 2026. Tatsächlicher Dateiabruf 11. Dezember 2026, keine neue rechtliche Grenzprüfung. 83 Gehege sind Referenzobjekte ohne Revierübernahme; überlagernde Regeln gesondert prüfen. 15 Originalgeometrien bleiben ohne Form. EPSG:31258 nach BEV-GIS-Grid2021/EPSG:1149 umgerechnet; keine Katastergenauigkeitsbestätigung. Nur Bescheide der Jagdbehörde sind rechtsgültig.';
  if (sourceId === BERN_BOUNDARY_SOURCE_ID) return 'Bern: Wildräume zur Wildbewirtschaftung, keine privaten Pachtreviere. Diese Ebene weist keine Schutzgebietsregeln aus; überlagernde Schutzgebiete und örtliche Regeln gesondert prüfen. Nachführung 1. Januar 2026, Publikation 8. Januar 2026. Eine Originalgeometrie ist nicht darstellbar. Ohne Rechtswirkung oder Bestätigung einer Jagdberechtigung.';
  if (sourceId === CHEMNITZ_BOUNDARY_SOURCE_ID) return 'Chemnitz: Metadatenstand 17. September 2026. Nur Stadtgebiet, keine Sachsen-Gesamtabdeckung. «Chemnitz Zentrum» ist eine getrennte, nicht als Revier übernehmbare Referenzfläche ohne belegte Revier- oder Schutzgebietskategorie. Heutige Rechtsgrenzen und Jagdberechtigung sind nicht bestätigt.';
  if (sourceId === HESSEN_GG_BOUNDARY_SOURCE_ID) return 'Kreis Groß-Gerau: Datenbestand 14. September 2026; Einzeldatensatz-Angabe 23. Dezember 2023; Metadatenrevision 19. November 2026. Teilabdeckung Hessen. Nicht jede Teilfläche ist damit als bejagbar bestätigt; heutige Rechtsgrenzen und Jagdberechtigung gesondert prüfen.';
  if (sourceId === 'ch-sg-jagdreviere-20240819') return 'St. Gallen: Archivstand 19. August 2024; Lagegenauigkeit laut Quelle 10–25 m. Das Produktprofil nennt 2016–2024; die Geltung für heutige Pachtgrenzen ist nicht bestätigt. Nur informative Darstellung ohne Rechtswirkung.';
  if (sourceId === 'de-ni-ammerland-jagdbezirke-20250619') return 'Ammerland: Die Metadaten nennen den Massstab 1:50 000. Die Darstellung ist keine grundstücks- oder metergenaue Grenzbestätigung. Das Datum betrifft die Metadaten; heutige Rechtsgrenzen und örtliche Geltung sind nicht bestätigt.';
  if (sourceId === 'ch-ag-jagdreviere-20190101') return 'Aargau: Datenstand 1. Januar 2019, Pachtperiode 2019–2026. Für 2027–2034 gelten geänderte Grenzen; diese Ebene ist dafür nicht bestätigt.';
  if (sourceId === 'at-v-jagdreviere-20260420') return 'Das Datum bezeichnet die in den amtlichen Metadaten genannte Datensatzrevision, keine neue rechtliche Prüfung jeder Grenzlinie. Mehrere Grenzobjekte können zum selben Revier gehören.';
  return getRevierBoundaryDateLabel(sourceId) === 'Metadatenstand'
    ? 'Das Datum betrifft die Katalogangaben. Der Stand der Grenzlinien und die Geltung für die aktuelle Pachtperiode sind nicht bestätigt.'
    : null;
}

export function normalizeRevierBoundarySource(value, profile) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== FIELDS.length || FIELDS.some(key => !Object.hasOwn(value, key))) return null;
  const source = getRevierBoundarySourceById(value.sourceId);
  const snapshot = regionalIndex(source?.id);
  // Reference objects keep their attribution on the map, but cannot be
  // the source of a private territory, import or exported document.
  const kaernten = source?.id === KAERNTEN_SOURCE.id ? getKaerntenBoundaryEntry(value.featureId) : null;
  if (!source || (profile && (profile.country !== source.country || profile.region !== source.region ||
      (source.id === AARGAU_2019 && aargauKind(source.id, value.featureId) !== 'territory') ||
      (snapshot && !regionalTerritoryId(source.id, value.featureId)) ||
      (kaernten && (kaernten.kind !== 'territory' || kaernten.status !== 'ready')) ||
      (source.id === ZURICH && !zurichSelectable(value.featureId)))) ||
      !isRevierBoundaryFeatureId(source.id, value.featureId) ||
      value.datasetDate !== source.datasetDate || snapshot && value.fetchedAt !== snapshot.fetchedAt || source.id === KAERNTEN_SOURCE.id && value.fetchedAt !== KAERNTEN_FETCHED_AT || source.id === BERN_BOUNDARY_SOURCE_ID && value.fetchedAt !== BERN_SNAPSHOT_FETCHED_AT || typeof value.changed !== 'boolean' ||
      typeof value.fetchedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.fetchedAt)) return null;
  const time = new Date(value.fetchedAt);
  if (!Number.isFinite(time.getTime()) || time.toISOString() !== value.fetchedAt || value.fetchedAt.slice(0, 10) < source.datasetDate) return null;
  return Object.freeze({ sourceId: source.id, featureId: value.featureId, datasetDate: source.datasetDate, fetchedAt: value.fetchedAt, changed: value.changed });
}

// A document can arrive without a region (e.g. a KML import). Apply the
// source's own profile in that case so outline exclusions still apply.
export function normalizeRevierDocumentSource(value, territory) {
  const profile = territory?.country === undefined && territory?.region === undefined
    ? getRevierBoundarySourceById(value?.sourceId) : territory;
  return profile ? normalizeRevierBoundarySource(value, profile) : null;
}

export function getRevierBoundaryAttribution(value, date = new Date()) {
  const normalized = normalizeRevierBoundarySource(value);
  if (!normalized) return null;
  const source = getRevierBoundarySourceById(normalized.sourceId);
  const actual = date instanceof Date ? date : new Date(date);
  const year = Number.isFinite(actual.getTime()) ? actual.getUTCFullYear() : new Date().getUTCFullYear();
  return source.id === 'de-rp-trier-jagdbezirke-20240716' ? `(c) Stadt Trier (${year}) / dl-de/by2-0, www.trier.de`
    : source.region === 'LU' ? `© ${year}, rawi Kanton Luzern` : source.attribution;
}

export function getRevierBoundaryNotices(value) {
  const normalized = normalizeRevierBoundarySource(value);
  if (!normalized) return null;
  const source = getRevierBoundarySourceById(normalized.sourceId);
  return Object.freeze({
    title: source.title, url: source.url, license: source.license,
    licenseUrl: source.licenseUrl, termsUrl: source.termsUrl,
    attribution: getRevierBoundaryAttribution(normalized), ...normalized,
    description: source.description,
  });
}

export function markRevierBoundaryChanged(value) {
  const normalized = normalizeRevierBoundarySource(value);
  return normalized ? Object.freeze({ ...normalized, changed: true }) : null;
}

import { getRevierBoundarySourceById } from './revier-boundary-sources';

const FIELDS = Object.freeze(['sourceId', 'featureId', 'datasetDate', 'fetchedAt', 'changed']);

// Date roles come from our versioned source registry, never from imported text.
// A catalogue update must not become an asserted geometry or legal review date.
export function getRevierBoundaryDateLabel(sourceId, fallback = 'Datenstand') {
  const source = getRevierBoundarySourceById(sourceId);
  return ['Metadatenstand', 'Datensatzrevision', 'Archivstand'].includes(source?.dateLabel) ? source.dateLabel : fallback;
}

export function getRevierBoundaryDateNotice(sourceId) {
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
  if (!source || (profile && (profile.country !== source.country || profile.region !== source.region)) ||
      typeof value.featureId !== 'string' || !/^\d{1,6}$/.test(value.featureId) ||
      value.datasetDate !== source.datasetDate || typeof value.changed !== 'boolean' ||
      typeof value.fetchedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.fetchedAt)) return null;
  const time = new Date(value.fetchedAt);
  if (!Number.isFinite(time.getTime()) || time.toISOString() !== value.fetchedAt || value.fetchedAt.slice(0, 10) < source.datasetDate) return null;
  return Object.freeze({ sourceId: source.id, featureId: value.featureId, datasetDate: source.datasetDate, fetchedAt: value.fetchedAt, changed: value.changed });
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

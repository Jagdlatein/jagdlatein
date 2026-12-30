import { AG_ORIGINAL_CATALOGUE } from './revier-aargau-catalogue';
import { AARGAU_2027, regionalIndex, regionalTerritoryId } from './revier-regional-sources';

export const AARGAU_2019 = 'ch-ag-jagdreviere-20190101';
export const THURGAU = 'ch-tg-jagdreviere-20260106';
export const isAargau = id => id === AARGAU_2019 || id === AARGAU_2027;
export const hasSwissNumber = id => id === THURGAU || isAargau(id);

const original = new Map(AG_ORIGINAL_CATALOGUE.map(entry => [String(entry.number), entry]));

// Use the edition attached to the object. In particular, 71 in the earlier
// archive cannot imply a new shape, a different number, or a current right.
export function aargauKind(sourceId, id) {
  if (sourceId === AARGAU_2019) return original.get(id)?.kind || null;
  if (sourceId !== AARGAU_2027 || !regionalIndex(sourceId).ids.includes(id)) return null;
  if (regionalTerritoryId(sourceId, id)) return 'territory';
  return id === '301' || id === '900' ? 'special-area' : null;
}

export function swissNumberLabel(source) {
  if (!hasSwissNumber(source?.sourceId)) return '';
  return 'Nr. ' + source.featureId;
}

export function aargauPeriod(id) {
  return id === AARGAU_2019 ? '2019–2026' : id === AARGAU_2027 ? '2027–2034' : '';
}

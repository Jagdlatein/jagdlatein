import { aargauPeriod } from './revier-swiss-numbers';
import { getRevierBoundarySourceById } from './revier-boundary-sources';

// A district number can recur across districts. Only disambiguate the
// displayed option, never the saved name, key or shared copy.
function area(item) {
  const period = aargauPeriod(item.boundarySource?.sourceId);
  if (period) return 'Aargau · ' + period;
  return getRevierBoundarySourceById(item.boundarySource?.sourceId)?.area || [item.country, item.region].filter(Boolean).join('–');
}

export function revierChoiceLabel(item, list) {
  if (!item) return '';
  const sameName = list.filter(other => other.name === item.name);
  if (sameName.length === 1) return item.name;
  const place = area(item);
  const local = sameName.filter(other => area(other) === place);
  const suffix = local.length > 1 ? ' · ' + (local.findIndex(other => other === item || (item.id && other.id === item.id)) + 1) : '';
  return item.name + ' · ' + place + suffix;
}

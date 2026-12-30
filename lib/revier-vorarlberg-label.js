// VoGIS numbers its WFS features. The provider's other two numeric
// attributes can be empty or recur and are not used as district numbers.
export const VORARLBERG = 'at-v-jagdreviere-20260420';

export function vorarlbergObjectLabel(source) {
  if (source?.sourceId !== VORARLBERG || typeof source.featureId !== 'string' ||
      !/^[1-9]\d{0,5}$/.test(source.featureId)) return '';
  return 'Objekt ' + source.featureId;
}

// Display choices and validation shared by the form, map and saved JSON.
// A camera is a manually placed facility, never a connected device.
export const REVIER_FACILITY_TYPES = Object.freeze([
  Object.freeze({ id: 'hochsitz', label: 'Hochsitz', icon: 'home' }),
  Object.freeze({ id: 'huette', label: 'Hütte', icon: 'home' }),
  Object.freeze({ id: 'wildkammer', label: 'Wildkammer', icon: 'home' }),
  Object.freeze({ id: 'wildkamera', label: 'Wildkamera', icon: 'camera' }),
  Object.freeze({ id: 'sonstiges', label: 'Einrichtung', icon: 'home' }),
]);
export const facilityLabels = Object.freeze(Object.fromEntries(REVIER_FACILITY_TYPES.map(item => [item.id, item.label])));
export const getRevierFacilityIcon = type => REVIER_FACILITY_TYPES.find(item => item.id === type)?.icon || 'home';

export function readRevierEntryIntent(value) {
  if (value === undefined) return { kind: 'facility', type: 'hochsitz' };
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return null;
    const keys = Object.keys(value);
    if (value.kind === 'observation') return keys.length === 1 && keys[0] === 'kind' ? { kind: 'observation' } : null;
    if (value.kind !== 'facility' || !keys.includes('kind') || keys.some(key => !['kind', 'type'].includes(key))) return null;
    const type = !Object.hasOwn(value, 'type') || value.type === undefined ? 'hochsitz' : value.type;
    return REVIER_FACILITY_TYPES.some(item => item.id === type) ? { kind: 'facility', type } : null;
  } catch { return null; }
}

export function revierObservationInputTime(date = new Date(Date.now())) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return '';
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

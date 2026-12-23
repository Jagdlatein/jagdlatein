// One voluntary check per facility. A manual battery reading is never live telemetry.
const keys = ['checked', 'due', 'status', 'battery', 'note'];
export function validFieldDay(value) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function normalizeInspection(value, type) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) return null;
  const { checked, due, status, battery, note } = value;
  if (checked !== '' && !validFieldDay(checked) || due !== '' && !validFieldDay(due) ||
      due && checked && due < checked || !['open', 'checked', 'repair'].includes(status) ||
      typeof note !== 'string' || note.length > 180 || /[\u0000-\u001f\u007f]/.test(note) ||
      battery !== null && (type !== 'wildkamera' || !Number.isInteger(battery) || battery < 0 || battery > 100)) return null;
  if (status === 'checked' && !checked || status === 'open' && !due && !checked && !note.trim() && battery === null) return null;
  return Object.freeze({ checked, due, status, battery, note: note.trim() });
}

export function needsAttention(inspection, day) {
  return !!inspection && (inspection.status === 'repair' || inspection.battery === 0 ||
    !!inspection.due && inspection.due <= day);
}

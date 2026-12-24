export const REVIER_PLAN_TIME_ZONE = "Europe/Zurich";
export const REVIER_PLAN_MAX_BYTES = 32768;
export const MAX_PLAN_STANDS = 100;
const FIELDS = ["version", "id", "territoryId", "title", "startsAt", "endsAt", "meeting", "participants", "tasks", "documents", "contact", "notes"];
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: REVIER_PLAN_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function fail(message) { throw new Error(message); }
function object(value) { return value && typeof value === "object" && !Array.isArray(value) && [null, Object.prototype].includes(Object.getPrototypeOf(value)); }
function text(value, max, multiline = false) {
  if (typeof value !== "string" || value.length > max || (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) fail("Ein Textfeld ist zu lang oder enthält ungültige Steuerzeichen.");
  return value.trim();
}
const standKeys = ["id", "number", "name", "label", "point"];

export function normalizeStandPoint(point) {
  if (!Array.isArray(point) || point.length !== 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) ||
      Math.abs(point[0]) > 180 || Math.abs(point[1]) > 85) fail("Ungültiger Punkt. Bitte den Stand erneut markieren.");
  return Object.freeze(point.map(n => Number(n.toFixed(6))));
}

export function normalizePlanStands(value) {
  if (!Array.isArray(value) || value.length > MAX_PLAN_STANDS) fail("Pro Termin sind höchstens 100 Personen möglich.");
  const ids = new Set(), numbers = new Set(), points = new Set();
  return Object.freeze(Array.from(value, row => {
    if (!object(row) || Object.keys(row).length !== standKeys.length || !standKeys.every(key => Object.hasOwn(row, key)) ||
        typeof row.id !== "string" || !UUID.test(row.id) || ids.has(row.id.toLowerCase()) ||
        !Number.isInteger(row.number) || row.number < 1 || row.number > 999 || numbers.has(row.number))
      fail("Die Standliste enthält eine fehlende oder doppelte Kennung.");
    const name = text(row.name, 60), label = text(row.label, 60), id = row.id.toLowerCase();
    if (!name || /[\u202a-\u202e\u2066-\u2069]/i.test(name + label)) fail("Bitte für jeden Stand einen gültigen Namen oder ein Kürzel eintragen.");
    ids.add(id); numbers.add(row.number);
    const point = row.point === null ? null : normalizeStandPoint(row.point);
    if (point && points.has(point.join(","))) fail("Dieser Punkt ist schon belegt. Wähle einen anderen Stand.");
    if (point) points.add(point.join(","));
    return Object.freeze({ id, number: row.number, name, label, point });
  }));
}

function localParts(time) {
  const parts = Object.fromEntries(formatter.formatToParts(new Date(time)).filter(part => part.type !== "literal").map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

// Resolve the local civil time rather than silently shifting spring gaps or
// guessing one of the two autumn clock-change occurrences.
export function localRevierTimeToUtc(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) fail("Bitte ein vollständiges Datum mit Uhrzeit zwischen 2000 und 2099 wählen.");
  const naive = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0, 16) !== value) fail("Das Datum oder die Uhrzeit ist ungültig.");
  const candidates = [naive - 3600000, naive - 7200000].filter(time => localParts(time) === value);
  if (!candidates.length) fail("Diese Uhrzeit existiert wegen der Zeitumstellung nicht. Bitte eine andere Uhrzeit wählen.");
  if (candidates.length !== 1) fail("Diese Uhrzeit kommt bei der Zeitumstellung zweimal vor. Bitte eine eindeutige Uhrzeit ausserhalb dieser Stunde wählen.");
  return new Date(candidates[0]).toISOString();
}

export function createRevierPlan(territoryId, id = globalThis.crypto?.randomUUID?.()) {
  if (!ID.test(territoryId || "") || !UUID.test(id || "")) fail("Der Termin kann für dieses Gebiet noch nicht vorbereitet werden.");
  return { version: 1, id, territoryId, title: "Drückjagd", startsAt: "", endsAt: "", meeting: "", participants: "", tasks: "", documents: "", contact: "", notes: "" };
}

export function normalizeRevierPlan(value, territoryId, { requireDate = false } = {}) {
  const withStands = object(value) && Object.hasOwn(value, "stands");
  if (!object(value) || Object.keys(value).length !== FIELDS.length + (withStands ? 1 : 0) || FIELDS.some(key => !Object.hasOwn(value, key)) || value.version !== 1 || typeof value.id !== "string" || !UUID.test(value.id) || !ID.test(value.territoryId || "") || value.territoryId !== territoryId) fail("Die Datei gehört nicht zu diesem Revier oder hat ein unbekanntes Format.");
  const plan = { version: 1, id: value.id.toLowerCase(), territoryId, title: text(value.title, 100), startsAt: text(value.startsAt, 16), endsAt: text(value.endsAt, 16),
    meeting: text(value.meeting, 240), participants: text(value.participants, 2000, true), tasks: text(value.tasks, 2000, true), documents: text(value.documents, 1800, true), contact: text(value.contact, 240), notes: text(value.notes, 2000, true) };
  if (!plan.title) fail("Bitte einen Titel für den Termin eingeben.");
  for (const field of ["participants", "tasks", "documents"]) if (plan[field].split(/\r?\n/).length > 30) fail("Bitte höchstens 30 Zeilen pro Liste verwenden.");
  if (plan.startsAt) localRevierTimeToUtc(plan.startsAt);
  if (plan.endsAt) localRevierTimeToUtc(plan.endsAt);
  if (requireDate && (!plan.startsAt || !plan.endsAt)) fail("Für den Kalendereintrag bitte Beginn und Ende wählen.");
  if (plan.endsAt && !plan.startsAt) fail("Bitte zuerst den Beginn wählen.");
  if (plan.startsAt && plan.endsAt) {
    const duration = Date.parse(localRevierTimeToUtc(plan.endsAt)) - Date.parse(localRevierTimeToUtc(plan.startsAt));
    if (duration <= 0 || duration > 72 * 3600000) fail("Das Ende muss nach dem Beginn und höchstens 72 Stunden später liegen.");
  }
  if (withStands) {
    const stands = normalizePlanStands(value.stands);
    if (stands.length) plan.stands = stands;
  }
  return Object.freeze(plan);
}

export function parseRevierPlan(raw, territoryId) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > REVIER_PLAN_MAX_BYTES) fail("Die Planungsdatei darf höchstens 32 KB gross sein.");
  let parsed;
  try { parsed = JSON.parse(raw.replace(/^\uFEFF/, "")); } catch { fail("Die Datei enthält kein gültiges JSON."); }
  return normalizeRevierPlan(parsed, territoryId);
}
export function serializeRevierPlan(value, territoryId) {
  const plan = normalizeRevierPlan(value, territoryId);
  const raw = JSON.stringify(plan, null, 2) + "\n";
  const encoder = new TextEncoder();
  if (encoder.encode(raw).length <= REVIER_PLAN_MAX_BYTES) return raw;
  const compact = JSON.stringify(plan);
  if (encoder.encode(compact).length > REVIER_PLAN_MAX_BYTES) fail("Der Plan ist grösser als 32 KB. Bitte kürze die Texte für den Dateiexport.");
  return compact;
}

function icsText(value) { return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,"); }
function calendarDate(value) { return value.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"); }
function fold(line) {
  const chunks = []; let current = "";
  for (const character of line) {
    if (new TextEncoder().encode(current + character).length > 75) { chunks.push(current); current = " " + character; }
    else current += character;
  }
  chunks.push(current); return chunks.join("\r\n");
}
export function exportRevierPlanCalendar(value, territoryId, now = new Date()) {
  const plan = normalizeRevierPlan(value, territoryId, { requireDate: true });
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) fail("Der Kalenderzeitpunkt ist ungültig.");
  const description = [["Teilnehmende / Zuständigkeiten", plan.participants], ["Aufgaben", plan.tasks], ["Unterlagen", plan.documents], ["Kontakt", plan.contact], ["Notizen", plan.notes]]
    .filter(([, value]) => value).map(([title, value]) => `${title}:\n${value}`).join("\n\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Jagdlatein//Revierplanung//DE", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${plan.id}@jagdlatein.de`, `DTSTAMP:${calendarDate(now.toISOString())}`, `DTSTART:${calendarDate(localRevierTimeToUtc(plan.startsAt))}`, `DTEND:${calendarDate(localRevierTimeToUtc(plan.endsAt))}`,
    `SUMMARY:${icsText(plan.title)}`, `LOCATION:${icsText(plan.meeting)}`, `DESCRIPTION:${icsText(description)}`, "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

import { normalizeRevierSettings } from "./revier-core";

function cell(value) {
  let text = String(value);
  // Use a visible text prefix rather than an apostrophe/tab that a spreadsheet
  // can discard on re-save. Only potentially formula-leading user text changes;
  // validated numbers, UTC times and ordinary names remain useful as data.
  if (typeof value === "string" && (/^[\s\uFEFF\u200B\u2060'"]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text))) text = "Text: " + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function exportRevierObservationsCsv(territory) {
  const settings = normalizeRevierSettings({ version: 1, territories: [territory], activeId: territory?.id ?? null, channels: { email: false, push: false } });
  if (!settings) throw new Error("Die Sichtungen konnten für dieses Revier nicht geprüft werden.");
  const current = settings.territories[0];
  if (current.observations.some(item => !Number.isFinite(item.position[0]) || !Number.isFinite(item.position[1])))
    throw new Error("Eine Sichtung enthält keine vollständigen Ortskoordinaten.");
  const rows = [["Revier", "Land", "Region", "Wildart", "Anzahl", "Zeitpunkt (UTC)", "Breitengrad", "Längengrad", "Notiz"],
    ...current.observations.map(item => [current.name, current.country, current.region, item.species, item.count, item.observedAt, item.position[1], item.position[0], item.note])];
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

import { createRevierPlan, normalizeRevierPlan } from "./revier-planning";
import { sharedRevierSettings } from "./revier-team-core";

// Task completion stays legible in existing planning files and calendars.
// Never rewrite other lines, including repeated tasks or an empty line.
const marker = /^\[(x| )\] /i;
export function groupTaskLines(tasks) {
  return tasks.split("\n").map((line, index) => ({
    index, done: /^\[x\] /i.test(line), label: line.replace(marker, "").trim(),
  })).filter(item => item.label);
}

export function toggleGroupTask(plan, index) {
  const task = groupTaskLines(plan.tasks).find(item => item.index === index);
  if (!task) throw new Error("Diese Aufgabe ist nicht mehr vorhanden.");
  const lines = plan.tasks.split("\n");
  lines[index] = (task.done ? "" : "[x] ") + lines[index].replace(marker, "");
  return normalizeRevierPlan({ ...plan, tasks: lines.join("\n") }, plan.territoryId);
}

// Copy only the fields shown in the new form. The source id, meeting point,
// instructions, contacts and people must never enter the group's new plan.
export function newGroupTerm(territoryId, source = null) {
  const draft = createRevierPlan(territoryId);
  return { ...draft, title: source?.title || "", startsAt: source?.startsAt || "", endsAt: source?.endsAt || "" };
}

export function withGroupTerm(team, territory, original, value) {
  if (!["owner", "editor"].includes(team.role) || !team.settings.territories.includes(territory))
    throw new Error("Bitte die Gruppe erneut öffnen.");
  const plans = territory.plans || [];
  if (original && !plans.includes(original)) throw new Error("Dieser Eintrag hat sich geändert.");
  if (value) {
    const plan = normalizeRevierPlan(value, territory.id);
    if (original ? original.id !== plan.id : plans.some(item => item.id === plan.id))
      throw new Error("Bitte den Termin erneut öffnen.");
    if (!original && plans.length >= 10) throw new Error("Pro Revier sind zehn Termine möglich.");
    value = plan;
  } else if (!original) throw new Error("Bitte den Termin erneut öffnen.");
  const next = !original ? [...plans, value] : !value ? plans.filter(item => item !== original) :
    plans.map(item => item === original ? value : item);
  const settings = sharedRevierSettings({
    ...team.settings,
    territories: team.settings.territories.map(item => item === territory ? { ...item, plans: next } : item),
  });
  if (!settings) throw new Error("Der Gruppenstand ist ungültig oder zu gross.");
  return settings;
}

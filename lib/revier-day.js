import { journalDay } from './revier-journal';
import { localRevierTimeToUtc } from './revier-planning';
import { needsAttention } from './revier-inspection';

export const dayLabel = day => day ? day.split('-').reverse().join('.') : '';
export function territoryDay(time) {
  const day = journalDay(time);
  return day === null ? '' : new Date(day * 86400000).toISOString().slice(0, 10);
}

export function inspectionOrder(facilities, day) {
  const rank = f => needsAttention(f.inspection, day) ? 0 : f.inspection?.due ? 1 : 2;
  return [...facilities].sort((a, b) => rank(a) - rank(b) ||
    (a.inspection?.due || '').localeCompare(b.inspection?.due || '') || a.name.localeCompare(b.name, 'de'));
}

export const seasons = ['Winter', 'Frühling', 'Sommer', 'Herbst'];
export function observationStats(observations, year = '', season = '') {
  const entries = new Map(), years = new Set();
  let total = 0;
  for (const row of observations) {
    const date = territoryDay(Date.parse(row.observedAt));
    if (!date) continue;
    const y = date.slice(0, 4), index = Math.floor(Number(date.slice(5, 7)) % 12 / 3);
    years.add(y);
    if (year && year !== y || season && seasons[index] !== season) continue;
    const species = row.species.trim().normalize('NFC');
    const key = species.toLowerCase();
    const stat = entries.get(key) || { species, sightings: 0, animals: 0, latest: date };
    stat.sightings++;
    stat.animals += row.count;
    if (stat.latest < date) stat.latest = date;
    total++;
    entries.set(key, stat);
  }
  return { total, years: [...years].sort().reverse(), species: [...entries.values()].sort((a, b) =>
    b.sightings - a.sightings || a.species.localeCompare(b.species, 'de')) };
}

export function dayPlans(territory, now) {
  return (territory.plans || []).flatMap(plan => {
    if (plan.territoryId !== territory.id || !plan.startsAt) return [];
    try {
      const start = Date.parse(localRevierTimeToUtc(plan.startsAt));
      const end = plan.endsAt ? Date.parse(localRevierTimeToUtc(plan.endsAt)) : start;
      return end > now ? [{ plan, start, running: start <= now }] : [];
    } catch { return []; }
  }).sort((a, b) => a.start - b.start);
}

import { getMoonIllumination, getMoonTimes, getTimes } from 'suncalc';
import { localRevierTimeToUtc, REVIER_PLAN_TIME_ZONE } from './revier-planning';

const local = new Intl.DateTimeFormat('en-CA', {
  timeZone: REVIER_PLAN_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const minute = 60000;

function civilMinute(stamp) {
  const p = Object.fromEntries(local.formatToParts(stamp).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function eventTime(instant, day) {
  if (!Number.isFinite(instant?.getTime()) || civilMinute(instant).slice(0, 10) !== day) return null;
  const timestamp = Math.round(instant.getTime() / minute) * minute;
  const civil = civilMinute(timestamp);
  // Do not present 00:00 the following day as the beginning of this day.
  if (civil.slice(0, 10) !== day) return '24:00';
  const time = civil.slice(11);
  // The repeated October hour exists twice. Distinguish it in the displayed time.
  if (time.startsWith('02:')) {
    if (civilMinute(timestamp + 60 * minute) === civil) return time + ' MESZ';
    if (civilMinute(timestamp - 60 * minute) === civil) return time + ' MEZ';
  }
  return time;
}

// No GPS, remote time/position request or implicit default location. Use the
// same lon/lat envelope as the DACH weather tool and the planner's date range.
export function revierSky(point, day) {
  if (!Array.isArray(point) || point.length !== 2 || typeof day !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(day)) return null;
  const [lon, lat] = point;
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < 5 || lon > 18 || lat < 45 || lat > 56) return null;
  let noon;
  try {
    noon = new Date(localRevierTimeToUtc(day + 'T12:00'));
  } catch {
    return null;
  }
  const sun = getTimes(noon, lat, lon, 0, 0);
  const sunrise = eventTime(sun.sunrise, day), sunset = eventTime(sun.sunset, day);
  const { fraction, waxing } = getMoonIllumination(noon);
  if (!sunrise || !sunset || !Number.isFinite(fraction) || fraction < 0 || fraction > 1) return null;

  // A Zurich calendar day spans parts of two UTC days. Resolving both and
  // filtering by the actual local event date also covers 23- and 25-hour days.
  const moons = [new Date(noon.getTime() - 86400000), noon].map(d => getMoonTimes(d, lat, lon, 0));
  const moonTime = key => moons.map(data => eventTime(data[key], day)).filter(Boolean).join(' / ') || null;
  const moonPercent = Math.round(fraction * 100);
  return {
    day, sunrise, sunset, moonrise: moonTime('rise'), moonset: moonTime('set'), moonPercent, waxing,
    moonPhase: moonPercent === 0 ? 'nahe Neumond' : moonPercent === 100 ? 'nahe Vollmond' : waxing ? 'zunehmend' : 'abnehmend',
  };
}

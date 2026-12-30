import { getRevierPrecipitation } from './revier-weather';
// Display conversions only. A single forecast point is not a spatial wind field.
const names = Object.freeze(['N','NNO','NO','ONO','O','OSO','SO','SSO','S','SSW','SW','WSW','W','WNW','NW','NNW']);
export const REVIER_WIND_ARROW_PATH = 'M 0 -13 L -7 -2 L -2 -2 L -2 11 L 2 11 L 2 -2 L 7 -2 Z';
export function revierCompassPoint(bearing) {
  return Number.isFinite(bearing) && bearing >= 0 && bearing <= 360 ? names[Math.round(bearing / 22.5) % 16] : null;
}
export function getRevierWindDisplay(entry) {
  if (!entry || !Number.isFinite(entry.windSpeed) || entry.windSpeed < 0 || entry.windSpeed > 150) return null;
  const validDirection = Number.isFinite(entry.windDirection) && entry.windDirection >= 0 && entry.windDirection <= 360;
  const direction = validDirection ? entry.windDirection % 360 : null;
  const calm = entry.windSpeed === 0;
  return Object.freeze({
    speedKmh: entry.windSpeed * 3.6,
    gustKmh: Number.isFinite(entry.windGust) && entry.windGust >= 0 && entry.windGust <= 150 ? entry.windGust * 3.6 : null,
    direction, from: calm ? null : revierCompassPoint(direction),
    flowBearing: calm || direction === null ? null : (direction + 180) % 360, calm,
  });
}
export const formatRevierWeatherNumber = value => Number.isFinite(value) ? value.toLocaleString('de-CH', { maximumFractionDigits: 1 }) : '–';
export function revierWeatherTime(value, full = false) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '–';
  return new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', ...(full ? { day: '2-digit', month: '2-digit' } : {}), hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

// One explicit next_1_hours interval. Dates and UTC offsets remain visible
// across midnight and the repeated/skipped local hours at DST changes.
export function getRevierPrecipitationDisplay(entry) {
  const precipitation = getRevierPrecipitation(entry);
  if (!precipitation) return null;
  let start, end;
  try {
    const formatter = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset' });
    start = formatter.format(new Date(entry.time));
    end = formatter.format(new Date(precipitation.periodEnd));
  } catch {
    // Only this optional metric falls back: both timestamps were validated
    // above. Explicit UTC keeps the complete interval unambiguous without Intl.
    const utc = value => new Date(value).toISOString().replace('T', ' ').replace(/Z$/, ' UTC');
    start = utc(entry.time);
    end = utc(precipitation.periodEnd);
  }
  return Object.freeze({
    amount: precipitation.amount,
    amountText: precipitation.amount > 0 && precipitation.amount < 0.1 ? '<0.1' : formatRevierWeatherNumber(precipitation.amount),
    unit: 'mm',
    start, end,
  });
}

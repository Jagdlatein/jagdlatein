// Pure helpers only. Loading this module never contacts a weather provider.
import { getRevierGeometryCentroid } from "./revier-geometry";
const sources = Object.freeze({
  CH: Object.freeze({ country: "CH", name: "MeteoSchweiz", url: "https://www.meteoschweiz.admin.ch/wetter.html", gatewayCheckedOn: "2026-11-28" }),
  DE: Object.freeze({ country: "DE", name: "DWD · Wettergefahren", url: "https://wettergefahren.de/warnungen/warnsituation.html", gatewayCheckedOn: "2026-11-28" }),
  AT: Object.freeze({ country: "AT", name: "GeoSphere Austria", url: "https://www.geosphere.at/de", gatewayCheckedOn: "2026-11-28" }),
});
export function getOfficialRevierWeather(country) { return typeof country === "string" && Object.hasOwn(sources, country) ? sources[country] : null; }

export const REVIER_WEATHER_PROVIDER = Object.freeze({ name: "MET Norway", url: "https://api.met.no/", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" });
export function normalizeRevierWeatherPoint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 || !Object.hasOwn(value, "lat") || !Object.hasOwn(value, "lon") ||
    ![value.lat, value.lon].every(number => typeof number === "number" && Number.isFinite(number)) || value.lat < 45 || value.lat > 56 || value.lon < 5 || value.lon > 18) return null;
  return { lat: Math.round(value.lat * 100) / 100, lon: Math.round(value.lon * 100) / 100 };
}
export function getRevierWeatherPoint(territory) {
  if (!getOfficialRevierWeather(territory?.country)) return null;
  try {
    // Planar coordinate centroid: exterior areas add, holes subtract and all
    // disjoint parts contribute. It need not lie inside a concave/multipart
    // territory and is not a survey measurement or a live weather observation.
    const point = getRevierGeometryCentroid(territory.boundary);
    return point ? normalizeRevierWeatherPoint({ lat: point[1], lon: point[0] }) : null;
  } catch { return null; }
}
export function weatherUtc(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
}
const validNumber = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
// Technical input/display bound only; not a physical maximum claim.
const PRECIPITATION_MAX_MM = 1000, HOUR = 3600000;
function validPrecipitation(value, time) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 3 &&
    ["amount", "unit", "periodEnd"].every(key => Object.hasOwn(value, key)) && validNumber(value.amount, 0, PRECIPITATION_MAX_MM) &&
    value.unit === "mm" && weatherUtc(time) && weatherUtc(value.periodEnd) && Date.parse(value.periodEnd) - Date.parse(time) === HOUR;
}
export function getRevierPrecipitation(entry) {
  return entry && Object.hasOwn(entry, "precipitation") && validPrecipitation(entry.precipitation, entry.time) ? entry.precipitation : null;
}
const optionalWindFields = Object.freeze([
  Object.freeze({ source: "wind_from_direction", key: "windDirection", unit: "degrees", max: 360 }),
  Object.freeze({ source: "wind_speed_of_gust", key: "windGust", unit: "m/s", max: 150 }),
]);

// The MET Locationforecast 2.0 legend uses an extra "s" for light sleet
// and light snow showers with thunder. An unknown code has no icon.
function validSymbol(value) {
  if (typeof value !== "string" || value.length > 42) return false;
  if (/^(?:cloudy|fog|(?:light|heavy)?(?:rain|sleet|snow)(?:andthunder)?)$/.test(value)) return true;
  const variant = /^([a-z]+)_(?:day|night|polartwilight)$/.exec(value);
  return !!variant && /^(?:clearsky|fair|partlycloudy|(?:light|heavy)?(?:rain|sleet|snow)showers(?:andthunder)?|lights(?:sleet|snow)showersandthunder)$/.test(variant[1]);
}
function forecastSymbol(data) {
  for (const hours of [1, 6]) {
    const code = data['next_' + hours + '_hours']?.summary?.symbol_code;
    if (validSymbol(code)) return { code, hours };
  }
  return { code: null, hours: null };
}

// Keep the existing four-field day samples usable on older clients. The
// optional companion row includes its UTC instant so a displaced value cannot
// suddenly become another hour's wind or precipitation after a cache read.
function validHour(row, instant, symbol) {
  if (!Array.isArray(row) || row.length !== 5 || row[0] !== instant) return false;
  const [, direction, symbolHours, amount, rainHours] = row;
  return (direction === null || validNumber(direction, 0, 360)) &&
    (symbol === null ? symbolHours === null : symbolHours === 1 || symbolHours === 6) &&
    (amount === null ? rainHours === null : validNumber(amount, 0, PRECIPITATION_MAX_MM) && (rainHours === 1 || rainHours === 6));
}

const DISPLAY_DAYS = 5, SAMPLE_HORIZON = 7 * 24 * HOUR;
const localClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});
// Map gestures re-render frequently. Reuse only calendar calculations across
// readings, never a forecast or a coordinate. Bound the cache for long sessions.
const calendar = new Map();
function localSample(time) {
  if (calendar.has(time)) return calendar.get(time);
  const parts = Object.fromEntries(localClock.formatToParts(time).map(part => [part.type, part.value]));
  const local = { date: `${parts.year}-${parts.month}-${parts.day}`, noonDistance: Math.abs((Number(parts.hour) - 12) * HOUR + time % HOUR) };
  if (calendar.size >= 512) calendar.clear();
  calendar.set(time, local);
  return local;
}
function presentDays(value, now) {
  // Older cache records do not carry any daily data.
  const invalid = () => { throw new Error("Die gespeicherte Tagesprognose ist ungültig."); };
  const detailed = Object.hasOwn(value, "hourDetails");
  if (detailed && !Array.isArray(value.daySamples)) invalid();
  if (!Object.hasOwn(value, "daySamples") && !Object.hasOwn(value, "days")) return {};
  const fetched = Date.parse(value.fetchedAt);
  if (Object.hasOwn(value, "days")) {
    if (!Array.isArray(value.days) || value.days.length > DISPLAY_DAYS) invalid();
    let previous = "";
    for (const day of value.days) {
      if (!day || typeof day !== "object" || Array.isArray(day) || Object.keys(day).length !== 6 ||
        !weatherUtc(day.time) || Date.parse(day.time) < fetched || Date.parse(day.time) > fetched + SAMPLE_HORIZON ||
        day.date !== localSample(Date.parse(day.time)).date || day.date <= previous ||
        !validNumber(day.min, -100, 70) || !validNumber(day.max, day.min, 70) || !validNumber(day.windSpeed, 0, 150) || !(day.symbol === null || validSymbol(day.symbol))) invalid();
      previous = day.date;
    }
    if (!Object.hasOwn(value, "daySamples")) return { days: value.days.filter(day => Date.parse(day.time) >= now) };
  }

  // Keep compact [UTC, °C, m/s, MET code] samples so a shared cache hit or
  // a clock tick can drop elapsed hours and roll through local midnight.
  // Only instant temperatures belong unambiguously to that calendar date.
  const { daySamples } = value;
  if (!Array.isArray(daySamples) || daySamples.length > 300) invalid();
  if (detailed && (!Array.isArray(value.hourDetails) || value.hourDetails.length !== daySamples.length)) invalid();
  const days = [];
  let prior = -Infinity, closest;
  for (const [index, sample] of daySamples.entries()) {
    if (!Array.isArray(sample) || sample.length !== 4) invalid();
    const [time, temperature, windSpeed, symbol] = sample;
    if (!weatherUtc(time) || !validNumber(temperature, -100, 70) || !validNumber(windSpeed, 0, 150) || !(symbol === null || validSymbol(symbol))) invalid();
    const instant = Date.parse(time);
    if (detailed && !validHour(value.hourDetails[index], instant, symbol)) invalid();
    if (instant < fetched || instant > fetched + SAMPLE_HORIZON || instant <= prior) invalid();
    prior = instant;
    if (instant < now) continue;
    const { date, noonDistance } = localSample(instant);
    const day = days.at(-1);
    if (!day || day.date !== date) {
      // Count available local dates. After today's last instant the first
      // forecast date is tomorrow, even before midnight in Zurich.
      if (days.length === DISPLAY_DAYS) continue;
      days.push({ date, min: temperature, max: temperature, time, symbol, windSpeed });
      closest = noonDistance;
    } else {
      day.min = Math.min(day.min, temperature);
      day.max = Math.max(day.max, temperature);
      if (noonDistance < closest) {
        Object.assign(day, { time, symbol, windSpeed });
        closest = noonDistance;
      }
    }
  }
  return detailed ? { daySamples, days, hourDetails: value.hourDetails } : { daySamples, days };
}
export function normalizeRevierForecast(raw, point, now = Date.now(), deprecated = false) {
  const position = normalizeRevierWeatherPoint(point), meta = raw?.properties?.meta;
  const coordinates = raw?.geometry?.coordinates;
  if (!position || raw?.type !== "Feature" || raw?.geometry?.type !== "Point" || !Array.isArray(coordinates) || ![2, 3].includes(coordinates.length) || !coordinates.every(value => typeof value === "number" && Number.isFinite(value)) ||
    Math.abs(coordinates[0] - position.lon) > 1e-6 || Math.abs(coordinates[1] - position.lat) > 1e-6 ||
    !weatherUtc(meta?.updated_at) || Date.parse(meta.updated_at) > now + 300000 || Date.parse(meta.updated_at) < now - 24 * 3600000 ||
    meta?.units?.air_temperature !== "celsius" || meta?.units?.wind_speed !== "m/s" || !Array.isArray(raw?.properties?.timeseries) || raw.properties.timeseries.length > 300) throw new Error("Die Wetterprognose ist unvollständig oder veraltet.");
  const seen = new Set(), entries = [], daySamples = [], hourDetails = [];
  for (const entry of raw.properties.timeseries) {
    if (!weatherUtc(entry?.time)) throw new Error("Die Wetterprognose enthält ungültige Zeitpunkte.");
    const time = Date.parse(entry.time);
    if (seen.has(time)) throw new Error("Die Wetterprognose enthält doppelte Zeitpunkte.");
    seen.add(time);
    if (time < now || time > now + SAMPLE_HORIZON) continue;
    const details = entry?.data?.instant?.details;
    if (!validNumber(details?.air_temperature, -100, 70) || !validNumber(details?.wind_speed, 0, 150)) throw new Error("Die Wetterprognose enthält ungültige Werte.");
    const forecast = { time: entry.time, temperature: details.air_temperature, windSpeed: details.wind_speed };
    const symbol = forecastSymbol(entry.data);
    // MET describes direction as where the wind comes FROM (degrees, north=0
    // or 360), at 10 m. Gust is an optional 3-second maximum, also at 10 m.
    // Availability varies by model/region. Absence is not north or calm wind.
    for (const field of optionalWindFields) {
      if (!Object.hasOwn(details, field.source)) continue;
      if (meta.units[field.source] !== field.unit || !validNumber(details[field.source], 0, field.max)) throw new Error("Die Wetterprognose enthält ungültige Windwerte oder Einheiten.");
      forecast[field.key] = details[field.source];
    }
    // This is an amount over the following hour, not an instant/rate/probability.
    // Never borrow a 6/12-hour aggregate or turn missing data into zero.
    if (Object.hasOwn(entry.data, "next_1_hours")) {
      const period = entry.data.next_1_hours;
      if (!period || typeof period !== "object" || Array.isArray(period)) throw new Error("Die Wetterprognose enthält ungültige Niederschlagsdaten.");
      if (Object.hasOwn(period, "details")) {
        if (!period.details || typeof period.details !== "object" || Array.isArray(period.details)) throw new Error("Die Wetterprognose enthält ungültige Niederschlagsdaten.");
        if (Object.hasOwn(period.details, "precipitation_amount")) {
          const precipitation = { amount: period.details.precipitation_amount, unit: meta.units.precipitation_amount, periodEnd: new Date(time + HOUR).toISOString() };
          if (!validPrecipitation(precipitation, entry.time)) throw new Error("Die Wetterprognose enthält ungültige Niederschlagswerte oder Einheiten.");
          forecast.precipitation = precipitation;
        }
      }
    }
    // Only use a six-hour window where MET no longer supplies an hourly
    // period. Never split that accumulation into invented hourly rainfall.
    const six = !Object.hasOwn(entry.data, 'next_1_hours') && meta.units.precipitation_amount === 'mm'
      ? entry.data.next_6_hours?.details?.precipitation_amount : undefined;
    if (six !== undefined && !validNumber(six, 0, PRECIPITATION_MAX_MM)) throw new Error("Ungültige Niederschlagsmenge für sechs Stunden.");
    daySamples.push([entry.time, forecast.temperature, forecast.windSpeed, symbol.code]);
    hourDetails.push([time, forecast.windDirection ?? null, symbol.hours,
      forecast.precipitation?.amount ?? six ?? null, forecast.precipitation ? 1 : six !== undefined ? 6 : null]);
    if (time <= now + 30 * HOUR) entries.push(forecast);
  }
  entries.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  hourDetails.sort((a, b) => a[0] - b[0]);
  daySamples.sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]));
  if (!entries.length || Date.parse(entries[0].time) > now + 6 * 3600000) throw new Error("Für die nächsten Stunden liegt keine gültige Wetterprognose vor.");
  return { point: position, modelUpdatedAt: meta.updated_at, fetchedAt: new Date(now).toISOString(), deprecated, entries: entries.slice(0, 32), daySamples, hourDetails };
}
export function presentRevierForecast(value, point, checkedAt, nextFetchAt, now = Date.now()) {
  const position = normalizeRevierWeatherPoint(point);
  if (!position || !value || value.point?.lat !== position.lat || value.point?.lon !== position.lon || !weatherUtc(value.modelUpdatedAt) || !weatherUtc(value.fetchedAt) ||
    !weatherUtc(checkedAt) || !weatherUtc(nextFetchAt) || Date.parse(value.modelUpdatedAt) < now - 24 * 3600000 || Date.parse(value.modelUpdatedAt) > now + 300000 ||
    Date.parse(value.fetchedAt) > now + 300000 || Date.parse(checkedAt) > now + 300000 || typeof value.deprecated !== "boolean" || !Array.isArray(value.entries) || value.entries.length > 32) throw new Error("Die gespeicherte Wetterprognose ist nicht mehr gültig.");
  let prior = -Infinity;
  for (const entry of value.entries) {
    if (!weatherUtc(entry?.time) || Date.parse(entry.time) <= prior || !validNumber(entry.temperature, -100, 70) || !validNumber(entry.windSpeed, 0, 150)) throw new Error("Die gespeicherte Wetterprognose ist ungültig.");
    // Old cached payloads deliberately remain valid without these fields.
    for (const field of optionalWindFields) {
      if (Object.hasOwn(entry, field.key) && !validNumber(entry[field.key], 0, field.max)) throw new Error("Die gespeicherte Wetterprognose enthält ungültige Windwerte.");
    }
    // Old cached payloads deliberately remain valid without precipitation.
    if (Object.hasOwn(entry, "precipitation") && !validPrecipitation(entry.precipitation, entry.time)) throw new Error("Die gespeicherte Wetterprognose enthält ungültige Niederschlagsdaten.");
    prior = Date.parse(entry.time);
  }
  const entries = value.entries.filter(entry => Date.parse(entry.time) >= now && Date.parse(entry.time) <= now + 24 * 3600000).slice(0, 8);
  if (!entries.length || Date.parse(entries[0].time) > now + 6 * 3600000) throw new Error("Für die nächsten Stunden liegt keine aktuelle Prognose vor.");
  return { point: position, modelUpdatedAt: value.modelUpdatedAt, fetchedAt: value.fetchedAt, checkedAt, nextFetchAt, deprecated: value.deprecated, entries, ...presentDays(value, now) };
}

// Interpolate only between two consecutive model instants exactly six hours
// apart, with a six-hour forecast at the start. A missing hourly observation
// is not a reason to invent a time series. Never interpolate precipitation.
function intermediateWind(from, to, fraction) {
  if (!from.windSpeed || !to.windSpeed || from.windDirection === null || to.windDirection === null) return null;
  const delta = (to.windDirection - from.windDirection + 540) % 360 - 180;
  // Exactly opposite bearings give two equally short turns.
  if (Math.abs(delta) === 180) return null;
  return (from.windDirection + delta * fraction + 360) % 360;
}

// Filter by local day *after* interpolation in UTC, including periods that
// straddle midnight and both occurrences of 02:00 at the end of summer time.
export function getRevierDayReadings(forecast, date, now = Date.now()) {
  if (!forecast?.days?.some(day => day.date === date) || !forecast.daySamples?.length) return [];
  const readings = [];
  const include = instant => instant >= now && localSample(instant).date === date;
  let previous;
  for (const [i, [time, temperature, windSpeed, symbol]] of forecast.daySamples.entries()) {
    const instant = Date.parse(time);
    const details = forecast.hourDetails?.[i];
    const legacy = !details && forecast.entries.find(entry => Date.parse(entry.time) === instant);
    const precipitation = legacy && getRevierPrecipitation(legacy);
    const current = {
      time, temperature, windSpeed, symbol,
      windDirection: details ? details[1] : legacy?.windDirection ?? null,
      symbolHours: details?.[2] ?? null,
      rain: details ? details[3] : precipitation?.amount ?? null,
      rainHours: details ? details[4] : precipitation ? 1 : null,
      estimated: false,
    };
    if (previous?.period && previous.rainHours !== 1 && instant === previous.period.start + 6 * HOUR) {
      for (let step = 1; step < 6; step++) {
        const between = previous.period.start + step * HOUR;
        if (!include(between)) continue;
        const mix = (a, b) => a + (b - a) * step / 6;
        readings.push({
          time: new Date(between).toISOString(), estimated: true,
          temperature: mix(previous.temperature, temperature),
          windSpeed: mix(previous.windSpeed, windSpeed),
          windDirection: intermediateWind(previous, current, step / 6),
          symbol: null, rain: null, rainHours: null, symbolHours: null,
          period: previous.period,
        });
      }
    }
    // Share a period object for grouping the original amounts in the table.
    // In particular, the first row after midnight may already be a midpoint.
    if (current.symbolHours === 6 || current.rainHours === 6) {
      current.period = { start: instant, symbol: current.symbolHours === 6 ? symbol : null, rain: current.rainHours === 6 ? current.rain : null };
    }
    if (include(instant)) readings.push(current);
    previous = current;
  }
  return readings;
}

// Keep only a UTC selection on the map. Re-resolve it against the currently
// visible forecast, so a refresh cannot leave a copied temperature behind.
export function getRevierMapHour(forecast, time, now = Date.now()) {
  if (!forecast || !weatherUtc(time)) return null;
  const instant = Date.parse(time);
  if (instant < now) return null;
  // MET omits fractional seconds, interpolated rows include them. The
  // same hour can move from an estimate to a model value during refresh.
  const near = forecast.entries.find(entry => Date.parse(entry.time) === instant);
  if (near) return near;
  const row = getRevierDayReadings(forecast, localSample(instant).date, now).find(item => Date.parse(item.time) === instant);
  if (!row) return null;
  // Preserve the meaning of the existing single-hour precipitation readout.
  return row.rainHours === 1
    ? { ...row, precipitation: { amount: row.rain, unit: 'mm', periodEnd: new Date(instant + HOUR).toISOString() } }
    : row;
}

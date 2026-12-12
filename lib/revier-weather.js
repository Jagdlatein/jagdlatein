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
export function normalizeRevierForecast(raw, point, now = Date.now(), deprecated = false) {
  const position = normalizeRevierWeatherPoint(point), meta = raw?.properties?.meta;
  const coordinates = raw?.geometry?.coordinates;
  if (!position || raw?.type !== "Feature" || raw?.geometry?.type !== "Point" || !Array.isArray(coordinates) || ![2, 3].includes(coordinates.length) || !coordinates.every(value => typeof value === "number" && Number.isFinite(value)) ||
    Math.abs(coordinates[0] - position.lon) > 1e-6 || Math.abs(coordinates[1] - position.lat) > 1e-6 ||
    !weatherUtc(meta?.updated_at) || Date.parse(meta.updated_at) > now + 300000 || Date.parse(meta.updated_at) < now - 24 * 3600000 ||
    meta?.units?.air_temperature !== "celsius" || meta?.units?.wind_speed !== "m/s" || !Array.isArray(raw?.properties?.timeseries) || raw.properties.timeseries.length > 300) throw new Error("Die Wetterprognose ist unvollständig oder veraltet.");
  const seen = new Set(), entries = [];
  for (const entry of raw.properties.timeseries) {
    if (!weatherUtc(entry?.time)) throw new Error("Die Wetterprognose enthält ungültige Zeitpunkte.");
    const time = Date.parse(entry.time);
    if (seen.has(time)) throw new Error("Die Wetterprognose enthält doppelte Zeitpunkte.");
    seen.add(time);
    if (time < now || time > now + 30 * 3600000) continue;
    const details = entry?.data?.instant?.details;
    if (!validNumber(details?.air_temperature, -100, 70) || !validNumber(details?.wind_speed, 0, 150)) throw new Error("Die Wetterprognose enthält ungültige Werte.");
    const forecast = { time: entry.time, temperature: details.air_temperature, windSpeed: details.wind_speed };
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
    entries.push(forecast);
  }
  entries.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  if (!entries.length || Date.parse(entries[0].time) > now + 6 * 3600000) throw new Error("Für die nächsten Stunden liegt keine gültige Wetterprognose vor.");
  return { point: position, modelUpdatedAt: meta.updated_at, fetchedAt: new Date(now).toISOString(), deprecated, entries: entries.slice(0, 32) };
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
  return { point: position, modelUpdatedAt: value.modelUpdatedAt, fetchedAt: value.fetchedAt, checkedAt, nextFetchAt, deprecated: value.deprecated, entries };
}

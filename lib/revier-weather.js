// Pure helpers only. Loading this module never contacts a weather provider.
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
  if (!getOfficialRevierWeather(territory?.country) || territory?.boundary?.type !== "Polygon" || !Array.isArray(territory.boundary.coordinates) || territory.boundary.coordinates.length !== 1) return null;
  const ring = territory.boundary.coordinates[0];
  if (!Array.isArray(ring) || ring.length < 4 || ring.length > 1000 || ring.some(point => !Array.isArray(point) || point.length < 2 || !point.slice(0, 2).every(value => typeof value === "number" && Number.isFinite(value)))) return null;
  if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) return null;
  const [originX, originY] = ring[0]; let area = 0, x = 0, y = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = ring[i][0] - originX, ay = ring[i][1] - originY, bx = ring[i + 1][0] - originX, by = ring[i + 1][1] - originY, cross = ax * by - bx * ay;
    area += cross; x += (ax + bx) * cross; y += (ay + by) * cross;
  }
  if (Math.abs(area) < 1e-12) return null;
  return normalizeRevierWeatherPoint({ lat: originY + y / (3 * area), lon: originX + x / (3 * area) });
}
export function weatherUtc(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
}
const validNumber = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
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
    entries.push({ time: entry.time, temperature: details.air_temperature, windSpeed: details.wind_speed });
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
    prior = Date.parse(entry.time);
  }
  const entries = value.entries.filter(entry => Date.parse(entry.time) >= now && Date.parse(entry.time) <= now + 24 * 3600000).slice(0, 8);
  if (!entries.length || Date.parse(entries[0].time) > now + 6 * 3600000) throw new Error("Für die nächsten Stunden liegt keine aktuelle Prognose vor.");
  return { point: position, modelUpdatedAt: value.modelUpdatedAt, fetchedAt: value.fetchedAt, checkedAt, nextFetchAt, deprecated: value.deprecated, entries };
}

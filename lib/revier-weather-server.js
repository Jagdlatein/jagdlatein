import { getAccountDatabase, requireCurrentAccount } from "./course-progress-server";
import { createHash } from "node:crypto";
import { normalizeRevierWeatherPoint, normalizeRevierForecast, presentRevierForecast } from "./revier-weather";

const API = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const LIMIT = 512 * 1024, UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export class RevierWeatherError extends Error {
  constructor(message = "Die Wetterprognose ist gerade nicht verfügbar. Bitte nutze den amtlichen Wetterdienst.", status = 503) { super(message); this.status = status; }
}
function active(signal) { if (signal?.aborted) throw new RevierWeatherError("Die Wetteranfrage wurde abgebrochen.", 408); }
async function rpc(db, name, args) {
  const result = await db.rpc(name, args);
  if (result?.error) throw new RevierWeatherError();
  return result?.data;
}
function iso(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new RevierWeatherError();
  return new Date(value).toISOString();
}
function modified(value, now) {
  return typeof value === "string" && value.length <= 128 && !/[\r\n]/.test(value) && Number.isFinite(Date.parse(value)) && Date.parse(value) <= now + 60000 ? value : null;
}
function expiry(response, now) {
  const value = response.headers.get("expires"), parsed = value ? Date.parse(value) : NaN;
  return new Date(Number.isFinite(parsed) ? Math.max(now, parsed) : now).toISOString();
}
function fitsForecastCache(payload) {
  // Bound PostgreSQL's jsonb::text, which adds spaces at separators and
  // expands exponential notation. Normalized keys and values are all ASCII.
  const encoded = JSON.stringify(payload);
  let bytes = encoded.length + (encoded.match(/[,:]/g)?.length || 0);
  for (const match of encoded.matchAll(/e-(\d+)/g)) bytes += Number(match[1]);
  return bytes <= 65536;
}
async function json(response, signal) {
  if (!/^application\/(?:[^;]+\+)?json(?:\s*;|$)/i.test(response.headers.get("content-type") || "") || Number(response.headers.get("content-length")) > LIMIT) throw new RevierWeatherError();
  const reader = response.body?.getReader(); if (!reader) throw new RevierWeatherError();
  let bytes = 0, raw = ""; const decoder = new TextDecoder("utf-8", { fatal: true });
  const cancel = () => { try { Promise.resolve(reader.cancel()).catch(() => {}); } catch {} };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      active(signal); const { done, value } = await reader.read(); active(signal);
      if (done) break;
      bytes += value.byteLength; if (bytes > LIMIT) throw new RevierWeatherError();
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } finally { signal.removeEventListener("abort", cancel); cancel(); }
}
async function provider(point, previous, fetcher, database, requestSignal) {
  const controller = new AbortController(); let timer;
  let rejectAbort;
  const interrupted = new Promise((_, reject) => { rejectAbort = reject; });
  const abort = () => { controller.abort(); rejectAbort(new RevierWeatherError("Die Wetteranfrage wurde abgebrochen.", 408)); };
  requestSignal?.addEventListener("abort", abort, { once: true });
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new RevierWeatherError("Die Wetterquelle antwortet zu langsam. Bitte nutze den amtlichen Wetterdienst.")); }, 12000); });
  try {
    active(requestSignal);
    return await Promise.race([(async () => {
      const headers = { "User-Agent": "Jagdlatein/1.0 (https://jagdlatein.de/hilfe)", Accept: "application/json", "Accept-Encoding": "gzip, deflate" };
      const priorModified = modified(previous.lastModified, Date.now());
      if (priorModified) headers["If-Modified-Since"] = priorModified;
      let url = `${API}?lat=${point.lat.toFixed(2)}&lon=${point.lon.toFixed(2)}`, response;
      const seen = new Set();
      for (let hop = 0; hop < 3; hop++) {
        if (seen.has(url)) throw new RevierWeatherError(); seen.add(url);
        // A redirect is another HTTP response with its own timing metadata.
        // Keep its durable uncertain state until the returned headers are saved.
        if (hop > 0) await rpc(database, "begin_revier_weather_response", { p_key: previous.key, p_lease: previous.lease });
        active(requestSignal); active(controller.signal);
        response = await fetcher(url, { method: "GET", headers, signal: controller.signal, redirect: "manual", cache: "no-store" });
        // Commit provider timing before parsing or rejecting any response body.
        await rpc(database, "reserve_revier_weather_expiry", { p_key: previous.key, p_lease: previous.lease, p_expires: expiry(response, Date.now()) });
        active(requestSignal); active(controller.signal);
        if (response.url && response.url !== url) throw new RevierWeatherError();
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        let target;
        try { target = new URL(response.headers.get("location"), url); } catch { throw new RevierWeatherError(); }
        const query = target.searchParams;
        if (hop === 2 || target.protocol !== "https:" || target.hostname !== "api.met.no" || target.port || target.username || target.password || target.hash ||
          !["/weatherapi/locationforecast/2.0/compact", "/weatherapi/locationforecast/2.0/compact/"].includes(target.pathname) ||
          [...query.keys()].some(key => !["lat", "lon"].includes(key)) || query.getAll("lat").length !== 1 || query.getAll("lon").length !== 1 ||
          query.get("lat") !== point.lat.toFixed(2) || query.get("lon") !== point.lon.toFixed(2)) throw new RevierWeatherError();
        try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {}
        url = target.href;
      }
      if (response.status === 429) {
        const retry = response.headers.get("retry-after"), parsed = /^\d{1,7}$/.test(retry || "") ? Date.now() + Number(retry) * 1000 : Date.parse(retry || "");
        await rpc(database, "pause_revier_weather", { p_until: Number.isFinite(parsed) ? new Date(parsed).toISOString() : null });
        throw new RevierWeatherError("Die Wetterquelle begrenzt derzeit die Abrufe. Bitte nutze den amtlichen Wetterdienst.");
      }
      if (response.status !== 200 && response.status !== 203 && response.status !== 304) throw new RevierWeatherError();
      const lastModified = modified(response.headers.get("last-modified"), Date.now());
      if (response.status === 304) {
        if (!previous.payload || !priorModified) throw new RevierWeatherError();
        return { payload: null, expires: expiry(response, Date.now()), lastModified, notModified: true };
      }
      const payload = normalizeRevierForecast(await json(response, controller.signal), point, Date.now(), response.status === 203);
      if (!fitsForecastCache(payload)) throw new RevierWeatherError();
      return { payload, expires: expiry(response, Date.now()), lastModified, notModified: false };
    })(), deadline, interrupted]);
  } finally { clearTimeout(timer); requestSignal?.removeEventListener("abort", abort); controller.abort(); }
}
export async function readRevierWeather(session, input, { database, fetcher = fetch, signal } = {}) {
  const point = normalizeRevierWeatherPoint(input);
  if (!point || point.lat !== input.lat || point.lon !== input.lon) throw new RevierWeatherError("Bitte bestätige einen auf zwei Dezimalstellen gerundeten Reviermittelpunkt.", 400);
  const db = database || getAccountDatabase("REVIER_WEATHER_UNAVAILABLE", session);
  active(signal); await requireCurrentAccount(db, session, "REVIER_WEATHER_UNAVAILABLE"); active(signal);
  if (!UUID.test(session?.accountGeneration || "")) throw new RevierWeatherError("Bitte melde dich erneut an.",401);
  const actor = createHash("sha256").update(`weather:${session.accountGeneration}:${new Date().toISOString().slice(0,10)}`).digest("hex");
  const claim = await rpc(db, "claim_revier_weather", { p_lat: point.lat, p_lon: point.lon,p_actor:actor }); active(signal);
  let result;
  if (claim?.state === "cached") result = claim;
  else if (claim?.state === "fetch" && typeof claim.key === "string" && claim.key.length <= 30 && UUID.test(claim.lease || "")) {
    await requireCurrentAccount(db, session, "REVIER_WEATHER_UNAVAILABLE"); active(signal);
    if (typeof claim.leaseUntil !== "string" || !Number.isFinite(Date.parse(claim.leaseUntil)) || Date.parse(claim.leaseUntil) < Date.now() + 14000) throw new RevierWeatherError();
    const data = await provider(point, claim, fetcher, db, signal); active(signal);
    result = await rpc(db, "finish_revier_weather", { p_key: claim.key, p_lease: claim.lease, p_payload: data.payload, p_expires: data.expires, p_last_modified: data.lastModified, p_not_modified: data.notModified });
  } else if (claim?.state === "limited") throw new RevierWeatherError("Dein Tageslimit für Wetteranfragen oder neu angefragte Prognosebereiche ist erreicht. Bitte nutze den amtlichen Wetterdienst und versuche es am nächsten Tag erneut.",429);
  else if (claim?.state === "unavailable") throw new RevierWeatherError("Dieser Prognosebereich ist derzeit nicht verfügbar. Die Quellenprüfung konnte nicht sicher abgeschlossen werden. Bitte nutze den amtlichen Wetterdienst.");
  else throw new RevierWeatherError("Für diesen Bereich läuft bereits ein Abruf oder die Mindestwartezeit ist noch nicht abgelaufen. Bitte nutze bei Bedarf den amtlichen Wetterdienst.");
  await requireCurrentAccount(db, session, "REVIER_WEATHER_UNAVAILABLE"); active(signal);
  try { return presentRevierForecast(result.payload, point, iso(result.checkedAt), iso(result.nextFetchAt)); }
  catch { throw new RevierWeatherError(); }
}

import { createHash } from "node:crypto";
import { normalizeAccountEmail } from "./account-session";
import { getAccountDatabase, requireCurrentAccount, sessionRenewalRequired } from "./course-progress-server";
import { readPushJson, assertPushRequestActive } from "./push-registration";
import { normalizeRevierSettings } from "./revier-core";
import { getRevierSources, revierSources } from "./revier-sources";
import { normalizeExamProfile } from "./exam-profile";
import { isMarkedReviewSession } from "./apple-review-login-policy";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT = 512 * 1024;
export const REVIER_DOCUMENT_LIMIT = 4 * 1024 * 1024;
// Exact documents actually linked by the seven curated gateway pages. This is
// deliberately not a crawler, wildcard host grant or user-supplied URL list.
export const revierSourceDocuments = Object.freeze([
  { sourceId: "ch-zh-meldungen", title: "FJV Bulletin Nr. 9 · November 2026", url: "https://www.zh.ch/content/dam/zhweb/bilder-dokumente/themen/umwelt-tiere/tiere/fischerei-und-jagd/jagd/fjv_bulletin_nr.9_november2026.pdf" },
  { sourceId: "ch-zh-rechtsgrundlagen", title: "Jagdbetriebsvorschriften 2025–2033", url: "https://www.zh.ch/content/dam/zhweb/bilder-dokumente/themen/umwelt-tiere/tiere/fischerei-und-jagd/jagd/jagdbetriebsvorschriften_2025-2033.pdf" },
  { sourceId: "ch-zh-reviere", title: "Jagdrevierverzeichnis 2025–2033", url: "https://www.zh.ch/content/dam/zhweb/bilder-dokumente/themen/umwelt-tiere/tiere/fischerei-und-jagd/jagd/jagdreviere/jagdrevierverzeichnis_2025-2033.pdf" },
  { sourceId: "ch-be-meldungen", title: "Festlegungen für die aktuelle Jagdperiode", url: "https://www.weu.be.ch/content/dam/weu/dokumente/lanat/de/jagd/Festlegungen-Jagperiode-DE.pdf" },
  { sourceId: "ch-be-jagdzeiten", title: "Detaillierte Jagdzeiten im Kanton Bern", url: "https://www.weu.be.ch/content/dam/weu/dokumente/lanat/de/jagd/Jagdzeiten-detailliert-de.pdf" },
].map(document => Object.freeze(document)));
const cache = new Map();
const inFlight = new Map();
export const REVIER_BODY_LIMIT = 2 * 1024 * 1024;
export class RevierError extends Error {
  constructor(code, status, message) { super(message); this.code = code; this.status = status; }
}
export function revierUnavailable(setup = false) {
  return new RevierError(setup ? "REVIER_SETUP_REQUIRED" : "REVIER_UNAVAILABLE", 503,
    setup ? "Dein Revierbereich wird noch eingerichtet. Es wurde nichts gespeichert und kein Versand aktiviert." :
      "Dein Revierbereich ist gerade nicht verfügbar. Bitte erneut versuchen.");
}
function invalid(status = 400) {
  return new RevierError("INVALID_REVIER", status, "Bitte prüfe Revier, Region und Benachrichtigungsauswahl.");
}
export function requireRevierIdentity(session) {
  if (!session || normalizeAccountEmail(session.email) !== session.email || !UUID.test(session.accountGeneration || "")) throw sessionRenewalRequired();
}
export function requireRevierRequestAccount(req, session) {
  requireRevierIdentity(session);
  if (req.headers.get("x-jagdlatein-revier-account") !== session.accountGeneration) {
    throw new RevierError("REVIER_ACCOUNT_CHANGED", 409, "Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.");
  }
  const revision = req.headers.get("x-jagdlatein-revier-revision");
  if (!/^(0|[1-9][0-9]{0,8})$/.test(revision || "")) throw invalid();
  return Number(revision);
}
export async function readRevierBody(req) {
  try {
    const raw = await readPushJson(req, REVIER_BODY_LIMIT);
    assertPushRequestActive(req);
    const value = normalizeRevierSettings(raw);
    if (!value) throw invalid();
    return value;
  } catch (error) {
    if (error instanceof RevierError) throw error;
    if ([408, 413].includes(error?.status)) throw new RevierError("INVALID_REVIER", error.status, error.status === 413 ? "Die Revierdatei ist zu gross." : "Die Übertragung wurde unterbrochen. Bitte erneut versuchen.");
    throw invalid();
  }
}
function databaseError(error) {
  if (/JL_REVIER_IDENTITY|JL_ACCOUNT_GENERATION_MISMATCH/.test(error?.message || "")) return sessionRenewalRequired();
  if (/JL_REVIER_REVISION/.test(error?.message || "")) return new RevierError("REVIER_REVISION_CHANGED", 409, "Dein Revier wurde zwischenzeitlich geändert. Bitte neu laden, bevor du erneut speicherst.");
  return revierUnavailable(["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error?.code));
}
export async function revierRpc(database, name, args = {}) {
  const result = await database.rpc(name, args);
  if (result?.error) throw databaseError(result.error);
  return result?.data;
}
export function revierDeliveryStatus(worker, env = process.env, now = Date.now()) {
  const last = typeof worker?.last_run_at === "string" ? Date.parse(worker.last_run_at) : NaN;
  const checked = typeof worker?.provider_checked_at === "string" ? Date.parse(worker.provider_checked_at) : NaN;
  const monitored = typeof worker?.last_monitor_at === "string" ? Date.parse(worker.last_monitor_at) : NaN;
  const fresh = value => Number.isFinite(value) && value <= now + 60000 && value >= now - 30 * 60000;
  const current = fresh(last) && fresh(checked) && fresh(monitored);
  const enabled = env.NODE_ENV === "production" && env.VERCEL_ENV === "production" && !env.JL_TEST_ENVIRONMENT &&
    worker?.enabled === true && current;
  const emailReady = Boolean(enabled && worker.email_ready === true);
  const pushReady = Boolean(enabled && worker.push_ready === true);
  return { emailReady, pushReady, checkedAt: fresh(checked) ? worker.provider_checked_at : null, verification: "provider_authentication_only", deliveryConfirmed: false, message: emailReady || pushReady
    ? "Der Änderungsdienst ist aktiv; die verfügbaren Versanddienste sind technisch authentifiziert. Eine tatsächliche Zustellung wurde nicht getestet. Hinweise betreffen Änderungen an den eingebundenen amtlichen Quellen."
    : "Automatische E-Mails und Push-Hinweise sind noch nicht aktiviert. Deine Auswahl ist eine Versandpräferenz; eine Speicherung startet noch keinen Versand." };
}
function parsedStoredRecord(record) {
  const settings = normalizeRevierSettings(record?.settings);
  if (!settings || !Number.isSafeInteger(record?.revision) || record.revision < 0 || record.revision > 999999999) throw revierUnavailable();
  return { settings, revision: record.revision };
}
export async function readRevierAccount(session, database = null) {
  requireRevierIdentity(session);
  const db = database || getAccountDatabase("REVIER_UNAVAILABLE", session);
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  const result = await revierRpc(db, "get_account_revier", { p_email: session.email, p_account_generation: session.accountGeneration });
  const record = parsedStoredRecord(result);
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  const delivery = revierDeliveryStatus(result.worker);
  return { ...record, accountKey: session.accountGeneration, delivery, deliveryReady: delivery.emailReady || delivery.pushReady };
}
export async function writeRevierAccount(session, input, revision, database = null) {
  requireRevierIdentity(session);
  const settings = normalizeRevierSettings(input);
  if (!settings || !Number.isSafeInteger(revision) || revision < 0 || revision >= 999999999) throw invalid();
  if (isMarkedReviewSession(session) && (settings.channels.email || settings.channels.push)) {
    throw new RevierError("REVIER_REVIEW_ACCOUNT", 403, "Für den befristeten Prüferzugang können keine dauerhaften Benachrichtigungen aktiviert werden.");
  }
  const db = database || getAccountDatabase("REVIER_UNAVAILABLE", session);
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  const result = await revierRpc(db, "set_account_revier", { p_email: session.email, p_account_generation: session.accountGeneration, p_settings: settings, p_expected_revision: revision });
  const record = parsedStoredRecord(result);
  if (record.revision !== revision + 1 || JSON.stringify(record.settings) !== JSON.stringify(settings)) throw revierUnavailable();
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  const delivery = revierDeliveryStatus(result.worker);
  return { ...record, accountKey: session.accountGeneration, delivery, deliveryReady: delivery.emailReady || delivery.pushReady };
}
export function revierJson(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" } });
}
export function revierErrorResponse(error) {
  const safe = error instanceof RevierError ? error : [401, 403, 415].includes(error?.status) ? error : revierUnavailable();
  return revierJson({ code: safe.code || "REVIER_UNAVAILABLE", message: safe.message,
    ...(safe.code === "REVIER_SETUP_REQUIRED" ? { setupRequired: true } : {}) }, safe.status || 503);
}

function decodeText(value) {
  return value.replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, number) => {
    const code = number[0].toLowerCase() === "x" ? parseInt(number.slice(1), 16) : Number(number);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
  }).replace(/&(amp|lt|gt|quot|apos|nbsp|auml|ouml|uuml|Auml|Ouml|Uuml|szlig);/g,
    (_, key) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß" })[key]);
}
export function extractRevierSourceText(html, source) {
  if (typeof html !== "string" || Buffer.byteLength(html, "utf8") > LIMIT) throw revierUnavailable();
  let fragment = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const main = fragment.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i);
  if (main) fragment = main[1];
  fragment = fragment.replace(/<(header|footer|nav|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  let text = decodeText(fragment.replace(/<[^>]*>/g, " ")).replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim();
  const start = source.extraction?.startText, end = source.extraction?.endText;
  if (!start || !end) throw revierUnavailable();
  const at = text.indexOf(start);
  if (at < 0) throw revierUnavailable();
  text = text.slice(at);
  const until = text.indexOf(end, start.length);
  if (until < 0) throw revierUnavailable();
  text = text.slice(0, until).trim();
  if (text.length < 40 || text.length > 200000) throw revierUnavailable();
  return text.normalize("NFC");
}
function discardResponse(response) {
  try { Promise.resolve(response.body?.cancel()).catch(() => {}); } catch {}
}
async function limitedHtml(response, signal) {
  if (!response.ok || response.redirected || !/^text\/html(?:;|$)/i.test(response.headers.get("content-type") || "")) { discardResponse(response); throw revierUnavailable(); }
  const declared = response.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > LIMIT)) { discardResponse(response); throw revierUnavailable(); }
  const reader = response.body?.getReader();
  if (!reader) throw revierUnavailable();
  let size = 0, text = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    for (;;) {
      if (signal.aborted) throw revierUnavailable();
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > LIMIT) throw revierUnavailable();
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { try { await reader.cancel(); } catch {} reader.releaseLock(); }
}
async function readRevierDocument(document, fetcher, signal) {
  const response = await fetcher(document.url, { redirect: "error", signal, cache: "no-store",
    headers: { Accept: "application/pdf", "Accept-Encoding": "identity", "User-Agent": "Jagdlatein-Revier/1.0 (+https://jagdlatein.de/hilfe)" } });
  if (!response.ok || response.redirected || response.url && response.url !== document.url ||
    !/^application\/pdf(?:;|$)/i.test(response.headers.get("content-type") || "")) { discardResponse(response); throw revierUnavailable(); }
  const declared = response.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > REVIER_DOCUMENT_LIMIT || Number(declared) < 16)) { discardResponse(response); throw revierUnavailable(); }
  const reader = response.body?.getReader();
  if (!reader) throw revierUnavailable();
  const hash = createHash("sha256");
  let size = 0, head = Buffer.alloc(0), tail = Buffer.alloc(0);
  try {
    for (;;) {
      if (signal.aborted) throw revierUnavailable();
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > REVIER_DOCUMENT_LIMIT) throw revierUnavailable();
      const bytes = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      if (head.length < 8) head = Buffer.concat([head, bytes.subarray(0, 8 - head.length)]);
      tail = Buffer.concat([tail, bytes.subarray(Math.max(0, bytes.length - 2048))]).subarray(-2048);
      hash.update(bytes);
    }
    if (signal.aborted || size < 16 || !head.toString("ascii").startsWith("%PDF-") || !/%%EOF[\s\u0000]*$/.test(tail.toString("latin1"))) throw revierUnavailable();
    const encoded = response.headers.get("content-encoding");
    if (declared !== null && (!encoded || encoded === "identity") && Number(declared) !== size) throw revierUnavailable();
    return { title: document.title, url: document.url, status: "ok", bytes: size, sha256: hash.digest("hex") };
  } finally { try { await reader.cancel(); } catch {} reader.releaseLock(); }
}
// Only registry identities may initiate a network request. Client area names,
// imported XML and provider redirects never choose a destination.
export async function fetchRevierSource(candidate, { fetcher = fetch, now = Date.now, useCache = true } = {}) {
  const source = revierSources.find(item => item.id === candidate?.id && item.url === candidate?.url);
  if (!source || !/^https:\/\//.test(source.url)) throw invalid();
  const found = useCache && cache.get(source.id);
  if (found && now() - found.at >= 0 && now() - found.at < 5 * 60000) return found.value;
  if (useCache) {
    if (inFlight.has(source.id)) return inFlight.get(source.id);
    const pending = fetchRevierSource(source, { fetcher, now, useCache: false }).then(value => {
      cache.set(source.id, { at: now(), value }); return value;
    }).finally(() => inFlight.delete(source.id));
    inFlight.set(source.id, pending);
    return pending;
  }
  const attemptedAt = new Date(now()).toISOString();
  const documents = revierSourceDocuments.filter(document => document.sourceId === source.id);
  const base = { id: source.id, title: source.title, url: source.url, country: source.country, region: source.region, scope: source.scope, kind: source.kind,
    attemptedAt, documentCoverage: { mode: documents.length ? "fixed_documents" : "html_only", complete: false,
      message: documents.length ? "Überwacht werden der ausgewählte Seitenabschnitt und das hier genannte PDF. Weitere verlinkte Dokumente sind nicht automatisch überwacht."
        : "Überwacht wird nur der ausgewählte HTML-Seitenabschnitt. Verlinkte Dateien sind nicht automatisch überwacht." } };
  const controller = new AbortController();
  let timer;
  let value;
  try {
    const operation = (async () => {
      const [text, checkedDocuments] = await Promise.all([
        (async () => {
          const response = await fetcher(source.url, { redirect: "error", signal: controller.signal, cache: "no-store", headers: { Accept: "text/html", "User-Agent": "Jagdlatein-Revier/1.0 (+https://jagdlatein.de/hilfe)" } });
          if (response.url && response.url !== source.url) { discardResponse(response); throw revierUnavailable(); }
          return extractRevierSourceText(await limitedHtml(response, controller.signal), source);
        })(),
        Promise.all(documents.map(document => readRevierDocument(document, fetcher, controller.signal))),
      ]);
      const checkedAt = new Date(now()).toISOString();
      const content = { version: 2, text, documents: checkedDocuments.map(document => ({ url: document.url, sha256: document.sha256 })) };
      return { ...base, checkedAt, status: "ok", documents: checkedDocuments.map(document => ({ ...document, checkedAt })),
        fingerprint: createHash("sha256").update(JSON.stringify(content)).digest("hex"),
        message: "Amtliche Quellenseite abgerufen. Dieser technische Abruf ist keine Prüfung aller örtlichen Vorschriften." };
    })();
    value = await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(revierUnavailable()); }, 8000); })]);
  } catch {
    value = { ...base, status: "unavailable", checkedAt: null, documents: documents.map(document => ({ title: document.title, url: document.url, status: "unavailable", checkedAt: null })),
      message: "Quellenabschnitt oder überwachtes PDF derzeit nicht zuverlässig abrufbar. Der aktuelle Stand ist unbekannt; bitte das Original prüfen." };
  } finally { clearTimeout(timer); controller.abort(); }
  if (useCache) cache.set(source.id, { at: now(), value });
  return value;
}
export function sourcePublicResult(source) {
  const { fingerprint, ...publicResult } = source;
  return { ...publicResult, documents: (source.documents || []).map(({ sha256, ...document }) => document) };
}
export async function readRevierUpdates(session, country, region, { database = null, fetcher = fetch } = {}) {
  requireRevierIdentity(session);
  if (!normalizeExamProfile({ country, region })) throw invalid();
  const db = database || getAccountDatabase("REVIER_UNAVAILABLE", session);
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  const sources = await Promise.all(getRevierSources(country, region).map(source => fetchRevierSource(source, { fetcher })));
  await requireCurrentAccount(db, session, "REVIER_UNAVAILABLE");
  return { accountKey: session.accountGeneration, checkedAt: new Date().toISOString(), sources: sources.map(sourcePublicResult),
    coverage: sources.length ? "regional_sources_only" : "not_available", message: sources.length
      ? "Diese Auswahl enthält die eingebundenen regionalen Quellen. Revierspezifische Sonderverfügungen sind damit nicht vollständig erfasst."
      : "Für dieses Gebiet ist noch kein automatischer Quellenabruf eingerichtet." };
}

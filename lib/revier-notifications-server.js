import { createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { loginMailTransportOptions, loginMailSenderAddress } from "./test-environment";
import { pushDeliveryGroups, pushMulticastPayload } from "./push-registration";
import { revierSources } from "./revier-sources";
import { fetchRevierSource, revierRpc, revierUnavailable } from "./revier-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const LINK = "https://jagdlatein.de/mein-revier";
const FIREBASE_PROJECT = "jagdlatein-a17b1";
const IAM_URL = `https://cloudresourcemanager.googleapis.com/v3/projects/${FIREBASE_PROJECT}:testIamPermissions`;
export const REVIER_WORKER_LIMITS = Object.freeze({ budgetMs: 45000, batch: 4, notices: 40, sendMs: 8000 });
function production(env) { return env.NODE_ENV === "production" && env.VERCEL_ENV === "production" && !env.JL_TEST_ENVIRONMENT; }
async function bounded(promise, ms, cancel = () => {}) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => { try { cancel(); } catch {} reject(revierUnavailable()); }, Math.max(1, ms)); })]); }
  finally { clearTimeout(timer); }
}
export function revierWorkerRequestEligible(req, env = process.env) {
  return production(env) && /^Bearer [A-Za-z0-9_-]{43,128}$/.test(req.headers.get("authorization") || "");
}
export async function isRevierWorkerAuthorized(req, { database, env = process.env } = {}) {
  if (!revierWorkerRequestEligible(req, env) || !database) return false;
  const header = req.headers.get("authorization") || "";
  const p_sha256 = createHash("sha256").update(header.slice(7)).digest("hex");
  try { return await bounded(revierRpc(database, "authorize_revier_worker", { p_sha256 }), 3000) === true; }
  catch { return false; }
}
export function revierProviderConfiguration(env = process.env) {
  if (!production(env)) return { email: null, push: false };
  let email = null;
  try {
    const from = loginMailSenderAddress(env), options = loginMailTransportOptions(env);
    if (EMAIL.test(from || "") && from.length <= 320 && /^[a-z0-9.-]{1,253}$/i.test(options?.host || "") &&
      [465, 587].includes(options.port) && typeof options.auth?.user === "string" && options.auth.user.trim() &&
      typeof options.auth?.pass === "string" && options.auth.pass.trim()) {
      email = { from, options: { ...options, secure: options.port === 465, requireTLS: true,
        tls: { ...options.tls, rejectUnauthorized: true }, logger: false, debug: false,
        dnsTimeout: 3000, connectionTimeout: 3000, greetingTimeout: 3000, socketTimeout: 6000 } };
    }
  } catch {}
  const encoded = env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  return { email, push: typeof encoded === "string" && encoded.length > 0 && encoded.length <= 65536 };
}
export async function verifyRevierSmtp(configuration) {
  if (!configuration.email) return false;
  const mailer = nodemailer.createTransport(configuration.email.options);
  try { return await bounded(mailer.verify(), 6000, () => mailer.close()) === true; }
  catch { return false; }
  finally { mailer.close(); }
}
function firebaseApp(env) {
  let app = getApps().find(item => item.name === "jagdlatein-revier");
  if (!app) {
    const encoded = env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    if (typeof encoded !== "string" || encoded.length > 65536) throw revierUnavailable();
    const serviceAccount = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
    if (serviceAccount.project_id !== FIREBASE_PROJECT) throw revierUnavailable();
    app = initializeApp({ credential: cert(serviceAccount), projectId: FIREBASE_PROJECT }, "jagdlatein-revier");
  }
  if (app.options.projectId !== FIREBASE_PROJECT) throw revierUnavailable();
  return app;
}
export async function verifyRevierFirebase(configuration, { env = process.env, fetcher = fetch } = {}) {
  if (!configuration.push) return false;
  const aborter = new AbortController();
  try {
    return await bounded((async () => {
      const token = await firebaseApp(env).options.credential.getAccessToken();
      if (aborter.signal.aborted || typeof token?.access_token !== "string" || !token.access_token || token.access_token.length > 8192) return false;
      const response = await fetcher(IAM_URL, { method: "POST", redirect: "error", cache: "no-store", signal: aborter.signal,
        headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: ["cloudmessaging.messages.create"] }) });
      if (!response.ok || response.redirected || response.url && response.url !== IAM_URL || !/application\/json/i.test(response.headers.get("content-type") || "") ||
        Number(response.headers.get("content-length")) > 4096 || !response.body?.getReader) return false;
      const reader = response.body.getReader(); let bytes = 0; const parts = [];
      try {
        while (true) {
          const result = await reader.read();
          if (aborter.signal.aborted) return false;
          if (result.done) break;
          bytes += result.value.byteLength;
          if (bytes > 4096) return false;
          parts.push(Buffer.from(result.value));
        }
      } finally { try { void reader.cancel().catch(() => {}); } catch {} }
      const result = JSON.parse(Buffer.concat(parts).toString("utf8"));
      return Array.isArray(result.permissions) && result.permissions.includes("cloudmessaging.messages.create");
    })(), 6000, () => aborter.abort());
  } catch { return false; }
  finally { aborter.abort(); }
}
export function validRevierNotice(notice) {
  const source = revierSources.find(item => item.id === notice?.source_id);
  return Boolean(source && source.country === notice.source_country && source.region === notice.source_region &&
    UUID.test(notice.id || "") && UUID.test(notice.account_generation || "") && UUID.test(notice.lease_token || "") &&
    typeof notice.account_email === "string" && notice.account_email.length <= 320 && EMAIL.test(notice.account_email) &&
    Number.isSafeInteger(notice.preference_revision) && notice.preference_revision > 0 && ["email", "push"].includes(notice.channel) && notice.status === "sending");
}
export function revierNoticeMessage(notice) {
  if (!validRevierNotice(notice)) throw revierUnavailable();
  const source = revierSources.find(item => item.id === notice.source_id);
  return { title: "Jagdlatein: Amtliche Quelle geändert", body: `${source.title}: Bitte prüfe die neue Fassung im Original.`,
    text: `An einer für deine Gebietsauswahl hinterlegten amtlichen Quelle wurde eine Änderung festgestellt.\n\n${source.title}\n${source.url}\n\nDies ist ein technischer Änderungshinweis. Die konkrete Änderung, ihre Gültigkeit und örtliche Sonderregelungen sind noch im Original zu prüfen. Daraus entsteht keine Jagdfreigabe.\n\nDeine Revierauswahl und Benachrichtigungen ändern oder ausschalten:\n${LINK}\n`,
    href: "/mein-revier", link: LINK };
}
async function sendRevierEmail(notice, message, configuration, { signal, isActive }) {
  if (!configuration.email || signal.aborted || !isActive()) throw revierUnavailable();
  const mailer = nodemailer.createTransport(configuration.email.options), close = () => mailer.close();
  signal.addEventListener("abort", close, { once: true });
  try {
    if (signal.aborted || !isActive()) throw revierUnavailable();
    const result = await mailer.sendMail({ from: configuration.email.from, to: notice.account_email,
      subject: message.title, text: message.text, messageId: `<jagdlatein-revier-${notice.id}@jagdlatein.de>` });
    if (!Array.isArray(result?.accepted) || result.accepted.length !== 1 ||
      String(result.accepted[0]).toLowerCase() !== notice.account_email || result.rejected?.length) throw revierUnavailable();
    return true;
  } finally { signal.removeEventListener("abort", close); close(); }
}
async function sendRevierPush(notice, message, configuration, { database, stillCurrent, env, signal, isActive }) {
  if (!configuration.push || signal.aborted || !isActive()) throw revierUnavailable();
  const columns = "token,platform,registration_kind,account_email,updated_at";
  const result = await database.from("push_tokens").select(columns).eq("enabled", true).eq("account_email", notice.account_email).limit(51);
  if (signal.aborted || !isActive()) throw revierUnavailable();
  if (result.error || !Array.isArray(result.data) || result.data.length > 50) throw revierUnavailable();
  const groups = pushDeliveryGroups(result.data); let sent = 0;
  for (const group of groups) {
    if (signal.aborted || !isActive()) throw revierUnavailable();
    const fresh = await database.from("push_tokens").select(columns).eq("enabled", true).eq("account_email", notice.account_email).in("token", group.rows.map(row => row.token));
    if (signal.aborted || !isActive() || fresh.error || !Array.isArray(fresh.data)) throw revierUnavailable();
    const tokens = group.rows.filter(row => fresh.data.some(now => now.token === row.token && now.platform === row.platform &&
      now.registration_kind === row.registration_kind && now.account_email === row.account_email && now.updated_at === row.updated_at)).map(row => row.token);
    if (!tokens.length) continue;
    if (!await stillCurrent()) return sent > 0;
    if (signal.aborted || !isActive()) throw revierUnavailable();
    const delivered = await getMessaging(firebaseApp(env)).sendEachForMulticast(pushMulticastPayload(message, group, tokens));
    if (signal.aborted || !isActive()) throw revierUnavailable();
    if (!Array.isArray(delivered?.responses) || delivered.responses.length !== tokens.length || delivered.failureCount !== 0 || delivered.successCount !== tokens.length) throw revierUnavailable();
    sent += delivered.successCount;
  }
  return sent > 0;
}
export async function runRevierWorker({ database, fetcher = fetch, env = process.env, mode = "monitor", now = Date.now,
  verifyEmail = verifyRevierSmtp, verifyPush = verifyRevierFirebase, sendEmail = sendRevierEmail, sendPush = sendRevierPush,
  budgetMs = REVIER_WORKER_LIMITS.budgetMs, sendTimeoutMs = REVIER_WORKER_LIMITS.sendMs } = {}) {
  if (!production(env) || !["probe", "monitor", "drain"].includes(mode)) throw revierUnavailable();
  const deadline = now() + Math.min(45000, budgetMs), configuration = revierProviderConfiguration(env), controllers = new Set();
  let live = true, runToken = null, completed = false;
  const active = () => live && now() < deadline;
  const call = async (name, args = {}) => { if (!active()) throw revierUnavailable(); return bounded(revierRpc(database, name, args), Math.min(4000, deadline - now())); };
  const counts = { active: false, mode, checked: 0, unavailable: 0, queued: 0, sent: 0, uncertain: 0, cancelled: 0,
    verification: "provider_authentication_only", deliveryConfirmed: false, emailAuthenticated: false, pushAuthenticated: false };
  const lease = await call("begin_revier_worker_run", { p_mode: mode });
  if (lease === null) return counts;
  if (!UUID.test(lease?.runToken || "") || lease.mode !== mode) throw revierUnavailable();
  runToken = lease.runToken; counts.active = true;
  try {
    const checked = await bounded(Promise.allSettled([
      configuration.email ? verifyEmail(configuration, { env, fetcher }) : Promise.resolve(false),
      configuration.push ? verifyPush(configuration, { env, fetcher }) : Promise.resolve(false),
    ]), Math.min(7000, deadline - now()));
    counts.emailAuthenticated = checked[0].status === "fulfilled" && checked[0].value === true;
    counts.pushAuthenticated = checked[1].status === "fulfilled" && checked[1].value === true;
    if (!await call("set_revier_worker_provider_status", { p_run_token: runToken, p_email_ready: counts.emailAuthenticated, p_push_ready: counts.pushAuthenticated })) throw revierUnavailable();
    if (mode === "monitor") {
      const results = await bounded(Promise.all(revierSources.map(source => fetchRevierSource(source, { fetcher, useCache: false }))), Math.min(10000, deadline - now()));
      for (let index = 0; index < revierSources.length; index++) {
        const source = revierSources[index], result = results[index];
        if (result.status !== "ok") { counts.unavailable++; continue; }
        const event = await call("record_revier_worker_source", { p_run_token: runToken, p_source_id: source.id, p_country: source.country, p_region: source.region,
          p_fingerprint: result.fingerprint, p_event_key: createHash("sha256").update(`${source.id}:${result.fingerprint}`).digest("hex"), p_checked_at: result.checkedAt });
        if (!Number.isSafeInteger(event?.queued) || event.queued < 0) throw revierUnavailable();
        counts.checked++; counts.queued += event.queued;
      }
    }
    if (mode === "drain") {
      const channels = [...(counts.emailAuthenticated ? ["email"] : []), ...(counts.pushAuthenticated ? ["push"] : [])], seen = new Set();
      let processed = 0;
      // Worst case per batch: claim4s + final gate4s + send8s + durable finish4s
      // + run finish4s. Never consume the acknowledgement reserve for sending.
      while (channels.length && processed < 40 && active() && deadline - now() >= 24000) {
        const limit = Math.min(4, 40 - processed);
        const notices = await call("claim_revier_worker_notifications", { p_run_token: runToken, p_limit: limit, p_channels: channels });
        if (!Array.isArray(notices) || notices.length > limit) throw revierUnavailable();
        if (!notices.length) break;
        for (const notice of notices) {
          if (!validRevierNotice(notice) || !channels.includes(notice.channel) || seen.has(notice.id)) throw revierUnavailable();
          seen.add(notice.id);
        }
        processed += notices.length;
        const results = await Promise.allSettled(notices.map(async notice => {
          const args = { p_id: notice.id, p_lease_token: notice.lease_token }, aborter = new AbortController();
          controllers.add(aborter); let deliveryLive = true, state = "cancelled";
          const sendCutoff = deadline - 8000;
          const isActive = () => active() && now() < sendCutoff && deliveryLive && !aborter.signal.aborted;
          const current = async () => isActive() && await call("validate_revier_worker_notice", { ...args, p_run_token: runToken }) === true && isActive();
          try {
            if (await current()) {
              const provider = notice.channel === "email" ? sendEmail : sendPush;
              const sending = provider(notice, revierNoticeMessage(notice), configuration,
                { database, stillCurrent: current, env, signal: aborter.signal, isActive });
              const delivered = await bounded(sending, Math.min(8000, sendTimeoutMs, sendCutoff - now()), () => { deliveryLive = false; aborter.abort(); });
              if (!isActive()) throw revierUnavailable();
              state = delivered ? "sent" : "cancelled";
            } else if (!isActive()) state = "uncertain";
          } catch { state = "uncertain"; }
          finally { deliveryLive = false; aborter.abort(); controllers.delete(aborter); }
          const acknowledged = await bounded(revierRpc(database, "finish_revier_notification", { ...args, p_status: state }), 4000);
          if (acknowledged !== true) throw revierUnavailable();
          counts[state]++;
        }));
        if (results.some(result => result.status === "rejected")) throw revierUnavailable();
      }
    }
    completed = mode !== "monitor" || counts.checked > 0;
    if (mode === "monitor") counts.sourceCoverage = counts.checked === revierSources.length ? "checked" : counts.checked > 0 ? "partial" : "unavailable";
    return counts;
  } finally {
    live = false; for (const controller of controllers) controller.abort();
    const finished = await bounded(revierRpc(database, "finish_revier_worker_run", { p_run_token: runToken, p_completed: completed }), 4000);
    if (finished !== true) throw revierUnavailable();
  }
}

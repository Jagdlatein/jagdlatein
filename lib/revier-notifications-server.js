import { createHash, timingSafeEqual } from "node:crypto";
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

function production(env) {
  return env.NODE_ENV === "production" && env.VERCEL_ENV === "production" && !env.JL_TEST_ENVIRONMENT;
}
export function isRevierWorkerAuthorized(req, env = process.env) {
  const secret = typeof env.CRON_SECRET === "string" ? env.CRON_SECRET.trim() : "";
  const supplied = req.headers.get("authorization") || "";
  if (!production(env) || env.REVIER_NOTIFICATIONS_ENABLED !== "true" || !/^[A-Za-z0-9_-]{32,256}$/.test(secret) || supplied.length > 300) return false;
  const digest = text => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(supplied), digest(`Bearer ${secret}`));
}
export function revierProviderConfiguration(env = process.env) {
  if (!production(env) || env.REVIER_NOTIFICATIONS_ENABLED !== "true") return { email: null, push: false, verified: false };
  let email = null;
  try {
    const from = loginMailSenderAddress(env), options = loginMailTransportOptions(env);
    if (EMAIL.test(from || "") && from.length <= 320 && /^[a-z0-9.-]{1,253}$/i.test(options?.host || "") &&
      [465, 587].includes(options.port) && typeof options.auth?.user === "string" && options.auth.user.trim() &&
      typeof options.auth?.pass === "string" && options.auth.pass.trim()) {
      email = { from, options: { ...options, secure: options.port === 465, requireTLS: true,
        tls: { ...options.tls, rejectUnauthorized: true }, connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 8000 } };
    }
  } catch {}
  const push = typeof env.FIREBASE_SERVICE_ACCOUNT_BASE64 === "string" && Boolean(env.FIREBASE_SERVICE_ACCOUNT_BASE64.trim());
  // Set this only after an explicitly authorized end-to-end delivery check.
  return { email, push, verified: env.REVIER_NOTIFICATIONS_DELIVERY_VERIFIED === "true" };
}
export function validRevierNotice(notice) {
  return Boolean(notice && UUID.test(notice.id || "") && UUID.test(notice.account_generation || "") && UUID.test(notice.lease_token || "") &&
    typeof notice.account_email === "string" && notice.account_email.length <= 320 && EMAIL.test(notice.account_email) &&
    Number.isSafeInteger(notice.preference_revision) && notice.preference_revision > 0 && ["email", "push"].includes(notice.channel) &&
    notice.status === "sending" && revierSources.some(source => source.id === notice.source_id));
}
export function revierNoticeMessage(notice) {
  if (!validRevierNotice(notice)) throw revierUnavailable();
  const source = revierSources.find(item => item.id === notice.source_id);
  return {
    title: "Jagdlatein: Amtliche Quelle geändert",
    body: `${source.title}: Bitte prüfe die neue Fassung im Original.`,
    text: `An einer für deine Gebietsauswahl hinterlegten amtlichen Quelle wurde eine Änderung festgestellt.\n\n${source.title}\n${source.url}\n\nDies ist ein technischer Änderungshinweis. Die konkrete Änderung, ihre Gültigkeit und örtliche Sonderregelungen sind noch im Original zu prüfen. Daraus entsteht keine Jagdfreigabe.\n\nDeine Revierauswahl und Benachrichtigungen ändern oder ausschalten:\n${LINK}\n`,
    href: "/mein-revier", link: LINK,
  };
}
async function sendRevierEmail(notice, message, configuration) {
  if (!configuration.email) throw revierUnavailable();
  const mailer = nodemailer.createTransport(configuration.email.options);
  try {
    const result = await mailer.sendMail({ from: configuration.email.from, to: notice.account_email,
      subject: message.title, text: message.text, messageId: `<jagdlatein-revier-${notice.id}@jagdlatein.de>` });
    if (!Array.isArray(result?.accepted) || result.accepted.length !== 1 ||
      String(result.accepted[0]).toLowerCase() !== notice.account_email || result.rejected?.length) throw revierUnavailable();
    return true;
  } finally { mailer.close(); }
}
function messaging() {
  let app = getApps().find(item => item.name === "jagdlatein-revier");
  if (!app) {
    const serviceAccount = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8"));
    app = initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id }, "jagdlatein-revier");
  }
  return getMessaging(app);
}
async function sendRevierPush(notice, message, configuration, database, stillCurrent) {
  if (!configuration.push) throw revierUnavailable();
  const columns = "token,platform,registration_kind,account_email,updated_at";
  const result = await database.from("push_tokens").select(columns).eq("enabled", true).eq("account_email", notice.account_email).limit(51);
  if (result.error || !Array.isArray(result.data) || result.data.length > 50) throw revierUnavailable();
  if (!result.data.length) return false;
  const groups = pushDeliveryGroups(result.data);
  let sent = 0;
  for (const group of groups) {
    const fresh = await database.from("push_tokens").select(columns).eq("enabled", true).eq("account_email", notice.account_email).in("token", group.rows.map(row => row.token));
    if (fresh.error || !Array.isArray(fresh.data)) throw revierUnavailable();
    const tokens = group.rows.filter(row => fresh.data.some(now => now.token === row.token && now.platform === row.platform &&
      now.registration_kind === row.registration_kind && now.account_email === row.account_email && now.updated_at === row.updated_at)).map(row => row.token);
    if (!tokens.length) continue;
    if (!await stillCurrent()) return sent > 0 ? true : false;
    const delivered = await messaging().sendEachForMulticast(pushMulticastPayload(message, group, tokens));
    if (!Array.isArray(delivered?.responses) || delivered.responses.length !== tokens.length || delivered.failureCount !== 0 || delivered.successCount !== tokens.length) throw revierUnavailable();
    sent += delivered.successCount;
  }
  return sent > 0;
}

export async function runRevierWorker({ database, fetcher = fetch, env = process.env, sendEmail = sendRevierEmail, sendPush = sendRevierPush } = {}) {
  const configuration = revierProviderConfiguration(env);
  if (!production(env) || env.REVIER_NOTIFICATIONS_ENABLED !== "true") throw revierUnavailable();
  const worker = await revierRpc(database, "revier_worker_status");
  if (worker?.enabled !== true) return { active: false, checked: 0, unavailable: 0, queued: 0, sent: 0, uncertain: 0, cancelled: 0 };
  const counts = { active: true, checked: 0, unavailable: 0, queued: 0, sent: 0, uncertain: 0, cancelled: 0 };
  const fetched = await Promise.all(revierSources.map(source => fetchRevierSource(source, { fetcher, useCache: false })));
  for (let index = 0; index < revierSources.length; index++) {
    const source = revierSources[index], result = fetched[index];
    if (result.status !== "ok") { counts.unavailable++; continue; }
    counts.checked++;
    const event = await revierRpc(database, "record_revier_source_change", { p_source_id: source.id, p_country: source.country, p_region: source.region,
      p_fingerprint: result.fingerprint, p_event_key: createHash("sha256").update(`${source.id}:${result.fingerprint}`).digest("hex"), p_checked_at: result.checkedAt });
    if (!Number.isSafeInteger(event?.queued) || event.queued < 0) throw revierUnavailable();
    counts.queued += event.queued;
  }
  // The test/preview configuration, absent credentials or unverified delivery
  // can never cause a message. Queue contents remain private and unsent.
  if (configuration.verified && (configuration.email || configuration.push)) {
    // Bound one run below the existing 60-second function budget. A scheduler
    // may drain subsequent rows on a later invocation; no unbounded fan-out.
    const notices = await revierRpc(database, "claim_revier_notification", { p_limit: 2, p_channels: [...(configuration.email ? ["email"] : []), ...(configuration.push ? ["push"] : [])] });
    if (!Array.isArray(notices) || notices.length > 2) throw revierUnavailable();
    for (const notice of notices) {
      if (!validRevierNotice(notice)) throw revierUnavailable();
      const args = { p_id: notice.id, p_lease_token: notice.lease_token };
      const current = async () => await revierRpc(database, "validate_revier_notification", args) === true;
      let state = "cancelled";
      try {
        const providerAvailable = notice.channel === "email" ? Boolean(configuration.email) : configuration.push;
        if (providerAvailable && await current()) {
          const message = revierNoticeMessage(notice);
          // Identity, consent revision and lease are checked at the last moment.
          let timer;
          let delivered;
          try {
            const sending = notice.channel === "email" ? sendEmail(notice, message, configuration) : sendPush(notice, message, configuration, database, current);
            delivered = await Promise.race([sending, new Promise((_, reject) => { timer = setTimeout(() => reject(revierUnavailable()), 12000); })]);
          } finally { clearTimeout(timer); }
          state = delivered ? "sent" : "cancelled";
        }
      } catch { state = "uncertain"; }
      const completed = await revierRpc(database, "finish_revier_notification", { ...args, p_status: state });
      if (completed !== true) throw revierUnavailable();
      counts[state]++;
    }
  }
  await revierRpc(database, "complete_revier_worker_run", {
    p_email_ready: Boolean(configuration.verified && configuration.email), p_push_ready: Boolean(configuration.verified && configuration.push),
  });
  return counts;
}

import { createHash, randomBytes } from "node:crypto";
import { getAccountDatabase, requireCurrentAccount, sessionRenewalRequired } from "./course-progress-server";
import { readPushJson, assertPushRequestActive } from "./push-registration";
import { isMarkedReviewSession } from "./apple-review-login-policy";
import { requireRevierIdentity, RevierError } from "./revier-server";
import { REVIER_TEAM_PRICING, REVIER_TEAM_UUID_PATTERN, normalizeRevierTeamOperation, normalizeTeamSummary, normalizeTeamDetail } from "./revier-team-core";

export const REVIER_TEAM_BODY_LIMIT = 2 * 1024 * 1024;
function invalid() { return new RevierError("INVALID_REVIER_TEAM", 400, "Bitte prüfe Gruppe, Rolle und Eingaben."); }
export function teamUnavailable(setup = false) {
  return new RevierError(setup ? "REVIER_TEAM_SETUP_REQUIRED" : "REVIER_TEAM_UNAVAILABLE", 503,
    setup ? "Die Reviergruppen sind noch nicht eingerichtet. Es wurde keine Gruppe, Einladung oder Aboänderung angelegt." : "Die Reviergruppe ist gerade nicht verfügbar. Bitte erneut laden.");
}
function teamDatabaseError(error) {
  const message = error?.message || "";
  if (/JL_TEAM_IDENTITY|JL_ACCOUNT_GENERATION_MISMATCH/.test(message)) return sessionRenewalRequired();
  if (/JL_TEAM_REVISION/.test(message)) return new RevierError("REVIER_TEAM_REVISION_CHANGED", 409, "Die Gruppe wurde zwischenzeitlich geändert. Bitte neu laden.");
  if (/JL_TEAM_FORBIDDEN|JL_TEAM_NOT_FOUND/.test(message)) return new RevierError("REVIER_TEAM_NOT_AVAILABLE", 404, "Diese Gruppe oder Aktion ist für dich nicht verfügbar.");
  if (/JL_TEAM_INVITE/.test(message)) return new RevierError("REVIER_TEAM_INVITE_INVALID", 400, "Diese Einladung ist ungültig, abgelaufen oder bereits verwendet.");
  if (/JL_TEAM_LIMIT/.test(message)) return new RevierError("REVIER_TEAM_LIMIT", 409, "Die zulässige Anzahl von Gruppen, Mitgliedern oder offenen Einladungen ist erreicht.");
  if (/JL_TEAM_INVALID/.test(message)) return invalid();
  return teamUnavailable(["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error?.code));
}
export function requireTeamRequestAccount(req, session) {
  requireRevierIdentity(session);
  if (req.headers.get("x-jagdlatein-team-account") !== session.accountGeneration) {
    throw new RevierError("REVIER_TEAM_ACCOUNT_CHANGED", 409, "Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.");
  }
}
export async function readTeamBody(req) {
  try {
    const input = await readPushJson(req, REVIER_TEAM_BODY_LIMIT);
    assertPushRequestActive(req);
    const value = normalizeRevierTeamOperation(input);
    if (!value) throw invalid();
    return value;
  } catch (error) {
    if (error instanceof RevierError) throw error;
    if ([408, 413].includes(error?.status)) throw new RevierError("INVALID_REVIER_TEAM", error.status,
      error.status === 413 ? "Die Gruppendaten sind zu gross." : "Die Übertragung wurde unterbrochen. Bitte die Gruppe neu laden.");
    throw invalid();
  }
}
function safeResult(result, action) {
  if (action === "list") {
    if (!Array.isArray(result?.teams) || result.teams.length > 20) throw teamUnavailable();
    const teams = result.teams.map(normalizeTeamSummary);
    if (teams.some(team => !team) || new Set(teams.map(team => team.id)).size !== teams.length) throw teamUnavailable();
    return { teams };
  }
  if (["delete", "leave"].includes(action)) {
    if (result?.removed !== true) throw teamUnavailable();
    return { removed: true };
  }
  const team = normalizeTeamDetail(result?.team);
  if (!team) throw teamUnavailable();
  return { team };
}
async function callTeam(session, action, payload, database) {
  requireRevierIdentity(session);
  const db = database || getAccountDatabase("REVIER_TEAM_UNAVAILABLE", session);
  await requireCurrentAccount(db, session, "REVIER_TEAM_UNAVAILABLE");
  const result = await db.rpc("revier_team_action", { p_email: session.email, p_account_generation: session.accountGeneration, p_action: action, p_payload: payload });
  if (result?.error) throw teamDatabaseError(result.error);
  const safe = safeResult(result?.data, action);
  await requireCurrentAccount(db, session, "REVIER_TEAM_UNAVAILABLE");
  return { ...safe, accountKey: session.accountGeneration, pricing: REVIER_TEAM_PRICING };
}
export async function readRevierTeams(session, teamId = null, database = null) {
  if (teamId !== null && !REVIER_TEAM_UUID_PATTERN.test(teamId)) throw invalid();
  const result = await callTeam(session, teamId ? "get" : "list", teamId ? { teamId } : {}, database);
  if (teamId && result.team.id !== teamId) throw teamUnavailable();
  return result;
}
export async function mutateRevierTeam(session, input, database = null, makeToken = () => randomBytes(32).toString("base64url")) {
  requireRevierIdentity(session);
  if (isMarkedReviewSession(session)) throw new RevierError("REVIER_TEAM_REVIEW_ACCOUNT", 403, "Für den befristeten Prüferzugang werden keine Reviergruppen oder Einladungen angelegt.");
  const operation = normalizeRevierTeamOperation(input);
  if (!operation) throw invalid();
  const { action, ...payload } = operation;
  let token;
  if (action === "invite") {
    token = makeToken();
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw teamUnavailable();
    payload.tokenHash = createHash("sha256").update(token).digest("hex");
  } else if (action === "join") {
    payload.tokenHash = createHash("sha256").update(payload.token).digest("hex");
    delete payload.token;
  }
  const result = await callTeam(session, action, payload, database);
  if (payload.teamId && result.team && (result.team.id !== payload.teamId || result.team.revision !== payload.revision + 1)) throw teamUnavailable();
  if (action === "rename" && result.team.name !== payload.name) throw teamUnavailable();
  if (action === "save_settings" && JSON.stringify(result.team.settings) !== JSON.stringify(payload.settings)) throw teamUnavailable();
  return { ...result, ...(token ? { invitationToken: token } : {}) };
}

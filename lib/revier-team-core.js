import { normalizeRevierSettings } from "./revier-core";

export const REVIER_TEAM_PRICING = Object.freeze({
  discountPerMember: 15,
  minPayingMembers: 2,
  active: false,
  message: "Vorgesehener Gruppentarif: 15 % Rabatt pro Mitglied ab zwei zahlenden Gruppenmitgliedern. Die technische Abrechnung ist noch nicht aktiviert; bestehende Abos bleiben unverändert. Gruppenmitgliedschaft allein gewährt keinen Lernzugang.",
});
export const REVIER_TEAM_ROLES = Object.freeze(["owner", "editor", "viewer"]);
export const REVIER_TEAM_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const REVIER_TEAM_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exact(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
export function validTeamName(value, max = 80) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(value);
}
export function sharedRevierSettings(value) {
  const normalized = normalizeRevierSettings(value);
  if (!normalized) return null;
  const territories = normalized.territories.map(area => ({
    ...area, facilities: area.facilities.map(({ inspection, ...facility }) => facility),
    ...(area.plans && { plans: area.plans.map(({ stands, ...term }) => term) }),
  }));
  return normalizeRevierSettings({ ...normalized, territories, channels: { email: false, push: false } });
}
export function normalizeRevierTeamOperation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.action !== "string") return null;
  const { action } = value;
  if (action === "create") return exact(value, ["action", "name"]) && validTeamName(value.name) ? { action, name: value.name.trim() } : null;
  if (action === "join") return exact(value, ["action", "token", "displayName"]) && REVIER_TEAM_TOKEN_PATTERN.test(value.token || "") && validTeamName(value.displayName, 60)
    ? { action, token: value.token, displayName: value.displayName.trim() } : null;
  const fields = {
    invite: ["role"], revoke_invite: ["inviteId"], remove_member: ["memberId"], set_role: ["memberId", "role"],
    rename: ["name"], save_settings: ["settings"], delete: [], leave: [],
  };
  if (!Object.hasOwn(fields, action) || !exact(value, ["action", "teamId", "revision", ...fields[action]]) ||
    !REVIER_TEAM_UUID_PATTERN.test(value.teamId || "") || !Number.isInteger(value.revision) || value.revision < 1 || value.revision > 999999998) return null;
  if (["invite", "set_role"].includes(action) && !["editor", "viewer"].includes(value.role)) return null;
  if (Object.hasOwn(value, "memberId") && !REVIER_TEAM_UUID_PATTERN.test(value.memberId || "")) return null;
  if (Object.hasOwn(value, "inviteId") && !REVIER_TEAM_UUID_PATTERN.test(value.inviteId || "")) return null;
  if (action === "rename" && !validTeamName(value.name)) return null;
  if (action === "save_settings") {
    const settings = normalizeRevierSettings(value.settings);
    if (!settings || settings.channels.email || settings.channels.push ||
        settings.territories.some(area => area.facilities.some(f => f.inspection) || area.plans?.some(plan => plan.stands))) return null;
    return { action, teamId: value.teamId, revision: value.revision, settings };
  }
  return { ...value, ...(action === "rename" ? { name: value.name.trim() } : {}) };
}

export function normalizeTeamSummary(value) {
  if (!value || !REVIER_TEAM_UUID_PATTERN.test(value.id || "") || !validTeamName(value.name) || !REVIER_TEAM_ROLES.includes(value.role) ||
    !Number.isInteger(value.revision) || value.revision < 1 || value.revision > 999999999 || !Number.isInteger(value.memberCount) || value.memberCount < 1 || value.memberCount > 50) return null;
  return { id: value.id, name: value.name, role: value.role, revision: value.revision, memberCount: value.memberCount };
}

export function normalizeTeamDetail(value) {
  const summary = normalizeTeamSummary(value);
  const settings = normalizeRevierSettings(value?.settings);
  if (!summary || !settings || settings.channels.email || settings.channels.push || settings.territories.some(area => area.plans?.some(plan => plan.stands)) || !Array.isArray(value.members) || value.members.length !== summary.memberCount ||
    !Array.isArray(value.invites) || value.invites.length > 20) return null;
  const ids = new Set(), inviteIds = new Set();
  const members = [];
  for (const item of value.members) {
    if (!item || !REVIER_TEAM_UUID_PATTERN.test(item.id || "") || ids.has(item.id) || !validTeamName(item.displayName, 60) ||
      !REVIER_TEAM_ROLES.includes(item.role) || typeof item.isSelf !== "boolean") return null;
    ids.add(item.id); members.push({ id: item.id, displayName: item.displayName, role: item.role, isSelf: item.isSelf });
  }
  if (members.filter(member => member.isSelf).length !== 1 || members.filter(member => member.role === "owner").length !== 1 ||
    members.find(member => member.isSelf).role !== summary.role) return null;
  const invites = [];
  for (const item of value.invites) {
    if (summary.role !== "owner" || !item || !REVIER_TEAM_UUID_PATTERN.test(item.id || "") || inviteIds.has(item.id) ||
      !["editor", "viewer"].includes(item.role) || !["open", "used", "revoked", "expired"].includes(item.status) ||
      typeof item.expiresAt !== "string" || !Number.isFinite(Date.parse(item.expiresAt))) return null;
    inviteIds.add(item.id); invites.push({ id: item.id, role: item.role, status: item.status, expiresAt: item.expiresAt });
  }
  return { ...summary, settings, members, invites };
}

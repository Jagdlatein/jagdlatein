import { getSignedAccountAccess } from "../../../lib/account-access";
import { normalizeExamProfile } from "../../../lib/exam-profile";
import { getExamPlanDetails } from "../../../lib/exam-plan-transport-server";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Cookie");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Bitte den Prüfungsplan über die Lernseite laden." });
  }
  try {
    const account = await getSignedAccountAccess(req);
    if (!account) return res.status(401).json({ message: "Bitte erneut anmelden." });
    if (!account.paid && !account.admin) return res.status(403).json({ message: "Für den Prüfungsplan ist ein aktiver Zugang erforderlich." });
    const query = req.query || {};
    const keys = Object.keys(query);
    const profile = normalizeExamProfile(query);
    if (keys.length && (keys.length !== 2 || !profile)) {
      return res.status(400).json({ message: "Bitte Land und Prüfungsregion prüfen." });
    }
    return res.status(200).json(getExamPlanDetails(profile));
  } catch {
    return res.status(503).json({ message: "Der Prüfungsplan ist vorübergehend nicht verfügbar." });
  }
}

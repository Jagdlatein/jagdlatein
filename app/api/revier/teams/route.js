import { requireAccountSession, requireSameOriginJson } from "../../../../lib/course-progress-server";
import { assertPushRequestActive } from "../../../../lib/push-registration";
import { revierJson, revierErrorResponse, RevierError } from "../../../../lib/revier-server";
import { readRevierTeams, mutateRevierTeam, readTeamBody, requireTeamRequestAccount } from "../../../../lib/revier-team-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req) {
  try {
    const query = new URL(req.url).searchParams;
    if ([...query.keys()].some(key => key !== "team") || query.getAll("team").length > 1 || (query.has("team") && !query.get("team"))) {
      throw new RevierError("INVALID_REVIER_TEAM", 400, "Bitte genau eine Gruppe auswählen.");
    }
    const session = requireAccountSession(req, "REVIER_TEAM_UNAVAILABLE");
    assertPushRequestActive(req);
    const result = await readRevierTeams(session, query.get("team"));
    assertPushRequestActive(req);
    return revierJson(result);
  } catch (error) { return revierErrorResponse(error); }
}
export async function POST(req) {
  try {
    requireSameOriginJson(req);
    const session = requireAccountSession(req, "REVIER_TEAM_UNAVAILABLE");
    requireTeamRequestAccount(req, session);
    const operation = await readTeamBody(req);
    assertPushRequestActive(req);
    const result = await mutateRevierTeam(session, operation);
    assertPushRequestActive(req);
    return revierJson(result);
  } catch (error) { return revierErrorResponse(error); }
}

import { requireAccountSession } from "../../../../lib/course-progress-server";
import { RevierError, readRevierUpdates, revierJson, revierErrorResponse } from "../../../../lib/revier-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function GET(req) {
  try {
    const session = requireAccountSession(req, "REVIER_UNAVAILABLE");
    const query = new URL(req.url).searchParams;
    if (query.getAll("country").length !== 1 || query.getAll("region").length !== 1 || [...query.keys()].some(key => !["country", "region"].includes(key))) throw new RevierError("INVALID_REVIER", 400, "Bitte wähle eine gültige Region.");
    return revierJson(await readRevierUpdates(session, query.get("country"), query.get("region")));
  } catch (error) { return revierErrorResponse(error); }
}

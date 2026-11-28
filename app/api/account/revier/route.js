import { requireAccountSession, requireSameOriginJson } from "../../../../lib/course-progress-server";
import { requireRevierRequestAccount, readRevierBody, readRevierAccount, writeRevierAccount, revierJson, revierErrorResponse } from "../../../../lib/revier-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req) {
  try { return revierJson(await readRevierAccount(requireAccountSession(req, "REVIER_UNAVAILABLE"))); }
  catch (error) { return revierErrorResponse(error); }
}
export async function PUT(req) {
  try {
    requireSameOriginJson(req);
    const session = requireAccountSession(req, "REVIER_UNAVAILABLE");
    const revision = requireRevierRequestAccount(req, session);
    const settings = await readRevierBody(req);
    return revierJson(await writeRevierAccount(session, settings, revision));
  } catch (error) { return revierErrorResponse(error); }
}

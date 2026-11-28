import { getAccountDatabase } from "../../../../lib/course-progress-server";
import { isRevierWorkerAuthorized, revierWorkerRequestEligible, runRevierWorker } from "../../../../lib/revier-notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" } });
}
export async function GET(req) {
  if (!revierWorkerRequestEligible(req)) return json({ code: "UNAUTHORIZED" }, 401);
  try {
    const database = getAccountDatabase("REVIER_UNAVAILABLE");
    if (!await isRevierWorkerAuthorized(req, { database })) return json({ code: "UNAUTHORIZED" }, 401);
    const url = new URL(req.url), mode = url.searchParams.get("mode");
    if (url.searchParams.getAll("mode").length !== 1 || !["probe", "monitor", "drain"].includes(mode)) return json({ code: "INVALID_WORKER_MODE" }, 400);
    return json(await runRevierWorker({ database, mode }));
  }
  catch { return json({ code: "REVIER_NOTIFICATIONS_UNAVAILABLE" }, 503); }
}

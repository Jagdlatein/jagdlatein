import { getAccountDatabase } from "../../../../lib/course-progress-server";
import { isRevierWorkerAuthorized, runRevierWorker } from "../../../../lib/revier-notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" } });
}
export async function GET(req) {
  if (!isRevierWorkerAuthorized(req)) return json({ code: "UNAUTHORIZED" }, 401);
  try { return json(await runRevierWorker({ database: getAccountDatabase("REVIER_UNAVAILABLE") })); }
  catch { return json({ code: "REVIER_NOTIFICATIONS_UNAVAILABLE" }, 503); }
}

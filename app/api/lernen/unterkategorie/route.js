import { requirePaidAccount } from "../../../../lib/account-access";
import { getLearningTopicReading } from "../../../../lib/learning-topic-reading-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" },
});
const slug = /^[a-z][a-z0-9-]{0,79}$/;

export async function GET(req) {
  try {
    await requirePaidAccount(req);
    const params = new URL(req.url).searchParams;
    const category = params.get("kategorie");
    const group = params.get("bereich");
    if (params.size !== 2 || !category || !group || !slug.test(category) || !slug.test(group)) {
      return json({ message: "Bitte wähle eine Kategorie und eine Unterkategorie." }, 400);
    }
    const reading = getLearningTopicReading(category, group);
    return reading ? json(reading) : json({ message: "Diese Unterkategorie ist hier nicht verfügbar." }, 404);
  } catch (error) {
    if (error?.status === 401) return json({ message: "Bitte melde dich erneut an." }, 401);
    if (error?.status === 403) return json({ message: "Für diese Lerntexte brauchst du einen aktiven Zugang." }, 403);
    return json({ message: "Die Lerntexte konnten gerade nicht geladen werden. Bitte versuche es erneut." }, 503);
  }
}

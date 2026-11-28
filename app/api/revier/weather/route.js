import { requireAccountSession, requireSameOriginJson, accountJson, accountErrorResponse } from "../../../../lib/course-progress-server";
import { readPushJson, assertPushRequestActive, PushRegistrationError } from "../../../../lib/push-registration";
import { readRevierWeather, RevierWeatherError } from "../../../../lib/revier-weather-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req) {
  try {
    requireSameOriginJson(req);
    const session = requireAccountSession(req, "REVIER_WEATHER_UNAVAILABLE");
    if (req.headers.get("x-jagdlatein-revier-account") !== session.accountGeneration) throw new RevierWeatherError("Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.", 409);
    const point = await readPushJson(req, 512); assertPushRequestActive(req);
    return accountJson(await readRevierWeather(session, point, { signal: req.signal }));
  } catch (error) {
    if (error instanceof RevierWeatherError) return accountJson({ message: error.message }, error.status);
    if (error instanceof PushRegistrationError && [400, 408, 413, 415].includes(error.status)) return accountJson({ message: "Die Wetteranfrage ist ungültig, wurde unterbrochen oder ist zu gross." }, error.status);
    return accountErrorResponse(error, "REVIER_WEATHER_UNAVAILABLE");
  }
}

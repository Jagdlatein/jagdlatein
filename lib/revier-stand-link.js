import { normalizeRevierPlan } from "./revier-planning";

// One self-contained snapshot. The whole fragment is a bearer capability:
// never log it, persist it, or treat it as proof of the sender's identity.
export async function createStandLink(value, territoryId, standId) {
  const plan = normalizeRevierPlan(value, territoryId);
  const stand = plan.stands?.find(item => item.id === standId);
  if (!stand?.point) throw new Error("Bitte zuerst einen Stand markieren.");
  if (!globalThis.crypto?.subtle) throw new Error("Links sind hier nicht verfügbar. Bitte die Einzelkarte als PDF nutzen.");
  if ([plan.title, plan.meeting, plan.contact].some(s => /[\u202a-\u202e\u2066-\u2069]/.test(s)))
    throw new Error("Bitte entferne unsichtbare Richtungszeichen im Termin, Treffpunkt oder Kontakt.");
  const payload = {
    number: stand.number, name: stand.name, label: stand.label, point: stand.point,
    title: plan.title, startsAt: plan.startsAt, endsAt: plan.endsAt,
    meeting: plan.meeting, contact: plan.contact, created: new Date().toISOString(),
  };
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  const data = new Uint8Array(44 + encrypted.byteLength);
  data.set(raw); data.set(iv, 32); data.set(new Uint8Array(encrypted), 44);
  const token = btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  if (token.length > 3800) throw new Error("Bitte kürze Treffpunkt oder Kontakt für einen teilbaren Link.");
  return "https://jagdlatein.de/standkarte.html#s1-" + token;
}

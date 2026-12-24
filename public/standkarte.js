// The fragment is read on this device. No account session, API, storage,
// analytics, map SDK or external assets are needed to read a stand card.
(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const validText = (s, n) => typeof s === "string" && s.length <= n && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s);
  function date(s) {
    if (!s) return "";
    if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(s) || new Date(s + ":00Z").toISOString().slice(0, 16) !== s) throw Error();
    return s.slice(0, 10).split("-").reverse().join(".") + " · " + s.slice(11) + " Uhr";
  }
  async function read(fragment) {
    if (!/^#s1-[A-Za-z0-9_-]{82,3800}$/.test(fragment)) throw Error();
    const data = Uint8Array.from(atob(fragment.slice(4).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", data.slice(0, 32), "AES-GCM", false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(32, 44) }, key, data.slice(44));
    const c = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    if (!c || Object.keys(c).length !== 10 || !validText(c.title,100) || !c.title.trim() || !validText(c.name,60) || !c.name.trim() ||
        !validText(c.label,60) || !validText(c.meeting,240) || !validText(c.contact,240) || !validText(c.startsAt,16) || !validText(c.endsAt,16) ||
        (c.endsAt && (!c.startsAt || c.endsAt <= c.startsAt)) || !Number.isInteger(c.number) || c.number < 1 || c.number > 999 ||
        !Array.isArray(c.point) || c.point.length !== 2 || !c.point.every(Number.isFinite) || Math.abs(c.point[0]) > 180 || Math.abs(c.point[1]) > 85 ||
        !validText(c.created,24) || new Date(c.created).toISOString() !== c.created) throw Error();
    return c;
  }
  let revision = 0;
  async function openCard() {
    const ticket = ++revision, fragment = location.hash;
    const current = () => ticket === revision && location.hash === fragment;
    el("card").hidden = true;
    el("maps").removeAttribute("href");
    el("copy").onclick = null;
    el("title").textContent = "Dein Stand";
    for (const id of ["number","name","label","date","meeting","contact","coords","created"]) el(id).textContent = "";
    el("state").hidden = false;
    el("state").textContent = "Standkarte wird geöffnet …";
    try {
      const c = await read(fragment);
      if (!current()) return;
      const time = [date(c.startsAt), date(c.endsAt)].filter(Boolean).join("\nbis ");
      const coords = c.point[1].toFixed(6) + ", " + c.point[0].toFixed(6);
      el("title").textContent = c.title;
      el("number").textContent = c.number;
      el("name").textContent = c.name;
      el("label").textContent = c.label || "Stand " + c.number;
      el("date").textContent = time || "Noch offen";
      el("meeting").textContent = c.meeting || "Bitte bei der Jagdleitung erfragen";
      el("contact").textContent = c.contact || "Keine Angabe";
      el("coords").textContent = coords;
      el("created").textContent = "Erstellt am " + new Date(c.created).toLocaleString("de-CH", { dateStyle:"medium", timeStyle:"short", timeZone:"Europe/Zurich" }) + " Uhr";
      el("maps").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(coords.replace(" ", ""));
      el("copy").textContent = "Koordinaten kopieren";
      el("copy").onclick = async () => {
        if (!current()) return;
        try {
          await navigator.clipboard.writeText(coords);
          if (current()) el("copy").textContent = "Koordinaten kopiert";
        } catch { if (current()) el("copy").textContent = "Bitte die Koordinaten oben markieren"; }
      };
      el("state").hidden = true;
      el("card").hidden = false;
    } catch {
      if (current()) el("state").textContent = "Die Standkarte lässt sich nicht öffnen. Bitte den vollständigen Link öffnen oder die Jagdleitung um die Einzelkarte als PDF bitten.";
    }
  }
  window.addEventListener("hashchange", openCard);
  openCard();
})();

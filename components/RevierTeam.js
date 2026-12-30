import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeTeamSummary, normalizeTeamDetail, REVIER_TEAM_PRICING, REVIER_TEAM_TOKEN_PATTERN, REVIER_TEAM_UUID_PATTERN, sharedRevierSettings } from "../lib/revier-team-core";
import { importRevierKml, exportRevierKml } from "../lib/revier-core";
import { getExamProfileDetails } from "../lib/exam-profile";
import { downloadRevierFile } from "../lib/revier-client";
import RevierTeamInfo from "./RevierTeamInfo";
import RevierGroupTasks from "./RevierGroupTasks";
import RevierBoundaryNotice from "./RevierBoundaryNotice";
import { revierChoiceLabel } from "../lib/revier-choice-label";
import { mergeRevierBoundary } from "../lib/revier-import";
import AppIcon from "./AppIcon";
import { REVIER_FACILITY_TYPES, facilityLabels, getRevierFacilityIcon } from "../lib/revier-entry-types";

const fieldStyle = { display: "grid", gap: 6, marginBottom: 14 };
const inputStyle = { width: "100%", boxSizing: "border-box", minHeight: 44, padding: "10px 12px", border: "1px solid #b8ae99", borderRadius: 10, background: "#fffdf7", color: "#243a2c", font: "inherit" };
const buttonStyle = { minHeight: 44, padding: "10px 16px", border: "1px solid #284a35", borderRadius: 12, background: "#284a35", color: "white", font: "inherit", cursor: "pointer" };
const rowStyle = { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 };
const roleNames = { owner: "Leitung", editor: "Bearbeiten", viewer: "Lesen" };
const facilityNames = facilityLabels;
const facilitySymbols = { hochsitz: "▣", huette: "⌂", wildkammer: "❄", wildkamera: "📷", sonstiges: "●" };
const sameRegionName = (area, other) => area.country === other.country && area.region === other.region && area.name === other.name;
const emptyState = () => ({ accountKey: "", teams: [], team: null });
const alwaysCurrent = () => true;
function localDateInput(value = new Date().toISOString()) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function teamAddress() {
  if (typeof window === "undefined") return null;
  try {
    const location = window.location;
    return location && [location.pathname, location.search, location.hash].every(value => typeof value === "string") ?
      location.pathname + location.search + location.hash : undefined;
  } catch { return undefined; }
}

// Account/group records stay in memory. Invitation secrets use URL fragments,
// are removed from the address bar and are only redeemed by an explicit action.
export default function RevierTeam({ accountKey = "", personalSettings = null, routePath, isCurrent = alwaysCurrent }) {
  const [data, setData] = useState(emptyState);
  const [calendarArea, setCalendarArea] = useState(null), calendarRef = useRef(null);
  const [loading, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [name, setName] = useState(""), [token, setToken] = useState(""), [displayName, setDisplayName] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer"), [invitationLink, setInvitationLink] = useState("");
  const [shareConfirmed, setShareConfirmed] = useState(false), [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [shareId, setShareId] = useState(""), [importPreview, setImportPreview] = useState(null), [entry, setEntry] = useState(null);
  const lifecycle = useRef(null), job = useRef(0), fileJob = useRef(0), busyRef = useRef(false), pending = useRef(null);
  const requestTimer = useRef(null);
  const entrySession = useRef(null), shareChoice = useRef({ id: "", confirmed: false }), inviteChoice = useRef("viewer");
  const deletionChoice = useRef(false);
  const propAccount = useRef(accountKey), personal = useRef(personalSettings);
  const parentGuard = useRef(isCurrent); parentGuard.current = isCurrent;
  propAccount.current = accountKey; personal.current = personalSettings;
  // A local form render must never approve a different browser address.
  // Only the current invitation lifecycle may advance this exact ticket.
  const addressScope = useMemo(() => ({ address: routePath === undefined ? teamAddress() : routePath, invitationToken: null, retired: false }), [accountKey, routePath]);
  const currentAddressScope = useRef(addressScope); currentAddressScope.current = addressScope;
  const origin = useMemo(() => ({}), [accountKey, data.accountKey, data.team?.id, data.team?.revision, addressScope]);
  const currentOrigin = useRef(origin); currentOrigin.current = origin;
  const team = data.team;
  const busy = loading || Boolean(calendarArea && team?.settings.territories.includes(calendarArea));
  const selectedShare = personalSettings?.territories.find(item => item.id === shareId);
  const previousShare = team?.settings.territories.find(item => item.id === shareId);
  const consent = shareConfirmed && shareChoice.current.source === personalSettings;
  const parentContextActive = () => { try { return typeof isCurrent === "function" && isCurrent() === true && typeof parentGuard.current === "function" && parentGuard.current() === true; } catch { return false; } };
  const addressActive = () => {
    if (currentAddressScope.current !== addressScope || addressScope.retired) return false;
    if (typeof addressScope.address !== "string" || teamAddress() !== addressScope.address) { addressScope.retired = true; return false; }
    return true;
  };
  const parentActive = () => addressActive() && parentContextActive();
  const signedHere = Boolean(REVIER_TEAM_UUID_PATTERN.test(accountKey) && accountKey === data.accountKey && parentActive());
  const current = (captured, target = null) => Boolean((!calendarRef.current || calendarRef.current === target) && lifecycle.current?.alive && currentOrigin.current === captured && signedHere && propAccount.current === accountKey && parentActive());

  // Only one group editor may own the current revision. A failed write
  // keeps it open. A new confirmed team or revision retires its controls.
  const calendarCurrent = area => current(origin, area) && !busyRef.current && !entrySession.current &&
    !importPreview && team?.settings.territories.includes(area) && ["owner", "editor"].includes(team.role) &&
    personal.current === personalSettings;
  function editCalendar(area, enabled) {
    if (!calendarCurrent(area)) return false;
    ++fileJob.current;
    calendarRef.current = enabled ? area : null;
    setCalendarArea(calendarRef.current);
    return true;
  }
  useEffect(() => { calendarRef.current = null; setCalendarArea(null); }, [team, addressScope]);

  async function request(operation = null, teamId = null, bootstrap = false, life = lifecycle.current, calendarTarget = null) {
    if (!bootstrap && calendarRef.current && calendarRef.current !== calendarTarget) return;
    if (!life?.alive || lifecycle.current !== life || !parentActive() || currentOrigin.current !== origin || !REVIER_TEAM_UUID_PATTERN.test(propAccount.current) ||
      propAccount.current !== accountKey || (!bootstrap && busyRef.current) || (operation && !signedHere)) return;
    const capturedOrigin = origin, capturedAccount = propAccount.current, requestId = ++job.current;
    pending.current?.abort(); clearTimeout(requestTimer.current); const controller = new AbortController(); pending.current = controller;
    let timedOut = false;
    busyRef.current = true; setBusy(true); setError(""); setNotice("");
    const active = () => lifecycle.current === life && life.alive && requestId === job.current &&
      parentActive() && propAccount.current === capturedAccount && (bootstrap || currentOrigin.current === capturedOrigin);
    try {
      const { response, body } = await Promise.race([(async () => {
        const response = await fetch(teamId ? `/api/revier/teams?${new URLSearchParams({ team: teamId })}` : "/api/revier/teams", {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
          ...(operation ? { method: "POST", headers: { "Content-Type": "application/json", "X-Jagdlatein-Team-Account": data.accountKey }, body: JSON.stringify(operation) } : {}),
        });
        if (!active()) return { response, body: null };
        return { response, body: await response.json() };
      })(), new Promise((_, reject) => { requestTimer.current = setTimeout(() => {
        timedOut = true; controller.abort(); reject(new Error("Die Anfrage dauert zu lange. Bitte die Gruppe neu laden; eine Änderung könnte bereits gespeichert worden sein."));
      }, 18000); })]);
      if (!active()) return;
      if (!response.ok) throw Object.assign(new Error(body?.message || "Die Gruppe konnte nicht geladen werden."), { status: response.status });
      if (!REVIER_TEAM_UUID_PATTERN.test(body?.accountKey || "") || (capturedAccount && body.accountKey !== capturedAccount) ||
        (!bootstrap && body.accountKey !== data.accountKey)) throw new Error("Deine Anmeldung hat sich geändert. Bitte neu laden.");
      if (body.removed === true) {
        setData(previous => ({ ...previous, teams: previous.teams.filter(item => item.id !== operation.teamId), team: null }));
        setNotice(operation.action === "delete" ? "Gruppe gelöscht." : "Du hast die Gruppe verlassen.");
      } else if (body.team) {
        const detail = normalizeTeamDetail(body.team);
        if (!detail || (teamId && detail.id !== teamId) || (operation?.teamId && (detail.id !== operation.teamId || detail.revision !== operation.revision + 1))) {
          throw new Error("Die Änderung wurde nicht eindeutig bestätigt. Bitte neu laden.");
        }
        setData(previous => ({ accountKey: body.accountKey, team: detail, teams: [normalizeTeamSummary(detail), ...previous.teams.filter(item => item.id !== detail.id)] }));
        setInvitationLink(body.invitationToken && REVIER_TEAM_TOKEN_PATTERN.test(body.invitationToken) ?
          `https://jagdlatein.de/mein-revier?ansicht=gruppe#gruppe-einladung=${body.invitationToken}` : "");
        setShareConfirmed(false); setDeleteConfirmed(false);
        if (operation) { setNotice("Gruppenstand gespeichert."); setToken(""); }
      } else {
        if (!Array.isArray(body.teams) || body.teams.length > 20) throw new Error("Die Gruppenliste ist unvollständig. Bitte neu laden.");
        const teams = body.teams.map(normalizeTeamSummary);
        if (teams.some(item => !item) || new Set(teams.map(item => item.id)).size !== teams.length) throw new Error("Die Gruppenliste ist ungültig.");
        setData({ accountKey: body.accountKey, teams, team: null }); setInvitationLink("");
      }
    } catch (failure) {
      if (active() && (!controller.signal.aborted || timedOut)) {
        setError(failure.message || "Die Gruppe ist gerade nicht verfügbar.");
        if ([401, 403, 404].includes(failure.status)) { setData(emptyState()); setInvitationLink(""); }
      }
    } finally {
      if (lifecycle.current === life && life.alive && requestId === job.current && propAccount.current === capturedAccount) {
        clearTimeout(requestTimer.current); requestTimer.current = null;
        busyRef.current = false; if (parentActive()) setBusy(false);
      }
    }
  }

  useEffect(() => {
    const life = { alive: true }; lifecycle.current = life;
    busyRef.current = false; setData(emptyState()); setError(""); setNotice(""); setInvitationLink(""); setShareConfirmed(false); setDeleteConfirmed(false);
    setName(""); setToken(addressScope.invitationToken || ""); setDisplayName(""); setInviteRole("viewer");
    setShareId(""); setImportPreview(null); setEntry(null); entrySession.current = null; shareChoice.current = { id: "", confirmed: false }; inviteChoice.current = "viewer"; deletionChoice.current = false;
    request(null, null, true, life);
    if (typeof window !== "undefined") {
      const match = window.location.hash.match(/^#gruppe-einladung=([A-Za-z0-9_-]{43})$/);
      if (match && addressScope.invitationToken === null && parentActive() && lifecycle.current === life && life.alive) {
        const nextAddress = window.location.pathname + window.location.search + "#gruppe";
        try {
          window.history.replaceState(window.history.state, "", nextAddress);
          // Native replaceState emits no navigation event. Check the exact
          // result and parent again before accepting this one owned transition.
          if (currentAddressScope.current === addressScope && !addressScope.retired && lifecycle.current === life && life.alive &&
              propAccount.current === accountKey && parentContextActive() && teamAddress() === nextAddress) {
            addressScope.address = nextAddress; addressScope.invitationToken = match[1]; setToken(match[1]);
          } else addressScope.retired = true;
        } catch { addressScope.retired = true; }
      }
    }
    const stop = () => {
      if (lifecycle.current !== life) return;
      life.alive = false; ++job.current; ++fileJob.current; pending.current?.abort(); clearTimeout(requestTimer.current); requestTimer.current = null;
      busyRef.current = false;
    };
    const logout = () => { stop(); entrySession.current = null; shareChoice.current = { id: "", confirmed: false }; deletionChoice.current = false; setData(emptyState()); setToken(""); setDisplayName(""); setName(""); setInvitationLink(""); setEntry(null); setImportPreview(null); setShareConfirmed(false); setDeleteConfirmed(false); setBusy(false); };
    window.addEventListener("jagdlatein-logout", logout);
    return () => { stop(); window.removeEventListener("jagdlatein-logout", logout); };
  }, [accountKey, addressScope]); // Confirmed route/account changes start a new independent lifetime.

  useEffect(() => { ++fileJob.current; entrySession.current = null; shareChoice.current = { id: shareId, confirmed: false }; deletionChoice.current = false; setImportPreview(null); setEntry(null); setShareConfirmed(false); setDeleteConfirmed(false); }, [team?.id, team?.revision]);

  useEffect(() => {
    shareChoice.current = { id: "", confirmed: false };
    setShareId("");
    setShareConfirmed(false);
  }, [personalSettings]);

  function change(setter, value) { if (current(origin) && !busyRef.current) setter(value); }
  function act(action, extra = {}) {
    if (!current(origin) || busyRef.current || !team) return;
    request({ action, teamId: team.id, revision: team.revision, ...extra });
  }
  async function importSharedKml(event, territoryId) {
    if (!current(origin) || busyRef.current || !team || !["owner", "editor"].includes(team.role)) return;
    const captured = origin, ticket = ++fileJob.current;
    setImportPreview(null);
    const file = event.target.files?.[0]; if (!file) return;
    if (file.size > 1024 * 1024 || !/\.kml$/i.test(file.name || "")) { setError("Bitte eine KML-Datei mit höchstens 1 MiB auswählen."); return; }
    try {
      const text = await file.text();
      if (!current(captured) || ticket !== fileJob.current || busyRef.current) return;
      const imported = importRevierKml(text);
      if (!current(captured) || ticket !== fileJob.current) return;
      setImportPreview({ territoryId, imported, origin: captured, ticket });
    } catch (failure) { if (current(captured) && ticket === fileJob.current) setError(failure.message); }
  }

  function beginEntry(territoryId, collection, item = null) {
    if (!current(origin) || busyRef.current || !team || !["owner", "editor"].includes(team.role)) return;
    const session = { confirmDelete: false }; entrySession.current = session;
    const observedAtInput = localDateInput(item?.observedAt);
    setEntry({ territoryId, collection, id: item?.id || null, name: item?.name || "", type: item?.type || "hochsitz", species: item?.species || "",
      count: String(item?.count || 1), observedAt: observedAtInput, originalDateInput: observedAtInput, longitude: item ? String(item.position[0]) : "",
      latitude: item ? String(item.position[1]) : "", note: item?.note || "", originalObservedAt: item?.observedAt || null, origin, session, confirmDelete: false });
  }
  function changeEntry(key, value) {
    if (current(origin) && !busyRef.current && entry && entrySession.current === entry.session) {
      // Revoking deletion must take effect before React commits the checkbox.
      if (key === "confirmDelete") entrySession.current.confirmDelete = value === true;
      setEntry(previous => previous && previous.origin === origin && previous.session === entry.session ? { ...previous, [key]: value } : previous);
    }
  }
  function saveEntry(removing = false) {
    if (!current(origin) || busyRef.current || !entry || entry.origin !== origin || entrySession.current !== entry.session || !team || !["owner", "editor"].includes(team.role)) return;
    if (removing && (!entry.id || !entry.confirmDelete || entrySession.current.confirmDelete !== true)) return;
    if (!removing && (!entry.longitude.trim() || !entry.latitude.trim())) { setError("Bitte Längen- und Breitengrad eintragen."); return; }
    let record;
    try {
      const id = entry.id || `${entry.collection === "facilities" ? "facility" : "observation"}-${crypto.randomUUID()}`;
      const position = [Number(entry.longitude), Number(entry.latitude)];
      if (entry.collection === "facilities") record = { id, name: entry.name, type: entry.type, position, note: entry.note };
      else {
        let observedAt = entry.originalObservedAt;
        if (!entry.originalObservedAt || entry.observedAt !== entry.originalDateInput) {
          const date = new Date(entry.observedAt);
          if (!Number.isFinite(date.getTime()) || localDateInput(date.toISOString()) !== entry.observedAt) throw new Error("Bitte einen gültigen Zeitpunkt auswählen.");
          observedAt = date.toISOString();
        }
        record = { id, species: entry.species, count: Number(entry.count), observedAt, position, note: entry.note };
      }
    } catch (failure) { setError(failure.message || "Bitte Eintrag prüfen."); return; }
    const territories = team.settings.territories.map(territory => territory.id !== entry.territoryId ? territory : { ...territory,
      [entry.collection]: removing ? territory[entry.collection].filter(item => item.id !== entry.id) :
        entry.id ? territory[entry.collection].map(item => item.id === entry.id ? record : item) : [...territory[entry.collection], record] });
    const settings = sharedRevierSettings({ ...team.settings, territories });
    if (!settings) { setError("Bitte Name, Anzahl, Ort und Notiz prüfen. Die Höchstzahl pro Revier könnte erreicht sein."); return; }
    act("save_settings", { settings });
  }

  return <section aria-labelledby="revier-team-title" style={{ display: "grid", gap: 16 }}>
    <div>
      <h2 id="revier-team-title">Reviergruppe</h2>
      <p>Mitpächter einladen und ausgewählte Revierdaten gemeinsam nutzen. Private Reviere werden erst nach deiner ausdrücklichen Übernahme geteilt.</p>
      <p><strong>Vorgesehen: 15 % Rabatt ab zwei zahlenden Gruppenmitgliedern.</strong> Die Abrechnung ist noch nicht aktiviert. Die Mitgliederzahl hier bestätigt keine zahlenden Abos.</p>
    </div>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading && <p role="status">Gruppe wird geladen …</p>}
    <div style={rowStyle}><button type="button" style={buttonStyle} disabled={busy} onClick={() => { if (!calendarRef.current) request(null, null, true); }}>Gruppen neu laden</button></div>
    {signedHere && <>
      <label style={fieldStyle}>Gruppe
        <select style={inputStyle} disabled={busy} value={team?.id || ""} onChange={event => {
          if (!current(origin) || busyRef.current) return;
          const id = event.target.value;
          if (id && data.teams.some(item => item.id === id)) request(null, id);
          else if (!id) { ++job.current; ++fileJob.current; setData(previous => ({ ...previous, team: null })); setInvitationLink(""); }
        }}><option value="">Gruppe auswählen</option>{data.teams.map(item => <option key={item.id} value={item.id}>{item.name} · {roleNames[item.role]}</option>)}</select>
      </label>
      {!team && <>
        <form onSubmit={event => { event.preventDefault(); if (current(origin) && !busyRef.current) request({ action: "create", name }); }}>
          <label style={fieldStyle}>Neue Gruppe<input style={inputStyle} value={name} maxLength={80} disabled={busy} onChange={event => change(setName, event.target.value)} placeholder="Name der Reviergruppe" required /></label>
          <button type="submit" style={buttonStyle} disabled={busy || !name.trim()}>Gruppe erstellen</button>
        </form>
        <form onSubmit={event => { event.preventDefault(); if (current(origin) && !busyRef.current) request({ action: "join", token, displayName }); }}>
          <h3>Einladung annehmen</h3>
          <label style={fieldStyle}>Einladungscode<input style={inputStyle} value={token} maxLength={43} autoComplete="off" disabled={busy} onChange={event => change(setToken, event.target.value)} required /></label>
          <label style={fieldStyle}>Dein Name in der Gruppe<input style={inputStyle} value={displayName} maxLength={60} disabled={busy} onChange={event => change(setDisplayName, event.target.value)} required /></label>
          <button type="submit" style={buttonStyle} disabled={busy || !REVIER_TEAM_TOKEN_PATTERN.test(token) || !displayName.trim()}>Gruppe beitreten</button>
          <p>Die Gruppenmitglieder sehen deinen gewählten Namen. Einladungen gelten sieben Tage und für genau einen Beitritt.</p>
        </form>
      </>}
      {team && <>
        <div><h3>{team.name}</h3><p>Deine Rolle: {roleNames[team.role]} · {team.memberCount} {team.memberCount === 1 ? "Mitglied" : "Mitglieder"}</p></div>
        <div><h3>Gemeinsame Reviere</h3>
          {!team.settings.territories.length && <p>Für diese Gruppe wurde noch kein Revier geteilt.</p>}
          {team.settings.territories.map(territory => {
            const region = getExamProfileDetails(territory);
            return <div key={territory.id} style={{ borderTop: "1px solid #cec4af", paddingBlock: 14 }}>
              <h4>{territory.name}</h4><p>{region?.region.name} · {region?.country.name}</p>
              <p>{territory.facilities.length} Einrichtungen · {territory.observations.length} Sichtungen</p>
              <RevierGroupTasks key={`schedule:${team.id}:${team.role}:${team.revision}:${territory.id}`} team={team}
                territory={territory} personalSettings={personalSettings}
                disabled={loading || !!entry || !!importPreview || !!calendarArea && calendarArea !== territory}
                current={() => calendarCurrent(territory)}
                onEdit={enabled => editCalendar(territory, enabled)}
                onSave={settings => {
                  if (!calendarCurrent(territory)) return;
                  request({ action: "save_settings", teamId: team.id, revision: team.revision, settings }, null, false, lifecycle.current, territory);
                }} />
              <details><summary>Kartenvorschau, Wissen und Planexport</summary>
              <RevierTeamInfo key={`${team.id}:${team.revision}:${territory.id}`} territory={territory} accountKey={accountKey}
                scopeKey={`${team.id}:${team.revision}:${territory.id}`} isCurrent={() => current(origin)} />
              </details>
              {territory.facilities.length > 0 && <details><summary>Einrichtungen</summary><ul>{territory.facilities.map(item => <li key={item.id} style={{ marginBottom: 12 }}><strong><AppIcon name={getRevierFacilityIcon(item.type)} size={18} /> {item.name}</strong> · {facilityNames[item.type]}{item.note ? ` · ${item.note}` : ""}
                {["owner", "editor"].includes(team.role) && <div><button type="button" style={buttonStyle} disabled={busy} onClick={() => beginEntry(territory.id, "facilities", item)}>Einrichtung bearbeiten</button></div>}
              </li>)}</ul></details>}
              {territory.observations.length > 0 && <details><summary>Sichtungen</summary><ul>{territory.observations.map(item => <li key={item.id} style={{ marginBottom: 12 }}>{item.species} · Anzahl {item.count} · {new Date(item.observedAt).toLocaleString("de-CH")}{item.note ? ` · ${item.note}` : ""}
                {["owner", "editor"].includes(team.role) && <div><button type="button" style={buttonStyle} disabled={busy} onClick={() => beginEntry(territory.id, "observations", item)}>Sichtung bearbeiten</button></div>}
              </li>)}</ul></details>}
              <div style={{ ...rowStyle, marginTop: 12 }}><button type="button" style={buttonStyle} disabled={busy || (!territory.boundary && !territory.facilities.length && !territory.observations.length)} onClick={() => {
                if (!current(origin) || busyRef.current) return;
                try { downloadRevierFile(exportRevierKml(territory), `jagdlatein-gruppe-${territory.id}.kml`); } catch (failure) { setError(failure.message); }
              }}>Google-Earth-Datei</button></div>
              {territory.plans?.length > 0 && <p>Die Google-Earth-Datei enthält Fläche, Einrichtungen und Sichtungen. Einsatzpläne werden darin nicht übertragen und bleiben im Gruppenrevier erhalten.</p>}
              {["owner", "editor"].includes(team.role) && <>
                <div style={rowStyle}><button type="button" style={buttonStyle} disabled={busy} onClick={() => beginEntry(territory.id, "facilities")}>Einrichtung ergänzen</button><button type="button" style={buttonStyle} disabled={busy} onClick={() => beginEntry(territory.id, "observations")}>Sichtung ergänzen</button></div>
                {entry?.territoryId === territory.id && entry.origin === origin && <form onSubmit={event => { event.preventDefault(); saveEntry(); }}>
                  <h4>{entry.collection === "facilities" ? "Einrichtung" : "Sichtung"} {entry.id ? "bearbeiten" : "ergänzen"}</h4>
                  {entry.collection === "facilities" ? <>
                    <label style={fieldStyle}>Name<input style={inputStyle} value={entry.name} maxLength={80} required disabled={busy} onChange={event => changeEntry("name", event.target.value)} /></label>
                    <label style={fieldStyle}>Symbol<select style={inputStyle} value={entry.type} disabled={busy} onChange={event => changeEntry("type", event.target.value)}>{REVIER_FACILITY_TYPES.map(({ id: type, label: title }) => <option key={type} value={type}>{facilitySymbols[type]} {title}</option>)}</select></label>
                  </> : <>
                    <label style={fieldStyle}>Wildart<input style={inputStyle} value={entry.species} maxLength={80} required disabled={busy} onChange={event => changeEntry("species", event.target.value)} /></label>
                    <label style={fieldStyle}>Anzahl<input style={inputStyle} type="number" min="1" max="10000" step="1" value={entry.count} required disabled={busy} onChange={event => changeEntry("count", event.target.value)} /></label>
                    <label style={fieldStyle}>Zeitpunkt (deine Ortszeit)<input style={inputStyle} type="datetime-local" step="1" value={entry.observedAt} required disabled={busy} onChange={event => changeEntry("observedAt", event.target.value)} /></label>
                  </>}
                  <label style={fieldStyle}>Längengrad<input style={inputStyle} type="number" min="-180" max="180" step="any" value={entry.longitude} required disabled={busy} onChange={event => changeEntry("longitude", event.target.value)} /></label>
                  <label style={fieldStyle}>Breitengrad<input style={inputStyle} type="number" min="-90" max="90" step="any" value={entry.latitude} required disabled={busy} onChange={event => changeEntry("latitude", event.target.value)} /></label>
                  <label style={fieldStyle}>Kommentar<textarea style={inputStyle} value={entry.note} maxLength={280} disabled={busy} onChange={event => changeEntry("note", event.target.value)} /></label>
                  <div style={rowStyle}><button type="submit" style={buttonStyle} disabled={busy}>Eintrag speichern</button><button type="button" style={buttonStyle} disabled={busy} onClick={() => { if (current(origin) && !busyRef.current && entrySession.current === entry.session) { entrySession.current = null; setEntry(null); } }}>Schliessen</button></div>
                  {entry.id && <><label><input type="checkbox" checked={entry.confirmDelete} disabled={busy} onChange={event => changeEntry("confirmDelete", event.target.checked)} /> Diesen gemeinsamen Eintrag löschen</label><div style={{ marginBlock: 12 }}><button type="button" style={buttonStyle} disabled={busy || !entry.confirmDelete} onClick={() => saveEntry(true)}>Löschen bestätigen</button></div></>}
                </form>}
                <label style={fieldStyle}>KML-Datei prüfen<input style={inputStyle} type="file" accept=".kml,application/vnd.google-earth.kml+xml" disabled={busy} onChange={event => importSharedKml(event, territory.id)} /><small>Die Auswahl zeigt zuerst eine Vorschau. Eine Übernahme ersetzt nur Fläche, Einrichtungen und Sichtungen dieses Gruppenreviers.</small></label>
                {importPreview?.territoryId === territory.id && importPreview.origin === origin && <div role="region" aria-label="KML-Importvorschau">
                  <p><strong>Geprüfte Importvorschau</strong>: {importPreview.imported.boundary ? "eine Grenzfläche" : "keine neue Fläche"}, {importPreview.imported.facilities.length} Einrichtungen, {importPreview.imported.observations.length} Sichtungen.</p>
                  <RevierBoundaryNotice source={importPreview.imported.boundarySource} />
                  <p>Bei Übernahme werden Einrichtungen und Sichtungen dieses Gruppenreviers ersetzt. Die Grenze wird nur ersetzt, wenn die Datei eine Fläche enthält. Private Reviere und andere Gruppenreviere bleiben erhalten.</p>
                  <div style={rowStyle}><button type="button" style={buttonStyle} disabled={busy} onClick={() => {
                    if (!current(origin) || busyRef.current || importPreview.origin !== origin || importPreview.ticket !== fileJob.current) return;
                    try {
                      const settings = { ...team.settings, territories: team.settings.territories.map(item => item.id === territory.id ? { ...item, ...importPreview.imported, ...mergeRevierBoundary(item, importPreview.imported) } : item) };
                      act("save_settings", { settings });
                    } catch (failure) { if (current(origin)) setError(failure.message); }
                  }}>Import ausdrücklich übernehmen</button><button type="button" style={buttonStyle} disabled={busy} onClick={() => {
                    if (current(origin) && !busyRef.current && importPreview.origin === origin && importPreview.ticket === fileJob.current) { ++fileJob.current; setImportPreview(null); }
                  }}>Import verwerfen</button></div>
                </div>}
              </>}
            </div>;
          })}
          {["owner", "editor"].includes(team.role) && personalSettings && <div>
            <label style={fieldStyle}>Privates Revier zum Teilen<select style={inputStyle} value={shareId} disabled={busy} onChange={event => { if (!current(origin) || busyRef.current) return; shareChoice.current = { id: event.target.value, confirmed: false, source: personalSettings }; change(setShareId, event.target.value); change(setShareConfirmed, false); }}><option value="">Revier auswählen</option>{personalSettings.territories.map(item => <option key={item.id} value={item.id}>{revierChoiceLabel(item, personalSettings.territories)}</option>)}</select></label>
            {selectedShare && !previousShare && team.settings.territories.length < 10 && !team.settings.territories.some(item => sameRegionName(item, selectedShare)) && <>
              <button type="button" style={buttonStyle} disabled={busy || consent} onClick={() => {
                if (!current(origin) || busyRef.current || personal.current !== personalSettings ||
                    shareChoice.current.id !== shareId || shareChoice.current.source !== personalSettings || shareChoice.current.confirmed) return;
                const { name, country, region } = selectedShare;
                const id = globalThis.crypto?.randomUUID?.();
                const area = { id, name, country, region, boundary: null, observations: [], facilities: [] };
                const settings = sharedRevierSettings({ ...team.settings, activeId: team.settings.activeId || id, territories: [...team.settings.territories, area] });
                if (settings) act("save_settings", { settings });
                else setError("Das Gruppenrevier konnte nicht angelegt werden.");
              }}>Nur Name und Region teilen</button>
              <p>{revierChoiceLabel(selectedShare, personalSettings.territories)} · {selectedShare.country} / {selectedShare.region} für «{team.name}». Die Gruppe kann Termine und Aufgaben anlegen. Karte und private Einträge bleiben bei dir.</p>
            </>}
            <label style={{ display: "flex", gap: 10, alignItems: "start", marginBlock: 14 }}><input type="checkbox" checked={consent} disabled={busy || !selectedShare} onChange={event => { if (!current(origin) || busyRef.current || shareChoice.current.id !== shareId) return; shareChoice.current.source = personalSettings; shareChoice.current.confirmed = event.target.checked; change(setShareConfirmed, event.target.checked); }} />Das ausgewählte Revier einschliesslich Einrichtungen, Sichtungen, Notizen und gespeicherten Einsatzplänen mit allen Gruppenmitgliedern teilen. Private Kontrolldaten bleiben bei dir. Die Standliste mit den zugeteilten Punkten bleibt privat. Freitexte aus dem Termin werden mitgeteilt. Eine vorhandene Kopie samt Gruppenterminen und Aufgaben wird ersetzt. Andere Gruppenreviere bleiben erhalten.</label>
            {previousShare?.plans?.length > 0 && <p role="status">Beim vollständigen Teilen ersetzt du auch die Termine und Aufgaben von «{previousShare.name}» in dieser Gruppe.</p>}
            <button type="button" style={buttonStyle} disabled={busy || !consent || !selectedShare} onClick={() => {
              if (!current(origin) || busyRef.current || !consent || personal.current !== personalSettings || shareChoice.current.source !== personalSettings || shareChoice.current.id !== shareId || !shareChoice.current.confirmed) return;
              const selected = { ...selectedShare, facilities: selectedShare.facilities.map(({ id, name, type, position, note }) => ({ id, name, type, position, note })) };
              const territories = team.settings.territories.some(item => item.id === selected.id) ? team.settings.territories.map(item => item.id === selected.id ? selected : item) : [...team.settings.territories, selected];
              const settings = sharedRevierSettings({ ...team.settings, territories, activeId: team.settings.activeId || selected.id });
              if (settings) act("save_settings", { settings }); else setError("Deine persönliche Revierauswahl ist noch nicht vollständig geladen.");
            }}>Ausgewähltes Revier teilen</button>
            <p>Persönliche Benachrichtigungseinstellungen werden nicht übernommen.</p>
          </div>}
        </div>
        <div><h3>Mitglieder</h3><ul>{team.members.map(member => <li key={member.id} style={{ marginBottom: 14 }}>
          <strong>{member.displayName}</strong> · {roleNames[member.role]}{member.isSelf ? " · Du" : ""}
          {team.role === "owner" && member.role !== "owner" && <div style={{ ...rowStyle, marginTop: 8 }}>
            <button type="button" style={buttonStyle} disabled={busy} onClick={() => act("set_role", { memberId: member.id, role: member.role === "editor" ? "viewer" : "editor" })}>{member.role === "editor" ? "Auf Lesen setzen" : "Bearbeiten erlauben"}</button>
            <button type="button" style={buttonStyle} disabled={busy} onClick={() => act("remove_member", { memberId: member.id })}>Aus Gruppe entfernen</button>
          </div>}
        </li>)}</ul></div>
        {team.role === "owner" && <div>
          <h3>Mitpächter einladen</h3>
          <label style={fieldStyle}>Rolle<select style={inputStyle} value={inviteRole} disabled={busy} onChange={event => { if (!current(origin) || busyRef.current) return; inviteChoice.current = event.target.value; change(setInviteRole, event.target.value); }}><option value="viewer">Lesen</option><option value="editor">Bearbeiten</option></select></label>
          <button type="button" style={buttonStyle} disabled={busy} onClick={() => { if (inviteChoice.current === inviteRole) act("invite", { role: inviteRole }); }}>Einladungslink erstellen</button>
          <p>Du teilst den Link selbst. Es wird keine Nachricht versendet. Wer den Link besitzt, kann ihn einmal mit einem eigenen angemeldeten Konto einlösen.</p>
          {invitationLink && <label style={fieldStyle}>Privater Einladungslink<input style={inputStyle} value={invitationLink} readOnly onFocus={event => { if (current(origin)) event.target.select(); }} /><small>Diesen Link nur an die vorgesehene Person weitergeben.</small></label>}
          {team.invites.some(item => item.status === "open") && <ul>{team.invites.filter(item => item.status === "open").map(item => <li key={item.id} style={{ marginBottom: 12 }}>{roleNames[item.role]} · gültig bis {new Date(item.expiresAt).toLocaleDateString("de-CH")} <button type="button" disabled={busy} style={buttonStyle} onClick={() => act("revoke_invite", { inviteId: item.id })}>Einladung widerrufen</button></li>)}</ul>}
          <details><summary>Gruppe löschen</summary><p>Entfernt die gemeinsame Revierkopie und sämtliche Gruppenmitgliedschaften. Private Reviere und Abos bleiben erhalten.</p><label><input type="checkbox" checked={deleteConfirmed} disabled={busy} onChange={event => { if (!current(origin) || busyRef.current) return; deletionChoice.current = event.target.checked; change(setDeleteConfirmed, event.target.checked); }} /> Gruppe dauerhaft löschen</label><div style={{ marginTop: 12 }}><button type="button" style={buttonStyle} disabled={busy || !deleteConfirmed} onClick={() => { if (deleteConfirmed && deletionChoice.current) act("delete"); }}>Gruppe löschen</button></div></details>
        </div>}
        {team.role !== "owner" && <button type="button" style={buttonStyle} disabled={busy} onClick={() => act("leave")}>Gruppe verlassen</button>}
      </>}
    </>}
    <p style={{ color: "#665f51" }}>{REVIER_TEAM_PRICING.message}</p>
  </section>;
}

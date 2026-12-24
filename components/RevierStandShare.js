import { useEffect, useRef, useState } from "react";
import { normalizeRevierPlan } from "../lib/revier-planning";
import { createStandLink } from "../lib/revier-stand-link";
import { createStandPdf } from "../lib/revier-stand-pdf";
import styles from "../styles/RevierStands.module.css";

function download(file) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(file);
  try {
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

// Keep the second tap on an already prepared result. Web Share and clipboard
// access can lose their user gesture if they have to wait for PDF generation.
export default function RevierStandShare({ draft, territory, active, isCurrent }) {
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");
  const latest = useRef(null), job = useRef(null), mounted = useRef(false);
  if (latest.current?.draft !== draft || latest.current?.active !== active || latest.current?.territory !== territory) {
    latest.current = { draft, active, territory };
  }
  const origin = latest.current;
  const current = () => mounted.current && latest.current === origin && isCurrent();
  const output = result?.origin === origin ? result : null;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; job.current = null; };
  }, []);
  useEffect(() => {
    if (result && result.origin !== origin) { setResult(null); setNotice(""); }
  }, [origin, result]);

  async function prepare(kind) {
    if (!current() || output?.pending || (kind !== "all" && !active?.point)) return;
    const token = {};
    job.current = token;
    const valid = () => current() && job.current === token;
    setNotice(""); setResult({ origin, token, pending: true });
    try {
      const plan = normalizeRevierPlan(draft, territory.id);
      if (kind === "link") {
        const url = await createStandLink(plan, territory.id, active.id);
        if (valid()) setResult({ origin, token, url, canShare: typeof navigator.share === "function" });
      } else {
        const all = kind === "all";
        const blob = await createStandPdf({ plan, territory, standId: all ? null : active.id, isCurrent: valid });
        if (!valid()) return;
        const file = new File([blob], all ? "Jagdlatein-Standliste.pdf" : `Jagdlatein-Stand-${active.number}.pdf`, { type: "application/pdf" });
        let canShare = false;
        try { canShare = !!navigator.share && navigator.canShare?.({ files: [file] }) === true; } catch {}
        setResult({ origin, token, file, all, canShare });
      }
    } catch (error) {
      if (valid()) setResult({ origin, token, error: error.message || "Erstellen fehlgeschlagen." });
    } finally {
      if (mounted.current && job.current === token && !valid()) {
        job.current = null;
        setResult(null);
      }
    }
  }
  async function deliver(action) {
    if (!current() || !output || output.token !== job.current) return;
    const valid = () => current() && output.token === job.current;
    try {
      if (action === "share") await navigator.share(output.url ? { url: output.url } : { files: [output.file] });
      if (action === "copy") await navigator.clipboard.writeText(output.url);
      if (action === "download") download(output.file);
      if (valid()) setNotice(action === "copy" ? "Link kopiert." : action === "download" ? "PDF zum Speichern geöffnet." : "");
    } catch (error) {
      if (valid()) setNotice(error.name === "AbortError" ? "Teilen abgebrochen." : output.url ? "Bitte den Link im Feld markieren und kopieren." : "Bitte versuche es im Webbrowser.");
    }
  }
  const following = output?.file || output?.url;
  const close = () => { if (current() && job.current === output?.token) { job.current = null; setResult(null); setNotice(""); } };
  return <div className={styles.share}>
    <h4>Weitergeben</h4>
    {active?.point && <>
      <p>Für <strong>{active.name} · Nr. {active.number}</strong> mit Stand, Termin, Treffpunkt und Kontakt.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={!!output?.pending} onClick={() => prepare("link")}>Link erstellen</button>
        <button type="button" disabled={!!output?.pending} onClick={() => prepare("single")}>Einzel-PDF</button>
      </div>
    </>}
    <button type="button" className={styles.quiet} disabled={!!output?.pending} onClick={() => prepare("all")}>Gesamt-PDF für die Jagdleitung</button>
    {output && <div className={styles.output} aria-live="polite">
      {output.pending && <span>Wird vorbereitet …</span>}
      {output.error && <span role="alert">{output.error}</span>}
      {following && <>
        <strong>{output.all ? "Gesamte Standliste mit allen Namen und Punkten" : `Nr. ${active.number} · ${active.name}`}</strong>
        <p>{output.url ? "Jeder mit dem Link kann diese Einzelkarte ohne Anmeldung öffnen. Der Link ist nicht widerrufbar. Nur an die vorgesehene Person senden." : "Enthält persönliche Daten. Bitte vertraulich behandeln."} Bei Änderungen neu teilen.</p>
        {output.url && <input readOnly value={output.url} aria-label="Persönlicher Standlink" onFocus={event => event.target.select()} />}
        <div className={styles.actions}>
          {output.canShare && <button type="button" className={styles.primary} onClick={() => deliver("share")}>{output.url ? "Link teilen" : "PDF teilen"}</button>}
          {output.url ? <button type="button" onClick={() => deliver("copy")}>Link kopieren</button> :
            <button type="button" onClick={() => deliver("download")}>PDF speichern</button>}
        </div>
        {notice && <p>{notice}</p>}
      </>}
      <button type="button" className={styles.quiet} onClick={close}>Schliessen</button>
    </div>}
  </div>;
}

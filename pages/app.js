import { useState } from "react";
import AppStoreLinks from "../components/AppStoreLinks";
import Seo from "../components/Seo";
import { siteBranding } from "../lib/brand-config";
import styles from "../styles/AppDownload.module.css";

const address = siteBranding.site + "/app";

function ShareLink() {
  const [result, setResult] = useState("");
  async function share() {
    setResult("");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Jagdlatein", url: address });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(address);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }

  return <div className={styles.share}>
    <button type="button" onClick={share}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V3m-4.5 4.5L12 3l4.5 4.5M6 11H4v10h16V11h-2" />
      </svg>
      <span aria-live="polite">{result === "copied" ? "Link kopiert" : "Teilen"}</span>
    </button>
    {result === "manual" && <p role="status">Kopiere diesen Link. <span>{address}</span></p>}
  </div>;
}

export default function AppDownload() {
  return <>
    <Seo title="Jagdlatein – App für iPhone, iPad und Android"
      description="Entdecke Jagdlatein für Jagdprüfung und Revier. Direkt zum App Store, zu Google Play oder in den Browser. Hier findest du auch die Abo-Preise."
      url={address} />
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="app-title">
        <div className={styles.scene}>
          <img src="/wildkunde/nachweise-2026/hirsch.jpg" alt="Rothirsch im Wald" width="1280" height="853" fetchPriority="high" />
        </div>
        <div className={styles.wrap}>
          <header className={styles.top}>
            <a className={styles.brand} href="/" aria-label="Jagdlatein – Startseite">
              <img src={siteBranding.icon192} width="48" height="48" alt="" />
              Jagdlatein
            </a>
            <ShareLink />
          </header>
          <div className={styles.intro}>
            <h1 id="app-title">Jagdwissen für <em>unterwegs.</em></h1>
            <p><strong>Jagdprüfung</strong> · Übe mit Tierstimmen, Lernkarten und Quizfragen für Deutschland, Österreich und die Schweiz.</p>
            <p><strong>Mein Revier</strong> · Markiere Hochsitze und Sichtungen auf deiner Karte.</p>
            <AppStoreLinks />
            <a className={styles.web} href="https://www.jagdlatein.de/" rel="noreferrer">
              www.jagdlatein.de
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 14 14 4M4.5 4H14v9.5" /></svg>
            </a>
          </div>
        </div>
      </section>
      <div className={styles.wrap}>
        <section className={styles.costs} aria-labelledby="app-costs">
          <div className={styles.explanation}>
            <h2 id="app-costs">Was kostet Jagdlatein?</h2>
            <p>Download und Konto sind kostenlos. Für alle Lerninhalte brauchst du einen aktiven Zugang. Dein Abo gilt auf allen Geräten mit demselben Jagdlatein-Konto.</p>
          </div>
          <div className={styles.plan}>
            <h3>Neues Lernabo pro Monat</h3>
            <dl>
              <div><dt>Android und Web</dt><dd>10 €</dd></div>
              <div><dt>iPhone und iPad</dt><dd><span>CHF 10 <small>(CH)</small></span> <span>10 € <small>(DE, AT)</small></span></dd></div>
            </dl>
            <p>Den genauen Preis siehst du vor dem Kauf. Dein Abo verlängert sich automatisch um jeweils einen Monat, bis du es bei PayPal oder Apple kündigst. <a href="/hilfe#abo">Mehr zum Abo</a></p>
          </div>
          <figure className={styles.qr}>
            <img src="/stores/jagdlatein-qr.svg" alt="QR-Code für jagdlatein.de/app" width="111" height="111" />
            <figcaption>Mit dem Handy scannen</figcaption>
          </figure>
        </section>
        <footer className={styles.foot}>
          <nav aria-label="Informationen">
            <a href="/hilfe">Hilfe</a>
            <a href="/impressum">Impressum</a>
            <a href="/datenschutz">Datenschutz</a>
          </nav>
          <small>Foto von <a href="https://commons.wikimedia.org/wiki/File:Cervus_elaphus_Luc_Viatour_6.jpg" rel="noreferrer">Luc Viatour</a> (Ausschnitt) · <a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noreferrer">CC BY-SA 3.0</a></small>
        </footer>
      </div>
    </main>
  </>;
}

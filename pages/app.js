import { useEffect, useState } from "react";
import Seo from "../components/Seo";
import { siteBranding } from "../lib/brand-config";
import styles from "../styles/AppDownload.module.css";

const address = siteBranding.site + "/app";
const apple = "https://apps.apple.com";
const google = "https://play.google.com/store/apps/details?id=de.jagdlatein.app&hl=de";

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
    {result === "manual" && <p role="status">Zum Kopieren gedrückt halten <span>{address}</span></p>}
  </div>;
}

export default function AppDownload() {
  // Keep both store links usable in the HTML, including social in-app browsers.
  const [country, setCountry] = useState("de");
  useEffect(() => {
    const locale = navigator.language?.split("-").pop()?.toLowerCase();
    if (locale === "ch" || locale === "at") setCountry(locale);
  }, []);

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
            <p>Übe mit Tierstimmen, Lernkarten und Quizfragen für die Jagdprüfung in Deutschland, Österreich und der Schweiz. In «Mein Revier» markierst du Hochsitze und Sichtungen auf deiner Karte.</p>
            <nav className={styles.stores} aria-label="App kostenlos herunterladen">
              <a href={apple + "/" + country + "/app/jagdlatein/id6819820561"} rel="noreferrer">
                <img src="/stores/app-store-de.svg" width="120" height="40" alt="Im App Store laden" />
                <span>iPhone und iPad</span>
              </a>
              <a href={google} rel="noreferrer">
                <img src="/stores/google-play-de.png" width="646" height="250" alt="Jetzt bei Google Play" />
                <span>Android</span>
              </a>
            </nav>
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

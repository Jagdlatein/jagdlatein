import { useRef, useEffect, useState } from "react";
import AppStoreLinks from "../components/AppStoreLinks";
import Seo from "../components/Seo";
import { siteBranding } from "../lib/brand-config";
import styles from "../styles/AppDownload.module.css";

const address = siteBranding.site + "/app";

const previewImages = [
  ["wild", "Wildkunde", "Alpensteinbock im Schnee mit der typischen Hornform im Artenporträt"],
  ["revier", "Mein Revier", "Beispielrevier auf dem Luftbild mit Hochsitz, Wildkamera und drei Sichtungen"],
  ["karte", "Lernkarten", "Bildfrage zur Wildart mit dem Foto eines Rothirschs"],
  ["quiz", "Quiz", "Quizfrage aus der Kategorie Rotwild mit vier Antwortmöglichkeiten"],
  ["wildjahr", "Wildjahr", "Feldhase im April mit Monatsregler für den Jahresverlauf"],
  ["pflanze", "Pflanzenatlas", "Stieleiche im Sommer mit Blättern und Eicheln"],
];

function AppPreview() {
  const strip = useRef(null);
  const [edges, setEdges] = useState({ first: true, last: false });
  useEffect(() => {
    const row = strip.current;
    const update = () => {
      const { scrollWidth, clientWidth, scrollLeft } = row;
      const first = scrollLeft <= 1;
      const last = clientWidth > 0 && scrollWidth - clientWidth - scrollLeft <= 1;
      setEdges(old => first === old.first && last === old.last ? old : { first, last });
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function move(step) {
    const row = strip.current;
    const items = Array.from(row.children);
    const nearest = items.reduce((best, item) =>
      Math.abs(item.offsetLeft - row.scrollLeft) < Math.abs(best.offsetLeft - row.scrollLeft) ? item : best
    );
    const next = items[items.indexOf(nearest) + step];
    if (next) row.scrollTo({ left: next.offsetLeft });
  }

  return (
    <section id="vorschau" className={styles.preview} aria-labelledby="preview-title">
      <div className={styles.previewTop}>
        <h2 id="preview-title">Ein Blick in die App</h2>
        <div className={styles.arrows}>
          <button type="button" aria-controls="app-bilder" aria-label="Vorheriges Bild"
            aria-disabled={edges.first} onClick={() => !edges.first && move(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          </button>
          <button type="button" aria-controls="app-bilder" aria-label="Nächstes Bild"
            aria-disabled={edges.last} onClick={() => !edges.last && move(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
          </button>
        </div>
      </div>
      <div id="app-bilder" className={styles.strip} ref={strip} role="group" aria-label="App-Bilder" tabIndex={0}>
        {previewImages.map(([key, label, description], index) => (
          <figure key={key} aria-label={`${index + 1} von ${previewImages.length} · ${label}`}>
            <img src={`/stores/preview-2026-12/${key}.webp`} width="720" height="1280"
              loading="lazy" alt={description} />
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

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
              Jagdlatein
            </a>
            <ShareLink />
          </header>
          <div className={styles.intro}>
            <h1 id="app-title">Jagdwissen für <em>unterwegs.</em></h1>
            <p><strong>Jagdprüfung</strong> · Übe mit Tierstimmen, Lernkarten und Quizfragen für Deutschland, Österreich und die Schweiz.</p>
            <p><strong>Mein Revier</strong> · Markiere Hochsitze und Sichtungen auf deiner Karte.</p>
            <AppStoreLinks />
            <div className={styles.links}>
              <a href="#vorschau">App-Vorschau</a>
              <a href="#app-costs">Preise</a>
              <a className={styles.web} href="https://www.jagdlatein.de/" rel="noreferrer">
                www.jagdlatein.de
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 14 14 4M4.5 4H14v9.5" /></svg>
              </a>
            </div>
          </div>
        </div>
      </section>
      <div className={styles.wrap}>
        <AppPreview />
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
          <details id="bildnachweise">
            <summary>Bildnachweise</summary>
            <ul>
              <li>Rothirsch · Foto von <a href="https://commons.wikimedia.org/wiki/File:Cervus_elaphus_Luc_Viatour_6.jpg" rel="noreferrer">Luc Viatour</a> (Ausschnitt) · <a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noreferrer">CC BY-SA 3.0</a></li>
              <li>Steinwild · <a href="https://commons.wikimedia.org/wiki/File:003_Wild_Alpine_Ibex_Sunset_Creux_du_Van_Mont_Racine_Photo_by_Giles_Laurent.jpg" rel="noreferrer">Giles Laurent</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">CC BY-SA 4.0</a></li>
              <li>Feldhase · <a href="https://commons.wikimedia.org/wiki/File:Lepus_EM115247_(27783674376).jpg" rel="noreferrer">Bengt Nyman</a> · <a href="https://creativecommons.org/licenses/by/2.0/" rel="noreferrer">CC BY 2.0</a></li>
              <li>Stieleiche · <a href="https://commons.wikimedia.org/wiki/File:20180703Quercus_robur2.jpg" rel="noreferrer">AnRo0002</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/" rel="noreferrer">CC0</a></li>
              <li>Luftbild · <a href="https://www.swisstopo.admin.ch/de/orthobilder-swissimage-10-cm" rel="noreferrer">SWISSIMAGE ©swisstopo</a>. Reviergrenze und Einträge sind fiktive Beispiele.</li>
            </ul>
            Die Fotos in der Vorschau sind für die App verkleinert und teilweise im Ausschnitt zu sehen.
          </details>
        </footer>
      </div>
    </main>
  </>;
}

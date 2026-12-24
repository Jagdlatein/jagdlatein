import { useRef, useEffect, useState } from "react";
import SocialProfiles from "../components/SocialProfiles";
import AppIcon from "../components/AppIcon";
import AppStoreLinks from "../components/AppStoreLinks";
import Seo from "../components/Seo";
import { siteBranding } from "../lib/brand-config";
import styles from "../styles/AppDownload.module.css";

const address = siteBranding.site + "/app";

// The web checkout rechecks the offer after login, before PayPal can start a subscription.
const webTrial = /^P-[A-Z0-9]{6,64}$/.test((process.env.NEXT_PUBLIC_PAYPAL_TRIAL_PLAN_ID || "").trim());

const previewImages = [
  ["wild", "Wildkunde", "Alpensteinbock im Schnee mit der typischen Hornform im Artenporträt",
    "Präge dir mit echten Tierfotos ein, woran du die Wildarten erkennst."],
  ["revier", "Mein Revier", "Beispielrevier auf dem Luftbild mit Hochsitz, Wildkamera und drei Sichtungen",
    "Setze Hochsitze, Kameras und Sichtungen direkt auf die Karte. Prüfe Wind und Wetter für dein Revier."],
  ["quiz", "Quiz", "Quizfrage zum Rotwild mit vier Antwortmöglichkeiten",
    "Wähle eine von vier Antworten. Lies danach in Ruhe nach, warum sie stimmt oder wo du dich geirrt hast."],
  ["karte", "Lernkarten", "Bildfrage zur Wildart mit dem Foto eines Rothirschs",
    "Teste dich mit Bildfragen und wiederhole die Karten, die dir noch Mühe machen."],
  ["lernen", "Lernbereiche", "Lernthemen mit Symbolen für Wildkunde und die zugehörigen Unterkategorien",
    "Springe direkt in dein Thema. Höre Tierstimmen, schau dir Lernvideos an oder vertiefe das Jagdrecht deiner Region."],
  ["wildjahr", "Wildjahr", "Feldhase im April mit Monatsregler für den Jahresverlauf",
    "Ziehe den Regler durch das Jahr und vergleiche Fell, Nahrung und Verhalten im Lauf der Jahreszeiten."],
  ["pflanze", "Pflanzenatlas", "Stieleiche mit Blättern und Eicheln",
    "Vergleiche Blätter und Früchte im Detail, um ähnliche Arten auseinanderzuhalten."],
  ["themen", "Themenwahl", "Direkte Lernkartenauswahl mit Schalenwild und Federwild",
    "Heute Schalenwild, morgen Federwild. Wähle im Quiz und bei den Lernkarten genau den Bereich, den du üben willst."],
];

// Keep the offer on the same origin and show its terms from the top after
// sign-in. A payment anchor could scroll past those terms on small screens.
const webOfferHref = webTrial ? "/login?next=%2Fpreise" : "/preise";
const appleOfferHref = "/login?next=%2Fkonto%23abo-und-zugang";

function WebOffer({ appleApp, href }) {
  return <div className={styles.offer}>
    <a href={href} aria-describedby="offer-detail">
      {appleApp ? "Zum Jagdlatein-Konto" : webTrial ? "3 Tage kostenlos testen" : "Zum Lernabo"}
      <AppIcon name="arrow-right" size={22} />
    </a>
    <p id="offer-detail">{appleApp
      ? "Melde dich an oder erstelle dein Konto. Preis und eine mögliche Probezeit siehst du vor der Bestätigung bei Apple."
      : webTrial
      ? "Webabo über PayPal, sofern dir die Probezeit angeboten wird. Danach automatisch 10 € pro Monat. Vor Ablauf bei PayPal kündbar."
      : "Webabo über PayPal für 10 € pro Monat. Automatische Verlängerung, jederzeit kündbar."}</p>
  </div>;
}

// One public example from the existing photo deck. No account or progress writes.
const exampleAnswers = ["Alpensteinbock", "Reh", "Gämse", "Europäischer Mufflon"];

function PhotoChallenge() {
  const [answer, setAnswer] = useState(null);
  const [failed, setFailed] = useState(false);
  return <section className={styles.challenge} aria-labelledby="photo-challenge">
    <img src="/wildkunde/nachweise-2026/gamswild.jpg" loading="lazy" width="1280" height="853"
      alt="Braunes Wildtier mit dunklem Augenstreifen und schmalen, an den Spitzen gebogenen Hörnern"
      onError={() => setFailed(true)} />
    <div>
      <span className={styles.eyebrow}><AppIcon name="camera" size={20} /> Lernkarte zum Ausprobieren</span>
      <h2 id="photo-challenge">Welche Wildart zeigt dieses Foto?</h2>
      {failed ? <p role="alert">Das Foto konnte nicht geladen werden.</p> : <>
        <div className={styles.answers} role="group" aria-labelledby="photo-challenge">
          {exampleAnswers.map((name, i) => <button type="button" key={name}
            aria-pressed={answer === name} onClick={() => setAnswer(name)}
            data-correct={answer && name === "Gämse" ? "true" : undefined}>
            <span aria-hidden="true">{answer && name === "Gämse" ? "✓" : "ABCD"[i]}</span>{name}
          </button>)}
        </div>
        <p aria-live="polite">{answer
          ? answer === "Gämse" ? "Richtig! Das ist eine Gämse." : "Das ist eine Gämse. Schau dir die gebogenen Hornspitzen an."
          : "Tippe auf deine Antwort. Du brauchst dafür kein Konto."}</p>
      </>}
    </div>
  </section>;
}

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
        <h2 id="preview-title">Jagdlatein in Bildern</h2>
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
        {previewImages.map(([key, label, description, benefit], index) => (
          <figure key={key} aria-label={`${index + 1} von ${previewImages.length} · ${label}`}>
            <img src={`/stores/preview-2026-12/${key}.webp`} width="720" height="1280"
              loading="lazy" alt={description} />
            <figcaption><strong>{label}</strong>{benefit}</figcaption>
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
  const [appleApp, setAppleApp] = useState(false);
  useEffect(() => {
    // The iOS wrapper intercepts /preise for StoreKit. Continue on the
    // account screen there, so closing the purchase sheet has a real page.
    setAppleApp(window.jagdlateinPhotoCapture === true);
  }, []);
  const offerHref = appleApp ? appleOfferHref : webOfferHref;
  return <>
    <Seo title="Jagdlatein – App für iPhone, iPad und Android"
      description="Entdecke Jagdlatein für die Jagdprüfung in der Schweiz, Österreich und Deutschland. Probiere eine Bildfrage aus und lade die App für Android, iPhone oder iPad."
      url={address} />
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="app-title">
        <div className={styles.scene}>
          <img src="/wildkunde/nachweise-2026/hirsch.jpg" alt="Rothirsch im Wald" width="1280" height="853" fetchPriority="high" />
        </div>
        <div className={styles.wrap}>
          <header className={styles.top}>
            <a className={styles.brand} href="/" aria-label="Jagdlatein – Startseite">
              <img src={siteBranding.icon192} width="60" height="60" alt="" />
              Jagdlatein
            </a>
            <ShareLink />
            <nav aria-label="Jagdlatein folgen" className={styles.social}>
              <SocialProfiles />
            </nav>
          </header>
          <div className={styles.intro}>
            <span className={styles.eyebrow}>Schweiz · Österreich · Deutschland</span>
            <h1 id="app-title">Für die Prüfung. <em>Für dein Revier.</em></h1>
            <p>Erkenne Wildarten, übe mit Lernkarten und Quizfragen und halte draussen deine Sichtungen auf der Karte fest.</p>
            <WebOffer appleApp={appleApp} href={offerHref} />
            <div id="download" className={styles.download}>
              <AppStoreLinks />
            </div>
            <div className={styles.links}>
              <a href="#vorschau">App-Vorschau</a>
              <a href="#app-costs">Preise</a>
              <a className={styles.web} href="https://www.jagdlatein.de/" rel="noreferrer">
                www.jagdlatein.de
                <AppIcon name="arrow-right" size={16} />
              </a>
            </div>
          </div>
        </div>
      </section>
      <div className={styles.wrap}>
        <section className={styles.features} aria-label="Das steckt in Jagdlatein">
          <div>
            <AppIcon name="book" size={30} />
            <h3>Deine Jagdprüfung</h3>
            <p>Wähle deinen Kanton oder dein Bundesland und finde das Jagdrecht deiner Region.</p>
          </div>
          <div>
            <AppIcon name="sound" size={30} />
            <h3>Wild am Ruf erkennen</h3>
            <p>Hör dir Tierstimmen an. Vergleiche die Rufe und schau dir die Tiere im Porträt an.</p>
          </div>
          <div>
            <AppIcon name="foldedMap" size={30} />
            <h3>Dein Tag im Revier</h3>
            <p>Sieh nach, wie der Wind steht. Trage deine Beobachtungen ein und plane die nächste Drückjagd mit deiner Gruppe.</p>
          </div>
        </section>
        <AppPreview />
        <PhotoChallenge />
        <section className={styles.costs} aria-labelledby="app-costs">
          <div className={styles.explanation}>
            <h2 id="app-costs">Was kostet Jagdlatein?</h2>
            <p>Download und Konto sind kostenlos. Für alle Lerninhalte brauchst du einen aktiven Zugang. Dein Abo gilt auf allen Geräten mit demselben Jagdlatein-Konto.</p>
            {!appleApp && webTrial && <p id="trial-terms"><strong>3 Tage kostenlos testen</strong> im Webabo. Melde dich an und prüfe, ob die Probezeit angezeigt wird. Sie beginnt erst mit deiner Bestätigung bei PayPal. Kündigst du dort vor Ablauf, endet der Testzugang ohne Kosten. Sonst zahlst du automatisch 10 € pro Monat.</p>}
            <a className={styles.priceLink} href={offerHref} aria-describedby={!appleApp && webTrial ? "trial-terms" : "offer-detail"}>
              {appleApp ? "Zum Jagdlatein-Konto" : webTrial ? "3 Tage kostenlos testen" : "Webabo ansehen"}
              <AppIcon name="arrow-right" size={18} />
            </a>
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
            <a href="#download">App herunterladen <AppIcon name="download" size={19} /></a>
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
              <li>Gämse · <a href="https://commons.wikimedia.org/wiki/File:064_Wild_Chamois_Parc_r%C3%A9gional_Chasseral_Photo_by_Giles_Laurent.jpg" rel="noreferrer">Giles Laurent</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">CC BY-SA 4.0</a></li>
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

import { useEffect, useState } from "react";
import styles from "../styles/AppStoreLinks.module.css";

export default function AppStoreLinks() {
  // Provide both destinations in the initial HTML, then localise the Apple storefront.
  const [country, setCountry] = useState("de");
  useEffect(() => {
    const locale = navigator.language?.split("-").pop()?.toLowerCase();
    if (locale === "ch" || locale === "at") setCountry(locale);
  }, []);

  return (
    <nav className={styles.stores} aria-label="App kostenlos herunterladen">
      <a href={`https://apps.apple.com/${country}/app/jagdlatein/id6819820561`} rel="noreferrer">
        <img src="/stores/app-store-de.svg" width="120" height="40" alt="Im App Store laden" />
        <span>iPhone und iPad</span>
      </a>
      <a href="https://play.google.com/store/apps/details?id=de.jagdlatein.app&hl=de" rel="noreferrer">
        <img src="/stores/google-play-de.png" width="646" height="250" alt="Jetzt bei Google Play" />
        <span>Android</span>
      </a>
    </nav>
  );
}

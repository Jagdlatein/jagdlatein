import Link from "next/link";
import { siteBranding } from "../lib/brand-config";
import AppIcon from "./AppIcon";
import styles from "../styles/AppHomeStart.module.css";

function MapSymbol() {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 72 64" width="72" height="64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <path d="m6 24 19-8 22 8 19-8v36l-19 7-22-8-19 8z" />
    <path d="M25 16v35m22-12v20" opacity=".62" />
    <path d="M13 46c7-16 16 4 29-10" stroke="#f5cb7d" strokeWidth="2.8" strokeDasharray="2 6" />
    <path d="M59 17c0 9-12 21-12 21S35 26 35 17a12 12 0 1 1 24 0Z" fill="#f5cb7d" stroke="#143f34" strokeWidth="3.5" />
    <circle cx="47" cy="17" r="4" fill="#143f34" stroke="none" />
  </svg>;
}

function BookSymbol() {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 72 64" width="72" height="64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <path d="M5 16v37q16-5 31 4 15-9 31-4V16" />
    <path d="M36 51q-11-8-25-7V9q14-1 25 7 11-8 25-7v35q-14-1-25 7Zm0-35v35" fill="#fff2cf" />
    <path d="M47 11v18l4-4 4 3V9.5" fill="#aa592e" stroke="#aa592e" strokeWidth="2" />
    <path d="M18 20q6 0 11 3m-11 5q6 0 11 3m-11 5q4 0 7 1" strokeWidth="2.3" />
  </svg>;
}

export default function AppHomeStart({ loggedIn }) {
  return <header className={styles.header}>
    <div className={styles.bar}>
      <h1><img src={siteBranding.icon192} alt="" width="44" height="44" />Jagdlatein</h1>
      <Link href={loggedIn ? "/konto" : "/login?next=/"} prefetch={false} className={styles.account}>
        <AppIcon name="account" size={20} />
        {loggedIn ? "Mein Konto" : "Anmelden"}
      </Link>
    </div>
    <nav className={styles.launch} aria-label="Schnellstart">
      <Link href="/mein-revier" prefetch={false} className={styles.revier} aria-label="Mein Revier öffnen">
        <MapSymbol />
        <strong>Mein Revier</strong>
      </Link>
      <Link href="/lernen" prefetch={false} className={styles.learn}>
        <BookSymbol />
        <strong>Lernen</strong>
      </Link>
    </nav>
  </header>;
}

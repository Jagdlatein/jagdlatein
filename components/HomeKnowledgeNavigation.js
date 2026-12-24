import Link from "next/link";
import AppIcon from "./AppIcon";
import LearningCategoryMenu from "./LearningCategoryMenu";
import styles from "../styles/HomeKnowledgeNavigation.module.css";

export const homeKnowledgeGroups = [
  { title: "Üben", links: [
    { href: "/lernen", title: "Lernbereich", text: "Alle Kurse und Kategorien", icon: "book" },
    { href: "/lernen/lernkarten", title: "Lernkarten", text: "Wiederholen und ausdrucken", icon: "book" },
    { href: "/quiz-app", title: "Quiz", text: "Wissen testen und Rangliste", icon: "quiz" },
    { href: "/lernen/pruefungsgespraech", title: "Mündliche Prüfung", text: "In eigenen Worten erklären", icon: "community" },
    { href: "/jagdpraxis", title: "Praxisübungen", text: "Fälle und Simulatoren", icon: "practice" },
  ] },
  { title: "Nachschlagen", links: [
    { href: "/wildkunde", title: "Wildarten", text: "Merkmale und Biologie", icon: "deer" },
    { href: "/lernen/tierstimmen", title: "Tierstimmen", text: "Echte Aufnahmen erkennen", icon: "sound" },
    { href: "/lernen/jagdhunde", title: "Jagdhunde", text: "Rassen, Aufgaben und Lernen", icon: "paw" },
    { href: "/glossar", title: "Jägersprache", text: "Fachbegriffe gezielt finden", icon: "glossary" },
    { href: "/lernen/videos", title: "Jagdvideos", text: "Originalaufnahmen mit Erklärungen", icon: "video" },
    { href: "/lernen/wissen-fuers-revier", title: "Wissen fürs Revier", text: "Forschung für die Praxis", icon: "tree" },
  ] },
  { title: "Austauschen", links: [
    { href: "/community", title: "Community", text: "Fragen in allen Wissensbereichen", icon: "community" },
    { href: "/news", title: "Jagd-News", text: "Wissenschaft, Ausrüstung und Natur", icon: "newspaper" },
  ] },
];

export default function HomeKnowledgeNavigation({ native = false } = {}) {
  const photoHelper = (
    <Link href="/fotohelfer" prefetch={false} className={styles.photoHelper}>
      <AppIcon name="camera" size={25} />
      <span><strong>Fotohelfer</strong><span className={styles.srOnly}>Bildvorschläge, passende Lernbereiche und Merkmalsvergleiche</span></span>
      {!native && <AppIcon name="arrow-right" size={18} />}
    </Link>
  );

  return <section className={native ? `${styles.section} ${styles.app}` : styles.section} aria-labelledby="home-knowledge-heading">
    <h2 id="home-knowledge-heading" className={native ? styles.srOnly : undefined}>Was möchtest du wissen?</h2>
    <form action="/lernen#lernen-suche" className={styles.search} role="search" aria-label="Jagdwissen durchsuchen">
      <label className={styles.searchField}>
        {!native && <AppIcon name="search" size={22} />}
        <span className={styles.srOnly}>Jagdwissen suchen</span>
        <input type="search" name="q" maxLength={160} placeholder={native ? "Wissen suchen" : "Wildart oder Thema"} enterKeyHint="search" />
      </label>
      <button type="submit">{native ? <><AppIcon name="search" size={22} /><span className={styles.srOnly}>Suchen</span></> : "Suchen"}</button>
    </form>
    {native ? photoHelper : <div className={styles.shortcuts}>
      <Link href="/mein-revier" prefetch={false} className={styles.revierEntry} aria-label="Mein Revier öffnen">
        <span className={styles.revierIcon}><AppIcon name="compass" size={32} /></span>
        <span className={styles.revierCopy}><span className={styles.srOnly}>Für deinen Revieralltag</span><strong>Mein Revier</strong><span className={styles.srOnly}>Revier · Meldungen · Google Earth</span></span>
        <AppIcon name="arrow-right" size={22} />
      </Link>
      {photoHelper}
    </div>}
    <LearningCategoryMenu compact={native} />
    <nav className={styles.groups} aria-label="Wichtige Lernangebote">
      {homeKnowledgeGroups.map(group => <section key={group.title}>
        <h3>{group.title}</h3>
        <ul>{group.links.map(item => {
          if (native && item.href === "/lernen") return null;
          return <li key={item.href}>
            <Link href={item.href} prefetch={false}>
              <AppIcon name={item.icon} size={22} />
              <span><strong>{item.title}</strong><span className={styles.srOnly}>{item.text}</span></span>
              {!native && <AppIcon name="arrow-right" size={17} />}
            </Link>
          </li>;
        })}</ul>
      </section>)}
    </nav>
  </section>;
}

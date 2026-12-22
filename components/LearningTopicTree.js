import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter } from "next/router";
import AppIcon from "./AppIcon";
import LearningTopicReading from "./LearningTopicReading";
import { getLearningNavigationLabel } from "../lib/learning-navigation-labels";
import { legalCountries } from "../lib/regional-law-core";
import styles from "../styles/KnowledgeTree.module.css";

// Move within this document without adding a history entry for every heading.
function jumpToCourse(event) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}

export default function LearningTopicTree({ category, groups = [], modules = [], entries = [], examTransfer, practice, children }) {
  const router = useRouter();
  const requested = typeof router.query?.bereich === "string" ? router.query.bereich : "";
  const group = router.isReady ? groups.find(item => item.id === requested) : undefined;
  const base = `/lernen/${category.slug}`;
  const catalog = new Map(modules.map(module => [module.id, module]));
  const selected = group ? group.moduleIds.map(id => catalog.get(id)).filter(Boolean) : [];
  const requestedCourse = typeof router.query?.kurs === "string" ? router.query.kurs : "";
  const course = selected.find(item => item.id === requestedCourse);
  const heading = useRef(null);
  const courseHeading = useRef(null);
  useEffect(() => {
    if (!router.isReady || window.location.hash !== "#learning-modules") return;
    const target = course && courseHeading.current ? courseHeading.current : heading.current;
    target?.focus({ preventScroll: true });
    // The shared shell resets newly selected categories to the page top.
    // Keep focus meaningful without restoring a lower scroll position here.
  }, [router.isReady, category.slug, requested, requestedCourse]);
  return <>
    <section id="learning-modules" className={styles.section} aria-labelledby="learning-modules-heading">
      <h2 id="learning-modules-heading" ref={heading} tabIndex={-1}>{group?.title || "Unterkategorien"}</h2>
      {requested && !group && <p role="status">Diese Unterkategorie ist nicht verfügbar. Wähle einen Bereich aus.</p>}
      {router.query?.kurs !== undefined && !course && <p role="status">Dieser Themenbereich gehört nicht zum gewählten Pfad. Wähle einen verfügbaren Themenbereich.</p>}
      {group && <Link href={base} className={styles.allTopics} shallow prefetch={false} scroll={false}><AppIcon name="arrow-left" size={17} />Alle Unterkategorien</Link>}
      {group ? <>
        {selected.length > 1 && <nav className={styles.jump} aria-label="Direkt zum Thema">
          {selected.map(entry => <a key={entry.id} href={`#thema-${entry.id}`}
            ref={course === entry ? courseHeading : undefined}
            onClick={jumpToCourse}>{getLearningNavigationLabel(entry)}</a>)}
        </nav>}
        <LearningTopicReading key={`${category.slug}/${group.id}`} category={category.slug} group={group.id}
          outline={selected} current={course} />
      </> : <>
        {category.slug === "jagdrecht" && <>
          <h3 className={styles.subheading}><Link href="/jagdrecht" prefetch={false} scroll={false}>Land &amp; Region</Link></h3>
          <ul className={styles.branches} aria-label="Jagdrecht nach Land und Region">{legalCountries.map(country => <li key={country.code}>
            <Link href={`/jagdrecht/${country.slug}`} prefetch={false} scroll={false} aria-label={`Jagdrecht ${country.name}`}>
              <span><strong>{country.name}</strong></span><AppIcon name="arrow-right" size={20} />
            </Link>
          </li>)}</ul>
          <h3 className={styles.subheading}>Grundlagen</h3>
        </>}
        <ul className={styles.branches}>{entries.map(item => <li key={item.href}><Link href={item.href} prefetch={false} scroll>
          <span><strong>{item.title}</strong></span><AppIcon name="arrow-right" size={20} />
        </Link></li>)}{groups.map(item => {
        return <li key={item.id}><Link href={`${base}?bereich=${encodeURIComponent(item.id)}#learning-modules`} shallow prefetch={false} scroll={false}>
          <span><strong>{item.title}</strong></span><AppIcon name="arrow-right" size={20} />
        </Link></li>;
      })}</ul>
        {practice}
        {examTransfer && <section className={styles.transfer} data-category-transfer={category.slug} aria-labelledby="category-transfer-heading">
          <h3 id="category-transfer-heading">Prüfungsfall</h3>
          <h4>{examTransfer.title}</h4><p><strong>Eigener Lernfall: </strong>{examTransfer.caseText}</p>
          <Link href={examTransfer.href} prefetch={false} scroll={false}>Aufgabe bearbeiten<AppIcon name="arrow-right" size={18} /></Link>
        </section>}
      </>}
    </section>
    {!group && children}
  </>;
}

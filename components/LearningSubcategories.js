import Link from "next/link";
import AppIcon from "./AppIcon";
import { legalCountries } from "../lib/regional-law-core";
import { learningTopicIcon } from "../lib/learning-topic-icons";
import styles from "../styles/KnowledgeTree.module.css";

function TopicLink({ href, title, icon, label, shallow, scroll = false }) {
  return <li>
    <Link href={href} prefetch={false} shallow={shallow} scroll={scroll} aria-label={label}>
      <AppIcon name={icon} size={22} />
      <span><strong>{title}</strong></span>
    </Link>
  </li>;
}

// A group link on /lernen crosses into a subject page. Only navigation within
// an already loaded subject may reuse its course data via shallow routing.
export default function LearningSubcategories({ slug, groups = [], entries = [], overview = false }) {
  const law = slug === "jagdrecht";
  const countries = law && legalCountries.map(country => <TopicLink key={country.slug}
    href={`/jagdrecht/${country.slug}`} title={country.name} icon={`flag-${country.code}`} label={`Jagdrecht ${country.name}`} />);
  return <>
    {law && !overview && <>
      <h3 className={styles.subheading}><Link href="/jagdrecht" prefetch={false} scroll={false}>Land &amp; Region</Link></h3>
      <ul className={styles.branches} aria-label="Jagdrecht nach Land und Region">{countries}</ul>
      <h3 className={styles.subheading}>Grundlagen</h3>
    </>}
    <ul className={overview ? `${styles.branches} ${styles.overview}` : styles.branches}>
      {law && overview && <TopicLink href="/jagdrecht" title="Land & Region" icon="foldedMap" />}
      {overview && countries}
      {entries.map(item => <TopicLink key={item.href} href={item.href} title={item.title}
        icon={item.href === "/lernen/wildjahr" ? "calendar" : slug} scroll />)}
      {groups.map(item => <TopicLink key={item.id}
        href={`/lernen/${slug}?bereich=${encodeURIComponent(item.id)}#learning-modules`}
        title={item.title} icon={learningTopicIcon(slug, item.id)} shallow={!overview} />)}
    </ul>
  </>;
}

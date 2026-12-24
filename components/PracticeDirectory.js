import AppIcon from "./AppIcon";
import { learningTopicIcon } from "../lib/learning-topic-icons";
import styles from "../styles/PracticeDirectory.module.css";

export default function PracticeDirectory({
  title, allLabel, categories, selected, disabled, onChoose, unit = "Fragen",
}) {
  function choice({ title: label, value, count }, icon, heading = false) {
    const empty = count === 0;
    const active = selected === value;
    const amount = count === 1 ? (unit === "Karten" ? "Karte" : "Frage") : unit;
    return (
      <button type="button" className={heading ? styles.heading : styles.topic}
        data-practice-value={value} disabled={disabled || empty} aria-pressed={active}
        onClick={() => onChoose(value)}>
        <AppIcon name={icon} size={heading ? 24 : 22} />
        <span>{label}{empty && <small>Keine {unit}</small>}</span>
        {heading && count > 0 && <small>{count} {amount}</small>}
        {active && <svg className={styles.tick} width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m3 10 5 5 9-10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>}
      </button>
    );
  }

  return <section className={styles.directory} data-practice-directory="" aria-label={title}>
    <h2>{title}</h2>
    {allLabel && choice({ title: allLabel, value: "all" }, "book", true)}
    <ul className={styles.categories}>
      {categories.map(category => (
        <li key={category.slug} data-practice-category={category.slug}>
          <h3>{choice(category, category.slug, true)}</h3>
          <ul className={styles.topics} aria-label={category.title}>
            {category.groups.map(group => <li key={group.id}>
              {choice(group, group.icon || learningTopicIcon(category.slug, group.id))}
            </li>)}
          </ul>
        </li>
      ))}
    </ul>
  </section>;
}

import Link from "next/link";
import AppIcon from "./AppIcon";
import { learningCategoryDetails } from "../lib/learning-categories";
import styles from "../styles/LearningCategoryMenu.module.css";

export default function LearningCategoryMenu({ counts, compact = false }) {
  return (
    <section className={compact ? `${styles.section} ${styles.compact}` : styles.section} aria-labelledby="learning-categories-heading">
      <h2 id="learning-categories-heading">Kategorien</h2>
      <nav aria-label="Lernkategorien">
        <ul className={styles.grid} data-category-list="">
          {learningCategoryDetails.map(category => {
            const count = counts?.[category.title];
            return <li key={category.slug} className={styles.card}>
              <Link href={`/lernen/${category.slug}`} scroll={false} prefetch={false} className={styles.cardLink}>
                <AppIcon name={category.slug} size={24} className={styles.icon} />
                <strong className={styles.content}>{category.title}</strong>
                {Number.isInteger(count) && count >= 0 && <span className={styles.count}>{count}<span> {count === 1 ? "Kurs" : "Kurse"}</span></span>}
                <AppIcon name="arrow-right" size={18} className={styles.arrow} />
              </Link>
            </li>;
          })}
        </ul>
      </nav>
    </section>
  );
}

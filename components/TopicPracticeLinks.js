import Link from "next/link";
import AppIcon from "./AppIcon";
import { isCountryQuizTopic, quizLearningUrl } from "../lib/quiz-learning-scope";
import { flashcardTopicQuery } from "../lib/flashcard-topics";
import styles from "../styles/TopicPracticeLinks.module.css";

// Targets always come from the shared topic index, never a free search string.
export default function TopicPracticeLinks({ entry, from, onNavigate }) {
  if (!entry || isCountryQuizTopic(entry.topic)) return null;
  const { key, topic, cardCount } = entry;
  const [slug, group] = key.split("/");
  const label = key === "all" ? "Alle Kategorien ohne Jagdrecht" : topic;
  const links = [];
  if (from === "quiz" && key !== "all") {
    const path = `/lernen/${slug}`;
    links.push(["book", "Nachlesen", group ? `${path}?bereich=${encodeURIComponent(group)}#learning-modules` : path]);
  }
  if (from !== "cards" && cardCount > 0) {
    const params = new URLSearchParams({ ...flashcardTopicQuery(key), modus: "alle" });
    links.push(["cards", `${cardCount} ${cardCount === 1 ? "Lernkarte" : "Lernkarten"}`, `/lernen/lernkarten?${params}`]);
  }
  if (from !== "quiz") {
    links.push(["quiz", "Zum Quiz", quizLearningUrl("/quiz-app", null, topic)]);
  }
  if (!links.length) return null;
  return <nav className={styles.links} aria-label={`Weiterlernen · ${label}`} data-practice-links={key}>
    {links.map(([icon, title, href]) => <Link key={href} href={href} prefetch={false}
      aria-label={`${title} · ${label}`} onClick={onNavigate ? event => onNavigate(event, href) : undefined}>
      <AppIcon name={icon} size={20} /><span>{title}</span>
    </Link>)}
  </nav>;
}

import Link from "next/link";
import AppIcon from "./AppIcon";
import styles from "../styles/Community.module.css";
import learning from "../styles/LearningExperience.module.css";

export default function CommunityInvite({ category, context }) {
  const href = { pathname: "/community", query: { ...(category ? { category } : {}), ...(context ? { thema: context.slice(0, 120) } : {}) } };
  return <section className={styles.invite} aria-label="Gemeinsam lernen"><span className={styles.inviteIcon}><AppIcon name="community" size={32} /></span><div><p className={styles.eyebrow}>Gemeinsam weiterkommen</p><h2>Deine Jagdlatein-Community</h2><p>Zusammenhänge besprechen und Erfahrungen mit anderen Lernenden austauschen.</p><Link href={href} className={learning.secondary}>Zur Community<AppIcon name="arrow-right" size={19} /></Link></div></section>;
}

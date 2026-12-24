import Link from "next/link";
import { DUELL_QUESTION_COUNT } from "../lib/revierduell";
import AppIcon from "./AppIcon";
import styles from "../styles/QuizRevierduellLink.module.css";

export default function QuizRevierduellLink() {
  return (
    <Link href="/revierduell" prefetch={false} className={styles.duel}>
      <span className={styles.symbol}><AppIcon name="community" size={26} /></span>
      <span className={styles.copy}>
        <strong>Revierduell spielen</strong>
        <span>{DUELL_QUESTION_COUNT} Fragen ohne Rangliste. Fordere Freunde per Link heraus.</span>
      </span>
      <AppIcon name="arrow-right" size={22} />
    </Link>
  );
}

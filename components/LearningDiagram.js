import AppIcon from "./AppIcon";
import styles from "../styles/LearningMedia.module.css";

export function LearningDiagram({ media, lessonSpecific = false }) {
  if (!media?.diagram) return null;
  const comparison = media.diagram.type === "comparison";
  const StepList = comparison ? "ul" : "ol";
  return <aside className={`${styles.diagram}${lessonSpecific ? ` ${styles.lessonDiagram}` : ""}${comparison ? ` ${styles.comparison}` : ""}`} aria-label={media.diagram.title}>
    <div className={styles.diagramHeading}><AppIcon name={media.icon} size={28} /><h3>{media.diagram.title}</h3></div>
    {media.diagram.note && <p className={styles.diagramNote}>{media.diagram.note}</p>}
    <StepList className={styles.steps}>{media.diagram.steps.map((step, index) => <li key={step.title}>
      {!comparison && <span className={styles.stepNumber}>{index + 1}</span>}
      <div><h4>{step.title}</h4><p>{step.text}</p></div>
    </li>)}</StepList>
  </aside>;
}

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import AppIcon from "./AppIcon";
import LearningToolLayout from "./LearningToolLayout";
import { legalCountries } from "../lib/regional-law-core";
import { getRecentLearningModules } from "../lib/recent-learning";
import LearningCategoryMenu from "./LearningCategoryMenu";
import LearningTopicTree from "./LearningTopicTree";
import LearningSubcategories from "./LearningSubcategories";
import LearningSearch from "./LearningSearch";
import QuizLeagueEntry from "./QuizLeagueEntry";
import ExamProfileSummary from "./ExamProfileSummary";
import styles from "../styles/LearningOverview.module.css";

function FeaturedLearning({ tools, media }) {
  if (!tools.length) return null;
  return <section id="learning-featured" className={styles.section} aria-labelledby="learning-featured-heading">
    <h2 id="learning-featured-heading">Entdecken & anwenden</h2>
    <div className={styles.featuredGrid}>{tools.map(tool => {
      const photo = media[tool.href]?.purpose ? media[tool.href] : null;
      return <article className={styles.featuredCard} key={tool.href}>
        <Link href={tool.href} className={styles.featuredLink} prefetch={false}>
          {photo && <Image src={photo.src} alt="" width={photo.width} height={photo.height} sizes="(max-width: 600px) 80px, 112px" className={styles.featuredPhoto} />}
          <span className={styles.featuredText}><strong>{tool.title}</strong><span>{tool.description}</span></span>
          <AppIcon name="arrow-right" size={20} />
        </Link>
        {photo && <small className={styles.featuredCredit}>{photo.credit} · Proportionale Vorschau · <a href={photo.creditUrl} target="_blank" rel="noreferrer">Quelle</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">Lizenz</a></small>}
      </article>;
    })}</div>
  </section>;
}

// Show a learning path where it belongs. The general overview contains the
// starter paths, while each subject has its own advanced path.
function LearningPaths({ paths, modules, category }) {
  const [activePath, setActivePath] = useState(null);
  const pathList = useRef(null);
  useEffect(() => {
    // A native summary can be opened before React attaches its toggle handler.
    const expanded = pathList.current?.querySelector("details[data-learning-path][open]");
    if (expanded) setActivePath(expanded.dataset.learningPath);
  }, []);
  const visible = paths.filter(path => category ? path.advanced && path.moduleIds.length : !path.advanced);
  if (!visible.length) return null;
  const byId = new Map(modules.map(module => [module.id, module]));
  return <section ref={pathList} className={styles.paths} aria-label="Lernpfade">
    {!category && <h2>Mit einem Lernpfad beginnen</h2>}
    {visible.map(path => <details className={styles.directory} key={path.id} name="learning-directory" data-learning-path={path.id}
      onToggle={event => {
        const open = event.currentTarget.open;
        setActivePath(current => open ? path.id : current === path.id ? null : current);
      }}>
      <summary>{path.title}</summary>
      <p className={styles.muted}>{path.description}</p>
      {(!category || activePath === path.id) && <ol className={styles.pathModules}>{path.moduleIds.map(id => {
        const module = byId.get(id);
        return module && <li key={id}><Link href={`/kurse/${id}`} prefetch={false}>{module.title}</Link></li>;
      })}</ol>}
    </details>)}
  </section>;
}

const practiceTitles = new Map([["/lernen/lernkarten", "Lernkarten"], ["/quiz-app", "Quiz"]]);
const countryLinks = new Set(["/jagdrecht", ...legalCountries.map(country => `/jagdrecht/${country.slug}`)]);

export default function LearningOverview({ data }) {
  const { modules, paths, categoryCounts, categoryInfo, resources, featuredMedia = {} } = data;
  const hasProfile = !categoryInfo || ["jagdrecht", "pruefung-sprache"].includes(categoryInfo.slug);
  const recent = categoryInfo ? [] : getRecentLearningModules(modules);
  // Keep the server-provided scope (including the law exclusions) intact.
  // Each destination appears once, either directly or in the optional list.
  const shortcuts = [];
  const directory = resources.filter(tool => {
    if (hasProfile && tool.href === "/lernen/pruefungsplan") return false;
    if (categoryInfo?.slug === "jagdrecht" && countryLinks.has(tool.href)) return false;
    const title = practiceTitles.get(tool.href.split("?")[0]);
    if (!title) return true;
    shortcuts.push({ ...tool, title });
    return false;
  });
  const additionalResources = directory.filter(tool => !tool.featured);
  const featuredResources = directory.filter(tool => tool.featured);
  const practice = shortcuts.length > 0 && <nav className={styles.practice} aria-label="In dieser Kategorie üben">
    {shortcuts.map(tool => <Link key={tool.href} href={tool.href} prefetch={false}>
      <AppIcon name={tool.icon} size={21} />{tool.title}<AppIcon name="arrow-right" size={17} />
    </Link>)}
  </nav>;

  return <LearningToolLayout title={categoryInfo?.title || "Dein Lernbereich"} description={categoryInfo?.description || "Wissen nach Kategorien entdecken oder direkt nach einem Thema suchen."} icon={categoryInfo?.slug || "book"} category={categoryInfo?.slug} headingOnly stats={[]}>
    {!categoryInfo && <LearningSearch category="all" />}
    {!categoryInfo && <LearningCategoryMenu counts={categoryCounts} renderTopics={slug =>
      <LearningSubcategories slug={slug} {...data.directory[slug]} overview />
    } />}
    {hasProfile && <ExamProfileSummary />}
    {recent.length > 0 && <section className={styles.section} aria-labelledby="learning-recent-heading">
      <h2 id="learning-recent-heading">Zuletzt ergänzt</h2>
      <ul className={styles.recentList}>{recent.map(module => <li key={module.id}>
        <Link href={`/kurse/${module.id}`}>
          <span><strong>{module.title}</strong><span>{module.category} · {module.lessonCount} Lektionen</span></span>
          <span className={styles.recentDate}><time dateTime={module.contentAddedOn}>{new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${module.contentAddedOn}T00:00:00Z`))}</time><AppIcon name="arrow-right" size={19} /></span>
        </Link>
      </li>)}</ul>
    </section>}
    {!categoryInfo && <QuizLeagueEntry />}
    {categoryInfo ? (
      <LearningTopicTree key={categoryInfo.slug} category={categoryInfo} groups={data.topicGroups} modules={modules} entries={data.subcategoryTools} examTransfer={data.examTransfer} practice={practice} practiceTopics={data.practiceTopics}>
        {directory.length > 0 && <details className={styles.directory} name="learning-directory">
          <summary>Mehr zum Thema</summary>
          <FeaturedLearning tools={featuredResources} media={featuredMedia} />
          {additionalResources.length > 0 && <section id="learning-resources" className={styles.section} aria-labelledby="learning-resources-heading">
            <h2 id="learning-resources-heading">Weitere Lernangebote</h2>
            <ul className={styles.resources}>{additionalResources.map(tool => <li key={tool.href}><Link href={tool.href} prefetch={false}>
              <AppIcon name={tool.icon} size={26} /><span><strong>{tool.title}</strong><span>{tool.description}</span></span><AppIcon name="arrow-right" size={18} />
            </Link></li>)}</ul>
          </section>}
        </details>}
        <LearningPaths paths={paths} modules={modules} category={categoryInfo} />
      </LearningTopicTree>
    ) : <LearningPaths paths={paths} modules={modules} />}
  </LearningToolLayout>;
}

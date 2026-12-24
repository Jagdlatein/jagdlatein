import Link from "next/link";
import AppIcon from "./AppIcon";
import { NewsCard, NewsRefreshStatus, useJagdNews } from "./JagdNews";
import { homeHeadlines } from "../lib/news-catalog";
import styles from "../styles/JagdNews.module.css";

export default function HomeNews({ initialNews }) {
  const { news, refresh, refreshing, refreshError, refreshed } = useJagdNews(initialNews, { refreshOnMount: true });
  return <section className={styles.homeSection} aria-labelledby="home-news-title">
    <header className={styles.homeHeader}><span className={styles.homeIcon}><AppIcon name="newspaper" size={30} /></span><div><p className={styles.eyebrow}>Jagd-News · CH · AT · DE</p><h2 id="home-news-title">Jagdlatein – Wissen im Blick</h2><p>Aus Forschung, Jagd und Natur</p></div></header>
    <p className={styles.practiceLink}>Für deine Jagdpraxis vertieft: <Link href="/lernen/wissen-fuers-revier">Wissen fürs Revier – auch nach der Jägerprüfung<AppIcon name="arrow-right" size={17} /></Link></p>
    <NewsRefreshStatus news={news} refreshing={refreshing} refreshError={refreshError} refreshed={refreshed} />
    <div className={styles.homeGrid}>{homeHeadlines(news).map(item => <NewsCard key={item.id} item={item} compact sourceSnapshot={news.sources.find(value => value.id === item.sourceId)} />)}</div>
    <div className={styles.homeActions}><Link href="/news" className={styles.primaryLink}>Alle News entdecken<AppIcon name="arrow-right" size={19} /></Link><button type="button" className={styles.refreshButton} onClick={refresh} disabled={refreshing}><AppIcon name="refresh" size={18} />{refreshing ? "Wird geladen …" : "Aktualisieren"}</button></div>
  </section>;
}

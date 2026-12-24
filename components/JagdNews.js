import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AppIcon from "./AppIcon";
import LearningToolLayout from "./LearningToolLayout";
import { filterNewsItems, formatNewsDate, newsCountries, newsRefreshSeconds, newsSources, newsTopics } from "../lib/news-catalog";
import { isNewsPublicationCurrent } from "../lib/news-publication-date";
import { newsDiscussionHref } from "../lib/news-community-link";
import styles from "../styles/JagdNews.module.css";
import learning from "../styles/LearningExperience.module.css";

const pageSize = 12;
const countryLabels = { ...newsCountries, DACH: "DACH" };
const emptyNews = { items: [], sources: [], generatedAt: null, latestPublishedAt: null, refreshSeconds: newsRefreshSeconds };
const intervalMs = newsRefreshSeconds * 1000;
const needsEarlyRefresh = news => Boolean(news.refreshPending || news.sources?.some(source => source.status !== "ok" || source.stale));

// During a rollout the page and the cached API may have different source
// lists. Use the local catalogue, preserve newer snapshots on failure and
// never replace a complete feed with the three-card homepage preview.
export function updatedNews(previous, incoming) {
  const now = Math.max(Date.parse(incoming.generatedAt), Date.parse(previous.generatedAt) || 0);
  if (!Number.isFinite(now) || !incoming.sources.some(row => newsSources.some(source => source.id === row.id))) {
    throw new Error("No valid news snapshot");
  }
  const articles = new Map();
  const sources = newsSources.map(({ id, label, homepage, country, domains }) => {
    const next = incoming.sources.find(value => value.id === id);
    const prior = previous.sources.find(value => value.id === id);
    const unavailable = !next || next.status !== "ok" || next.stale;
    const keep = prior?.fetchedAt && (!previous.refreshPending || (unavailable && previous.items.some(item => item.sourceId === id)))
      && Date.parse(prior.fetchedAt) > (Date.parse(next?.fetchedAt) || 0);
    const snapshot = keep ? prior : next;
    const saved = unavailable || snapshot?.status !== "ok" || snapshot?.stale;
    const fetchedAt = snapshot?.fetchedAt || null;
    const from = keep ? previous : incoming;
    const rows = fetchedAt ? from.items.filter(item => item.sourceId === id && isNewsPublicationCurrent(item, now)) : [];
    for (const item of rows) {
      const url = new URL(item.url);
      if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !domains.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain))) throw new Error("Invalid news link");
      if (!articles.has(item.url)) articles.set(item.url, { ...item, sourceLabel: label });
    }
    return { id, label, homepage, country, fetchedAt, status: !fetchedAt ? "unavailable" : saved ? "fallback" : "ok",
      stale: Boolean(fetchedAt && saved), lastPublishedAt: rows[0]?.publishedAt || null, lastPublishedDate: rows[0]?.publishedDate || null };
  });
  const items = [...articles.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { ...incoming, generatedAt: new Date(now).toISOString(), sources, items, latestPublishedAt: items[0]?.publishedAt || null, latestPublishedDate: items[0]?.publishedDate || null };
}

export function useJagdNews(initialNews, { refreshOnMount = false } = {}) {
  const [news, setNews] = useState(initialNews || emptyNews);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [refreshed, setRefreshed] = useState(false);
  const activeRequest = useRef(null);
  const mounted = useRef(false);
  const currentNews = useRef(news);
  const failed = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current || activeRequest.current) return;
    const controller = new AbortController();
    const requestTimeout = setTimeout(() => controller.abort(), 15000);
    controller.signal.addEventListener("abort", () => clearTimeout(requestTimeout), { once: true });
    activeRequest.current = controller;
    setRefreshing(true);
    setRefreshError(false);
    try {
      const response = await fetch("/api/news", { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
      if (!mounted.current || activeRequest.current !== controller) return;
      if (!response.ok) throw new Error("News unavailable");
      const result = await response.json();
      if (!mounted.current || activeRequest.current !== controller) return;
      if (controller.signal.aborted || !Array.isArray(result?.items) || !Array.isArray(result?.sources)) throw new Error("Invalid news response");
      currentNews.current = updatedNews(currentNews.current, result);
      failed.current = false;
      setNews(currentNews.current);
      setRefreshed(true);
    } catch {
      if (mounted.current && activeRequest.current === controller) {
        failed.current = true;
        setRefreshError(true);
      }
    } finally {
      clearTimeout(requestTimeout);
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        if (mounted.current) setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    currentNews.current = initialNews || emptyNews;
    const initial = currentNews.current;
    setNews(initial);
    setRefreshing(false);
    setRefreshError(false);
    failed.current = false;
    setRefreshed(false);
    const remaining = () => {
      const data = currentNews.current;
      const times = [Date.parse(data.generatedAt), ...(data.sources || []).map(source => Date.parse(source.fetchedAt))].filter(Number.isFinite);
      return times.length ? Math.min(intervalMs, Math.min(...times) + intervalMs - Date.now()) : 0;
    };
    const refreshIfVisible = () => {
      if (document.visibilityState !== "hidden") refresh();
    };
    // Wait for first paint. Subsequent checks use the source retrieval time,
    // even if the page was generated much later in the cache window.
    const firstDelay = refreshOnMount || needsEarlyRefresh(initial) ? 1000 : Math.max(1000, remaining());
    let interval;
    const timeout = setTimeout(() => {
      if (!mounted.current) return;
      if (currentNews.current === initial || failed.current || needsEarlyRefresh(currentNews.current) || remaining() <= 0) refreshIfVisible();
      interval = setInterval(refreshIfVisible, intervalMs);
    }, firstDelay);
    const resume = event => {
      if (event?.type === "pageshow" && !event.persisted) return;
      if (failed.current || needsEarlyRefresh(currentNews.current) || remaining() <= 0) refreshIfVisible();
    };
    document.addEventListener("visibilitychange", resume);
    const browser = typeof window !== "undefined" ? window : null;
    browser?.addEventListener("online", resume);
    browser?.addEventListener("pageshow", resume);
    return () => {
      mounted.current = false;
      clearTimeout(timeout);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
      browser?.removeEventListener("online", resume);
      browser?.removeEventListener("pageshow", resume);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [initialNews, refresh, refreshOnMount]);

  return { news, refresh, refreshing, refreshError, refreshed };
}

export function NewsCard({ item, compact = false, sourceSnapshot }) {
  const topic = newsTopics.find(value => value.id === item.topic);
  const source = newsSources.find(value => value.id === item.sourceId);
  return <article className={`${styles.card} ${compact ? styles.compactCard : ""}`}>
    <p className={styles.topic}><AppIcon name={topic?.icon || "book"} size={17} />{topic?.label || "Jagdwissen"}</p>
    {source?.sourceType === "manufacturer" && <p className={styles.manufacturer}>Herstellermeldung · Produktinformation</p>}
    <h3><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<AppIcon name="arrow-right" size={19} /></a></h3>
    <p className={styles.meta}><span>{item.sourceLabel}</span>{source?.country && <CountryBadge code={source.country} />}</p>
    <p className={styles.date}><AppIcon name="calendar" size={15} /><span>Veröffentlicht: <time dateTime={item.publishedDate || item.publishedAt}>{formatNewsDate(item.publishedAt)}</time></span></p>
    {sourceSnapshot && <p className={styles.sourceFetched}>{sourceSnapshot.fetchedAt ? <>{sourceSnapshot.status === "ok" && !sourceSnapshot.stale ? "Quelle abgerufen: " : "Gespeicherter Quellenabruf: "}<time dateTime={sourceSnapshot.fetchedAt}>{formatNewsDate(sourceSnapshot.fetchedAt, { withTime: true })}</time></> : "Noch kein erfolgreicher Quellenabruf."}</p>}
    {!compact && source?.sourceType === "manufacturer" ? <p className={styles.topicDescription}>Die Produktangaben stammen vom Hersteller.</p> : !compact && topic?.description && <p className={styles.topicDescription}>{topic.description}</p>}
    <Link className={styles.articleLink} href={newsDiscussionHref(item)}>In der Community besprechen<AppIcon name="community" size={17} /></Link>
  </article>;
}

function CountryBadge({ code }) {
  return <span className={styles.country}>
    {newsCountries[code] && <AppIcon name={`flag-${code}`} size={19} />}
    {countryLabels[code] || code}
  </span>;
}

function NewsRegions({ items, country, onChoose }) {
  return <div className={styles.regions} role="group" aria-label="Herkunft der Quelle">
    {["all", ...Object.keys(newsCountries)].map(code => {
      const all = code === "all";
      const latest = all ? items[0] : filterNewsItems(items, { country: code })[0];
      const label = all ? "Alle" : newsCountries[code];
      const date = latest && formatNewsDate(latest.publishedAt);
      return <button key={code} type="button" aria-pressed={country === code}
        aria-label={label + (latest ? " · letzte Meldung vom " + date : " · keine Meldung")} onClick={() => onChoose(code)}>
        <span><AppIcon name={all ? "newspaper" : `flag-${code}`} size={22} />{all ? "Alle" : code}</span>
        {latest ? <time dateTime={latest.publishedDate || latest.publishedAt}>{date}</time> : <small>–</small>}
      </button>;
    })}
  </div>;
}

export function NewsRefreshStatus({ news, refreshing, refreshError, refreshed, showLatest = true }) {
  const sources = news.sources || [];
  const unavailable = sources.filter(source => source.status !== "ok" || source.stale);
  return <div className={styles.status}>
    {showLatest && news.latestPublishedAt && <p>Neueste Meldung aus DACH vom <time dateTime={news.latestPublishedDate || news.latestPublishedAt}>{formatNewsDate(news.latestPublishedAt)}</time></p>}
    <p className={styles.refreshMessage} role="status" aria-live="polite">
      {refreshing ? "Meldungen werden abgerufen …" : refreshError ? "Abruf fehlgeschlagen. Bereits geladene Meldungen bleiben erhalten." : <>
        {news.generatedAt && !news.refreshPending && <>{refreshed ? "Geladen" : "Übersicht"} vom <time dateTime={news.generatedAt}>{formatNewsDate(news.generatedAt, { withTime: true })}</time> · </>}
        Automatischer Abruf alle {newsRefreshSeconds / 60} Minuten
      </>}
    </p>
    {unavailable.length > 0 && <p className={styles.notice}>{news.refreshPending && !refreshError ? "Gespeicherte Meldungen sind bereits sichtbar. Neue Beiträge werden geprüft." : <>Kein neuer Abruf bei {unavailable.map(source => source.label).join(", ")}. Gespeicherte Beiträge sind gekennzeichnet.</>}</p>}
    {sources.length === 0 && news.items.length === 0 && <p className={styles.notice}>Aktuell sind keine Meldungen verfügbar. Du kannst den Abruf erneut versuchen.</p>}
  </div>;
}

export default function JagdNews({ initialNews }) {
  const { news, refresh, refreshing, refreshError, refreshed } = useJagdNews(initialNews);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("all");
  const [source, setSource] = useState("all");
  const [country, setCountry] = useState("all");
  const [page, setPage] = useState(0);
  const matches = useMemo(() => filterNewsItems(news.items, { query, topic, source, country }), [news.items, query, topic, source, country]);
  const safePage = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  const sourceSnapshots = news.sources || [];
  const sourceOptions = newsSources.filter(value => country === "all" || value.country === country);
  const filtersUsed = [query.trim(), topic !== "all", source !== "all"].filter(Boolean).length;
  function reset() { setQuery(""); setTopic("all"); setSource("all"); setCountry("all"); setPage(0); }
  function chooseCountry(code) {
    setCountry(code);
    if (code !== "all" && !newsSources.some(value => value.id === source && value.country === code)) setSource("all");
    setPage(0);
  }

  return <LearningToolLayout compact className={styles.newsPage} title="Jagd-News" eyebrow="CH · AT · DE" description="Wildtiere, Wald und Jagdpraxis aus den Originalquellen." icon="newspaper">
    <section className={styles.filters} aria-labelledby="news-filter">
      <div className={styles.toolbar}>
        <h2 id="news-filter">Land der Quelle</h2>
        <button type="button" className={styles.refreshButton} onClick={refresh} disabled={refreshing} aria-label="Meldungen aktualisieren">
          <AppIcon name="refresh" size={19} /><span>{refreshing ? "Lädt …" : "Aktualisieren"}</span>
        </button>
      </div>
      <NewsRegions items={news.items} country={country} onChoose={chooseCountry} />
      <NewsRefreshStatus showLatest={false} news={news} refreshing={refreshing} refreshError={refreshError} refreshed={refreshed} />
      <details className={styles.moreFilters}>
        <summary><AppIcon name="search" size={18} />Suche und Filter{filtersUsed > 0 && <span>{filtersUsed} aktiv</span>}</summary>
        <label className={styles.field}>News suchen<input type="search" maxLength={160} value={query} placeholder="Wildart, Thema oder Quelle" onChange={event => { setQuery(event.target.value); setPage(0); }} /></label>
        <div className={styles.filterRow}>
          <label className={styles.field}>Thema<select value={topic} onChange={event => { setTopic(event.target.value); setPage(0); }}><option value="all">Alle Themen</option>{newsTopics.map(value => <option key={value.id} value={value.id}>{value.label}</option>)}</select></label>
          <label className={styles.field}>Quelle<select value={source} onChange={event => { setSource(event.target.value); setPage(0); }}><option value="all">Alle Quellen</option>{sourceOptions.map(value => <option key={value.id} value={value.id}>{value.label}</option>)}</select></label>
          <button type="button" className={learning.secondary} onClick={reset}>Filter zurücksetzen</button>
        </div>
      </details>
      <p className={styles.results} role="status">{country !== "all" && newsCountries[country] + " · "}{source !== "all" && sourceOptions.find(s => s.id === source)?.label + " · "}{matches.length} {matches.length === 1 ? "Meldung" : "Meldungen"}{matches.length > pageSize ? ` · Seite ${safePage + 1} von ${Math.ceil(matches.length / pageSize)}` : ""}</p>
    </section>
    <div className={styles.grid}>{matches.slice(safePage * pageSize, (safePage + 1) * pageSize).map(item => <NewsCard key={item.id} item={item} sourceSnapshot={sourceSnapshots.find(value => value.id === item.sourceId)} />)}</div>
    {matches.length === 0 && <p className={learning.empty}>{news.items.length === 0 ? "Noch keine Meldungen geladen. Bitte später erneut abrufen." : country !== "all" ? "Keine passende Meldung aus diesem Land. Wähle «Alle» für gemeinsame DACH-Quellen oder setze die Filter zurück." : "Keine passende Meldung. Ändere den Suchbegriff oder setze die Filter zurück."}</p>}
    {matches.length > pageSize && <nav className={styles.pagination} aria-label="Newsseiten"><button type="button" className={learning.secondary} disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Zurück</button><span>Seite {safePage + 1} von {Math.ceil(matches.length / pageSize)}</span><button type="button" className={learning.primary} disabled={(safePage + 1) * pageSize >= matches.length} onClick={() => setPage(safePage + 1)}>Weitere Meldungen</button></nav>}
    <section className={styles.sourcesPanel} aria-labelledby="news-sources"><h2 id="news-sources">Quellen und Abrufstand</h2><p>Die Flagge zeigt das Land der Quelle. Gemeinsame DACH-Quellen findest du unter «Alle». Das Datum unter jeder Flagge nennt die letzte Veröffentlichung. Die Titel führen zum Originalbeitrag.</p><ul className={styles.sourceList}>{newsSources.map(source => {
      const snapshot = sourceSnapshots.find(value => value.id === source.id);
      return <li key={source.id}><div><a href={source.homepage} target="_blank" rel="noopener noreferrer">{source.label}<AppIcon name="arrow-right" size={16} /></a><CountryBadge code={source.country} /></div><p>{snapshot?.fetchedAt ? <>Letzter erfolgreicher Abruf: <time dateTime={snapshot.fetchedAt}>{formatNewsDate(snapshot.fetchedAt, { withTime: true })}</time></> : "Noch kein erfolgreicher Abruf verfügbar."}</p>{snapshot?.lastPublishedAt && <p>Neueste Meldung dieser Quelle: <time dateTime={snapshot.lastPublishedDate || snapshot.lastPublishedAt}>{formatNewsDate(snapshot.lastPublishedAt)}</time></p>}<p className={snapshot?.status === "ok" && !snapshot?.stale ? styles.sourceOk : styles.sourceNotice}>{snapshot?.status === "ok" && !snapshot?.stale ? "Quelle erreichbar" : snapshot?.status === "fallback" || snapshot?.stale ? "Neuer Abruf nicht möglich · gespeicherter Stand" : "Quelle derzeit nicht verfügbar"}</p></li>;
    })}</ul></section>
  </LearningToolLayout>;
}

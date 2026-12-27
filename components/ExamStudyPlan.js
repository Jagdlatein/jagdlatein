import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppIcon from "./AppIcon";
import LearningToolLayout from "./LearningToolLayout";
import ExamRegionPreparation from "./ExamRegionPreparation";
import ExamLearningGoals from "./ExamLearningGoals";
import MenuChoice from "./MenuChoice";
import useExamPlanTopic from "../hooks/useExamPlanTopic";
import PageMenu, { closePageMenu, openPageMenu } from "./PageMenu";
import useSelectionPageStart from "../hooks/useSelectionPageStart";
import useExamProfile from "../lib/use-exam-profile";
import { getAccountExamSnapshot } from "../lib/account-exam-profile-client";
import useExamReviewProgress from "../lib/use-exam-review-progress";
import useExamPlanDetails from "../lib/use-exam-plan-details";
import { examReviewHref } from "../lib/exam-review-progress";
import { buildExamGoalCatalog } from "../lib/exam-goal-progress";
import useExamGoalProgress from "../lib/use-exam-goal-progress";
import { examCountries, normalizeExamProfile, getExamProfileDetails, examProfileLawHref } from "../lib/exam-profile";
import styles from "../styles/ExamStudyPlan.module.css";

const emptyDraft = () => ({ country: "", region: "" });
const profileKey = profile => profile ? `${profile.country}:${profile.region}` : "";
const resourceLabels = { "official-catalog": "Amtlicher Originalkatalog", "official-sample": "Amtliches Übungsangebot", "exam-rules": "Prüfungsregel oder Behördeninformation" };
const formatDate = date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join(".") : "nicht angegeben";

function Sources({ region, federal, alignment, blueprint }) {
  const groups = region ? [{ name: region.name, sources: region.sources, resources: region.examResources }] : [];
  if (region?.includesFederal && federal) groups.push({ name: federal.name, sources: federal.sources, resources: federal.examResources });
  return <details className={styles.sources} id="exam-plan-sources">
    <summary>Originalquellen und Prüfungsunterlagen{region ? ` · ${region.name}` : ""}</summary>
    {region && <p>Die Prüfdaten stammen aus den bisherigen Rechtsnachweisen. Wir haben die Unterlagen hier nicht nochmals vollständig geprüft. Welche Fragen in deiner Prüfung vorkommen, steht damit nicht fest.</p>}
    {alignment?.sources?.length > 0 && <section aria-labelledby="exam-plan-framework-sources">
      <h3 id="exam-plan-framework-sources">Nachweise zum Prüfungsrahmen</h3>
      <p>Wir haben die aufgeführten Abschnitte zu den jeweils genannten Daten geprüft. Die Übersicht deckt die Regeln für Zulassung, Bewertung und Anerkennung nur zum Teil ab. Verbände erklären die Regeln in eigenen Worten. Ihre Hinweise sind keine amtlichen Fragenkataloge.</p>
      <ul>{alignment.sources.map(source => <li key={source.id}>
        <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
        <small>{source.publisher} · {source.kind === "norm" ? "Originalregelung" : source.kind === "norm-copy" ? "Originalnorm in bereitgestellter Kopie" : source.kind === "independent-explanation" ? "Eigenständige Erläuterung" : source.kind === "official-explanation" ? "Behördeninformation" : "Ergänzende Einordnung"} · Abschnittsabgleich {formatDate(source.reviewedOn)}</small>
        <p>{source.section}</p>
        {alignment.formats.some(format => format.sourceIds.includes(source.id)) && <p>Zuordnung: {alignment.formats.filter(format => format.sourceIds.includes(source.id)).map(format => format.label).join(" · ")}</p>}
        {alignment.subjectAreas?.some(area => area.sourceIds.includes(source.id)) && <p>Fachbezüge: {alignment.subjectAreas.filter(area => area.sourceIds.includes(source.id)).map(area => area.label).join(" · ")}. Die konkreten Lernziele sind eigene didaktische Vorschläge.</p>}
      </li>)}</ul>
    </section>}
    {groups.map(group => <section key={group.name} aria-label={group.name}>
      <h3>{group.name}</h3>
      <ul>{group.sources.map(source => <li key={`${source.url}:${source.publisher}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>{source.publisher} · übernommener Prüfstand {formatDate(source.reviewedOn)}</small></li>)}</ul>
      {group.resources.length > 0 && <><h3>Prüfungsunterlagen</h3><ul>{group.resources.map(resource => <li key={`${resource.url}:${resource.kind}`}><a href={resource.url} target="_blank" rel="noreferrer">{resource.title}</a><small>{resourceLabels[resource.kind]} · {resource.publisher} · übernommener Prüfstand {formatDate(resource.reviewedOn)}</small>{resource.notes && <p>{resource.notes}</p>}</li>)}</ul></>}
    </section>)}
    {blueprint?.sources?.length > 0 && <section aria-labelledby="exam-plan-goal-sources">
      <h3 id="exam-plan-goal-sources">Nachweise der Ausgangslektionen</h3>
      <p>Jagdlatein hat die Lernziele und Selbstkontrollen zum Üben erstellt. Sie sind keine amtlichen Bewertungskriterien. Prüfdaten und Belege stammen aus den Lektionen. Unter «Lektion» stehen die Belege für den jeweiligen Text, unter «Kurs» die allgemeinen Quellen des Kurses. Wir haben dafür die Quellen nicht neu gelesen und die Lernziele nicht vollständig fachlich geprüft.</p>
      <ul>{blueprint.sources.map(source => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>Übernommener Prüfstand {formatDate(source.reviewedOn)}</small>{["lesson", "course"].map(scope => {
        const titles = blueprint.categories.flatMap(category => category.goals).flatMap(goal => goal.sourceContexts
          ? goal.sourceContexts.filter(context => context.sourceScope === scope && context.sourceIds.includes(source.id)).map(context => `${goal.title} · ${context.lessonTitle}`)
          : goal.sourceScope === scope && goal.sourceIds.includes(source.id) ? [goal.title] : []);
        return titles.length > 0 ? <p key={scope}>{scope === "lesson" ? "Lektion" : "Kurs"}: {titles.join(" · ")}</p> : null;
      })}</li>)}</ul>
    </section>}
  </details>;
}

export default function ExamStudyPlan({ data, reviewCatalog, examAlignment: fullAlignment, examBlueprint, goalIndex, reviewSize }) {
  const topicSelection = useExamPlanTopic(data.categories, examBlueprint);
  const { profile: storedProfile, ready, persistence, saveProfile, clearProfile, saving: accountSaving, error: accountError, accountKey } = useExamProfile();
  const profile = ready ? normalizeExamProfile(storedProfile) : null;
  const details = getExamProfileDetails(profile);
  const key = profileKey(profile);
  const supplement = useExamPlanDetails({ goalIndex, reviewSize, profile, ready, accountKey, persistence });
  const examAlignment = supplement ? supplement.examAlignment : fullAlignment;
  const progress = useExamReviewProgress(supplement ? supplement.reviewCatalog : reviewCatalog);
  const planReady = !supplement || supplement.phase === "ready";
  const failed = supplement?.phase === "error";
  const goalCatalog = useRef(null);
  if (!goalCatalog.current || goalCatalog.current.blueprint !== examBlueprint || goalCatalog.current.alignment !== examAlignment || goalCatalog.current.index !== goalIndex) {
    goalCatalog.current = { blueprint: examBlueprint, alignment: examAlignment, index: goalIndex, value: buildExamGoalCatalog(examBlueprint, examAlignment, goalIndex) };
  }
  const goalProgress = useExamGoalProgress({ catalog: goalCatalog.current.value, profile, ready, persistence, accountKey, enabled: Boolean(examBlueprint) && planReady });
  // A changed control stays in place until the reading selection is applied
  // again. Marking must never remove the focused control or move the page.
  const [, redrawRetained] = useState(0);
  const retainedView = useRef(null);
  const retentionIdentity = [topicSelection.origin, topicSelection.selectionRevision, key, accountKey, persistence, ready, goalProgress.ready, goalCatalog.current.value];
  if (!retainedView.current || retentionIdentity.some((value, index) => retainedView.current.identity[index] !== value)) retainedView.current = { identity: retentionIdentity, ids: new Set() };
  const retained = retainedView.current;
  const stateFilter = topicSelection.stand;
  const filterReady = stateFilter === "alle" || goalProgress.ready;
  const inGoalScope = goal => Boolean(topicSelection.goal && (topicSelection.goal === "alle" || topicSelection.goal === goal.id));
  const matchesGoal = goal => inGoalScope(goal) && (stateFilter === "alle" || Boolean(stateFilter && goalProgress.ready && goalProgress.state(goal) === stateFilter));
  const focusedGoal = goalCatalog.current.value.profiles.get(key)?.get(retained.focusedId);
  if (focusedGoal && stateFilter && filterReady && !matchesGoal(focusedGoal)) retained.ids.add(focusedGoal.id);
  const showGoal = goal => Boolean(inGoalScope(goal) && stateFilter && filterReady && (matchesGoal(goal) || retained.ids.has(goal.id)));
  const readingProgress = { ...goalProgress,
    unavailable: failed,
    ready: goalProgress.ready && topicSelection.ready,
    retained: goal => retained.ids.has(goal.id) && !matchesGoal(goal),
    focus(goal, inside) {
      if (retainedView.current !== retained || !topicSelection.isCurrent() || !goalProgress.ready || goalCatalog.current.value.profiles.get(key)?.get(goal.id) !== goal) return;
      if (inside) retained.focusedId = goal.id;
      else if (retained.focusedId === goal.id) retained.focusedId = null;
    },
    set(goal, value) {
      if (!topicSelection.isCurrent()) return false;
      const changed = goalProgress.set(goal, value);
      if (changed && retainedView.current === retained && stateFilter && stateFilter !== "alle" && value !== stateFilter) { retained.ids.add(goal.id); redrawRetained(version => version + 1); }
      return changed;
    },
    reset() { return topicSelection.isCurrent() ? goalProgress.reset() : false; },
  };
  const [draft, setDraft] = useState(emptyDraft);
  const [notice, setNotice] = useState("");
  const [saveRequest, setSaveRequest] = useState(0);
  const mounted = useRef(false);
  const saving = useRef(false);
  const initialized = useRef(false);
  const dirty = useRef(false);
  const draftRevision = useRef(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const pendingFocus = useRef(null);
  const activeProfile = useRef({ key });
  if (activeProfile.current.key !== key) activeProfile.current = { key };
  const origin = activeProfile.current;
  const revision = draftRevision.current;
  const heading = useRef(null);
  const { focusSelection, cancelSelectionFocus } = useSelectionPageStart(origin, ready);
  function current() {
    const confirmed = getAccountExamSnapshot();
    return mounted.current && ready && !saving.current && !accountSaving && activeProfile.current === origin && draftRevision.current === revision
      && (persistence !== "account" || (confirmed.ready && confirmed.accountKey === accountKey && !confirmed.saving && profileKey(confirmed.profile) === key));
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; draftRevision.current++; pendingFocus.current = null; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    // Storage restoration and other live profile consumers may update the
    // selected target. A draft the person is editing always remains a draft.
    if (!initialized.current || !dirty.current) {
      initialized.current = true;
      draftRevision.current++;
      const next = profile || emptyDraft();
      draftRef.current = next;
      setDraft(next);
    }
  }, [ready, key]);
  useEffect(() => {
    if (!ready || pendingFocus.current?.key !== key || !mounted.current) return;
    pendingFocus.current = null;
    closePageMenu();
    focusSelection(heading.current);
  }, [ready, key, saveRequest, origin]);

  function changeCountry(value) {
    if (!current() || (value !== "" && !examCountries.some(country => country.code === value))) return;
    if (draftRef.current.country === value) return;
    pendingFocus.current = null;
    dirty.current = true;
    draftRevision.current++;
    const next = { country: value, region: "" };
    draftRef.current = next;
    setDraft(next);
    setNotice("");
  }
  function changeRegion(value) {
    if (!current()) return;
    const country = examCountries.find(item => item.code === draftRef.current.country);
    if (value !== "" && !country?.regions.some(region => region.code === value)) return;
    pendingFocus.current = null;
    dirty.current = true;
    draftRevision.current++;
    const next = { ...draftRef.current, region: value };
    draftRef.current = next;
    setDraft(next);
    setNotice("");
  }
  async function save(event) {
    event?.preventDefault();
    if (!current()) return;
    const next = normalizeExamProfile(draftRef.current);
    if (!next) { setNotice("Bitte Land und Prüfungsregion wählen."); return; }
    pendingFocus.current = { key: profileKey(next) };
    saving.current = true;
    let result;
    try { result = saveProfile(next); if (result && typeof result.then === "function") result = await result; }
    catch { result = false; }
    finally { saving.current = false; }
    if (!mounted.current) return;
    if (persistence === "account" && getAccountExamSnapshot().accountKey !== accountKey) { pendingFocus.current = null; return; }
    if (!result) { pendingFocus.current = null; setNotice("Das Prüfungsziel konnte nicht übernommen werden. Bitte erneut wählen."); return; }
    dirty.current = false;
    draftRevision.current++;
    setNotice("Prüfungsziel übernommen.");
    setSaveRequest(value => value + 1);
  }
  function clear() {
    if (!current()) return;
    pendingFocus.current = { key: "" };
    if (!clearProfile()) { pendingFocus.current = null; setNotice("Das Prüfungsziel konnte nicht entfernt werden."); return; }
    dirty.current = false;
    draftRevision.current++;
    draftRef.current = emptyDraft();
    setDraft(draftRef.current);
    setNotice("Prüfungsziel entfernt. Deine Lerninhalte und bisherigen Antworten bleiben erhalten.");
    setSaveRequest(value => value + 1);
  }
  function openSelection() { if (mounted.current && ready && activeProfile.current === origin) openPageMenu("exam-plan-country"); }
  const draftCountry = examCountries.find(country => country.code === draft.country);
  const countryData = (supplement?.countries || data.countries).find(country => country.code === profile?.country);
  const regionData = countryData?.regions.find(region => region.code === profile?.region);
  const alignment = ready && profile ? examAlignment?.regions?.find(item => item.country === profile.country && item.region === profile.region) : null;
  const isDraftValid = Boolean(normalizeExamProfile(draft));
  const canJump = details && regionData && alignment && topicSelection.goal && stateFilter && !accountSaving;
  const due = progress.phase === "ready" ? progress.summary.total.due : 0;
  function jump(event) {
    if (!canJump || retainedView.current !== retained || !current() || !topicSelection.isCurrent()) return;
    const button = event.currentTarget;
    if (!button?.isConnected) return;
    const target = button.ownerDocument.getElementById(button.getAttribute("aria-controls"));
    // A section jump keeps the current filters and URL. Cancel the second
    // scroll-to-top frame from a freshly confirmed profile or topic first.
    cancelSelectionFocus();
    topicSelection.jumpTo(target);
  }
  const candidateCategories = examBlueprint?.categories.filter(category => topicSelection.topic === "alle" || category.slug === topicSelection.topic) || [];
  const goalCategories = candidateCategories.map(category => ({ ...category, goals: category.goals.filter(showGoal), practiceCase: topicSelection.goal === "alle" ? category.practiceCase : null })).filter(category => category.goals.length);
  const candidateGoals = [...candidateCategories.flatMap(category => category.goals), ...(topicSelection.goal === "alle" ? alignment?.subjectAreas || [] : []).flatMap(area => area.goals)];
  const matchingGoals = filterReady && stateFilter && topicSelection.goal ? candidateGoals.filter(matchesGoal).length : null;
  const retainedGoals = candidateGoals.filter(goal => showGoal(goal) && !matchesGoal(goal)).length;
  const goalSourceIds = new Set(goalCategories.flatMap(category => category.goals.flatMap(goal => goal.sourceIds)));
  const visibleBlueprint = examBlueprint && goalCategories.length ? { categories: goalCategories, sources: examBlueprint.sources.filter(source => goalSourceIds.has(source.id)) } : null;

  return <LearningToolLayout title="Dein Prüfungsplan" description="Plane, was du für deine Prüfung lernen und vor Ort üben möchtest." icon="book" category="pruefung-sprache" headingOnly robots="noindex,follow">
    <PageMenu title="Prüfungsplan">
      <MenuChoice label="Lerngebiet" id="exam-plan-topic" value={topicSelection.topic || ""} disabled={!topicSelection.ready} aria-controls="exam-plan-learning" onChange={event => topicSelection.select(event.target.value)}>
        <option value="" disabled>Lerngebiet wählen</option><option value="alle">Alle Lerngebiete</option>{data.categories.map(category => <option key={category.slug} value={category.slug}>{category.title}</option>)}
      </MenuChoice>
      {examBlueprint && <MenuChoice label="Aufgabe" id="exam-plan-goal" value={topicSelection.goal || ""} disabled={!topicSelection.ready || !topicSelection.topic} aria-controls="exam-plan-learning" onChange={event => topicSelection.selectGoal(event.target.value)}>
        <option value="" disabled>Aufgabe wählen</option><option value="alle">Alle Aufgaben</option>{topicSelection.goalOptions.map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
      </MenuChoice>}
      {examBlueprint && <MenuChoice label="Lernstand" id="exam-plan-state" value={stateFilter || ""} disabled={!topicSelection.ready} aria-controls="exam-plan-learning" onChange={event => topicSelection.selectStand(event.target.value)}>
        <option value="" disabled>Lernstand wählen</option><option value="alle">Alle</option><option value="ueben">Üben</option><option value="offen">Offen</option><option value="erklaert">Erklärt</option>
      </MenuChoice>}
      {examBlueprint && <p className={styles.menuHint}>Wähle ein Lerngebiet und eine Aufgabe. Mit «Lernstand» filterst du auch die Lernziele deiner Region. Deine Markierungen bleiben erhalten.</p>}
      {topicSelection.error && <p role="alert">{topicSelection.error}</p>}
      <form onSubmit={save} aria-label="Prüfungsziel wählen">
        <label className={styles.field} htmlFor="exam-plan-country">Land<select id="exam-plan-country" value={draft.country} disabled={!ready || accountSaving} onChange={event => changeCountry(event.target.value)}><option value="">Land wählen</option>{examCountries.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}</select></label>
        <label className={styles.field} htmlFor="exam-plan-region">{draftCountry?.regionLabel || "Region"}<select id="exam-plan-region" value={draft.region} disabled={!ready || !draftCountry || accountSaving} onChange={event => changeRegion(event.target.value)}><option value="">Region wählen</option>{draftCountry?.regions.map(region => <option key={region.code} value={region.code}>{region.name}</option>)}</select></label>
        <p className={styles.menuHint}>Deine Auswahl gilt erst nach «Prüfungsziel speichern». Deine Antworten und bereits geöffnete Seiten bleiben erhalten.</p>
        <div className={styles.actions}><button type="submit" className={styles.button} disabled={!ready || !isDraftValid || accountSaving}>{accountSaving ? "Wird gespeichert …" : "Prüfungsziel speichern"}</button>{profile && persistence !== "account" && <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={!ready} onClick={clear}>Prüfungsziel entfernen</button>}</div>
      </form>
    </PageMenu>

    <section className={styles.section} aria-labelledby="exam-plan-target">
      <h2 ref={heading} id="exam-plan-target" tabIndex={-1}>{details ? `${details.region.name} · ${details.country.name}` : "Dein Prüfungsziel"}</h2>
      <p className={styles.lead}>{details ? "Hier übst du Fachwissen und das Jagdrecht deiner Region." : ready ? "Wähle dein Land und deine Prüfungsregion. Mit dem Fachwissen kannst du gleich beginnen." : "Dein Prüfungsziel wird geladen. Mit dem Fachwissen kannst du gleich beginnen."}</p>
      <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={!ready} onClick={openSelection}>{details ? "Prüfungsziel ändern" : "Prüfungsziel wählen"}</button>
      {canJump && <nav className={styles.planJumps} aria-label="Im Prüfungsplan">
        <button type="button" aria-controls={topicSelection.goal === "alle" ? "exam-plan-regional-exam" : "exam-plan-learning"} onClick={jump}>
          <AppIcon name="book" size={22} />{topicSelection.goal === "alle" ? "Prüfung" : "Lernweg"}
        </button>
        <button type="button" aria-controls="exam-plan-law" onClick={jump}><AppIcon name="law" size={22} />Recht</button>
        <button type="button" aria-controls="exam-plan-progress" onClick={jump}>
          <span><AppIcon name="refresh" size={22} />{due > 0 && <strong>{due} fällig</strong>}</span>Wiederholen
        </button>
      </nav>}
      {ready && <p className={styles.note}>{persistence === "account" ? "Dein Konto speichert dein Prüfungsziel auch für andere Geräte. Nach der Anmeldung gilt es für neue Seiten. Bereits geöffnete Rechtstexte bleiben erhalten." : persistence === "device" ? "Dein Prüfungsziel ist nur auf diesem Gerät gespeichert." : "Dein Prüfungsziel gilt nur in dieser Sitzung."}</p>}
      {(notice || accountError) && <p role="status">{notice || accountError}</p>}
      {ready && !planReady && (failed ? <div role="alert">
        <p>{supplement.outdated ? "Eine neue Version ist verfügbar. Aktualisiere die Seite für deinen Prüfungsplan." :
          `${details ? "Die Prüfungsdaten für " + details.region.name : "Die Wiederholungsdaten"} konnten nicht geladen werden. Die allgemeinen Lernziele und Lektionen sind weiterhin verfügbar.`}</p>
        <button type="button" className={styles.button} onClick={supplement.retry}>{supplement.outdated ? "Seite aktualisieren" : "Erneut laden"}</button>
      </div> : <p role="status">{details ? `Prüfungsdaten für ${details.region.name} werden geladen …` : "Wiederholung wird geladen …"}</p>)}
    </section>

    <section className={styles.section} aria-labelledby="exam-plan-learning">
      <h2 id="exam-plan-learning" ref={topicSelection.heading} tabIndex={-1}>Dein Lernweg{topicSelection.topic && topicSelection.topic !== "alle" ? ` · ${data.categories.find(category => category.slug === topicSelection.topic).title}` : ""}</h2>
      <p>Gemeinsames Fachwissen und regionales Recht für dein Prüfungsziel.</p>
      <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={!topicSelection.ready} onClick={topicSelection.open}>Lerngebiet wählen</button>
      {!topicSelection.topic && <p role="status">{topicSelection.ready ? "Dieses Lerngebiet ist nicht verfügbar. Wähle unten im Menü ein Lerngebiet oder alle Lerngebiete. Dein Prüfungsziel und deine bisherigen Antworten bleiben erhalten." : "Deine Lerngebiete werden geladen."}</p>}
      {examBlueprint && topicSelection.ready && topicSelection.topic && !topicSelection.goal && <p role="status">Diese Aufgabe ist in diesem Lerngebiet nicht verfügbar. Wähle unten im Menü eine Aufgabe oder Alle Aufgaben. Dein Prüfungsziel und deine Markierungen bleiben erhalten.</p>}
      {examBlueprint && topicSelection.ready && !stateFilter && <p role="status">Dieser Lernstand ist nicht verfügbar. Wähle unten im Menü Alle, Üben, Offen oder Erklärt. Deine Markierungen bleiben erhalten.</p>}
      {examBlueprint && stateFilter && !filterReady && <p role="status">{failed ? "Wähle «Alle», um die Lernziele ohne Lernstand zu lesen." : profile ? "Dein Lernstand wird geladen. Danach erscheinen die passenden Lernziele." : "Wähle dein Prüfungsziel, um nach deinem persönlichen Lernstand zu filtern. Unter Alle kannst du die Lernziele bereits lesen."}</p>}
      {examBlueprint && topicSelection.topic && matchingGoals !== null && <p className={styles.filterCount}>{matchingGoals} von {candidateGoals.length} {candidateGoals.length === 1 ? "Lernziel" : "Lernzielen"} {matchingGoals === 1 ? "passt" : "passen"} zur Auswahl.{retainedGoals > 0 ? ` ${retainedGoals} ${retainedGoals === 1 ? "geänderter Eintrag bleibt" : "geänderte Einträge bleiben"} sichtbar, bis du den Lernstand erneut wählst.` : ""}</p>}
      {examBlueprint && topicSelection.topic && matchingGoals === 0 && !retainedGoals && <p role="status">Keine Lernziele mit diesem Stand in deiner Auswahl. Wähle einen anderen Lernstand oder ein anderes Lerngebiet im Menü.</p>}
      {examBlueprint && <p className={styles.note}>Was erkennst du? Wie erklärst und begründest du es? Prüfe dich selbst. «Lektion lesen &amp; üben» öffnet den Text mit der passenden Übung. Der Kurscheck umfasst auch andere Lektionen. Die Kriterien sind Lernhilfen und keine amtlichen Bestehensregeln.</p>}
      {!examBlueprint && <ol className={styles.steps}><li><strong>Verstehen:</strong> Lies den Lerntext und erkläre den Zusammenhang mit eigenen Worten.</li><li><strong>Anwenden:</strong> Löse die zugehörigen Fragen. Prüfe auch bei einem Treffer, warum die anderen Antworten nicht passen.</li><li><strong>Wiederholen:</strong> Kehre zu offenen Fragen zurück und verknüpfe das Wissen mit einem eigenen Prüfungsfall.</li></ol>}

      <ul className={`${styles.categoryList}${topicSelection.topic && topicSelection.topic !== "alle" ? ` ${styles.focusedCategory}` : ""}`}>{data.categories.filter(category => (topicSelection.topic === "alle" || topicSelection.topic === category.slug) && (!examBlueprint || goalCategories.some(item => item.slug === category.slug))).map(category => {
        const status = progress.summary?.byCategory[category.slug];
        return <li key={category.slug}>
          <Link href={`/lernen/${category.slug}`} prefetch={false}>{category.title}</Link>
          {examBlueprint ? <ExamLearningGoals category={goalCategories.find(item => item.slug === category.slug)} profile={ready ? profile : null} goalProgress={readingProgress} /> : <p>{category.focus.join(" · ")}</p>}
          {status && <><p className={styles.reviewCount}>{status.answered ? `${status.answered} beantwortet · ${status.due} fällig · ${status.mistakes} zuletzt falsch` : "Noch keine Antworten im Wiederholungsverlauf"}</p>
            <div className={styles.links}>{status.due > 0 && <Link href={examReviewHref("faellig", category.slug)} prefetch={false} aria-label={`Fällige Fragen: ${category.title}`}>Wiederholen</Link>}{status.mistakes > 0 && <Link href={examReviewHref("fehler", category.slug)} prefetch={false} aria-label={`Fehler üben: ${category.title}`}>Fehler</Link>}</div></>}
        </li>;
      })}</ul>
      {examBlueprint && <section className={styles.goalProgress} aria-labelledby="exam-goal-progress">
        <h3 id="exam-goal-progress">Meine Selbstkontrolle</h3>
        {goalProgress.ready ? <>
          <dl className={styles.counts}><div><dt>Offen</dt><dd>{goalProgress.counts.offen}</dd></div><div><dt>Üben</dt><dd>{goalProgress.counts.ueben}</dd></div><div><dt>Erklärt</dt><dd>{goalProgress.counts.erklaert}</dd></div></dl>
          <p className={styles.menuHint}>Jedes Prüfungsziel hat eine eigene Liste. Hier zählen alle {goalProgress.counts.total} Lernziele, auch aus anderen Lerngebieten.</p>
          <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={!readingProgress.ready || !goalProgress.counts.ueben && !goalProgress.counts.erklaert} onClick={readingProgress.reset}>Diesen Stand zurücksetzen</button>
          <p className={styles.menuHint}>Deine Markierungen sind Selbstbewertungen, keine Prüfungsergebnisse; {goalProgress.persistence === "device" ? "sie bleiben nur auf diesem Gerät und werden nach erfolgreichem Abmelden entfernt." : "sie bleiben nur in dieser Sitzung."}</p>
        </> : <p role="status">{failed ? "Deine Markierungen bleiben erhalten." : profile ? "Deine Selbstkontrolle wird geladen …" : "Wähle dein Prüfungsziel, um deinen persönlichen Stand zu markieren."}</p>}
        {goalProgress.error && <p role="status">{goalProgress.error}</p>}
      </section>}
      <section aria-labelledby="exam-plan-progress" className={styles.progress}>
        <h3 id="exam-plan-progress" tabIndex={-1}>Deine Wiederholung</h3>
        {failed ? <p>Dein Wiederholungsstand ist gerade nicht verfügbar.</p> : progress.phase === "loading" ? <p role="status">Deine Antworten auf diesem Gerät werden geladen …</p> : progress.phase === "unavailable" ? <p role="status">Dein Wiederholungsstand ist hier gerade nicht lesbar. Du kannst die Lernkategorien weiterhin öffnen.</p> : <>
          <dl className={styles.counts}><div><dt>Beantwortet</dt><dd>{progress.summary.total.answered}</dd></div><div><dt>Fällig</dt><dd>{progress.summary.total.due}</dd></div><div><dt>Zuletzt falsch</dt><dd>{progress.summary.total.mistakes}</dd></div></dl>
          <div className={styles.links}>{progress.summary.total.due > 0 && <Link href={examReviewHref("faellig")} prefetch={false}>Fällige Fragen</Link>}{progress.summary.total.mistakes > 0 && <Link href={examReviewHref("fehler")} prefetch={false}>Fehler üben</Link>}<Link href={examReviewHref("gemischt")} prefetch={false}>Kurze Wissensrunde</Link></div>
        </>}
        <p className={styles.menuHint}>Jede in diesem Browser beantwortete Frage aus der gemeinsamen Wiederholung zählt einmal. Eine Frage kann fällig und zuletzt falsch beantwortet sein. Frühere Kursabschlüsse, Lernkarten und regionale Rechtsübungen zählen hier nicht mit. Die Zahlen zeigen weder den gesamten Prüfungsstoff noch deine Prüfungsreife. Der Verlauf bleibt auf diesem Gerät und wird beim Abmelden entfernt.</p>
      </section>
    </section>

    {alignment && topicSelection.goal === "alle" && <ExamRegionPreparation region={alignment} learningCatalog={examAlignment.learningCatalog} goalProgress={examBlueprint ? readingProgress : undefined} goalFilter={examBlueprint ? showGoal : undefined} filtered={Boolean(examBlueprint && stateFilter !== "alle")} />}

    {details && regionData && <section className={styles.section} aria-labelledby="exam-plan-law">
      <h2 id="exam-plan-law" tabIndex={-1}>Regionales Recht</h2>
      <p>{details.region.name} bestimmt deine Rechtsauswahl. {regionData.includesFederal ? "Das zugehörige Bundesrecht ist einmal einbezogen." : "Der Bestand bezieht sich auf das gewählte Bundesland."}</p>
      <dl className={styles.counts}><div><dt>Lesbare Originalpassagen</dt><dd>{regionData.totalArticleCount}</dd></div><div><dt>Eigene freigegebene Rechtsfragen</dt><dd>{regionData.totalQuestionCount}</dd></div></dl>
      <div className={styles.links}><Link href={examProfileLawHref(profile)} prefetch={false}>Recht lesen</Link><Link href={examProfileLawHref(profile, "uebung")} prefetch={false}>Recht üben</Link></div>
      <p className={styles.note}>Das sind ausgewählte eigene Lernfragen, kein amtlicher Originalkatalog und keine vollständige Abdeckung des örtlichen Prüfungsstoffs. Nur fachlich freigegebene Fragen sind enthalten. Recht, Prüfungsanforderungen und Termine zusätzlich bei der zuständigen Stelle prüfen. Ältere Originalkataloge sind nicht automatisch auf dem heutigen Rechtsstand.</p>
    </section>}

    <section className={styles.section} aria-labelledby="exam-plan-practice">
      <h2 id="exam-plan-practice">Wissen verknüpfen</h2>
      <div className={styles.links}><Link href="/quiz-app" prefetch={false}>Quiz</Link><Link href="/lernen/pruefungsgespraech" prefetch={false}>Prüfungsgespräch</Link><Link href="/lernen/lernkarten" prefetch={false}>Lernkarten</Link><Link href="/lernen/wildjahr" prefetch={false}>Wildjahr</Link><Link href="/lernen/spurenwerkstatt" prefetch={false}>Spuren</Link></div>
      <p>Erkläre im Prüfungsgespräch, was du gelernt hast. Teste dich mit Quiz und Lernkarten. Vergleiche deine Beobachtungen mit dem Wildjahr oder den Spuren. Dein Prüfungsziel ist eine Orientierung und kein amtlicher Lehrplan.</p>
    </section>

    <section className={styles.section} aria-labelledby="exam-plan-field">
      <h2 id="exam-plan-field">Praxis und örtliche Vorgaben</h2>
      <p>Praktische Ausbildung, betreute Waffenhandhabung, Schießnachweise, Erste-Hilfe-Ausbildung und örtliche Prüfungsanforderungen klärst du mit deiner Ausbildungs- und Prüfungsstelle. Digitales Lernen ersetzt diese Nachweise nicht. Ein gespeichertes Ziel und richtige Quizantworten sind weder eine Prüfungszulassung noch eine Jagdberechtigung.</p>
      {examBlueprint && <><h3>Mit deiner Ausbildungsstelle klären</h3><ul>
        <li><strong>Prüfungsjahr und Ablauf:</strong> Welche Fassung und welche praktischen Teilprüfungen gelten für deinen konkreten Weg? Notiere die amtliche Fundstelle und offene Rückfragen.</li>
        <li><strong>Betreutes Üben:</strong> Welche Handhabungs- und Schießaufgaben müssen unter qualifizierter Anleitung geübt werden? Lass dir deinen Stand praktisch rückmelden; ein erklärter Papierfall ist kein Leistungsnachweis.</li>
        <li><strong>Unterlagen:</strong> Welche Nachweise sind erforderlich, wer bestätigt sie und welche Stelle entscheidet über die Zulassung? Übertrage keine Unterlagenliste aus einer anderen Region.</li>
        <li><strong>Offene Lernziele:</strong> Benenne vor dem nächsten betreuten Termin eine konkrete Unsicherheit und den Teil, den du erneut zeigen oder erklären möchtest.</li>
      </ul></>}
    </section>
    {(regionData || visibleBlueprint) && <Sources region={regionData} federal={countryData?.federal} alignment={topicSelection.goal === "alle" ? alignment : null} blueprint={visibleBlueprint} />}
  </LearningToolLayout>;
}

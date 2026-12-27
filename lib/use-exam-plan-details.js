import { useEffect, useRef, useState } from "react";
import { getExamProfileDetails } from "./exam-profile";
import { unpackDailyReviewCatalog } from "./daily-review-catalog";

const text = value => typeof value === "string";
const strings = list => Array.isArray(list) && list.every(text);
const validSources = list => Array.isArray(list) && list.every(item => {
  if (!text(item?.title) || !text(item.publisher) || !text(item.url) || (item.notes && !text(item.notes))) return false;
  const url = new URL(item.url);
  return url.protocol === "https:" && !url.username && !url.password;
});
const validBlock = block => typeof block?.name === "string" && validSources(block.sources) && validSources(block.examResources);
const validGoal = goal => text(goal?.id) && text(goal.title) && text(goal.task) && strings(goal.selfCheck)
  && text(goal.courseTitle) && text(goal.lessonTitle) && typeof goal.regionalLaw === "boolean"
  && (!goal.caseText || text(goal.caseText)) && (!goal.followUp || text(goal.followUp))
  && (!goal.relatedLessons || (Array.isArray(goal.relatedLessons) && goal.relatedLessons.every(item => text(item?.lessonTitle) && text(item.href))));

function validFrame(frame, catalog) {
  if (!text(frame.summary) || !strings(frame.limits) || !validSources(frame.sources)
      || !frame.sources.every(item => text(item.id) && text(item.section))) return false;
  const ids = new Set(frame.sources.map(item => item.id));
  const supported = item => text(item?.label) && strings(item.sourceIds) && item.sourceIds.every(id => ids.has(id));
  if (!Array.isArray(frame.formats) || !frame.formats.every(supported)) return false;
  if (frame.subjectAreas && (!Array.isArray(frame.subjectAreas) || !frame.subjectAreas.every(area =>
    supported(area) && text(area.id) && text(area.limit) && Array.isArray(area.goals) && area.goals.every(validGoal)))) return false;
  if (frame.subjectAreas?.length) return true;
  if (!Array.isArray(frame.focus) || !strings(frame.moduleIds)
    || !frame.focus.every(item => text(item?.label) && text(item.detail) && strings(item.moduleIds))) return false;
  const starts = [...frame.moduleIds, ...frame.focus.flatMap(item => item.moduleIds)];
  return starts.every(id => Object.hasOwn(catalog, id) && catalog[id]?.id === id
    && text(catalog[id].title) && text(catalog[id].categoryTitle));
}

// Reject a different deployment, jurisdiction or learning-goal inventory
// before any regional copy becomes visible or any marks can be changed.
export function readExamPlanDetails(value, profile, goalIndex, reviewSize) {
  const invalid = () => { throw new Error("Prüfungsdaten passen nicht zur Auswahl"); };
  if (value?.version !== 1 || value.release !== (process.env.NEXT_PUBLIC_JL_RELEASE_ID || "")) invalid();
  const reviews = unpackDailyReviewCatalog(value.reviewCatalog);
  if (!reviews.length || reviews.length !== reviewSize || new Set(reviews.map(row => row.id)).size !== reviewSize) invalid();
  const { country, alignment, learningCatalog, reviewCatalog } = value;
  if (!profile) {
    if (country !== null || alignment !== null) invalid();
    return { reviewCatalog, countries: [], examAlignment: null };
  }
  const region = country?.regions?.[0];
  const expected = goalIndex[`${profile.country}:${profile.region}`];
  if (country?.code !== profile.country || !Array.isArray(country.regions) || country.regions.length !== 1
    || region?.code !== profile.region || region.name !== getExamProfileDetails(profile)?.region.name
    || !validBlock(region) || typeof region.includesFederal !== "boolean"
    || (region.includesFederal ? !validBlock(country.federal) : country.federal !== null)
    || ![region.totalArticleCount, region.totalQuestionCount].every(n => Number.isSafeInteger(n) && n >= 0)
    || alignment?.country !== profile.country || alignment.region !== profile.region
    || !learningCatalog || typeof learningCatalog !== "object" || Array.isArray(learningCatalog)
    || !validFrame(alignment, learningCatalog)) invalid();
  const actual = (alignment.subjectAreas || []).flatMap(area => area.goals.map(goal => goal.id));
  if (!expected || expected.length !== actual.length || actual.some((id, i) => id !== expected[i])) invalid();
  return { reviewCatalog, countries: [country], examAlignment: { regions: [alignment], learningCatalog } };
}

export default function useExamPlanDetails({ goalIndex, reviewSize, profile, ready, accountKey, persistence }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const view = useRef(null);
  const key = profile ? `${profile.country}:${profile.region}` : "";
  const identity = [goalIndex, reviewSize, ready, key, accountKey, persistence, attempt];
  if (!view.current || identity.some((item, i) => item !== view.current.identity[i])) view.current = { identity };
  const origin = view.current;
  useEffect(() => {
    if (!ready || !goalIndex) return;
    const controller = new AbortController();
    let live = true;
    const current = () => live && view.current === origin;
    const timer = setTimeout(() => {
      if (!current()) return;
      controller.abort();
      setResult({ origin, phase: "error" });
    }, 15000);
    async function load() {
      try {
        const query = profile ? "?" + new URLSearchParams({ country: profile.country, region: profile.region }) : "";
        const response = await fetch("/api/lernen/pruefungsplan" + query, {
          signal: controller.signal, cache: "no-store", credentials: "same-origin", redirect: "error",
        });
        if (!current() || controller.signal.aborted) return;
        if (!response.ok) throw new Error("Prüfungsplan nicht verfügbar");
        const body = await response.json();
        if (current() && !controller.signal.aborted) {
          if (body?.release && body.release !== (process.env.NEXT_PUBLIC_JL_RELEASE_ID || "")) {
            setResult({ origin, phase: "error", outdated: true });
          } else {
            setResult({ origin, phase: "ready", ...readExamPlanDetails(body, profile, goalIndex, reviewSize) });
          }
        }
      } catch {
        if (current() && !controller.signal.aborted) setResult({ origin, phase: "error" });
      } finally { clearTimeout(timer); }
    }
    origin.live = true;
    load();
    return () => { live = false; origin.live = false; clearTimeout(timer); controller.abort(); };
  }, [origin]);
  if (!goalIndex) return null;
  if (result?.origin !== origin) return { phase: "loading" };
  if (result.phase === "ready") return result;
  return { phase: "error", outdated: result.outdated, retry() {
    if (view.current !== origin || !origin.live) return;
    if (result.outdated) window.location.reload();
    else setAttempt(attempt + 1);
  } };
}

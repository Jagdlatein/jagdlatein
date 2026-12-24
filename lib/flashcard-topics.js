import { getLearningCategory } from "./learning-categories";
import { getLearningTopicLocation, learningTopicTree } from "./learning-topic-tree";

// Photo cards reference atlas records instead of courses. Bind only the six
// published photos to their existing atlas groups (dach-wildlife.js).
const photoGroups = new Map([
  ["art-rotwild", "schalenwild"],
  ["art-gamswild", "schalenwild"],
  ["art-schwarzwild", "schalenwild"],
  ["art-steinwild", "schalenwild"],
  ["art-damwild", "schalenwild"],
  ["art-fuchs", "hasen-raubsaeuger"],
]);

export function flashcardTopic(card) {
  if (card.kind === "photo") {
    const group = photoGroups.get(card.moduleId);
    return group && card.categoryId === "wildkunde" && card.id === `flash-photo-${card.moduleId.slice(4)}`
      ? `wildkunde/${group}` : null;
  }
  const location = getLearningTopicLocation(card.moduleId);
  return location && location.categorySlug === card.categoryId ? `${card.categoryId}/${location.groupId}` : null;
}

export function flashcardTopicCounts(cards) {
  const counts = {};
  for (const card of cards) {
    const topic = flashcardTopic(card);
    if (topic) counts[topic] = (counts[topic] || 0) + 1;
  }
  return counts;
}

export function flashcardDirectory(categories, cards, incomplete, topicCounts) {
  // The first package holds at most 24 cards. An absent card in that package
  // says nothing about whether the complete deck has cards for this topic.
  const counts = topicCounts || (!incomplete ? flashcardTopicCounts(cards) : null);
  return learningTopicTree.map(({ categorySlug: slug, groups }) => {
    const category = categories.find(item => item.id === slug);
    const count = category ? category.count : 0;
    return {
      slug, value: slug, title: getLearningCategory(slug).title, count,
      groups: groups.map(({ id, title }) => {
        const value = `${slug}/${id}`;
        return { id, title, value, count: counts ? counts[value] || 0 : count === 0 ? 0 : undefined };
      }),
    };
  });
}

export function flashcardTopicTitle(directory, value) {
  if (value === "all") return "Alle Lernkarten";
  const [slug] = (value || "").split("/");
  const category = directory.find(item => item.slug === slug);
  const group = category?.groups.find(item => item.value === value);
  return group ? `${category.title} · ${group.title}` : category?.title;
}

export function flashcardTopicQuery(value) {
  if (!value || typeof value !== "string") return {};
  const [kategorie, bereich] = value.split("/");
  return bereich ? { kategorie, bereich } : { kategorie };
}

export function validFlashcardTopic(slug, id) {
  return learningTopicTree.some(branch => branch.categorySlug === slug && branch.groups.some(group => group.id === id));
}

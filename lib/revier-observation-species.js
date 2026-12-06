const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const key = value => typeof value === "string" ? value.normalize("NFC").trim().toLocaleLowerCase("de-CH") : "";

// Only public routing metadata crosses the account page's server boundary.
// Source facts, laws, sources and private observation data are not projected.
export function projectRevierObservationSpecies(records) {
  if (!Array.isArray(records)) return Object.freeze([]);
  const seen = new Set(), projected = [];
  try {
    for (const record of records) {
      if (!record || typeof record !== "object") return Object.freeze([]);
      const { slug, name, aliases } = record;
      if (typeof slug !== "string" || !SLUG.test(slug) || typeof name !== "string" || !key(name) || !Array.isArray(aliases) || seen.has(slug)) return Object.freeze([]);
      const aliasCopy = [...aliases];
      if (aliasCopy.some(alias => typeof alias !== "string" || !key(alias))) return Object.freeze([]);
      seen.add(slug);
      projected.push(Object.freeze({ slug, name, aliases: Object.freeze(aliasCopy) }));
    }
  } catch { return Object.freeze([]); }
  return Object.freeze(projected);
}

export function createRevierObservationSpeciesMatcher(records) {
  const index = new Map();
  for (const record of projectRevierObservationSpecies(records)) {
    const target = Object.freeze({ slug: record.slug, name: record.name, href: `/wildkunde/${record.slug}` });
    for (const label of [record.name, ...record.aliases]) {
      const normalized = key(label);
      if (!index.has(normalized)) index.set(normalized, target);
      else if (index.get(normalized)?.slug !== record.slug) index.set(normalized, null);
    }
  }
  // An ambiguous key remains null even if another record repeats it later.
  return label => { const normalized = key(label); return normalized ? index.get(normalized) || null : null; };
}

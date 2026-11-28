export function summarizeRevierImport(territory, imported) {
  let additions = 0, unchanged = 0, conflicts = 0;
  for (const field of ['facilities', 'observations']) for (const incoming of imported[field]) {
    const previous = territory[field].find(item => item.id === incoming.id);
    if (!previous) additions++;
    else if (JSON.stringify(previous) === JSON.stringify(incoming)) unchanged++;
    else conflicts++;
  }
  return { additions, unchanged, conflicts, replacesBoundary: Boolean(imported.boundary && territory.boundary) };
}
export function mergeRevierImport(territory, imported, replaceExisting = false) {
  const result = { ...territory, boundary: imported.boundary || territory.boundary };
  for (const field of ['facilities', 'observations']) {
    const incoming = new Map(imported[field].map(item => [item.id, item]));
    result[field] = territory[field].map(item => replaceExisting && incoming.has(item.id) ? incoming.get(item.id) : item);
    const previous = new Set(territory[field].map(item => item.id));
    result[field].push(...imported[field].filter(item => !previous.has(item.id)));
  }
  return result;
}

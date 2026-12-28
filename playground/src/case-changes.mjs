// Compare only inside the tab. Never pass the document or the comparison key to the counter.
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}
function key(doc) {
  if (doc.kind === "refunds") {
    const histories = doc.histories?.map(h => JSON.stringify(stable(h.events))).sort();
    return JSON.stringify([doc.kind,doc.currency,stable(doc.requests),histories]);
  }
  if (doc.kind !== "cases" || !Array.isArray(doc.cases)) return null;
  // Ignore field selection, row IDs, row order and edits to the outcome labels.
  return JSON.stringify(doc.cases.map(c => JSON.stringify(stable(c.facts))).sort());
}
export function hasDifferentCases(raw, starter, samples, copied) {
  try {
    const current = key(JSON.parse(raw));
    if (!current || current === key(JSON.parse(starter))) return false;
    if (copied && current === key(JSON.parse(copied))) return false;
    return !Object.values(samples).some(example => current === key(example));
  } catch {
    return false;
  }
}

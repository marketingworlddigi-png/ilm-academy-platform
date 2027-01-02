/**
 * Which classes in a list overlap another class in the same list. A teacher's timetable should never have any (the database refuses to
 * create one, migration 73), but a clash made before that rule existed is still on the page, and the teacher should see it marked.
 * Back-to-back classes (one ends at 5:30, the next starts at 5:30) do not overlap.
 */
export function overlappingIds(rows: { id: string; starts_at: string; ends_at: string }[]): Set<string> {
  const sorted = rows
    .map((r) => ({ id: r.id, start: Date.parse(r.starts_at), end: Date.parse(r.ends_at) }))
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out = new Set<string>();
  // `open` holds the classes that have started and not ended yet; anything that starts before one of them ends overlaps it.
  let open: typeof sorted = [];
  for (const r of sorted) {
    open = open.filter((o) => o.end > r.start);
    for (const o of open) { out.add(o.id); out.add(r.id); }
    open.push(r);
  }
  return out;
}

// Class times as a student sees them. The academy schedules in Pakistan time, but a student in New York, London or Toronto reads a
// timetable in their own clock, so these helpers format every instant in whatever zone they are given (the browser's, on the
// student's pages). Pure functions with no React in them, so they can be tested directly.

/** The zone the server uses when it does not know the student's device (and for anyone with scripts switched off). */
export const ACADEMY_ZONE = "Asia/Karachi";

/** The device's own zone, or the academy's when the browser reports nothing or a name it cannot format. */
export function usableZone(zone: string | null | undefined): string {
  if (!zone) return ACADEMY_ZONE;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return ACADEMY_ZONE;
  }
}

/** "2026-12-21": the calendar day of an instant in a zone. Two classes on the same local day share a key. */
export const dayKeyIn = (zone: string, iso: string): string => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));

/** The day after a "YYYY-MM-DD" key, worked out on the calendar so a 23 or 25 hour day cannot skip or repeat a day. */
export function nextDayKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export const timeIn = (tag: string, zone: string, iso: string): string =>
  new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", hour12: true, timeZone: zone }).format(new Date(iso));

export const dayLabelIn = (tag: string, zone: string, iso: string): string =>
  new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(new Date(iso));

/** "America/New_York" as "America/New York": readable, and the underscore is not part of anyone's vocabulary. */
export const zoneLabel = (zone: string): string => zone.replace(/_/g, " ");

export type TimedRow = { starts_at: string; ends_at: string };
export type DayGroup<T> = { key: string; when: "today" | "tomorrow" | "later"; items: T[] };

/** Rows (already sorted by start) grouped by the day they fall on in `zone`, with today and tomorrow marked. */
export function groupByDay<T extends TimedRow>(rows: T[], zone: string, nowMs: number): DayGroup<T>[] {
  const today = dayKeyIn(zone, new Date(nowMs).toISOString());
  const tomorrow = nextDayKey(today);
  const groups: DayGroup<T>[] = [];
  for (const r of rows) {
    const key = dayKeyIn(zone, r.starts_at);
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, when: key === today ? "today" : key === tomorrow ? "tomorrow" : "later", items: [] }; groups.push(g); }
    g.items.push(r);
  }
  return groups;
}

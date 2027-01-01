import type { BatchRow } from "./classroom";
import { dayKey, fmtTime, TZ } from "./format";

// What the academy and platform dashboards say at the top: a greeting, today's date and which classes fall today. All in Pakistan time,
// the same clock every other date on the dashboards uses. Pure functions, so they can be tested without a database or a clock.

export function greeting(now: number = Date.now()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(new Date(now)));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Thursday 1 January". */
export const todayLine = (now: number = Date.now()): string =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(new Date(now));

export type TodayClass = { batch: BatchRow; at: string; time: string };

/**
 * The batches whose next class falls on today's date, earliest first. `next_class` is the first session that has not ended yet, so a
 * class that is on right now is still listed until it finishes. Null (the database cannot say yet) gives an empty list.
 */
export function classesToday(batches: BatchRow[] | null, now: number = Date.now()): TodayClass[] {
  if (!batches) return [];
  const today = dayKey(new Date(now).toISOString());
  return batches
    .filter((b): b is BatchRow & { next_class: string } => !!b.next_class && dayKey(b.next_class) === today)
    .sort((a, b) => a.next_class.localeCompare(b.next_class))
    .map((b) => ({ batch: b, at: b.next_class, time: fmtTime(b.next_class) }));
}

/** The soonest class after today, for the "next up" line when nothing is on today. Null when none is scheduled. */
export function nextClassAfterToday(batches: BatchRow[] | null, now: number = Date.now()): { batch: BatchRow; at: string } | null {
  if (!batches) return null;
  const today = dayKey(new Date(now).toISOString());
  let best: { batch: BatchRow; at: string } | null = null;
  for (const b of batches) {
    if (!b.next_class || dayKey(b.next_class) <= today) continue;
    if (!best || b.next_class < best.at) best = { batch: b, at: b.next_class };
  }
  return best;
}

/** "3 classes today" / "No classes today": the figure shown in the top band. */
export const classesTodayText = (n: number): string => (n === 0 ? "None today" : n === 1 ? "1 class" : `${n} classes`);

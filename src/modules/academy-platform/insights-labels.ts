// Insights (migration 44): the shape of what the database returns and the small sums the page does on it. No server-only import so tests can reach it.

export type InsightWeek = {
  week: string; students: number; enrolments: number; applications: number; questions: number; marked: number; present: number;
};

export type InsightBatch = {
  id: string; name: string; course: string | null; status: string; students: number; classes: number; marked: number; present: number; rate: number;
};

export type InsightCheckIn = { student_id: string; name: string; batch: string; absent: number; of: number; overdue_paisa: number };

export type Insights = {
  today: string;
  students_now: number;
  weeks: InsightWeek[];
  applications: { received: number; waiting: number; contacted: number; approved: number; rejected: number; withdrawn: number; median_hours: number | null };
  waiting: { applications: number; questions: number };
  batches: InsightBatch[];
  check_in: InsightCheckIn[];
  fees: { collected_30d: number; collected_prev_30d: number; overdue_paisa: number; overdue_fees: number; overdue_students: number };
  reviews: { count: number; average: number | null };
};

/** A whole-number percentage, or null when there is nothing to divide. */
export const percent = (part: number, whole: number): number | null => (whole > 0 ? Math.round((100 * part) / whole) : null);

/** Attendance over weeks [from, to): present and late marks against all marks that were not excused. */
export function windowRate(weeks: InsightWeek[], from: number, to: number): { rate: number | null; marked: number } {
  const slice = weeks.slice(Math.max(0, from), Math.max(0, to));
  const marked = slice.reduce((n, w) => n + w.marked, 0);
  const present = slice.reduce((n, w) => n + w.present, 0);
  return { rate: percent(present, marked), marked };
}

export const sumOf = (weeks: InsightWeek[], key: "students" | "enrolments" | "applications" | "questions", from = 0): number =>
  weeks.slice(from).reduce((n, w) => n + w[key], 0);

/** The top of a chart's scale: an even number a little above the largest value, so the middle gridline is a whole number too. */
export function niceMax(peak: number): number {
  if (!(peak > 0)) return 4;
  if (peak <= 10) return Math.max(2, Math.ceil(peak / 2) * 2);
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((s) => s * magnitude).find((s) => s >= peak);
  return step ?? 10 * magnitude;
}

/** "Rs 500 more than the 30 days before", or why there is no comparison. */
export function changeText(now: number, before: number, fmt: (n: number) => string): string {
  if (now === 0 && before === 0) return "Nothing collected in the last 60 days";
  if (before === 0) return "Nothing was collected in the 30 days before";
  if (now === before) return "The same as the 30 days before";
  return now > before ? `${fmt(now - before)} more than the 30 days before` : `${fmt(before - now)} less than the 30 days before`;
}

/** "4 hours", "1 day 6 hours", "3 days": how long a decision took. */
export function hoursText(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "No decisions yet";
  if (hours < 1) return "Under an hour";
  if (hours < 24) return `${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"}`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  const d = `${days} ${days === 1 ? "day" : "days"}`;
  return days >= 3 || rest === 0 ? d : `${d} ${rest} ${rest === 1 ? "hour" : "hours"}`;
}

export const plural = (n: number, one: string, many: string): string => `${n.toLocaleString("en-PK")} ${n === 1 ? one : many}`;

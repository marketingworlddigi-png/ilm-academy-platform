import { msg } from "@/lib/i18n/format";

// The Hifz diary (migration 40): the words, the shapes, and the small sums shared by the staff pages, the student page and the parent page.
// No server-only code here, so any page may import it.

export const HIFZ_KINDS = ["sabaq", "sabqi", "manzil"] as const;
export type HifzKind = (typeof HIFZ_KINDS)[number];
export const HIFZ_QUALITIES = ["excellent", "good", "fair", "weak"] as const;
export type HifzQuality = (typeof HIFZ_QUALITIES)[number];

/** Short names, as they head a column or a row. */
export const KIND_MSG: Record<HifzKind, string> = { sabaq: msg("Sabaq"), sabqi: msg("Sabqi"), manzil: msg("Manzil") };
/** What each one means, shown once on the page so a new parent is never left guessing. */
export const KIND_HELP_MSG: Record<HifzKind, string> = {
  sabaq: msg("Sabaq: the new lesson learnt today"),
  sabqi: msg("Sabqi: revision of the last few days"),
  manzil: msg("Manzil: revision of what was memorised earlier"),
};
export const QUALITY_MSG: Record<HifzQuality, string> = { excellent: msg("Excellent"), good: msg("Good"), fair: msg("Fair"), weak: msg("Weak") };
export const QUALITY_BADGE: Record<HifzQuality, "neutral" | "green" | "gold" | "danger"> = { excellent: "green", good: "neutral", fair: "gold", weak: "danger" };
/** The academy's dashboard is plain English. */
export const KIND_LABEL: Record<HifzKind, string> = { sabaq: "Sabaq (new lesson)", sabqi: "Sabqi (recent revision)", manzil: "Manzil (older revision)" };
export const QUALITY_LABEL: Record<HifzQuality, string> = { excellent: "Excellent", good: "Good", fair: "Fair", weak: "Weak" };

export type HifzEntry = {
  id: string; entry_date: string; kind: HifzKind; portion: string; lines: number | null; quality: HifzQuality; mistakes: number | null; note: string | null;
};

/** One line of the academy's overview: how a student has done over the last 30 days. */
export type HifzOverviewRow = {
  student_id: string; full_name: string; last_entry_on: string | null; last_sabaq_on: string | null; days_30: number; sabaq_lines_30: number; weak_30: number;
};

/** Entries grouped by day, newest day first. Within a day the order is sabaq, sabqi, manzil, whatever order the rows arrive in. */
export function groupByDay(rows: HifzEntry[]): { date: string; entries: HifzEntry[] }[] {
  const days = new Map<string, HifzEntry[]>();
  for (const r of rows) days.set(r.entry_date, [...(days.get(r.entry_date) ?? []), r]);
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, entries]) => ({ date, entries: [...entries].sort((x, y) => HIFZ_KINDS.indexOf(x.kind) - HIFZ_KINDS.indexOf(y.kind)) }));
}

export type HifzSummary = { days: number; sabaqLines: number; weak: number; lastSabaq: string | null };

/** The last 30 days (today and the 29 before) from a list of entries. `today` is a YYYY-MM-DD day key. */
export function summarize(rows: HifzEntry[], today: string): HifzSummary {
  const from = shiftDay(today, -29);
  const recent = rows.filter((r) => r.entry_date >= from && r.entry_date <= today);
  return {
    days: new Set(recent.map((r) => r.entry_date)).size,
    sabaqLines: recent.filter((r) => r.kind === "sabaq").reduce((s, r) => s + (r.lines ?? 0), 0),
    weak: recent.filter((r) => r.quality === "weak").length,
    lastSabaq: rows.filter((r) => r.kind === "sabaq").reduce<string | null>((m, r) => (m === null || r.entry_date > m ? r.entry_date : m), null),
  };
}

/** A YYYY-MM-DD day moved by whole days. Works in UTC so daylight saving can never move it. */
export function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

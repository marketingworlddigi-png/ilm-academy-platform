import { z } from "zod";

// One-to-one classes (migration 72): a class of a single student with their own teacher, days and time. It is a batch of kind
// "one_to_one" behind the scenes, so the timetable, the join link and attendance work exactly as for a group. Pure helpers, no database.

export type BatchKind = "group" | "one_to_one";

export const ONE_TO_ONE_LABEL = "One-to-one";
export const GROUP_LABEL = "Group";

/** "One-to-one" or "Group" for a batch; a batch read before migration 72 has no kind and is a group. */
export const kindLabel = (kind: string | null | undefined): string => (kind === "one_to_one" ? ONE_TO_ONE_LABEL : GROUP_LABEL);

export const isOneToOne = (kind: string | null | undefined): boolean => kind === "one_to_one";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the first date");

/** What the "Set up a one-to-one class" form sends (the days arrive separately, as several `weekdays` fields). */
export const oneToOneSchema = z.object({
  course_id: z.uuid("Choose a course"),
  teacher_id: z.uuid("Choose a teacher"),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose the time the class starts"),
  minutes: z.coerce.number({ error: "Choose how long each class lasts" }).int("Choose how long each class lasts").min(10, "A class lasts 10 minutes to 8 hours").max(480, "A class lasts 10 minutes to 8 hours"),
  from: date,
  weeks: z.coerce.number({ error: "Choose 1 to 52 weeks" }).int("Choose 1 to 52 weeks").min(1, "Choose 1 to 52 weeks").max(52, "Choose 1 to 52 weeks"),
  join_url: z.string().trim().max(500, "That link is too long").optional().refine((v) => !v || /^https:\/\/\S+$/.test(v), "The class link must start with https://").transform((v) => v || null),
});

export type OneToOneInput = z.infer<typeof oneToOneSchema> & { weekdays: number[] };

/** Days of the week (1 = Monday to 7 = Sunday) from the repeated form field; anything else is dropped and repeats are merged. */
export function parseWeekdays(values: unknown[]): number[] {
  const days = values.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  return [...new Set(days)].sort((a, b) => a - b);
}

/** Reads the form: the first thing wrong comes back as a sentence a person can act on. */
export function parseOneToOne(fields: Record<string, unknown>, weekdayValues: unknown[]): { ok: true; data: OneToOneInput } | { ok: false; message: string } {
  const weekdays = parseWeekdays(weekdayValues);
  if (weekdays.length === 0) return { ok: false, message: "Choose at least one day of the week." };
  const parsed = oneToOneSchema.safeParse(fields);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  return { ok: true, data: { ...parsed.data, weekdays } };
}

/** "Monday and Thursday at 17:00", for the confirmation after a class is set up. */
export function whenText(weekdays: number[], time: string, names: readonly [number, string][]): string {
  const list = weekdays.map((n) => names.find(([k]) => k === n)?.[1]).filter((x): x is string => !!x);
  const days = list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  return `${days} at ${time}`;
}

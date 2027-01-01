// When the Join button of a class works, and when the teacher's Start button stands out. One place, so the student's timetable, the teacher's
// list and the /join page (and migration 68's class_join, which uses the same 10 minutes) all agree.

/** A student can open the class from this many minutes before it starts. */
export const STUDENT_OPENS_BEFORE_MIN = 10;
/** The teacher's "Start class" becomes the main button this many minutes before the start. It never locks anyone out. */
export const TEACHER_HIGHLIGHT_BEFORE_MIN = 15;

const MINUTE = 60_000;
const ms = (t: string | number): number => (typeof t === "number" ? t : new Date(t).getTime());

/** "early": the class is not open to students yet. "open": it is. "ended": it is over. Sessions with a bad date read as "open". */
export type JoinPhase = "early" | "open" | "ended";

export function joinPhase(now: number, startsAt: string | number, endsAt: string | number, beforeMin = STUDENT_OPENS_BEFORE_MIN): JoinPhase {
  const s = ms(startsAt);
  const e = ms(endsAt);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return "open";
  if (now > e) return "ended";
  if (now < s - beforeMin * MINUTE) return "early";
  return "open";
}

/** The moment a student's button starts working, as a timestamp. */
export const opensAt = (startsAt: string | number, beforeMin = STUDENT_OPENS_BEFORE_MIN): number => ms(startsAt) - beforeMin * MINUTE;

/** True from 15 minutes before the start until the class ends: the teacher's Start button is the main button. */
export function teacherStartIsMain(now: number, startsAt: string | number, endsAt: string | number): boolean {
  const s = ms(startsAt);
  const e = ms(endsAt);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return true;
  return now >= s - TEACHER_HIGHLIGHT_BEFORE_MIN * MINUTE && now <= e;
}

/** True once the class is over, for the teacher's "Take attendance" state. */
export const classIsOver = (now: number, endsAt: string | number): boolean => Number.isFinite(ms(endsAt)) && now > ms(endsAt);

/** The address of the join page for one class. `base` is `href(locale, "/join")`, so it works in both site modes. */
export const joinHref = (base: string, sessionId: string): string => `${base}/${sessionId}`;

/**
 * What the join page should do with one person and one class. This is the same rule as `class_join` in migration 68 (the database
 * function is the one used when it exists; this copy answers when it has not been run yet, and is what the tests pin down).
 *   - a cancelled class never opens, for anyone;
 *   - teachers and people who run classes (`host`) are never held back by the clock;
 *   - a student is held back before the window opens ("early") and after the class is over ("ended");
 *   - with nothing to open, "no_link".
 */
export type JoinState = "open" | "early" | "ended" | "cancelled" | "no_link";

export function joinState(o: { now: number; startsAt: string | number; endsAt: string | number; status: string; link: string | null; host: boolean }): JoinState {
  if (o.status === "cancelled") return "cancelled";
  if (!o.host) {
    const phase = joinPhase(o.now, o.startsAt, o.endsAt);
    if (phase === "ended") return "ended";
    if (phase === "early") return "early";
  }
  return o.link ? "open" : "no_link";
}

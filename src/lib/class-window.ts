// When the Join and Start buttons of a class work. One place, so the student's timetable, the teacher's list and the /join page
// (and migration 70's class_join, which uses the same 10 minutes) all agree.

/** A class opens this many minutes before it starts, for everyone: students, the teacher and the academy's administrators alike. */
export const STUDENT_OPENS_BEFORE_MIN = 10;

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

/** True once the class is over, for the teacher's "Take attendance" state. */
export const classIsOver = (now: number, endsAt: string | number): boolean => Number.isFinite(ms(endsAt)) && now > ms(endsAt);

/** The address of the join page for one class. `base` is `href(locale, "/join")`, so it works in both site modes. */
export const joinHref = (base: string, sessionId: string): string => `${base}/${sessionId}`;

/**
 * What the join page should do with one person and one class. This is the same rule as `class_join` in migration 68 (the database
 * function is the one used when it exists; this copy answers when it has not been run yet, and is what the tests pin down).
 *   - a cancelled class never opens, for anyone;
 *   - nobody gets the link before the window opens ("early"): a teacher or an administrator waits for the same ten minutes as a student;
 *   - a student is also held back once the class is over ("ended"); a teacher or administrator (`host`) is not, because a lesson can run
 *     over and the person running it must be able to get back in;
 *   - with nothing to open, "no_link".
 */
export type JoinState = "open" | "early" | "ended" | "cancelled" | "no_link";

export function joinState(o: { now: number; startsAt: string | number; endsAt: string | number; status: string; link: string | null; host: boolean }): JoinState {
  if (o.status === "cancelled") return "cancelled";
  const phase = joinPhase(o.now, o.startsAt, o.endsAt);
  if (phase === "early") return "early";
  if (phase === "ended" && !o.host) return "ended";
  return o.link ? "open" : "no_link";
}

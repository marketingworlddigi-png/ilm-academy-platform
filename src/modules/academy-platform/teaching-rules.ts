// What a teacher may do with a class, and when. Kept apart from the database code so the rules are easy to test.

/** Attendance can be marked from this long before a class starts (the database function enforces the same hour). */
export const ATTENDANCE_OPENS_BEFORE_MS = 3600_000;

/** A class this old is no longer offered as "waiting for attendance" on the teacher's page (it can still be opened by its link). */
export const ATTENDANCE_LOOKBACK_MS = 14 * 24 * 3600_000;

export type TeacherSession = { id: string; status: "scheduled" | "held" | "cancelled"; starts_at: string; ends_at: string };

/** The moment attendance opens for a class. */
export function attendanceOpensAt(startsAt: string): Date {
  return new Date(Date.parse(startsAt) - ATTENDANCE_OPENS_BEFORE_MS);
}

/** Has attendance opened for this class? A class that is invalid or cancelled is never open. */
export function attendanceOpen(session: Pick<TeacherSession, "starts_at" | "status">, now: number): boolean {
  const starts = Date.parse(session.starts_at);
  if (!Number.isFinite(starts) || session.status === "cancelled") return false;
  return now >= starts - ATTENDANCE_OPENS_BEFORE_MS;
}

/** Classes whose attendance is still to be taken: scheduled, already open, and not older than two weeks. Newest first. */
export function sessionsToMark<T extends TeacherSession>(sessions: T[], now: number): T[] {
  return sessions
    .filter((s) => s.status === "scheduled" && attendanceOpen(s, now) && Date.parse(s.starts_at) >= now - ATTENDANCE_LOOKBACK_MS)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
}

/** Classes still to come, soonest first: scheduled and not yet finished. */
export function upcomingSessions<T extends TeacherSession>(sessions: T[], now: number): T[] {
  return sessions
    .filter((s) => s.status === "scheduled" && Date.parse(s.ends_at) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

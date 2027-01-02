import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isMissingMigration } from "./errors";
import { call } from "./data";
import type { BatchKind } from "./one-to-one";
import type { PlacementRow } from "./placements";

// Batches, the timetable and attendance (migration 32). Reads go through row-level security; every change goes through a function.

export type BatchStatus = "open" | "running" | "finished" | "archived";
export type { BatchKind };
export type SessionStatus = "scheduled" | "held" | "cancelled";
export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export type BatchRow = {
  id: string; academy_id: string; course_id: string | null; name: string; description: string | null; teacher_id: string | null;
  join_url: string | null; starts_on: string | null; ends_on: string | null; capacity: number | null; status: BatchStatus; created_at: string;
  students: number; next_class: string | null; course_title: string | null; teacher_name: string | null;
  /** New students of the batch's course join it automatically until it is full (migration 50; false before then). */
  auto_fill: boolean;
  /** A group batch, or a one-to-one class: a batch of exactly one student (migration 72; always "group" before then). */
  kind: BatchKind;
};

export type SessionRow = {
  id: string; batch_id: string; title: string; starts_at: string; ends_at: string; join_url: string | null; note: string | null; status: SessionStatus;
};

export type DirectoryRow = { user_id: string; full_name: string; status: string };
/** `roll_code` is the student's roll number (migration 71); absent until that is run. */
export type RosterRow = { student_id: string; full_name: string; status: "active" | "left"; joined_at: string; roll_code?: string | null };
export type SheetRow = { student_id: string; full_name: string; status: AttendanceStatus | null; note: string | null; roll_code?: string | null };
export type AttendanceReportRow = {
  student_id: string; full_name: string; held: number; present: number; late: number; absent: number; excused: number; percent: number | null;
};
export type MyAttendanceRow = {
  batch_id: string; batch_name: string; held: number; present: number; late: number; absent: number; excused: number; percent: number | null; next_class: string | null;
};

/** One batch a student is in (migration 67): its course, who teaches it, and when its next class is (null when none is scheduled). */
export type MyBatchRow = {
  batch_id: string; batch_name: string; course_title: string | null; teacher_name: string | null; next_class: string | null;
  /** "one_to_one" for a class of one (migration 72); missing or "group" otherwise. */
  batch_kind?: string | null;
};

/** A student enrolled in a course who is in no batch for it yet (migration 72), so the office can give them a class. */
export type WaitingRow = { student_id: string; full_name: string; roll_code: string | null; course_id: string; course_title: string; enrolled_at: string };

/** Two batches of the same teacher that have classes at the same time (migration 73). `clashes` counts the classes still to come. */
export type TeacherClashRow = {
  teacher_id: string; teacher_name: string; batch_a: string; batch_a_name: string; batch_b: string; batch_b_name: string;
  clashes: number; first_at: string; first_end: string;
};

/** A student who is in two batches that have classes at the same time (migration 74). `clashes` counts the classes still to come. */
export type StudentClashRow = {
  student_id: string; student_name: string; batch_a: string; batch_a_name: string; batch_b: string; batch_b_name: string;
  clashes: number; first_at: string; first_end: string;
};

const BATCH_COLS_BEFORE_50 = "id, academy_id, course_id, name, description, teacher_id, join_url, starts_on, ends_on, capacity, status, created_at";
const BATCH_COLS_BEFORE_72 = `${BATCH_COLS_BEFORE_50}, auto_fill`;
const BATCH_COLS = `${BATCH_COLS_BEFORE_72}, kind`;
const SESSION_COLS = "id, batch_id, title, starts_at, ends_at, join_url, note, status";
/** A batch row as the database returns it: auto_fill is missing until migration 50 is run, kind until migration 72. */
type RawBatch = Omit<BatchRow, "students" | "next_class" | "course_title" | "teacher_name" | "auto_fill" | "kind"> & { auto_fill?: boolean; kind?: string };

/** Names for pickers: the academy's students (active and suspended). Needs the students, classes or fees scope. */
export const getStudentDirectory = cache((academyId: string) => call<DirectoryRow[]>("student_directory", { p_academy: academyId }));

/** Every batch of the academy (archived ones last), each with its active head-count, next class and the names of its course and teacher. */
export const getBatches = cache(async (academyId: string): Promise<BatchRow[] | null> => {
  const supabase = await createClient();
  // The column list is a plain string (it changes with the migration), so the rows are typed by hand.
  const read = async (cols: string) => {
    const r = await supabase.from("academy_batches").select(cols).eq("academy_id", academyId).order("created_at", { ascending: false });
    return { data: r.data as unknown as RawBatch[] | null, error: r.error };
  };
  let { data, error } = await read(BATCH_COLS);
  // Migration 72 adds the kind and migration 50 the auto-fill switch; until they are run the page still works, without them.
  if (error && isMissingMigration(error)) ({ data, error } = await read(BATCH_COLS_BEFORE_72));
  if (error && isMissingMigration(error)) ({ data, error } = await read(BATCH_COLS_BEFORE_50));
  if (error) {
    if (!isMissingMigration(error)) console.error("batches read failed", error.code, error.message);
    return null;
  }
  const batches = data ?? [];
  if (!batches.length) return [];
  const ids = batches.map((b) => b.id);
  const courseIds = [...new Set(batches.map((b) => b.course_id).filter((x): x is string => !!x))];
  const teacherIds = [...new Set(batches.map((b) => b.teacher_id).filter((x): x is string => !!x))];
  const [members, upcoming, courses, people] = await Promise.all([
    supabase.from("batch_students").select("batch_id").in("batch_id", ids).eq("status", "active"),
    supabase.from("class_sessions").select("batch_id, starts_at").in("batch_id", ids).eq("status", "scheduled").gt("ends_at", new Date().toISOString()).order("starts_at"),
    courseIds.length ? supabase.from("courses").select("id, title").in("id", courseIds) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    teacherIds.length ? supabase.from("profiles").select("id, full_name").in("id", teacherIds) : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
  ]);
  const count = new Map<string, number>();
  for (const m of members.data ?? []) count.set(m.batch_id, (count.get(m.batch_id) ?? 0) + 1);
  const next = new Map<string, string>();
  for (const s of upcoming.data ?? []) if (!next.has(s.batch_id)) next.set(s.batch_id, s.starts_at);
  const title = new Map((courses.data ?? []).map((c) => [c.id, c.title as string]));
  const who = new Map((people.data ?? []).map((p) => [p.id, p.full_name as string | null]));
  const order: Record<string, number> = { running: 0, open: 1, finished: 2, archived: 3 };
  return batches
    .map((b): BatchRow => ({
      ...b,
      auto_fill: b.auto_fill === true,
      kind: b.kind === "one_to_one" ? "one_to_one" : "group",
      students: count.get(b.id) ?? 0, next_class: next.get(b.id) ?? null,
      course_title: b.course_id ? title.get(b.course_id) ?? null : null, teacher_name: b.teacher_id ? who.get(b.teacher_id) ?? null : null,
    }))
    .sort((a, b) => order[a.status] - order[b.status]);
});

/** Has migration 50 been run? The batch form shows the auto-fill switch only when it has. */
export const autoFillReady = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { error } = await supabase.from("academy_batches").select("auto_fill").limit(1);
  return !error;
});

export const getBatch = cache(async (academyId: string, batchId: string): Promise<BatchRow | null> => {
  const all = await getBatches(academyId);
  return all?.find((b) => b.id === batchId) ?? null;
});

export const getSessions = cache(async (batchId: string): Promise<SessionRow[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("class_sessions").select(SESSION_COLS).eq("batch_id", batchId).order("starts_at");
  return (data ?? []) as SessionRow[];
});

/** Classes in every batch of the academy between two instants, soonest first, each with its batch's name. */
export const getTimetable = cache(async (academyId: string, from: string, to: string): Promise<(SessionRow & { batch_name: string })[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("class_sessions").select(`${SESSION_COLS}, academy_batches(name)`)
    .eq("academy_id", academyId).gte("starts_at", from).lt("starts_at", to).order("starts_at").limit(300);
  return ((data ?? []) as unknown as (SessionRow & { academy_batches: { name: string } | { name: string }[] | null })[])
    .map(({ academy_batches, ...s }) => ({ ...s, batch_name: [academy_batches].flat()[0]?.name ?? "" }));
});

export const getSession = cache(async (batchId: string, sessionId: string): Promise<SessionRow | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("class_sessions").select(SESSION_COLS).eq("batch_id", batchId).eq("id", sessionId).maybeSingle();
  return (data ?? null) as SessionRow | null;
});

/** The roll numbers of the students in one batch (migration 71), by student id. Empty until that is run, so nothing shows a number yet. */
export const getRollCodes = cache(async (batchId: string): Promise<Map<string, string>> => {
  const rows = await call<{ student_id: string; roll_code: string | null }[]>("batch_roll_codes", { p_batch: batchId });
  const out = new Map<string, string>();
  for (const r of rows ?? []) if (r.roll_code) out.set(r.student_id, r.roll_code);
  return out;
});

export const getRoster = cache(async (batchId: string): Promise<RosterRow[] | null> => {
  const [rows, rolls] = await Promise.all([call<RosterRow[]>("batch_roster", { p_batch: batchId }), getRollCodes(batchId)]);
  return rows ? rows.map((r) => ({ ...r, roll_code: rolls.get(r.student_id) ?? null })) : rows;
});
/** The attendance sheet of one class. Pass the batch id too when it is known so the roll numbers can be shown beside the names. */
export const getSheet = cache(async (sessionId: string, batchId?: string): Promise<SheetRow[] | null> => {
  const [rows, rolls] = await Promise.all([call<SheetRow[]>("attendance_sheet", { p_session: sessionId }), batchId ? getRollCodes(batchId) : Promise.resolve(new Map<string, string>())]);
  return rows ? rows.map((r) => ({ ...r, roll_code: rolls.get(r.student_id) ?? null })) : rows;
});
/**
 * The students who clicked Join for one class (migration 68), as a set of user ids. Only a hint for the teacher: clicking is not the same as
 * being there, and nothing is ever marked from it. Empty until the migration is run, so the sheet simply shows no "Joined" tags.
 */
export const getJoined = cache(async (sessionId: string): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("class_joins").select("user_id").eq("session_id", sessionId);
  if (error) {
    if (!isMissingMigration(error)) console.error("class_joins read failed", error.code, error.message);
    return new Set();
  }
  return new Set((data ?? []).map((r) => String(r.user_id)));
});
export const getAttendanceReport = cache((batchId: string) => call<AttendanceReportRow[]>("batch_attendance_report", { p_batch: batchId }));
export const getMyAttendance = cache((academyId: string) => call<MyAttendanceRow[]>("my_attendance", { p_academy: academyId }));
/** The batches the signed-in student is in, with their course and teacher (migration 67). Null until that migration is run. */
export const getMyBatches = cache((academyId: string) => call<MyBatchRow[]>("my_batches", { p_academy: academyId }));

/** Students who are enrolled in a course but in no batch for it yet (migration 72). Null before the migration is run or when the caller may not see it. */
export const getWaitingForClass = cache((academyId: string) => call<WaitingRow[]>("waiting_for_class", { p_academy: academyId }));

/** Classes still to come where one teacher is booked twice at the same time (migration 73). Null before the migration is run or when the caller may not see it. */
export const getTeacherClashes = cache((academyId: string) => call<TeacherClashRow[]>("academy_teacher_clashes", { p_academy: academyId }));

/** Classes still to come where one student is in two batches at the same time (migration 74). Null before the migration is run or when the caller may not see it. */
export const getStudentClashes = cache((academyId: string) => call<StudentClashRow[]>("academy_student_clashes", { p_academy: academyId }));

/**
 * Which course, batch and teacher every student has (migration 66). Null until that migration is run, so callers fall back to the old
 * view; an empty list is a real answer (nobody is placed anywhere yet).
 */
export const getStudentPlacements = cache((academyId: string) => call<PlacementRow[]>("academy_student_placements", { p_academy: academyId }));

/** People a batch can be given to: the owner, administrators and teachers of the academy. */
export const getTeachingStaff = cache(async (academyId: string): Promise<{ user_id: string; full_name: string | null; role: string }[]> => {
  const team = await call<{ user_id: string; full_name: string | null; role: string; status: string }[]>("academy_team", { p_academy: academyId });
  return (team ?? []).filter((m) => m.status === "active");
});

export const BATCH_LABEL: Record<BatchStatus, string> = { open: "Open for students", running: "Running", finished: "Finished", archived: "Archived" };
export const BATCH_TONE: Record<BatchStatus, "ok" | "info" | "neutral" | "warn"> = { open: "info", running: "ok", finished: "neutral", archived: "neutral" };
export const SESSION_LABEL: Record<SessionStatus, string> = { scheduled: "Scheduled", held: "Held", cancelled: "Cancelled" };
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };

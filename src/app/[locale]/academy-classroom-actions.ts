"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { fromLocalInput } from "@/modules/academy-platform/format";
import { finish, localeOf, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// Batches, the timetable and attendance. Each action finds the academy (or batch) from an id, then calls a database function that
// checks who may do it. Times typed into the forms are Pakistan time.

const first = firstIssue;
const blank = (v: unknown) => (v === "" || v == null ? null : v);
const optId = z.preprocess(blank, z.uuid("Choose from the list").nullable());
const optDate = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").nullable());
const optInt = (min: number, max: number, msg: string) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number({ error: msg }).int(msg).min(min, msg).max(max, msg).nullable());

/** A batch is named in the form by id; its academy's slug gives the page to come back to. */
async function batchCtx(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("batch_id"));
  const { data } = id.success ? await supabase.from("academy_batches").select("id, academies!inner(slug)").eq("id", id.data).maybeSingle() : { data: null };
  const academy = data && [data.academies].flat()[0];
  if (!id.success || !data || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  return { l, supabase, batchId: id.data, back: `/academy/${academy.slug}/classes/${id.data}`, base: `/academy/${academy.slug}` };
}

// ------------------------------------------------------------------ batches

const batchSchema = z.object({
  name: z.string().trim().min(2, "Give the batch a name of 2 to 80 characters").max(80, "Give the batch a name of 2 to 80 characters"),
  course_id: optId,
  teacher_id: optId,
  join_url: z.string().trim().max(500, "That link is too long").optional().refine((v) => !v || /^https:\/\/\S+$/.test(v), "The class link must start with https://").transform((v) => v || null),
  starts_on: optDate,
  ends_on: optDate,
  capacity: optInt(1, 1000, "Capacity is a whole number from 1 to 1000"),
  description: z.string().trim().max(500, "Keep the description under 500 characters").optional().transform((v) => v || null),
  status: z.enum(["open", "running", "finished", "archived"], { error: "Choose a status" }).default("open"),
  // A ticked box arrives as "on"; an unticked one is not sent at all.
  auto_fill: z.preprocess((v) => v === "on" || v === "1" || v === "true", z.boolean()),
});

export async function saveBatch(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const editing = idSchema.safeParse(fd.get("batch_id"));
  const here = editing.success ? `${base}/classes/${editing.data}` : `${base}/classes`;
  const parsed = batchSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", first(parsed.error));
  const d = parsed.data;
  const { data, error } = await supabase.rpc("save_batch", {
    p_academy: academyId, p_id: editing.success ? editing.data : null, p_name: d.name, p_course: d.course_id, p_teacher: d.teacher_id,
    p_join_url: d.join_url, p_starts_on: d.starts_on, p_ends_on: d.ends_on, p_capacity: d.capacity, p_description: d.description, p_status: d.status,
    // Sent only when ticked: leaving it out means "off" in the new function and keeps working before migration 50 is run.
    ...(d.auto_fill ? { p_auto_fill: true } : {}),
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, editing.success ? here : `${base}/classes/${String(data)}`, "notice", editing.success ? "Batch saved." : "Batch created. Add its students and its timetable below.");
}

export async function addBatchStudents(fd: FormData) {
  const { l, supabase, batchId, back } = await batchCtx(fd);
  const ids = z.array(z.uuid()).safeParse(fd.getAll("students").map(String));
  if (!ids.success || ids.data.length === 0) return finish(l, back, "error", "Tick at least one student.");
  const { data, error } = await supabase.rpc("add_batch_students", { p_batch: batchId, p_students: ids.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  const n = Number(data ?? 0);
  return finish(l, back, "notice", n === 0 ? "They were already in this batch." : `${n} student${n === 1 ? "" : "s"} added. If the batch has a course, they are enrolled in it too. They can now see the timetable and class link.`);
}

export async function removeBatchStudent(fd: FormData) {
  const { l, supabase, batchId, back } = await batchCtx(fd);
  const student = idSchema.safeParse(fd.get("student_id"));
  if (!student.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("remove_batch_student", { p_batch: batchId, p_student: student.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Removed from this batch. Their past attendance is kept.");
}

// ------------------------------------------------------------------ timetable

const weeklySchema = z.object({
  title: z.string().trim().min(2, "Give the classes a title of 2 to 140 characters").max(140, "Give the classes a title of 2 to 140 characters"),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose the time the class starts"),
  minutes: z.coerce.number({ error: "Choose how long each class lasts" }).int().min(10, "A class lasts 10 minutes to 8 hours").max(480, "A class lasts 10 minutes to 8 hours"),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the first date"),
  weeks: z.coerce.number({ error: "Choose 1 to 52 weeks" }).int().min(1, "Choose 1 to 52 weeks").max(52, "Choose 1 to 52 weeks"),
  join_url: z.string().trim().max(500).optional().refine((v) => !v || /^https:\/\/\S+$/.test(v), "The class link must start with https://").transform((v) => v || null),
});

export async function scheduleWeekly(fd: FormData) {
  const { l, supabase, batchId, back } = await batchCtx(fd);
  const days = fd.getAll("weekdays").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  if (days.length === 0) return finish(l, back, "error", "Choose at least one day of the week.");
  const parsed = weeklySchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const d = parsed.data;
  const { data, error } = await supabase.rpc("schedule_sessions", {
    p_batch: batchId, p_title: d.title, p_weekdays: days, p_start_time: d.start_time, p_minutes: d.minutes, p_from: d.from,
    p_weeks: d.weeks, p_timezone: "Asia/Karachi", p_join_url: d.join_url,
  });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  const n = Number(data ?? 0);
  return finish(l, back, "notice", n === 0 ? "Those classes were already on the timetable." : `${n} class${n === 1 ? "" : "es"} added to the timetable.`);
}

const sessionSchema = z.object({
  title: z.string().trim().min(2, "Give the class a title of 2 to 140 characters").max(140, "Give the class a title of 2 to 140 characters"),
  starts_at: z.string().min(1, "Choose the date and time of the class"),
  minutes: z.coerce.number({ error: "Choose how long the class lasts" }).int().min(10, "A class lasts 10 minutes to 8 hours").max(480, "A class lasts 10 minutes to 8 hours"),
  join_url: z.string().trim().max(500).optional().refine((v) => !v || /^https:\/\/\S+$/.test(v), "The class link must start with https://").transform((v) => v || null),
  note: z.string().trim().max(500, "Keep the note under 500 characters").optional().transform((v) => v || null),
  status: z.enum(["scheduled", "held", "cancelled"]).default("scheduled"),
});

export async function saveSession(fd: FormData) {
  const { l, supabase, batchId, back } = await batchCtx(fd);
  const parsed = sessionSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const starts = fromLocalInput(parsed.data.starts_at);
  if (!starts) return finish(l, back, "error", "Choose the date and time of the class.");
  const id = idSchema.safeParse(fd.get("session_id"));
  const { error } = await supabase.rpc("save_session", {
    p_batch: batchId, p_id: id.success ? id.data : null, p_title: parsed.data.title, p_starts_at: starts, p_minutes: parsed.data.minutes,
    p_join_url: parsed.data.join_url, p_note: parsed.data.note, p_status: parsed.data.status,
  });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", id.success ? (parsed.data.status === "cancelled" ? "Class cancelled. Students are told." : "Class saved.") : "Class added to the timetable.");
}

export async function deleteSession(fd: FormData) {
  const { l, supabase, back } = await batchCtx(fd);
  const id = idSchema.safeParse(fd.get("session_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("delete_session", { p_id: id.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Class removed from the timetable.");
}

// ------------------------------------------------------------------ attendance

export async function markAttendance(fd: FormData) {
  const { l, supabase, back } = await batchCtx(fd);
  const session = idSchema.safeParse(fd.get("session_id"));
  const here = session.success ? `${back}/attendance/${session.data}` : back;
  if (!session.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const marks: { student_id: string; status: string; note: string }[] = [];
  for (const id of fd.getAll("student_id").map(String)) {
    const status = String(fd.get(`status_${id}`) ?? "");
    if (!z.uuid().safeParse(id).success || !["present", "late", "absent", "excused"].includes(status)) continue;
    marks.push({ student_id: id, status, note: String(fd.get(`note_${id}`) ?? "").trim().slice(0, 200) });
  }
  if (marks.length === 0) return finish(l, here, "error", "Mark at least one student.");
  const { data, error } = await supabase.rpc("mark_attendance", { p_session: session.data, p_marks: marks });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, back, "notice", `Attendance saved for ${Number(data ?? marks.length)} students.`);
}

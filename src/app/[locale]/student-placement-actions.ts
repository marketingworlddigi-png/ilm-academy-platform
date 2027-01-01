"use server";
import { revalidatePath } from "next/cache";
import { routePath } from "@/lib/i18n/config";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { isMissingMigration, platformErrorMessage } from "@/modules/academy-platform/errors";
import { parseOneToOne, whenText } from "@/modules/academy-platform/one-to-one";
import { parseTarget } from "@/modules/academy-platform/placements";
import { WEEKDAYS } from "@/modules/academy-platform/format";
import { academyCtx } from "./academy-ctx";
import { finish, raw } from "./admin/action-utils";

// Putting a student in a course and a batch from the student's own page. The database does the real checking and the permission test
// (the students scope to enrol, the classes scope to use a batch); this reads the form and brings the result back.

const NEEDS_72 = "One-to-one classes need a database update (migration 72) that has not been run yet. Ask the platform team to run it.";
const NEEDS_UPDATE = "This part of the dashboard needs a database update (migration 66) that has not been run yet. Ask the platform team to run it.";

async function studentCtx(fd: FormData) {
  const ctx = await academyCtx(fd);
  const student = idSchema.safeParse(fd.get("user_id"));
  if (!student.success) return finish(ctx.l, ctx.base, "error", NOT_FOUND_OR_DENIED);
  return { ...ctx, student: student.data, back: `${ctx.base}/students/${student.data}/classes` };
}

function refresh(c: { l: Parameters<typeof routePath>[0]; base: string; back: string }) {
  revalidatePath(routePath(c.l, `${c.base}/students`));
  revalidatePath(routePath(c.l, c.back));
  revalidatePath(routePath(c.l, `${c.base}/classes`));
}

/** Enrol the student in a course, put them in a batch, or move them to another batch of the same course. */
export async function placeStudent(fd: FormData) {
  const c = await studentCtx(fd);
  const target = parseTarget(fd.get("target"));
  if (!target) return finish(c.l, c.back, "error", "Choose a batch or a course first.");
  const { error } = await c.supabase.rpc("place_student", {
    p_academy: c.academyId, p_student: c.student, p_course: target.course, p_batch: target.batch,
  });
  if (error) return finish(c.l, c.back, "error", isMissingMigration(error) ? NEEDS_UPDATE : platformErrorMessage(error));
  refresh(c);
  return finish(c.l, c.back, "notice", target.batch ? "Saved. The student is in that batch now." : "Enrolled. If a batch of that course fills itself they are already in it; otherwise choose one below.");
}

/** Take the student out of a batch. They stay enrolled in the course. */
export async function takeOutOfBatch(fd: FormData) {
  const c = await studentCtx(fd);
  const batch = idSchema.safeParse(fd.get("batch_id"));
  if (!batch.success) return finish(c.l, c.back, "error", NOT_FOUND_OR_DENIED);
  const { error } = await c.supabase.rpc("remove_batch_student", { p_batch: batch.data, p_student: c.student });
  if (error) return finish(c.l, c.back, "error", platformErrorMessage(error));
  refresh(c);
  return finish(c.l, c.back, "notice", "Taken out of the batch. They are still enrolled in the course.");
}

/**
 * Set up a one-to-one class for the student in one step: their own teacher, days and time. The database makes the class (a batch of
 * one), enrols the student, takes them out of a group of the same course and lays out the weekly timetable, or does none of it.
 * Times typed here are Pakistan time, like every other timetable form.
 */
export async function setupOneToOne(fd: FormData) {
  const c = await studentCtx(fd);
  const read = parseOneToOne(raw(fd), fd.getAll("weekdays"));
  if (!read.ok) return finish(c.l, c.back, "error", read.message);
  const d = read.data;
  const { error } = await c.supabase.rpc("setup_one_to_one", {
    p_academy: c.academyId, p_student: c.student, p_course: d.course_id, p_teacher: d.teacher_id, p_weekdays: d.weekdays,
    p_start_time: d.start_time, p_join_url: d.join_url, p_minutes: d.minutes, p_from: d.from, p_weeks: d.weeks, p_timezone: "Asia/Karachi",
  });
  if (error) return finish(c.l, c.back, "error", isMissingMigration(error) ? NEEDS_72 : platformErrorMessage(error));
  refresh(c);
  return finish(c.l, c.back, "notice", `One-to-one class set up: ${whenText(d.weekdays, d.start_time, WEEKDAYS)} for ${d.weeks} week${d.weeks === 1 ? "" : "s"}. The student and the teacher can see it on their dashboards.`);
}

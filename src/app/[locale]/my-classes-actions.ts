"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href } from "@/lib/i18n/config";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { getMyBatch } from "@/modules/academy-platform/teaching";
import { attendanceOpen } from "@/modules/academy-platform/teaching-rules";
import { currentTime } from "@/modules/academy-platform/format";
import { finish, localeOf } from "./admin/action-utils";

// A teacher takes attendance for the classes of their own batches. The page they use is /my-classes, not the academy dashboard, so
// this is a separate action from the staff one: it never sends a teacher to a staff address they cannot open. The database function
// (mark_attendance) checks again that this person runs the batch, so nothing here is the only guard.

const STATUSES = ["present", "late", "absent", "excused"];

export async function markMyAttendance(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, "/my-classes")));

  const batchId = idSchema.safeParse(fd.get("batch_id"));
  const sessionId = idSchema.safeParse(fd.get("session_id"));
  if (!batchId.success || !sessionId.success) return finish(l, "/my-classes", "error", NOT_FOUND_OR_DENIED);

  const mine = await getMyBatch(user.id, batchId.data);
  const session = mine?.sessions.find((s) => s.id === sessionId.data);
  if (!mine || !session) return finish(l, "/my-classes", "error", NOT_FOUND_OR_DENIED);
  const here = `/my-classes/${mine.batch.id}/attendance/${session.id}`;
  if (!attendanceOpen(session, currentTime())) return finish(l, here, "error", "Attendance opens an hour before the class starts.");

  // Only students who are in this batch are marked; anything else in the form is ignored.
  const inBatch = new Set(mine.roster.map((r) => r.student_id));
  const marks: { student_id: string; status: string; note: string }[] = [];
  for (const id of fd.getAll("student_id").map(String)) {
    const status = String(fd.get(`status_${id}`) ?? "");
    if (!z.uuid().safeParse(id).success || !inBatch.has(id) || !STATUSES.includes(status)) continue;
    marks.push({ student_id: id, status, note: String(fd.get(`note_${id}`) ?? "").trim().slice(0, 200) });
  }
  if (marks.length === 0) return finish(l, here, "error", "Mark at least one student.");

  const { data, error } = await supabase.rpc("mark_attendance", { p_session: session.id, p_marks: marks });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, "/my-classes", "notice", `Attendance saved for ${Number(data ?? marks.length)} ${marks.length === 1 ? "student" : "students"}.`);
}

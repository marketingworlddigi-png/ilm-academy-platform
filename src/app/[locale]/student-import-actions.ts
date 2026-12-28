"use server";
import { revalidatePath } from "next/cache";
import { routePath } from "@/lib/i18n/config";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { parseStudentCsv, type ImportState } from "@/modules/academy-platform/student-csv";
import { addedMessage, checkStudent, readAddStudent, studentRow, type AddStudentState } from "@/modules/academy-platform/student-add";
import { finish, localeOf } from "./admin/action-utils";

// Adding students from a spreadsheet. The database does the real checking and the permission test (the students scope); this reads the
// file, passes the rows on and brings the result back for the page to show.

const MAX_BYTES = 512 * 1024;

/** Excel's "Unicode Text" and some phones save as UTF-16: read that too, so Urdu names survive. */
function decode(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  return new TextDecoder("utf-8").decode(b);
}

const fail = (message: string): ImportState => ({ status: "error", message });

export async function importStudents(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);

  const academy = idSchema.safeParse(fd.get("academy_id"));
  if (!academy.success) return fail(NOT_FOUND_OR_DENIED);
  const optional = (name: string) => {
    const v = String(fd.get(name) ?? "").trim();
    return v === "" ? null : idSchema.safeParse(v);
  };
  const course = optional("course_id");
  const batch = optional("batch_id");
  if (course && !course.success) return fail("Choose one of your courses from the list.");
  if (batch && !batch.success) return fail("Choose one of your batches from the list.");

  // A chosen file wins; otherwise whatever was pasted into the box.
  let text = "";
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) return fail("That file is too large. Keep it under 500 KB: a list of 500 students is far smaller than that.");
    text = decode(await file.arrayBuffer());
  } else {
    text = String(fd.get("pasted") ?? "").slice(0, MAX_BYTES);
  }
  if (!text.trim()) return fail("Choose a file or paste your list of students first.");

  const parsed = parseStudentCsv(text);
  if ("error" in parsed) return fail(parsed.error);

  const { data, error } = await supabase.rpc("import_students", {
    p_academy: academy.data, p_rows: parsed.rows, p_course: course?.success ? course.data : null, p_batch: batch?.success ? batch.data : null,
  });
  if (error) return fail(platformErrorMessage(error));

  const r = (data ?? {}) as { rows?: number; joined?: number; waiting?: number; skipped?: number; problems?: { row: number; email: string; reason: string }[] };
  const { data: found } = await supabase.from("academies").select("slug").eq("id", academy.data).maybeSingle();
  if (found?.slug) {
    revalidatePath(routePath(l, `/academy/${found.slug}/students`));
    revalidatePath(routePath(l, `/academy/${found.slug}/students/import`));
  }
  return {
    status: "done",
    rows: r.rows ?? parsed.rows.length, joined: r.joined ?? 0, waiting: r.waiting ?? 0, skipped: r.skipped ?? 0,
    // The database counts rows from 1 among the ones it was given; the person thinks in lines of their own file.
    problems: (r.problems ?? []).map((p) => ({ line: parsed.lineOf[p.row - 1] ?? p.row, email: p.email, reason: p.reason })),
  };
}

/** Takes someone off the waiting list, so they no longer join the academy when they sign up. */
export async function cancelPreregistration(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const academy = idSchema.safeParse(fd.get("academy_id"));
  const id = idSchema.safeParse(fd.get("id"));
  const { data } = academy.success ? await supabase.from("academies").select("slug").eq("id", academy.data).maybeSingle() : { data: null };
  if (!academy.success || !id.success || !data) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const path = `/academy/${data.slug}/students/import`;
  const { error } = await supabase.rpc("cancel_preregistration", { p_id: id.data });
  if (error) return finish(l, path, "error", platformErrorMessage(error));
  return finish(l, path, "notice", "Taken off the waiting list.");
}

/**
 * Adds one student by hand, from the "Add a student" page. It goes through the same database function as the spreadsheet import (one line),
 * so the rules are the same: someone with an account joins at once, someone without one waits and joins when they first sign in with that
 * email. When the person came from a request, that request can be marked as answered in the same step.
 */
export async function addStudent(_prev: AddStudentState, fd: FormData): Promise<AddStudentState> {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const fields = readAddStudent(fd);
  const fail = (message: string): AddStudentState => ({ status: "error", message, fields });

  const academy = idSchema.safeParse(fd.get("academy_id"));
  if (!academy.success) return fail(NOT_FOUND_OR_DENIED);
  const course = fields.course_id === "" ? null : idSchema.safeParse(fields.course_id);
  const batch = fields.batch_id === "" ? null : idSchema.safeParse(fields.batch_id);
  if (course && !course.success) return fail("Choose one of your courses from the list.");
  if (batch && !batch.success) return fail("Choose one of your batches from the list.");
  const problem = checkStudent(fields);
  if (problem) return fail(problem);

  const { data, error } = await supabase.rpc("import_students", {
    p_academy: academy.data, p_rows: [studentRow(fields)], p_course: course?.success ? course.data : null, p_batch: batch?.success ? batch.data : null,
  });
  if (error) return fail(platformErrorMessage(error));

  const r = (data ?? {}) as { joined?: number; waiting?: number; skipped?: number; problems?: { reason: string }[] };
  let courseTitle: string | null = null;
  if (course?.success) {
    const { data: c } = await supabase.from("courses").select("title").eq("id", course.data).maybeSingle();
    courseTitle = c?.title ?? null;
  }
  const result = addedMessage({ joined: r.joined ?? 0, waiting: r.waiting ?? 0, skipped: r.skipped ?? 0, problems: r.problems }, fields, courseTitle);
  if (!result.ok) return fail(result.message);

  // Came from a request: mark it as answered if the person asked for that. A helper without the admissions permission cannot, and
  // that must not undo the student that was just added, so it only changes the wording of the notice.
  let message = result.message;
  const request = idSchema.safeParse(fd.get("request_id"));
  if (request.success && fd.get("mark_answered") === "1") {
    const { error: markError } = await supabase.rpc("handle_enquiry", { p_id: request.data, p_handled: true, p_note: "Added as a student" });
    message += markError ? " The request could not be marked as answered, so do that on the Requests page." : " The request was marked as answered.";
  }

  const { data: found } = await supabase.from("academies").select("slug").eq("id", academy.data).maybeSingle();
  if (!found?.slug) return fail(NOT_FOUND_OR_DENIED);
  for (const tail of ["/students", "/students/import", "/enquiries"]) revalidatePath(routePath(l, `/academy/${found.slug}${tail}`));
  // Someone on the waiting list is shown on the import page, so that is where to look for them.
  return finish(l, `/academy/${found.slug}/${result.waiting ? "students/import" : "students"}`, "notice", message);
}

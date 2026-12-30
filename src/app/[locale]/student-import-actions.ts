"use server";
import { revalidatePath } from "next/cache";
import { routePath } from "@/lib/i18n/config";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { isMissingMigration, platformErrorMessage } from "@/modules/academy-platform/errors";
import { parseStudentCsv, type ImportState } from "@/modules/academy-platform/student-csv";
import {
  addedMessage, checkEdit, checkStudent, editArgs, familyAddedMessage, needsChoice, readAddStudent, readDecision, readEditStudent, studentRow,
  type AddStudentState, type SharedPerson,
} from "@/modules/academy-platform/student-add";
import { sendWelcome } from "@/modules/notifications/welcome";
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
  // The Students list and the import page both show the waiting list: go back to the page the button was on.
  const path = `/academy/${data.slug}/students${fd.get("from") === "list" ? "" : "/import"}`;
  const { error } = await supabase.rpc("cancel_preregistration", { p_id: id.data });
  if (error) return finish(l, path, "error", platformErrorMessage(error));
  return finish(l, path, "notice", "Taken off the waiting list.");
}

const FAMILY_NOTICE =
  "Adding a second person on an email address needs a database update (migration 60) that has not been run yet. Ask the platform team to run it, or give this person their own email address.";

/**
 * Adds one student by hand, from the "Add a student" page. It goes through the same database function as the spreadsheet import (one line),
 * so the rules are the same: someone with an account joins at once, someone without one waits and joins when they first sign in with that
 * email. When the email address already belongs to someone else here, the form first asks whether this is the same person or a different
 * one (a child, a husband or wife, a parent); a different person becomes their own student on that address. When the person came from a
 * request, that request can be marked as answered in the same step.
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
  const courseId = course?.success ? course.data : null;
  const batchId = batch?.success ? batch.data : null;
  const { decision, relation } = readDecision(fd);

  // One email address can belong to several people (a parent and their children, a husband and wife). When the address is already used
  // here under another name, this is a second person, not a second visit by the first one, so the form asks before anything is written.
  // If the database has not been updated yet the question is skipped and the form works the way it always did.
  if (decision === "") {
    const { data: shared, error: sharedError } = await supabase.rpc("students_sharing_email", { p_academy: academy.data, p_email: fields.email });
    if (!sharedError) {
      const sharing: SharedPerson[] = ((shared ?? []) as { learner_name: string | null; learner_relation: string; learner_state: string }[])
        .map((p) => ({ name: p.learner_name, relation: p.learner_relation, state: p.learner_state }));
      if (needsChoice(fields.name, sharing)) return { status: "choose", fields, sharing };
    }
  }

  let courseTitle: string | null = null;
  if (courseId) {
    const { data: c } = await supabase.from("courses").select("title").eq("id", courseId).maybeSingle();
    courseTitle = c?.title ?? null;
  }

  let result: { ok: true; waiting: boolean; message: string };
  if (decision === "different") {
    if (relation === "") return fail("Choose how this person is related to the email address.");
    const { error: familyError } = await supabase.rpc("add_family_learner", {
      p_academy: academy.data, p_email: fields.email, p_name: fields.name, p_phone: fields.phone || null, p_gender: fields.gender || null,
      p_relation: relation, p_course: courseId, p_batch: batchId,
    });
    if (familyError) return fail(isMissingMigration(familyError) ? FAMILY_NOTICE : platformErrorMessage(familyError));
    result = { ok: true, waiting: false, message: familyAddedMessage(fields, courseTitle) };
  } else {
    const { data, error } = await supabase.rpc("import_students", { p_academy: academy.data, p_rows: [studentRow(fields)], p_course: courseId, p_batch: batchId });
    if (error) return fail(platformErrorMessage(error));
    const r = (data ?? {}) as { joined?: number; waiting?: number; skipped?: number; problems?: { reason: string }[] };
    const said = addedMessage({ joined: r.joined ?? 0, waiting: r.waiting ?? 0, skipped: r.skipped ?? 0, problems: r.problems }, fields, courseTitle);
    if (!said.ok) return fail(said.message);
    result = said;
  }

  // Came from a request: mark it as answered if the person asked for that. A helper without the admissions permission cannot, and
  // that must not undo the student that was just added, so it only changes the wording of the notice.
  let message = result.message;
  const request = idSchema.safeParse(fd.get("request_id"));
  if (request.success && fd.get("mark_answered") === "1") {
    const { error: markError } = await supabase.rpc("handle_enquiry", { p_id: request.data, p_handled: true, p_note: "Added as a student" });
    message += markError ? " The request could not be marked as answered, so do that on the Requests page." : " The request was marked as answered.";
  }

  const { data: found } = await supabase.from("academies").select("slug,name").eq("id", academy.data).maybeSingle();
  if (!found?.slug) return fail(NOT_FOUND_OR_DENIED);

  // The welcome email goes out only after the student is saved, so it can never describe something that did not happen. It says how to
  // sign in (or, for someone without an account, how to create one with this exact address), or for a family member that the notices come
  // to the family's address. A person who was already a student ("the same person") is not welcomed twice. A failure here only changes
  // the notice; the student stays added.
  if (fd.get("send_welcome") === "1" && decision !== "same") {
    const sent = await sendWelcome({ kind: decision === "different" ? "family" : result.waiting ? "waiting" : "joined", to: fields.email, name: fields.name, course: courseTitle, academyName: found.name });
    message += sent.sent ? " A welcome email was sent." : ` A welcome email was not sent: ${sent.reason}`;
  }
  for (const tail of ["/students", "/students/import", "/enquiries"]) revalidatePath(routePath(l, `/academy/${found.slug}${tail}`));
  // Someone on the waiting list is shown on the import page, so that is where to look for them.
  return finish(l, `/academy/${found.slug}/${result.waiting ? "students/import" : "students"}`, "notice", message);
}

const EDIT_NOTICE =
  "Saving changes to a student needs a database update (migration 61) that has not been run yet. Ask the platform team to run it. Suspending and removing students still work.";

/**
 * Saves the Edit student page. The phone and brother or sister can change for anyone; the name, relation and family email only for a family
 * learner the academy added. The database checks who is asking (the students permission) and refuses the rest, so this only reads the form,
 * says what is wrong in plain words before anything is sent, and brings the person back to the right page.
 */
export async function updateStudentDetails(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const academy = idSchema.safeParse(fd.get("academy_id"));
  const student = idSchema.safeParse(fd.get("user_id"));
  const { data: found } = academy.success ? await supabase.from("academies").select("slug").eq("id", academy.data).maybeSingle() : { data: null };
  if (!academy.success || !student.success || !found?.slug) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);

  const editPath = `/academy/${found.slug}/students/${student.data}/edit`;
  const fields = readEditStudent(fd);
  const problem = checkEdit(fields);
  if (problem) return finish(l, editPath, "error", problem);

  const { error } = await supabase.rpc("update_student_details", { p_academy: academy.data, p_user: student.data, ...editArgs(fields) });
  if (error) return finish(l, editPath, "error", isMissingMigration(error) ? EDIT_NOTICE : platformErrorMessage(error));

  revalidatePath(routePath(l, `/academy/${found.slug}/students`));
  return finish(l, `/academy/${found.slug}/students`, "notice", "Student details saved.");
}

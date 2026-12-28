"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, localeOf, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// Terms, tests, marks and remarks for report cards. Each action finds the academy from an id the form names, then calls a database
// function that checks who may do it (the owner, a full administrator, or a helper with the Classes scope).

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const date = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg);
const optDate = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").nullable());
const optId = z.preprocess(blank, z.uuid("Choose from the list").nullable());

/** A term is named in the form by id; its academy's slug gives the page to come back to. */
async function termCtx(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("term_id"));
  const { data } = id.success ? await supabase.from("report_terms").select("id, academies!inner(slug)").eq("id", id.data).maybeSingle() : { data: null };
  const academy = data && [data.academies].flat()[0];
  if (!id.success || !data || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const base = `/academy/${academy.slug}`;
  return { l, supabase, termId: id.data, base, back: `${base}/reports/${id.data}` };
}

// ------------------------------------------------------------------ terms

const termSchema = z.object({
  title: z.string().trim().min(2, "Give the term a name of 2 to 80 characters").max(80, "Give the term a name of 2 to 80 characters"),
  starts_on: date("Choose the first day of the term"),
  ends_on: date("Choose the last day of the term"),
  pass_percent: z.coerce.number({ error: "The pass mark is a whole number from 1 to 100" }).int("The pass mark is a whole number from 1 to 100").min(1, "The pass mark is a whole number from 1 to 100").max(100, "The pass mark is a whole number from 1 to 100"),
});

export async function saveTerm(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const editing = idSchema.safeParse(fd.get("term_id"));
  const here = editing.success ? `${base}/reports/${editing.data}` : `${base}/reports`;
  const parsed = termSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const { data, error } = await supabase.rpc("save_report_term", {
    p_academy: academyId, p_id: editing.success ? editing.data : null, p_title: d.title, p_starts_on: d.starts_on, p_ends_on: d.ends_on, p_pass_percent: d.pass_percent,
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, editing.success ? here : `${base}/reports/${String(data)}`, "notice", editing.success ? "Term saved." : "Term created. Add its tests below, then enter the marks.");
}

export async function setTermPublished(fd: FormData) {
  const { l, supabase, termId, back } = await termCtx(fd);
  const publish = fd.get("publish") === "1";
  const { data, error } = await supabase.rpc("set_report_term_published", { p_term: termId, p_publish: publish });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  const n = Number(data ?? 0);
  return finish(l, back, "notice", publish
    ? `Published. ${n} student${n === 1 ? " was" : "s were"} told that the report card is ready.`
    : "Taken back to draft. Students no longer see these report cards. You can change the tests and publish again; nobody is told twice.");
}

export async function deleteTerm(fd: FormData) {
  const { l, supabase, termId, base, back } = await termCtx(fd);
  const { error } = await supabase.rpc("delete_report_term", { p_term: termId });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, `${base}/reports`, "notice", "Term deleted, with its tests and marks.");
}

// ------------------------------------------------------------------ tests

const testSchema = z.object({
  subject: z.string().trim().min(2, "Give the subject a name of 2 to 60 characters").max(60, "Give the subject a name of 2 to 60 characters"),
  title: z.string().trim().min(2, "Give the test a name of 2 to 80 characters").max(80, "Give the test a name of 2 to 80 characters"),
  max_marks: z.coerce.number({ error: "Full marks is a number from 1 to 1000" }).positive("Full marks is a number from 1 to 1000").max(1000, "Full marks is a number from 1 to 1000"),
  held_on: optDate,
  batch_id: optId,
});

export async function saveAssessment(fd: FormData) {
  const { l, supabase, termId, back } = await termCtx(fd);
  const parsed = testSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", firstIssue(parsed.error));
  const editing = idSchema.safeParse(fd.get("assessment_id"));
  const d = parsed.data;
  const { error } = await supabase.rpc("save_assessment", {
    p_term: termId, p_id: editing.success ? editing.data : null, p_subject: d.subject, p_title: d.title, p_max: d.max_marks, p_held_on: d.held_on, p_batch: d.batch_id,
  });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", editing.success ? "Test saved." : "Test added. Open it to enter the marks.");
}

export async function deleteAssessment(fd: FormData) {
  const { l, supabase, back } = await termCtx(fd);
  const id = idSchema.safeParse(fd.get("assessment_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("delete_assessment", { p_id: id.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Test removed, with its marks.");
}

// ------------------------------------------------------------------ marks and remarks

export async function saveMarks(fd: FormData) {
  const { l, supabase, back } = await termCtx(fd);
  const assessment = idSchema.safeParse(fd.get("assessment_id"));
  if (!assessment.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const here = `${back}/marks/${assessment.data}`;
  const max = Number(fd.get("max_marks"));
  const rows: { student_id: string; marks: number | null; absent: boolean; note: string | null }[] = [];
  for (const id of fd.getAll("student_id").map(String)) {
    if (!z.uuid().safeParse(id).success) continue;
    const text = String(fd.get(`marks_${id}`) ?? "").trim().replace(",", ".");
    const absent = fd.get(`absent_${id}`) === "1";
    const note = String(fd.get(`note_${id}`) ?? "").trim().slice(0, 200) || null;
    let marks: number | null = null;
    if (text !== "" && !absent) {
      marks = Number(text);
      if (!Number.isFinite(marks)) return finish(l, here, "error", `"${text}" is not a number. Type marks like 42 or 37.5.`);
      if (marks < 0 || (Number.isFinite(max) && max > 0 && marks > max)) return finish(l, here, "error", `Marks must be between 0 and ${max}. Check "${text}".`);
    }
    rows.push({ student_id: id, marks, absent, note });
  }
  if (rows.length === 0) return finish(l, here, "error", "There are no students to mark.");
  const { data, error } = await supabase.rpc("save_marks", { p_assessment: assessment.data, p_marks: rows });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, back, "notice", `Marks saved for ${Number(data ?? 0)} student${Number(data ?? 0) === 1 ? "" : "s"}.`);
}

const remarkSchema = z.object({
  remark: z.string().trim().max(500, "Keep the remark under 500 characters").optional().transform((v) => v || null),
  conduct: z.preprocess(blank, z.enum(["excellent", "good", "satisfactory", "needs_improvement"], { error: "Choose a conduct grade from the list" }).nullable()),
});

export async function saveRemark(fd: FormData) {
  const { l, supabase, termId, back } = await termCtx(fd);
  const student = idSchema.safeParse(fd.get("student_id"));
  if (!student.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const here = `${back}/student/${student.data}`;
  const parsed = remarkSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("save_report_remark", { p_term: termId, p_student: student.data, p_remark: parsed.data.remark, p_conduct: parsed.data.conduct });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Remark saved.");
}

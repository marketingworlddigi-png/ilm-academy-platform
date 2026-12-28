import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { href, type Locale } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { courseErrorMessage } from "@/modules/courses/schemas";
import { admissionErrorMessage } from "./schemas";
import { needsPhoneCode } from "./phone-code";
import { QUICK_MESSAGE, quickDetails, readQuickNote, type QuickNote } from "./quick";

export type QuickResult =
  | { state: "none" }
  | { state: "verify" } // the WhatsApp number still needs its code; the note waits in the account until it has passed
  | { state: "enrolled"; academy: string; course: string }
  | { state: "applied"; academy: string; course: string; already: boolean }
  | { state: "failed"; error: string; courseId: string };

type Found = { id: string; slug: string; academy_id: string; mode: "open" | "admission"; academy: { slug: string } };
type Raw = { id: string; slug: string; academy_id: string; enrollment_mode?: "open" | "admission"; academies: { slug: string } | { slug: string }[] };

/** The published course the person chose. `enrollment_mode` exists from migration 25: before it every course is open, as it always was. */
export async function findQuickCourse(supabase: SupabaseClient, courseId: string): Promise<Found | null> {
  const query = (cols: string) => supabase.from("courses").select(`${cols}, academies!inner(slug)`).eq("id", courseId).eq("status", "published").is("deleted_at", null).maybeSingle();
  const first = await query("id, slug, academy_id, enrollment_mode");
  const data = (first.error ? (await query("id, slug, academy_id")).data : first.data) as unknown as Raw | null;
  const academy = data && [data.academies].flat()[0];
  if (!data || !academy) return null;
  return { id: data.id, slug: data.slug, academy_id: data.academy_id, mode: data.enrollment_mode === "admission" ? "admission" : "open", academy };
}

/**
 * Puts the signed-in person into the course they chose: an open course enrols them at once, a course the academy admits by hand sends
 * the academy an application. Safe to repeat: someone already in, or already waiting, is told so instead of getting a second copy.
 */
export async function finishQuickAdmission(supabase: SupabaseClient, note: QuickNote): Promise<QuickResult> {
  const course = await findQuickCourse(supabase, note.course_id);
  if (!course) return { state: "failed", error: msg("That course is not available."), courseId: note.course_id };
  const at = { academy: course.academy.slug, course: course.slug };

  if (course.mode === "open") {
    const { error } = await supabase.rpc("enroll_in_course", { p_course: course.id });
    return error ? { state: "failed", error: courseErrorMessage(error), courseId: course.id } : { state: "enrolled", ...at };
  }

  const { error } = await supabase.rpc("submit_admission", {
    p_academy: course.academy_id, p_course: course.id, p_name: note.full_name, p_phone: note.phone, p_message: QUICK_MESSAGE, p_details: quickDetails(note),
  });
  if (!error) return { state: "applied", ...at, already: false };
  if (error.code === "23505") {
    // 23505 is "already": either already enrolled in this course (go to it) or already applied (the academy will reply).
    return /enrolled/i.test(error.message ?? "") ? { state: "enrolled", ...at } : { state: "applied", ...at, already: true };
  }
  return { state: "failed", error: admissionErrorMessage(error), courseId: course.id };
}

/** Finishes what someone asked for at sign-up, once they are signed in, then clears the note so it is never done twice. */
export async function finishPendingQuick(supabase: SupabaseClient): Promise<QuickResult> {
  const { data } = await supabase.auth.getUser();
  const note = readQuickNote(data.user?.user_metadata);
  if (!data.user || !note) return { state: "none" };
  // With WhatsApp codes switched on, the place is arranged only after the number has passed its code. The note stays until then.
  if (await needsPhoneCode(supabase, note.phone)) return { state: "verify" };
  const result = await finishQuickAdmission(supabase, note);
  // Cleared whatever happened: a refusal is shown once, with the form to try again, rather than at every sign-in.
  await supabase.auth.updateUser({ data: { pending_admission: null } });
  return result;
}

/** Where each outcome lands. Errors go back to the form with the course still chosen. */
export function quickDestination(l: Locale, r: QuickResult): string {
  switch (r.state) {
    case "enrolled": return `${href(l, `/courses/${r.academy}/${r.course}`)}?notice=${encodeURIComponent(msg("You are enrolled. Every lesson is open to you now."))}`;
    case "applied": return `${href(l, `/apply/${r.academy}`)}?sent=1`;
    case "verify": return href(l, "/quick-admission/verify");
    case "failed": return `${href(l, "/quick-admission")}?error=${encodeURIComponent(r.error)}&c=${encodeURIComponent(r.courseId)}`;
    default: return href(l, "/account");
  }
}

"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { postLoginPath } from "@/lib/auth/return-path";
import { whatsappConfigured } from "@/lib/whatsapp";
import { needsPhoneCode } from "@/modules/admission/phone-code";
import { noteOf, quickDetailsSchema, quickSignupSchema } from "@/modules/admission/quick";
import { findQuickCourse, finishPendingQuick, finishQuickAdmission, quickDestination } from "@/modules/admission/quick-finish";
import { localeOf } from "./admin/action-utils";

const FINISH_PATH = "/quick-admission/finish";

/**
 * Quick admission: the account and the place in a course in one step. A visitor gets an account made from the same form. Email
 * confirmation is on, so no session comes back at once: what they asked for waits in the account (pending_admission) and is done
 * the first time they sign in, by the finish route. Someone already signed in skips the account part and is placed straight away.
 */
export async function quickAdmission(fd: FormData) {
  const l = localeOf(fd);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const chosen = String(fd.get("course_id") ?? "");
  // Sent back to the form with the reason; the course stays chosen. Messages are written in English and translated where they are shown.
  const back = (error: string): never =>
    redirect(`${href(l, "/quick-admission")}?error=${encodeURIComponent(error)}${/^[0-9a-f-]{36}$/i.test(chosen) ? `&c=${encodeURIComponent(chosen)}` : ""}`);
  const raw = Object.fromEntries(fd);

  if (auth.user) {
    const parsed = quickDetailsSchema.safeParse(raw);
    if (!parsed.success) return back(parsed.error.issues[0]?.message ?? msg("Check the form and try again."));
    const note = noteOf(parsed.data);
    if (await needsPhoneCode(supabase, note.phone)) {
      // A number that has not passed its code yet: keep what was asked for in the account and go to the code step.
      if (!(await findQuickCourse(supabase, note.course_id))) return back(msg("That course is not available."));
      const { error } = await supabase.auth.updateUser({ data: { pending_admission: note } });
      if (error) return back(error.message);
      return redirect(quickDestination(l, { state: "verify" }));
    }
    const result = await finishQuickAdmission(supabase, note);
    return redirect(quickDestination(l, result));
  }

  const parsed = quickSignupSchema.safeParse(raw);
  if (!parsed.success) return back(parsed.error.issues[0]?.message ?? msg("Check the form and try again."));
  const { email, password } = parsed.data;
  const note = noteOf(parsed.data);
  // Before an account is made, check the course is really open to join, so nobody registers for a course that is not there.
  if (!(await findQuickCourse(supabase, note.course_id))) return back(msg("That course is not available."));

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const finishPath = href(l, FINISH_PATH);
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: {
      data: { full_name: note.full_name, gender: note.gender, phone: note.phone, country: note.country, pending_admission: note },
      emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(postLoginPath(l, finishPath))}`,
    },
  });
  if (error) return back(error.message);
  if (data?.session) {
    const result = await finishPendingQuick(supabase);
    return redirect(quickDestination(l, result));
  }
  const notice = whatsappConfigured()
    ? msg("Check your email to confirm your account. When you sign in we send a code to your WhatsApp, and then your place in the course is arranged.")
    : msg("Check your email to confirm your account. Your place in the course is arranged as soon as you sign in.");
  return redirect(`${href(l, "/login")}?notice=${encodeURIComponent(notice)}&next=${encodeURIComponent(finishPath)}`);
}

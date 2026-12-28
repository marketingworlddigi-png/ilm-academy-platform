"use server";
import { msg } from "@/lib/i18n/format";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { whatsappConfigured } from "@/lib/whatsapp";
import { checkPhoneCode, startPhoneCode } from "@/modules/admission/phone-code";
import { admissionErrorMessage, applicationSchema, codeSchema, detailsOf, verifyPhoneSchema } from "@/modules/admission/schemas";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { localeOf } from "./admin/action-utils";

// The guided application. These are called from the wizard (not through <form action>), so a mistake never wipes what the
// person typed: they return a result and the wizard decides what to show. Every check is repeated by the database.

export type StepResult = { ok: true; message?: string; verified?: boolean; skipped?: boolean; next?: string } | { ok: false; message: string; field?: string };

const first = (e: { issues: { message: string; path: PropertyKey[] }[] }): StepResult =>
  ({ ok: false, message: e.issues[0]?.message ?? msg("Check the form and try again."), field: String(e.issues[0]?.path[0] ?? "") || undefined });

/** Messages are written in English where they are made; the person sees them in the language they are using the site in. */
const said = (l: Parameters<typeof getT>[0], r: StepResult): StepResult => {
  if (!("message" in r) || !r.message) return r;
  return { ...r, message: getT(l)(r.message) };
};

/** Step 1: text a six-digit code to the WhatsApp number. Does nothing (and says so) while WhatsApp sending is not set up. */
export async function sendCode(fd: FormData): Promise<StepResult> {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const parsed = verifyPhoneSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return said(l, first(parsed.error));
  return said(l, await startPhoneCode(supabase, user.id, parsed.data.phone));
}

/** Step 1, second half: check the code the person typed. */
export async function checkCode(fd: FormData): Promise<StepResult> {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const parsed = verifyPhoneSchema.safeParse(Object.fromEntries(fd));
  const code = codeSchema.safeParse(fd.get("code"));
  if (!parsed.success) return said(l, first(parsed.error));
  if (!code.success) return said(l, { ok: false, message: code.error.issues[0]?.message ?? msg("Enter the 6-digit code"), field: "code" });
  return said(l, await checkPhoneCode(supabase, user.id, parsed.data.phone, code.data));
}

/** Step 4: send the application to the academy. */
export async function submitApplication(fd: FormData): Promise<StepResult> {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const parsed = applicationSchema.safeParse({ ...Object.fromEntries(fd), class_days: fd.getAll("class_days").map(String) });
  if (!parsed.success) return said(l, first(parsed.error));
  const v = parsed.data;
  if (whatsappConfigured()) {
    const { data } = await supabase.from("verified_phones").select("phone").eq("phone", v.phone).maybeSingle();
    if (!data) return said(l, { ok: false, message: msg("Verify your WhatsApp number first."), field: "phone_national" });
  }
  const { data: academy } = await supabase.from("academies").select("slug").eq("id", v.academy_id).maybeSingle();
  if (!academy) return said(l, { ok: false, message: msg("That academy is not available.") });
  const base = { p_academy: v.academy_id, p_course: v.course_id, p_name: v.full_name, p_phone: v.phone, p_message: v.message };
  let { error } = await supabase.rpc("submit_admission", { ...base, p_details: detailsOf(v) });
  // Migration 26 adds the sixth argument. Until it has been run, send the application without the extra answers rather than lose it.
  if (error && isMissingMigration(error)) ({ error } = await supabase.rpc("submit_admission", base));
  if (error) return said(l, { ok: false, message: admissionErrorMessage(error) });
  return { ok: true, next: `/apply/${academy.slug}?sent=1` };
}

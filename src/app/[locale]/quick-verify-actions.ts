"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { getT } from "@/lib/i18n/t";
import { checkPhoneCode, startPhoneCode, type CodeResult } from "@/modules/admission/phone-code";
import { readQuickNote } from "@/modules/admission/quick";
import { codeSchema } from "@/modules/admission/schemas";
import { localeOf } from "./admin/action-utils";
import type { StepResult } from "./apply-actions";

// The WhatsApp code step of Quick admission. It runs for someone who is signed in, on the number they gave in the form, which is read
// from their own account and never from the browser, so a code can only be asked for, and checked against, that one number.

const said = (l: Parameters<typeof getT>[0], r: CodeResult): StepResult => ("message" in r && r.message ? { ...r, message: getT(l)(r.message) } : r);

async function mine(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  return { l, supabase, user, phone: readQuickNote(user.user_metadata)?.phone ?? null };
}

const gone = msg("Your quick admission was not found. Please start again.");

export async function sendQuickCode(fd: FormData): Promise<StepResult> {
  const { l, supabase, user, phone } = await mine(fd);
  if (!phone) return said(l, { ok: false, message: gone });
  return said(l, await startPhoneCode(supabase, user.id, phone));
}

export async function checkQuickCode(fd: FormData): Promise<StepResult> {
  const { l, supabase, user, phone } = await mine(fd);
  if (!phone) return said(l, { ok: false, message: gone });
  const code = codeSchema.safeParse(fd.get("code"));
  if (!code.success) return said(l, { ok: false, message: code.error.issues[0]?.message ?? msg("Enter the 6-digit code"), field: "code" });
  return said(l, await checkPhoneCode(supabase, user.id, phone, code.data));
}

/** Drops what was waiting for the code, so signing in later does not bring the person back to this step. */
export async function cancelQuick(fd: FormData) {
  const { l, supabase } = await mine(fd);
  await supabase.auth.updateUser({ data: { pending_admission: null } });
  redirect(href(l, "/account"));
}

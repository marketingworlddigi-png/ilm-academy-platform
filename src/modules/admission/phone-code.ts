import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { msg } from "@/lib/i18n/format";
import { codeHash, newCode, sendWhatsAppCode, whatsappConfigured } from "@/lib/whatsapp";
import { admissionErrorMessage } from "./schemas";

// The one place a WhatsApp code is made, sent and checked, used by the application wizard and by Quick admission. The database does
// the limiting (one code a minute, five an hour, five tries a code) and is the only thing that can mark a number verified. Messages
// are in English here and are translated by whoever shows them.

export type CodeResult = { ok: true; message?: string; verified?: boolean; skipped?: boolean } | { ok: false; message: string; field?: string };

/** Has this signed-in person already confirmed this number with a code? (They can read only their own rows.) */
export async function phoneIsVerified(supabase: SupabaseClient, phone: string): Promise<boolean> {
  const { data } = await supabase.from("verified_phones").select("phone").eq("phone", phone).maybeSingle();
  return Boolean(data);
}

/** True when a code is required and this number has not passed it yet. While WhatsApp sending is not set up nothing is required. */
export async function needsPhoneCode(supabase: SupabaseClient, phone: string): Promise<boolean> {
  return whatsappConfigured() && !(await phoneIsVerified(supabase, phone));
}

/** Texts a six-digit code to the number. Does nothing, and says so, while WhatsApp sending is not set up. */
export async function startPhoneCode(supabase: SupabaseClient, userId: string, phone: string): Promise<CodeResult> {
  if (!whatsappConfigured()) return { ok: true, skipped: true };
  if (await phoneIsVerified(supabase, phone)) return { ok: true, verified: true };
  const code = newCode();
  const { error } = await supabase.rpc("start_phone_verification", { p_phone: phone, p_code_hash: await codeHash(userId, phone, code) });
  if (error) return { ok: false, message: admissionErrorMessage(error) };
  const sent = await sendWhatsAppCode(phone, code);
  if (!sent.ok) return { ok: false, message: msg("We could not send the code to WhatsApp. Check the number and try again in a minute.") };
  return { ok: true, message: msg("We sent a 6-digit code to your WhatsApp.") };
}

/** Checks the code the person typed against the one that was sent. */
export async function checkPhoneCode(supabase: SupabaseClient, userId: string, phone: string, code: string): Promise<CodeResult> {
  if (!whatsappConfigured()) return { ok: true, skipped: true };
  const { data, error } = await supabase.rpc("check_phone_verification", { p_phone: phone, p_code_hash: await codeHash(userId, phone, code) });
  if (error) return { ok: false, message: admissionErrorMessage(error), field: "code" };
  if (data !== true) return { ok: false, message: msg("That code is not right. Check it and try again."), field: "code" };
  return { ok: true, verified: true, message: msg("Your WhatsApp number is verified.") };
}

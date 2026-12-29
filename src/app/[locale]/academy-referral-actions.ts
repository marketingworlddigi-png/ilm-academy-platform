"use server";
import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// The academy's refer-a-family program. The database checks the fees scope (and, for the settings, that the person is the owner or a full
// administrator) and every rule about a credit; these actions read the form and report.

const settingsSchema = z.object({
  enabled: z.preprocess((v) => v === "1", z.boolean()),
  percent: z.coerce.number({ error: "Enter the credit as a whole number from 5 to 50" }).int("Enter the credit as a whole number from 5 to 50")
    .min(5, "The credit must be at least 5%").max(50, "The credit can be at most 50%"),
});

export async function saveReferralSettings(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/referrals`;
  const parsed = settingsSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("save_referral_settings", { p_academy: academyId, p_enabled: parsed.data.enabled, p_percent: parsed.data.percent });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", parsed.data.enabled
    ? `Referrals are on. A family that brings a new family, and the new family, each get ${parsed.data.percent}% off one month of fees.`
    : "Referrals are off. Nobody can get a code or a credit until you turn them on. Credits already given stay valid.");
}

const declineSchema = z.object({ reason: z.string().trim().max(300, "Keep the reason under 300 characters") });

export async function declineReferral(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/fees/referrals`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const parsed = declineSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("decline_referral", { p_referral: id.data, p_reason: parsed.data.reason || null });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "The referral was declined. No credit will be given for it.");
}

const matchSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Enter the email address the student signed up with")) });

export async function matchReferral(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/fees/referrals`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const parsed = matchSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { data, error } = await supabase.rpc("link_referral_student", { p_referral: id.data, p_student_email: parsed.data.email });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", data === true
    ? "The family was linked to that student, and it had already paid, so both credits were given."
    : "The family was linked to that student. The credits are given when its first payment is approved.");
}

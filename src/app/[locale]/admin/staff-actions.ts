"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BRAND_NAME } from "@/content/academy/brand";
import { href, isLocale, defaultLocale, type Locale } from "@/lib/i18n/config";
import { loginSchema } from "@/lib/auth/schemas";
import { cleanCode, needsCode, staffNext, type TwoStepState } from "@/lib/auth/staff";
import { staffHome } from "@/modules/academy-platform/landing";

// The sign-in for the owner and administrators (/admin/login) and the page where they switch two-step sign-in on or off.
// Plain English, like the dashboards. Errors travel as short codes (see STAFF_ERRORS), never as text in the address.

const loc = (fd: FormData): Locale => {
  const v = String(fd.get("locale") ?? "");
  return isLocale(v) ? v : defaultLocale;
};
const toLogin = (l: Locale, params: { error?: string; step?: string; next?: string }): never => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return redirect(`${href(l, "/admin/login")}${s ? `?${s}` : ""}`);
};

/** Password step. Rejects anyone who is not the owner or an administrator, then asks for the code when two-step sign-in is on. */
export async function staffLogin(fd: FormData) {
  const l = loc(fd);
  const next = staffNext(fd.get("next")) ?? undefined;
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) toLogin(l, { error: "fields", next });
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data!);
  if (error) toLogin(l, { error: error.message.includes("not confirmed") ? "confirm" : "creds", next });
  const { data } = await supabase.auth.getUser();
  const home = data.user ? await staffHome(supabase, data.user.id, l) : null;
  if (!home) {
    // Right password, but not an owner or administrator: do not leave them signed in through this door.
    await supabase.auth.signOut();
    toLogin(l, { error: "notstaff" });
  }
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (needsCode(aal)) toLogin(l, { step: "code", next });
  redirect(next ?? home!);
}

/** Code step, for accounts that have two-step sign-in switched on. */
export async function staffVerify(fd: FormData) {
  const l = loc(fd);
  const next = staffNext(fd.get("next")) ?? undefined;
  const code = cleanCode(fd.get("code"));
  if (!code) toLogin(l, { step: "code", error: "digits", next });
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) toLogin(l, { error: "timeout", next });
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp?.[0];
  if (factor) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code! });
    if (error) toLogin(l, { step: "code", error: "code", next });
  }
  const home = await staffHome(supabase, data.user!.id, l);
  if (!home) {
    await supabase.auth.signOut();
    toLogin(l, { error: "notstaff" });
  }
  redirect(next ?? home!);
}

/** "Use a different account" on the code step: sign out and come back to the staff sign-in. */
export async function staffCancel(fd: FormData) {
  const l = loc(fd);
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(href(l, "/admin/login"));
}

/** Everything below runs for someone who is signed in as owner or administrator; the page checks that too. */
async function signedInStaff(l: Locale) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await staffHome(supabase, data.user.id, l))) return null;
  return { supabase, user: data.user };
}

/** Starts two-step sign-in: makes the secret and returns the picture to scan. Nothing is switched on until the first code is confirmed. */
export async function startTwoStep(_prev: TwoStepState, fd: FormData): Promise<TwoStepState> {
  const who = await signedInStaff(loc(fd));
  if (!who) return { stage: "idle", error: "Please sign in again." };
  const { supabase } = who;
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors?.totp?.length) return { stage: "idle", error: "Two-step sign-in is already on." };
  // A set-up that was started and never finished leaves an unconfirmed secret behind; clear it so a new one can be made.
  for (const f of factors?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Sign-in ${Date.now()}`, issuer: BRAND_NAME });
  if (error || !data) return { stage: "idle", error: "Two-step sign-in could not be started. Try again in a moment." };
  return { stage: "scan", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Confirms the first code. From then on this account asks for a code at every sign-in. */
export async function finishTwoStep(prev: TwoStepState, fd: FormData): Promise<TwoStepState> {
  const l = loc(fd);
  const code = cleanCode(fd.get("code"));
  if (!code) return { ...prev, error: "Enter the six digits shown in your authenticator app." };
  const who = await signedInStaff(l);
  if (!who) return { stage: "idle", error: "Please sign in again." };
  const factorId = String(fd.get("factorId") ?? "");
  const { error } = await who.supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { ...prev, error: "That code did not work. Check the app and try again." };
  redirect(`${href(l, "/admin/security")}?done=1`);
}

/** Switches two-step sign-in off again. */
export async function stopTwoStep(fd: FormData) {
  const l = loc(fd);
  const who = await signedInStaff(l);
  if (!who) redirect(href(l, "/admin/login"));
  const { data: factors } = await who!.supabase.auth.mfa.listFactors();
  for (const f of factors?.totp ?? []) {
    const { error } = await who!.supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) redirect(`${href(l, "/admin/security")}?error=1`);
  }
  redirect(`${href(l, "/admin/security")}?off=1`);
}

"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { href, isLocale, defaultLocale, type Locale } from "@/lib/i18n/config";
import { inviteTokenIn, isTeamEntry, postLoginPath, TEAM_ENTRY } from "@/lib/auth/return-path";
import { msg } from "@/lib/i18n/format";
import { forgotSchema, inviteSignupSchema, loginSchema, resetSchema, signupSchema, studentAnswersFromForm, studentProfileSchema } from "@/lib/auth/schemas";
import { studentColumns, studentMetadata } from "@/lib/auth/student-profile";
import { GENDER_VALUES } from "@/lib/auth/registration";
import { answersFromForm, pendingNote, signupAcademySchema } from "@/modules/academy-platform/schemas";
import { finishPendingAcademy } from "@/modules/academy-platform/pending";
import { finishPendingQuick, quickDestination } from "@/modules/admission/quick-finish";
import { homeAfterSignIn } from "@/modules/academy-platform/landing";
import { claimWaitingPlaces } from "@/modules/academy-platform/preregistration";
import { RESERVED_SLUGS } from "@/modules/academies/schemas";

const loc = (fd: FormData): Locale => {
  const v = String(fd.get("locale") ?? "");
  return isLocale(v) ? v : defaultLocale;
};
const back = (l: Locale, page: string, error: string, next?: string, extra?: string): never =>
  redirect(`${href(l, page)}?error=${encodeURIComponent(error)}${next ? `&next=${encodeURIComponent(next)}` : ""}${extra ? `&${extra}` : ""}`);

const ACADEMY_FINISH_PATH = "/academy/register/finish";
const backAcademy = (l: Locale, error: string): never => redirect(`${href(l, "/signup")}?as=academy&error=${encodeURIComponent(error)}`);

export async function login(fd: FormData) {
  const l = loc(fd);
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  const next = fd.get("next") ? postLoginPath(l, fd.get("next")) : undefined;
  // The team's own sign-in page (someone an academy added directly): a wrong password sends them back to it, not to the student one.
  const team = isTeamEntry(fd.get("for")) ? TEAM_ENTRY : undefined;
  if (!parsed.success) back(l, "/login", msg("Enter your email and password."), next, team);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data!);
  if (error) back(l, "/login", error.message.includes("not confirmed") ? msg("Please confirm your email first.") : msg("Incorrect email or password."), next, team);
  // A student an academy listed from a spreadsheet before they had an account joins it now.
  await claimWaitingPlaces(supabase);
  // Someone who registered an academy and confirmed their email in another tab: finish setting it up now. The destination is worked
  // out here and redirected to directly, never through a route handler: a server action that redirects to a route which redirects
  // again leaves the browser's address on the first route, and the next action on the page would then be posted to it.
  if (!next && data?.user?.user_metadata?.pending_academy) {
    const done = await finishPendingAcademy(supabase);
    if (done.state === "done") redirect(`${href(l, `/academy/${done.slug}`)}?welcome=1`);
    if (done.state === "failed") redirect(`${href(l, "/academy/register")}?error=${encodeURIComponent(done.error)}`);
  }
  // Likewise someone who used Quick admission and confirmed their email in another tab: place them in the course they chose now,
  // or take them to the WhatsApp code step when their number still needs one.
  if (!next && data?.user?.user_metadata?.pending_admission) redirect(quickDestination(l, await finishPendingQuick(supabase)));
  // A page that asked for sign-in gets the person back. Otherwise academy owners land on their dashboard and everyone else on their account.
  if (next) redirect(next);
  redirect(data?.user ? await homeAfterSignIn(supabase, data.user.id, l) : postLoginPath(l, undefined));
}

export async function signup(fd: FormData) {
  const l = loc(fd);
  const next = fd.get("next") ? postLoginPath(l, fd.get("next")) : undefined;
  const parsed = signupSchema.safeParse({
    fullName: fd.get("fullName"), email: fd.get("email"), gender: fd.get("gender"), phone: fd.get("phone") ?? undefined, country: fd.get("country"),
    level: fd.get("level"), password: fd.get("password"), confirm: fd.get("confirm"),
  });
  if (!parsed.success) back(l, "/signup", parsed.error.issues[0].message, next);
  // The "Your background" answers: five are required (the schema says which), the rest are stored only if given.
  const background = studentProfileSchema.safeParse(studentAnswersFromForm(fd));
  if (!background.success) back(l, "/signup", background.error.issues[0].message, next);
  const { fullName, email, gender, phone, country, level, password } = parsed.data!;
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.signUp({
    email, password,
    options: {
      data: { full_name: fullName, gender, phone, country, study_level: level, ...studentMetadata(background.data!) },
      emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(postLoginPath(l, next))}`,
    },
  });
  if (error) back(l, "/signup", error.message, next);
  redirect(`${href(l, "/login")}?notice=${encodeURIComponent(msg("Check your email to confirm your account, then sign in."))}${next ? `&next=${encodeURIComponent(next)}` : ""}`);
}

/**
 * Registration for someone who arrived from a team invitation: name, email and password, and nothing about studying. The account is
 * the same kind as any other (one account can teach and learn); only the form and the words differ. `next` must be the invitation's own
 * page, so this action cannot be used as a general-purpose sign-up with a redirect. After the email is confirmed the person lands back on
 * the invitation and accepts it there. Messages are plain English, like the invitation pages.
 */
export async function signupInvited(fd: FormData) {
  const l = loc(fd);
  const next = fd.get("next") ? postLoginPath(l, fd.get("next")) : undefined;
  if (!next || !inviteTokenIn(next)) redirect(href(l, "/signup"));
  const parsed = inviteSignupSchema.safeParse({ fullName: fd.get("fullName"), email: fd.get("email"), password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) back(l, "/signup", parsed.error.issues[0].message, next);
  const { fullName, email, password } = parsed.data!;
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { full_name: fullName }, emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) back(l, "/signup", error.message, next);
  // Email confirmation off: the person is signed in already, so they go straight back to accept.
  if (data?.session) redirect(next);
  redirect(`${href(l, "/login")}?notice=${encodeURIComponent("Check your email to confirm your account. The link brings you back to your invitation.")}&next=${encodeURIComponent(next)}`);
}

/**
 * Registration for someone an academy added to its team directly and emailed ("One step to join the team"): name, email and password,
 * and nothing about studying. There is no invitation to come back to. The place the academy kept for this address is applied the first
 * time the address is confirmed and signed in (claimWaitingPlaces), and the person then lands on their own area: My classes for a teacher,
 * the dashboard for an administrator. The confirmation link returns to the sign-in page, which sends a signed-in person to that area.
 * It takes no return address, so it cannot be used as a redirect. Messages are plain English, like the other team pages.
 */
export async function signupTeam(fd: FormData) {
  const l = loc(fd);
  const parsed = inviteSignupSchema.safeParse({ fullName: fd.get("fullName"), email: fd.get("email"), password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) back(l, "/signup", parsed.error.issues[0].message, undefined, TEAM_ENTRY);
  const { fullName, email, password } = parsed.data!;
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { full_name: fullName }, emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(href(l, "/login"))}` },
  });
  if (error) back(l, "/signup", error.message, undefined, TEAM_ENTRY);
  // Email confirmation off: the person is signed in already, so claim the place and go straight to their area.
  if (data?.session && data.user) {
    await claimWaitingPlaces(supabase);
    redirect(await homeAfterSignIn(supabase, data.user.id, l));
  }
  redirect(`${href(l, "/login")}?${TEAM_ENTRY}&notice=${encodeURIComponent("Check your email to confirm your account. After you confirm, sign in and you land in your team area.")}`);
}

/**
 * "Register as an academy" on the sign-up page: the owner's account and the academy in one step. When email confirmation is on
 * (the normal case) the academy waits in the account's metadata and is created the first time the owner is signed in; when a
 * session comes back straight away it is created here.
 */
export async function signupAcademy(fd: FormData) {
  const l = loc(fd);
  const parsed = signupAcademySchema.safeParse(answersFromForm(fd));
  if (!parsed.success) backAcademy(l, parsed.error.issues[0].message);
  const d = parsed.data!;
  const supabase = await createClient();
  // Before an account exists, say if the address is taken. Skipped quietly if migration 27 has not been applied yet.
  const taken = await supabase.rpc("academy_slug_taken", { p_slug: d.slug });
  if (!taken.error && taken.data === true) backAcademy(l, msg("That web address is already taken. Try another."));

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const finishPath = href(l, ACADEMY_FINISH_PATH);
  const { data, error } = await supabase.auth.signUp({
    email: d.email, password: d.password,
    options: {
      data: { full_name: d.full_name, phone: d.whatsapp, country: d.country, pending_academy: pendingNote(d) },
      emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(finishPath)}`,
    },
  });
  if (error) backAcademy(l, error.message);
  if (data?.session) {
    const done = await finishPendingAcademy(supabase);
    if (done.state === "done") redirect(`${href(l, `/academy/${done.slug}`)}?welcome=1`);
    if (done.state === "failed") redirect(`${href(l, "/academy/register")}?error=${encodeURIComponent(done.error)}`);
  }
  redirect(`${href(l, "/login")}?notice=${encodeURIComponent(msg("Check your email to confirm your account. Your academy is set up as soon as you sign in."))}&next=${encodeURIComponent(finishPath)}`);
}

/**
 * "Is this web address free?" for the live check beside the field on the registration form. It answers the same yes or no that anyone
 * could learn by opening /a/{address}. "unknown" means the check could not run (migration 27 not applied, or the database is busy):
 * the form then says nothing and the real check happens when it is submitted.
 */
export async function slugAvailability(slug: string): Promise<"free" | "taken" | "invalid" | "unknown"> {
  const s = String(slug ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s) || RESERVED_SLUGS.includes(s)) return "invalid";
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("academy_slug_taken", { p_slug: s });
    if (error || typeof data !== "boolean") return "unknown";
    return data ? "taken" : "free";
  } catch {
    return "unknown";
  }
}

export async function requestReset(fd: FormData) {
  const l = loc(fd);
  const parsed = forgotSchema.safeParse({ email: fd.get("email") });
  if (!parsed.success) back(l, "/forgot-password", parsed.error.issues[0].message);
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  // The result is deliberately ignored: the answer must not reveal whether an account exists.
  await supabase.auth.resetPasswordForEmail(parsed.data!.email, {
    redirectTo: `${site}/auth/callback?next=${encodeURIComponent(href(l, "/reset-password"))}`,
  });
  redirect(`${href(l, "/forgot-password")}?notice=${encodeURIComponent(msg("If an account exists for that address, we have sent a reset link. It expires in one hour."))}`);
}

export async function setNewPassword(fd: FormData) {
  const l = loc(fd);
  const parsed = resetSchema.safeParse({ password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) back(l, "/reset-password", parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) back(l, "/forgot-password", msg("That reset link is invalid or has expired. Request a new one."));
  const { error } = await supabase.auth.updateUser({ password: parsed.data!.password });
  if (error) back(l, "/reset-password", /different|same/i.test(error.message) ? msg("Choose a password you have not used before.") : msg("Could not update the password. Request a new reset link."));
  await supabase.auth.signOut({ scope: "global" }); // end every session, including any an attacker may hold
  redirect(`${href(l, "/login")}?notice=${encodeURIComponent(msg("Password updated. Sign in with your new password."))}`);
}

export async function updateName(fd: FormData) {
  const l = loc(fd);
  const name = String(fd.get("fullName") ?? "").trim();
  if (name.length < 2 || name.length > 120) back(l, "/account", msg("Enter your name (2 to 120 characters)."));
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(href(l, "/login"));
  // Gender is optional here: accounts made before it was asked for can add it, and a blank choice leaves it unchanged.
  const gender = GENDER_VALUES.find((g) => g === fd.get("gender"));
  // RLS (profiles_update_own) restricts this to the caller's own row.
  const { error } = await supabase.from("profiles").update(gender ? { full_name: name, gender } : { full_name: name }).eq("id", data.user.id);
  if (error) back(l, "/account", msg("Could not save your name."));
  redirect(href(l, "/account"));
}

/** The "Your background" card on the account page: the student's answers, replaced as a whole (a cleared optional answer is cleared; the required ones must stay answered). */
export async function updateBackground(fd: FormData) {
  const l = loc(fd);
  const parsed = studentProfileSchema.safeParse(studentAnswersFromForm(fd));
  if (!parsed.success) back(l, "/account", parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(href(l, "/login"));
  // RLS (profiles_update_own) restricts this to the caller's own row.
  const { error } = await supabase.from("profiles").update(studentColumns(parsed.data!)).eq("id", data.user.id);
  if (error) back(l, "/account", msg("Could not save your background."));
  redirect(`${href(l, "/account")}?notice=${encodeURIComponent(msg("Your background is saved."))}`);
}

export async function signOut(fd: FormData) {
  const l = loc(fd);
  const supabase = await createClient();
  await supabase.auth.signOut();
  // The invitation page's "use a different account" comes back to the invitation. Nothing else may choose where this goes.
  const returnTo = fd.get("next") ? postLoginPath(l, fd.get("next")) : undefined;
  redirect(returnTo && inviteTokenIn(returnTo) ? returnTo : href(l));
}

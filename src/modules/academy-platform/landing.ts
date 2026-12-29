import type { createClient } from "@/lib/supabase/server";
import { href, type Locale } from "@/lib/i18n/config";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Where a person lands after signing in when no page asked for them. The owner or administrator of one academy goes straight to its
 * dashboard; of several, to the list of their academies; a teacher to "My classes"; everyone else (students) to their account page.
 * Anything that goes wrong reading memberships falls back to the account page, so signing in never fails because of this.
 */
export async function homeAfterSignIn(supabase: Supabase, userId: string, locale: Locale): Promise<string> {
  const account = href(locale, "/account");
  const { data: staff } = await supabase.from("memberships").select("academy_id")
    .eq("user_id", userId).eq("status", "active").in("role", ["academy_owner", "academy_admin"]);
  const ids = [...new Set((staff ?? []).map((m) => m.academy_id as string))];
  if (ids.length === 0) return (await isTeacher(supabase, userId)) ? href(locale, "/my-classes") : account;
  if (ids.length > 1) return href(locale, "/academy");
  const { data: academy } = await supabase.from("academies").select("slug").eq("id", ids[0]).is("deleted_at", null).maybeSingle();
  return academy?.slug ? href(locale, `/academy/${academy.slug}`) : account;
}

/** True when the person is an active teacher (instructor) of at least one academy. A teacher is not staff: they have no dashboard. */
async function isTeacher(supabase: Supabase, userId: string): Promise<boolean> {
  const { data } = await supabase.from("memberships").select("academy_id")
    .eq("user_id", userId).eq("status", "active").eq("role", "instructor").limit(1);
  return (data ?? []).length > 0;
}

/**
 * Where a person goes after the staff sign-in, or null when they are not staff. The platform owner opens the chooser at /admin; an
 * owner or administrator of an academy opens its dashboard (the list of their academies when there are several). A student or a
 * teacher is not staff: they sign in from the ordinary page instead.
 */
export async function staffHome(supabase: Supabase, userId: string, locale: Locale): Promise<string | null> {
  const { data: owner } = await supabase.rpc("is_super_admin");
  if (owner === true) return href(locale, "/admin");
  const home = await homeAfterSignIn(supabase, userId, locale);
  // The account page (students) and "My classes" (teachers) are where a non-staff person lands, so neither counts as a staff home.
  return home === href(locale, "/account") || home === href(locale, "/my-classes") ? null : home;
}

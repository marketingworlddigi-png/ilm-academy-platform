import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { href, type Locale } from "@/lib/i18n/config";
import { isAcademyMode } from "@/lib/site-mode";
import { needsCode } from "@/lib/auth/staff";

export async function getSessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser(); // validates the JWT with Supabase Auth, not just the cookie
  return { supabase, user: data.user };
}

export async function requireUser(locale: Locale) {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(href(locale, "/login"));
  return { supabase, user };
}

/**
 * Like requireUser, for the owner's and the academy's dashboards. On the academy's own site a signed-out visitor is sent to the staff
 * sign-in (/admin/login), not the students' page; the platform keeps its single sign-in. A person whose account has two-step sign-in
 * switched on but who has not typed the code yet is sent to the code step. People without two-step sign-in are never affected.
 */
export async function requireStaffUser(locale: Locale) {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(isAcademyMode() ? href(locale, "/admin/login") : href(locale, "/login"));
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (needsCode(aal)) redirect(`${href(locale, "/admin/login")}?step=code`);
  return { supabase, user };
}

/** Server-side gate. The database (RLS) still enforces every write independently. */
export async function requireSuperAdmin(locale: Locale) {
  const { supabase, user } = await requireStaffUser(locale);
  const { data } = await supabase.rpc("is_super_admin");
  if (data !== true) redirect(href(locale, "/account"));
  return { supabase, user };
}

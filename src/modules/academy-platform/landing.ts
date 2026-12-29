import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/lib/i18n/config";
import { landingFor, loadRoles, staffLandingFor } from "@/lib/auth/areas";

/**
 * Where a person lands after signing in when no page asked for them. The owner of the platform goes to the admin console; the owner or
 * administrator of one academy to its dashboard (of several, to the list of their academies); a teacher to "My classes"; everyone else
 * (students) to their own page. Anything that goes wrong reading memberships falls back to the students' page, so signing in never fails
 * because of this. The rules themselves are in lib/auth/areas.ts, shared with the top bar and the account menu.
 */
export async function homeAfterSignIn(supabase: SupabaseClient, userId: string, locale: Locale): Promise<string> {
  return landingFor(await loadRoles(supabase, userId), locale);
}

/**
 * Where a person goes after the staff sign-in, or null when they are not staff. The platform owner opens the chooser at /admin; an
 * owner or administrator of an academy opens its dashboard (the list of their academies when there are several). A student or a
 * teacher is not staff: they sign in from the ordinary page instead.
 */
export async function staffHome(supabase: SupabaseClient, userId: string, locale: Locale): Promise<string | null> {
  return staffLandingFor(await loadRoles(supabase, userId), locale);
}

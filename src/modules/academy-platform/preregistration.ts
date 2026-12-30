import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * An academy can list a student before they have an account (student import). The first time that person signs in with the confirmed
 * email address, the places waiting for them are applied: they become a student of the academy, enrolled in the course and batch
 * the academy chose. The same goes for the team: someone added from the "Add them now" form before they had an account joins as a teacher,
 * administrator or helper at their first sign-in. Signing in never fails because of this: a database without migration 36 or 63, or any
 * other error, is ignored.
 */
export async function claimWaitingPlaces(supabase: Supabase): Promise<void> {
  try {
    await supabase.rpc("claim_student_preregistrations");
  } catch {
    // Nothing to do: the places stay waiting and are tried again at the next sign-in.
  }
  try {
    await supabase.rpc("claim_team_invites");
  } catch {
    // Same: a place held for the team is tried again at the next sign-in.
  }
}

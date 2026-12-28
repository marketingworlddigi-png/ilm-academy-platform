import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingMigration } from "@/modules/academy-platform/errors";

// Migration 48 adds links for books and notes. Until it has been run on the project, the app must carry on exactly as before: the public
// book pages must not ask for a column that is not there yet. One light probe answers that, and a yes is remembered for as long as this
// server process lives (a migration is never taken back). A no is remembered for a minute, so running the migration takes effect quickly.

let known: { ready: boolean; at: number } | null = null;
const RETRY_MS = 60_000;

/** Has migration 48 been run? Any answer other than "that column does not exist" counts as not known yet and is not remembered. */
export async function linksReady(db: SupabaseClient): Promise<boolean> {
  if (known && (known.ready || Date.now() - known.at < RETRY_MS)) return known.ready;
  const { error } = await db.from("resources").select("has_external_file").limit(1);
  if (!error) { known = { ready: true, at: Date.now() }; return true; }
  if (isMissingMigration(error)) { known = { ready: false, at: Date.now() }; return false; }
  return false;
}

/** For tests: forget what was learned. */
export function forgetLinksReady() { known = null; }

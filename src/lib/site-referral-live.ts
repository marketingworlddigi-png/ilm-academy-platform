import "server-only";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";
import { readReferralProgram, type SiteReferral } from "@/modules/academy-platform/site-referral";

/**
 * Is the owner's referral program on? The public pages that talk about it (the Refer a family page, its link in the footer, the code
 * box on the free trial form) ask this and show themselves only when the answer is yes.
 *
 * The read goes through the anonymous `site_referral_program()` database function (migration 59), which returns only on or off and the
 * percentage, for the owner's own academy. It is remembered for a minute inside one server process, like the course list, and it never
 * throws: if the database is slow, unreachable or the migration has not been run, the answer is "unknown" and each page decides what to
 * do with that (the Refer a family page stays hidden; the trial form keeps its code box, because a box that is not needed does no harm).
 */

const FRESH_MS = 60_000;
const FAILED_MS = 30_000;
const TIMEOUT_MS = 2_500;

let memo: { at: number; keep: number; value: SiteReferral } | null = null;
let inflight: Promise<SiteReferral> | null = null;

async function read(): Promise<SiteReferral> {
  if (!isSupabaseConfigured()) return { state: "unknown" };
  try {
    const { data, error } = await createPublicClient().rpc("site_referral_program").abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error) throw new Error(error.message);
    const value = readReferralProgram(data);
    if (value.state === "unknown") throw new Error("unexpected answer");
    memo = { at: Date.now(), keep: FRESH_MS, value };
  } catch {
    // Keep what we last knew (or "unknown") and look again soon.
    memo = { at: Date.now(), keep: FAILED_MS, value: memo?.value ?? { state: "unknown" } };
  }
  return memo.value;
}

/** The program's state, from memory when fresh. Never throws. For route handlers (sitemap) that are already cached. */
export async function siteReferralForRoute(): Promise<SiteReferral> {
  if (memo && Date.now() - memo.at < memo.keep) return memo.value;
  inflight ??= read().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** For pages: asking for the request first makes the page render on each visit, so a program switched on today shows tomorrow's visitors. */
export async function siteReferral(): Promise<SiteReferral> {
  await connection();
  return siteReferralForRoute();
}

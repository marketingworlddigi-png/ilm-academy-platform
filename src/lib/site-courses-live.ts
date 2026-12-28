import "server-only";
import { connection } from "next/server";
import type { Course } from "@/content/academy/courses";
import { isSupabaseConfigured } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";
import { mergeSiteCourses, type SiteCourseRow } from "@/modules/academy-platform/site-page";

/**
 * The courses the website shows: the written ones plus every course the owner has published in the dashboard.
 *
 * The read goes through the anonymous `site_courses()` database function (migration 52), which returns only published courses of the
 * owner's own academy. It is remembered for a minute inside one server process, so a busy page does not hit the database for every
 * visitor, and a new course appears within about a minute of being published. If the database is slow, unreachable or the migration has
 * not been run, the website quietly keeps showing the written courses: a page never fails because of this read.
 */

const FRESH_MS = 60_000;
const FAILED_MS = 30_000;
const TIMEOUT_MS = 2_500;

let memo: { at: number; keep: number; rows: SiteCourseRow[] } | null = null;
let inflight: Promise<SiteCourseRow[]> | null = null;

async function readRows(): Promise<SiteCourseRow[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await createPublicClient().rpc("site_courses").abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error || !Array.isArray(data)) throw new Error(error?.message ?? "no rows");
    memo = { at: Date.now(), keep: FRESH_MS, rows: data as SiteCourseRow[] };
  } catch {
    // Keep what we last had (or nothing) and look again soon.
    memo = { at: Date.now(), keep: FAILED_MS, rows: memo?.rows ?? [] };
  }
  return memo.rows;
}

/** The published dashboard courses, from memory when fresh. Never throws. */
export async function siteCourseRows(): Promise<SiteCourseRow[]> {
  if (memo && Date.now() - memo.at < memo.keep) return memo.rows;
  inflight ??= readRows().finally(() => {
    inflight = null;
  });
  return inflight;
}

/**
 * For pages and components. Asking for the request first makes the page render on each visit instead of once at build time, which is
 * what lets a course published tomorrow show up without a new deploy.
 */
export async function siteCourses(): Promise<Course[]> {
  await connection();
  return mergeSiteCourses(await siteCourseRows());
}

export async function siteCourseBySlug(slug: string): Promise<Course | undefined> {
  return (await siteCourses()).find((c) => c.slug === slug);
}

/** The same list for route handlers (sitemap, llms.txt) that are already marked dynamic. */
export async function siteCoursesForRoute(): Promise<Course[]> {
  return mergeSiteCourses(await siteCourseRows());
}

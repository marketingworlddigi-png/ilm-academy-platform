import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { call } from "./data";
import { LIBRARY_BUCKET, type LibraryFile, type MyLibraryFile, type StorageSummary } from "./library-labels";

// Class library (migration 45). Each read is a function that checks who is asking; a null means migration 45 has not been run yet.

/** Every file of the academy, hidden ones too (staff with the classes scope). */
export const getAcademyLibrary = cache((academyId: string) => call<LibraryFile[]>("academy_library", { p_academy: academyId }));

/** What the signed-in student or teacher may read in this academy, newest first. */
export const getMyLibrary = cache((academyId: string) => call<MyLibraryFile[]>("my_library", { p_academy: academyId, p_limit: 300 }));

/** The plan's allowance and what is used (staff with the classes scope). */
export const getAcademyStorage = cache((academyId: string) => call<StorageSummary>("academy_storage", { p_academy: academyId }));

/**
 * One-hour links so the browser can open files. The caller's own session signs them, so the storage policy decides who may read: class
 * staff for their academy, a student for files meant for them. A file that cannot be signed is simply left out of the map.
 */
export async function libraryUrls(allPaths: Array<string | null>): Promise<Record<string, string>> {
  // Web links (migration 48) have no stored file, so their rows carry no path and are skipped.
  const paths = allPaths.filter((p): p is string => !!p);
  if (paths.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from(LIBRARY_BUCKET).createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

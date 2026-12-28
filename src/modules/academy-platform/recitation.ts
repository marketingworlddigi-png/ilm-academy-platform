import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { call } from "./data";
import { RECITATION_BUCKET, type InboxRecitation, type MyRecitation } from "./recitation-labels";

// Recitation (migration 41). Each read is a function that checks who is asking; a null means migration 41 has not been run yet.

/** The academy's recordings, waiting ones first (staff with the classes scope). */
export const getRecitationInbox = cache((academyId: string) => call<InboxRecitation[]>("recitation_inbox", { p_academy: academyId, p_limit: 100 }));

/** The signed-in student's own recordings, newest first. Null means the database update has not been applied. */
export const getMyRecitations = cache((academyId: string) => call<MyRecitation[]>("my_recitations", { p_academy: academyId, p_limit: 100 }));

/**
 * One-hour links so the browser can play recordings. The caller's own session signs them, so the storage policy decides who may listen:
 * the student for their own folder, class staff for the academy's. A recording that cannot be signed is simply left out of the map.
 */
export async function recitationUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from(RECITATION_BUCKET).createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describeLink, type ExternalLink } from "./external-link";

export type FilePurpose = "view" | "download";
export type FileAccessResult =
  | { ok: true; kind: "stored"; url: string; expiresInSeconds: number }
  /** The book's file is a web link (Google Drive and the like). `url` is the address to open; it does not expire and is not a lock. */
  | { ok: true; kind: "link"; url: string; link: ExternalLink; expiresInSeconds: null }
  | { ok: false; reason: "denied" | "no_file" | "sign_failed" };

const BUCKET = "resources-private";
const TTL_SECONDS = 60;

/**
 * Issues a short-lived signed URL for a protected file, or, when the book's file is a web link, the link.
 * `supabase` MUST be the per-request user client (RLS applies), never the admin client:
 * the database function public.can_access_resource() is the single source of truth, and the storage
 * policy re-checks it, so a leaked URL expires quickly and direct bucket access is still denied.
 * A link is a different thing: it is a pointer to a file that stays on someone else's site, so it cannot expire. The database still
 * decides who is SHOWN it (resource_link_for asks can_access_resource first), but anyone who has the address can open the file if the
 * other site's sharing allows it.
 * Note: "view" prevents unauthorised access but cannot technically stop an authorised viewer saving the file.
 */
export async function getProtectedFileUrl(supabase: SupabaseClient, resourceId: string, purpose: FilePurpose): Promise<FileAccessResult> {
  const { data: allowed, error } = await supabase.rpc("can_access_resource", { p_resource: resourceId, p_purpose: purpose });
  if (error || allowed !== true) return { ok: false, reason: "denied" };

  const { data: row } = await supabase.from("resources").select("storage_path").eq("id", resourceId).maybeSingle();
  if (!row?.storage_path) return externalLinkFor(supabase, resourceId, purpose);

  const { data, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.storage_path, TTL_SECONDS, purpose === "download" ? { download: true } : undefined);
  if (signError || !data) return { ok: false, reason: "sign_failed" };
  return { ok: true, kind: "stored", url: data.signedUrl, expiresInSeconds: TTL_SECONDS };
}

/**
 * The book has no stored file: is its file a link? Before migration 48 the function does not exist, the call errors, and the answer is
 * the same "no file" as it always was.
 */
async function externalLinkFor(supabase: SupabaseClient, resourceId: string, purpose: FilePurpose): Promise<FileAccessResult> {
  const { data, error } = await supabase.rpc("resource_link_for", { p_resource: resourceId, p_purpose: purpose });
  if (error || typeof data !== "string" || !data) return { ok: false, reason: "no_file" };
  const link = describeLink(data);
  // An address the rules no longer accept is never handed to a browser.
  if (!link) return { ok: false, reason: "no_file" };
  return { ok: true, kind: "link", url: link.url, link, expiresInSeconds: null };
}

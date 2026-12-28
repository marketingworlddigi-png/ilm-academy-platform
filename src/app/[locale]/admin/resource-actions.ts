"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/lib/auth/session";
import { href, routePath } from "@/lib/i18n/config";
import { idSchema } from "@/modules/catalog/schemas";
import { catalogErrorMessage, NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { copyrightSchema, resourceSchema } from "@/modules/library/schemas";
import { BULK_LIMIT, bulkMessage, hasMainFile, listQuery, parseState, planBulk, type ListRow } from "@/modules/library/admin-list";
import { checkExternalLink } from "@/modules/library/external-link";
import { linksReady } from "@/modules/library/external";
import { isExpectedObjectName, UPLOAD_RULES, type UploadKind } from "@/modules/library/uploads";
import { finish, localeOf, raw } from "./action-utils";

// Same model as catalog-actions: the user's own client, so row-level security and the database triggers
// (insert guard, soft-delete function) are the authority. These actions add validation and readable messages.

const detail = (id: string) => `/admin/resources/${id}`;
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";
const LINKS_NOT_READY = "Web links are not switched on yet. Run supabase/combined-migrations-48.sql in the Supabase SQL editor first.";

export async function createResource(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireSuperAdmin(l);
  const parsed = resourceSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, "/admin/resources", "error", firstIssue(parsed.error));
  const placement = await checkPlacement(supabase, parsed.data);
  if (placement.error) return finish(l, "/admin/resources", "error", placement.error);
  const { data, error } = await supabase.from("resources")
    .insert({ ...parsed.data, board_id: placement.board_id, academy_id: null, created_by: user.id, status: "draft" })
    .select("id").single();
  if (error || !data) return finish(l, "/admin/resources", "error", catalogErrorMessage(error, "resource"));
  return redirect(`${href(l, detail(data.id))}?notice=${encodeURIComponent("Resource created as a draft. Upload the main file, then publish it.")}`);
}

export async function updateResource(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  const parsed = resourceSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, detail(id.data), "error", firstIssue(parsed.error));
  const placement = await checkPlacement(supabase, parsed.data);
  if (placement.error) return finish(l, detail(id.data), "error", placement.error);
  const { data, error } = await supabase.from("resources")
    .update({ ...parsed.data, board_id: placement.board_id }).eq("id", id.data).is("deleted_at", null).select("id");
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "resource"));
  if (!data?.length) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  return finish(l, detail(id.data), "notice", "Resource saved.");
}

/** A level must exist, a subject must be offered at that level, and the board is always derived from the level. */
async function checkPlacement(supabase: Awaited<ReturnType<typeof createClient>>, v: { board_id: string | null; level_id: string | null; subject_id: string | null }) {
  if (!v.level_id) {
    if (v.subject_id) return { board_id: v.board_id, error: "Choose a level before choosing a subject." };
    return { board_id: v.board_id, error: null };
  }
  const { data: level } = await supabase.from("levels").select("board_id").eq("id", v.level_id).maybeSingle();
  if (!level) return { board_id: null, error: "That level no longer exists." };
  if (v.board_id && v.board_id !== level.board_id) return { board_id: null, error: "The chosen level does not belong to the chosen board." };
  if (v.subject_id) {
    const { data: link } = await supabase.from("level_subjects").select("subject_id")
      .eq("level_id", v.level_id).eq("subject_id", v.subject_id).maybeSingle();
    if (!link) return { board_id: null, error: "That subject is not offered at the chosen level. Link it on the level page first." };
  }
  return { board_id: level.board_id as string, error: null };
}

/** Called after the browser has uploaded straight to Storage: verify the object, then record its path. */
export async function attachUpload(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  const kind = String(fd.get("kind")) as UploadKind;
  const path = String(fd.get("path") ?? "");
  if (!id.success || !(kind in UPLOAD_RULES) || !isExpectedObjectName(kind, id.data, path)) {
    return finish(l, id.success ? detail(id.data) : "/admin/resources", "error", "That upload was not recognised.");
  }
  const rule = UPLOAD_RULES[kind];
  const slash = path.lastIndexOf("/");
  const { data: found, error: listError } = await supabase.storage.from(rule.bucket).list(path.slice(0, slash), { search: path.slice(slash + 1) });
  if (listError || !found?.some((o) => o.name === path.slice(slash + 1))) {
    return finish(l, detail(id.data), "error", "The file did not finish uploading. Please try again.");
  }
  // A resource whose main file is a web link cannot also hold an upload (the database refuses it), so the upload takes the link's place
  // in one step. Before migration 48 there are no links and this is skipped.
  if (kind === "main" && await linksReady(supabase)) {
    const { data: cur } = await supabase.from("resources").select("has_external_file").eq("id", id.data).is("deleted_at", null).maybeSingle();
    if (cur?.has_external_file === true) {
      const { error } = await supabase.rpc("clear_resource_link", { p_resource: id.data, p_new_path: path });
      if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "file"));
      return finish(l, detail(id.data), "notice", "File uploaded. It replaces the web link.");
    }
  }
  const write = kind === "evidence"
    ? await supabase.from("copyright_permissions").update({ evidence_file_path: path }).eq("resource_id", id.data).select("resource_id")
    : await supabase.from("resources").update(kind === "main" ? { storage_path: path } : { cover_path: path }).eq("id", id.data).is("deleted_at", null).select("id");
  if (write.error) return finish(l, detail(id.data), "error", catalogErrorMessage(write.error, "file"));
  if (!write.data?.length) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  const label = { main: "File", cover: "Cover", evidence: "Evidence file" }[kind];
  return finish(l, detail(id.data), "notice", `${label} uploaded.`);
}

/**
 * Keep the main file on another site (Google Drive and the like). The address is checked here for a readable message and again by the
 * database, which is the real gate. An uploaded file this replaces is removed from private storage afterwards.
 */
export async function setResourceLink(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  const check = checkExternalLink(fd.get("url"));
  if (!check.ok) return finish(l, detail(id.data), "error", check.error);
  if (!await linksReady(supabase)) return finish(l, detail(id.data), "error", LINKS_NOT_READY);
  const { data: oldPath, error } = await supabase.rpc("set_resource_link", { p_resource: id.data, p_url: check.link.url });
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "link"));
  let removed = false;
  if (typeof oldPath === "string" && oldPath) {
    // Best effort: the link is already in place, so a failed clean-up must not turn the save into an error.
    const { error: rmError } = await supabase.storage.from(UPLOAD_RULES.main.bucket).remove([oldPath]);
    removed = !rmError;
  }
  const note = typeof oldPath === "string" && oldPath ? (removed ? " The uploaded file it replaces was removed." : " The uploaded file it replaces could not be removed from storage.") : "";
  return finish(l, detail(id.data), "notice", `Link saved (${check.link.providerLabel}).${note}`);
}

/** Take the web link off. A published book with no file left goes back to draft, and the message says so. */
export async function clearResourceLink(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  if (!await linksReady(supabase)) return finish(l, detail(id.data), "error", LINKS_NOT_READY);
  const { data: unpublished, error } = await supabase.rpc("clear_resource_link", { p_resource: id.data });
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "link"));
  return finish(l, detail(id.data), "notice", unpublished === true ? "Link removed. The book had no other file, so it was moved back to draft." : "Link removed.");
}

export async function saveCopyright(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  const parsed = copyrightSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, detail(id.data), "error", firstIssue(parsed.error));
  // Only the optional source notes are written. The old status, grants and expiry columns are left exactly as they are.
  const { data, error } = await supabase.from("copyright_permissions")
    .update(parsed.data).eq("resource_id", id.data).select("resource_id");
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "source record"));
  if (!data?.length) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  return finish(l, detail(id.data), "notice", "Source record saved.");
}

export async function publishResource(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  // select("*") so the link flag comes along once migration 48 exists and nothing breaks before it.
  const { data: res } = await supabase.from("resources").select("*").eq("id", id.data).is("deleted_at", null).maybeSingle();
  if (!res) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  if (!hasMainFile(res)) return finish(l, detail(id.data), "error", "Add the main file (an upload or a web link) before publishing.");
  const { data, error } = await supabase.from("resources").update({ status: "published" }).eq("id", id.data).select("id");
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "resource"));
  if (!data?.length) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  return finish(l, detail(id.data), "notice", "Published. It is now visible in the public library.");
}

export async function unpublishResource(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  const status = fd.get("status") === "archived" ? "archived" : "draft";
  if (!id.success) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  const { data, error } = await supabase.from("resources").update({ status }).eq("id", id.data).is("deleted_at", null).select("id");
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "resource"));
  if (!data?.length) return finish(l, detail(id.data), "error", NOT_FOUND_OR_DENIED);
  return finish(l, detail(id.data), "notice", status === "archived" ? "Archived. It is hidden from the public library." : "Moved back to draft. It is hidden from the public library.");
}

/**
 * Publish, or move back to draft, the rows ticked on the Resources list. Each row goes through the same rules as the single-book
 * buttons (no file, no publishing); rows that cannot change are left alone and counted in the message. The admin lands back on the
 * same filtered page.
 */
export async function bulkResources(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const state = parseState({ show: String(fd.get("show") ?? ""), kind: String(fd.get("kind") ?? ""), q: String(fd.get("q") ?? ""), page: String(fd.get("page") ?? "") });
  const back = (kind: "error" | "notice", msg: string): never => {
    const qs = listQuery(state);
    revalidatePath(routePath(l, "/admin/resources"));
    return redirect(`${href(l, "/admin/resources")}${qs}${qs ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
  };
  const op = fd.get("op") === "publish" ? "publish" : fd.get("op") === "draft" ? "draft" : null;
  const chosen = [...new Set(fd.getAll("ids").map(String))].filter((v) => idSchema.safeParse(v).success);
  if (!op) return back("error", "Choose what to do with the selected resources.");
  if (chosen.length === 0) return back("error", "Tick at least one resource first.");
  if (chosen.length > BULK_LIMIT) return back("error", `Change at most ${BULK_LIMIT} resources at a time. Untick some and try again.`);

  // The link flag only exists once migration 48 has been run; asking for it before then would fail the whole read.
  const withLinks = await linksReady(supabase);
  const { data: rows, error: readError } = await supabase.from("resources").select(`id, status, storage_path${withLinks ? ", has_external_file" : ""}`).in("id", chosen).is("deleted_at", null);
  if (readError) return back("error", catalogErrorMessage(readError, "resource"));
  const plan = planBulk(op, chosen, (rows ?? []) as unknown as ListRow[]);
  if (plan.apply.length === 0) return back("error", bulkMessage(op, 0, plan));

  const { data, error } = await supabase.from("resources")
    .update({ status: op === "publish" ? "published" : "draft" }).in("id", plan.apply).is("deleted_at", null).select("id");
  if (error) return back("error", catalogErrorMessage(error, "resource"));
  return back("notice", bulkMessage(op, data?.length ?? 0, plan));
}

/** Soft delete: the row and its files stay for audit, but it disappears everywhere. */
export async function deleteResource(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success || fd.get("confirm") !== "on") return finish(l, "/admin/resources", "error", "Tick the confirmation box to delete.");
  // Through a function: a plain UPDATE setting deleted_at fails the SELECT policy on the new row.
  const { data: deleted, error } = await supabase.rpc("soft_delete_resource", { p_resource: id.data });
  if (error) return finish(l, detail(id.data), "error", catalogErrorMessage(error, "resource"));
  if (!deleted) return finish(l, "/admin/resources", "error", NOT_FOUND_OR_DENIED);
  return finish(l, "/admin/resources", "notice", "Resource deleted.");
}

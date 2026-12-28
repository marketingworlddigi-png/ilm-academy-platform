"use server";
import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { isMissingMigration, platformErrorMessage } from "@/modules/academy-platform/errors";
import { LINK_MAX_LENGTH, checkExternalLink } from "@/modules/library/external-link";
import { LIBRARY_BUCKET, LIBRARY_KINDS, LIBRARY_MAX_BYTES, LIBRARY_MIMES, LIBRARY_PATH_OK } from "@/modules/academy-platform/library-labels";
import { finish, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// The academy's class library, staff side: register a file the browser has already uploaded, change its details, or delete it. The database
// checks who may do each one, whether the plan has room, and that the file is really in storage.

const TITLE = "Give the file a title of up to 120 characters";
const fields = {
  title: z.string().trim().min(1, TITLE).max(120, TITLE),
  kind: z.enum(LIBRARY_KINDS, { error: "Choose what kind of file this is" }),
  description: z.string().trim().max(500, "Keep the description under 500 characters").transform((v) => v || null),
  // An empty value means every student of the academy.
  course: z.string().trim().transform((v) => v || null).pipe(idSchema.nullable()),
};

const add = z.object({
  ...fields,
  mime: z.string().refine((v) => v in LIBRARY_MIMES, "This kind of file is not accepted. Use PDF, Word, PowerPoint, an image or audio."),
  size: z.coerce.number({ error: "A file can be up to 50 MB" }).int().min(1, "That file is empty").max(LIBRARY_MAX_BYTES, "A file can be up to 50 MB"),
  rights: z.literal("on", { error: "Confirm that your academy may share this file with its students" }),
});

export async function addLibraryFile(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/library`;
  const path = String(fd.get("path") ?? "");
  const own = LIBRARY_PATH_OK(academyId, path);
  // A failed attempt must not leave an unregistered file behind, so it is removed (class staff may remove their academy's files).
  const fail = async (message: string) => {
    if (own) await supabase.storage.from(LIBRARY_BUCKET).remove([path]);
    return finish(l, here, "error", message);
  };
  if (!own) return finish(l, here, "error", "Choose a file to upload first");
  const parsed = add.safeParse(raw(fd));
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const d = parsed.data;
  const { error } = await supabase.rpc("add_academy_file", {
    p_academy: academyId, p_title: d.title, p_kind: d.kind, p_description: d.description, p_course: d.course,
    p_path: path, p_mime: d.mime, p_size: d.size, p_rights: true,
  });
  if (error) return fail(platformErrorMessage(error));
  return finish(l, here, "notice", d.course ? "The file was added. Students of that course can open it now." : "The file was added. Your students can open it now.");
}

const link = z.object({
  ...fields,
  url: z.string().trim().min(1, "Paste the address of the file").max(LINK_MAX_LENGTH, "That address is too long"),
  rights: z.literal("on", { error: "Confirm that your academy may share this file with its students" }),
});

/**
 * A book or note kept on another site (Google Drive and the like). Nothing is uploaded, so it uses no storage. The address is checked here
 * for a readable message and again by the database. Students open it on its own site, in a new tab.
 */
export async function addLibraryLink(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/library`;
  const parsed = link.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const check = checkExternalLink(d.url);
  if (!check.ok) return finish(l, here, "error", check.error);
  const { error } = await supabase.rpc("add_academy_link", {
    p_academy: academyId, p_title: d.title, p_kind: d.kind, p_description: d.description, p_course: d.course,
    p_url: check.link.url, p_rights: true,
  });
  if (error) {
    // Before migration 48 the function does not exist; say so in words an academy can act on.
    if (isMissingMigration(error)) return finish(l, here, "error", "Links are not switched on yet. Please try again later.");
    return finish(l, here, "error", platformErrorMessage(error));
  }
  return finish(l, here, "notice", d.course ? "The link was added. Students of that course can open it now." : "The link was added. Your students can open it now.");
}

const edit = z.object({ id: idSchema, ...fields, visible: z.enum(["on", "off"]) });

export async function updateLibraryFile(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/library`;
  const parsed = edit.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const { error } = await supabase.rpc("update_academy_file", {
    p_id: d.id, p_title: d.title, p_kind: d.kind, p_description: d.description, p_course: d.course, p_visible: d.visible === "on",
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Saved.");
}

export async function deleteLibraryFile(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/library`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const { data, error } = await supabase.rpc("delete_academy_file", { p_id: id.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  // The row is gone; the function hands back where the file was. The storage policy lets class staff remove their academy's files.
  if (typeof data === "string" && data) await supabase.storage.from(LIBRARY_BUCKET).remove([data]);
  return finish(l, here, "notice", "The file was deleted.");
}

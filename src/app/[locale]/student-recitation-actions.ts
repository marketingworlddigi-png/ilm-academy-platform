"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { RECITATION_BUCKET, RECITATION_MAX_BYTES, RECITATION_MAX_SECONDS, RECITATION_PATH_OK } from "@/modules/academy-platform/recitation-labels";
import { finish, localeOf, raw } from "./admin/action-utils";

// A student sends a recording to their teacher, or deletes one. The browser has already put the file in private Storage; this action checks
// the form and calls submit_recitation, which checks everything again in the database. If anything fails after the upload, the file is
// removed so a failed attempt does not leave stray recordings behind.

const HERE = "/learn/recitations";

const TITLE = msg("Write what you are reciting, for example Surah Al-Mulk, ayah 1 to 10 (up to 120 characters)");
const LENGTH = msg("A recording can be from 1 second to 10 minutes long");
const SIZE = msg("The recording is too large. Keep it under 8 MB.");
const schema = z.object({
  title: z.string().trim().min(1, TITLE).max(120, TITLE),
  seconds: z.coerce.number({ error: LENGTH }).int(LENGTH).min(1, LENGTH).max(RECITATION_MAX_SECONDS, LENGTH),
  size: z.coerce.number({ error: SIZE }).int(SIZE).min(1, SIZE).max(RECITATION_MAX_BYTES, SIZE),
});

export async function submitRecitation(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const academy = idSchema.safeParse(fd.get("academy_id"));
  const path = String(fd.get("path") ?? "");
  const own = academy.success && RECITATION_PATH_OK(academy.data, user.id, path);
  const fail = async (message: string) => {
    if (own) await supabase.storage.from(RECITATION_BUCKET).remove([path]);
    return finish(l, HERE, "error", message);
  };
  if (!academy.success || !own) return finish(l, HERE, "error", msg("Record your recitation first"));
  const parsed = schema.safeParse(raw(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? msg("Check the form and try again."));
  const d = parsed.data;
  const { error } = await supabase.rpc("submit_recitation", { p_academy: academy.data, p_title: d.title, p_path: path, p_seconds: d.seconds, p_size: d.size });
  if (error) return fail(platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Sent. Your teacher will listen and reply here."));
}

export async function deleteMyRecitation(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, HERE, "error", msg("That recording was not found"));
  const { data, error } = await supabase.rpc("delete_recitation", { p_id: id.data });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  // The row is gone; the function hands back where the file was so it can be removed too (a student may remove their own files).
  if (typeof data === "string" && data) await supabase.storage.from(RECITATION_BUCKET).remove([data]);
  return finish(l, HERE, "notice", msg("The recording was deleted."));
}

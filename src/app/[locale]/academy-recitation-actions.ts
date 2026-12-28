"use server";
import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { HIFZ_QUALITIES } from "@/modules/academy-platform/hifz-labels";
import { RECITATION_BUCKET } from "@/modules/academy-platform/recitation-labels";
import { finish } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// A teacher's side of recitation: reply to a recording (choose how it went, write feedback), or delete one. The database checks who may do it.

const reply = z.object({
  rating: z.enum(HIFZ_QUALITIES, { error: "Choose how it went" }),
  feedback: z.string().trim().max(1000, "Keep the feedback under 1000 characters").transform((v) => v || null),
});

export async function reviewRecitation(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/recitations`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const parsed = reply.safeParse({ rating: fd.get("rating"), feedback: String(fd.get("feedback") ?? "") });
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("review_recitation", { p_id: id.data, p_rating: parsed.data.rating, p_feedback: parsed.data.feedback });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Reply saved. The student can read it now.");
}

export async function deleteRecitationStaff(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/recitations`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const { data, error } = await supabase.rpc("delete_recitation", { p_id: id.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  // The row is gone; the function hands back where the file was. The storage policy lets class staff remove their academy's files.
  if (typeof data === "string" && data) await supabase.storage.from(RECITATION_BUCKET).remove([data]);
  return finish(l, here, "notice", "The recording was deleted.");
}

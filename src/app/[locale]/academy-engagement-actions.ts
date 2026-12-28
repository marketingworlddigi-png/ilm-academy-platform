"use server";
import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// The academy's side of questions and reviews. The database checks who may do each one (admissions scope for questions; the owner and
// full administrators for reviews), so these actions only read the form and report the result.

const trimmed = (max: number, message: string) => z.string().trim().max(max, message).transform((v) => v || null);

export async function handleEnquiry(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/enquiries`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const handled = fd.get("handled") === "1";
  const note = trimmed(500, "Keep the note under 500 characters").safeParse(String(fd.get("note") ?? ""));
  if (!note.success) return finish(l, here, "error", firstIssue(note.error));
  const { error } = await supabase.rpc("handle_enquiry", { p_id: id.data, p_handled: handled, p_note: handled ? note.data : null });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", handled ? "Marked as answered." : "Moved back to waiting.");
}

export async function deleteEnquiryStaff(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/enquiries`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("delete_enquiry", { p_id: id.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "The question was deleted.");
}

export async function replyToReview(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/reviews`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const reply = trimmed(600, "Keep the reply under 600 characters").safeParse(String(fd.get("reply") ?? ""));
  if (!reply.success) return finish(l, here, "error", firstIssue(reply.error));
  const { error } = await supabase.rpc("reply_to_review", { p_id: id.data, p_reply: reply.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", reply.data ? "Reply saved. It shows under the review on your page." : "Reply removed.");
}

export async function setReviewHidden(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/reviews`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const hide = fd.get("hidden") === "1";
  const reason = trimmed(200, "Keep the reason under 200 characters").safeParse(String(fd.get("reason") ?? ""));
  if (!reason.success) return finish(l, here, "error", firstIssue(reason.error));
  const { error } = await supabase.rpc("set_review_hidden", { p_id: id.data, p_hidden: hide, p_reason: hide ? reason.data : null });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", hide ? "The review is hidden. The student can see why." : "The review is showing on your page again.");
}

"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { REVIEW_BODY_MAX, REVIEW_BODY_MIN } from "@/modules/academy-platform/engagement-labels";
import { finish, localeOf, raw } from "./admin/action-utils";

// A student writes, changes or withdraws their review of their academy. The database decides who may (an active student for a week or more).

const HERE = "/learn/review";

const STARS = msg("Choose a rating from 1 to 5 stars");
const BODY = msg("Write a few lines about your experience (10 to 600 characters)");
const schema = z.object({
  rating: z.coerce.number({ error: STARS }).int(STARS).min(1, STARS).max(5, STARS),
  body: z.string().trim().min(REVIEW_BODY_MIN, BODY).max(REVIEW_BODY_MAX, BODY),
});

export async function saveMyReview(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const academy = idSchema.safeParse(fd.get("academy_id"));
  if (!academy.success) return finish(l, HERE, "error", msg("That academy was not found"));
  const parsed = schema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, HERE, "error", parsed.error.issues[0]?.message ?? msg("Check the form and try again."));
  const { error } = await supabase.rpc("submit_review", { p_academy: academy.data, p_rating: parsed.data.rating, p_body: parsed.data.body });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Thank you. Your review is saved."));
}

export async function deleteMyReviewAction(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const academy = idSchema.safeParse(fd.get("academy_id"));
  if (!academy.success) return finish(l, HERE, "error", msg("That academy was not found"));
  const { error } = await supabase.rpc("delete_my_review", { p_academy: academy.data });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Your review was deleted."));
}

"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href, routePath } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { idSchema } from "@/modules/catalog/schemas";
import { isMissingMigration, platformErrorMessage } from "@/modules/academy-platform/errors";
import { isZone } from "@/modules/notifications/copy";
import { finish, localeOf } from "./admin/action-utils";

// Reading a notice: opening it marks it read and takes the person to the page it is about. The same actions serve the student inbox
// and the academy dashboard's notifications page. Only the signed-in person's own notices are ever touched (the database enforces it).

const STUDENT_INBOX = "/learn/notifications";

/** Where to come back to: the student inbox or one academy's dashboard page, nothing else. */
const backPath = (fd: FormData): string => {
  const v = String(fd.get("back") ?? "");
  return v === STUDENT_INBOX || /^\/academy\/[a-z0-9-]{1,80}\/notifications$/.test(v) ? v : STUDENT_INBOX;
};

/** A link stored with a notice is a path inside this site. Anything else is ignored. */
const safeLink = (v: unknown): string | null =>
  typeof v === "string" && /^\/[A-Za-z0-9/_-]*$/.test(v) && !v.startsWith("//") ? v : null;

export async function openNotification(fd: FormData) {
  const l = localeOf(fd);
  const back = backPath(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, back)));
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) redirect(href(l, back));
  const { data } = await supabase.from("notifications").select("link").eq("id", id.data).maybeSingle();
  await supabase.rpc("mark_notifications_read", { p_ids: [id.data] });
  revalidatePath(routePath(l, back));
  const link = safeLink(data?.link);
  redirect(href(l, link ?? back));
}

/** With no ids, everything of the person's is marked read; the dashboard page sends the ids it is showing instead. */
export async function markAllRead(fd: FormData) {
  const l = localeOf(fd);
  const back = backPath(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, back)));
  const ids = fd.getAll("id").map((v) => idSchema.safeParse(v)).flatMap((r) => (r.success ? [r.data] : []));
  const { error } = await supabase.rpc("mark_notifications_read", { p_ids: ids.length > 0 ? ids : null });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", msg("All notices marked as read."));
}

export async function setEmailPref(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, STUDENT_INBOX)));
  const on = String(fd.get("enabled")) === "1";
  const { error } = await supabase.rpc("set_email_notifications", { p_enabled: on });
  if (error) return finish(l, STUDENT_INBOX, "error", platformErrorMessage(error));
  return finish(l, STUDENT_INBOX, "notice", on ? msg("Emails are on.") : msg("Emails are off."));
}

/** Saves the signed-in person's own time zone. Empty clears it. The database checks the name is a real zone as well. */
export async function setTimeZone(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, STUDENT_INBOX)));
  const raw = String(fd.get("time_zone") ?? "").trim();
  if (raw !== "" && !isZone(raw)) return finish(l, STUDENT_INBOX, "error", msg("Choose a time zone from the list."));
  const { error } = await supabase.rpc("set_notification_time_zone", { p_zone: raw === "" ? null : raw });
  if (error) {
    if (isMissingMigration(error)) return finish(l, STUDENT_INBOX, "error", msg("Time zones are not available yet. Please try again later."));
    return finish(l, STUDENT_INBOX, "error", platformErrorMessage(error));
  }
  return finish(l, STUDENT_INBOX, "notice", msg("Time zone saved."));
}

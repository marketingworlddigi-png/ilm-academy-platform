import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { call } from "@/modules/academy-platform/data";
import { isMissingMigration } from "@/modules/academy-platform/errors";

export type Notice = {
  id: string; academy_id: string | null; academy_name: string | null; academy_slug: string | null; kind: string; title: string; body: string | null;
  params: Record<string, unknown>; link: string | null; created_at: string; read_at: string | null;
};

export const PAGE_SIZE = 30;

/** The signed-in person's notices, newest first. Null when migration 34 has not been run. `before` is the created_at of the last one already shown. */
export async function getNotices(before?: string | null, academyId?: string | null): Promise<Notice[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_notifications", { p_limit: academyId ? 100 : PAGE_SIZE + 1, p_before: before ?? null });
  if (error) {
    if (!isMissingMigration(error)) console.error("notifications read failed", error.code, error.message);
    return null;
  }
  const rows = (data ?? []) as Notice[];
  return academyId ? rows.filter((n) => n.academy_id === academyId) : rows;
}

/** How many notices are unread, in one academy or in all of them. Zero when migration 34 has not been run. */
export const getUnreadCount = cache(async (academyId?: string | null): Promise<number> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_unread_count", { p_academy: academyId ?? null });
  if (error) return 0;
  return typeof data === "number" ? data : 0;
});

export const getEmailPreference = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data } = await supabase.from("notification_prefs").select("email_enabled").maybeSingle();
  return data?.email_enabled ?? true;
});

/** The time zone the signed-in person chose for their notices and emails. Null when they have not chosen one, or before migration 62 has been run. */
export const getTimeZonePreference = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notification_prefs").select("time_zone").maybeSingle();
  if (error) return null;
  const zone = (data as { time_zone?: string | null } | null)?.time_zone;
  return typeof zone === "string" && zone ? zone : null;
});

/** How the academy's emails have gone in the last 30 days. Only the owner and full administrators may ask; null for anyone else or before migration 34. */
export type EmailStatus = { queued?: number; sent?: number; failed?: number; last_error?: string | null };
export const getEmailStatus = cache((academyId: string) => call<EmailStatus>("email_queue_status", { p_academy: academyId }));

/** How many people an announcement to the whole academy reaches. Null when it cannot be worked out. */
export const getAnnouncementReach = cache((academyId: string) => call<number>("announcement_reach", { p_academy: academyId, p_course: null }));

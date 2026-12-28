import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { gatewayUsable, type GatewayId, type GatewayMode } from "./gateway";
import { adminConfigured } from "./gateway-store";

// What a student's fees page needs to know about online payment (migration 46). Anything that goes wrong reads as "not available",
// so the page falls back to the manual way of paying instead of showing a button that cannot work.

export type OnlineStatus = { provider: GatewayId; mode: GatewayMode };

/** Whether this academy takes online payments from the signed-in student, here and now. */
export const getOnlineStatus = cache(async (academyId: string): Promise<OnlineStatus | null> => {
  // A payment cannot be confirmed without the service key, and a practice gateway is off on a live site: offer neither.
  if (!adminConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("online_payment_status", { p_academy: academyId });
  if (error) {
    if (!isMissingMigration(error)) console.error("online_payment_status failed", error.code);
    return null;
  }
  const s = data as { provider?: string; mode?: string } | null;
  if (!s?.provider || !gatewayUsable(s.provider)) return null;
  return { provider: s.provider, mode: s.mode === "live" ? "live" : "test" };
});

/** What is going on with a fee the student has started paying online: still waiting for the gateway, or waiting for the academy to look. */
export type IntentHint = "waiting" | "review";

const WAITING_HOURS = 2;

export const getMyIntentHints = cache(async (academyId: string, userId: string): Promise<Record<string, IntentHint>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_intents").select("fee_id, status, created_at")
    .eq("academy_id", academyId).eq("student_id", userId).in("status", ["redirected", "review"]).order("created_at", { ascending: false }).limit(50);
  const out: Record<string, IntentHint> = {};
  const cutoff = Date.now() - WAITING_HOURS * 3_600_000;
  for (const r of data ?? []) {
    if (r.status === "review") out[r.fee_id] = "review";
    else if (!out[r.fee_id] && new Date(r.created_at).getTime() > cutoff) out[r.fee_id] = "waiting";
  }
  return out;
});

import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isMissingMigration } from "@/modules/academy-platform/errors";

// What fee staff see on the Online payments page (migration 46). "missing" means the database update has not been applied yet;
// "failed" means something else went wrong, and the page says so instead of pretending there is nothing to show.

export type GatewayConfig = { provider: string; enabled: boolean; mode: "test" | "live"; merchant_ref: string | null };

export type IntentStatus = "created" | "redirected" | "paid" | "failed" | "expired" | "review" | "resolved" | "refunded";

export type IntentRow = {
  id: string; student_id: string; student_name: string; fee_id: string; fee_title: string; amount_paisa: number; provider: string; mode: string;
  status: IntentStatus; note: string | null; payment_id: string | null; receipt_no: string | null; created_at: string;
  /** The fee's currency. Missing before database update 51, when every fee was in rupees. */
  currency?: string;
};

export type Loaded<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "failed" };

export async function getGatewayConfig(academyId: string): Promise<Loaded<GatewayConfig | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_gateway", { p_academy: academyId });
  if (error) return isMissingMigration(error) ? { state: "missing" } : (console.error("get_gateway failed", error.code), { state: "failed" });
  const g = data as { provider?: string; enabled?: boolean; mode?: string; merchant_ref?: string | null } | null;
  if (!g?.provider) return { state: "ok", data: null };
  return { state: "ok", data: { provider: g.provider, enabled: g.enabled === true, mode: g.mode === "live" ? "live" : "test", merchant_ref: g.merchant_ref ?? null } };
}

export async function getIntents(academyId: string, status: IntentStatus | null): Promise<Loaded<IntentRow[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_payment_intents", { p_academy: academyId, p_status: status, p_limit: 100 });
  if (error) return isMissingMigration(error) ? { state: "missing" } : (console.error("list_payment_intents failed", error.code), { state: "failed" });
  return { state: "ok", data: (data ?? []) as IntentRow[] };
}

/** How many attempts are waiting for the academy to look at them, for the tab badge. */
export async function countReviews(academyId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("payment_intents").select("id", { count: "exact", head: true }).eq("academy_id", academyId).eq("status", "review");
  return count ?? 0;
}

export const INTENT_LABEL: Record<IntentStatus, string> = {
  created: "Started", redirected: "Waiting for the gateway", paid: "Paid", failed: "Did not go through", expired: "Never finished",
  review: "Needs your attention", resolved: "Handled", refunded: "Refunded",
};
export const INTENT_TONE: Record<IntentStatus, "ok" | "info" | "warn" | "bad" | "neutral"> = {
  created: "neutral", redirected: "info", paid: "ok", failed: "bad", expired: "neutral", review: "warn", resolved: "ok", refunded: "neutral",
};

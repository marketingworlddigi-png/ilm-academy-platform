import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GatewayEvent, GatewayId } from "./gateway";
import type { GatewayStore } from "./webhook";

// The part that needs the service key. The key bypasses row-level security, so it is used here and in the practice checkout, nowhere else
// in the payment flow. The webhook secret never leaves this module except to be compared with a signature.

/** Online payments cannot settle without the service key, so the pages ask before they offer a payment. */
export const adminConfigured = (): boolean => (process.env.SUPABASE_SECRET_KEY ?? "").length >= 10;

export function adminGatewayStore(): GatewayStore {
  const db = createAdminClient();
  return {
    async secretFor(academy: string, provider: GatewayId) {
      const { data, error } = await db.from("academy_gateways").select("webhook_secret").eq("academy_id", academy).eq("provider", provider).maybeSingle();
      if (error) { console.error("gateway lookup failed", error.code); return null; }
      return (data?.webhook_secret as string | undefined) ?? null;
    },
    async apply(academy, provider, e: GatewayEvent) {
      const { data, error } = await db.rpc("apply_gateway_event", {
        p_academy: academy, p_provider: provider, p_event_id: e.id, p_type: e.type, p_intent: e.intent,
        p_amount_paisa: e.amountPaisa, p_reference: e.reference, p_method: e.method, p_reason: e.reason,
      });
      if (error) { console.error("apply_gateway_event failed", error.code, error.message); return { error: error.message }; }
      const outcome = (data as { outcome?: string } | null)?.outcome;
      return { outcome: outcome ?? "ignored" };
    },
  };
}

/** The practice checkout signs with the academy's own secret, exactly as a real gateway would, so the same checks run. */
export async function secretForSandbox(academy: string): Promise<string | null> {
  return adminGatewayStore().secretFor(academy, "sandbox");
}

/** Notes where the student was sent. Best effort: the payment can still be confirmed if this fails. */
export async function markRedirected(intent: string, ref: string): Promise<void> {
  const { error } = await createAdminClient().rpc("mark_intent_redirected", { p_intent: intent, p_ref: ref });
  if (error) console.error("mark_intent_redirected failed", error.code);
}

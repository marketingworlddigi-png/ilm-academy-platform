"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { amountToMinor } from "@/modules/academy-platform/currency";
import { checkoutPath, gatewayUsable, providerRef, sandboxAllowed, sandboxBody, signBody, type GatewayEvent } from "@/modules/payments/gateway";
import { adminConfigured, adminGatewayStore, markRedirected, secretForSandbox } from "@/modules/payments/gateway-store";
import { processGatewayWebhook } from "@/modules/payments/webhook";
import { finish, localeOf, raw } from "./admin/action-utils";

// A student pays a fee online. The database records the attempt (start_online_payment) and checks the amount, then the student is sent to
// the gateway. Money is never marked as received here: only a signed message from the gateway does that (see modules/payments/webhook.ts).

const HERE = "/learn/fees";
const UNAVAILABLE = msg("Online payment is not available right now. Pay the way your academy shows above and send the proof.");
const AMOUNT = msg("Enter the amount to pay, for example 25 or 49.50");

export async function startOnlinePayment(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const fee = idSchema.safeParse(fd.get("fee_id"));
  if (!fee.success) return finish(l, HERE, "error", msg("Fee not found"));
  const amount = z.number({ error: AMOUNT }).int(AMOUNT).min(100, AMOUNT).max(500_000_000, AMOUNT).safeParse(amountToMinor(fd.get("amount")));
  if (!amount.success) return finish(l, HERE, "error", AMOUNT);
  // Without the service key a confirmation could never be applied, so do not take the student to a gateway at all.
  if (!adminConfigured()) return finish(l, HERE, "error", UNAVAILABLE);

  const { data, error } = await supabase.rpc("start_online_payment", { p_fee: fee.data, p_amount_paisa: amount.data });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  const started = data as { intent_id?: string; provider?: string } | null;
  if (!started?.intent_id || !started.provider || !gatewayUsable(started.provider)) return finish(l, HERE, "error", UNAVAILABLE);

  await markRedirected(started.intent_id, providerRef(started.provider, started.intent_id));
  return redirect(href(l, checkoutPath(started.provider, started.intent_id)));
}

// ------------------------------------------------------------------ the practice gateway's checkout

const RESULTS = ["succeeds", "declined", "mismatch"] as const;
const sandboxSchema = z.object({
  result: z.enum(RESULTS),
  method: z.enum(["card", "jazzcash", "easypaisa"]),
});

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Plays the part of the gateway for the practice checkout: it builds the message a gateway would send, signs it with the academy's own
 * secret, and gives it to the same webhook code a real gateway reaches. So everything after this point is the real path.
 */
export async function completeSandboxPayment(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  if (!sandboxAllowed() || !adminConfigured()) return finish(l, HERE, "error", UNAVAILABLE);
  const id = idSchema.safeParse(fd.get("intent_id"));
  const form = sandboxSchema.safeParse(raw(fd));
  if (!id.success || !form.success) return finish(l, HERE, "error", msg("We could not start the payment. Please try again."));

  // Row-level security lets a student read only their own attempts.
  const { data: intent } = await supabase.from("payment_intents").select("id, academy_id, provider, amount_paisa, status").eq("id", id.data).maybeSingle();
  if (!intent || intent.provider !== "sandbox") return finish(l, HERE, "error", msg("This payment page is no longer open."));
  if (intent.status !== "created" && intent.status !== "redirected") return finish(l, HERE, "error", msg("This payment page is no longer open."));
  const secret = await secretForSandbox(intent.academy_id);
  if (!secret) return finish(l, HERE, "error", UNAVAILABLE);

  const { result, method } = form.data;
  const paid = result !== "declined";
  const event: GatewayEvent = {
    id: `sbx_evt_${hex(10)}`,
    type: paid ? "paid" : "failed",
    intent: intent.id,
    amountPaisa: paid ? (result === "mismatch" ? (intent.amount_paisa > 100 ? intent.amount_paisa - 100 : intent.amount_paisa + 100) : intent.amount_paisa) : null,
    reference: paid ? `SBX-${hex(4).toUpperCase()}` : null,
    method: paid ? method : null,
    reason: paid ? null : "Declined by the practice gateway",
  };
  const body = sandboxBody(event);
  const done = await processGatewayWebhook(adminGatewayStore(), {
    provider: "sandbox", academy: intent.academy_id, raw: body, signature: await signBody(secret, body, Math.floor(Date.now() / 1000)),
  });
  const outcome = done.body.outcome;
  if (done.status !== 200) return finish(l, HERE, "error", msg("Your payment could not be confirmed. Please try again."));
  if (outcome === "paid") return finish(l, HERE, "notice", msg("Your payment went through. Your receipt is in the list below."));
  if (outcome === "failed") return finish(l, HERE, "notice", msg("The practice payment was declined. Nothing was charged."));
  if (outcome === "amount_mismatch" || outcome === "review") return finish(l, HERE, "notice", msg("The gateway reported a different amount, so the academy was asked to check it."));
  return finish(l, HERE, "error", msg("Your payment could not be confirmed. Please try again."));
}

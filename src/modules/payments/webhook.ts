import { GatewayError, MAX_BODY_BYTES, gatewayUsable, parseSandboxEvent, verifySignature, type GatewayEvent, type GatewayId } from "./gateway";

// What happens when a gateway calls us. Kept free of Next and Supabase imports so every branch can be tested with a stand-in store.
// The order matters: find the academy's secret, check the signature, only then read the message, and only then touch the database.

export type GatewayStore = {
  /** The academy's webhook secret for this gateway, or null when it never set that gateway up. Never log or return it. */
  secretFor(academy: string, provider: GatewayId): Promise<string | null>;
  /** Hands a verified message to the database, which decides what it means (apply_gateway_event). */
  apply(academy: string, provider: GatewayId, event: GatewayEvent): Promise<{ outcome: string } | { error: string }>;
};

export type WebhookResult = { status: number; body: { ok: boolean; outcome?: string; error?: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND: WebhookResult = { status: 404, body: { ok: false, error: "Not found" } };
const fail = (status: number, error: string): WebhookResult => ({ status, body: { ok: false, error } });

export async function processGatewayWebhook(
  store: GatewayStore,
  input: { provider: string; academy: string; raw: string; signature: string | null; nowSeconds?: number; env?: Record<string, string | undefined> },
): Promise<WebhookResult> {
  const { provider, academy, raw, signature } = input;
  // The same answer whether the gateway is unknown, switched off on this server, or never set up, so the address reveals nothing.
  if (!gatewayUsable(provider, input.env) || !UUID.test(academy)) return NOT_FOUND;
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return fail(413, "The message is too large.");

  // A gateway the academy has since switched off still gets its late confirmations applied: money may already have moved.
  const secret = await store.secretFor(academy.toLowerCase(), provider);
  if (!secret) return NOT_FOUND;

  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!(await verifySignature(secret, raw, signature, now))) return fail(401, "The signature is missing, wrong or too old.");

  let event: GatewayEvent;
  try {
    event = parseSandboxEvent(raw);
  } catch (e) {
    return e instanceof GatewayError ? fail(e.status, e.message) : fail(400, "The message could not be read.");
  }

  const done = await store.apply(academy.toLowerCase(), provider, event);
  // A failure here is ours, not the gateway's: a 500 makes it try again later, and the database applies a repeat only once.
  if ("error" in done) return fail(500, "The message could not be saved. Try again.");
  return { status: 200, body: { ok: true, outcome: done.outcome } };
}

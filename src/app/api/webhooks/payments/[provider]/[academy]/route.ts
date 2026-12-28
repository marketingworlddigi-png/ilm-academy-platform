import { SIGNATURE_HEADER } from "@/modules/payments/gateway";
import { adminConfigured, adminGatewayStore } from "@/modules/payments/gateway-store";
import { processGatewayWebhook } from "@/modules/payments/webhook";

// Where a payment gateway tells us a payment went through, failed, or was refunded.
//   POST /api/webhooks/payments/<gateway>/<academy id>      the address an academy gives its gateway
// The message is trusted only if its signature, made with that academy's own secret, checks out. See modules/payments/webhook.ts.

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function POST(req: Request, { params }: { params: Promise<{ provider: string; academy: string }> }) {
  const { provider, academy } = await params;
  if (!adminConfigured()) return Response.json({ ok: false, error: "Online payments are not set up on this server." }, { status: 503, headers });
  let raw: string;
  try { raw = await req.text(); } catch { return Response.json({ ok: false, error: "The message could not be read." }, { status: 400, headers }); }
  try {
    const r = await processGatewayWebhook(adminGatewayStore(), { provider, academy, raw, signature: req.headers.get(SIGNATURE_HEADER) });
    return Response.json(r.body, { status: r.status, headers });
  } catch (e) {
    console.error("payment webhook failed", e instanceof Error ? e.message : "unknown");
    return Response.json({ ok: false, error: "The message could not be saved. Try again." }, { status: 500, headers });
  }
}

// A gateway only ever POSTs; anything else gets a plain refusal.
export const GET = () => Response.json({ ok: false, error: "Use POST." }, { status: 405, headers: { ...headers, Allow: "POST" } });

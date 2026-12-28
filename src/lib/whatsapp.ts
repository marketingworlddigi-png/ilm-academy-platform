// Sends the one-time code through the WhatsApp Business Cloud API (Meta). Server only.
//
// Needs, in the environment: WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN and WHATSAPP_OTP_TEMPLATE (an approved
// "authentication" template whose body and copy-code button take the code), optionally WHATSAPP_OTP_LANG (default "en")
// and PHONE_VERIFY_SECRET (a long random string that keys the code hash). Until those are set, `whatsappConfigured()` is
// false, the application wizard skips the verification step and the academy sees the number marked "not verified".

export const whatsappConfigured = () =>
  Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_OTP_TEMPLATE && process.env.PHONE_VERIFY_SECRET);

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** A keyed hash of the code, bound to the person and number, so a stolen table cannot be brute-forced offline. */
export async function codeHash(userId: string, phone: string, code: string): Promise<string> {
  const secret = process.env.PHONE_VERIFY_SECRET;
  if (!secret) throw new Error("PHONE_VERIFY_SECRET is not set");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${userId}|${phone}|${code}`)));
}

export function newCode(): string {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= 4_290_000_000); // reject the top sliver so every code is equally likely
  return String(n[0] % 1_000_000).padStart(6, "0");
}

export type SendResult = { ok: true } | { ok: false; reason: "not_configured" | "rejected" | "network" };

export async function sendWhatsAppCode(phone: string, code: string): Promise<SendResult> {
  if (!whatsappConfigured()) return { ok: false, reason: "not_configured" };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone.replace(/^\+/, ""),
        type: "template",
        template: {
          name: process.env.WHATSAPP_OTP_TEMPLATE,
          language: { code: process.env.WHATSAPP_OTP_LANG || "en" },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
          ],
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) { console.error("whatsapp send failed", res.status, (await res.text()).slice(0, 300)); return { ok: false, reason: "rejected" }; }
    return { ok: true };
  } catch (e) {
    console.error("whatsapp send error", e instanceof Error ? e.message : e);
    return { ok: false, reason: "network" };
  }
}

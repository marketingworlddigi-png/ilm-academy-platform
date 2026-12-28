import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { absoluteUrl } from "@/lib/site";
import { noticeText } from "./copy";

// Sends the emails that the database has queued (migration 34). Each email carries the academy's own name, logo and colour, so a
// student never sees the platform's brand. Delivery goes through Resend's HTTP API: one POST per email, no extra library.

/** One waiting email, exactly as claim_emails returns it. */
export type QueuedEmail = {
  id: string; academy_id: string | null; academy_name: string | null; academy_slug: string | null; academy_logo: string | null; academy_color: string | null;
  academy_contact: string | null; user_id: string | null; locale: string; to_email: string; kind: string; subject: string; body: string | null;
  params: Record<string, unknown>; link: string | null; attempts: number;
};

const PLATFORM_NAME = "Ilm Academy";
const DEFAULT_COLOR = "#0e5a43";

/**
 * The confirmation that goes to a visitor who sent a request through a public form (migration 55). The visitor has no account, so this
 * kind has no "Open" button, no account footer and no opt-out link; it is always English, like the academy's public site; and it is not
 * worth sending late, so a row past its own expiry is dropped.
 */
export const GUEST_KIND = "enquiry_received";
const isGuest = (row: Pick<QueuedEmail, "kind">) => row.kind === GUEST_KIND;
export const isExpired = (row: Pick<QueuedEmail, "params">, now = Date.now()) => {
  const at = Date.parse(String((row.params ?? {}).expires_at ?? ""));
  return Number.isFinite(at) && at < now;
};

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const isColor = (v: string | null | undefined): v is string => !!v && /^#[0-9a-fA-F]{6}$/.test(v);
export const isEmail = (v: string | null | undefined): v is string => !!v && v.length <= 254 && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(v);

/** White or near-black, whichever reads better on the academy's colour. */
function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#1a1a1a" : "#ffffff";
}

/** The address part of EMAIL_FROM, which may be "notices@example.com" or "Name <notices@example.com>". */
export function senderAddress(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  const inside = /<([^>]+)>/.exec(v)?.[1]?.trim();
  const address = inside ?? v;
  return isEmail(address) ? address : null;
}

/** The display name on the From line is the academy's, so mail looks like it comes from the academy even though one sender address serves all. */
export const fromLine = (name: string | null, address: string) => `${(name ?? "").replace(/[<>"\r\n,;]/g, "").trim().slice(0, 60) || PLATFORM_NAME} <${address}>`;

export function renderEmail(row: QueuedEmail, from: string): { payload: Record<string, unknown>; text: string } {
  const guest = isGuest(row);
  const locale: Locale = guest ? "en-pk" : isLocale(row.locale) ? row.locale : "en-pk";
  const t = getT(locale);
  const { title, body } = guest ? { title: row.subject, body: row.body } : noticeText(t, { kind: row.kind, title: row.subject, body: row.body, params: row.params ?? {} });
  const academy = row.academy_name ?? PLATFORM_NAME;
  const color = isColor(row.academy_color) ? row.academy_color : DEFAULT_COLOR;
  const ink = readableOn(color);
  const rtl = locale !== "en-pk";
  const align = rtl ? "right" : "left";
  const open = !guest && row.link && row.link.startsWith("/") ? absoluteUrl(href(locale, row.link)) : null;
  const settings = absoluteUrl(href(locale, "/learn/notifications"));
  const logo = row.academy_logo && /^https:\/\//.test(row.academy_logo) ? row.academy_logo : null;
  const why = guest
    ? `You are getting this email because this address was entered in a request form on ${academy}'s website. If that was not you, you can ignore it. Nothing else will be sent to you.`
    : t("You get this email because you have an account with {academy}.", { academy });
  const off = guest ? "" : t("Turn off emails");
  const openLabel = guest ? "" : t("Open");

  const html = `<!doctype html>
<html lang="${locale === "en-pk" ? "en" : locale === "ur-pk" ? "ur" : "ar"}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d2a24;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ea;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:${color};color:${ink};padding:18px 24px;text-align:${align};font-size:18px;font-weight:bold;">${logo ? `<img src="${esc(logo)}" alt="" width="36" height="36" style="vertical-align:middle;border-radius:8px;margin-${rtl ? "left" : "right"}:10px;">` : ""}<span style="vertical-align:middle;">${esc(academy)}</span></td></tr>
<tr><td style="padding:26px 24px 8px;text-align:${align};">
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;color:#1d2a24;">${esc(title)}</h1>
${body ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#2f3d36;">${esc(body).replace(/\r?\n/g, "<br>")}</p>` : ""}
${open ? `<p style="margin:0 0 22px;"><a href="${esc(open)}" style="display:inline-block;background:${color};color:${ink};text-decoration:none;font-weight:bold;font-size:15px;padding:11px 22px;border-radius:8px;">${esc(openLabel)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:16px 24px 22px;border-top:1px solid #e6e2d6;text-align:${align};font-size:12px;line-height:1.6;color:#6b756f;">${esc(why)}${guest ? "" : ` <a href="${esc(settings)}" style="color:#6b756f;">${esc(off)}</a>`}</td></tr>
</table></td></tr></table></body></html>`;

  const text = [title, body, open ? `${openLabel}: ${open}` : null, "", why, guest ? null : `${off}: ${settings}`].filter((x) => x !== null).join("\n");
  const payload: Record<string, unknown> = { from, to: [row.to_email], subject: title, html, text };
  // A visitor who writes back should reach a person: the academy's own contact address, else the website's public one.
  const replyTo = isEmail(row.academy_contact) ? row.academy_contact : guest && isEmail(process.env.NEXT_PUBLIC_CONTACT_EMAIL) ? process.env.NEXT_PUBLIC_CONTACT_EMAIL : null;
  if (replyTo) payload.reply_to = replyTo;
  return { payload, text };
}

export async function post(apiKey: string, key: string, payload: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // The key is the queue row plus the attempt number: a repeated request within one attempt cannot send twice, while a later
      // attempt after a failure gets a fresh key instead of being answered with the old error.
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(payload),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: `The email service answered ${res.status}: ${(await res.text()).replace(/\s+/g, " ").slice(0, 300)}` };
  } catch {
    return { ok: false, error: "Could not reach the email service." };
  }
}

/** True once the platform has an email provider key and a sender address. Until then emails wait in the queue and nothing is lost. */
export const emailConfigured = (): boolean => Boolean(process.env.RESEND_API_KEY) && senderAddress(process.env.EMAIL_FROM) !== null;

export type MailerResult = { configured: boolean; claimed: number; sent: number; failed: number };

type Admin = ReturnType<typeof createAdminClient>;

/** Sends emails the database has already handed over (marked "sending") and reports each result back, so a failure goes back in the queue. */
async function deliver(admin: Admin, rows: QueuedEmail[], apiKey: string, address: string): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  // A confirmation that waited too long (the keys were set days after the request) is dropped, not sent late. It is closed as failed
  // with a plain reason, and does not count as a delivery problem.
  const live: QueuedEmail[] = [];
  for (const row of rows) {
    if (isGuest(row) && isExpired(row)) await admin.from("email_outbox").update({ status: "failed", last_error: "Too old to send" }).eq("id", row.id);
    else live.push(row);
  }
  // A few at a time: fast enough for a school, gentle on the provider and on the Worker's limit of outgoing requests.
  for (let i = 0; i < live.length; i += 5) {
    await Promise.all(live.slice(i, i + 5).map(async (row) => {
      let outcome: { ok: true } | { ok: false; error: string };
      try {
        outcome = await post(apiKey, `${row.id}-${row.attempts}`, renderEmail(row, fromLine(row.academy_name, address)).payload);
      } catch (e) {
        outcome = { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Could not prepare the email." };
      }
      if (outcome.ok) sent++; else failed++;
      await admin.rpc("finish_email", { p_id: row.id, p_ok: outcome.ok, p_error: outcome.ok ? null : outcome.error });
    }));
  }
  return { sent, failed };
}

/** Takes up to `limit` waiting emails, sends them and reports each result back. Does nothing, and claims nothing, until the keys are set. */
export async function sendQueuedEmails(limit: number): Promise<MailerResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const address = senderAddress(process.env.EMAIL_FROM);
  if (!apiKey || !address) return { configured: false, claimed: 0, sent: 0, failed: 0 };

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_emails", { p_limit: Math.max(1, Math.min(limit, 100)) });
  if (error) throw new Error(`claim_emails failed: ${error.code ?? ""} ${error.message}`);
  const rows = (data ?? []) as QueuedEmail[];
  return { configured: true, claimed: rows.length, ...(await deliver(admin, rows, apiKey, address)) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sends ONE request's confirmation right now (migration 56), instead of leaving it for the hourly job. The database hands over only that
 * request's own waiting confirmation, so older emails in the queue can never get in front of it, and it can be handed over once only. If
 * the send fails it is reported back like any other email and the hourly job retries it. If migration 56 has not been run yet, nothing
 * is claimed and the confirmation simply waits in the queue as before. Does nothing until the email keys are set.
 */
export async function sendEnquiryConfirmation(enquiryId: string): Promise<MailerResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const address = senderAddress(process.env.EMAIL_FROM);
  if (!apiKey || !address) return { configured: false, claimed: 0, sent: 0, failed: 0 };
  if (!UUID.test(enquiryId)) return { configured: true, claimed: 0, sent: 0, failed: 0 };

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_enquiry_confirmation", { p_enquiry: enquiryId });
  if (error) {
    if (isMissingMigration(error)) return { configured: true, claimed: 0, sent: 0, failed: 0 };
    throw new Error(`claim_enquiry_confirmation failed: ${error.code ?? ""} ${error.message}`);
  }
  const rows = (data ?? []) as QueuedEmail[];
  return { configured: true, claimed: rows.length, ...(await deliver(admin, rows, apiKey, address)) };
}

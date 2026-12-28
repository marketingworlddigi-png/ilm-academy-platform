import "server-only";
import { absoluteUrl } from "@/lib/site";
import { defaultLocale, href } from "@/lib/i18n/config";
import { BRAND_NAME } from "@/content/academy/brand";
import { enquiryBody, enquiryKind, type EnquiryKind } from "@/modules/academy-platform/engagement-labels";
import { esc, fromLine, isEmail, post, senderAddress } from "./mailer";

// The email that tells the academy's staff a request has arrived on the website (free trial, enrollment or a question). The visitor's own
// confirmation is queued by the database (migration 55); this one goes straight from the server to the staff, with no queue and no
// migration, so it works as soon as the email keys are set. It never decides whether the visitor's request was saved: a failure here is
// only logged by the caller.

/** What the alert needs about one request: the same values the form saved into the question inbox. */
export type RequestAlert = { name: string; email: string; phone: string | null; message: string; academySlug: string };

const HEADER = "#08323f";
const SUBJECT: Record<EnquiryKind, string> = { trial: "New free trial request", enroll: "New enrollment request", question: "New question" };
const MAX_RECIPIENTS = 5;

const oneLine = (v: string, max: number) => v.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);

/**
 * Who is told: the website's public contact address, plus anyone listed in ENQUIRY_ALERT_EMAILS (separated by commas, semicolons or
 * spaces). Anything that is not a plain address is ignored, duplicates are dropped, and at most five people are written to.
 */
export function alertRecipients(env: Record<string, string | undefined> = process.env): string[] {
  const out: string[] = [];
  for (const raw of [env.NEXT_PUBLIC_CONTACT_EMAIL, ...(env.ENQUIRY_ALERT_EMAILS ?? "").split(/[\s,;]+/)]) {
    const v = (raw ?? "").trim().toLowerCase();
    if (isEmail(v) && !out.includes(v)) out.push(v);
  }
  return out.slice(0, MAX_RECIPIENTS);
}

const LINE = /^([A-Z][A-Za-z ]{1,23}): (.+)$/;

/** The form writes short "Label: value" lines (see trial-actions); anything that does not fit that shape is kept as a plain line. */
function details(message: string): { rows: [string, string][]; plain: string[] } {
  const rows: [string, string][] = [];
  const plain: string[] = [];
  for (const line of message.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = LINE.exec(line);
    if (m) rows.push([m[1], m[2]]); else plain.push(line);
  }
  return { rows, plain };
}

export function renderRequestAlert(a: RequestAlert, from: string, to: string[]): { payload: Record<string, unknown>; text: string } {
  const kind = enquiryKind(a.message);
  const subject = `${SUBJECT[kind]} from ${oneLine(a.name, 80)}`;
  const link = absoluteUrl(href(defaultLocale, `/academy/${a.academySlug}/enquiries`));
  // A contact-form message starts with a QUESTION line that only marks its kind; it is not part of what the person wrote.
  const body = kind === "question" ? a.message.replace(/^\s*QUESTION\s*\n/, "").trim() : enquiryBody(a.message);
  // When the form also asked for the learner's own name, the name on the request is the person who asked, so it says so.
  const learnerNamed = kind !== "question" && /^Learner name: /m.test(body);
  const who: [string, string][] = [[learnerNamed ? "Requested by" : "Name", oneLine(a.name, 120)], ["Email", a.email], ...(a.phone ? [["Phone or WhatsApp", a.phone] as [string, string]] : [])];
  const { rows, plain } = kind === "question" ? { rows: [] as [string, string][], plain: [] as string[] } : details(body);
  const all = [...who, ...rows];

  const cell = "padding:7px 0;font-size:15px;line-height:1.5;vertical-align:top;";
  const table = all.map(([k, v]) =>
    `<tr><td style="${cell}width:38%;color:#6b756f;padding-right:12px;">${esc(k)}</td><td style="${cell}color:#1d2a24;font-weight:bold;">${esc(v)}</td></tr>`).join("");
  const extra = (kind === "question" ? [body] : plain).filter(Boolean);
  const html = `<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d2a24;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ea;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:${HEADER};color:#ffffff;padding:18px 24px;font-size:18px;font-weight:bold;">${esc(BRAND_NAME)}</td></tr>
<tr><td style="padding:26px 24px 8px;">
<h1 style="margin:0 0 14px;font-size:20px;line-height:1.35;color:#1d2a24;">${esc(subject)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">${table}</table>
${extra.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#2f3d36;">${esc(p).replace(/\r?\n/g, "<br>")}</p>`).join("\n")}
<p style="margin:8px 0 22px;"><a href="${esc(link)}" style="display:inline-block;background:${HEADER};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:11px 22px;border-radius:8px;">Open the request</a></p>
</td></tr>
<tr><td style="padding:16px 24px 22px;border-top:1px solid #e6e2d6;font-size:12px;line-height:1.6;color:#6b756f;">This was sent automatically because someone filled in a form on the website. Reply to this email to write to them directly.</td></tr>
</table></td></tr></table></body></html>`;

  const text = [subject, "", ...all.map(([k, v]) => `${k}: ${v}`), ...(extra.length ? ["", ...extra] : []), "", `Open the request: ${link}`, "", "Reply to this email to write to them directly."].join("\n");
  // Replying goes to the person who asked, not to the sender address, which no one reads.
  return { payload: { from, to, reply_to: a.email, subject, html, text }, text };
}

/** Sends the alert. Returns why nothing was sent instead of throwing, so the caller can log it and carry on. */
export async function sendRequestAlert(a: RequestAlert, enquiryId: string | null): Promise<{ sent: boolean; reason: string | null }> {
  const apiKey = process.env.RESEND_API_KEY;
  const address = senderAddress(process.env.EMAIL_FROM);
  if (!apiKey || !address) return { sent: false, reason: "The email service is not set up." };
  const to = alertRecipients();
  if (to.length === 0) return { sent: false, reason: "There is no address to send the alert to." };
  const { payload } = renderRequestAlert(a, fromLine(BRAND_NAME, address), to);
  // The request's own id as the key means a repeated call for the same request can never send a second alert.
  const r = await post(apiKey, `request-alert-${enquiryId ?? crypto.randomUUID()}`, payload);
  return r.ok ? { sent: true, reason: null } : { sent: false, reason: r.error };
}

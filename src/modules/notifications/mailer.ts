import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { absoluteUrl } from "@/lib/site";
import { isAcademyMode } from "@/lib/site-mode";
import { BRAND_NAME } from "@/content/academy/brand";
import { fallbackZone, isZone, noticeText, zoneLabel } from "./copy";
import { esc, footLink, frame, HOUSE, isColor, isEmail, isHttps, kit, type Brand } from "./email-shell";

export { esc, isEmail };

// Sends the emails that the database has queued (migration 34). On the academy website every email wears the academy's own look (its
// name, its logo, deep teal and gold, see email-shell.ts); on the platform edition each school's own name, logo and colour is used, so a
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

/** The address part of EMAIL_FROM, which may be "notices@example.com" or "Name <notices@example.com>". */
export function senderAddress(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  const inside = /<([^>]+)>/.exec(v)?.[1]?.trim();
  const address = inside ?? v;
  return isEmail(address) ? address : null;
}

/** The display name on the From line is the academy's, so mail looks like it comes from the academy even though one sender address serves all. */
export const fromLine = (name: string | null, address: string) => `${(name ?? "").replace(/[<>"\r\n,;]/g, "").trim().slice(0, 60) || PLATFORM_NAME} <${address}>`;

/** The academy website's own look: its name, its logo (when the site has a public https address) and its two colours. */
export function houseBrand(): Brand {
  const logo = absoluteUrl("/logo.png");
  return { name: BRAND_NAME, color: HOUSE.color, logo: isHttps(logo) ? logo : null, accent: HOUSE.accent };
}

/**
 * Whose look an email wears. The academy website has one academy, so every email carries its brand whatever the database row says (the
 * row's colour is whatever was typed in when the academy was created). The platform edition shows each school's own name, logo and colour.
 */
export function brandFor(row: Pick<QueuedEmail, "academy_name" | "academy_logo" | "academy_color">): Brand {
  if (isAcademyMode()) return houseBrand();
  return { name: row.academy_name ?? PLATFORM_NAME, color: isColor(row.academy_color) ? row.academy_color : DEFAULT_COLOR, logo: isHttps(row.academy_logo) ? row.academy_logo : null, accent: null };
}

/** The sentences under "What happens next" in the confirmation, by what the visitor asked for. A plain question has none. */
function nextSteps(asked: unknown): string[] {
  if (asked === "trial") return [
    "We write back with a few times for the free trial lesson, in your own time zone.",
    "You choose one. We email you the link to join. It opens in a browser, so there is nothing to install.",
    "After the lesson we tell you where the learner is up to and what we suggest. You decide whether to carry on.",
  ];
  if (asked === "enroll") return [
    "We write back with the plan that fits, the fee in your currency and the first class times.",
    "You confirm the plan and a start date. There is no setup fee and no contract.",
    "We email the link to join before the first lesson. It opens in a browser, so there is nothing to install.",
  ];
  return [];
}

const MARKER = "What you told us:";

export function renderEmail(row: QueuedEmail, from: string, zone?: string | null): { payload: Record<string, unknown>; text: string } {
  const guest = isGuest(row);
  const locale: Locale = guest ? "en-pk" : isLocale(row.locale) ? row.locale : "en-pk";
  const t = getT(locale);
  const reader = isZone(zone) ? zone : fallbackZone();
  const { title, body } = guest ? { title: row.subject, body: row.body } : noticeText(t, { kind: row.kind, title: row.subject, body: row.body, params: row.params ?? {} }, reader);
  const brand = brandFor(row);
  const academy = brand.name;
  const rtl = locale !== "en-pk";
  const k = kit(brand, rtl);
  const open = !guest && row.link && row.link.startsWith("/") ? absoluteUrl(href(locale, row.link)) : null;
  const settings = absoluteUrl(href(locale, "/learn/notifications"));
  const zoneUrl = absoluteUrl(href(locale, "/learn/notifications")) + "#time-zone";
  // A class reminder carries the class link itself, so one tap gets the learner in. Only a plain https address is ever shown as a link.
  // The button goes through the platform (migration 68): it checks the sign-in and the time, then sends the person to the batch's current
  // link. A reminder queued before the migration has no session id and still carries the raw link, so that one keeps working.
  const joinRaw = (row.params ?? {}).join_url;
  const sessionId = (row.params ?? {}).session_id;
  const join = guest || row.kind !== "class_reminder"
    ? null
    : typeof sessionId === "string" && UUID.test(sessionId)
      ? absoluteUrl(href(locale, `/join/${sessionId}`))
      : isHttps(typeof joinRaw === "string" ? joinRaw : null) ? String(joinRaw) : null;
  const timed = !guest && (row.kind === "class_reminder" || row.kind === "class_cancelled");
  const openLabel = guest ? "" : t("Open");
  const off = guest ? "" : t("Turn off emails");
  const joinLabel = join ? t("Join the class") : "";
  const zoneLine = timed ? t("Times are shown in {zone}.", { zone: zoneLabel(reader) }) : "";
  const zoneLink = timed ? t("Change time zone") : "";
  // An approved admission says what comes next. Plain English, so it is shown only where the site is English (the single academy).
  const approvedSteps = !guest && !rtl && isAcademyMode() && row.kind === "admission_decision" && (row.params ?? {}).status === "approved"
    ? ["Sign in with this email address. Your course and your classes are in your account.", "A class link opens in your browser, so there is nothing to install.", "After each lesson you get a short written note on how it went."]
    : [];

  const replyTo = isEmail(row.academy_contact) ? row.academy_contact : guest && isEmail(process.env.NEXT_PUBLIC_CONTACT_EMAIL) ? process.env.NEXT_PUBLIC_CONTACT_EMAIL : null;

  let inner: string;
  const textLines: (string | null)[] = [];
  let preheader = body ?? "";
  let why: string;
  let footer: string;

  if (guest) {
    // The database writes the body: a greeting, a sentence or two, and (for a trial or enrollment) "What you told us:" with the lines the
    // visitor gave. It is laid out here, not rewritten, so what they typed comes back to them exactly.
    const [main, details = ""] = (body ?? "").split(new RegExp("\\n\\s*" + MARKER + "\\s*\\n?"));
    const paragraphs = main.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    const lines = details.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const steps = nextSteps((row.params ?? {}).asked);
    preheader = paragraphs[1] ?? paragraphs[0] ?? "";
    inner = k.h1(title) + paragraphs.map((x, i) => (i === 0 ? k.pHtml(`<strong style="color:${HOUSE.ink};">${esc(x)}</strong>`) : k.p(x))).join("")
      + (lines.length ? k.label(MARKER.replace(/:$/, "")) + k.quote(lines) : "")
      + (steps.length ? k.label("What happens next") + k.steps(steps) : "")
      + (replyTo ? k.callout("If you want to add anything, reply to this email and it will reach us.") : "")
      + k.signoff("Warm regards,", `The ${academy} team`);
    why = `You are getting this email because this address was entered in a request form on ${academy}'s website. If that was not you, you can ignore it. This is not a mailing list: you will only hear from us about your request.`;
    footer = esc(why);
    textLines.push(title, "", ...paragraphs.flatMap((x) => [x, ""]), lines.length ? MARKER.replace(/:$/, "") : null, ...lines, lines.length ? "" : null,
      steps.length ? "What happens next" : null, ...steps.map((x, i) => `${i + 1}. ${x}`), steps.length ? "" : null, replyTo ? "If you want to add anything, reply to this email and it will reach us." : null, replyTo ? "" : null, "Warm regards,", `The ${academy} team`, "", why);
  } else {
    why = t("You get this email because you have an account with {academy}.", { academy });
    inner = k.h1(title) + (body ? k.p(body) : "") + k.actions(...(join ? [k.button(join, joinLabel)] : []), ...(open ? [k.button(open, openLabel, join !== null)] : []))
      + (timed ? k.small(zoneLine) : "")
      + (approvedSteps.length ? k.label("What happens next") + k.steps(approvedSteps) : "");
    footer = `${esc(why)} ${footLink(settings, off)}${timed ? ` · ${footLink(zoneUrl, zoneLink)}` : ""}`;
    textLines.push(title, body, join ? `${joinLabel}: ${join}` : null, open ? `${openLabel}: ${open}` : null, timed ? zoneLine : null, approvedSteps.length ? "" : null, approvedSteps.length ? "What happens next" : null, ...approvedSteps.map((x, i) => `${i + 1}. ${x}`), "", why, `${off}: ${settings}`);
  }

  const html = frame({ lang: locale === "en-pk" ? "en" : locale === "ur-pk" ? "ur" : "ar", rtl, title, preheader, brand, body: inner, footer });
  const text = textLines.filter((x) => x !== null).join("\n");
  const payload: Record<string, unknown> = { from, to: [row.to_email], subject: title, html, text };
  // A visitor who writes back should reach a person: the academy's own contact address, else the website's public one.
  if (replyTo) payload.reply_to = replyTo;
  return { payload, text };
}

/** What the email service said when it refused a message. `name` and `message` are its own words; they are read here and never shown. */
export type Refusal = { ok: false; error: string; status?: number; name?: string; message?: string };

export async function post(apiKey: string, key: string, payload: Record<string, unknown>): Promise<{ ok: true } | Refusal> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // The key is the queue row plus the attempt number: a repeated request within one attempt cannot send twice, while a later
      // attempt after a failure gets a fresh key instead of being answered with the old error.
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(payload),
    });
    if (res.ok) return { ok: true };
    const body = await res.text();
    let name: string | undefined;
    let message: string | undefined;
    try {
      const said = JSON.parse(body) as { name?: unknown; message?: unknown };
      if (typeof said.name === "string") name = said.name.slice(0, 80);
      if (typeof said.message === "string") message = said.message.slice(0, 300);
    } catch { /* not JSON: the status alone is used */ }
    return { ok: false, error: `The email service answered ${res.status}: ${body.replace(/\s+/g, " ").slice(0, 300)}`, status: res.status, name, message };
  } catch {
    return { ok: false, error: "Could not reach the email service." };
  }
}

/**
 * Why the email service refused a message, as a sentence for the person who pressed the button (it follows "because "). The service's
 * own words are only matched against, never repeated: the message is carried to the next page in its address, and a refusal can
 * mention what was sent. The status number is the one detail given, so a support question can name it.
 */
export function refusalReason(r: Pick<Refusal, "status" | "name" | "message">): string {
  if (r.status === undefined) return "the email service could not be reached. Try again in a minute.";
  const said = `${r.name ?? ""} ${r.message ?? ""}`.toLowerCase();
  if (r.status === 429 && /quota/.test(said)) return "the email service's sending limit has been reached for now. It resets by itself, or the plan can be raised.";
  if (r.status === 429) return "the email service is busy. Try again in a minute.";
  if (/testing emails|own email address/.test(said)) return "the email service is still in test mode, so it only sends to its owner's own address.";
  if (/not verified|verify (a|your) domain/.test(said)) return "the domain these emails are sent from has not been verified in the email service.";
  if (r.status === 401 || (r.status === 403 && /api[ _-]?key/.test(said))) return "the email service did not accept our sending key.";
  if (r.status === 409) return "the email service saw this same email sent a moment ago. Wait a few minutes and try again.";
  return `the email service did not accept it (error ${r.status}). Try again later.`;
}

/** True once the platform has an email provider key and a sender address. Until then emails wait in the queue and nothing is lost. */
export const emailConfigured = (): boolean => Boolean(process.env.RESEND_API_KEY) && senderAddress(process.env.EMAIL_FROM) !== null;

export type MailerResult = { configured: boolean; claimed: number; sent: number; failed: number };

type Admin = ReturnType<typeof createAdminClient>;

/** The time zone each student chose (migration 62), by user. Any problem, or the migration not being run yet, simply means no zones. */
async function readerZones(admin: Admin, rows: QueuedEmail[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.filter((r) => !isGuest(r) && r.user_id).map((r) => r.user_id as string))];
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  try {
    const { data, error } = await admin.from("notification_prefs").select("user_id,time_zone").in("user_id", ids);
    if (error || !data) return out;
    for (const r of data as { user_id: string; time_zone: string | null }[]) if (isZone(r.time_zone)) out.set(r.user_id, r.time_zone);
  } catch { /* the email still goes, in the default zone */ }
  return out;
}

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
  // Each reader's own time zone, so a class time is written on their clock. Missing column (migration 62 not run) or no choice: none.
  const zones = await readerZones(admin, live);
  // A few at a time: fast enough for a school, gentle on the provider and on the Worker's limit of outgoing requests.
  for (let i = 0; i < live.length; i += 5) {
    await Promise.all(live.slice(i, i + 5).map(async (row) => {
      let outcome: { ok: true } | { ok: false; error: string };
      try {
        outcome = await post(apiKey, `${row.id}-${row.attempts}`, renderEmail(row, fromLine(isAcademyMode() ? BRAND_NAME : row.academy_name, address), zones.get(row.user_id ?? "")).payload);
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

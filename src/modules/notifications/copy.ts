import { intlTag } from "@/lib/i18n/format";
import type { Tr } from "@/lib/i18n/t";
import { isAcademyMode } from "@/lib/site-mode";
import { ZONES } from "@/content/academy/trial";
import { formatMoney } from "@/modules/academy-platform/currency";

// The database stores each notice with an English title and body, and the few facts behind it (the batch, the amount, the date).
// This turns those facts back into a sentence in the reader's language. A notice the academy wrote itself (an announcement, the
// reason a payment was declined) is shown exactly as written. If a fact is missing, the stored English text is used instead.

export type NoticeFacts = { kind: string; title: string; body: string | null; params: Record<string, unknown> };

/** The zone class times were shown in before readers could pick their own. Still the default of whenText, so older callers read the same. */
const TZ = "Asia/Karachi";

/**
 * The zone to use when a reader has not chosen one. The academy's families live in the USA, the UK, Canada, Australia and Europe, so
 * guessing the teachers' clock would be wrong for all of them (and would say where the teachers are): UTC is neutral and always labelled.
 * The platform edition keeps the old Pakistan time.
 */
export const fallbackZone = (): string => (isAcademyMode() ? "UTC" : TZ);

/** True for a zone name the runtime can format with. */
export function isZone(v: unknown): v is string {
  if (typeof v !== "string" || v.length < 3 || v.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-]*(\/[A-Za-z0-9_+\-]+){0,2}$/.test(v)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; }
}

/** The website's own names for the zones it offers in its forms: "Eastern (New York)", "UK time (London)". */
const ZONE_NAMES: Record<string, string> = Object.fromEntries(ZONES.flatMap((g) => g.items.map((i) => [i.v, i.label] as const)));

/** A zone as a person would name it: "Eastern (New York)" from the website's own list, else the zone's own name with spaces for underscores. */
export function zoneLabel(zone: string, names: Record<string, string> = ZONE_NAMES): string {
  if (names[zone]) return names[zone];
  if (zone === "UTC") return "UTC";
  if (zone === TZ) return "Pakistan time";
  return zone.replace(/_/g, " ");
}

/**
 * The way a clock time is written for a zone: American readers expect "1:00 PM EST" and a month-first date, Australians "AEDT", and
 * everyone else the UK style, which spells the zone as GMT, CET and so on. Urdu and Arabic keep their own tag.
 */
function clockTag(t: Tr, zone: string): string {
  if (t.locale !== "en-pk") return intlTag(t.locale);
  if (zone.startsWith("America/") || zone === "Pacific/Honolulu") return "en-US";
  if (zone.startsWith("Australia/")) return "en-AU";
  return "en-GB";
}
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** An amount in the currency the notice carries. A notice stored before fees went multi-currency has none, and its amounts are rupees. */
const cash = (p: Record<string, unknown>, minor: number): string => formatMoney(minor, str(p.currency) ?? "PKR");

/**
 * "Mon 24 Nov, 6:00 pm GMT+5" in Pakistan time, in the reader's language. The zone is written out because a notice (and the email
 * built from it) is read by students in other countries, who would otherwise take "6:00 pm" for their own clock.
 */
export function whenText(t: Tr, iso: string, zone: string = TZ): string {
  return new Intl.DateTimeFormat(clockTag(t, zone), { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: zone, timeZoneName: "short" })
    .format(new Date(iso)).replace(/[\u202f\u00a0]/g, " ");
}
const dayText = (t: Tr, date: string): string => new Intl.DateTimeFormat(intlTag(t.locale), { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(date));

export function noticeText(t: Tr, n: NoticeFacts, zone: string = TZ): { title: string; body: string | null } {
  const p = n.params;
  const fallback = { title: n.title, body: n.body };
  switch (n.kind) {
    case "class_reminder": {
      const title = str(p.title), at = str(p.starts_at), batch = str(p.batch);
      if (!title || !at) return fallback;
      return { title: t("Class: {title} at {when}", { title, when: whenText(t, at, zone) }), body: batch };
    }
    case "class_cancelled": {
      const title = str(p.title), at = str(p.starts_at), batch = str(p.batch);
      if (!title || !at) return fallback;
      return { title: t("Class cancelled: {title}", { title }), body: batch ? t("{when}, {batch}", { when: whenText(t, at, zone), batch }) : whenText(t, at, zone) };
    }
    case "batch_added": {
      const batch = str(p.batch);
      return batch ? { title: t("You were added to {batch}", { batch }), body: null } : fallback;
    }
    case "fee_new": {
      const title = str(p.title), amount = num(p.amount_paisa), due = str(p.due_on), parts = num(p.installments) ?? 1;
      if (!title || amount === null || !due) return fallback;
      const vars = { amount: cash(p, amount), date: dayText(t, due), n: parts };
      return { title: t("New fee: {title}", { title }), body: parts > 1 ? t("{amount} due {date}, in {n} instalments", vars) : t("{amount} due {date}", vars) };
    }
    case "fee_due":
    case "fee_overdue": {
      const title = str(p.title), balance = num(p.balance_paisa), due = str(p.due_on), no = num(p.installment_no), of = num(p.installment_of);
      if (!title || balance === null || !due) return fallback;
      const head = n.kind === "fee_overdue" ? t("Overdue: {title} ({amount})", { title, amount: cash(p, balance) }) : t("Due soon: {title} ({amount})", { title, amount: cash(p, balance) });
      const date = dayText(t, due);
      return { title: head, body: of && of > 1 && no ? t("Due {date}, instalment {no} of {of}", { date, no, of }) : t("Due {date}", { date }) };
    }
    case "payment_received": {
      const title = str(p.title), amount = num(p.amount_paisa), no = str(p.receipt_no);
      if (!title || amount === null) return fallback;
      return { title: t("Payment received: {amount}", { amount: cash(p, amount) }), body: no ? t("{title} (receipt {no})", { title, no }) : title };
    }
    case "payment_rejected": {
      const amount = num(p.amount_paisa);
      return amount === null ? fallback : { title: t("Payment not accepted: {amount}", { amount: cash(p, amount) }), body: str(p.reason) };
    }
    case "payment_voided": {
      const amount = num(p.amount_paisa);
      return amount === null ? fallback : { title: t("A payment was cancelled: {amount}", { amount: cash(p, amount) }), body: str(p.reason) };
    }
    case "payment_submitted": {
      const student = str(p.student), amount = num(p.amount_paisa);
      if (!student || amount === null) return fallback;
      return { title: t("{student} sent a payment of {amount}", { student, amount: cash(p, amount) }), body: str(p.title) };
    }
    case "admission_new": {
      const name = str(p.name);
      return name ? { title: t("New admission request from {name}", { name }), body: str(p.course) } : fallback;
    }
    case "admission_decision": {
      const course = str(p.course) ?? t("General enquiry");
      switch (p.status) {
        case "approved": return { title: t("Your admission was approved"), body: course };
        case "rejected": return { title: t("Your admission request was not accepted"), body: course };
        case "contacted": return { title: t("The academy will contact you"), body: course };
        default: return fallback;
      }
    }
    case "recitation_new": {
      const student = str(p.student);
      return student ? { title: t("{student} sent a recitation", { student }), body: str(p.title) } : fallback;
    }
    case "recitation_reviewed":
      return { title: t("Your teacher replied to your recitation"), body: str(p.title) ?? n.body };
    case "enquiry_new": {
      const name = str(p.name);
      if (!name) return fallback;
      const course = str(p.course);
      return { title: t("New question from {name}", { name }), body: course ? t("About: {course}", { course }) : n.body };
    }
    case "review_new": {
      const name = str(p.name), rating = num(p.rating);
      return name && rating ? { title: t("{name} left a review", { name }), body: t("{n} out of 5 stars", { n: rating }) } : fallback;
    }
    case "report_card": {
      const term = str(p.term);
      return term ? { title: t("Your report card is ready: {term}", { term }), body: null } : fallback;
    }
    default:
      return fallback;
  }
}

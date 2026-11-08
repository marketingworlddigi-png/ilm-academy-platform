import type { Locale } from "@/lib/i18n/config";
import { fill, intlTag, msg, type Translate } from "@/lib/i18n/format";

/** Rows returned by the plan_purchase_preview database function (migration 14). Dates are ISO strings. */
export type PurchasePreview = {
  current_plan_id: string | null;
  current_plan_name: string | null;
  current_ends_at: string | null;
  same_plan_ends_at: string | null;
  renew_from: string | null;
  blocked: boolean;
  period_starts_at: string;
  period_ends_at: string;
};

/** A calendar day in Pakistan time, written out ("5 December 2026"). Matches the dates the database puts in its messages. */
export const formatDay = (iso: string, locale: Locale = "en-pk"): string =>
  new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date(iso));

type PlanLite = { id: string; name: string; duration_months: number };

export type PlanCardState =
  | { kind: "buy" }
  | { kind: "current"; note: string }
  | { kind: "renew"; note: string }
  | { kind: "held"; note: string }
  | { kind: "switch"; label: string; note: string };

const same: Translate = fill;

/** Every sentence a plan card can show. The pricing page translates these on the server and hands them to the client component. */
export const PLAN_CARD_TEXT = [
  msg("Choose {name}"), msg("Renew"), msg("Current plan"), msg("Already booked"),
  msg("Switch to yearly"), msg("Switch to monthly"), msg("Switch to {name}"),
  msg("Your current plan, active until {until}"), msg("Already booked, active until {until}"),
  msg("Your current plan, active until {until}. Renewing starts on {start}, so you don't lose any days."),
  msg("Starts on {start}, so you don't lose any days."),
] as const;

const switchLabel = (p: PlanLite, tr: Translate) => (p.duration_months === 12 ? tr("Switch to yearly") : p.duration_months === 1 ? tr("Switch to monthly") : tr("Switch to {name}", { name: p.name }));

/**
 * What a plan card on the pricing page should offer a signed-in user. Display only: create_payment enforces the same
 * rules in the database, so a stale or tampered screen cannot buy what the rules forbid.
 */
export function planCardState(plan: PlanLite, pv: PurchasePreview | null, tr: Translate = same, locale: Locale = "en-pk"): PlanCardState {
  if (!pv || (!pv.current_plan_id && !pv.same_plan_ends_at)) return { kind: "buy" };
  if (pv.same_plan_ends_at) {
    const until = formatDay(pv.same_plan_ends_at, locale);
    const own = pv.current_plan_id === plan.id;
    if (pv.blocked) return own ? { kind: "current", note: tr("Your current plan, active until {until}", { until }) } : { kind: "held", note: tr("Already booked, active until {until}", { until }) };
    return { kind: "renew", note: tr("Your current plan, active until {until}. Renewing starts on {start}, so you don't lose any days.", { until, start: formatDay(pv.period_starts_at, locale) }) };
  }
  return { kind: "switch", label: switchLabel(plan, tr), note: tr("Starts on {start}, so you don't lose any days.", { start: formatDay(pv.period_starts_at, locale) }) };
}

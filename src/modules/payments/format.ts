import type { Locale } from "@/lib/i18n/config";
import { msg, type Tr } from "@/lib/i18n/t";

/** Integer paisa to a display price: 250000 -> "PKR 2,500" (Urdu "2,500 روپے", Arabic "2,500 روبية"). Paisa are shown only when there are some. */
export function formatPkr(paisa: number, locale: Locale = "en-pk"): string {
  const rupees = Math.floor(paisa / 100);
  const rest = paisa % 100;
  const whole = `${rupees.toLocaleString("en-US")}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
  return locale === "ur-pk" ? `${whole} روپے` : locale === "ar" ? `${whole} روبية` : `PKR ${whole}`;
}

export const periodLabel = (months: number, t?: Tr): string => {
  const en = months === 1 ? msg("per month") : months === 12 ? msg("per year") : msg("for {n} months");
  return t ? t(en, { n: months }) : en.replace("{n}", String(months));
};

export const STATUS_LABEL: Record<string, string> = {
  pending: msg("Waiting for your payment details"),
  submitted: msg("Submitted, waiting for review"),
  under_review: msg("Being reviewed"),
  approved: msg("Approved"),
  rejected: msg("Rejected"),
  refunded: msg("Refunded"),
  cancelled: msg("Cancelled"),
  expired: msg("Expired"),
};
export const statusLabel = (s: string, t?: Tr): string => { const en = STATUS_LABEL[s] ?? s; return t ? t(en) : en; };

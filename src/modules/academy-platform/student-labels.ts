import { msg } from "@/lib/i18n/format";
import type { AttendanceStatus } from "./classroom";
import type { FeeState, PaymentMethod, PaymentStatus } from "./fees";

// Words the student pages and receipts show for fees and classes. Wrapped in msg() so the translation test sees them; the page calls t() on each.
// Types only are imported from the server modules, so this file is safe for any page.

export const METHOD_MSG: Record<PaymentMethod, string> = {
  cash: msg("Cash"), bank_transfer: msg("Bank transfer"), payoneer: msg("Payoneer"), jazzcash: msg("JazzCash"), easypaisa: msg("Easypaisa"), card: msg("Card"), other: msg("Other"),
  paypal: msg("PayPal"), wise: msg("Wise"), zelle: msg("Zelle"), interac: msg("Interac e-Transfer"),
};

export const FEE_STATE_MSG: Record<FeeState, string> = { due: msg("Due"), overdue: msg("Overdue"), paid: msg("Paid"), cancelled: msg("Cancelled") };
export const FEE_STATE_BADGE: Record<FeeState, "neutral" | "green" | "gold" | "danger"> = { due: "gold", overdue: "danger", paid: "green", cancelled: "neutral" };

export const PAY_STATUS_MSG: Record<PaymentStatus, string> = {
  pending: msg("Waiting for approval"), approved: msg("Approved"), rejected: msg("Rejected"), voided: msg("Cancelled"),
};
export const PAY_STATUS_BADGE: Record<PaymentStatus, "neutral" | "green" | "gold" | "danger"> = { pending: "gold", approved: "green", rejected: "danger", voided: "neutral" };

export const ATTENDANCE_MSG: Record<AttendanceStatus, string> = { present: msg("Present"), late: msg("Late"), absent: msg("Absent"), excused: msg("Excused") };

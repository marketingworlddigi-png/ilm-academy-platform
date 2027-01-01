import type { BillingState } from "./types";

// Plain formatting helpers shared by the dashboards. Dates are shown in Pakistan time so "today" means the same to the academy
// and to the platform, whatever the server's clock zone.

export const TZ = "Asia/Karachi";

export const money = (paisa: number | null | undefined): string =>
  `Rs ${Math.round((paisa ?? 0) / 100).toLocaleString("en-PK")}`;

/** "2,500", "Rs 2500" or "2500.50" typed in rupees becomes whole paisa. Anything else is NaN, which no amount check accepts. */
export function rupeesToPaisa(v: unknown): number {
  if (typeof v !== "string") return Number.NaN;
  const s = v.replace(/[,\s]/g, "").replace(/^rs\.?/i, "");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : Number.NaN;
}

export const fmtDay = (iso: string | null | undefined): string =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso)) : "-";

export const fmtDayShort = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));

export const fmtWeekday = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: TZ }).format(new Date(iso));

/** "5 minutes ago", "3 days ago": for feeds. `now` is a parameter so tests and screenshots are stable. */
export function ago(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  return fmtDay(iso);
}

/** Whole days from now until a date (negative once it has passed). */
export const daysUntil = (iso: string | null | undefined, now: number = Date.now()): number | null =>
  iso ? Math.ceil((new Date(iso).getTime() - now) / 86_400_000) : null;

export const BILLING_LABEL: Record<BillingState, string> = {
  trial: "Free trial", active: "Subscribed", grace: "Payment overdue", lapsed: "Paused",
};

export const BILLING_TONE: Record<BillingState, "ok" | "info" | "warn" | "bad"> = {
  trial: "info", active: "ok", grace: "warn", lapsed: "bad",
};

/** How an academy's review status reads and how it is coloured, in the platform admin. */
export const ACADEMY_STATUS_TONE: Record<string, "ok" | "info" | "warn" | "bad" | "neutral"> = {
  active: "ok", pending: "warn", needs_info: "warn", rejected: "bad", suspended: "bad",
};

/** One line saying where an academy stands on its plan: "Trial ends in 3 days", "Paid until 4 Dec 2026", "Overdue since 2 Nov 2026". */
export function billingLine(a: { billing_state: BillingState | null; trial_ends_at: string | null; paid_through: string | null }, now: number = Date.now()): string {
  const trial = daysUntil(a.trial_ends_at, now);
  switch (a.billing_state) {
    case "trial":
      if (trial === null) return "Trial not started";
      return trial <= 0 ? "Trial ends today" : `Trial ends in ${trial} day${trial === 1 ? "" : "s"}`;
    case "active": return `Paid until ${fmtDay(a.paid_through)}`;
    // Overdue counts from whichever date ran out: the end of the paid period, or the end of the trial.
    case "grace": return `Overdue since ${fmtDay(a.paid_through ?? a.trial_ends_at)}`;
    case "lapsed": return `Overdue since ${fmtDay(a.paid_through ?? a.trial_ends_at)}, new students paused`;
    default: return "No plan";
  }
}

export const ADMISSION_LABEL: Record<string, string> = {
  new: "New", contacted: "Contacted", approved: "Approved", rejected: "Declined", withdrawn: "Withdrawn",
};

export const INVOICE_LABEL: Record<string, string> = { open: "Unpaid", submitted: "Payment sent, being checked", paid: "Paid", void: "Cancelled" };

export const FEE_PERIOD_LABEL: Record<string, string> = { one_time: "one-time", monthly: "per month" };

/** "Rs 5,000 per month", "Free" */
export const feeText = (paisa: number, period: string): string =>
  paisa > 0 ? `${money(paisa)} ${FEE_PERIOD_LABEL[period] ?? ""}`.trim() : "Free";

export const initials = (name: string | null | undefined): string =>
  (name ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

/** wa.me link from a phone number typed in any common Pakistani format. Returns null if it is not a usable number. */
export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "92" + d.slice(1);
  if (d.length < 8 || d.length > 15) return null;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

// ---- dates and times for classes and fees. Everything is shown and entered in Pakistan time (UTC+5, no daylight saving).

const PK_OFFSET = "+05:00";

export const fmtTime = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(new Date(iso)).replace(/\s/g, " ");

export const fmtDateTime = (iso: string | null | undefined): string =>
  iso ? `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso))}, ${fmtTime(iso)}` : "-";

/** "2026-11-20" in Pakistan time for any instant: the key two classes on the same local day share. */
export const dayKey = (iso: string): string => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));

/** The value a `datetime-local` input takes ("2026-11-20T17:30") for an instant, in Pakistan time. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** A `datetime-local` value typed by the academy (Pakistan time) as an ISO instant, or null when it is not a real date and time. */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00${PK_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const WEEKDAYS: [number, string][] = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [7, "Sunday"]];

/** The current time in milliseconds. A named helper, because pages may not call Date.now() directly while rendering. */
export const currentTime = () => Date.now();

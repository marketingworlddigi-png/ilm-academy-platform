import "server-only";
import { cache } from "react";
import { call } from "./data";
import { formatMoney } from "./currency";

// Discount codes (migration 43). Reads are functions that check the fees scope; a null means the database update has not been run yet.

export type CouponState = "active" | "off" | "expired" | "used_up";

export type CouponRow = {
  id: string; code: string; label: string; kind: "percent" | "fixed"; value: number; course_id: string | null; course_title: string | null;
  valid_until: string | null; max_redemptions: number | null; active: boolean; state: CouponState; used: number; given_paisa: number; created_at: string;
};

export type CouponUse = {
  id: string; code: string; label: string; student_name: string; charge_title: string | null; fees_count: number; discount_paisa: number; created_at: string;
  /** The currency the discount was given in. Missing on rows read before database update 51, which were all in rupees. */
  currency?: string;
};

export const getCoupons = cache((academyId: string) => call<CouponRow[]>("coupon_list", { p_academy: academyId }));
export const getCouponUses = cache((academyId: string) => call<CouponUse[]>("coupon_uses", { p_academy: academyId, p_limit: 100 }));

/** Does this academy have a code a student could use now? The fees page shows its "discount code" box only when it does. */
export const getCouponsOpen = cache(async (academyId: string): Promise<boolean> => (await call<boolean>("coupons_open", { p_academy: academyId })) === true);

/** "10% off" or "$5 off". A fixed code is set in US dollars (stored as cents) and turned into each student's own currency when it is used. */
export const offerText = (c: Pick<CouponRow, "kind" | "value">): string => (c.kind === "percent" ? `${c.value}% off` : `${formatMoney(c.value, "USD")} off`);

export const COUPON_STATE_LABEL: Record<CouponState, string> = { active: "On", off: "Turned off", expired: "Ended", used_up: "All used" };
export const COUPON_STATE_TONE: Record<CouponState, "ok" | "neutral" | "warn"> = { active: "ok", off: "neutral", expired: "warn", used_up: "warn" };

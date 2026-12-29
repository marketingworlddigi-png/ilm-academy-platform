import "server-only";
import { cache } from "react";
import { call } from "./data";

// Refer a family (migration 58). Reads are database functions that check who is asking; a null means the database update has not been run yet.

export type ReferralProgram = { enabled: boolean; percent: number };

export type ReferralStatus = "requested" | "rewarded" | "declined";

/** One referral as the academy's fees team sees it. A student's own family never sees this list. */
export type ReferralRow = {
  id: string; referred_name: string; referred_email: string | null; referrer_name: string; status: ReferralStatus; percent: number;
  /** True once the new family is tied to a student account of the academy. */
  matched: boolean; note: string | null; created_at: string; rewarded_at: string | null;
};

/** A family's own referral: only when it was made and how far it got, never who. */
export type MyReferral = { created_at: string; status: "waiting" | "rewarded" | "closed" };

export type MyCredit = {
  credit_id: string; percent: number; role: "referrer" | "new_family"; expires_at: string; state: "available" | "used" | "expired";
  used_title: string | null; used_at: string | null;
};

/** The program's switch and percentage. Null when migration 58 has not been run. */
export const getReferralProgram = cache((academyId: string) => call<ReferralProgram>("referral_program", { p_academy: academyId }));
export const getReferralList = cache((academyId: string) => call<ReferralRow[]>("referral_list", { p_academy: academyId, p_limit: 200 }));

// The student's side. The code is only asked for once the program is on, because the database refuses it otherwise.
export const getMyReferralCode = cache((academyId: string) => call<string>("my_referral_code", { p_academy: academyId }));
export const getMyReferrals = cache((academyId: string) => call<MyReferral[]>("my_referrals", { p_academy: academyId }));
export const getMyCredits = cache((academyId: string) => call<MyCredit[]>("my_referral_credits", { p_academy: academyId }));

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = { requested: "Waiting for a first payment", rewarded: "Rewarded", declined: "Declined" };
export const REFERRAL_STATUS_TONE: Record<ReferralStatus, "warn" | "ok" | "neutral"> = { requested: "warn", rewarded: "ok", declined: "neutral" };

/** The link a family shares: the free trial page (`path`, already with any locale prefix) with their code filled in. */
export function referralLink(siteUrl: string | undefined, path: string, code: string): string {
  const base = (siteUrl || "").replace(/\/+$/, "");
  return `${base}${path}?ref=${encodeURIComponent(code)}`;
}

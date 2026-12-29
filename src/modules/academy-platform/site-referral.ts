/**
 * What the public website knows about the owner's referral program: on (with the percentage), off, or not known yet. "Not known" is what a
 * visitor gets when the database cannot be reached or migration 59 has not been run. Pure, so the same reading is used by the server pages
 * and by the footer link, and so it can be tested without a database.
 */
export type SiteReferral = { state: "on"; percent: number } | { state: "off" } | { state: "unknown" };

/** Turns the answer of `site_referral_program()` into a SiteReferral. Anything unexpected is "unknown", never "on". */
export function readReferralProgram(data: unknown): SiteReferral {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { state: "unknown" };
  const { enabled, percent } = data as { enabled?: unknown; percent?: unknown };
  if (enabled === false) return { state: "off" };
  if (enabled === true && typeof percent === "number" && Number.isInteger(percent) && percent >= 5 && percent <= 50) return { state: "on", percent };
  return { state: "unknown" };
}

/** The Refer a family page and its links show only when the program is known to be on. */
export const referralIsOn = (r: SiteReferral | null | undefined): r is { state: "on"; percent: number } => r?.state === "on";

/** The code box on the trial form is hidden only when the program is known to be off: while it is unknown the box stays, so nobody with a code loses it. */
export const referralBoxHidden = (r: SiteReferral | null | undefined): boolean => r?.state === "off";

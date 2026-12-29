/**
 * A referral code is 8 capital letters and digits. Visitors type or paste it, so spaces, dashes and lower case are tolerated
 * and anything else is dropped. Used by the trial and enroll pages (to prefill the box from a shared link) and by the action
 * that saves the request. The database makes the final decision about whether a code is usable.
 */
export function cleanReferralCode(value: string | string[] | null | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return undefined;
  const code = first.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  return code.length > 0 ? code : undefined;
}

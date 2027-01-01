import { isLocale } from "@/lib/i18n/config";
import { safeNextPath } from "./safe-next";

/**
 * The separate sign-in for the people who run the academy (owner and administrators), at /admin/login. Students and teachers keep
 * /login. Everything here is pure so it can be tested without a server or a database.
 */

/**
 * Whether an address belongs to the staff areas: the owner's /admin and the academy dashboards under /academy.
 * Not staff areas: the staff sign-in itself and the academy registration page (switched off in academy mode). The lesson editors under
 * /academy/<slug>/courses/... are inside the academy dashboard, so they are staff pages too.
 */
export function isStaffPath(pathname: string): boolean {
  const all = pathname.split("?")[0].split("#")[0].split("/").filter(Boolean);
  const segs = isLocale(all[0] ?? "") ? all.slice(1) : all;
  const first = segs[0] ?? "";
  if (first === "admin") return segs[1] !== "login";
  if (first === "academy") return segs[1] !== "register";
  return false;
}

/** The `next` a staff sign-in accepts: a same-site path inside a staff area, anything else is dropped (null) and the person lands on their home. */
export function staffNext(next: unknown): string | null {
  if (typeof next !== "string") return null;
  const safe = safeNextPath(next, "");
  // A path with "." or ".." segments is resolved by the browser to somewhere else (/admin/../login is /login), so it is not accepted.
  if (safe.split(/[?#]/)[0].split("/").some((seg) => seg === "." || seg === "..")) return null;
  return safe && isStaffPath(safe) ? safe : null;
}

/** Where a signed-out visitor to a staff area is sent. Next.js adds `_rsc` to its own background requests: it must not end up in the way back. */
export function staffLoginFor(url: URL): string {
  const back = new URLSearchParams(url.searchParams);
  back.delete("_rsc");
  const query = back.toString();
  return `/admin/login?next=${encodeURIComponent(query ? `${url.pathname}?${query}` : url.pathname)}`;
}

/** Whether a person who has already given their password still owes the six-digit code (their account has two-step sign-in switched on). */
export function needsCode(aal: { currentLevel?: string | null; nextLevel?: string | null } | null | undefined): boolean {
  return aal?.nextLevel === "aal2" && aal?.currentLevel !== "aal2";
}

/** Reads the six digits out of what was typed (spaces and a dash between the halves are common). Null when it is not six digits. */
export function cleanCode(raw: unknown): string | null {
  const digits = String(raw ?? "").replace(/[\s-]+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** What the "turn on two-step sign-in" panel shows: nothing yet, or the picture to scan with a place to type the first code. */
export type TwoStepState = { stage: "idle" | "scan"; factorId?: string; qr?: string; secret?: string; error?: string };

/** The messages of the staff sign-in page. The address carries only a short code, never text, so nobody can put their own words on the page. */
export const STAFF_ERRORS: Readonly<Record<string, string>> = {
  fields: "Enter your email and password.",
  creds: "Incorrect email or password.",
  confirm: "Please confirm your email first.",
  notstaff: "This sign-in is for the super admin and administrators. Students and teachers sign in from the Student login page.",
  digits: "Enter the six digits shown in your authenticator app.",
  code: "That code did not work. Check your authenticator app and try again.",
  timeout: "Your sign-in timed out. Please sign in again.",
};

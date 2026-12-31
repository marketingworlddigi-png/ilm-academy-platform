import { href, type Locale } from "@/lib/i18n/config";
import { safeNextPath } from "./safe-next";

/** Sign-in link that returns the visitor to `next` afterwards. */
export const loginUrl = (locale: Locale, next?: string): string =>
  next ? `${href(locale, "/login")}?next=${encodeURIComponent(next)}` : href(locale, "/login");

/** Where to send someone who has just signed in. Anything that is not a same-site path falls back to the account page. */
export const postLoginPath = (locale: Locale, next: unknown): string =>
  safeNextPath(typeof next === "string" ? next : null, href(locale, "/account"));

/**
 * The invitation token when `next` is the address of a team invitation page (with or without a locale prefix), otherwise null. The
 * sign-in and registration pages use it to speak to a person joining a team instead of a student.
 */
export const inviteTokenIn = (next?: string | null): string | null => {
  if (!next) return null;
  const path = next.split(/[?#]/)[0];
  return /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/invite\/([0-9a-f]{64})\/?$/.exec(path)?.[1] ?? null;
};

/**
 * The team's own front doors: the ordinary sign-up and sign-in pages with the team's words and no student questions. They are for someone
 * an academy added to its team directly, who has no invitation link to come back to. They take no return address: once signed in, a
 * team member lands on their own area (My classes, the academy dashboard) like anyone else, and a student on the student pages.
 */
export const TEAM_ENTRY = "for=team";
export const isTeamEntry = (value: unknown): boolean => value === "team";
export const teamSignupUrl = (locale: Locale): string => `${href(locale, "/signup")}?${TEAM_ENTRY}`;
export const teamLoginUrl = (locale: Locale): string => `${href(locale, "/login")}?${TEAM_ENTRY}`;

/** Sign-up link that returns the visitor to `next` after they confirm and sign in. */
export const signupUrl = (locale: Locale, next?: string): string =>
  next ? `${href(locale, "/signup")}?next=${encodeURIComponent(next)}` : href(locale, "/signup");

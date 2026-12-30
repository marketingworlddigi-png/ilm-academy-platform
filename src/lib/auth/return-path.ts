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

/** Sign-up link that returns the visitor to `next` after they confirm and sign in. */
export const signupUrl = (locale: Locale, next?: string): string =>
  next ? `${href(locale, "/signup")}?next=${encodeURIComponent(next)}` : href(locale, "/signup");

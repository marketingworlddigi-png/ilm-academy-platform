import { defaultLocale, isLocale } from "@/lib/i18n/config";

/**
 * What the middleware does with a request when the site runs as the academy (see site-mode.ts). Pure, so it can be tested
 * without a server. The input is the path the visitor asked for.
 *
 *   hidden   the page is a platform page: answer "not found"
 *   redirect send the visitor to the one public address of that page (a 308)
 *   rewrite  serve the page from the locale folder `to`, keeping the visitor's address
 *   pass     serve as is (private areas for signed-in people: they are never indexed and never linked from the public pages)
 */
export type AcademyRoute =
  | { kind: "hidden" }
  | { kind: "redirect"; to: string }
  | { kind: "rewrite"; to: string }
  | { kind: "pass" };

/** The Urdu and Arabic versions of the signed-in pages. Off until the owner has read them (user decision, 2026-12-19). Nothing is deleted. */
export const OTHER_LANGUAGES_SHOWN = false;

/** The /photo-credits page and every link to it (footer, photo captions). Off by the owner's choice (2026-12-20); nothing is deleted. */
export const PHOTO_CREDITS_SHOWN = false;

/** First path segments that belong to the platform and are switched off in academy mode. Nothing here is deleted. */
export const PLATFORM_ONLY_SEGMENTS: readonly string[] = [
  "library", "books", "subjects", "darse-nizami", "for-academies", "glossary", "search", "copyright",
  "pricing", "a", "apply", "quick-admission", "checkout", "pay",
];

/** Private or functional areas: reachable for the people who use them, never indexed, never linked from the public pages. */
export const PRIVATE_SEGMENTS: readonly string[] = [
  "account", "admin", "academy", "learn", "my-classes", "join", "parent", "login", "signup", "forgot-password", "reset-password", "invite",
  "certificates", "receipt", "print", "checkout", "pay", "apply",
];

const isHidden = (rest: string[]): boolean => {
  const first = rest[0] ?? "";
  if (PLATFORM_ONLY_SEGMENTS.includes(first)) return true;
  if (!PHOTO_CREDITS_SHOWN && first === "photo-credits") return true;
  // The academy sign-up is a platform page; an academy's own dashboard (/academy/<slug>/...) is not.
  return first === "academy" && rest[1] === "register";
};

/** A page of the signed-in areas, including the lesson area and the detail page of a course a student is enrolled in. */
export const isPrivatePath = (rest: string[]): boolean => {
  const first = rest[0] ?? "";
  if (PRIVATE_SEGMENTS.includes(first)) return true;
  // /courses/<academy>/<course>... is the enrolled student's course page; /courses and /courses/<slug> are public pages.
  return first === "courses" && rest.length >= 3;
};

const join = (rest: string[]) => `/${rest.join("/")}`;

export function academyRoute(pathname: string): AcademyRoute {
  const segs = pathname.split("/").filter(Boolean);
  const first = segs[0] ?? "";
  const prefixed = isLocale(first);
  const rest = prefixed ? segs.slice(1) : segs;

  if (isHidden(rest)) return { kind: "hidden" };

  // The platform's name for the course pages ("/programs") has one public address: "/courses".
  if (rest[0] === "programs") return { kind: "redirect", to: join(["courses", ...rest.slice(1)]) };

  if (prefixed) {
    if (first === defaultLocale) return { kind: "redirect", to: rest.length ? join(rest) : "/" };
    // Urdu and Arabic: switched off (hidden, not deleted). The academy site has no translated public pages, and the signed-in areas
    // are English only for now, so every address in those languages goes to the English page. Set OTHER_LANGUAGES_SHOWN to true to let
    // the signed-in areas be opened in Urdu and Arabic again.
    if (OTHER_LANGUAGES_SHOWN && isPrivatePath(rest)) return { kind: "pass" };
    return { kind: "redirect", to: rest.length ? join(rest) : "/" };
  }

  // No prefix: an English page at the site root. "/courses" and "/courses/<slug>" are the academy's course pages, which live in the
  // folder the platform calls "programs" (the folder "courses/[academy]/[course]" is the platform's own course page, 2+ segments).
  if (rest[0] === "courses" && rest.length === 1) return { kind: "rewrite", to: `/${defaultLocale}/programs` };
  if (rest[0] === "courses" && rest.length === 2) return { kind: "rewrite", to: `/${defaultLocale}/programs/${rest[1]}` };
  return { kind: "rewrite", to: rest.length ? `/${defaultLocale}${join(rest)}` : `/${defaultLocale}` };
}

/** The same path as the locale folders see it: used to decide whether a response carries the noindex header. */
export function internalPathOf(pathname: string): string {
  const segs = pathname.split("/").filter(Boolean);
  return isLocale(segs[0] ?? "") ? pathname : `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
}

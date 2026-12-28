/**
 * The one place the academy's identity lives. The academy is called Al Hikma Quran Academy (the owner confirmed this as the final name
 * on 2026-12-26) and its domain is alhikmaquranacademy.com. Every page, the header, the footer, the page titles, the structured data and
 * llms.txt read the name from here.
 *
 *   Name:      change BRAND_NAME below, or set NEXT_PUBLIC_BRAND_NAME on the host. Nothing else needs touching.
 *   Contact:   NEXT_PUBLIC_CONTACT_EMAIL and NEXT_PUBLIC_WHATSAPP (digits with the country code, for example 447700900123).
 *              While they are empty the pages show no email or WhatsApp at all; the free-trial form is the way to reach the academy.
 *   Domain:    NEXT_PUBLIC_SITE_URL, as before.
 *   Bookings:  HOUSE_ACADEMY_SLUG (server only): the academy in the platform that receives the free-trial requests in its inbox.
 */
export const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Al Hikma Quran Academy";

/**
 * The name split for the header logo on a phone: the first line carries the name, the second the kind of school ("Al Hikma" over
 * "Quran Academy"). A name that does not end like that stays whole, with no second line.
 */
export function brandLines(name: string = BRAND_NAME): { main: string; sub: string | null } {
  const m = /^(.*?\S)\s+((?:Online\s+)?(?:Quran\s+)?(?:Academy|Institute|School))$/i.exec(name.trim());
  return m ? { main: m[1], sub: m[2] } : { main: name.trim(), sub: null };
}

/** The date the academy copy was last changed. Update it when the copy changes. It is not shown on the pages; it goes into the page data that search engines read, the sitemap and llms.txt. It does not claim a person has reviewed the content. */
export const UPDATED = "2026-12-28";
export const UPDATED_LABEL = "28 December 2026";

/** The picture shown when a page is shared on WhatsApp, Facebook or X. It carries the academy name, so change it (public/og-academy.png) when the name changes. */
export const OG_IMAGE = "/og-academy.png";

const digits = (v: string | undefined) => (v ?? "").replace(/[^0-9]/g, "");

/** Contact details that exist. Empty fields are null, and the pages leave them out rather than show a placeholder. */
export function contact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
  const wa = digits(process.env.NEXT_PUBLIC_WHATSAPP);
  return {
    email,
    whatsapp: wa.length >= 8 ? { number: wa, href: `https://wa.me/${wa}` } : null,
  };
}

export const TRIAL_HREF = "/free-trial";
/** The enrollment request page. "Enroll" is the word families in the USA, the UK, Canada, Australia and Europe use for joining a school or a class. */
export const ENROLL_HREF = "/enroll";
export const ENROLL_LABEL = "Enroll now";

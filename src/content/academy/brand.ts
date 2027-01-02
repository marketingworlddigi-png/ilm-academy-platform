/**
 * The one place the academy's identity lives. The academy is called Al Hikma Quran Academy (the owner confirmed this as the final name
 * on 2026-12-26) and its domain is alhikmaquranacademy.com. Every page, the header, the footer, the page titles, the structured data and
 * llms.txt read the name from here.
 *
 *   Name:      change BRAND_NAME below, or set NEXT_PUBLIC_BRAND_NAME on the host. Nothing else needs touching.
 *   Contact:   the WhatsApp number is WHATSAPP_DEFAULT below (NEXT_PUBLIC_WHATSAPP on the host overrides it; type it with the country
 *              code, for example +44 7700 900123). NEXT_PUBLIC_CONTACT_EMAIL is the email. An empty email is left out of the pages,
 *              not shown as a placeholder.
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
export const UPDATED = "2026-12-29";
export const UPDATED_LABEL = "29 December 2026";

/** The picture shown when a page is shared on WhatsApp, Facebook or X. It carries the academy name, so change it (public/og-academy.png) when the name changes. */
export const OG_IMAGE = "/og-academy.png";

const digits = (v: string | undefined) => (v ?? "").replace(/[^0-9]/g, "");

/** The academy's WhatsApp number, shown on the contact page and in the footer. It is kept here, not only on the host, so a rebuild can never drop it. */
const WHATSAPP_DEFAULT = "+92 305 2687121";

/**
 * A number typed with its country code becomes the link, the text to show and the international form for page data. Anything with fewer
 * than 8 digits is not a number, so it gives null. A number typed with a leading "+" is shown as typed (spaces kept); otherwise it is
 * shown as "+" and the digits.
 */
export function whatsappFrom(value: string | undefined) {
  const text = (value ?? "").trim();
  const number = digits(text);
  if (number.length < 8) return null;
  return {
    number,
    href: `https://wa.me/${number}`,
    display: text.startsWith("+") ? text.replace(/\s+/g, " ") : `+${number}`,
    e164: `+${number}`,
  };
}

/** Contact details that exist. Empty fields are null, and the pages leave them out rather than show a placeholder. */
export function contact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
  return { email, whatsapp: whatsappFrom(process.env.NEXT_PUBLIC_WHATSAPP?.trim() || WHATSAPP_DEFAULT) };
}

export const TRIAL_HREF = "/free-trial";
/** The enrollment request page. "Enroll" is the word families in the USA, the UK, Canada, Australia and Europe use for joining a school or a class. */
export const ENROLL_HREF = "/enroll";
export const ENROLL_LABEL = "Enroll now";

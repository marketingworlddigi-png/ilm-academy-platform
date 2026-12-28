import { cleanProfile, type AcademyProfile } from "./profile-options";

// What the registration form collects, how it waits in the account's metadata until the email is confirmed, and how it becomes
// columns on the academy. No server-only code here, so the unit tests and the settings page can use it too.

/** Everything from the form that ends up on the academy. The owner's password and name never appear here. */
export type Registration = AcademyProfile & {
  name: string;
  slug: string;
  whatsapp: string | null;
  country: string | null;
  city: string | null;
  description: string | null;
  link: string | null;
  show_whatsapp: boolean;
  show_email: boolean;
  /** When the owner ticked the "I am authorised" box. */
  terms_accepted_at: string | null;
};

const text = (x: unknown, max: number): string | null => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null);
const web = (x: unknown): string | null => {
  const s = text(x, 300);
  return s && /^https?:\/\/[^\s]+$/.test(s) ? s : null;
};
const when = (x: unknown): string | null => {
  const s = text(x, 40);
  return s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null;
};

/** Reads the `pending_academy` note kept in the account's metadata. Anything unexpected is dropped; the database re-checks the rest. */
export function readRegistration(raw: unknown, name: string, slug: string): Registration {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const country = text(v.country, 2);
  return {
    ...cleanProfile(v),
    name, slug,
    whatsapp: text(v.whatsapp, 24),
    country: country && /^[A-Z]{2}$/.test(country) ? country : null,
    city: text(v.city, 80),
    description: text(v.description, 300),
    link: web(v.link),
    // Contact details are public only when the owner asked for that. A note from before this existed counts as "no".
    show_whatsapp: v.show_whatsapp === true,
    show_email: v.show_email === true,
    terms_accepted_at: when(v.terms_accepted_at),
  };
}

/** A pasted link goes to the matching column: a Facebook page is not "the website". */
export function linkColumn(url: string): "website_url" | "facebook_url" | "youtube_url" | "instagram_url" {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { /* the pattern check already ran; fall through to website */ }
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return "facebook_url";
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube_url";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram_url";
  return "website_url";
}

/** The columns that existed before migration 28. Public contact details are set only when the owner ticked them. */
export function baseColumns(r: Registration, email: string | null): Record<string, string> {
  return {
    ...(r.show_email && email ? { contact_email: email } : {}),
    ...(r.show_whatsapp && r.whatsapp ? { contact_whatsapp: r.whatsapp } : {}),
    ...(r.country && r.country !== "ZZ" ? { country: r.country } : {}),
    ...(r.city ? { city: r.city } : {}),
    ...(r.description ? { description: r.description } : {}),
    ...(r.link ? { [linkColumn(r.link)]: r.link } : {}),
  };
}

/** The teaching answers, as columns. Empty lists are stored as null because the database requires at least one item in a list. */
export function teachingColumns(p: AcademyProfile) {
  const list = (a: string[]) => (a.length ? a : null);
  return {
    academy_type: p.academy_type, subjects: list(p.subjects), board: p.board, audience: list(p.audience), teaching_modes: list(p.teaching_modes),
    languages: list(p.languages), established_year: p.established_year, student_range: p.student_range, teacher_range: p.teacher_range,
  };
}

/** Columns added by migration 28. If it has not been run, saving these fails and the caller falls back to the base columns. */
export const profileColumns = (r: Registration) => ({
  ...teachingColumns(r), owner_role: r.owner_role, referral_source: r.referral_source, terms_accepted_at: r.terms_accepted_at,
});

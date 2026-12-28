import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { RESERVED_SLUGS } from "@/modules/academies/schemas";
import {
  ACADEMY_TYPES, AUDIENCES, BOARDS, ESTABLISHED_MIN, OWNER_ROLES, REFERRAL_SOURCES, STUDENT_RANGES, SUBJECT_OPTIONS, TEACHER_RANGES,
  TEACHING_LANGUAGES, TEACHING_MODES, valuesOf, type Option,
} from "./profile-options";

// Mirrors the checks in migration 25; the database re-checks everything.

const optText = (max: number, message: string) => z.string().trim().max(max, message).optional().transform((v) => v || null);
const PHONE = /^\+?[0-9 ()-]{7,20}$/;
const phone = (message: string) => z.string().trim().regex(PHONE, message);
const optPhone = z.string().trim().optional().transform((v) => v || null)
  .refine((v) => v === null || PHONE.test(v), "Enter a phone or WhatsApp number such as 0300 1234567");
const optUrl = (label: string) => z.string().trim().max(300, `Keep the ${label} link under 300 characters`).optional()
  .refine((v) => !v || /^https?:\/\/[^\s]+$/.test(v), `Start the ${label} link with https://`).transform((v) => v || null);
const hex = (label: string) => z.string().trim().optional()
  .refine((v) => !v || /^#[0-9a-fA-F]{6}$/.test(v), `${label} must look like #0c6a7a`).transform((v) => (v ? v.toLowerCase() : null));
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === "1", z.boolean());
const optInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number({ error: "Enter a number" }).int("Use a whole number").min(min, `Use ${min} or more`).max(max, "That number is too large").nullable());

export const brandingSchema = z.object({
  tagline: optText(140, "Keep the tagline under 140 characters"),
  welcome_message: optText(600, "Keep the welcome message under 600 characters"),
  brand_color: hex("The main colour"),
  accent_color: hex("The accent colour"),
  contact_email: z.string().trim().max(254).optional().refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid contact email").transform((v) => v || null),
  contact_whatsapp: optPhone,
  website_url: optUrl("website"),
  facebook_url: optUrl("Facebook"),
  youtube_url: optUrl("YouTube"),
  instagram_url: optUrl("Instagram"),
  city: optText(80, "Keep the city under 80 characters"),
  country: z.string().trim().toUpperCase().optional().refine((v) => !v || /^[A-Z]{2}$/.test(v), "Choose a country").transform((v) => v || null),
  admissions_open: checkbox,
  hide_platform_brand: checkbox,
});

export const academyDetailsSchema = z.object({
  name: z.string().trim().min(2, "Enter the academy name").max(120, "Keep the name under 120 characters"),
  description: optText(2000, "Keep the description under 2000 characters"),
});

export const admissionApplySchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(120, "Keep the name under 120 characters"),
  phone: phone("Enter a phone or WhatsApp number the academy can reach you on, such as 0300 1234567"),
  message: optText(1000, "Keep the message under 1000 characters"),
  course_id: z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid("Choose a course").nullable()),
});

export const joinSchema = z.object({ phone: optPhone });

export const admissionDecisionSchema = z.object({
  decision: z.enum(["contacted", "approved", "rejected"], { error: "Choose what to do with this application" }),
  note: optText(500, "Keep the note under 500 characters"),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2, "Enter a title").max(140, "Keep the title under 140 characters"),
  body: z.string().trim().min(2, "Write the announcement").max(3000, "Keep it under 3000 characters"),
  course_id: z.preprocess((v) => (v === "" || v == null || v === "all" ? null : v), z.uuid("Choose who it is for").nullable()),
  pinned: checkbox,
  send_email: checkbox,
});

export const courseTermsSchema = z.object({
  enrollment_mode: z.enum(["open", "admission"], { error: "Choose how students join" }),
  fee_rupees: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number({ error: "Enter the fee as a number" }).min(0, "The fee cannot be negative").max(10_000_000, "That fee is too large")),
  fee_period: z.enum(["one_time", "monthly"], { error: "Choose one-time or monthly" }),
  seats: optInt(1, 100_000),
  starts_on: z.string().trim().optional().refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a start date").transform((v) => v || null),
}).refine((v) => v.fee_rupees === 0 || v.enrollment_mode === "admission", { message: "A course with a fee must be joined by admission", path: ["enrollment_mode"] });

export const invoicePaymentSchema = z.object({
  method: z.string().trim().min(2, "Choose how you paid").max(40),
  reference: z.string().trim().min(4, "Enter the transaction ID from your receipt").max(80, "Keep the transaction ID under 80 characters"),
  note: optText(500, "Keep the note under 500 characters"),
});

export const planEditSchema = z.object({
  name: z.string().trim().min(2, "Enter a plan name").max(80),
  description: optText(500, "Keep the description under 500 characters"),
  price_rupees: z.preprocess((v) => Number(v), z.number({ error: "Enter the monthly price" }).min(0, "The price cannot be negative").max(10_000_000)),
  max_courses: optInt(1, 100_000),
  max_teachers: optInt(1, 100_000),
  max_students: optInt(1, 10_000_000),
  white_label: checkbox,
  custom_domain: checkbox,
  parent_view: checkbox,
  storage_mb: z.preprocess((v) => (v === "" || v == null ? 1024 : Number(v)), z.number({ error: "Enter the storage in MB, for example 1024" }).int("Enter a whole number of MB").min(0, "Storage cannot be negative").max(10_000_000, "That is more than the system can count")),
  is_active: checkbox,
  trial_days: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().int().min(0).max(90)),
});

export const extendSchema = z.object({
  days: z.preprocess((v) => Number(v), z.number({ error: "Enter the number of days" }).int().min(1, "Choose 1 to 730 days").max(730, "Choose 1 to 730 days")),
  note: optText(200, "Keep the note under 200 characters"),
});

/**
 * "Add academy" on the platform admin (migration 49, admin_create_academy). The owner must already have an account: the database looks
 * the person up by email and says so in plain words when there is none.
 */
export const addPartnerAcademySchema = z.object({
  name: z.string().trim().min(2, "Enter the academy name").max(120, "Keep the name under 120 characters"),
  slug: z.string().trim().toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, "The web address needs 3 to 40 lowercase letters, numbers or hyphens")
    .refine((s) => !RESERVED_SLUGS.includes(s), "That web address is reserved"),
  owner_email: z.string().trim().toLowerCase().max(254, "That email address is too long").email("Enter the owner's email address"),
});

/** How a student's membership status reads on the academy dashboard. */
export const STUDENT_STATUS_LABEL: Record<string, string> = { active: "Active", suspended: "Suspended", removed: "Removed", pending: "Pending" };

// ---- The registration form (sign-up page and "Register an academy" for someone already signed in) ----
// These messages are shown on translated pages, so they go through msg() and have Urdu and Arabic entries (messages/academy-signup.ts).

export const requiredChoice = (list: readonly Option[], message: string) =>
  z.string({ error: message }).trim().refine((v) => list.some((o) => o[0] === v), message);
export const optionalChoice = (list: readonly Option[]) =>
  z.string().trim().optional().transform((v) => v || null).refine((v) => v === null || list.some((o) => o[0] === v), msg("Choose one of the options shown"));
/** Tick-boxes arrive as repeated form values: none, one (a string) or several. */
const toList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
export const manyChoices = (list: readonly Option[]) => z.preprocess(toList, z.array(z.enum(valuesOf(list), { error: msg("Choose one of the options shown") })));
const requiredMany = (list: readonly Option[], message: string) =>
  z.preprocess(toList, z.array(z.enum(valuesOf(list), { error: msg("Choose one of the options shown") })).min(1, message));
export const unique = <T>(a: T[]) => [...new Set(a)];

const registrationAnswers = {
  academy_name: z.string().trim().min(2, msg("Enter the academy name")).max(120, msg("Check the academy details and try again.")),
  slug: z.string().trim().toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, msg("The web address needs 3 to 40 lowercase letters, numbers or hyphens"))
    .refine((s) => !RESERVED_SLUGS.includes(s), msg("That web address is reserved")),
  academy_type: requiredChoice(ACADEMY_TYPES, msg("Choose what kind of academy this is")),
  subjects: requiredMany(SUBJECT_OPTIONS, msg("Choose at least one subject you teach")).transform(unique),
  description: z.string().trim().max(300, msg("Keep the description under 300 characters")).optional().transform((v) => v || null),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, msg("Choose your country")),
  city: z.string().trim().min(2, msg("Enter your city")).max(80, msg("Check the academy details and try again.")),
  board: requiredChoice(BOARDS, msg("Choose your board or tradition")),
  established_year: z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number({ error: msg("Enter a year such as 2012") }).int(msg("Enter a year such as 2012")).min(ESTABLISHED_MIN, msg("Enter a year such as 2012"))
      .refine((y) => y <= new Date().getFullYear(), msg("Enter a year such as 2012")).nullable()),
  audience: manyChoices(AUDIENCES).transform(unique),
  teaching_modes: manyChoices(TEACHING_MODES).transform(unique),
  languages: manyChoices(TEACHING_LANGUAGES).transform(unique),
  student_range: optionalChoice(STUDENT_RANGES),
  teacher_range: optionalChoice(TEACHER_RANGES),
  website_url: z.string().trim().max(300, msg("Keep the link under 300 characters")).optional()
    .refine((v) => !v || /^https?:\/\/[^\s]+$/.test(v), msg("Start the link with https:// or http://")).transform((v) => v || null),
  whatsapp: z.string().trim().regex(PHONE, msg("Enter a WhatsApp number such as 0300 1234567")),
  owner_role: optionalChoice(OWNER_ROLES),
  referral_source: optionalChoice(REFERRAL_SOURCES),
  show_whatsapp: checkbox,
  show_email: checkbox,
  terms: checkbox.refine((v) => v === true, msg("Tick the box to confirm you are authorised to register this academy")),
};

/** The public "register your academy" form: the owner's account and the academy in one step. */
export const signupAcademySchema = z.object({
  ...registrationAnswers,
  full_name: z.string().trim().min(2, msg("Enter your full name")).max(100, msg("Check the academy details and try again.")),
  email: z.string().trim().toLowerCase().email(msg("Enter a valid email address")).max(254, msg("Enter a valid email address")),
  password: z.string().min(10, msg("Use at least 10 characters")).max(72, msg("Use at most 72 characters")),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });

/** The same questions for someone who is already signed in and is registering another academy. */
export const registerAcademyFormSchema = z.object(registrationAnswers);

/** The repeated tick-box fields, which a plain Object.fromEntries(formData) would reduce to one value each. */
const MULTI_FIELDS = ["subjects", "audience", "teaching_modes", "languages"] as const;
export function answersFromForm(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = Object.fromEntries(fd);
  for (const k of MULTI_FIELDS) out[k] = fd.getAll(k).map(String);
  return out;
}

/** The teaching profile an academy can edit later under Settings. Same lists as registration, but nothing here is compulsory. */
export const teachingProfileSchema = z.object({
  academy_type: optionalChoice(ACADEMY_TYPES),
  subjects: manyChoices(SUBJECT_OPTIONS).transform(unique),
  board: optionalChoice(BOARDS),
  established_year: registrationAnswers.established_year,
  audience: manyChoices(AUDIENCES).transform(unique),
  teaching_modes: manyChoices(TEACHING_MODES).transform(unique),
  languages: manyChoices(TEACHING_LANGUAGES).transform(unique),
  student_range: optionalChoice(STUDENT_RANGES),
  teacher_range: optionalChoice(TEACHER_RANGES),
});

type Answers = z.infer<z.ZodObject<typeof registrationAnswers>>;

/** What waits in the account's metadata until the owner confirms their email and the academy can be created. */
export const pendingNote = (d: Answers, now: Date = new Date()) => ({
  name: d.academy_name, slug: d.slug, whatsapp: d.whatsapp, country: d.country, city: d.city, description: d.description, link: d.website_url,
  show_whatsapp: d.show_whatsapp, show_email: d.show_email, terms_accepted_at: now.toISOString(),
  academy_type: d.academy_type, subjects: d.subjects, board: d.board, audience: d.audience, teaching_modes: d.teaching_modes, languages: d.languages,
  established_year: d.established_year, student_range: d.student_range, teacher_range: d.teacher_range, owner_role: d.owner_role, referral_source: d.referral_source,
});

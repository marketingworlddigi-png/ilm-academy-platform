import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { isDialCountry, toE164 } from "./countries";

// Quick admission: one short form that makes the account and sends the person into a course in the same step.
// It reuses the existing database functions (enroll_in_course for an open course, submit_admission for one the academy admits by hand),
// so nothing here is a new way in: the same limits, checks and academy decisions apply.

/** Kept on the application so the academy can see how it arrived. Stored as written, it is not shown in a translated language. */
export const QUICK_MESSAGE = "Applied through Quick admission.";

/**
 * The WhatsApp number as one international number. A number typed with + (or 00) is taken as it is, so a Pakistani living in the
 * Emirates can type +971 50 123 4567 whatever country they chose. Any other number is read as a number in the chosen country, with
 * spaces, dashes and a leading 0 forgiven. Returns null when the result cannot be a real number.
 */
export function quickPhone(country: string, input: string): string | null {
  const s = input.trim();
  if (/^(\+|00)/.test(s)) {
    const digits = s.replace(/[^0-9]/g, "").replace(/^00/, "");
    return /^[1-9][0-9]{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  return toE164(country, s);
}

const PHONE_HELP = msg("Enter a valid WhatsApp number, for example 0300 1234567");

const fields = {
  course_id: z.uuid(msg("Choose a course")),
  full_name: z.string(msg("Enter your full name")).trim().min(2, msg("Enter your full name")).max(100, msg("Keep your name under 100 characters")),
  gender: z.enum(["male", "female"], msg("Choose your gender")),
  country: z.string(msg("Choose your country")).trim().toUpperCase().refine(isDialCountry, msg("Choose your country")),
  phone: z.string(msg("Enter your WhatsApp number")).trim().min(1, msg("Enter your WhatsApp number")).max(24, msg("That number is too long")),
};
const accountFields = {
  email: z.email(msg("Enter a valid email address")),
  password: z.string(msg("Use at least 10 characters")).min(10, msg("Use at least 10 characters")).max(72, msg("Use at most 72 characters")),
};

/** Someone already signed in: the course and the details the academy needs. */
export const quickDetailsSchema = z.object(fields).transform((v, ctx) => {
  const phone = quickPhone(v.country, v.phone);
  if (!phone) { ctx.addIssue({ code: "custom", message: PHONE_HELP, path: ["phone"] }); return z.NEVER; }
  return { ...v, phone };
});

/** Someone new: the same, plus the email and password of the account made for them. */
export const quickSignupSchema = z.object({ ...fields, ...accountFields }).transform((v, ctx) => {
  const phone = quickPhone(v.country, v.phone);
  if (!phone) { ctx.addIssue({ code: "custom", message: PHONE_HELP, path: ["phone"] }); return z.NEVER; }
  return { ...v, phone };
});

/** What waits in the new account's metadata until the email is confirmed and the person signs in (the database still checks everything). */
export const quickNoteSchema = z.object({
  course_id: z.uuid(),
  full_name: z.string().trim().min(2).max(100),
  gender: z.enum(["male", "female"]),
  country: z.string().refine(isDialCountry),
  phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/),
});
export type QuickNote = z.infer<typeof quickNoteSchema>;

export function readQuickNote(meta: Record<string, unknown> | null | undefined): QuickNote | null {
  const parsed = quickNoteSchema.safeParse(meta?.pending_admission);
  return parsed.success ? parsed.data : null;
}

export const noteOf = (v: { course_id: string; full_name: string; gender: "male" | "female"; country: string; phone: string }): QuickNote =>
  ({ course_id: v.course_id, full_name: v.full_name, gender: v.gender, country: v.country, phone: v.phone });

/** The extra answers sent with an application: only the two the form asked for. */
export const quickDetails = (n: QuickNote) => ({ gender: n.gender, country: n.country });

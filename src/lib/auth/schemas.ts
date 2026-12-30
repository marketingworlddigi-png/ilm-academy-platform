import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { COUNTRY_CODES, GENDER_VALUES, LEVEL_VALUES } from "@/lib/auth/registration";
import {
  AGE_GROUPS, AVAILABILITY, CITY_MAX, CITY_MIN, EDUCATION_LEVELS, INTEREST_OPTIONS, ISLAMIC_EDUCATION, OCCUPATIONS, STUDENT_REFERRALS,
  STUDY_GOALS, STUDY_LANGUAGE_OPTIONS, STUDY_MODE_OPTIONS,
} from "@/lib/auth/student-profile";
import { manyChoices, optionalChoice, requiredChoice, unique } from "@/modules/academy-platform/schemas";

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, msg("Enter your full name")).max(100),
    email: z.email(msg("Enter a valid email address")),
    gender: z.enum(GENDER_VALUES, msg("Choose your gender")),
    // Required: the WhatsApp number. Digits with an optional leading + and common separators; 7 to 15 digits as in E.164.
    phone: z.string(msg("Enter your WhatsApp number")).trim().min(1, msg("Enter your WhatsApp number")).max(24, msg("Enter a valid phone number"))
      .refine((v) => /^\+?[0-9 ()-]+$/.test(v) && v.replace(/\D/g, "").length >= 7 && v.replace(/\D/g, "").length <= 15, msg("Enter a valid phone number")),
    country: z.enum(COUNTRY_CODES, msg("Choose your country")),
    level: z.enum(LEVEL_VALUES, msg("Choose where you are in the course")),
    password: z.string().min(10, msg("Use at least 10 characters")).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });
/**
 * The short registration a person uses when they arrive from a team invitation: name, email and password. Nothing about studying, because
 * they are joining to teach or to help run the academy. The messages are the ones the student form already uses.
 */
export const inviteSignupSchema = z
  .object({
    fullName: z.string().trim().min(2, msg("Enter your full name")).max(100),
    email: z.email(msg("Enter a valid email address")),
    password: z.string().min(10, msg("Use at least 10 characters")).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });
/**
 * The "Your background" answers on the sign-up form and My account (migration 29). Five are compulsory: highest education, what the
 * student does now, Islamic education so far, age group and city. The rest (goal, subjects, how and when they learn, language, how they
 * heard of us) are optional: a blank choice is null, a blank tick-box list is empty, and anything not on the lists is refused.
 */
export const studentProfileSchema = z.object({
  education_level: requiredChoice(EDUCATION_LEVELS, msg("Choose your highest education completed")),
  occupation: requiredChoice(OCCUPATIONS, msg("Choose what best describes you now")),
  islamic_education: requiredChoice(ISLAMIC_EDUCATION, msg("Choose your Islamic education so far")),
  study_goal: optionalChoice(STUDY_GOALS),
  interests: manyChoices(INTEREST_OPTIONS).transform(unique),
  study_modes: manyChoices(STUDY_MODE_OPTIONS).transform(unique),
  study_languages: manyChoices(STUDY_LANGUAGE_OPTIONS).transform(unique),
  availability: manyChoices(AVAILABILITY).transform(unique),
  age_group: requiredChoice(AGE_GROUPS, msg("Choose your age group")),
  city: z.string(msg("Enter your city")).trim().min(CITY_MIN, msg("Enter your city")).max(CITY_MAX, msg("Enter your city")),
  referral_source: optionalChoice(STUDENT_REFERRALS),
});

/** The repeated tick-box fields, which a plain Object.fromEntries(formData) would reduce to one value each. */
const STUDENT_MULTI = ["interests", "study_modes", "study_languages", "availability"] as const;
export function studentAnswersFromForm(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = Object.fromEntries(fd);
  for (const k of STUDENT_MULTI) out[k] = fd.getAll(k).map(String);
  return out;
}

export const loginSchema = z.object({ email: z.email(), password: z.string().min(1).max(72) });

export const forgotSchema = z.object({ email: z.email(msg("Enter a valid email address")) });
export const resetSchema = z
  .object({
    password: z.string().min(10, msg("Use at least 10 characters")).max(72, msg("Use at most 72 characters")),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });

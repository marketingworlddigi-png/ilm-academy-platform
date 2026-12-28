import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { isDialCountry, toE164 } from "./countries";

// What the guided application asks for. Mirrors clean_admission_details in migration 26; the database re-checks everything.
// The labels are marked with msg() so they are translated where they are shown.

export const LANGUAGES = [
  ["urdu", msg("Urdu")], ["english", msg("English")], ["arabic", msg("Arabic")], ["hindi", msg("Hindi")],
  ["bangla", msg("Bangla")], ["pashto", msg("Pashto")], ["sindhi", msg("Sindhi")], ["punjabi", msg("Punjabi")],
] as const;

export const DAYS = [
  ["monday", msg("Monday")], ["tuesday", msg("Tuesday")], ["wednesday", msg("Wednesday")], ["thursday", msg("Thursday")],
  ["friday", msg("Friday")], ["saturday", msg("Saturday")], ["sunday", msg("Sunday")],
] as const;

/** Half-hour slots from 06:00 to 23:30, plus the small hours for students in other time zones. */
export const TIME_SLOTS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

export const FEE_CHOICES = [
  ["agree", msg("I agree to the fee")],
  ["group_class", msg("I would like a group class, if it costs less")],
  ["discuss", msg("I would like to talk about the fee first")],
] as const;

export const GENDER_CHOICES = [["male", msg("Male")], ["female", msg("Female")]] as const;

const text = (max: number, tooLong: string) => z.string().trim().max(max, tooLong).optional().transform((v) => v || null);

export const applicationSchema = z.object({
  academy_id: z.uuid("Choose an academy"),
  course_id: z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid("Choose a course").nullable()),
  first_name: z.string().trim().min(1, "Enter the student's first name").max(60, "Keep the first name under 60 characters"),
  last_name: z.string().trim().min(1, "Enter the student's last name").max(60, "Keep the last name under 60 characters"),
  father_name: text(120, "Keep the father's name under 120 characters"),
  gender: z.enum(["male", "female"], { error: "Choose male or female" }),
  date_of_birth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date of birth")
    .refine((v) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.getTime() <= Date.now() && d.getUTCFullYear() >= 1900; }, "Enter a real date of birth"),
  country: z.string().trim().toUpperCase().refine(isDialCountry, "Choose the country"),
  city: z.string().trim().min(2, "Enter the city").max(80, "Keep the city under 80 characters"),
  phone_country: z.string().trim().toUpperCase().refine(isDialCountry, "Choose the country code of the WhatsApp number"),
  phone_national: z.string().trim().max(24, "That number is too long"),
  language: z.enum(LANGUAGES.map((l) => l[0]) as [string, ...string[]], { error: "Choose a teaching language" }),
  class_days: z.array(z.enum(DAYS.map((d) => d[0]) as [string, ...string[]])).min(1, "Choose at least one class day").max(7),
  preferred_time: z.string().trim().refine((v) => TIME_SLOTS.includes(v), "Choose a class time"),
  profession: text(80, "Keep the profession under 80 characters"),
  fee_choice: z.enum(FEE_CHOICES.map((f) => f[0]) as [string, ...string[]], { error: "Choose one of the fee options" }),
  message: text(1000, "Keep the message under 1000 characters"),
}).transform((v, ctx) => {
  const phone = toE164(v.phone_country, v.phone_national);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Enter the WhatsApp number without the country code, for example 300 1234567", path: ["phone_national"] });
    return z.NEVER;
  }
  return { ...v, phone, full_name: `${v.first_name} ${v.last_name}`.trim() };
});

export const verifyPhoneSchema = z.object({
  phone_country: z.string().trim().toUpperCase().refine(isDialCountry, "Choose the country code"),
  phone_national: z.string().trim().max(24, "That number is too long"),
}).transform((v, ctx) => {
  const phone = toE164(v.phone_country, v.phone_national);
  if (!phone) { ctx.addIssue({ code: "custom", message: "Enter the WhatsApp number without the country code, for example 300 1234567", path: ["phone_national"] }); return z.NEVER; }
  return { phone };
});

export const codeSchema = z.string().trim().regex(/^[0-9]{6}$/, "Enter the 6-digit code");

/** What the database function stores; the form's own field names are mapped to it here. */
export function detailsOf(v: z.infer<typeof applicationSchema>) {
  return {
    father_name: v.father_name, gender: v.gender, date_of_birth: v.date_of_birth, country: v.country, city: v.city, language: v.language,
    class_days: v.class_days, preferred_time: v.preferred_time, profession: v.profession, fee_choice: v.fee_choice,
  };
}

export function admissionErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  switch (error?.code) {
    case "28000": return msg("Sign in to continue.");
    case "22023": case "55000": case "53400": return error.message ?? msg("Check the form and try again.");
    case "23505": return error.message ?? msg("You have already applied. The academy will contact you.");
    case "P0002": return msg("That course is not available.");
    case "42501": return error.message ?? msg("You are not allowed to do that.");
    default: return msg("Something went wrong. Please try again.");
  }
}

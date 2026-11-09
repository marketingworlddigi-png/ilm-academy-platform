import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { COUNTRY_CODES, LEVEL_VALUES } from "@/lib/auth/registration";

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, msg("Enter your full name")).max(100),
    email: z.email(msg("Enter a valid email address")),
    // Optional. Digits with an optional leading + and common separators; 7 to 15 digits as in E.164.
    phone: z.string().trim().max(24).optional().transform((v) => v || undefined)
      .refine((v) => v === undefined || (/^\+?[0-9 ()-]+$/.test(v) && v.replace(/\D/g, "").length >= 7 && v.replace(/\D/g, "").length <= 15), msg("Enter a valid phone number")),
    country: z.enum(COUNTRY_CODES, msg("Choose your country")),
    level: z.enum(LEVEL_VALUES, msg("Choose where you are in the course")),
    password: z.string().min(10, msg("Use at least 10 characters")).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });
export const loginSchema = z.object({ email: z.email(), password: z.string().min(1).max(72) });

export const forgotSchema = z.object({ email: z.email(msg("Enter a valid email address")) });
export const resetSchema = z
  .object({
    password: z.string().min(10, msg("Use at least 10 characters")).max(72, msg("Use at most 72 characters")),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });

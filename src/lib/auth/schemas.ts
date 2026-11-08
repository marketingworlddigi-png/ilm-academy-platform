import { z } from "zod";
import { msg } from "@/lib/i18n/format";

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, msg("Enter your full name")).max(100),
  email: z.email(msg("Enter a valid email address")),
  password: z.string().min(10, msg("Use at least 10 characters")).max(72),
});
export const loginSchema = z.object({ email: z.email(), password: z.string().min(1).max(72) });

export const forgotSchema = z.object({ email: z.email(msg("Enter a valid email address")) });
export const resetSchema = z
  .object({
    password: z.string().min(10, msg("Use at least 10 characters")).max(72, msg("Use at most 72 characters")),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: msg("The two passwords do not match"), path: ["confirm"] });

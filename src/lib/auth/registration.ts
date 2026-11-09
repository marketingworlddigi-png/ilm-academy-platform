// Options offered on the student registration form. The values are stored in the user's auth metadata, so they are
// fixed lists (validated on the server) rather than free text.
import { msg } from "@/lib/i18n/format";

export const COUNTRIES = [
  ["PK", msg("Pakistan")], ["IN", msg("India")], ["BD", msg("Bangladesh")], ["GB", msg("United Kingdom")], ["US", msg("United States")],
  ["CA", msg("Canada")], ["AE", msg("United Arab Emirates")], ["SA", msg("Saudi Arabia")], ["ZZ", msg("Another country")],
] as const;
export const COUNTRY_CODES = COUNTRIES.map((c) => c[0]) as unknown as readonly [string, ...string[]];

/** `new` and `unsure` sit beside the four stages of the course; the stage values are I to IV. */
export const LEVEL_VALUES = ["new", "I", "II", "III", "IV", "unsure"] as const;
export const NEW_LEVEL_LABEL = msg("I am new to the Darse Nizami");
export const UNSURE_LEVEL_LABEL = msg("I am not sure yet");

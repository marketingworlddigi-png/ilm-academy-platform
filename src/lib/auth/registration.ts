// Options offered on the student registration form. The values are stored in the user's auth metadata, so they are
// fixed lists (validated on the server) rather than free text.
import { msg } from "@/lib/i18n/format";

export const COUNTRIES = [
  ["PK", msg("Pakistan")], ["IN", msg("India")], ["BD", msg("Bangladesh")], ["GB", msg("United Kingdom")], ["US", msg("United States")],
  ["CA", msg("Canada")], ["AE", msg("United Arab Emirates")], ["SA", msg("Saudi Arabia")],
  // Every country whose own currency an academy can bill in (see modules/academy-platform/currency.ts). The rest choose "Another country" and are billed in US dollars.
  ["AU", msg("Australia")], ["NZ", msg("New Zealand")], ["IE", msg("Ireland")], ["DE", msg("Germany")], ["FR", msg("France")],
  ["NL", msg("Netherlands")], ["BE", msg("Belgium")], ["ES", msg("Spain")], ["IT", msg("Italy")], ["SE", msg("Sweden")],
  ["NO", msg("Norway")], ["DK", msg("Denmark")], ["CH", msg("Switzerland")], ["AT", msg("Austria")], ["PT", msg("Portugal")],
  ["FI", msg("Finland")], ["GR", msg("Greece")], ["PL", msg("Poland")], ["CZ", msg("Czechia")], ["HU", msg("Hungary")],
  ["RO", msg("Romania")], ["BG", msg("Bulgaria")], ["LU", msg("Luxembourg")], ["MT", msg("Malta")], ["QA", msg("Qatar")], ["MY", msg("Malaysia")],
  ["SG", msg("Singapore")], ["ZA", msg("South Africa")], ["TR", msg("Turkiye")], ["EG", msg("Egypt")], ["NG", msg("Nigeria")],
  ["ZZ", msg("Another country")],
] as const;
export const COUNTRY_CODES = COUNTRIES.map((c) => c[0]) as unknown as readonly [string, ...string[]];

/** Asked at registration so the platform can see who has joined. Stored on the profile; the values are fixed. */
export const GENDERS = [["male", msg("Male")], ["female", msg("Female")]] as const;
export const GENDER_VALUES = ["male", "female"] as const;

/** `new` and `unsure` sit beside the four stages of the course; the stage values are I to IV. */
export const LEVEL_VALUES = ["new", "I", "II", "III", "IV", "unsure"] as const;
export const NEW_LEVEL_LABEL = msg("I am new to the Darse Nizami");
export const UNSURE_LEVEL_LABEL = msg("I am not sure yet");

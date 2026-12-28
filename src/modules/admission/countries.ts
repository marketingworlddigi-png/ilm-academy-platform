// Countries offered in the smart-admission wizard: ISO code, English name (fallback) and the dialling code.
// Names are shown in the reader's language through Intl.DisplayNames, so no translation table is needed.
import type { Locale } from "@/lib/i18n/config";

export const DIAL_COUNTRIES: ReadonlyArray<readonly [iso: string, name: string, dial: string]> = [
  ["PK", "Pakistan", "92"], ["IN", "India", "91"], ["BD", "Bangladesh", "880"], ["AF", "Afghanistan", "93"],
  ["GB", "United Kingdom", "44"], ["US", "United States", "1"], ["CA", "Canada", "1"],
  ["AE", "United Arab Emirates", "971"], ["SA", "Saudi Arabia", "966"], ["QA", "Qatar", "974"], ["KW", "Kuwait", "965"],
  ["OM", "Oman", "968"], ["BH", "Bahrain", "973"], ["TR", "Turkey", "90"], ["EG", "Egypt", "20"],
  ["MY", "Malaysia", "60"], ["ID", "Indonesia", "62"], ["AU", "Australia", "61"], ["ZA", "South Africa", "27"], ["DE", "Germany", "49"],
];

const BY_ISO = new Map(DIAL_COUNTRIES.map((c) => [c[0], c] as const));
export const isDialCountry = (iso: string) => BY_ISO.has(iso);
export const dialOf = (iso: string) => BY_ISO.get(iso)?.[2] ?? null;

const REGION_LOCALE: Record<Locale, string> = { "en-pk": "en", "ur-pk": "ur", ar: "ar" };

export function regionName(iso: string, locale: Locale): string {
  const fallback = BY_ISO.get(iso)?.[1] ?? iso;
  try { return new Intl.DisplayNames([REGION_LOCALE[locale]], { type: "region" }).of(iso) ?? fallback; } catch { return fallback; }
}

/**
 * "0300 1234567" in Pakistan becomes +923001234567. Spaces, dashes and brackets are dropped and a leading 0 is removed,
 * so people never have to follow a "do not include 0" rule. Returns null when the result cannot be a real number.
 */
export function toE164(iso: string, national: string): string | null {
  const dial = dialOf(iso);
  if (!dial) return null;
  let digits = national.replace(/[^0-9]/g, "");
  if (national.trim().startsWith("+")) digits = digits.startsWith(dial) ? digits.slice(dial.length) : digits;
  else if (digits.startsWith("00" + dial)) digits = digits.slice(2 + dial.length);
  digits = digits.replace(/^0+/, "");
  const full = dial + digits;
  return /^[1-9][0-9]{7,14}$/.test(full) && digits.length >= 6 ? `+${full}` : null;
}

/** +92 300 1234567 for display. */
export function showPhone(e164: string): string {
  const dial = DIAL_COUNTRIES.map((c) => c[2]).sort((a, b) => b.length - a.length).find((d) => e164.startsWith("+" + d));
  return dial ? `+${dial} ${e164.slice(dial.length + 1)}` : e164;
}

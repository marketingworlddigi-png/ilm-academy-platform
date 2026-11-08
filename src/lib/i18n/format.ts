import type { Locale } from "./config";

// Kept apart from t.ts so client components can format dates without pulling the translation dictionary into the browser bundle.

/** BCP 47 tag used for Intl formatting. Western digits are kept for Urdu and Arabic, as most Pakistani and Arabic sites do. */
export const intlTag = (l: Locale) => (l === "ur-pk" ? "ur-PK-u-nu-latn" : l === "ar" ? "ar-u-nu-latn" : "en-GB");

export function fmtDate(locale: Locale, value: string | Date, style: "short" | "long" = "short", timeZone?: string) {
  return new Date(value).toLocaleDateString(intlTag(locale), { day: "numeric", month: style, year: "numeric", ...(timeZone ? { timeZone } : {}) });
}

/** Identity function that lets the test extractor see strings kept in module-level constants. */
export const msg = <S extends string>(s: S): S => s;

export type Vars = Record<string, string | number>;
export const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);

/** A translate function for client components: the server passes only the strings they need. */
export type Translate = (en: string, vars?: Vars) => string;
export const translator = (table: Record<string, string>): Translate => (en, vars) => fill(table[en] ?? en, vars);

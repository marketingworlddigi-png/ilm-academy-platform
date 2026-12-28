import { isAcademyMode } from "@/lib/site-mode";

export const locales = ["en-pk", "ur-pk", "ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en-pk";
export const rtlLocales: readonly Locale[] = ["ur-pk", "ar"];

export const isLocale = (v: string): v is Locale => (locales as readonly string[]).includes(v);
export const dirOf = (l: Locale): "rtl" | "ltr" => (rtlLocales.includes(l) ? "rtl" : "ltr");
/** The language tag of a page. The academy site speaks English to the West, so its English pages are plain "en", not "en-PK". */
export const htmlLangOf = (l: Locale): string => (l === "en-pk" ? (isAcademyMode() ? "en" : "en-PK") : l === "ur-pk" ? "ur-PK" : "ar");
/**
 * The path as it is in the app's folders: always locale-prefixed. Use it for cache revalidation, never for a link.
 */
export const routePath = (l: Locale, p = "/") => `/${l}${p === "/" ? "" : p}`;
/**
 * Public internal path. In platform mode every path is locale-prefixed. In academy mode the English pages live at the site root
 * ("/courses", not "/en-pk/courses") because an address ending in a Pakistani locale is the wrong signal for a Western audience;
 * the middleware maps those addresses back to the locale folders. Other languages keep their prefix.
 */
export const href = (l: Locale, p = "/") => {
  if (isAcademyMode() && l === defaultLocale) return p === "/" || p === "" ? "/" : p;
  return routePath(l, p);
};

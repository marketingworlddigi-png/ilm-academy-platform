import type { Locale } from "./config";
import type { Entry } from "./messages";

/**
 * An empty stand-in for the Urdu and Arabic dictionary. next.config.ts swaps it in for "@/lib/i18n/messages" only when the build is
 * started with DROP_TRANSLATIONS=1 (the Cloudflare build). The academy site serves English only (Urdu and Arabic addresses redirect to
 * the English page, see OTHER_LANGUAGES_SHOWN in lib/site-routes.ts), and getT() already falls back to the English sentence when a
 * table has no entry, so nothing changes on the page; the Worker simply no longer carries about 365 KB of text it can never show.
 * A build meant to show Urdu or Arabic (platform mode) must NOT set DROP_TRANSLATIONS.
 */
export const ALL_ENTRIES: readonly Entry[] = [];
export const MESSAGES: Record<Exclude<Locale, "en-pk">, Record<string, string>> = { "ur-pk": {}, ar: {} };

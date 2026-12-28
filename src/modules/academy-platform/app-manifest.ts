import { z } from "zod";
import { dirOf, href, htmlLangOf, type Locale } from "@/lib/i18n/config";

// The installable app of one academy. Every academy shares this site's address, so the manifest carries an id of its own (the academy's
// page) and the browser treats each academy as a separate app, named and coloured like the academy, not like the platform.

export type AppAcademy = {
  slug: string;
  name: string;
  /** The name under the home-screen icon, chosen by the academy (2 to 14 characters). */
  app_short_name?: string | null;
  tagline?: string | null;
  brand_color?: string | null;
  logo_url?: string | null;
};

export type AppManifest = {
  id: string; name: string; short_name: string; description: string; start_url: string; scope: string;
  display: "standalone"; lang: string; dir: "rtl" | "ltr"; background_color: string; theme_color: string;
  icons: { src: string; sizes: string; type?: string; purpose: "any" }[];
};

export const APP_NAME_MIN = 2;
export const APP_NAME_MAX = 14;

/** Settings form: empty means "work it out from the academy name". */
export const appShortNameSchema = z.string().trim()
  .refine((v) => v === "" || (v.length >= APP_NAME_MIN && v.length <= APP_NAME_MAX), `The app name needs ${APP_NAME_MIN} to ${APP_NAME_MAX} characters`)
  .transform((v) => v || null);

const FALLBACK_BACKGROUND = "#fbf3e8";
const FALLBACK_THEME = "#08323f";
const PLATFORM_ICON = "/logo.png";

/** A home screen shows about a dozen characters: the whole name when it fits, else its first word, else a cut of it. */
export function shortNameFrom(name: string): string {
  const n = name.replace(/\s+/g, " ").trim();
  if (n.length <= 12) return n;
  const first = n.split(" ")[0] ?? n;
  if (first.length >= APP_NAME_MIN && first.length <= 12) return first;
  return n.slice(0, 12).trim();
}

const hexOr = (v: string | null | undefined, fallback: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback);

const ICON_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** The logo is used as the icon only when it is a plain https link; anything else falls back to the platform icon. */
function iconFor(logo: string | null | undefined): AppManifest["icons"] {
  if (logo && /^https:\/\/[^\s]+$/.test(logo)) {
    let ext = "";
    try { ext = new URL(logo).pathname.split(".").pop()?.toLowerCase() ?? ""; } catch { return [{ src: PLATFORM_ICON, sizes: "512x512", type: "image/png", purpose: "any" }]; }
    return [{ src: logo, sizes: "192x192 512x512", ...(ICON_TYPES[ext] ? { type: ICON_TYPES[ext] } : {}), purpose: "any" }];
  }
  return [{ src: PLATFORM_ICON, sizes: "512x512", type: "image/png", purpose: "any" }];
}

export function buildAppManifest(a: AppAcademy, locale: Locale): AppManifest {
  const name = a.name.replace(/\s+/g, " ").trim().slice(0, 45);
  const start = href(locale, `/a/${a.slug}`);
  return {
    id: start,
    name,
    short_name: (a.app_short_name && a.app_short_name.trim()) || shortNameFrom(name),
    description: (a.tagline && a.tagline.trim().slice(0, 140)) || name,
    start_url: start,
    scope: "/",
    display: "standalone",
    lang: htmlLangOf(locale),
    dir: dirOf(locale),
    background_color: FALLBACK_BACKGROUND,
    theme_color: hexOr(a.brand_color, FALLBACK_THEME),
    icons: iconFor(a.logo_url),
  };
}

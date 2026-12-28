/**
 * Which site this deployment is.
 *
 * "academy" (the default): one online Qur'an and Islamic-studies academy for families in the USA, UK, Canada, Australia, Europe and the rest of the
 * West. The platform parts (library, books, other academies' pages, plans, academy sign-up and so on) are hidden: those addresses
 * answer "not found", they are not linked anywhere and they are not in the sitemap.
 *
 * "platform": the full marketplace as it was before. Nothing is deleted, only switched off, so setting
 * NEXT_PUBLIC_SITE_MODE=platform brings every page back for preview. Even then the pages are marked noindex unless
 * ALLOW_PLATFORM_INDEXING=1 is set on purpose (see platformIndexingAllowed). That flag stays unset until the owner says so.
 *
 * Both values are read at call time, not at import time, so tests can change them.
 */
export type SiteMode = "academy" | "platform";

export const siteMode = (): SiteMode => (process.env.NEXT_PUBLIC_SITE_MODE === "platform" ? "platform" : "academy");
export const isAcademyMode = (): boolean => siteMode() === "academy";

/** Only the owner turns this on, and only for the platform sections. */
export const platformIndexingAllowed = (): boolean => process.env.ALLOW_PLATFORM_INDEXING === "1";

/** True when NEXT_PUBLIC_SITE_URL is a real public address, not unset and not a local or private one. */
export function hasRealSiteUrl(): boolean {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return false;
  try {
    const { hostname, protocol } = new URL(raw);
    if (protocol !== "https:" && protocol !== "http:") return false;
    return !/^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|\[?::1)/i.test(hostname) && hostname.includes(".") && !hostname.endsWith(".local");
  } catch { return false; }
}

/**
 * The launch switch for the academy's own pages. Until the owner sets ALLOW_INDEXING=1 AND a real NEXT_PUBLIC_SITE_URL, the middleware sends
 * "X-Robots-Tag: noindex, nofollow" on every response and the sitemap is empty, so a preview address or a half-finished site is never indexed.
 * It is read on each request, not when the site is built, so setting it on the host takes effect without a rebuild.
 */
export const indexingAllowed = (): boolean => process.env.ALLOW_INDEXING === "1" && hasRealSiteUrl();
